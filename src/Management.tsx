import { Fragment, useEffect, useMemo, useState, type FormEvent } from 'react'
import { apiRequest } from './services/api'
import { anonymizeClient } from './services/privacy'
import { notifyError, notifySuccess } from './services/toast'
import { TabGuideButton } from './TabGuideModal'
import {
  applyMaskedInput,
  digitsOnly,
  formatCnpjDisplay,
  formatCnpjInitial,
  formatCnpjInput,
  formatCpfDisplay,
  formatCpfInitial,
  formatCpfInput,
} from './utils/documentFormat'
import './Management.css'

type Client = {
  id: string
  registeredCompanyName: string
  tradeName: string
  cnpj?: string | null
  cpf?: string | null
  active: boolean
}

type Service = {
  id: string
  serviceName: string
  price: string
  initialDate: string
  finishDate?: string | null
  clientId: string
  details: string
  statusServiceId?: string | null
  clientName?: string | null
  statusName?: string | null
}

type Status = { id: string; name: string }
type ClientPagination = {
  page: number
  limit: number
  total: number
  totalPages: number
  hasMore: boolean
}
type ManagementView = 'services' | 'clients'

type ManagementProps = {
  view: ManagementView
  role: string
  token: string
  onLogout: () => void
  onDataChanged: () => void
}

const serviceRoles = ['administrator', 'company_admin', 'manager', 'finance']
const clientRoles = ['administrator', 'company_admin', 'manager', 'finance', 'colaborator']
const clientCreateRoles = ['administrator', 'company_admin', 'manager', 'finance']
const clientEditRoles = ['administrator', 'company_admin', 'manager', 'finance']
const clientPageSizes = [5, 10]
const servicePageSizes = [15, 25, 50, 100]

async function fetchAllClients(headers: HeadersInit) {
  const firstPage = await apiRequest<{ clients: Client[]; pagination: ClientPagination }>(
    '/clients?page=1&limit=10',
    { headers },
  )
  if (firstPage.pagination.totalPages <= 1) return firstPage.clients

  const remainingPages = await Promise.all(
    Array.from({ length: firstPage.pagination.totalPages - 1 }, (_, index) =>
      apiRequest<{ clients: Client[]; pagination: ClientPagination }>(
        `/clients?page=${index + 2}&limit=10`,
        { headers },
      ),
    ),
  )
  const all = [...firstPage.clients, ...remainingPages.flatMap((result) => result.clients)]
  return [...new Map(all.map((client) => [client.id, client])).values()]
}

function dateInput(value?: string | null) {
  return value ? value.slice(0, 10) : ''
}

function formatDate(value?: string | null) {
  if (!value) return 'Em aberto'
  const date = new Date(`${dateInput(value)}T12:00:00`)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('pt-BR').format(date)
}

function formatMoney(value: string | number) {
  const amount = Number(value)
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number.isFinite(amount) ? amount : 0)
}

const setError = (msg: string) => {
  if (msg) notifyError(msg)
}
const setNotice = (msg: string) => {
  if (msg) notifySuccess(msg)
}

