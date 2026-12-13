import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { ApiRequestError } from './services/api'
import {
  formatCentsBRL,
  formatDateBR,
  listCostCenters,
  listFinancialCategories,
  parseCurrencyInputToCents,
  type CostCenter,
  type FinancialCategory,
} from './services/finance'
import {
  convertReceiptToPayable,
  createReceipt,
  deleteReceipt,
  downloadReceiptsExport,
  fetchReceiptFileBlobUrl,
  listReceipts,
  replaceReceiptFile,
  updateReceipt,
  type ExpenseReceipt,
  type ReceiptCategory,
  type ReimbursementStatus,
} from './services/receipts'
import { notifyError, notifySuccess } from './services/toast'
import { TabGuideButton } from './TabGuideModal'
import { formatBytesCompact, prepareReceiptAttachment } from './utils/imageCompress'
import './ReceiptsPanel.css'

type ReceiptsPanelProps = {
  token: string
  role: string
  accountType?: 'business' | 'personal'
  onLogout: () => void
}

const CATEGORY_OPTIONS: Array<{ value: ReceiptCategory; label: string }> = [
  { value: 'fuel', label: 'Combustível' },
  { value: 'meals', label: 'Refeições' },
  { value: 'transport', label: 'Transporte' },
  { value: 'lodging', label: 'Hospedagem' },
  { value: 'supplies', label: 'Materiais' },
  { value: 'maintenance', label: 'Manutenção' },
  { value: 'other', label: 'Outros' },
]

const STATUS_LABELS: Record<ReimbursementStatus, string> = {
  none: 'Avulso',
  pending: 'Pendente de prestação',
  accounted: 'Prestado / Lançado',
  reimbursed: 'Reembolsado',
}

function getTodayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function formatCentsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',')
}

function CategoryIcon({ category }: { category: ReceiptCategory }) {
  switch (category) {
    case 'fuel':
      return (
        <svg aria-hidden="true" fill="none" height="14" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" viewBox="0 0 24 24" width="14">
          <path d="M3 22V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16H3Z" />
          <path d="M6 8h6v4H6z" />
          <path d="M15 9l3.5-3.5M18 6v10a2 2 0 0 0 2 2 1 1 0 0 0 1-1V9.5L18.5 7" />
        </svg>
      )
    case 'meals':
      return (
        <svg aria-hidden="true" fill="none" height="14" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" viewBox="0 0 24 24" width="14">
          <path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M17 3v18M17 3c2.5 2 3 5.5 3 8h-3" />
        </svg>
      )
    case 'transport':
      return (
        <svg aria-hidden="true" fill="none" height="14" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" viewBox="0 0 24 24" width="14">
          <path d="M5 17H3v-5l2-5h14l2 5v5h-2" />
          <circle cx="7.5" cy="17" r="2.2" />
          <circle cx="16.5" cy="17" r="2.2" />
        </svg>
      )
    case 'lodging':
      return (
        <svg aria-hidden="true" fill="none" height="14" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" viewBox="0 0 24 24" width="14">
          <path d="M3 20V8M3 16h18v4M3 12h11a3 3 0 0 1 3 3v1M8 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" />
        </svg>
      )
    case 'supplies':
      return (
        <svg aria-hidden="true" fill="none" height="14" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" viewBox="0 0 24 24" width="14">
          <path d="M21 8l-9-5-9 5 9 5 9-5Z" />
          <path d="M3 8v8l9 5 9-5V8" />
        </svg>
      )
    case 'maintenance':
      return (
        <svg aria-hidden="true" fill="none" height="14" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" viewBox="0 0 24 24" width="14">
          <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.3 2.3-2.2-2.2 2.5-2.5Z" />
        </svg>
      )
    default:
      return (
        <svg aria-hidden="true" fill="none" height="14" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9" viewBox="0 0 24 24" width="14">
          <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
          <path d="M9 8h6M9 12h6" />
        </svg>
      )
  }
}

function getCategoryLabel(category: ReceiptCategory): string {
  return CATEGORY_OPTIONS.find((item) => item.value === category)?.label ?? 'Outros'
}

