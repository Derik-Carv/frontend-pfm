import { apiFileRequest, apiRequest } from './api'

export type ReceiptCategory =
  | 'fuel'
  | 'meals'
  | 'transport'
  | 'lodging'
  | 'supplies'
  | 'maintenance'
  | 'other'

export type ReimbursementStatus = 'none' | 'pending' | 'accounted' | 'reimbursed'

export interface ExpenseReceipt {
  id: string
  companyId: string
  userId: string
  authorName: string | null
  entryId: string | null
  costCenterId: string | null
  costCenterName: string | null
  title: string
  category: ReceiptCategory
  expenseDate: string
  amountCents: number
  merchantName: string | null
  notes: string | null
  reimbursementStatus: ReimbursementStatus
  hasFile: boolean
  fileOriginalName: string | null
  mimeType: string | null
  fileSizeBytes: number | null
  createdAt: string
  updatedAt: string
}

export interface ReceiptsListResponse {
  message: string
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
  summary: {
    totalAmountCents: number
    pendingCount: number
    pendingAmountCents: number
    reimbursedCount: number
    reimbursedAmountCents: number
    withFileCount: number
  }
  receipts: ExpenseReceipt[]
}

export interface CreateReceiptInput {
  title: string
  category: ReceiptCategory
  expenseDate: string
  amountCents: number
  merchantName?: string | null
  costCenterId?: string | null
  notes?: string | null
  reimbursementStatus?: ReimbursementStatus
}

export interface UpdateReceiptInput {
  title?: string
  category?: ReceiptCategory
  expenseDate?: string
  amountCents?: number
  merchantName?: string | null
  costCenterId?: string | null
  notes?: string | null
  reimbursementStatus?: ReimbursementStatus
}

export interface ConvertToPayableInput {
  categoryId: string
  dueDate?: string
  competenceDate?: string
  costCenterId?: string | null
  description?: string
  notes?: string | null
}

export interface ListReceiptsParams {
  page?: number
  limit?: number
  category?: ReceiptCategory
  reimbursementStatus?: ReimbursementStatus
  costCenterId?: string
  startDate?: string
  endDate?: string
  hasFile?: boolean
  search?: string
}

export function listReceipts(token: string, params: ListReceiptsParams = {}) {
  const qs = new URLSearchParams()
  if (params.page) qs.set('page', String(params.page))
  if (params.limit) qs.set('limit', String(params.limit))
  if (params.category) qs.set('category', params.category)
  if (params.reimbursementStatus) qs.set('reimbursementStatus', params.reimbursementStatus)
  if (params.costCenterId) qs.set('costCenterId', params.costCenterId)
  if (params.startDate) qs.set('startDate', params.startDate)
  if (params.endDate) qs.set('endDate', params.endDate)
  if (params.hasFile !== undefined) qs.set('hasFile', String(params.hasFile))
  if (params.search?.trim()) qs.set('search', params.search.trim())

  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiRequest<ReceiptsListResponse>(`/receipts${suffix}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
}

export function createReceipt(token: string, payload: CreateReceiptInput, file?: File | null) {
  if (file) {
    const form = new FormData()
    form.append('receipt', JSON.stringify(payload))
    form.append('file', file)
    return apiRequest<{ message: string; receipt: ExpenseReceipt }>('/receipts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    })
  }

  return apiRequest<{ message: string; receipt: ExpenseReceipt }>('/receipts', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
}

export function updateReceipt(token: string, id: string, payload: UpdateReceiptInput) {
  return apiRequest<{ message: string; receipt: ExpenseReceipt }>(`/receipts/${id}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
}

export function replaceReceiptFile(token: string, id: string, file: File) {
  const form = new FormData()
  form.append('file', file)
  return apiRequest<{ message: string; receipt: ExpenseReceipt }>(`/receipts/${id}/file`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  })
}

export function deleteReceipt(token: string, id: string) {
  return apiRequest<{ message: string; id: string }>(`/receipts/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
}

export function convertReceiptToPayable(
  token: string,
  id: string,
  payload: ConvertToPayableInput,
) {
  return apiRequest<{ message: string; entryId: string; receipt: ExpenseReceipt }>(
    `/receipts/${id}/to-payable`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    },
  )
}

export async function fetchReceiptFileBlobUrl(
  token: string,
  id: string,
): Promise<{ blobUrl: string; contentType: string }> {
  const response = await apiFileRequest(`/receipts/${id}/file`, token)
  const contentType = response.headers.get('content-type') || 'application/octet-stream'
  const buffer = await response.arrayBuffer()
  const blob = new Blob([buffer], { type: contentType })
  return {
    blobUrl: URL.createObjectURL(blob),
    contentType,
  }
}

export async function downloadReceiptsExport(
  token: string,
  format: 'csv' | 'zip',
  params: Omit<ListReceiptsParams, 'page' | 'limit'> = {},
) {
  const qs = new URLSearchParams({ format })
  if (params.category) qs.set('category', params.category)
  if (params.reimbursementStatus) qs.set('reimbursementStatus', params.reimbursementStatus)
  if (params.costCenterId) qs.set('costCenterId', params.costCenterId)
  if (params.startDate) qs.set('startDate', params.startDate)
  if (params.endDate) qs.set('endDate', params.endDate)
  if (params.hasFile !== undefined) qs.set('hasFile', String(params.hasFile))
  if (params.search?.trim()) qs.set('search', params.search.trim())

  const response = await apiFileRequest(`/receipts/export?${qs.toString()}`, token)
  const buffer = await response.arrayBuffer()
  const mime = format === 'zip' ? 'application/zip' : 'text/csv;charset=utf-8'
  const blob = new Blob([buffer], { type: mime })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = format === 'zip' ? 'comprovantes-prestacao.zip' : 'comprovantes-export.csv'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
