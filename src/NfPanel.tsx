import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { apiFileRequest, apiRequest, ApiRequestError, getViewScope } from './services/api'
import { getMyCompanies } from './services/companies'
import { extractNfFields, type ExtractedNfFields, type NfPdfField } from './services/nfPdf'
import { notifyError, notifySuccess, notifyWarning } from './services/toast'
import { TabGuideButton } from './TabGuideModal'
import { NfTypeCombobox } from './NfTypeCombobox'
import './NfPanel.css'

type FiscalNote = {
  id: string
  typeId: string
  numberNf: string | null
  acessKey: string | null
  thirdPartyClientId: string
  emissionDate: string
  cancelDate: string | null
  totalValue: string
  pathFile: string | null
  hasFile?: boolean
  servicesId: string
  movimentationId: string | null
  active: boolean
  deactivationReason: string | null
  deactivatedAt: string | null
  deactivatedBy: string | null
  createdAt: string
  updatedAt: string
}

type Pagination = {
  page: number
  limit: number
  total: number
  totalPages: number
  hasMore: boolean
}

type Filters = {
  note_number: string
  access_key: string
  min_value: string
  max_value: string
  start_date: string
  end_date: string
  status: 'active' | 'inactive' | 'cancelled'
}

type Client = { id: string; tradeName: string; active: boolean }
type NfType = { id: string; name: string; active: boolean }
type ServiceOption = { id: string; serviceName: string; clientId: string }

type NfPanelProps = {
  token: string
  role: string
  onLogout: () => void
}

const emptyFilters: Filters = {
  note_number: '',
  access_key: '',
  min_value: '',
  max_value: '',
  start_date: '',
  end_date: '',
  status: 'active',
}

const pageSizes = [10, 20, 50, 100]
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const emptyNfFields: ExtractedNfFields = { numberNf: '', acessKey: '', emissionDate: '', totalValue: '' }
const nfFieldLabels: Record<NfPdfField, string> = {
  numberNf: 'número da nota',
  acessKey: 'chave de acesso',
  emissionDate: 'data de emissão',
  totalValue: 'valor total',
}

function displayDate(value: string | null) {
  if (!value) return '—'
  const date = new Date(`${value.slice(0, 10)}T12:00:00`)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('pt-BR').format(date)
}

function displayMoney(value: string) {
  const amount = Number(value)
  return currency.format(Number.isFinite(amount) ? amount : 0)
}

function responseMessage(error: unknown) {
  if (error instanceof Error) return error.message
  return 'Não foi possível concluir a operação.'
}

function pdfInconsistencies(error: unknown) {
  if (!(error instanceof ApiRequestError) || typeof error.responseBody !== 'object' || error.responseBody === null) return []
  if (!('inconsistencies' in error.responseBody) || !Array.isArray(error.responseBody.inconsistencies)) return []
  return error.responseBody.inconsistencies.map((item) => {
    if (typeof item !== 'object' || item === null || !('field' in item)) return 'Confira os dados preenchidos com o conteúdo do PDF.'
    const field = String(item.field)
    const labels: Record<string, string> = {
      numberNf: 'Número da nota',
      acessKey: 'Chave de acesso',
      emissionDate: 'Data de emissão',
      totalValue: 'Valor total',
    }
    return `${labels[field] ?? field}: o valor informado não corresponde ao PDF.`
  })
}

async function loadAllClients(headers: HeadersInit) {
  const first = await apiRequest<{ clients: Client[]; pagination: Pagination }>('/clients?page=1&limit=10', { headers })
  if (first.pagination.totalPages <= 1) return first.clients
  const rest = await Promise.all(Array.from({ length: first.pagination.totalPages - 1 }, (_, index) =>
    apiRequest<{ clients: Client[]; pagination: Pagination }>(`/clients?page=${index + 2}&limit=10`, { headers }),
  ))
  const all = [...first.clients, ...rest.flatMap((page) => page.clients)]
  return [...new Map(all.map((client) => [client.id, client])).values()]
}

const MAX_PDF_BYTES = 10 * 1024 * 1024

function hasPdfMagicHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  )
}

async function isValidPdfFile(file: File): Promise<boolean> {
  if (file.size === 0 || file.size > MAX_PDF_BYTES) return false
  const mime = file.type.toLowerCase()
  const mimeAllowed =
    mime === '' ||
    mime === 'application/pdf' ||
    mime === 'application/x-pdf' ||
    file.name.toLowerCase().endsWith('.pdf')
  if (!mimeAllowed) return false
  try {
    const header = new Uint8Array(await file.slice(0, 5).arrayBuffer())
    return hasPdfMagicHeader(header)
  } catch {
    return false
  }
}

const setError = (msg: string) => {
  if (msg) notifyError(msg)
}
const setNotice = (msg: string) => {
  if (msg) notifySuccess(msg)
}