function ManagementPanel({ view, role, token, onLogout, onDataChanged }: ManagementProps) {
  const [services, setServices] = useState<Service[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [clientPagination, setClientPagination] = useState<ClientPagination>({ page: 1, limit: 10, total: 0, totalPages: 0, hasMore: false })
  const [statuses, setStatuses] = useState<Status[]>([])
  const [search, setSearch] = useState('')
  const [servicePage, setServicePage] = useState(1)
  const [servicePageSize, setServicePageSize] = useState(25)
  const [clientPage, setClientPage] = useState(1)
  const [clientPageSize, setClientPageSize] = useState(10)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [serviceForm, setServiceForm] = useState<'create' | Service | null>(null)
  const [clientForm, setClientForm] = useState<'create' | Client | null>(null)
  const [expandedClientId, setExpandedClientId] = useState<string | null>(null)
  const [expandedServiceId, setExpandedServiceId] = useState<string | null>(null)
  const [reloadCount, setReloadCount] = useState(0)
  const [loadErrorMessage, setLoadErrorMessage] = useState('')

  const canManageServices = serviceRoles.includes(role)
  const canViewClients = clientRoles.includes(role)
  const canCreateClients = clientCreateRoles.includes(role)
  const headers = { Authorization: `Bearer ${token}` }

  useEffect(() => {
    let active = true
    const requestHeaders = { Authorization: `Bearer ${token}` }

    async function loadView() {
      setIsLoading(true)
      setError('')
      setLoadErrorMessage('')
      setNotice('')
      setServiceForm(null)
      setClientForm(null)

      if (view === 'services' && !canManageServices) {
        setServices([])
        setIsLoading(false)
        return
      }
      if (view === 'clients' && !canViewClients) {
        setClients([])
        setIsLoading(false)
        return
      }

      try {
        if (view === 'services') {
          const [serviceResult, clientList] = await Promise.all([
            apiRequest<{ myServicesList: { list: Service[] } }>('/services/list', { headers: requestHeaders }),
            fetchAllClients(requestHeaders),
          ])
          if (!active) return
          setClients(clientList)
          setServices(serviceResult.myServicesList.list)
          if (canManageServices) {
            try {
              const statusResult = await apiRequest<{ status: Status[] }>('/manager/services/status', { headers: requestHeaders })
              if (active) setStatuses(statusResult.status)
            } catch (statusError) {
              if (statusError instanceof Error && 'status' in statusError && statusError.status === 401) onLogout()
            }
          }
        } else {
          const result = await apiRequest<{ clients: Client[]; pagination: ClientPagination }>(
            `/clients?page=${clientPage}&limit=${clientPageSize}`,
            { headers: requestHeaders },
          )
          if (!active) return
          setClients(result.clients)
          setClientPagination(result.pagination)
        }
      } catch (loadError) {
        if (!active) return
        if (loadError instanceof Error && 'status' in loadError && loadError.status === 401) {
          onLogout()
          return
        }
        const message = loadError instanceof Error ? loadError.message : 'Não foi possível carregar os dados.'
        setLoadErrorMessage(message)
        setError(message)
      } finally {
        if (active) setIsLoading(false)
      }
    }

    void loadView()
    return () => { active = false }
  }, [canManageServices, canViewClients, clientPage, clientPageSize, onLogout, reloadCount, role, token, view])

  const filteredServices = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('pt-BR')
    if (!query) return services
    return services.filter((service) => {
      const client = clients.find((item) => item.id === service.clientId)
      return [service.serviceName, client?.tradeName ?? service.clientName ?? '', service.price, service.details]
        .some((value) => value.toLocaleLowerCase('pt-BR').includes(query))
    })
  }, [clients, search, services])

  const filteredClients = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('pt-BR')
    if (!query) return clients
    return clients.filter((client) => [
      client.tradeName,
      client.registeredCompanyName,
      client.cpf ?? '',
      formatCpfDisplay(client.cpf),
      client.cnpj ?? '',
      formatCnpjDisplay(client.cnpj),
    ].some((value) => value.toLocaleLowerCase('pt-BR').includes(query)))
  }, [clients, search])

  const totalServicePages = Math.max(1, Math.ceil(filteredServices.length / servicePageSize))
  const safeServicePage = Math.min(servicePage, totalServicePages)
  const paginatedServices = useMemo(() => {
    const start = (safeServicePage - 1) * servicePageSize
    return filteredServices.slice(start, start + servicePageSize)
  }, [filteredServices, safeServicePage, servicePageSize])

  function closeForms() {
    setServiceForm(null)
    setClientForm(null)
    setError('')
    setNotice('')
  }

  async function openServiceForm() {
    setError('')
    setNotice('')
    try {
      setClients(await fetchAllClients(headers))
      setServiceForm('create')
    } catch (loadError) {
      if (loadError instanceof Error && 'status' in loadError && loadError.status === 401) {
        onLogout()
        return
      }
      setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar os clientes.')
    }
  }

  async function submitService(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManageServices || !(serviceForm === 'create' || serviceForm)) return
    setIsSaving(true)
    setError('')
    setNotice('')
    const formData = new FormData(event.currentTarget)
    const values = {
      serviceName: String(formData.get('serviceName') ?? '').trim(),
      price: String(formData.get('price') ?? '').trim().replace(',', '.'),
      initialDate: String(formData.get('initialDate') ?? ''),
      finishDate: String(formData.get('finishDate') ?? ''),
      clientId: String(formData.get('clientId') ?? ''),
      details: String(formData.get('details') ?? '').trim(),
      statusServiceId: String(formData.get('statusServiceId') ?? ''),
    }

    try {
      if (serviceForm === 'create') {
        const payload: Record<string, string> = {
          serviceName: values.serviceName,
          price: values.price,
          initialDate: values.initialDate,
          clientId: values.clientId,
          details: values.details,
        }
        if (values.finishDate) payload.finishDate = values.finishDate
        if (values.statusServiceId) payload.statusServiceId = values.statusServiceId
        await apiRequest('/services/create', { method: 'POST', headers, body: JSON.stringify(payload) })
        setNotice('Serviço cadastrado.')
      } else {
        const original = serviceForm
        const originalValues: Record<keyof typeof values, string> = {
          serviceName: original.serviceName,
          price: original.price,
          initialDate: dateInput(original.initialDate),
          finishDate: dateInput(original.finishDate),
          clientId: original.clientId,
          details: original.details,
          statusServiceId: original.statusServiceId ?? '',
        }
        const candidates: Array<[keyof typeof values, string]> = [
          ['serviceName', values.serviceName],
          ['price', values.price],
          ['initialDate', values.initialDate],
          ['finishDate', values.finishDate],
          ['clientId', values.clientId],
          ['details', values.details],
          ['statusServiceId', values.statusServiceId],
        ]
        const changes = candidates.filter(([key, value]) => {
          if (key === 'finishDate' && value === '') return false
          return value !== originalValues[key]
        })
        for (const [key, value] of changes) {
          await apiRequest(`/services/${encodeURIComponent(original.id)}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({ [key]: value }),
          })
        }
        setNotice(changes.length ? 'Serviço atualizado.' : 'Nenhuma alteração para salvar.')
      }
      setServiceForm(null)
      const refreshed = await apiRequest<{ myServicesList: { list: Service[] } }>('/services/list', { headers })
      setServices(refreshed.myServicesList.list)
      onDataChanged()
    } catch (saveError) {
      if (saveError instanceof Error && 'status' in saveError && saveError.status === 401) {
        onLogout()
        return
      }
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar o serviço.')
    } finally {
      setIsSaving(false)
    }
  }

  async function submitClient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (clientForm === null || (clientForm === 'create' && !canCreateClients)) return
    if (clientForm !== 'create' && !clientEditRoles.includes(role)) return
    setIsSaving(true)
    setError('')
    setNotice('')
    const formData = new FormData(event.currentTarget)
    const registeredCompanyName = String(formData.get('registeredCompanyName') ?? '').trim()
    const tradeName = String(formData.get('tradeName') ?? '').trim()
    const cpf = digitsOnly(String(formData.get('cpf') ?? ''))
    const cnpj = digitsOnly(String(formData.get('cnpj') ?? ''))

    try {
      if (clientForm === 'create') {
        const payload: Record<string, string | boolean> = { registeredCompanyName, tradeName, active: true }
        if (cpf) payload.cpf = cpf
        if (cnpj) payload.cnpj = cnpj
        await apiRequest('/clients', { method: 'POST', headers, body: JSON.stringify(payload) })
        setNotice('Cliente cadastrado.')
      } else {
        const original = clientForm
        const payload: Record<string, string> = { id: original.id }
        if (registeredCompanyName !== original.registeredCompanyName) payload.registeredCompanyName = registeredCompanyName
        if (tradeName !== original.tradeName) payload.tradeName = tradeName
        if (cpf && cpf !== digitsOnly(original.cpf ?? '')) payload.cpf = cpf
        if (cnpj && cnpj !== digitsOnly(original.cnpj ?? '')) payload.cnpj = cnpj
        if (Object.keys(payload).length === 1) {
          setNotice('Nenhuma alteração para salvar.')
        } else {
          await apiRequest('/clients', { method: 'PATCH', headers, body: JSON.stringify(payload) })
          setNotice('Cliente atualizado.')
        }
      }
      setClientForm(null)
      if (view === 'services') {
        setClients(await fetchAllClients(headers))
      } else {
        const refreshed = await apiRequest<{ clients: Client[]; pagination: ClientPagination }>(
          `/clients?page=${clientPage}&limit=${clientPageSize}`,
          { headers },
        )
        setClients(refreshed.clients)
        setClientPagination(refreshed.pagination)
      }
      onDataChanged()
    } catch (saveError) {
      if (saveError instanceof Error && 'status' in saveError && saveError.status === 401) {
        onLogout()
        return
      }
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível cadastrar o cliente.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="management-view" aria-labelledby="management-title">
      <header className="management-heading">
        <div>
          <p className="dashboard-card-index">HOME / {view === 'services' ? 'SERVIÇOS' : 'CLIENTES'}</p>
          <h2 id="management-title">{view === 'services' ? 'Serviços' : 'Clientes'}</h2>
          <p>{view === 'services' ? 'Consulte, cadastre e atualize os serviços autorizados.' : 'Consulte e cadastre clientes.'}</p>
        </div>
        <div className="management-actions">
          <TabGuideButton tabId={view === 'services' ? 'services' : 'clients'} />
          <label className="dashboard-search"><span aria-hidden="true">⌕</span><input aria-label={`Buscar ${view === 'services' ? 'serviços' : 'clientes'}`} onChange={(event) => { setSearch(event.target.value); setServicePage(1) }} placeholder={`Buscar ${view === 'services' ? 'serviços' : 'clientes'}`} type="search" value={search} /></label>
          {view === 'services' && canManageServices && <button className="management-primary" onClick={() => void openServiceForm()} type="button">+ Novo serviço</button>}
          {view === 'clients' && canCreateClients && <button className="management-primary" onClick={() => { setClientForm('create'); setError(''); setNotice('') }} type="button">+ Novo cliente</button>}
        </div>
      </header>

      {!canManageServices && view === 'services' && <p className="management-empty">Seu perfil não possui acesso à listagem de serviços nesta área.</p>}
      {!canViewClients && view === 'clients' && <p className="management-empty">Seu perfil não possui acesso à listagem de clientes.</p>}

      {loadErrorMessage && (
        <div className="api-error-banner" role="alert">
          <div className="api-error-banner-body">
            <strong>Falha ao carregar {view === 'services' ? 'serviços' : 'clientes'} da API</strong>
            <span>{loadErrorMessage}</span>
          </div>
          <button
            className="api-error-retry"
            onClick={() => setReloadCount((v) => v + 1)}
            type="button"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {serviceForm && view === 'services' && (
        <form className="management-form" key={serviceForm === 'create' ? 'create' : serviceForm.id} onSubmit={submitService}>
          <div className="management-form-heading"><div><p className="dashboard-card-index">{serviceForm === 'create' ? 'NOVO REGISTRO' : 'ATUALIZAÇÃO'}</p><h3>{serviceForm === 'create' ? 'Cadastrar serviço' : `Editar ${serviceForm.serviceName}`}</h3></div><button className="dashboard-close" onClick={closeForms} type="button" aria-label="Fechar formulário">×</button></div>
          <div className="management-fields">
            <label>Nome do serviço<input autoComplete="off" defaultValue={serviceForm === 'create' ? '' : serviceForm.serviceName} maxLength={200} name="serviceName" required /></label>
            <label>Valor (R$)<input defaultValue={serviceForm === 'create' ? '' : serviceForm.price} inputMode="decimal" name="price" pattern="\d+([.,]\d{1,2})?" placeholder="0,00" required /></label>
            <label>Data inicial<input defaultValue={serviceForm === 'create' ? '' : dateInput(serviceForm.initialDate)} name="initialDate" required type="date" /></label>
            <label>Data final<input defaultValue={serviceForm === 'create' ? '' : dateInput(serviceForm.finishDate)} name="finishDate" type="date" /></label>
            <label>Cliente<select defaultValue={serviceForm === 'create' ? '' : serviceForm.clientId} name="clientId" required><option disabled value="">Selecione um cliente</option>{clients.filter((client) => client.active).map((client) => <option key={client.id} value={client.id}>{client.tradeName}</option>)}</select>{!clients.some((client) => client.active) && <small className="management-field-hint">Nenhum cliente ativo encontrado. Cadastre ou ative um cliente e abra o formulário novamente.</small>}</label>
            {canManageServices && statuses.length > 0 && <label>Status<select defaultValue={serviceForm === 'create' ? '' : serviceForm.statusServiceId ?? ''} name="statusServiceId"><option value="">{serviceForm === 'create' ? 'Padrão (Fila)' : 'Manter status atual'}</option>{statuses.map((status) => <option key={status.id} value={status.id}>{status.name}</option>)}</select></label>}
            <label className="management-full-field">Detalhes<textarea defaultValue={serviceForm === 'create' ? '' : serviceForm.details} maxLength={2000} name="details" required rows={3} /></label>
          </div>
          {serviceForm !== 'create' && <p className="management-hint">Cada campo alterado é enviado separadamente, conforme o contrato atual da API. Uma data final vazia mantém o valor existente.</p>}
          <div className="management-form-actions"><button className="management-secondary" onClick={closeForms} type="button">Cancelar</button><button className="management-primary" disabled={isSaving} type="submit">{isSaving ? 'Salvando...' : serviceForm === 'create' ? 'Cadastrar serviço' : 'Salvar alterações'}</button></div>
        </form>
      )}

      {clientForm !== null && view === 'clients' && (
        <form className="management-form" key={clientForm === 'create' ? 'create' : clientForm.id} onSubmit={submitClient}>
          <div className="management-form-heading"><div><p className="dashboard-card-index">{clientForm === 'create' ? 'NOVO REGISTRO' : 'ATUALIZAÇÃO'}</p><h3>{clientForm === 'create' ? 'Cadastrar cliente' : `Editar ${clientForm.tradeName}`}</h3></div><button className="dashboard-close" onClick={closeForms} type="button" aria-label="Fechar formulário">×</button></div>
          <div className="management-fields">
            <label>Razão social<input autoComplete="organization" defaultValue={clientForm === 'create' ? '' : clientForm.registeredCompanyName} maxLength={100} name="registeredCompanyName" required /></label>
            <label>Nome fantasia<input autoComplete="organization" defaultValue={clientForm === 'create' ? '' : clientForm.tradeName} maxLength={100} name="tradeName" required /></label>
            <label>CPF<input autoComplete="off" defaultValue={clientForm === 'create' ? '' : formatCpfInitial(clientForm.cpf)} inputMode="numeric" maxLength={14} name="cpf" onChange={(event) => applyMaskedInput(event.currentTarget, formatCpfInput)} placeholder="000.000.000-00 (opcional)" /></label>
            <label>CNPJ<input autoComplete="off" defaultValue={clientForm === 'create' ? '' : formatCnpjInitial(clientForm.cnpj)} inputMode="numeric" maxLength={18} name="cnpj" onChange={(event) => applyMaskedInput(event.currentTarget, formatCnpjInput)} placeholder="00.000.000/0000-00 (opcional)" /></label>
          </div>
          <p className="management-hint">A busca filtra a página atual. O backend valida duplicidade de razão social, nome fantasia, CPF e CNPJ. A API não oferece limpeza explícita de CPF/CNPJ.</p>
          <div className="management-form-actions"><button className="management-secondary" onClick={closeForms} type="button">Cancelar</button><button className="management-primary" disabled={isSaving} type="submit">{isSaving ? 'Salvando...' : clientForm === 'create' ? 'Cadastrar cliente' : 'Salvar alterações'}</button></div>
        </form>
      )}

      {isLoading ? <div className="management-loading" aria-live="polite">Carregando {view === 'services' ? 'serviços' : 'clientes'}...</div> : view === 'services' && canManageServices ? (
        <div className="dashboard-table-scroll management-table-scroll" role="region" aria-label="Lista de serviços" tabIndex={0}>
          <table className="dashboard-table">
            <thead>
              <tr>
                <th scope="col" style={{ width: '38%' }}>Serviço</th>
                <th scope="col" style={{ width: '32%' }}>Cliente</th>
                <th scope="col" style={{ width: '20%' }}>Valor</th>
                <th scope="col" style={{ width: '10%', textAlign: 'right' }}></th>
              </tr>
            </thead>
            <tbody>
              {paginatedServices.map((service) => {
                const isExpanded = expandedServiceId === service.id
                const clientName = clients.find((client) => client.id === service.clientId)?.tradeName ?? service.clientName ?? 'Cliente'
                return (
                  <Fragment key={service.id}>
                    <tr
                      className={`is-clickable ${isExpanded ? 'is-expanded' : ''}`}
                      onClick={() => setExpandedServiceId((current) => current === service.id ? null : service.id)}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setExpandedServiceId((current) => current === service.id ? null : service.id)
                        }
                      }}
                      role="button"
                      aria-expanded={isExpanded}
                    >
                      <td>
                        <span className={`table-chevron ${isExpanded ? 'is-open' : ''}`}>▶</span>
                        <strong>{service.serviceName}</strong>
                      </td>
                      <td>{clientName}</td>
                      <td><span className="dashboard-price-cell">{formatMoney(service.price)}</span></td>
                      <td style={{ textAlign: 'right' }}></td>
                    </tr>
                    {isExpanded && (
                      <tr className="management-details-row">
                        <td colSpan={4}>
                          <div className="management-details-container" onClick={(e) => e.stopPropagation()}>
                            <div className="management-details-grid">
                              <div>
                                <span>Data Inicial</span>
                                <strong>{formatDate(service.initialDate)}</strong>
                              </div>
                              <div>
                                <span>Data Final</span>
                                <strong>{formatDate(service.finishDate)}</strong>
                              </div>
                              {service.statusName && (
                                <div>
                                  <span>Status</span>
                                  <strong>{service.statusName}</strong>
                                </div>
                              )}
                              <div className="management-details-full">
                                <span>Detalhes do Serviço</span>
                                <strong>{service.details || 'Sem detalhes cadastrados.'}</strong>
                              </div>
                              <div className="management-details-actions">
                                <button
                                  className="management-edit-btn"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setServiceForm(service)
                                    setError('')
                                    setNotice('')
                                  }}
                                  type="button"
                                  aria-label={`Editar ${service.serviceName}`}
                                  title="Editar serviço"
                                >
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                                    <path d="m15 5 4 4" />
                                  </svg>
                                  Editar serviço
                                </button>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
              {!filteredServices.length && (
                <tr>
                  <td className="dashboard-table-empty" colSpan={4}>
                    {loadErrorMessage
                      ? 'Não foi possível carregar os dados devido a uma falha na API.'
                      : search
                        ? 'Nenhum serviço corresponde à busca.'
                        : 'Nenhum serviço cadastrado neste espaço ainda.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : !isLoading && view === 'clients' && canViewClients ? (
        <div className="dashboard-table-scroll management-table-scroll" role="region" aria-label="Lista de clientes" tabIndex={0}>
          <table className="dashboard-table">
            <thead>
              <tr>
                <th scope="col" style={{ width: '40%' }}>Nome fantasia</th>
                <th scope="col" style={{ width: '35%' }}>Documento</th>
                <th scope="col" style={{ width: '15%' }}>Situação</th>
                <th scope="col" style={{ width: '10%', textAlign: 'right' }}></th>
              </tr>
            </thead>
            <tbody>
              {filteredClients.map((client) => {
                const isExpanded = expandedClientId === client.id
                const docFormatted = client.cnpj
                  ? `CNPJ: ${formatCnpjDisplay(client.cnpj)}`
                  : client.cpf
                    ? `CPF: ${formatCpfDisplay(client.cpf)}`
                    : 'Sem documento'
                return (
                  <Fragment key={client.id}>
                    <tr
                      className={`is-clickable ${isExpanded ? 'is-expanded' : ''}`}
                      onClick={() => setExpandedClientId((current) => current === client.id ? null : client.id)}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setExpandedClientId((current) => current === client.id ? null : client.id)
                        }
                      }}
                      role="button"
                      aria-expanded={isExpanded}
                    >
                      <td>
                        <span className={`table-chevron ${isExpanded ? 'is-open' : ''}`}>▶</span>
                        <strong>{client.tradeName}</strong>
                      </td>
                      <td>{docFormatted}</td>
                      <td>
                        <span className={`management-status ${client.active ? 'is-active' : 'is-inactive'}`}>
                          {client.active ? 'Ativo' : 'Inativo'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}></td>
                    </tr>
                    {isExpanded && (
                      <tr className="management-details-row">
                        <td colSpan={4}>
                          <div className="management-details-container" onClick={(e) => e.stopPropagation()}>
                            <div className="management-details-grid">
                              <div className="management-details-full">
                                <span>Razão Social</span>
                                <strong>{client.registeredCompanyName || 'Não informada'}</strong>
                              </div>
                              <div>
                                <span>CPF</span>
                                <strong>{formatCpfDisplay(client.cpf)}</strong>
                              </div>
                              <div>
                                <span>CNPJ</span>
                                <strong>{formatCnpjDisplay(client.cnpj)}</strong>
                              </div>
                              <div>
                                <span>Situação Cadastral</span>
                                <strong>{client.active ? 'Ativo' : 'Inativo'}</strong>
                              </div>
                              {clientEditRoles.includes(role) && (
                                <div className="management-details-actions">
                                  <button
                                    className="management-edit-btn"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      setClientForm(client)
                                      setError('')
                                      setNotice('')
                                    }}
                                    type="button"
                                    aria-label={`Editar ${client.tradeName}`}
                                    title="Editar cliente"
                                  >
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                                      <path d="m15 5 4 4" />
                                    </svg>
                                    Editar cliente
                                  </button>
                                  {role === 'company_admin' && client.active && (
                                    <button
                                      className="management-edit-btn is-danger"
                                      onClick={async (e) => {
                                        e.stopPropagation()
                                        const confirmed = window.confirm(
                                          `Anonimizar "${client.tradeName}" conforme LGPD (Art. 18, VI)?\n\nIsso removerá nome, CPF/e-mail e desativará o cadastro de forma irreversível, preservando apenas notas fiscais e serviços vinculados pelo prazo legal de 5 anos (Art. 16, I).`,
                                        )
                                        if (!confirmed) return
                                        setError('')
                                        setNotice('')
                                        try {
                                          const res = await anonymizeClient(token, client.id)
                                          setNotice(`${res.message} ${res.fiscalRetentionNotice}`)
                                          setReloadCount((c) => c + 1)
                                          onDataChanged()
                                        } catch (err) {
                                          setError(err instanceof Error ? err.message : 'Erro ao anonimizar cliente.')
                                        }
                                      }}
                                      type="button"
                                    >
                                      Anonimizar LGPD
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
              {!filteredClients.length && (
                <tr>
                  <td className="dashboard-table-empty" colSpan={4}>
                    {loadErrorMessage
                      ? 'Não foi possível carregar os dados devido a uma falha na API.'
                      : search
                        ? 'Nenhum cliente corresponde à busca nesta página.'
                        : 'Nenhum cliente cadastrado neste espaço ainda.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : null}
      {view === 'services' && canManageServices && !isLoading && (
        <div className="management-pagination">
          <div className="management-pagination-summary" aria-live="polite">
            <span>
              {filteredServices.length
                ? `${(safeServicePage - 1) * servicePageSize + 1}–${Math.min(safeServicePage * servicePageSize, filteredServices.length)} de ${filteredServices.length}`
                : '0 de 0'}
            </span>
            <label htmlFor="service-page-size">Itens por página</label>
            <select
              id="service-page-size"
              onChange={(event) => { setServicePageSize(Number(event.target.value)); setServicePage(1) }}
              value={servicePageSize}
            >
              {servicePageSizes.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </div>
          <nav className="dashboard-page-controls" aria-label="Paginação da lista de serviços">
            <button aria-label="Primeira página de serviços" disabled={safeServicePage <= 1 || isLoading} onClick={() => setServicePage(1)} type="button">«</button>
            <button aria-label="Página anterior de serviços" disabled={safeServicePage <= 1 || isLoading} onClick={() => setServicePage((page) => Math.max(1, page - 1))} type="button">‹</button>
            <span aria-current="page">{safeServicePage} / {totalServicePages}</span>
            <button aria-label="Próxima página de serviços" disabled={safeServicePage >= totalServicePages || isLoading} onClick={() => setServicePage((page) => Math.min(totalServicePages, page + 1))} type="button">›</button>
            <button aria-label="Última página de serviços" disabled={safeServicePage >= totalServicePages || isLoading} onClick={() => setServicePage(totalServicePages)} type="button">»</button>
          </nav>
        </div>
      )}
      {view === 'clients' && canViewClients && !isLoading && (
        <div className="management-pagination">
          <div className="management-pagination-summary" aria-live="polite">
            <span>
              {search.trim()
                ? `${filteredClients.length} encontrado(s) nesta página (total: ${clientPagination.total})`
                : clients.length
                  ? `${(clientPagination.page - 1) * clientPagination.limit + 1}–${(clientPagination.page - 1) * clientPagination.limit + clients.length} de ${clientPagination.total}`
                  : `0 de ${clientPagination.total}`}
            </span>
            <label htmlFor="client-page-size">Itens por página</label>
            <select id="client-page-size" onChange={(event) => { setClientPageSize(Number(event.target.value)); setClientPage(1) }} value={clientPageSize}>
              {clientPageSizes.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </div>
          <nav className="dashboard-page-controls" aria-label="Paginação da lista de clientes">
            <button aria-label="Primeira página de clientes" disabled={clientPagination.page <= 1 || isLoading} onClick={() => setClientPage(1)} type="button">«</button>
            <button aria-label="Página anterior de clientes" disabled={clientPagination.page <= 1 || isLoading} onClick={() => setClientPage((page) => Math.max(1, page - 1))} type="button">‹</button>
            <span aria-current="page">{clientPagination.page} / {Math.max(clientPagination.totalPages, 1)}</span>
            <button aria-label="Próxima página de clientes" disabled={!clientPagination.hasMore || isLoading} onClick={() => setClientPage((page) => page + 1)} type="button">›</button>
            <button aria-label="Última página de clientes" disabled={clientPagination.page >= clientPagination.totalPages || isLoading} onClick={() => setClientPage(clientPagination.totalPages)} type="button">»</button>
          </nav>
        </div>
      )}
    </section>
  )
}

export default ManagementPanel
