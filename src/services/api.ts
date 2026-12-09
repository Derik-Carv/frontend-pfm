export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:3336').replace(/\/$/, '')
export const UNAUTHORIZED_EVENT = 'pfm_unauthorized'

// Chaves de persistência no localStorage para Multi-Tenant Hierárquico
export const STORAGE_COMPANY_KEY = 'pfm_selected_company_id'
export const STORAGE_VIEW_SCOPE_KEY = 'pfm_view_scope' // 'single' | 'consolidated'

export function getSelectedCompanyId(): string | null {
  return localStorage.getItem(STORAGE_COMPANY_KEY)
}

export function getViewScope(): 'single' | 'consolidated' {
  return (localStorage.getItem(STORAGE_VIEW_SCOPE_KEY) as 'single' | 'consolidated') || 'single'
}

export function setTenantContext(companyId: string, scope: 'single' | 'consolidated') {
  if (companyId) {
    localStorage.setItem(STORAGE_COMPANY_KEY, companyId)
  } else {
    localStorage.removeItem(STORAGE_COMPANY_KEY)
  }
  localStorage.setItem(STORAGE_VIEW_SCOPE_KEY, scope)
  window.dispatchEvent(new CustomEvent('pfm_tenant_change', { detail: { companyId, scope } }))
}

export function clearTenantContext() {
  localStorage.removeItem(STORAGE_COMPANY_KEY)
  localStorage.removeItem(STORAGE_VIEW_SCOPE_KEY)
}

export type ApiErrorKind = 'network' | 'route' | 'server' | 'http'

export class ApiRequestError extends Error {
  readonly status: number
  readonly responseBody: unknown
  readonly kind: ApiErrorKind
  readonly path: string

  constructor(
    message: string,
    status: number,
    responseBody: unknown,
    kind: ApiErrorKind = 'http',
    path = '',
  ) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.responseBody = responseBody
    this.kind = kind
    this.path = path
  }
}

function cleanApiPath(path: string): string {
  return path.split('?')[0] || path
}

const CREDENTIAL_CHECK_ENDPOINTS = new Set([
  '/account/password',
  '/account/privacy/anonymize',
  '/companies/me/smtp',
])

function emitUnauthorizedIfSessionExpired(path: string, status: number) {
  if (status !== 401 || typeof window === 'undefined') return
  const endpoint = cleanApiPath(path)
  if (endpoint.startsWith('/public') || CREDENTIAL_CHECK_ENDPOINTS.has(endpoint)) return
  window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT, { detail: { path: endpoint } }))
}

function buildHttpError(
  status: number,
  data: unknown,
  path: string,
): ApiRequestError {
  const endpoint = cleanApiPath(path)
  const serverMessage =
    typeof data === 'object' &&
    data !== null &&
    'message' in data &&
    typeof data.message === 'string'
      ? data.message
      : null

  if (
    status === 404 &&
    (data === null || (serverMessage !== null && /^Route\s+\w+:/.test(serverMessage)))
  ) {
    return new ApiRequestError(
      `Rota da API não encontrada (HTTP 404 em ${endpoint}). Reporte este detalhe ao suporte.`,
      404,
      data,
      'route',
      endpoint,
    )
  }

  if (status >= 500) {
    return new ApiRequestError(
      `Erro de comunicação/servidor na API (HTTP ${status} em ${endpoint}). Tente novamente ou reporte ao suporte.`,
      status,
      data,
      'server',
      endpoint,
    )
  }

  return new ApiRequestError(
    serverMessage || `A solicitação falhou (HTTP ${status} em ${endpoint}).`,
    status,
    data,
    'http',
    endpoint,
  )
}

async function fetchWithGetRetry(
  url: string,
  init: RequestInit,
  endpoint: string,
): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase()
  const canRetry = method === 'GET' || method === 'HEAD'

  try {
    return await fetch(url, init)
  } catch (firstError) {
    if (canRetry) {
      await new Promise((resolve) => setTimeout(resolve, 350))
      try {
        return await fetch(url, init)
      } catch (retryError) {
        console.warn('[PFM API] Network failure:', endpoint, retryError)
        throw retryError
      }
    }
    console.warn('[PFM API] Network failure:', endpoint, firstError)
    throw firstError
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  let response: Response
  const endpoint = cleanApiPath(path)

  try {
    const headers = new Headers(options.headers)
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
    if (isFormData) {
      headers.delete('Content-Type')
    } else if (options.body != null && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }

    // Injeção automática dos headers de contexto Multi-Tenant em todas as rotas privadas
    const isPrivateRoute = !path.startsWith('/public')
    if (isPrivateRoute) {
      const companyId = getSelectedCompanyId()
      const viewScope = getViewScope()
      if (companyId && !headers.has('x-company-id')) {
        headers.set('x-company-id', companyId)
      }
      if (!headers.has('x-view-scope')) {
        headers.set('x-view-scope', viewScope)
      }
    }

    response = await fetchWithGetRetry(
      `${API_URL}${path}`,
      {
        ...options,
        headers,
      },
      endpoint,
    )
  } catch {
    throw new ApiRequestError(
      `Falha de comunicação com a API (sem resposta do servidor em ${endpoint}). Verifique sua conexão ou se o servidor está ativo.`,
      0,
      null,
      'network',
      endpoint,
    )
  }

  const data: unknown = await response.json().catch(() => null)

  if (!response.ok) {
    emitUnauthorizedIfSessionExpired(path, response.status)
    throw buildHttpError(response.status, data, path)
  }

  if (response.status !== 204 && data === null) {
    const contentLength = response.headers.get('content-length')
    if (contentLength !== '0') {
      throw new ApiRequestError(
        `Resposta inválida do servidor em ${endpoint}. Tente novamente.`,
        response.status,
        null,
        'server',
        endpoint,
      )
    }
  }

  return data as T
}

export async function apiFileRequest(path: string, token: string) {
  const endpoint = cleanApiPath(path)
  const headers = new Headers({ Authorization: `Bearer ${token}` })
  if (!path.startsWith('/public')) {
    const companyId = getSelectedCompanyId()
    const viewScope = getViewScope()
    if (companyId) {
      headers.set('x-company-id', companyId)
    }
    headers.set('x-view-scope', viewScope)
  }

  let response: Response
  try {
    response = await fetchWithGetRetry(
      `${API_URL}${path}`,
      {
        headers,
      },
      endpoint,
    )
  } catch {
    throw new ApiRequestError(
      `Falha de comunicação com a API (sem resposta do servidor em ${endpoint}). Verifique sua conexão ou se o servidor está ativo.`,
      0,
      null,
      'network',
      endpoint,
    )
  }
  if (!response.ok) {
    emitUnauthorizedIfSessionExpired(path, response.status)
    const data = await response.json().catch(() => null)
    throw buildHttpError(response.status, data, path)
  }
  return response
}