function NfPanel({ token, role, onLogout }: NfPanelProps) {
  const canCreate = role === 'administrator' || role === 'company_admin' || role === 'finance'
  const canMutateNf = canCreate
  const headers = { Authorization: `Bearer ${token}` }
  const [notes, setNotes] = useState<FiscalNote[]>([])
  const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null)
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, totalPages: 0, hasMore: false })
  const [filters, setFilters] = useState<Filters>(emptyFilters)
  const [draftFilters, setDraftFilters] = useState<Filters>(emptyFilters)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(20)
  const [refreshKey, setRefreshKey] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [loadErrorMessage, setLoadErrorMessage] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [isLoadingClients, setIsLoadingClients] = useState(false)
  const [clients, setClients] = useState<Client[]>([])
  const [formClients, setFormClients] = useState<Client[]>([])
  const typeClientsRequestIdRef = useRef(0)
  const [types, setTypes] = useState<NfType[]>([])
  const [isLoadingTypes, setIsLoadingTypes] = useState(false)
  const [pdfFields, setPdfFields] = useState<ExtractedNfFields>(emptyNfFields)
  const [pdfParseState, setPdfParseState] = useState<'idle' | 'reading' | 'success' | 'partial' | 'error'>('idle')
  const [pdfParseMessage, setPdfParseMessage] = useState('')
  const pdfSelectionVersion = useRef(0)
  const [selectedTypeId, setSelectedTypeId] = useState('')
  const [selectedClientId, setSelectedClientId] = useState('')
  const [services, setServices] = useState<ServiceOption[]>([])
  const [isLoadingServices, setIsLoadingServices] = useState(false)
  const [servicesLoadError, setServicesLoadError] = useState('')
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [deactivatingNote, setDeactivatingNote] = useState<FiscalNote | null>(null)
  const [sendingEmailNoteId, setSendingEmailNoteId] = useState<string | null>(null)
  const [emailModalNote, setEmailModalNote] = useState<FiscalNote | null>(null)
  const emailModalNoteIdRef = useRef<string | null>(null)
  const [emailModalDestination, setEmailModalDestination] = useState('')
  const [emailSenderLabel, setEmailSenderLabel] = useState('remetente padrão da plataforma (com Reply-To da empresa)')
  const [isSendingEmail, setIsSendingEmail] = useState(false)
  const [previewNote, setPreviewNote] = useState<FiscalNote | null>(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const previewRequestIdRef = useRef(0)
  const [isPreviewLoading, setIsPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  useEffect(() => {
    let active = true
    const requestHeaders = { Authorization: `Bearer ${token}` }

    if (!selectedClientId) return () => { active = false }

    async function loadClientServices() {
      setIsLoadingServices(true)
      setServices([])
      setServicesLoadError('')
      const query = new URLSearchParams({ clientId: selectedClientId })
      try {
        const result = await apiRequest<{ myServicesList: { list: ServiceOption[] } }>(`/services/list?${query}`, { headers: requestHeaders })
        if (active) setServices(result.myServicesList.list)
      } catch (serviceError) {
        if (!active) return
        if (serviceError instanceof Error && 'status' in serviceError && serviceError.status === 401) {
          onLogout()
          return
        }
        setServices([])
        setServicesLoadError(responseMessage(serviceError))
      } finally {
        if (active) setIsLoadingServices(false)
      }
    }

    void loadClientServices()
    return () => { active = false }
  }, [onLogout, selectedClientId, token])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  useEffect(() => {
    let active = true
    const requestHeaders = { Authorization: `Bearer ${token}` }

    async function loadInitialClients() {
      try {
        const allClients = await loadAllClients(requestHeaders)
        if (active) setClients(allClients)
      } catch {
        // silencioso no carregamento em background dos clientes da tabela
      }
    }

    void loadInitialClients()
    return () => { active = false }
  }, [token])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  useEffect(() => {
    let active = true
    const requestHeaders = { Authorization: `Bearer ${token}` }

    async function loadNotes() {
      setIsLoading(true)
      setError('')
      setLoadErrorMessage('')
      const query = new URLSearchParams({ page: String(page), limit: String(limit), status: filters.status })
      if (filters.note_number) query.set('note_number', filters.note_number)
      if (filters.access_key) query.set('access_key', filters.access_key)
      if (filters.min_value) query.set('min_value', filters.min_value)
      if (filters.max_value) query.set('max_value', filters.max_value)
      if (filters.start_date) query.set('start_date', filters.start_date)
      if (filters.end_date) query.set('end_date', filters.end_date)

      try {
        const result = await apiRequest<{ notes: FiscalNote[]; pagination: Pagination }>(`/notes?${query}`, { headers: requestHeaders })
        if (!active) return
        setNotes(result.notes)
        setPagination(result.pagination)
      } catch (loadError) {
        if (!active) return
        if (loadError instanceof Error && 'status' in loadError && loadError.status === 401) {
          onLogout()
          return
        }
        const message = responseMessage(loadError)
        setLoadErrorMessage(message)
        setError(message)
        setNotes([])
        setPagination({ page, limit, total: 0, totalPages: 0, hasMore: false })
      } finally {
        if (active) setIsLoading(false)
      }
    }

    void loadNotes()
    return () => { active = false }
  }, [filters, limit, onLogout, page, refreshKey, token])

  const clientNames = useMemo(() => new Map(clients.map((client) => [client.id, client.tradeName])), [clients])

  async function handlePdfSelection(file: File | null) {
    const selectionVersion = pdfSelectionVersion.current + 1
    pdfSelectionVersion.current = selectionVersion
    setPdfFields(emptyNfFields)
    setPdfParseMessage('')

    if (!file) {
      setPdfParseState('idle')
      return
    }
    if (!(await isValidPdfFile(file))) {
      setPdfParseState('error')
      setPdfParseMessage('Selecione um arquivo PDF válido (até 10 MB).')
      return
    }

    setPdfParseState('reading')
    setPdfParseMessage('Lendo o texto do PDF localmente...')
    try {
      const extraction = await extractNfFields(file)
      if (selectionVersion !== pdfSelectionVersion.current) return
      setPdfFields(extraction.fields)
      if (extraction.missing.length) {
        setPdfParseState('partial')
        setPdfParseMessage(`Preenchimento parcial. Confira manualmente: ${extraction.missing.map((field) => nfFieldLabels[field]).join(', ')}.`)
      } else {
        setPdfParseState('success')
        setPdfParseMessage('Campos extraídos do PDF. Confira os valores antes de enviar.')
      }
    } catch (parseError) {
      if (selectionVersion !== pdfSelectionVersion.current) return
      setPdfParseState('error')
      setPdfParseMessage(parseError instanceof Error ? parseError.message : 'Não foi possível ler o PDF. Preencha os campos manualmente.')
    }
  }

  async function selectType(typeId: string) {
    const reqId = ++typeClientsRequestIdRef.current
    setSelectedTypeId(typeId)
    setSelectedClientId('')
    setServices([])
    setServicesLoadError('')
    setFormClients([])
    if (!typeId) return

    setIsLoadingClients(true)
    try {
      const allClients = await loadAllClients(headers)
      if (reqId !== typeClientsRequestIdRef.current) return
      setFormClients(allClients)
      setClients(allClients)
    } catch (loadError) {
      if (reqId !== typeClientsRequestIdRef.current) return
      if (loadError instanceof Error && 'status' in loadError && loadError.status === 401) {
        onLogout()
        return
      }
      setError(`Não foi possível carregar os clientes: ${responseMessage(loadError)}`)
    } finally {
      if (reqId === typeClientsRequestIdRef.current) setIsLoadingClients(false)
    }
  }

  async function openCreateForm() {
    setError('')
    setNotice('')
    setIsCreateOpen(true)
    setSelectedTypeId('')
    setSelectedClientId('')
    setServices([])
    setServicesLoadError('')
    setPdfFields(emptyNfFields)
    setPdfParseState('idle')
    setPdfParseMessage('')
    if (types.length) return
    setIsLoadingTypes(true)
    try {
      const result = await apiRequest<{ types: NfType[] }>('/types', { headers })
      setTypes(result.types.filter((item) => item.active))
    } catch (loadError) {
      if (loadError instanceof Error && 'status' in loadError && loadError.status === 401) {
        onLogout()
        return
      }
      setError(`Não foi possível carregar os tipos de NF: ${responseMessage(loadError)}`)
    } finally {
      setIsLoadingTypes(false)
    }
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (draftFilters.min_value && draftFilters.max_value && Number(draftFilters.min_value) > Number(draftFilters.max_value)) {
      notifyWarning('O valor mínimo não pode ser maior que o valor máximo.')
      return
    }
    if (draftFilters.start_date && draftFilters.end_date && draftFilters.start_date > draftFilters.end_date) {
      notifyWarning('A data inicial não pode ser posterior à data final.')
      return
    }
    setError('')
    setFilters({ ...draftFilters })
    setPage(1)
  }

  function resetFilters() {
    setDraftFilters(emptyFilters)
    setFilters(emptyFilters)
    setPage(1)
    setError('')
  }

  async function submitNf(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canCreate) return
    setIsSaving(true)
    setError('')
    setNotice('')
    const data = new FormData(event.currentTarget)
    const file = data.get('file')
    if (!(file instanceof File) || !(await isValidPdfFile(file))) {
      notifyWarning('Selecione um arquivo PDF válido (até 10 MB).')
      setIsSaving(false)
      return
    }

    const nf = {
      typeId: String(data.get('typeId') ?? '').trim(),
      numberNf: String(data.get('numberNf') ?? '').trim(),
      acessKey: String(data.get('acessKey') ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase(),
      thirdPartyClientId: String(data.get('thirdPartyClientId') ?? '').trim(),
      emissionDate: String(data.get('emissionDate') ?? ''),
      totalValue: Number(data.get('totalValue')),
      servicesId: String(data.get('servicesId') ?? '').trim(),
    }
    if (!nf.typeId) {
      notifyWarning('Selecione um tipo de NF.')
      setIsSaving(false)
      return
    }
    if (!/^[A-Za-z0-9]{44}$|^[A-Za-z0-9]{50}$/.test(nf.acessKey)) {
      notifyWarning('A chave de acesso deve conter 44 ou 50 caracteres alfanuméricos.')
      setIsSaving(false)
      return
    }
    if (!Number.isFinite(nf.totalValue) || nf.totalValue <= 0) {
      notifyWarning('O valor total deve ser maior que zero.')
      setIsSaving(false)
      return
    }

    const body = new FormData()
    body.append('file', file)
    body.append('nf', JSON.stringify(nf))
    try {
      await apiRequest('/nf', { method: 'POST', headers, body })
      setIsCreateOpen(false)
      setNotice('Nota fiscal cadastrada e validada com o PDF.')
      setDraftFilters({ ...filters, status: 'active' })
      setFilters({ ...filters, status: 'active' })
      setPage(1)
      setRefreshKey((key) => key + 1)
    } catch (saveError) {
      if (saveError instanceof Error && 'status' in saveError && saveError.status === 401) {
        onLogout()
        return
      }
      notifyError(responseMessage(saveError), pdfInconsistencies(saveError))
    } finally {
      setIsSaving(false)
    }
  }

  async function replaceNfFile(note: FiscalNote, file: File | null) {
    if (!canMutateNf || !file) return
    if (!(await isValidPdfFile(file))) {
      notifyWarning('Selecione um arquivo PDF válido (até 10 MB).')
      return
    }
    const body = new FormData()
    body.append('file', file)
    try {
      await apiRequest(`/notes/${encodeURIComponent(note.id)}/file`, { method: 'POST', headers, body })
      setNotice('PDF anexado à nota fiscal.')
      setRefreshKey((key) => key + 1)
    } catch (fileError) {
      if (fileError instanceof Error && 'status' in fileError && fileError.status === 401) {
        onLogout()
        return
      }
      setError(responseMessage(fileError))
    }
  }

  async function activateNf(note: FiscalNote) {
    if (!canMutateNf) return
    setError('')
    try {
      await apiRequest(`/notes/${encodeURIComponent(note.id)}/activate`, { method: 'PATCH', headers })
      setNotice('Nota fiscal reativada.')
      setRefreshKey((key) => key + 1)
    } catch (activationError) {
      if (activationError instanceof Error && 'status' in activationError && activationError.status === 401) {
        onLogout()
        return
      }
      setError(responseMessage(activationError))
    }
  }

  async function openNfFile(note: FiscalNote, download: boolean) {
    if (note.hasFile === false) {
      notifyWarning('Esta nota não possui um PDF disponível. Use "Anexar PDF" para enviar o arquivo.')
      return
    }
    const requestId = download ? previewRequestIdRef.current : ++previewRequestIdRef.current
    if (!download) {
      setPreviewUrl('')
      setPreviewError('')
      setPreviewNote(note)
      setIsPreviewLoading(true)
    }
    try {
      const response = await apiFileRequest(`/notes/${encodeURIComponent(note.id)}/file${download ? '?download=true' : ''}`, token)
      const contentType = response.headers.get('content-type')?.toLowerCase() ?? ''
      if (!contentType.includes('application/pdf')) {
        throw new Error('O arquivo retornado não é um PDF válido.')
      }
      const buffer = await response.arrayBuffer()
      if (!hasPdfMagicHeader(new Uint8Array(buffer.slice(0, 5)))) {
        throw new Error('O arquivo retornado não possui assinatura PDF válida.')
      }
      if (!download && requestId !== previewRequestIdRef.current) return
      const pdfBlob = new Blob([buffer], { type: 'application/pdf' })
      const url = URL.createObjectURL(pdfBlob)
      if (download) {
        const rawName = note.pathFile?.split('/').pop() || `nota-${note.numberNf || note.id}.pdf`
        const safeName = rawName.replace(/[^a-zA-Z0-9._-]/g, '_')
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = safeName.toLowerCase().endsWith('.pdf') ? safeName : `${safeName}.pdf`
        document.body.appendChild(anchor)
        anchor.click()
        anchor.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
      } else {
        setPreviewUrl(url)
      }
    } catch (fileError) {
      if (!download && requestId !== previewRequestIdRef.current) return
      if (!download) {
        setPreviewError(responseMessage(fileError))
        setIsPreviewLoading(false)
      }
      if (fileError instanceof Error && 'status' in fileError && fileError.status === 401) {
        onLogout()
        return
      }
      setError(responseMessage(fileError))
    } finally {
      if (!download && requestId === previewRequestIdRef.current) setIsPreviewLoading(false)
    }
  }

  function closeNfPreview() {
    previewRequestIdRef.current += 1
    setPreviewUrl('')
    setPreviewNote(null)
    setIsPreviewLoading(false)
    setPreviewError('')
  }

  function openEmailModal(note: FiscalNote) {
    if (!canMutateNf) return
    emailModalNoteIdRef.current = note.id
    setEmailModalNote(note)
    setEmailModalDestination('')
    setEmailSenderLabel('remetente padrão da plataforma (com Reply-To da empresa)')
    setError('')
    setNotice('')
    void getMyCompanies(token)
      .then((res) => {
        if (emailModalNoteIdRef.current !== note.id) return
        if (getViewScope() === 'consolidated') {
          const businessCompanies = res.companies.filter((c) => c.accountType !== 'personal')
          const smtpEnabled = businessCompanies.filter((c) => c.smtpConfigured && c.smtpUser)
          if (smtpEnabled.length === 0) {
            setEmailSenderLabel('remetente padrão da plataforma (com Reply-To da unidade emissora)')
          } else if (businessCompanies.length === 1) {
            setEmailSenderLabel(`SMTP próprio da empresa (${smtpEnabled[0].smtpUser})`)
          } else {
            setEmailSenderLabel(
              'SMTP próprio da unidade emissora (ou remetente padrão da plataforma, conforme configuração da unidade)',
            )
          }
          return
        }
        const activeComp =
          res.companies.find((c) => c.id === res.activeCompanyId) ||
          res.companies.find((c) => c.accountType !== 'personal')
        if (activeComp?.smtpConfigured && activeComp.smtpUser) {
          setEmailSenderLabel(`SMTP próprio da empresa (${activeComp.smtpUser})`)
        }
      })
      .catch(() => {})
  }

  function closeEmailModal() {
    emailModalNoteIdRef.current = null
    setEmailModalNote(null)
    setEmailModalDestination('')
  }

  async function handleSendEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canMutateNf || !emailModalNote) return

    const email = emailModalDestination.trim()
    if (!email) {
      notifyWarning('Informe um e-mail de destino válido.')
      return
    }

    setIsSendingEmail(true)
    setSendingEmailNoteId(emailModalNote.id)
    setError('')
    setNotice('')

    try {
      const payload = {
        nfId: emailModalNote.id,
        destinationEmail: email,
      }

      await apiRequest('/nf/sendemail', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      })

      setNotice(`E-mail com a nota fiscal ${emailModalNote.numberNf || ''} enviado com sucesso para ${email}.`)
      closeEmailModal()
    } catch (err) {
      setError(responseMessage(err))
    } finally {
      setIsSendingEmail(false)
      setSendingEmailNoteId(null)
    }
  }

  function toggleNoteDetails(noteId: string) {
    setExpandedNoteId((current) => (current === noteId ? null : noteId))
  }

  async function submitDeactivation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canMutateNf || !deactivatingNote) return
    setIsSaving(true)
    setError('')
    const data = new FormData(event.currentTarget)
    const reason = String(data.get('reason') ?? '').trim()
    try {
      await apiRequest(`/notes/${encodeURIComponent(deactivatingNote.id)}/deactivate`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ reason }),
      })
      setDeactivatingNote(null)
      setNotice('Nota fiscal desativada.')
      setRefreshKey((key) => key + 1)
    } catch (deactivationError) {
      if (deactivationError instanceof Error && 'status' in deactivationError && deactivationError.status === 401) {
        onLogout()
        return
      }
      setError(responseMessage(deactivationError))
    } finally {
      setIsSaving(false)
    }
  }

  function closeCreateForm() {
    setIsCreateOpen(false)
    pdfSelectionVersion.current += 1
    setSelectedTypeId('')
    setSelectedClientId('')
    setServices([])
    setServicesLoadError('')
    setPdfFields(emptyNfFields)
    setPdfParseState('idle')
    setPdfParseMessage('')
    setError('')
  }

  const firstRecord = pagination.total ? (pagination.page - 1) * pagination.limit + 1 : 0
  const lastRecord = firstRecord ? firstRecord + notes.length - 1 : 0

  return (
    <section className="nf-view" aria-labelledby="nf-title">
      <header className="nf-heading">
        <div>
          <p className="dashboard-card-index">FINANCEIRO / DOCUMENTOS FISCAIS</p>
          <h2 id="nf-title">Notas fiscais</h2>
          <p>Consulte notas vinculadas, envie PDFs e registre desativações.</p>
        </div>
        <div className="nf-heading-actions">
          <TabGuideButton tabId="nf" />
          <span className="nf-role-note">Acesso: {role}</span>
          {canCreate && <button className="management-primary" disabled={isCreateOpen} onClick={() => void openCreateForm()} type="button">Upload de NF</button>}
        </div>
      </header>

      {isCreateOpen && (
        <form className="management-form nf-form" onSubmit={submitNf}>
          <div className="management-form-heading"><div><p className="dashboard-card-index">UPLOAD DE DOCUMENTO</p><h3>Registrar nota fiscal</h3></div><button className="dashboard-close" onClick={closeCreateForm} type="button" aria-label="Fechar formulário">×</button></div>
          <div className="management-fields">
            <label>Arquivo PDF<input accept="application/pdf,.pdf" name="file" onChange={(event) => { void handlePdfSelection(event.currentTarget.files?.[0] ?? null) }} required type="file" /></label>
            <label>Número da NF<input autoComplete="off" maxLength={50} name="numberNf" onChange={(event) => setPdfFields({ ...pdfFields, numberNf: event.target.value })} required value={pdfFields.numberNf} /></label>
            <label className="management-full-field">Chave de acesso<input autoComplete="off" maxLength={50} name="acessKey" onChange={(event) => setPdfFields({ ...pdfFields, acessKey: event.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase() })} pattern="([A-Za-z0-9]{44}|[A-Za-z0-9]{50})" required value={pdfFields.acessKey} /></label>
            <NfTypeCombobox
              disabled={isLoadingTypes || isLoadingClients || !types.length}
              isLoading={isLoadingTypes}
              onChange={(typeId) => {
                void selectType(typeId)
              }}
              types={types}
              value={selectedTypeId}
            />
            <label>Cliente relacionado<select disabled={!selectedTypeId || isLoadingClients || !formClients.some((client) => client.active)} name="thirdPartyClientId" onChange={(event) => { setSelectedClientId(event.target.value); setServices([]); setServicesLoadError('') }} required value={selectedClientId}><option value="">{!selectedTypeId ? 'Selecione primeiro um tipo' : isLoadingClients ? 'Carregando clientes...' : formClients.length ? 'Selecione um cliente' : 'Clientes indisponíveis'}</option>{formClients.filter((client) => client.active).map((client) => <option key={client.id} value={client.id}>{client.tradeName}</option>)}</select></label>
            <label>Data de emissão<input name="emissionDate" onChange={(event) => setPdfFields({ ...pdfFields, emissionDate: event.target.value })} required type="date" value={pdfFields.emissionDate} /></label>
            <label>Valor total (R$)<input inputMode="decimal" min="0.01" name="totalValue" onChange={(event) => setPdfFields({ ...pdfFields, totalValue: event.target.value })} required step="0.01" type="number" value={pdfFields.totalValue} /></label>
            <label>Serviço prestado<select disabled={!selectedClientId || isLoadingServices || !services.length} key={selectedClientId} name="servicesId" required><option value="">{!selectedClientId ? 'Selecione primeiro um cliente' : isLoadingServices ? 'Carregando serviços...' : services.length ? 'Selecione um serviço' : 'Nenhum serviço ativo para este cliente'}</option>{services.map((service) => <option key={service.id} value={service.id}>{service.serviceName}</option>)}</select></label>
          </div>
          {pdfParseMessage && <p className={`nf-pdf-status is-${pdfParseState}`} role="status" aria-live="polite">{pdfParseMessage}</p>}
          {servicesLoadError && selectedClientId && <p className="nf-service-error" role="status">{servicesLoadError}</p>}
          <p className="management-hint">O PDF é lido localmente no navegador (suporte a NFS-e, NF-e/DANFE, CT-e/DACTE e NFC-e). Os campos preenchidos automaticamente continuam editáveis. O backend valida número, chave, data e valor com o PDF; envie um PDF digital com texto selecionável. A movimentação é opcional e não será enviada.</p>
          <div className="management-form-actions"><button className="management-secondary" onClick={closeCreateForm} type="button">Cancelar</button><button className="management-primary" disabled={isSaving || pdfParseState === 'reading' || pdfParseState === 'error' || isLoadingClients || isLoadingTypes || isLoadingServices || !types.length || !selectedTypeId || !formClients.some((client) => client.active) || !services.length} type="submit">{pdfParseState === 'reading' ? 'Lendo PDF...' : isSaving ? 'Validando e enviando...' : 'Enviar nota fiscal'}</button></div>
        </form>
      )}

      {deactivatingNote && (
        <form className="nf-deactivate-form" onSubmit={submitDeactivation}>
          <div className="management-form-heading"><div><p className="dashboard-card-index">DESATIVAÇÃO</p><h3>NF {deactivatingNote.numberNf || 'sem número'}</h3></div><button className="dashboard-close" onClick={() => setDeactivatingNote(null)} type="button" aria-label="Cancelar desativação">×</button></div>
          <label htmlFor="nf-deactivation-reason">Motivo da desativação</label>
          <textarea id="nf-deactivation-reason" maxLength={500} minLength={5} name="reason" required rows={3} />
          <p className="management-hint">A desativação é permanente e registra a data, o usuário e o motivo.</p>
          <div className="management-form-actions"><button className="management-secondary" onClick={() => setDeactivatingNote(null)} type="button">Cancelar</button><button className="management-danger" disabled={isSaving} type="submit">{isSaving ? 'Desativando...' : 'Confirmar desativação'}</button></div>
        </form>
      )}

      <form className="nf-filters" onSubmit={applyFilters}>
        <div className="nf-filter-heading"><div><p className="dashboard-card-index">CONSULTA</p><h3>Filtrar notas</h3></div><label>Status<select value={draftFilters.status} onChange={(event) => setDraftFilters({ ...draftFilters, status: event.target.value as Filters['status'] })}><option value="active">Ativas</option><option value="inactive">Inativas</option><option value="cancelled">Canceladas</option></select></label></div>
        <div className="nf-filter-grid">
          <label>Número da NF<input value={draftFilters.note_number} onChange={(event) => setDraftFilters({ ...draftFilters, note_number: event.target.value })} /></label>
          <label>Chave de acesso<input maxLength={50} value={draftFilters.access_key} onChange={(event) => setDraftFilters({ ...draftFilters, access_key: event.target.value })} /></label>
          <label>Valor mínimo<input min="0" step="0.01" type="number" value={draftFilters.min_value} onChange={(event) => setDraftFilters({ ...draftFilters, min_value: event.target.value })} /></label>
          <label>Valor máximo<input min="0" step="0.01" type="number" value={draftFilters.max_value} onChange={(event) => setDraftFilters({ ...draftFilters, max_value: event.target.value })} /></label>
          <label>Emissão a partir de<input type="date" value={draftFilters.start_date} onChange={(event) => setDraftFilters({ ...draftFilters, start_date: event.target.value })} /></label>
          <label>Emissão até<input type="date" value={draftFilters.end_date} onChange={(event) => setDraftFilters({ ...draftFilters, end_date: event.target.value })} /></label>
        </div>
        <div className="nf-filter-actions"><button className="management-secondary" onClick={resetFilters} type="button">Limpar filtros</button><button className="management-primary" type="submit">Aplicar filtros</button></div>
      </form>

      <div className="nf-list-heading"><div><p className="dashboard-card-index">REGISTROS FISCAIS</p><h3>Notas {filters.status === 'active' ? 'ativas' : filters.status === 'inactive' ? 'inativas' : 'canceladas'}</h3></div><button className="nf-refresh" disabled={isLoading} onClick={() => setRefreshKey((key) => key + 1)} type="button" title="Atualizar lista">Atualizar</button></div>
      {loadErrorMessage && (
        <div className="api-error-banner" role="alert">
          <div className="api-error-banner-body">
            <strong>Falha ao carregar notas fiscais da API</strong>
            <span>{loadErrorMessage}</span>
          </div>
          <button
            className="api-error-retry"
            onClick={() => setRefreshKey((v) => v + 1)}
            type="button"
          >
            Tentar novamente
          </button>
        </div>
      )}
      <div className="dashboard-table-scroll nf-table-scroll" role="region" aria-label="Lista de notas fiscais" tabIndex={0}>
        <table className="dashboard-table nf-table">
          <thead>
            <tr>
              <th scope="col">Nota</th>
              <th scope="col">Cliente</th>
              <th scope="col">Valor</th>
              <th scope="col" style={{ textAlign: 'right' }}></th>
            </tr>
          </thead>
          <tbody>
            {notes.map((note) => {
              const isExpanded = expandedNoteId === note.id
              const clientName = clientNames.get(note.thirdPartyClientId) || `Cliente ${note.thirdPartyClientId.slice(0, 8)}`
              return <Fragment key={note.id}>
              <tr
                className={`is-clickable ${isExpanded ? 'is-expanded' : ''}`}
                onClick={() => toggleNoteDetails(note.id)}
                role="button"
                tabIndex={0}
                aria-expanded={isExpanded}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    toggleNoteDetails(note.id)
                  }
                }}
              >
              <td>
                <span className={`table-chevron ${isExpanded ? 'is-open' : ''}`}>▶</span>
                <strong className="nf-cell-truncate" title={`Nota ${note.numberNf || 'sem número'}`}>{note.numberNf || 'Sem número'}</strong>
              </td>
              <td><span className="nf-cell-truncate" title={clientName}>{clientName}</span></td>
              <td className="nf-money">{displayMoney(note.totalValue)}</td>
              <td style={{ textAlign: 'right' }}></td>
            </tr>
            {isExpanded && <tr className="nf-details-row"><td colSpan={4}>
              <div className="nf-details-container" onClick={(e) => e.stopPropagation()}>
                <div className="nf-details-grid">
                  <div><span>Data de Emissão</span><strong>{displayDate(note.emissionDate)}</strong></div>
                  <div><span>Situação</span><strong><span className={`management-status ${note.active ? 'is-active' : 'is-inactive'}`}>{note.active ? 'Ativa' : note.cancelDate ? 'Cancelada' : 'Inativa'}</span></strong></div>
                  <div className="nf-details-full"><span>Chave de acesso</span><strong className="nf-mono">{note.acessKey || 'Sem chave'}</strong></div>
                  <div className="nf-details-file">
                    <span>Arquivo PDF</span>
                    <strong className={`nf-file-status ${note.hasFile ? 'is-attached' : 'is-missing'}`}>{note.hasFile ? `Anexado${note.pathFile ? ` · ${note.pathFile.split('/').pop()}` : ''}` : 'Sem anexo'}</strong>
                    <div className="nf-file-actions">
                      {note.hasFile && (
                        <button type="button" onClick={() => void openNfFile(note, false)} title="Visualizar PDF">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                          Ver
                        </button>
                      )}
                      {note.hasFile && (
                        <button type="button" onClick={() => void openNfFile(note, true)} title="Baixar PDF">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="7 10 12 15 17 10" />
                            <line x1="12" y1="15" x2="12" y2="3" />
                          </svg>
                          Baixar
                        </button>
                      )}
                      {canMutateNf && note.hasFile && (
                        <button className="nf-send-email-btn" disabled={sendingEmailNoteId === note.id} type="button" onClick={() => openEmailModal(note)} title="Enviar por e-mail">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <rect width="20" height="16" x="2" y="4" rx="2" />
                            <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                          </svg>
                          {sendingEmailNoteId === note.id ? 'Enviando...' : 'Enviar por e-mail'}
                        </button>
                      )}
                      {canMutateNf && (
                        <label className="nf-file-repair" title="Substituir ou anexar novo PDF">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                          </svg>
                          Anexar PDF
                          <input accept="application/pdf,.pdf" onChange={(event) => { void replaceNfFile(note, event.currentTarget.files?.[0] ?? null); event.currentTarget.value = '' }} type="file" />
                        </label>
                      )}
                    </div>
                  </div>
                  {note.deactivationReason && <div className="nf-details-full"><span>Motivo da desativação</span><strong>{note.deactivationReason}</strong></div>}
                  {canMutateNf && (note.active && !note.cancelDate || !note.active) && (
                    <div className="nf-details-actions">
                      {note.active && !note.cancelDate ? <button className="nf-deactivate-button" onClick={() => { setError(''); setDeactivatingNote(note) }} type="button">Desativar nota</button> : !note.active ? <button className="nf-activate-button" onClick={() => void activateNf(note)} type="button">Reativar nota</button> : null}
                    </div>
                  )}
                </div>
              </div>
            </td></tr>}
            </Fragment>
            })}
            {!isLoading && !notes.length && (
              <tr>
                <td className="dashboard-table-empty" colSpan={4}>
                  {loadErrorMessage
                    ? 'Não foi possível carregar as notas fiscais devido a uma falha na API.'
                    : 'Nenhuma nota fiscal cadastrada neste espaço ainda.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="nf-pagination">
        <div className="nf-pagination-summary" aria-live="polite"><span>{isLoading ? 'Carregando...' : `${firstRecord}–${lastRecord} de ${pagination.total}`}</span><label htmlFor="nf-page-size">Itens por página</label><select id="nf-page-size" value={limit} onChange={(event) => { setLimit(Number(event.target.value)); setPage(1) }}>{pageSizes.map((size) => <option key={size} value={size}>{size}</option>)}</select></div>
        <nav className="dashboard-page-controls" aria-label="Paginação das notas fiscais">
          <button aria-label="Primeira página de notas" disabled={page <= 1 || isLoading} onClick={() => setPage(1)} type="button">«</button>
          <button aria-label="Página anterior de notas" disabled={page <= 1 || isLoading} onClick={() => setPage((current) => Math.max(1, current - 1))} type="button">‹</button>
          <span aria-current="page">{pagination.page} / {Math.max(pagination.totalPages, 1)}</span>
          <button aria-label="Próxima página de notas" disabled={!pagination.hasMore || isLoading} onClick={() => setPage((current) => current + 1)} type="button">›</button>
          <button aria-label="Última página de notas" disabled={page >= pagination.totalPages || isLoading} onClick={() => setPage(pagination.totalPages)} type="button">»</button>
        </nav>
      </div>
      {previewNote && (
        <div className="nf-preview-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeNfPreview() }}>
          <section aria-label={`Visualização da nota ${previewNote.numberNf || ''}`} aria-modal="true" className="nf-preview-modal" role="dialog">
            <header className="nf-preview-header">
              <div><p className="dashboard-card-index">VISUALIZAÇÃO</p><h3>Nota fiscal {previewNote.numberNf || 'sem número'}</h3></div>
              <button className="dashboard-close" onClick={closeNfPreview} type="button" aria-label="Fechar visualização">×</button>
            </header>
            {isPreviewLoading ? <div className="nf-preview-loading">Carregando PDF...</div> : previewUrl ? <iframe className="nf-preview-frame" src={previewUrl} title={`Nota fiscal ${previewNote.numberNf || ''}`} /> : <p className="nf-preview-loading">{previewError || 'Não foi possível carregar o PDF.'}</p>}
            <footer className="nf-preview-actions">
              <button className="management-secondary" onClick={() => void openNfFile(previewNote, true)} type="button">Baixar PDF</button>
              <button className="management-primary" onClick={closeNfPreview} type="button">Fechar</button>
            </footer>
          </section>
        </div>
      )}

      {emailModalNote && (
        <div className="nf-preview-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeEmailModal() }}>
          <section aria-label="Enviar nota fiscal por e-mail" aria-modal="true" className="nf-preview-modal nf-email-modal" role="dialog">
            <header className="nf-preview-header">
              <div><p className="dashboard-card-index">COMUNICAÇÃO</p><h3>Enviar NF {emailModalNote.numberNf || 'sem número'} por e-mail</h3></div>
              <button className="dashboard-close" onClick={closeEmailModal} type="button" aria-label="Fechar modal de envio">×</button>
            </header>
            <form onSubmit={(e) => void handleSendEmail(e)} className="nf-email-form">
              <p className="nf-email-desc">
                Informe o e-mail de destino para enviar o PDF da Nota Fiscal usando o template oficial protegido da plataforma.
              </p>
              <div className="nf-email-summary">
                <div><span>Nota Fiscal</span><strong>Nº {emailModalNote.numberNf || 'Sem número'}</strong></div>
                <div><span>Cliente</span><strong>{clientNames.get(emailModalNote.thirdPartyClientId) || 'Cliente'}</strong></div>
                <div><span>Valor</span><strong>{displayMoney(emailModalNote.totalValue)}</strong></div>
                <div><span>Emissão</span><strong>{displayDate(emailModalNote.emissionDate)}</strong></div>
              </div>
              <label htmlFor="nf-destination-email">
                E-mail de destino
                <input
                  id="nf-destination-email"
                  type="email"
                  required
                  placeholder="exemplo@cliente.com"
                  value={emailModalDestination}
                  onChange={(e) => setEmailModalDestination(e.target.value)}
                  autoFocus
                />
              </label>
              <p className="nf-email-security-note">
                Envio via <strong>{emailSenderLabel}</strong>. Os dados da empresa emissora, Reply-To e chave PIX (se configurada) são inseridos automaticamente a partir do cadastro verificado em <strong>Minha Empresa</strong>.
              </p>
              <footer className="nf-preview-actions">
                <button className="management-secondary" onClick={closeEmailModal} type="button" disabled={isSendingEmail}>Cancelar</button>
                <button className="management-primary" type="submit" disabled={isSendingEmail}>
                  {isSendingEmail ? 'Enviando e-mail...' : 'Confirmar e Enviar'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </section>
  )
}

export default NfPanel