export default function ReceiptsPanel({
  token,
  role,
  accountType = 'business',
  onLogout,
}: ReceiptsPanelProps) {
  const canCreateOrEdit = role !== 'observer' && role !== ''
  const isColaborator = role === 'colaborator'
  const canConvertPayable = role === 'company_admin' || role === 'finance'

  const [isLoading, setIsLoading] = useState(true)
  const [isMutating, setIsMutating] = useState(false)
  const [isExporting, setIsExporting] = useState<'csv' | 'zip' | null>(null)

  const [receipts, setReceipts] = useState<ExpenseReceipt[]>([])
  const [total, setTotal] = useState(0)
  const [totalPagesCount, setTotalPagesCount] = useState(1)
  const [totalAmountCents, setTotalAmountCents] = useState(0)
  const [pendingReimbursementCents, setPendingReimbursementCents] = useState(0)
  const [pendingCount, setPendingCount] = useState(0)
  const [summaryWithFileCount, setSummaryWithFileCount] = useState(0)
  const [page, setPage] = useState(1)
  const [costCenters, setCostCenters] = useState<CostCenter[]>([])
  const [expenseCategories, setExpenseCategories] = useState<FinancialCategory[]>([])

  // Filters
  const [filterCategory, setFilterCategory] = useState<'' | ReceiptCategory>('')
  const [filterStatus, setFilterStatus] = useState<'' | ReimbursementStatus>('')
  const [filterHasFile, setFilterHasFile] = useState<'' | 'true' | 'false'>('')
  const [filterStartDate, setFilterStartDate] = useState('')
  const [filterEndDate, setFilterEndDate] = useState('')
  const [filterSearch, setFilterSearch] = useState('')

  // Form modal (create / edit)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingReceipt, setEditingReceipt] = useState<ExpenseReceipt | null>(null)
  const [formTitle, setFormTitle] = useState('')
  const [formCategory, setFormCategory] = useState<ReceiptCategory>('fuel')
  const [formExpenseDate, setFormExpenseDate] = useState(getTodayIso())
  const [formAmount, setFormAmount] = useState('')
  const [formMerchant, setFormMerchant] = useState('')
  const [formCostCenterId, setFormCostCenterId] = useState('')
  const [formStatus, setFormStatus] = useState<ReimbursementStatus>('pending')
  const [formNotes, setFormNotes] = useState('')
  const [preparedFile, setPreparedFile] = useState<{
    file: File
    info: string
  } | null>(null)
  const [isPreparingFile, setIsPreparingFile] = useState(false)

  // Preview modal
  const [previewReceipt, setPreviewReceipt] = useState<ExpenseReceipt | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewMime, setPreviewMime] = useState('')
  const [isPreviewLoading, setIsPreviewLoading] = useState(false)

  // Convert-to-Payable modal
  const [convertingReceipt, setConvertingReceipt] = useState<ExpenseReceipt | null>(null)
  const [payableCategoryId, setPayableCategoryId] = useState('')
  const [payableCostCenterId, setPayableCostCenterId] = useState('')
  const [payableDueDate, setPayableDueDate] = useState(getTodayIso())
  const [payableDescription, setPayableDescription] = useState('')

  // Delete confirmation modal
  const [deletingReceipt, setDeletingReceipt] = useState<ExpenseReceipt | null>(null)

  const handleApiError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof ApiRequestError) {
        if (err.status === 401) {
          onLogout()
          return
        }
        notifyError(err.message || fallback)
        return
      }
      notifyError(err instanceof Error ? err.message : fallback)
    },
    [onLogout],
  )

  const loadData = useCallback(
    async (targetPage = page) => {
      setIsLoading(true)
      try {
        const res = await listReceipts(token, {
          page: targetPage,
          limit: 18,
          category: filterCategory || undefined,
          reimbursementStatus: filterStatus || undefined,
          hasFile:
            filterHasFile === 'true'
              ? true
              : filterHasFile === 'false'
                ? false
                : undefined,
          startDate: filterStartDate || undefined,
          endDate: filterEndDate || undefined,
          search: filterSearch.trim() || undefined,
        })
        setReceipts(res.receipts)
        setTotal(res.pagination.total)
        setTotalPagesCount(res.pagination.totalPages)
        setTotalAmountCents(res.summary.totalAmountCents)
        setPendingReimbursementCents(res.summary.pendingAmountCents)
        setPendingCount(res.summary.pendingCount)
        setSummaryWithFileCount(res.summary.withFileCount)
        setPage(res.pagination.page)
      } catch (err) {
        handleApiError(err, 'Não foi possível carregar os comprovantes.')
      } finally {
        setIsLoading(false)
      }
    },
    [
      filterCategory,
      filterEndDate,
      filterHasFile,
      filterSearch,
      filterStartDate,
      filterStatus,
      handleApiError,
      page,
      token,
    ],
  )

  useEffect(() => {
    let cancelled = false
    listReceipts(token, {
      page,
      limit: 18,
      category: filterCategory || undefined,
      reimbursementStatus: filterStatus || undefined,
      hasFile:
        filterHasFile === 'true'
          ? true
          : filterHasFile === 'false'
            ? false
            : undefined,
      startDate: filterStartDate || undefined,
      endDate: filterEndDate || undefined,
      search: filterSearch.trim() || undefined,
    })
      .then((res) => {
        if (cancelled) return
        setReceipts(res.receipts)
        setTotal(res.pagination.total)
        setTotalPagesCount(res.pagination.totalPages)
        setTotalAmountCents(res.summary.totalAmountCents)
        setPendingReimbursementCents(res.summary.pendingAmountCents)
        setPendingCount(res.summary.pendingCount)
        setSummaryWithFileCount(res.summary.withFileCount)
      })
      .catch((err) => {
        if (!cancelled) {
          handleApiError(err, 'Não foi possível carregar os comprovantes.')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [
    filterCategory,
    filterEndDate,
    filterHasFile,
    filterSearch,
    filterStartDate,
    filterStatus,
    handleApiError,
    page,
    token,
  ])

  // Load cost centers & expense categories for modals when permitted
  useEffect(() => {
    if (isColaborator) return
    let cancelled = false
    void (async () => {
      try {
        const [ccRes, catRes] = await Promise.all([
          listCostCenters(token),
          listFinancialCategories(token),
        ])
        if (cancelled) return
        setCostCenters(ccRes.costCenters.filter((c) => c.active))
        setExpenseCategories(
          catRes.categories.filter(
            (c) => c.active && c.kind !== 'revenue' && c.kind !== 'transfer',
          ),
        )
      } catch {
        // Silencioso para não bloquear quem apenas registra comprovantes
      }
    })()
    return () => {
      cancelled = true
    }
  }, [isColaborator, token])

  // Cleanup preview object URL on unmount / close
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  function openCreateModal() {
    setEditingReceipt(null)
    setFormTitle('')
    setFormCategory('fuel')
    setFormExpenseDate(getTodayIso())
    setFormAmount('')
    setFormMerchant('')
    setFormCostCenterId('')
    setFormStatus(accountType === 'personal' ? 'none' : 'pending')
    setFormNotes('')
    setPreparedFile(null)
    setIsFormOpen(true)
  }

  function openEditModal(rec: ExpenseReceipt) {
    setEditingReceipt(rec)
    setFormTitle(rec.title)
    setFormCategory(rec.category)
    setFormExpenseDate(rec.expenseDate)
    setFormAmount(formatCentsToInput(rec.amountCents))
    setFormMerchant(rec.merchantName ?? '')
    setFormCostCenterId(rec.costCenterId ?? '')
    setFormStatus(rec.reimbursementStatus)
    setFormNotes(rec.notes ?? '')
    setPreparedFile(null)
    setIsFormOpen(true)
  }

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0]
    e.target.value = ''
    if (!picked) return
    setIsPreparingFile(true)
    try {
      const prepared = await prepareReceiptAttachment(picked)
      const info = prepared.isPdf
        ? `PDF validado · ${formatBytesCompact(prepared.finalBytes)}`
        : `Foto otimizada: ${formatBytesCompact(prepared.originalBytes)} → ${formatBytesCompact(prepared.finalBytes)} · EXIF/GPS removido`
      setPreparedFile({ file: prepared.file, info })
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Arquivo inválido.')
    } finally {
      setIsPreparingFile(false)
    }
  }

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault()
    let amountCents: number
    try {
      amountCents = parseCurrencyInputToCents(formAmount)
      if (amountCents <= 0) {
        notifyError('Informe um valor maior que zero.')
        return
      }
    } catch {
      notifyError('Informe um valor válido (ex.: 89,50).')
      return
    }

    setIsMutating(true)
    try {
      if (editingReceipt) {
        await updateReceipt(token, editingReceipt.id, {
          title: formTitle.trim(),
          category: formCategory,
          expenseDate: formExpenseDate,
          amountCents,
          merchantName: formMerchant.trim() || null,
          costCenterId: formCostCenterId || null,
          reimbursementStatus: formStatus,
          notes: formNotes.trim() || null,
        })
        if (preparedFile) {
          await replaceReceiptFile(token, editingReceipt.id, preparedFile.file)
        }
        notifySuccess('Comprovante atualizado com sucesso.')
      } else {
        await createReceipt(
          token,
          {
            title: formTitle.trim(),
            category: formCategory,
            expenseDate: formExpenseDate,
            amountCents,
            merchantName: formMerchant.trim() || null,
            costCenterId: formCostCenterId || null,
            reimbursementStatus: formStatus,
            notes: formNotes.trim() || null,
          },
          preparedFile?.file ?? null,
        )
        notifySuccess('Comprovante registrado com sucesso.')
      }
      setIsFormOpen(false)
      await loadData(editingReceipt ? page : 1)
    } catch (err) {
      handleApiError(err, 'Falha ao salvar comprovante.')
    } finally {
      setIsMutating(false)
    }
  }

  async function openPreview(rec: ExpenseReceipt) {
    if (!rec.hasFile) return
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
      setPreviewUrl(null)
    }
    setPreviewReceipt(rec)
    setPreviewMime(rec.mimeType || '')
    setIsPreviewLoading(true)
    try {
      const { blobUrl, contentType } = await fetchReceiptFileBlobUrl(token, rec.id)
      setPreviewUrl(blobUrl)
      setPreviewMime(contentType)
    } catch (err) {
      setPreviewReceipt(null)
      handleApiError(err, 'Não foi possível abrir o anexo.')
    } finally {
      setIsPreviewLoading(false)
    }
  }

  function closePreview() {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
    }
    setPreviewUrl(null)
    setPreviewReceipt(null)
  }

  function openConvertModal(rec: ExpenseReceipt) {
    setConvertingReceipt(rec)
    setPayableCategoryId(expenseCategories[0]?.id ?? '')
    setPayableCostCenterId(rec.costCenterId ?? '')
    setPayableDueDate(getTodayIso())
    setPayableDescription([rec.title, rec.merchantName].filter(Boolean).join(' — '))
  }

  async function handleConvertSubmit(e: FormEvent) {
    e.preventDefault()
    if (!convertingReceipt || !payableCategoryId) return
    setIsMutating(true)
    try {
      await convertReceiptToPayable(token, convertingReceipt.id, {
        categoryId: payableCategoryId,
        costCenterId: payableCostCenterId || null,
        dueDate: payableDueDate || undefined,
        description: payableDescription.trim() || undefined,
      })
      notifySuccess('Título a pagar criado no Financeiro com sucesso.')
      setConvertingReceipt(null)
      await loadData(page)
    } catch (err) {
      handleApiError(err, 'Não foi possível lançar no Financeiro.')
    } finally {
      setIsMutating(false)
    }
  }

  async function confirmDelete() {
    if (!deletingReceipt) return
    setIsMutating(true)
    try {
      await deleteReceipt(token, deletingReceipt.id)
      notifySuccess('Comprovante removido.')
      setDeletingReceipt(null)
      await loadData(page)
    } catch (err) {
      handleApiError(err, 'Falha ao remover comprovante.')
    } finally {
      setIsMutating(false)
    }
  }

  async function handleExport(format: 'csv' | 'zip') {
    setIsExporting(format)
    try {
      await downloadReceiptsExport(token, format, {
        category: filterCategory || undefined,
        reimbursementStatus: filterStatus || undefined,
        hasFile:
          filterHasFile === 'true'
            ? true
            : filterHasFile === 'false'
              ? false
              : undefined,
        startDate: filterStartDate || undefined,
        endDate: filterEndDate || undefined,
        search: filterSearch.trim() || undefined,
      })
      notifySuccess(
        format === 'zip'
          ? 'Pacote ZIP para prestação de contas baixado.'
          : 'Planilha CSV de comprovantes baixada.',
      )
    } catch (err) {
      handleApiError(err, 'Falha ao exportar comprovantes.')
    } finally {
      setIsExporting(null)
    }
  }

  const totalPages = Math.max(1, totalPagesCount)

  return (
    <section aria-label="Comprovantes e Despesas" className="rec-view">
      <div className="rec-heading">
        <div>
          <h2>Comprovantes & Despesas</h2>
          <p>
            Guarde cupons de combustível, refeições, pedágios e recibos para prestação de contas e envio contábil.
          </p>
        </div>
        <div className="rec-heading-actions">
          <TabGuideButton tabId="receipts" />
          <button
            className="rec-btn"
            disabled={isExporting !== null || total === 0}
            onClick={() => void handleExport('csv')}
            type="button"
          >
            {isExporting === 'csv' ? 'Gerando CSV...' : 'Exportar CSV'}
          </button>
          <button
            className="rec-btn"
            disabled={isExporting !== null || total === 0}
            onClick={() => void handleExport('zip')}
            type="button"
          >
            {isExporting === 'zip' ? 'Montando ZIP...' : 'Pacote ZIP'}
          </button>
          {canCreateOrEdit && (
            <button className="rec-btn is-primary" onClick={openCreateModal} type="button">
              + Novo Comprovante
            </button>
          )}
        </div>
      </div>

      <div className="rec-kpi-grid">
        <article className="rec-kpi-card is-accent">
          <small>Total acumulado (filtro)</small>
          <strong>{formatCentsBRL(totalAmountCents)}</strong>
          <span>{total} {total === 1 ? 'comprovante' : 'comprovantes'}</span>
        </article>
        <article className="rec-kpi-card is-warn">
          <small>Pendente de prestação</small>
          <strong>{formatCentsBRL(pendingReimbursementCents)}</strong>
          <span>
            {pendingCount} {pendingCount === 1 ? 'pendente' : 'pendentes'} de acerto
          </span>
        </article>
        <article className="rec-kpi-card">
          <small>Com anexo no filtro</small>
          <strong>{summaryWithFileCount} de {total}</strong>
          <span>Fotos otimizadas e PDFs</span>
        </article>
        <article className="rec-kpi-card">
          <small>Visibilidade</small>
          <strong>{isColaborator ? 'Pessoal' : 'Equipe'}</strong>
          <span>
            {isColaborator
              ? 'Seus próprios comprovantes'
              : 'Visão consolidada da unidade'}
          </span>
        </article>
      </div>

      <div className="rec-card">
        <div className="rec-chips-row" role="group" aria-label="Filtrar por categoria">
          <button
            className={`rec-chip ${filterCategory === '' ? 'is-active' : ''}`}
            onClick={() => {
              setFilterCategory('')
              setPage(1)
            }}
            type="button"
          >
            Todas categorias
          </button>
          {CATEGORY_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              className={`rec-chip ${filterCategory === opt.value ? 'is-active' : ''}`}
              onClick={() => {
                setFilterCategory(opt.value)
                setPage(1)
              }}
              type="button"
            >
              <CategoryIcon category={opt.value} />
              {opt.label}
            </button>
          ))}
        </div>

        <div className="rec-filter-grid">
          <label className="rec-field">
            Buscar
            <input
              onChange={(e) => {
                setFilterSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Título ou estabelecimento..."
              type="search"
              value={filterSearch}
            />
          </label>
          <label className="rec-field">
            Status
            <select
              onChange={(e) => {
                setFilterStatus(e.target.value as '' | ReimbursementStatus)
                setPage(1)
              }}
              value={filterStatus}
            >
              <option value="">Todos</option>
              <option value="pending">Pendente</option>
              <option value="accounted">Prestado / Lançado</option>
              <option value="reimbursed">Reembolsado</option>
              <option value="none">Avulso</option>
            </select>
          </label>
          <label className="rec-field">
            Anexo
            <select
              onChange={(e) => {
                setFilterHasFile(e.target.value as '' | 'true' | 'false')
                setPage(1)
              }}
              value={filterHasFile}
            >
              <option value="">Com ou sem anexo</option>
              <option value="true">Somente com foto/PDF</option>
              <option value="false">Sem anexo</option>
            </select>
          </label>
          <label className="rec-field">
            Data inicial
            <input
              onChange={(e) => {
                setFilterStartDate(e.target.value)
                setPage(1)
              }}
              type="date"
              value={filterStartDate}
            />
          </label>
          <label className="rec-field">
            Data final
            <input
              onChange={(e) => {
                setFilterEndDate(e.target.value)
                setPage(1)
              }}
              type="date"
              value={filterEndDate}
            />
          </label>
          <button
            className="rec-btn"
            onClick={() => {
              setFilterCategory('')
              setFilterStatus('')
              setFilterHasFile('')
              setFilterStartDate('')
              setFilterEndDate('')
              setFilterSearch('')
              setPage(1)
            }}
            type="button"
          >
            Limpar
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="rec-empty">
          <h3>Carregando comprovantes...</h3>
        </div>
      ) : receipts.length === 0 ? (
        <div className="rec-empty">
          <h3>Nenhum comprovante encontrado</h3>
          <p>
            {canCreateOrEdit
              ? 'Registre cupons de gasolina, refeições ou recibos diversos com foto ou PDF para manter a prestação de contas pronta.'
              : 'Nenhum lançamento encontrado com os filtros aplicados.'}
          </p>
          {canCreateOrEdit && (
            <button className="rec-btn is-primary" onClick={openCreateModal} type="button">
              + Novo Comprovante
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="rec-cards-grid">
            {receipts.map((rec) => {
              const isPdf = rec.mimeType === 'application/pdf'
              return (
                <article className="rec-item-card" key={rec.id}>
                  <div>
                    <div className="rec-item-top">
                      <span className="rec-cat-pill">
                        <CategoryIcon category={rec.category} />
                        {getCategoryLabel(rec.category)}
                      </span>
                      <span className={`rec-status-pill is-${rec.reimbursementStatus}`}>
                        {STATUS_LABELS[rec.reimbursementStatus]}
                      </span>
                    </div>
                    <h3 className="rec-item-title" style={{ marginTop: 10 }}>
                      {rec.title}
                    </h3>
                    <div className="rec-item-meta" style={{ marginTop: 6 }}>
                      <span>Data: {formatDateBR(rec.expenseDate)}</span>
                      {rec.merchantName && <span>Local: {rec.merchantName}</span>}
                      {rec.costCenterName && <span>Centro: {rec.costCenterName}</span>}
                      {!isColaborator && rec.authorName && (
                        <span>Enviado por: {rec.authorName}</span>
                      )}
                      {rec.entryId && (
                        <span style={{ color: 'var(--success-text)', fontWeight: 650 }}>
                          ✓ Lançado no Contas a Pagar
                        </span>
                      )}
                    </div>
                    {rec.notes && (
                      <p className="rec-item-notes" style={{ marginTop: 8 }}>
                        {rec.notes}
                      </p>
                    )}
                  </div>

                  <div className="rec-item-footer">
                    <div className="rec-amount-row">
                      <strong>{formatCentsBRL(rec.amountCents)}</strong>
                      <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                        {rec.hasFile
                          ? `${isPdf ? 'PDF' : 'Foto'}${rec.fileSizeBytes ? ` · ${formatBytesCompact(rec.fileSizeBytes)}` : ''}`
                          : 'Sem anexo'}
                      </span>
                    </div>

                    <div className="rec-item-actions">
                      {rec.hasFile && (
                        <button
                          className="rec-btn is-sm"
                          onClick={() => void openPreview(rec)}
                          type="button"
                        >
                          Ver {isPdf ? 'PDF' : 'foto'}
                        </button>
                      )}
                      {canCreateOrEdit && (
                        <button
                          className="rec-btn is-sm"
                          onClick={() => openEditModal(rec)}
                          type="button"
                        >
                          Editar
                        </button>
                      )}
                      {canConvertPayable && !rec.entryId && (
                        <button
                          className="rec-btn is-sm is-primary"
                          onClick={() => openConvertModal(rec)}
                          type="button"
                        >
                          Lançar no Financeiro
                        </button>
                      )}
                      {canCreateOrEdit && !rec.entryId && (
                        <button
                          className="rec-btn is-sm is-danger"
                          onClick={() => setDeletingReceipt(rec)}
                          type="button"
                        >
                          Excluir
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>

          {totalPages > 1 && (
            <div className="rec-pagination">
              <span>
                Página {page} de {totalPages} · {total} registros
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="rec-btn is-sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  type="button"
                >
                  Anterior
                </button>
                <button
                  className="rec-btn is-sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  type="button"
                >
                  Próxima
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal: Criar / Editar Comprovante */}
      {isFormOpen && (
        <div
          aria-label={editingReceipt ? 'Editar Comprovante' : 'Novo Comprovante'}
          aria-modal="true"
          className="rec-modal-backdrop"
          role="dialog"
        >
          <div className="rec-modal">
            <div className="rec-modal-header">
              <h3>{editingReceipt ? 'Editar Comprovante' : 'Novo Comprovante'}</h3>
              <button
                aria-label="Fechar modal"
                className="rec-modal-close"
                onClick={() => setIsFormOpen(false)}
                type="button"
              >
                ×
              </button>
            </div>
            <div className="rec-modal-body">
              <form className="rec-form-grid" onSubmit={(e) => void handleFormSubmit(e)}>
                <div className="rec-span-2">
                  <span style={{ display: 'block', fontSize: 12, fontWeight: 650, marginBottom: 8 }}>
                    Categoria da despesa *
                  </span>
                  <div className="rec-chips-row" style={{ marginBottom: 0 }}>
                    {CATEGORY_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        className={`rec-chip ${formCategory === opt.value ? 'is-active' : ''}`}
                        onClick={() => setFormCategory(opt.value)}
                        type="button"
                      >
                        <CategoryIcon category={opt.value} />
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="rec-field rec-span-2">
                  Anexo (foto da nota ou PDF)
                  <span className="rec-dropzone">
                    <input
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      capture="environment"
                      className="rec-file-input-hidden"
                      onChange={(e) => void handleFileSelect(e)}
                      type="file"
                    />
                    <span className="rec-file-trigger">
                      📎 {preparedFile ? preparedFile.file.name : editingReceipt?.fileOriginalName ? `Trocar (${editingReceipt.fileOriginalName})` : 'Selecionar foto ou PDF'}
                    </span>
                    <small>
                      JPEG, PNG, WEBP ou PDF (máx. 10 MB). Fotos são comprimidas localmente para até 1600 px com remoção de GPS/EXIF.
                    </small>
                  </span>
                  {isPreparingFile && (
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                      Otimizando imagem localmente...
                    </span>
                  )}
                  {preparedFile && (
                    <span className="rec-compress-badge">{preparedFile.info}</span>
                  )}
                </label>

                <label className="rec-field rec-span-2">
                  Título / Descrição curta *
                  <input
                    maxLength={160}
                    minLength={2}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="Ex.: Abastecimento entrega região sul"
                    required
                    value={formTitle}
                  />
                </label>

                <label className="rec-field">
                  Valor (R$) *
                  <input
                    inputMode="decimal"
                    onChange={(e) => setFormAmount(e.target.value)}
                    placeholder="Ex.: 145,90"
                    required
                    value={formAmount}
                  />
                </label>

                <label className="rec-field">
                  Data da despesa *
                  <input
                    onChange={(e) => setFormExpenseDate(e.target.value)}
                    required
                    type="date"
                    value={formExpenseDate}
                  />
                </label>

                <label className="rec-field">
                  Estabelecimento / Posto
                  <input
                    maxLength={160}
                    onChange={(e) => setFormMerchant(e.target.value)}
                    placeholder="Ex.: Auto Posto Shell"
                    value={formMerchant}
                  />
                </label>

                <label className="rec-field">
                  Status da prestação
                  <select
                    onChange={(e) => setFormStatus(e.target.value as ReimbursementStatus)}
                    value={formStatus}
                  >
                    <option value="pending">Pendente de prestação</option>
                    <option value="none">Avulso (controle interno)</option>
                    {!isColaborator && (
                      <>
                        <option value="accounted">Prestado / Lançado</option>
                        <option value="reimbursed">Reembolsado</option>
                      </>
                    )}
                  </select>
                </label>

                {!isColaborator && costCenters.length > 0 && (
                  <label className="rec-field rec-span-2">
                    Centro de custo (opcional)
                    <select
                      onChange={(e) => setFormCostCenterId(e.target.value)}
                      value={formCostCenterId}
                    >
                      <option value="">Sem centro de custo</option>
                      {costCenters.map((cc) => (
                        <option key={cc.id} value={cc.id}>
                          {cc.code} · {cc.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="rec-field rec-span-2">
                  Observações (km, placa, participantes, etc.)
                  <textarea
                    maxLength={1000}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Informações adicionais úteis para a conferência..."
                    value={formNotes}
                  />
                </label>

                <div className="rec-span-2" style={{ display: 'flex', justifyContent: 'end', gap: 8, marginTop: 4 }}>
                  <button className="rec-btn" onClick={() => setIsFormOpen(false)} type="button">
                    Cancelar
                  </button>
                  <button
                    className="rec-btn is-primary"
                    disabled={isMutating || isPreparingFile}
                    type="submit"
                  >
                    {isMutating ? 'Salvando...' : editingReceipt ? 'Salvar Alterações' : 'Registrar Comprovante'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Preview do Anexo */}
      {previewReceipt && (
        <div
          aria-label="Visualizar Comprovante"
          aria-modal="true"
          className="rec-modal-backdrop"
          role="dialog"
        >
          <div className="rec-modal is-wide">
            <div className="rec-modal-header">
              <h3>{previewReceipt.title}</h3>
              <button
                aria-label="Fechar visualização"
                className="rec-modal-close"
                onClick={closePreview}
                type="button"
              >
                ×
              </button>
            </div>
            <div className="rec-modal-body">
              <div className="rec-preview-frame">
                {isPreviewLoading || !previewUrl ? (
                  <span style={{ color: 'var(--muted)', fontSize: 13 }}>
                    Carregando arquivo protegido...
                  </span>
                ) : previewMime.includes('pdf') ? (
                  <iframe
                    className="rec-preview-pdf"
                    src={previewUrl}
                    title={previewReceipt.title}
                  />
                ) : (
                  <img
                    alt={previewReceipt.title}
                    className="rec-preview-img"
                    src={previewUrl}
                  />
                )}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                  {previewReceipt.fileOriginalName || 'Anexo'} · {formatCentsBRL(previewReceipt.amountCents)}
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  {previewUrl && (
                    <a
                      className="rec-btn is-sm"
                      download={previewReceipt.fileOriginalName || `comprovante-${previewReceipt.id}`}
                      href={previewUrl}
                    >
                      Baixar arquivo
                    </a>
                  )}
                  <button className="rec-btn is-sm" onClick={closePreview} type="button">
                    Fechar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Converter em Contas a Pagar */}
      {convertingReceipt && (
        <div
          aria-label="Lançar Comprovante no Financeiro"
          aria-modal="true"
          className="rec-modal-backdrop"
          role="dialog"
        >
          <div className="rec-modal">
            <div className="rec-modal-header">
              <h3>Lançar no Contas a Pagar</h3>
              <button
                aria-label="Fechar modal"
                className="rec-modal-close"
                onClick={() => setConvertingReceipt(null)}
                type="button"
              >
                ×
              </button>
            </div>
            <div className="rec-modal-body">
              <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--muted)' }}>
                Será gerado um título a pagar de{' '}
                <strong style={{ color: 'var(--heading)' }}>
                  {formatCentsBRL(convertingReceipt.amountCents)}
                </strong>{' '}
                vinculado permanentemente a este comprovante.
              </p>
              <form className="rec-form-grid" onSubmit={(e) => void handleConvertSubmit(e)}>
                <label className="rec-field rec-span-2">
                  Descrição do título *
                  <input
                    maxLength={240}
                    minLength={2}
                    onChange={(e) => setPayableDescription(e.target.value)}
                    required
                    value={payableDescription}
                  />
                </label>

                <label className="rec-field rec-span-2">
                  Categoria financeira (despesa) *
                  <select
                    onChange={(e) => setPayableCategoryId(e.target.value)}
                    required
                    value={payableCategoryId}
                  >
                    {expenseCategories.length === 0 ? (
                      <option value="">Carregue ou crie categorias no Financeiro</option>
                    ) : (
                      expenseCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.code} · {cat.name}
                        </option>
                      ))
                    )}
                  </select>
                </label>

                <label className="rec-field">
                  Data de vencimento *
                  <input
                    onChange={(e) => setPayableDueDate(e.target.value)}
                    required
                    type="date"
                    value={payableDueDate}
                  />
                </label>

                <label className="rec-field">
                  Centro de custo
                  <select
                    onChange={(e) => setPayableCostCenterId(e.target.value)}
                    value={payableCostCenterId}
                  >
                    <option value="">Sem centro de custo</option>
                    {costCenters.map((cc) => (
                      <option key={cc.id} value={cc.id}>
                        {cc.code} · {cc.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="rec-span-2" style={{ display: 'flex', justifyContent: 'end', gap: 8, marginTop: 4 }}>
                  <button className="rec-btn" onClick={() => setConvertingReceipt(null)} type="button">
                    Cancelar
                  </button>
                  <button
                    className="rec-btn is-primary"
                    disabled={isMutating || !payableCategoryId}
                    type="submit"
                  >
                    {isMutating ? 'Gerando título...' : 'Confirmar Lançamento'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirmar Exclusão */}
      {deletingReceipt && (
        <div
          aria-label="Excluir Comprovante"
          aria-modal="true"
          className="rec-modal-backdrop"
          role="dialog"
        >
          <div className="rec-modal">
            <div className="rec-modal-header">
              <h3>Excluir Comprovante</h3>
              <button
                aria-label="Fechar modal"
                className="rec-modal-close"
                onClick={() => setDeletingReceipt(null)}
                type="button"
              >
                ×
              </button>
            </div>
            <div className="rec-modal-body">
              <p style={{ margin: '0 0 16px', fontSize: 13 }}>
                Deseja remover o comprovante <strong>{deletingReceipt.title}</strong> ({formatCentsBRL(deletingReceipt.amountCents)})?
              </p>
              <div style={{ display: 'flex', justifyContent: 'end', gap: 8 }}>
                <button className="rec-btn" onClick={() => setDeletingReceipt(null)} type="button">
                  Cancelar
                </button>
                <button
                  className="rec-btn is-danger"
                  disabled={isMutating}
                  onClick={() => void confirmDelete()}
                  type="button"
                >
                  {isMutating ? 'Removendo...' : 'Confirmar Exclusão'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
