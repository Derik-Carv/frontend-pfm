import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { apiRequest, ApiRequestError } from './services/api'
import { updateMyCompanySettings } from './services/companies'
import { notifyError, notifySuccess, notifyWarning } from './services/toast'
import BoletoReminderModal from './BoletoReminderModal'
import FinanceImportModal from './FinanceImportModal'
import { TabGuideButton } from './TabGuideModal'
import {
  cancelFinancialEntry,
  createCostCenter,
  createEntryFromService,
  createFinancialAccount,
  createFinancialCategory,
  createFinancialEntry,
  createIdempotencyKey,
  downloadEntriesCsv,
  formatCentsBRL,
  formatDateBR,
  getAgingReport,
  getCashflowReport,
  getFinancialEntryDetail,
  listCostCenters,
  listFinanceCounterparties,
  listFinancialAccounts,
  listFinancialCategories,
  listFinancialEntries,
  parseCurrencyInputToCents,
  reverseFinancialSettlement,
  settleFinancialEntry,
  updateFinancialAccount,
  type AccountType,
  type AgingBucket,
  type AgingReport,
  type CashflowReport,
  type CategoryKind,
  type CostCenter,
  type EntryStatus,
  type EntryType,
  type FinanceCounterparty,
  type FinancialAccount,
  type FinancialCategory,
  type FinancialEntry,
  type FinancialSettlement,
  type PaymentMethod,
} from './services/finance'
import './FinancePanel.css'

type FinancePanelProps = {
  token: string
  role: string
  accountType?: 'business' | 'personal'
  allowManualFinanceCodes?: boolean
  onAllowManualCodesChange?: (allow: boolean) => void
  onLogout: () => void
}

type FinanceSubTab = 'summary' | 'entries' | 'structure'

type ServiceOption = {
  id: string
  serviceName: string
  price: string | number
  initialDate: string
  finishDate?: string | null
  clientId: string
}

type NfOption = {
  id: string
  numberNf: string | null
  totalValue: string
  servicesId: string
  active: boolean
}

const STATUS_LABELS: Record<EntryStatus, string> = {
  draft: 'Rascunho',
  pending: 'Em aberto',
  partially_paid: 'Parcial',
  paid: 'Liquidado',
  overdue: 'Vencido',
  cancelled: 'Cancelado',
}

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: 'PIX',
  boleto: 'Boleto',
  bank_transfer: 'Transferência (TED/DOC)',
  credit_card: 'Cartão de Crédito',
  debit_card: 'Cartão de Débito',
  cash: 'Dinheiro',
  other: 'Outro',
}

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: 'Conta Corrente',
  savings: 'Poupança',
  cash: 'Caixa Físico',
  gateway: 'Carteira / Gateway',
  credit_card: 'Cartão Corporativo',
}

const CATEGORY_KIND_LABELS: Record<CategoryKind, string> = {
  revenue: 'Receita',
  deduction: 'Dedução / Imposto',
  direct_cost: 'Custo Direto',
  operating_expense: 'Despesa Operacional',
  financial_result: 'Resultado Financeiro',
  transfer: 'Transferência',
}

type EntrySortOption =
  | 'default'
  | 'due_asc'
  | 'due_desc'
  | 'amount_desc'
  | 'amount_asc'
  | 'open_desc'

const ENTRY_SORT_LABELS: Record<EntrySortOption, string> = {
  default: 'Padrão (mais recentes)',
  due_asc: 'Vencimento mais próximo',
  due_desc: 'Vencimento mais distante',
  amount_desc: 'Maior valor líquido',
  amount_asc: 'Menor valor líquido',
  open_desc: 'Maior saldo em aberto',
}

function formatLocalDateIso(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getDatePresets() {
  const now = new Date()
  const today = formatLocalDateIso(now)
  const plus7 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7)
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const thisMonthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1)
  const nextMonthEnd = new Date(now.getFullYear(), now.getMonth() + 2, 0)
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0)
  return {
    today,
    next7Days: formatLocalDateIso(plus7),
    thisMonthFrom: formatLocalDateIso(thisMonthStart),
    thisMonthTo: formatLocalDateIso(thisMonthEnd),
    nextMonthFrom: formatLocalDateIso(nextMonthStart),
    nextMonthTo: formatLocalDateIso(nextMonthEnd),
    lastMonthFrom: formatLocalDateIso(lastMonthStart),
    lastMonthTo: formatLocalDateIso(lastMonthEnd),
  }
}

function getMonthBounds() {
  const presets = getDatePresets()
  return {
    today: presets.today,
    from: presets.thisMonthFrom,
    to: presets.thisMonthTo,
  }
}

function parseOptionalCents(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  try {
    return parseCurrencyInputToCents(trimmed)
  } catch {
    return null
  }
}

function centsToInputValue(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',')
}

function AgingCard({ title, bucket }: { title: string; bucket: AgingBucket }) {
  const maxVal = Math.max(
    bucket.upcomingCents,
    bucket.overdue1to15Cents,
    bucket.overdue16to30Cents,
    bucket.overdue31to60Cents,
    bucket.overdue61PlusCents,
    1,
  )
  const rows: Array<{ label: string; value: number; overdue: boolean }> = [
    { label: 'A vencer', value: bucket.upcomingCents, overdue: false },
    { label: '1–15d atraso', value: bucket.overdue1to15Cents, overdue: true },
    { label: '16–30d atraso', value: bucket.overdue16to30Cents, overdue: true },
    { label: '31–60d atraso', value: bucket.overdue31to60Cents, overdue: true },
    { label: '> 60d atraso', value: bucket.overdue61PlusCents, overdue: true },
  ]

  return (
    <article className="fin-panel">
      <div className="fin-card-top">
        <h3>{title}</h3>
        <span className="fin-badge">
          Inadimplência: {(bucket.delinquencyRateBps / 100).toFixed(2)}% ({bucket.overdueCount}/{bucket.openCount})
        </span>
      </div>
      <div className="fin-aging-bars">
        {rows.map((r) => (
          <div className="fin-aging-row" key={r.label}>
            <span>{r.label}</span>
            <div className="fin-aging-track">
              <div
                className={`fin-aging-fill ${r.overdue ? 'is-overdue' : ''}`}
                style={{ width: `${Math.round((r.value / maxVal) * 100)}%` }}
              />
            </div>
            <strong>{formatCentsBRL(r.value)}</strong>
          </div>
        ))}
      </div>
      <p style={{ margin: '12px 0 0', fontSize: 12, color: 'var(--muted)' }}>
        Total em aberto: <strong>{formatCentsBRL(bucket.totalOpenCents)}</strong> · Total vencido:{' '}
        <strong>{formatCentsBRL(bucket.totalOverdueCents)}</strong>
      </p>
    </article>
  )
}

const setError = (msg: string) => {
  if (msg) notifyError(msg)
}
const setNotice = (msg: string) => {
  if (msg) notifySuccess(msg)
}
const setWarningNotice = (msg: string) => {
  if (msg) notifyWarning(msg)
}

export default function FinancePanel({
  token,
  role,
  accountType = 'business',
  allowManualFinanceCodes = false,
  onAllowManualCodesChange,
  onLogout,
}: FinancePanelProps) {
  const isPersonal = accountType === 'personal'
  const canWrite = role === 'company_admin' || role === 'finance'
  const isCompanyAdmin = role === 'company_admin'
  const bounds = useMemo(() => getMonthBounds(), [])

  const [subTab, setSubTab] = useState<FinanceSubTab>('summary')
  const [isLoading, setIsLoading] = useState(true)
  const [loadErrorMessage, setLoadErrorMessage] = useState('')
  const [isMutating, setIsMutating] = useState(false)

  // Core data
  const [accounts, setAccounts] = useState<FinancialAccount[]>([])
  const [totalBalanceCents, setTotalBalanceCents] = useState(0)
  const [categories, setCategories] = useState<FinancialCategory[]>([])
  const [costCenters, setCostCenters] = useState<CostCenter[]>([])
  const [counterparties, setCounterparties] = useState<FinanceCounterparty[]>([])

  // Reports
  const [cashflowFrom, setCashflowFrom] = useState(bounds.from)
  const [cashflowTo, setCashflowTo] = useState(bounds.to)
  const [cashflow, setCashflow] = useState<CashflowReport | null>(null)
  const [aging, setAging] = useState<AgingReport | null>(null)

  // Entries list & filters
  const entriesRequestIdRef = useRef(0)
  const reportsDirtyRef = useRef(false)
  const [entries, setEntries] = useState<FinancialEntry[]>([])
  const [entriesPage, setEntriesPage] = useState(1)
  const [entriesLimit, setEntriesLimit] = useState<15 | 25 | 50 | 100>(15)
  const [entriesTotalPages, setEntriesTotalPages] = useState(1)
  const [entriesTotal, setEntriesTotal] = useState(0)
  const [entriesSummary, setEntriesSummary] = useState<{
    totalNetCents: number
    totalOpenCents: number
  } | null>(null)
  const [filterType, setFilterType] = useState<'' | EntryType>('')
  const [filterStatus, setFilterStatus] = useState<'' | EntryStatus>('')
  const [filterCategoryId, setFilterCategoryId] = useState('')
  const [filterCostCenterId, setFilterCostCenterId] = useState('')
  const [filterClientId, setFilterClientId] = useState('')
  const [filterCounterparties, setFilterCounterparties] = useState<FinanceCounterparty[]>([])
  const [filterDueFrom, setFilterDueFrom] = useState('')
  const [filterDueTo, setFilterDueTo] = useState('')
  const [filterCompetenceFrom, setFilterCompetenceFrom] = useState('')
  const [filterCompetenceTo, setFilterCompetenceTo] = useState('')
  const [filterExcludeIntercompany, setFilterExcludeIntercompany] = useState(false)
  const [filterMinAmount, setFilterMinAmount] = useState('')
  const [filterMaxAmount, setFilterMaxAmount] = useState('')
  const [debouncedMinAmountCents, setDebouncedMinAmountCents] = useState<number | null>(null)
  const [debouncedMaxAmountCents, setDebouncedMaxAmountCents] = useState<number | null>(null)
  const [filterSort, setFilterSort] = useState<EntrySortOption>('default')
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)
  const [showCancelledEntries, setShowCancelledEntries] = useState(false)
  const [showReversedSettlements, setShowReversedSettlements] = useState(false)
  const [showInactiveStructure, setShowInactiveStructure] = useState(false)
  const [filterSearch, setFilterSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  // Master-Detail expanded entry + settlements
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null)
  const [entrySettlements, setEntrySettlements] = useState<Record<string, FinancialSettlement[]>>({})

  // Modals / forms state
  const [isNewEntryOpen, setIsNewEntryOpen] = useState(false)
  const [isFromServiceOpen, setIsFromServiceOpen] = useState(false)
  const [serviceOptions, setServiceOptions] = useState<ServiceOption[]>([])
  const [nfOptions, setNfOptions] = useState<NfOption[]>([])
  const [settlingEntry, setSettlingEntry] = useState<FinancialEntry | null>(null)
  const [reversingSettlement, setReversingSettlement] = useState<FinancialSettlement | null>(null)
  const [cancellingEntry, setCancellingEntry] = useState<FinancialEntry | null>(null)
  const [reminderModalEntry, setReminderModalEntry] = useState<FinancialEntry | null>(null)
  const [isImportModalOpen, setIsImportModalOpen] = useState(false)

  // Form fields - Account
  const [accName, setAccName] = useState('')
  const [accType, setAccType] = useState<AccountType>('checking')
  const [accBankCode, setAccBankCode] = useState('')
  const [accInitialBalance, setAccInitialBalance] = useState('0,00')
  const [accInitialDate, setAccInitialDate] = useState(bounds.today)

  // Form fields - Category
  const [catCode, setCatCode] = useState('')
  const [catName, setCatName] = useState('')
  const [catKind, setCatKind] = useState<CategoryKind>('operating_expense')

  // Form fields - Cost center
  const [ccCode, setCcCode] = useState('')
  const [ccName, setCcName] = useState('')

  // Form fields - New Entry
  const [entryType, setEntryType] = useState<EntryType>('receivable')
  const [entryDescription, setEntryDescription] = useState('')
  const [entryClientId, setEntryClientId] = useState('')
  const [entryCounterpartyName, setEntryCounterpartyName] = useState('')
  const [entryClientSearch, setEntryClientSearch] = useState('')
  const [isQuickCostCenterOpen, setIsQuickCostCenterOpen] = useState(false)
  const [quickCcCode, setQuickCcCode] = useState('')
  const [quickCcName, setQuickCcName] = useState('')
  const [entryCategoryId, setEntryCategoryId] = useState('')
  const [entryCostCenterId, setEntryCostCenterId] = useState('')
  const [entryAmount, setEntryAmount] = useState('')
  const [entryAmountMode, setEntryAmountMode] = useState<'total' | 'installment'>('total')
  const [entryCompetenceDate, setEntryCompetenceDate] = useState(bounds.today)
  const [entryDueDate, setEntryDueDate] = useState(bounds.today)
  const [entryInstallments, setEntryInstallments] = useState('1')
  const [entryInstallmentDueDay, setEntryInstallmentDueDay] = useState('')
  const [pastPaidChoice, setPastPaidChoice] = useState<'no' | 'yes'>('no')
  const [pastSelectedNumbers, setPastSelectedNumbers] = useState<Record<number, boolean>>({})
  const [pastAnyLate, setPastAnyLate] = useState(false)
  const [pastLateDetails, setPastLateDetails] = useState<
    Record<number, { paidLate: boolean; settledAt: string; totalPaidInput: string }>
  >({})
  const [pastAffectBalance, setPastAffectBalance] = useState(false)
  const [pastAccountId, setPastAccountId] = useState('')
  const [pastPaymentMethod, setPastPaymentMethod] = useState<PaymentMethod>('pix')

  // Form fields - From Service
  const [selectedServiceId, setSelectedServiceId] = useState('')
  const [selectedNfId, setSelectedNfId] = useState('')
  const [fromServiceDueDate, setFromServiceDueDate] = useState(bounds.today)

  // Form fields - Settle
  const [settleAccountId, setSettleAccountId] = useState('')
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('pix')
  const [settlePrincipal, setSettlePrincipal] = useState('')
  const [settleInterest, setSettleInterest] = useState('0,00')
  const [settleFine, setSettleFine] = useState('0,00')
  const [settleDiscount, setSettleDiscount] = useState('0,00')
  const [settleFee, setSettleFee] = useState('0,00')
  const [settleNotes, setSettleNotes] = useState('')

  // Form fields - Reverse / Cancel
  const [actionReason, setActionReason] = useState('')
  const retryIdempotencyKeysRef = useRef<Record<string, { fingerprint: string; key: string }>>({})

  function getRetrySafeIdempotencyKey(action: string, payload: unknown): string {
    const fingerprint = JSON.stringify(payload)
    const existing = retryIdempotencyKeysRef.current[action]
    if (existing && existing.fingerprint === fingerprint) {
      return existing.key
    }
    const key = createIdempotencyKey()
    retryIdempotencyKeysRef.current[action] = { fingerprint, key }
    return key
  }

  function clearRetryIdempotencyKey(action: string) {
    delete retryIdempotencyKeysRef.current[action]
  }

  const handleApiError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof ApiRequestError && err.status === 401) {
        onLogout()
        return
      }
      setError(err instanceof Error ? err.message : fallback)
    },
    [onLogout],
  )

  const handleLoadError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof ApiRequestError && err.status === 401) {
        onLogout()
        return
      }
      const message = err instanceof Error ? err.message : fallback
      setLoadErrorMessage(message)
      setError(message)
    },
    [onLogout],
  )

  const loadCoreAndReports = useCallback(async () => {
    setIsLoading(true)
    setError('')
    setLoadErrorMessage('')
    try {
      const [accRes, catRes, ccRes, cfRes, agingRes] = await Promise.all([
        listFinancialAccounts(token),
        listFinancialCategories(token),
        listCostCenters(token),
        getCashflowReport(token, { from: cashflowFrom, to: cashflowTo }),
        getAgingReport(token),
      ])
      setAccounts(accRes.accounts)
      setTotalBalanceCents(accRes.totalBalanceCents)
      setCategories(catRes.categories)
      setCostCenters(ccRes.costCenters)
      setCashflow(cfRes)
      setAging(agingRes)
      const firstActiveCategory = catRes.categories.find((c) => c.active) ?? catRes.categories[0]
      if (firstActiveCategory) {
        setEntryCategoryId((prev) => prev || firstActiveCategory.id)
      }
      const firstActive = accRes.accounts.find((a) => a.active)
      if (firstActive) {
        setSettleAccountId((prev) => prev || firstActive.id)
      }
    } catch (err) {
      handleLoadError(err, 'Não foi possível carregar os dados financeiros.')
    } finally {
      setIsLoading(false)
    }
  }, [cashflowFrom, cashflowTo, handleLoadError, token])

  useEffect(() => {
    const next = filterSearch.trim()
    if (next === debouncedSearch) return
    const timer = window.setTimeout(() => {
      setDebouncedSearch(next)
      setEntriesPage(1)
    }, 250)
    return () => {
      window.clearTimeout(timer)
    }
  }, [debouncedSearch, filterSearch])

  useEffect(() => {
    const nextMin = parseOptionalCents(filterMinAmount)
    const nextMax = parseOptionalCents(filterMaxAmount)
    if (nextMin === debouncedMinAmountCents && nextMax === debouncedMaxAmountCents) return
    const timer = window.setTimeout(() => {
      setDebouncedMinAmountCents(nextMin)
      setDebouncedMaxAmountCents(nextMax)
      setEntriesPage(1)
    }, 300)
    return () => {
      window.clearTimeout(timer)
    }
  }, [debouncedMaxAmountCents, debouncedMinAmountCents, filterMaxAmount, filterMinAmount])

  useEffect(() => {
    if (subTab !== 'entries' || isPersonal) return
    let active = true
    void listFinanceCounterparties(token, '', 50)
      .then((res) => {
        if (active) setFilterCounterparties(res.counterparties)
      })
      .catch(() => {
        // Counterparty filter stays optional if endpoint returns empty or restricted
      })
    return () => {
      active = false
    }
  }, [isPersonal, subTab, token])

  const entriesQueryParams = useMemo(
    () => ({
      page: entriesPage,
      limit: entriesLimit,
      ...(filterType ? { entryType: filterType } : {}),
      ...(filterStatus ? { status: filterStatus } : {}),
      ...(filterCategoryId ? { categoryId: filterCategoryId } : {}),
      ...(filterCostCenterId ? { costCenterId: filterCostCenterId } : {}),
      ...(filterClientId ? { clientId: filterClientId } : {}),
      ...(filterDueFrom ? { dueFrom: filterDueFrom } : {}),
      ...(filterDueTo ? { dueTo: filterDueTo } : {}),
      ...(filterCompetenceFrom ? { competenceFrom: filterCompetenceFrom } : {}),
      ...(filterCompetenceTo ? { competenceTo: filterCompetenceTo } : {}),
      ...(debouncedMinAmountCents !== null ? { minAmountCents: debouncedMinAmountCents } : {}),
      ...(debouncedMaxAmountCents !== null ? { maxAmountCents: debouncedMaxAmountCents } : {}),
      ...(filterSort !== 'default' ? { sortBy: filterSort } : {}),
      ...(filterExcludeIntercompany && !isPersonal ? { excludeIntercompany: true } : {}),
      ...(!showCancelledEntries && !filterStatus ? { excludeCancelled: true } : {}),
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
    }),
    [
      debouncedMaxAmountCents,
      debouncedMinAmountCents,
      debouncedSearch,
      entriesLimit,
      entriesPage,
      filterCategoryId,
      filterClientId,
      filterCompetenceFrom,
      filterCompetenceTo,
      filterCostCenterId,
      filterDueFrom,
      filterDueTo,
      filterExcludeIntercompany,
      filterSort,
      filterStatus,
      filterType,
      isPersonal,
      showCancelledEntries,
    ],
  )

  const loadEntries = useCallback(async () => {
    const requestId = ++entriesRequestIdRef.current
    setLoadErrorMessage('')
    try {
      const res = await listFinancialEntries(token, entriesQueryParams)
      if (requestId !== entriesRequestIdRef.current) return
      const nextTotalPages = Math.max(1, res.pagination.totalPages)
      if (entriesPage > nextTotalPages) {
        setEntriesPage(nextTotalPages)
      }
      setEntries(res.entries)
      setEntriesTotalPages(res.pagination.totalPages)
      setEntriesTotal(res.pagination.total)
      setEntriesSummary(res.summary ?? null)
    } catch (err) {
      if (requestId !== entriesRequestIdRef.current) return
      handleLoadError(err, 'Não foi possível carregar os títulos financeiros.')
    }
  }, [entriesPage, entriesQueryParams, handleLoadError, token])

  useEffect(() => {
    let active = true
    void Promise.all([
      listFinancialAccounts(token),
      listFinancialCategories(token),
      listCostCenters(token),
      getCashflowReport(token, { from: cashflowFrom, to: cashflowTo }),
      getAgingReport(token),
    ])
      .then(([accRes, catRes, ccRes, cfRes, agingRes]) => {
        if (!active) return
        setAccounts(accRes.accounts)
        setTotalBalanceCents(accRes.totalBalanceCents)
        setCategories(catRes.categories)
        setCostCenters(ccRes.costCenters)
        setCashflow(cfRes)
        setAging(agingRes)
        const firstActiveCategory = catRes.categories.find((c) => c.active) ?? catRes.categories[0]
        if (firstActiveCategory) {
          setEntryCategoryId((prev) => prev || firstActiveCategory.id)
        }
        const firstActive = accRes.accounts.find((a) => a.active)
        if (firstActive) {
          setSettleAccountId((prev) => prev || firstActive.id)
        }
        setError('')
        setLoadErrorMessage('')
      })
      .catch((err) => {
        if (!active) return
        handleLoadError(err, 'Não foi possível carregar os dados financeiros.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [cashflowFrom, cashflowTo, handleLoadError, token])

  useEffect(() => {
    if (subTab === 'summary' && reportsDirtyRef.current) {
      reportsDirtyRef.current = false
      void loadCoreAndReports()
    }
  }, [loadCoreAndReports, subTab])

  useEffect(() => {
    let active = true
    const requestId = ++entriesRequestIdRef.current
    void listFinancialEntries(token, entriesQueryParams)
      .then((res) => {
        if (!active || requestId !== entriesRequestIdRef.current) return
        const nextTotalPages = Math.max(1, res.pagination.totalPages)
        if (entriesPage > nextTotalPages) {
          setEntriesPage(nextTotalPages)
        }
        setEntries(res.entries)
        setEntriesTotalPages(res.pagination.totalPages)
        setEntriesTotal(res.pagination.total)
        setEntriesSummary(res.summary ?? null)
        setLoadErrorMessage('')
      })
      .catch((err) => {
        if (!active || requestId !== entriesRequestIdRef.current) return
        handleLoadError(err, 'Não foi possível carregar os títulos financeiros.')
      })
    return () => {
      active = false
    }
  }, [entriesPage, entriesQueryParams, handleLoadError, token])

  async function refreshEntryDetail(entryId: string) {
    try {
      const detail = await getFinancialEntryDetail(token, entryId)
      if (detail.settlements) {
        setEntrySettlements((prev) => ({ ...prev, [entryId]: detail.settlements ?? [] }))
      }
    } catch (err) {
      handleApiError(err, 'Não foi possível carregar as baixas do título.')
    }
  }

  function handleToggleExpand(entry: FinancialEntry) {
    if (expandedEntryId === entry.id) {
      setExpandedEntryId(null)
      return
    }
    setExpandedEntryId(entry.id)
    void refreshEntryDetail(entry.id)
  }

  function parseCurrencyOrWarn(raw: string, opts?: { allowNegative?: boolean }): number | null {
    try {
      return parseCurrencyInputToCents(raw, opts)
    } catch (err) {
      setWarningNotice(err instanceof Error ? err.message : 'Valor monetário inválido.')
      return null
    }
  }

  async function handleCreateAccount(e: FormEvent) {
    e.preventDefault()
    setError('')
    setNotice('')
    const initialCents = parseCurrencyOrWarn(accInitialBalance, { allowNegative: true })
    if (initialCents === null) return
    setIsMutating(true)
    try {
      const res = await createFinancialAccount(token, {
        name: accName.trim(),
        type: accType,
        bankCode: accBankCode.trim() || null,
        initialBalanceCents: initialCents,
        initialBalanceDate: accInitialDate,
      })
      setNotice(res.message)
      setAccName('')
      setAccBankCode('')
      setAccInitialBalance('0,00')
      await loadCoreAndReports()
    } catch (err) {
      handleApiError(err, 'Falha ao criar conta financeira.')
    } finally {
      setIsMutating(false)
    }
  }

  async function handleToggleAccountActive(acc: FinancialAccount) {
    setError('')
    setNotice('')
    setIsMutating(true)
    try {
      const res = await updateFinancialAccount(token, acc.id, { active: !acc.active })
      setNotice(res.message)
      await loadCoreAndReports()
    } catch (err) {
      handleApiError(err, 'Falha ao atualizar status da conta.')
    } finally {
      setIsMutating(false)
    }
  }

  async function handleToggleManualFinanceCodes() {
    setError('')
    setNotice('')
    setIsMutating(true)
    const nextValue = !allowManualFinanceCodes
    try {
      const res = await updateMyCompanySettings(token, {
        allowManualFinanceCodes: nextValue,
      })
      const updatedFlag = Boolean(res.company.allowManualFinanceCodes ?? nextValue)
      onAllowManualCodesChange?.(updatedFlag)
      setNotice(
        updatedFlag
          ? 'Códigos manuais habilitados para categorias e centros de custo.'
          : 'Geração automática de códigos reativada.',
      )
    } catch (err) {
      handleApiError(err, 'Não foi possível atualizar a preferência de códigos.')
    } finally {
      setIsMutating(false)
    }
  }

  async function handleCreateCategory(e: FormEvent) {
    e.preventDefault()
    setError('')
    setNotice('')
    setIsMutating(true)
    try {
      const manualCode = allowManualFinanceCodes ? catCode.trim() : ''
      const res = await createFinancialCategory(token, {
        ...(manualCode ? { code: manualCode } : {}),
        name: catName.trim(),
        kind: catKind,
      })
      setNotice(res.message)
      setCatCode('')
      setCatName('')
      await loadCoreAndReports()
    } catch (err) {
      handleApiError(err, 'Falha ao criar categoria financeira.')
    } finally {
      setIsMutating(false)
    }
  }

  async function handleCreateCostCenter(e: FormEvent) {
    e.preventDefault()
    setError('')
    setNotice('')
    setIsMutating(true)
    try {
      const manualCode = allowManualFinanceCodes ? ccCode.trim() : ''
      const res = await createCostCenter(token, {
        ...(manualCode ? { code: manualCode } : {}),
        name: ccName.trim(),
      })
      setNotice(res.message)
      setCcCode('')
      setCcName('')
      await loadCoreAndReports()
    } catch (err) {
      handleApiError(err, 'Falha ao criar centro de custo.')
    } finally {
      setIsMutating(false)
    }
  }

  useEffect(() => {
    if (!isNewEntryOpen) return
    let active = true
    const timer = window.setTimeout(() => {
      void listFinanceCounterparties(token, entryClientSearch, 30)
        .then((res) => {
          if (!active) return
          setCounterparties(res.counterparties)
          setEntryClientId((prev) => {
            if (prev && res.counterparties.some((c) => c.id === prev)) return prev
            return isPersonal ? '' : (res.counterparties[0]?.id ?? '')
          })
        })
        .catch((err) => {
          if (!active) return
          handleApiError(err, 'Não foi possível carregar clientes/fornecedores cadastrados.')
        })
    }, 180)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [entryClientSearch, handleApiError, isNewEntryOpen, isPersonal, token])

  const installmentSchedule = useMemo(() => {
    const n = Number.parseInt(entryInstallments, 10)
    if (!Number.isInteger(n) || n < 1 || n > 60) return []
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDueDate)) return []
    try {
      const inputCents = parseCurrencyInputToCents(entryAmount)
      if (inputCents <= 0) return []
      const todayLocal = bounds.today

      if (n === 1) {
        return [
          {
            installmentNumber: 1,
            dueDate: entryDueDate,
            amountCents: inputCents,
            isPast: entryDueDate < todayLocal,
          },
        ]
      }

      const parsedDueDay = Number.parseInt(entryInstallmentDueDay, 10)
      if (!Number.isInteger(parsedDueDay) || parsedDueDay < 1 || parsedDueDay > 31) {
        return []
      }

      const totalCents =
        entryAmountMode === 'installment' ? inputCents * n : inputCents
      const baseCents = Math.floor(totalCents / n)
      if (baseCents <= 0) return []
      const remainder = totalCents % n

      const [yStr, mStr] = entryDueDate.split('-')
      const startYear = Number(yStr)
      const startMonthIdx = Number(mStr) - 1

      const items: Array<{
        installmentNumber: number
        dueDate: string
        amountCents: number
        isPast: boolean
      }> = []

      for (let idx = 0; idx < n; idx++) {
        const totalM = startYear * 12 + startMonthIdx + idx
        const ty = Math.floor(totalM / 12)
        const tm = ((totalM % 12) + 12) % 12
        const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate()
        const day = Math.min(parsedDueDay, lastDay)
        const isoDue = `${ty}-${String(tm + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
        const partAmount = idx === 0 ? baseCents + remainder : baseCents
        items.push({
          installmentNumber: idx + 1,
          dueDate: isoDue,
          amountCents: partAmount,
          isPast: isoDue < todayLocal,
        })
      }
      return items
    } catch {
      return []
    }
  }, [bounds.today, entryAmount, entryAmountMode, entryDueDate, entryInstallmentDueDay, entryInstallments])

  const pastInstallments = useMemo(
    () => installmentSchedule.filter((item) => item.isPast),
    [installmentSchedule],
  )

  const entryInstallmentPreview = useMemo(() => {
    const n = Number.parseInt(entryInstallments, 10)
    if (!Number.isInteger(n) || n < 1 || n > 60) return null
    try {
      const inputCents = parseCurrencyInputToCents(entryAmount)
      if (inputCents <= 0) return null
      if (n === 1) {
        return `Lançamento único de ${formatCentsBRL(inputCents)} · Vencimento: ${formatDateBR(entryDueDate)}.`
      }

      const parsedDueDay = Number.parseInt(entryInstallmentDueDay, 10)
      let datesLabel = 'Defina o dia de vencimento no mês (1 a 31).'
      if (
        Number.isInteger(parsedDueDay) &&
        parsedDueDay >= 1 &&
        parsedDueDay <= 31 &&
        installmentSchedule.length > 0
      ) {
        const previewDates = installmentSchedule.map((item) => formatDateBR(item.dueDate))
        datesLabel =
          previewDates.length <= 4
            ? `Vencimentos: ${previewDates.join(', ')}`
            : `Vencimentos: ${previewDates.slice(0, 3).join(', ')} ... até ${previewDates[previewDates.length - 1]}`
      }

      if (entryAmountMode === 'installment') {
        const totalCents = inputCents * n
        return `Serão geradas ${n} parcelas de ${formatCentsBRL(inputCents)} · Total: ${formatCentsBRL(totalCents)} · ${datesLabel}`
      }
      const baseCents = Math.floor(inputCents / n)
      if (baseCents <= 0) {
        return 'Valor total muito baixo para a quantidade de parcelas.'
      }
      const remainder = inputCents % n
      if (remainder === 0) {
        return `Serão geradas ${n} parcelas de ${formatCentsBRL(baseCents)} · Total: ${formatCentsBRL(inputCents)} · ${datesLabel}`
      }
      return `1ª parcela de ${formatCentsBRL(baseCents + remainder)} + ${n - 1}x de ${formatCentsBRL(baseCents)} · Total: ${formatCentsBRL(inputCents)} · ${datesLabel}`
    } catch {
      return null
    }
  }, [entryAmount, entryAmountMode, entryDueDate, entryInstallmentDueDay, entryInstallments, installmentSchedule])

  async function handleQuickCreateCostCenter() {
    if (!quickCcName.trim()) {
      setWarningNotice('Informe o nome do centro de custo.')
      return
    }
    setError('')
    setIsMutating(true)
    try {
      const manualCode = allowManualFinanceCodes ? quickCcCode.trim() : ''
      const res = await createCostCenter(token, {
        ...(manualCode ? { code: manualCode } : {}),
        name: quickCcName.trim(),
      })
      setCostCenters((prev) => [...prev, res.costCenter])
      setEntryCostCenterId(res.costCenter.id)
      setQuickCcCode('')
      setQuickCcName('')
      setIsQuickCostCenterOpen(false)
      setNotice(res.message)
    } catch (err) {
      handleApiError(err, 'Falha ao cadastrar centro de custo.')
    } finally {
      setIsMutating(false)
    }
  }

  async function handleCreateEntry(e: FormEvent) {
    e.preventDefault()
    setError('')
    setNotice('')
    setWarningNotice('')
    if (!isPersonal && !entryClientId) {
      setWarningNotice('Selecione um cliente/fornecedor já cadastrado.')
      return
    }
    const inputCents = parseCurrencyOrWarn(entryAmount)
    if (inputCents === null) return
    if (inputCents <= 0) {
      setWarningNotice('O valor do título deve ser maior que zero.')
      return
    }
    const installments = Number.parseInt(entryInstallments, 10) || 1
    let parsedInstallmentDueDay: number | null = null
    if (installments > 1) {
      parsedInstallmentDueDay = Number.parseInt(entryInstallmentDueDay, 10)
      if (
        !Number.isInteger(parsedInstallmentDueDay) ||
        parsedInstallmentDueDay < 1 ||
        parsedInstallmentDueDay > 31
      ) {
        setWarningNotice('Informe o dia do mês de vencimento (1 a 31) para lançamentos parcelados.')
        return
      }
    }
    let preSettlementPayload:
      | {
          affectAccountBalance: boolean
          accountId?: string | null
          paymentMethod?: PaymentMethod
          installments: Array<{
            installmentNumber: number
            paidLate: boolean
            settledAt?: string
            interestCents: number
            fineCents: number
          }>
        }
      | undefined

    const effectivePastAccountId =
      pastAccountId || accounts.find((a) => a.active)?.id || ''

    if (pastInstallments.length > 0 && pastPaidChoice === 'yes') {
      const selectedPast = pastInstallments.filter(
        (part) => pastSelectedNumbers[part.installmentNumber] ?? true,
      )
      if (selectedPast.length === 0) {
        setWarningNotice(
          'Selecione ao menos uma parcela anterior quitada ou marque que continuam em aberto.',
        )
        return
      }
      if (pastAffectBalance && !effectivePastAccountId) {
        setWarningNotice(
          'Selecione a conta financeira onde deseja registrar as baixas anteriores.',
        )
        return
      }

      const preItems: Array<{
        installmentNumber: number
        paidLate: boolean
        settledAt?: string
        interestCents: number
        fineCents: number
      }> = []

      for (const part of selectedPast) {
        const detail = pastLateDetails[part.installmentNumber]
        const isLate = Boolean(pastAnyLate && detail?.paidLate)
        if (!isLate) {
          preItems.push({
            installmentNumber: part.installmentNumber,
            paidLate: false,
            settledAt: part.dueDate,
            interestCents: 0,
            fineCents: 0,
          })
          continue
        }

        const rawTotal =
          detail?.totalPaidInput?.trim() ||
          (part.amountCents / 100).toFixed(2).replace('.', ',')
        const paidCents = parseCurrencyOrWarn(rawTotal)
        if (paidCents === null) return
        if (paidCents < part.amountCents) {
          setWarningNotice(
            `Na parcela ${part.installmentNumber}/${installments} paga com atraso, o valor pago (${formatCentsBRL(paidCents)}) não pode ser menor que o original (${formatCentsBRL(part.amountCents)}).`,
          )
          return
        }

        preItems.push({
          installmentNumber: part.installmentNumber,
          paidLate: true,
          settledAt: detail?.settledAt || bounds.today,
          interestCents: paidCents - part.amountCents,
          fineCents: 0,
        })
      }

      preSettlementPayload = {
        affectAccountBalance: pastAffectBalance,
        ...(pastAffectBalance
          ? { accountId: effectivePastAccountId, paymentMethod: pastPaymentMethod }
          : {}),
        installments: preItems,
      }
    }

    setIsMutating(true)
    try {
      const totalAmountCents =
        entryAmountMode === 'installment' && installments > 1
          ? inputCents * installments
          : inputCents
      const entryPayload = {
        entryType,
        status: 'pending' as const,
        description: entryDescription.trim(),
        clientId: entryClientId || null,
        ...(isPersonal && !entryClientId && entryCounterpartyName.trim()
          ? { counterpartyName: entryCounterpartyName.trim() }
          : {}),
        categoryId: entryCategoryId,
        costCenterId: entryCostCenterId || null,
        competenceDate: entryCompetenceDate,
        issueDate: bounds.today,
        dueDate: entryDueDate,
        originalAmountCents: totalAmountCents,
        discountCents: 0,
        interestCents: 0,
        fineCents: 0,
        totalInstallments: installments,
        ...(parsedInstallmentDueDay !== null ? { installmentDueDay: parsedInstallmentDueDay } : {}),
        ...(preSettlementPayload ? { preSettlement: preSettlementPayload } : {}),
      }
      const res = await createFinancialEntry(
        token,
        getRetrySafeIdempotencyKey('createEntry', entryPayload),
        entryPayload,
      )
      clearRetryIdempotencyKey('createEntry')
      setNotice(res.message)
      if (res.warnings?.length) setWarningNotice(res.warnings.join(' | '))
      setIsNewEntryOpen(false)
      setEntryDescription('')
      setEntryCounterpartyName('')
      setEntryClientSearch('')
      setEntryAmount('')
      setEntryAmountMode('total')
      setEntryInstallments('1')
      setEntryInstallmentDueDay('')
      setPastPaidChoice('no')
      setPastSelectedNumbers({})
      setPastAnyLate(false)
      setPastLateDetails({})
      setPastAffectBalance(false)
      setIsQuickCostCenterOpen(false)
      await Promise.all([loadEntries(), loadCoreAndReports()])
    } catch (err) {
      handleApiError(err, 'Falha ao lançar título financeiro.')
    } finally {
      setIsMutating(false)
    }
  }

  async function openFromServiceModal() {
    setError('')
    setIsFromServiceOpen(true)
    try {
      const headers = { Authorization: `Bearer ${token}` }
      const [svcRes, notesRes] = await Promise.all([
        apiRequest<{ myServicesList: { list: ServiceOption[] } }>('/services/list?page=1&limit=50', { headers }),
        isPersonal
          ? Promise.resolve({ notes: [] as NfOption[] })
          : apiRequest<{ notes: NfOption[] }>('/notes?page=1&limit=50&status=active', { headers }).catch(() => ({ notes: [] })),
      ])
      const list = svcRes.myServicesList?.list ?? []
      setServiceOptions(list)
      setNfOptions(notesRes.notes ?? [])
      setSelectedServiceId(list.length > 0 ? list[0].id : '')
    } catch (err) {
      handleApiError(err, 'Falha ao carregar serviços para faturamento.')
    }
  }

  async function handleCreateFromService(e: FormEvent) {
    e.preventDefault()
    if (!selectedServiceId) return
    setError('')
    setNotice('')
    setWarningNotice('')
    setIsMutating(true)
    try {
      const fromServicePayload = {
        nfId: selectedNfId || null,
        dueDate: fromServiceDueDate,
        competenceDate: fromServiceDueDate,
        totalInstallments: 1,
      }
      const res = await createEntryFromService(
        token,
        selectedServiceId,
        getRetrySafeIdempotencyKey(`fromService:${selectedServiceId}`, fromServicePayload),
        fromServicePayload,
      )
      clearRetryIdempotencyKey(`fromService:${selectedServiceId}`)
      setNotice(res.message)
      if (res.warnings?.length) setWarningNotice(res.warnings.join(' | '))
      setIsFromServiceOpen(false)
      setSelectedNfId('')
      await Promise.all([loadEntries(), loadCoreAndReports()])
    } catch (err) {
      handleApiError(err, 'Falha ao gerar título a partir do serviço.')
    } finally {
      setIsMutating(false)
    }
  }

  function openSettleModal(entry: FinancialEntry) {
    const firstActiveAcc = accounts.find((a) => a.active)
    setSettlingEntry(entry)
    setSettleAccountId(firstActiveAcc?.id ?? '')
    setSettleMethod('pix')
    setSettlePrincipal(centsToInputValue(entry.remainingAmountCents))
    setSettleInterest('0,00')
    setSettleFine('0,00')
    setSettleDiscount('0,00')
    setSettleFee('0,00')
    setSettleNotes('')
  }

  async function handleSettleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!settlingEntry) return
    setError('')
    setNotice('')
    const principalCents = parseCurrencyOrWarn(settlePrincipal)
    if (principalCents === null) return
    const interestCents = parseCurrencyOrWarn(settleInterest || '0')
    if (interestCents === null) return
    const fineCents = parseCurrencyOrWarn(settleFine || '0')
    if (fineCents === null) return
    const discountCents = parseCurrencyOrWarn(settleDiscount || '0')
    if (discountCents === null) return
    const gatewayFeeCents = parseCurrencyOrWarn(settleFee || '0')
    if (gatewayFeeCents === null) return
    setIsMutating(true)
    try {
      const settlePayload = {
        accountId: settleAccountId,
        paymentMethod: settleMethod,
        principalCents,
        interestCents,
        fineCents,
        discountCents,
        gatewayFeeCents,
        notes: settleNotes.trim() || null,
      }
      const res = await settleFinancialEntry(
        token,
        settlingEntry.id,
        getRetrySafeIdempotencyKey(`settle:${settlingEntry.id}`, settlePayload),
        settlePayload,
      )
      clearRetryIdempotencyKey(`settle:${settlingEntry.id}`)
      setNotice(`${res.message} · Saldo atualizado: ${formatCentsBRL(res.accountCurrentBalanceCents)}`)
      const targetId = settlingEntry.id
      setSettlingEntry(null)
      reportsDirtyRef.current = true
      await Promise.all([
        loadEntries(),
        refreshEntryDetail(targetId),
        listFinancialAccounts(token).then((accRes) => {
          setAccounts(accRes.accounts)
          setTotalBalanceCents(accRes.totalBalanceCents)
        }),
      ])
    } catch (err) {
      handleApiError(err, 'Falha ao registrar baixa financeira.')
    } finally {
      setIsMutating(false)
    }
  }

  async function handleReverseSubmit(e: FormEvent) {
    e.preventDefault()
    if (!reversingSettlement) return
    setError('')
    setNotice('')
    setIsMutating(true)
    try {
      const reversePayload = { reason: actionReason.trim() }
      const res = await reverseFinancialSettlement(
        token,
        reversingSettlement.id,
        getRetrySafeIdempotencyKey(`reverse:${reversingSettlement.id}`, reversePayload),
        reversePayload,
      )
      clearRetryIdempotencyKey(`reverse:${reversingSettlement.id}`)
      setNotice(`${res.message} · Saldo atualizado: ${formatCentsBRL(res.accountCurrentBalanceCents)}`)
      const targetEntryId = reversingSettlement.entryId
      setReversingSettlement(null)
      setActionReason('')
      reportsDirtyRef.current = true
      await Promise.all([
        loadEntries(),
        refreshEntryDetail(targetEntryId),
        listFinancialAccounts(token).then((accRes) => {
          setAccounts(accRes.accounts)
          setTotalBalanceCents(accRes.totalBalanceCents)
        }),
      ])
    } catch (err) {
      handleApiError(err, 'Falha ao estornar baixa.')
    } finally {
      setIsMutating(false)
    }
  }

  async function handleCancelSubmit(e: FormEvent) {
    e.preventDefault()
    if (!cancellingEntry) return
    setError('')
    setNotice('')
    setIsMutating(true)
    try {
      const res = await cancelFinancialEntry(token, cancellingEntry.id, actionReason.trim())
      setNotice(res.message)
      if (expandedEntryId === cancellingEntry.id) {
        setExpandedEntryId(null)
      }
      setCancellingEntry(null)
      setActionReason('')
      reportsDirtyRef.current = true
      await loadEntries()
    } catch (err) {
      handleApiError(err, 'Falha ao cancelar título.')
    } finally {
      setIsMutating(false)
    }
  }

  async function handleExportCsv() {
    setError('')
    try {
      await downloadEntriesCsv(token, {
        ...(filterType ? { entryType: filterType } : {}),
        ...(filterDueFrom ? { from: filterDueFrom } : {}),
        ...(filterDueTo ? { to: filterDueTo } : {}),
      })
      setNotice('Exportação CSV sanitizada gerada com sucesso.')
    } catch (err) {
      handleApiError(err, 'Falha ao exportar relatório CSV.')
    }
  }

  const datePresets = useMemo(() => getDatePresets(), [])

  const displayedEntries = entries

  const displayedNetTotalCents = useMemo(
    () => displayedEntries.reduce((acc, item) => acc + item.netAmountCents, 0),
    [displayedEntries],
  )
  const displayedOpenTotalCents = useMemo(
    () => displayedEntries.reduce((acc, item) => acc + item.remainingAmountCents, 0),
    [displayedEntries],
  )
  const summaryNetTotalCents = entriesSummary?.totalNetCents ?? displayedNetTotalCents
  const summaryOpenTotalCents = entriesSummary?.totalOpenCents ?? displayedOpenTotalCents

  const advancedFilterCount = useMemo(() => {
    let count = 0
    if (filterCostCenterId) count += 1
    if (filterClientId) count += 1
    if (filterCompetenceFrom || filterCompetenceTo) count += 1
    if (filterMinAmount.trim() || filterMaxAmount.trim()) count += 1
    if (filterExcludeIntercompany && !isPersonal) count += 1
    return count
  }, [
    filterClientId,
    filterCompetenceFrom,
    filterCompetenceTo,
    filterCostCenterId,
    filterExcludeIntercompany,
    filterMaxAmount,
    filterMinAmount,
    isPersonal,
  ])

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onClear: () => void }> = []
    if (filterType) {
      chips.push({
        key: 'type',
        label: `Tipo: ${filterType === 'payable' ? 'A Pagar' : 'A Receber'}`,
        onClear: () => {
          setFilterType('')
          setEntriesPage(1)
        },
      })
    }
    if (filterStatus) {
      chips.push({
        key: 'status',
        label: `Situação: ${STATUS_LABELS[filterStatus]}`,
        onClear: () => {
          setFilterStatus('')
          setEntriesPage(1)
        },
      })
    }
    if (filterCategoryId) {
      const cat = categories.find((c) => c.id === filterCategoryId)
      chips.push({
        key: 'category',
        label: `Categoria: ${cat ? `${cat.code} · ${cat.name}` : 'Selecionada'}`,
        onClear: () => {
          setFilterCategoryId('')
          setEntriesPage(1)
        },
      })
    }
    if (filterCostCenterId) {
      const cc = costCenters.find((c) => c.id === filterCostCenterId)
      chips.push({
        key: 'costCenter',
        label: `Centro de Custo: ${cc ? `${cc.code} · ${cc.name}` : 'Selecionado'}`,
        onClear: () => {
          setFilterCostCenterId('')
          setEntriesPage(1)
        },
      })
    }
    if (filterClientId) {
      const cp = filterCounterparties.find((c) => c.id === filterClientId)
      chips.push({
        key: 'client',
        label: `Cliente: ${cp?.tradeName || cp?.registeredCompanyName || 'Selecionado'}`,
        onClear: () => {
          setFilterClientId('')
          setEntriesPage(1)
        },
      })
    }
    if (filterDueFrom || filterDueTo) {
      const range =
        filterDueFrom && filterDueTo
          ? filterDueFrom === filterDueTo
            ? formatDateBR(filterDueFrom)
            : `${formatDateBR(filterDueFrom)} a ${formatDateBR(filterDueTo)}`
          : filterDueFrom
            ? `a partir de ${formatDateBR(filterDueFrom)}`
            : `até ${formatDateBR(filterDueTo)}`
      chips.push({
        key: 'due',
        label: `Vencimento: ${range}`,
        onClear: () => {
          setFilterDueFrom('')
          setFilterDueTo('')
          setEntriesPage(1)
        },
      })
    }
    if (filterCompetenceFrom || filterCompetenceTo) {
      const range =
        filterCompetenceFrom && filterCompetenceTo
          ? `${formatDateBR(filterCompetenceFrom)} a ${formatDateBR(filterCompetenceTo)}`
          : filterCompetenceFrom
            ? `a partir de ${formatDateBR(filterCompetenceFrom)}`
            : `até ${formatDateBR(filterCompetenceTo)}`
      chips.push({
        key: 'competence',
        label: `Competência: ${range}`,
        onClear: () => {
          setFilterCompetenceFrom('')
          setFilterCompetenceTo('')
          setEntriesPage(1)
        },
      })
    }
    if (filterMinAmount.trim() || filterMaxAmount.trim()) {
      const minLabel = filterMinAmount.trim() ? `R$ ${filterMinAmount.trim()}` : ''
      const maxLabel = filterMaxAmount.trim() ? `R$ ${filterMaxAmount.trim()}` : ''
      const rangeLabel =
        minLabel && maxLabel
          ? `${minLabel} – ${maxLabel}`
          : minLabel
            ? `≥ ${minLabel}`
            : `≤ ${maxLabel}`
      chips.push({
        key: 'amount',
        label: `Valor: ${rangeLabel}`,
        onClear: () => {
          setFilterMinAmount('')
          setFilterMaxAmount('')
          setDebouncedMinAmountCents(null)
          setDebouncedMaxAmountCents(null)
          setEntriesPage(1)
        },
      })
    }
    if (filterExcludeIntercompany && !isPersonal) {
      chips.push({
        key: 'intercompany',
        label: 'Sem intercompany',
        onClear: () => {
          setFilterExcludeIntercompany(false)
          setEntriesPage(1)
        },
      })
    }
    if (filterSearch.trim()) {
      chips.push({
        key: 'search',
        label: `Busca: "${filterSearch.trim()}"`,
        onClear: () => {
          setFilterSearch('')
          setDebouncedSearch('')
          setEntriesPage(1)
        },
      })
    }
    if (filterSort !== 'default') {
      chips.push({
        key: 'sort',
        label: `Ordem: ${ENTRY_SORT_LABELS[filterSort]}`,
        onClear: () => {
          setFilterSort('default')
          setEntriesPage(1)
        },
      })
    }
    return chips
  }, [
    categories,
    costCenters,
    filterCategoryId,
    filterClientId,
    filterCompetenceFrom,
    filterCompetenceTo,
    filterCostCenterId,
    filterCounterparties,
    filterDueFrom,
    filterDueTo,
    filterExcludeIntercompany,
    filterMaxAmount,
    filterMinAmount,
    filterSearch,
    filterSort,
    filterStatus,
    filterType,
    isPersonal,
  ])

  function clearAllEntryFilters() {
    setFilterType('')
    setFilterStatus('')
    setFilterCategoryId('')
    setFilterCostCenterId('')
    setFilterClientId('')
    setFilterDueFrom('')
    setFilterDueTo('')
    setFilterCompetenceFrom('')
    setFilterCompetenceTo('')
    setFilterExcludeIntercompany(false)
    setFilterMinAmount('')
    setFilterMaxAmount('')
    setDebouncedMinAmountCents(null)
    setDebouncedMaxAmountCents(null)
    setFilterSort('default')
    setShowCancelledEntries(false)
    setFilterSearch('')
    setDebouncedSearch('')
    setEntriesPage(1)
  }

  function applyQuickPreset(
    preset:
      | 'all'
      | 'overdue'
      | 'today'
      | 'next7'
      | 'thisMonth'
      | 'nextMonth'
      | 'lastMonth'
      | 'payableOpen'
      | 'receivableOpen',
  ) {
    setFilterType('')
    setFilterStatus('')
    setFilterDueFrom('')
    setFilterDueTo('')
    setEntriesPage(1)

    if (preset === 'all') return
    if (preset === 'overdue') {
      setFilterStatus('overdue')
      return
    }
    if (preset === 'today') {
      setFilterDueFrom(datePresets.today)
      setFilterDueTo(datePresets.today)
      return
    }
    if (preset === 'next7') {
      setFilterDueFrom(datePresets.today)
      setFilterDueTo(datePresets.next7Days)
      return
    }
    if (preset === 'thisMonth') {
      setFilterDueFrom(datePresets.thisMonthFrom)
      setFilterDueTo(datePresets.thisMonthTo)
      return
    }
    if (preset === 'nextMonth') {
      setFilterDueFrom(datePresets.nextMonthFrom)
      setFilterDueTo(datePresets.nextMonthTo)
      return
    }
    if (preset === 'lastMonth') {
      setFilterDueFrom(datePresets.lastMonthFrom)
      setFilterDueTo(datePresets.lastMonthTo)
      return
    }
    if (preset === 'payableOpen') {
      setFilterType('payable')
      setFilterStatus('pending')
      return
    }
    if (preset === 'receivableOpen') {
      setFilterType('receivable')
      setFilterStatus('pending')
    }
  }

  const isPresetAllActive =
    !filterType &&
    !filterStatus &&
    !filterDueFrom &&
    !filterDueTo &&
    !filterCategoryId &&
    !filterCostCenterId &&
    !filterClientId &&
    !filterCompetenceFrom &&
    !filterCompetenceTo &&
    !filterExcludeIntercompany &&
    !filterMinAmount.trim() &&
    !filterMaxAmount.trim() &&
    !filterSearch.trim()
  const isPresetOverdueActive = filterStatus === 'overdue' && !filterType && !filterDueFrom && !filterDueTo
  const isPresetTodayActive = filterDueFrom === datePresets.today && filterDueTo === datePresets.today && !filterType && !filterStatus
  const isPresetNext7Active = filterDueFrom === datePresets.today && filterDueTo === datePresets.next7Days && !filterType && !filterStatus
  const isPresetThisMonthActive = filterDueFrom === datePresets.thisMonthFrom && filterDueTo === datePresets.thisMonthTo && !filterType && !filterStatus
  const isPresetNextMonthActive = filterDueFrom === datePresets.nextMonthFrom && filterDueTo === datePresets.nextMonthTo && !filterType && !filterStatus
  const isPresetLastMonthActive = filterDueFrom === datePresets.lastMonthFrom && filterDueTo === datePresets.lastMonthTo && !filterType && !filterStatus
  const isPresetPayableOpenActive = filterType === 'payable' && filterStatus === 'pending' && !filterDueFrom && !filterDueTo
  const isPresetReceivableOpenActive = filterType === 'receivable' && filterStatus === 'pending' && !filterDueFrom && !filterDueTo

  return (
    <section className="fin-view" aria-label="Módulo Financeiro">
      <header className="fin-heading">
        <div>
          <p className="dashboard-card-index">GESTÃO FINANCEIRA · REGIME DE CAIXA E LIQUIDEZ</p>
          <h2>Painel Financeiro</h2>
          <p>
            Contas a pagar e receber, baixas imutáveis com estorno auditável, fluxo de caixa e aging de vencimentos.
          </p>
        </div>
        <div className="fin-heading-actions">
          <TabGuideButton tabId="finance" />
          {!canWrite && <span className="fin-badge">Modo somente leitura ({role})</span>}
          {isCompanyAdmin && (
            <button
              className={`fin-btn ${allowManualFinanceCodes ? 'is-primary' : ''}`}
              disabled={isMutating}
              onClick={() => void handleToggleManualFinanceCodes()}
              title="Alternar entre geração automática e digitação manual de códigos em Categorias e Centros de Custo"
              type="button"
            >
              {allowManualFinanceCodes ? '⚙ Códigos: Manual ✓' : '⚙ Códigos: Auto'}
            </button>
          )}
          <button
            className="fin-btn"
            disabled={isLoading}
            onClick={() => {
              void loadCoreAndReports()
              void loadEntries()
            }}
            type="button"
          >
            ↻ Atualizar
          </button>
        </div>
      </header>

      {loadErrorMessage && (
        <div className="api-error-banner" role="alert">
          <div className="api-error-banner-body">
            <strong>Falha ao carregar dados financeiros da API</strong>
            <span>{loadErrorMessage}</span>
          </div>
          <button
            className="api-error-retry"
            onClick={() => void Promise.all([loadCoreAndReports(), loadEntries()])}
            type="button"
          >
            Tentar novamente
          </button>
        </div>
      )}

      <nav className="fin-subnav" role="tablist" aria-label="Seções do módulo financeiro">
        <button
          aria-selected={subTab === 'summary'}
          onClick={() => setSubTab('summary')}
          role="tab"
          type="button"
        >
          Fluxo de Caixa & Aging
        </button>
        <button
          aria-selected={subTab === 'entries'}
          onClick={() => setSubTab('entries')}
          role="tab"
          type="button"
        >
          Contas a Pagar / Receber ({entriesTotal})
        </button>
        <button
          aria-selected={subTab === 'structure'}
          onClick={() => setSubTab('structure')}
          role="tab"
          type="button"
        >
          Contas Bancárias, Categorias & Centros
        </button>
      </nav>

      {subTab === 'summary' && (
        <>
          <div className="fin-kpi-grid">
            <article className="fin-kpi-card">
              <small>Saldo Atual em Contas</small>
              <strong>{formatCentsBRL(cashflow?.summary.currentAccountsBalanceCents ?? totalBalanceCents)}</strong>
              <span>{accounts.filter((a) => a.active).length} conta(s) ativa(s)</span>
            </article>
            <article className="fin-kpi-card is-positive">
              <small>Entradas Realizadas</small>
              <strong>{formatCentsBRL(cashflow?.summary.realizedInflowCents ?? 0)}</strong>
              <span>Previsto no período: {formatCentsBRL(cashflow?.summary.projectedInflowCents ?? 0)}</span>
            </article>
            <article className="fin-kpi-card is-negative">
              <small>Saídas Realizadas</small>
              <strong>{formatCentsBRL(cashflow?.summary.realizedOutflowCents ?? 0)}</strong>
              <span>Previsto no período: {formatCentsBRL(cashflow?.summary.projectedOutflowCents ?? 0)}</span>
            </article>
            <article
              className={`fin-kpi-card ${(cashflow?.summary.realizedNetCents ?? 0) >= 0 ? 'is-positive' : 'is-negative'}`}
            >
              <small>Resultado Realizado</small>
              <strong>{formatCentsBRL(cashflow?.summary.realizedNetCents ?? 0)}</strong>
              <span>
                Atrasados anteriores: +{formatCentsBRL(cashflow?.summary.overdueReceivablePriorCents ?? 0)} / -
                {formatCentsBRL(cashflow?.summary.overduePayablePriorCents ?? 0)}
              </span>
            </article>
          </div>

          <section className="fin-panel is-accent">
            <div className="fin-section-heading">
              <h3>Fluxo de Caixa Diário</h3>
              <div className="fin-actions-row" style={{ marginTop: 0 }}>
                <label style={{ fontSize: 12 }}>
                  De{' '}
                  <input
                    onChange={(e) => setCashflowFrom(e.target.value)}
                    type="date"
                    value={cashflowFrom}
                  />
                </label>
                <label style={{ fontSize: 12 }}>
                  Até{' '}
                  <input
                    onChange={(e) => setCashflowTo(e.target.value)}
                    type="date"
                    value={cashflowTo}
                  />
                </label>
              </div>
            </div>

            {cashflow && cashflow.series.length > 0 ? (
              <div className="fin-table-wrap">
                <table className="fin-table">
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Entrada Realizada</th>
                      <th>Saída Realizada</th>
                      <th>Entrada Prevista</th>
                      <th>Saída Prevista</th>
                      <th>Saldo do Dia</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cashflow.series.map((item) => (
                      <tr key={item.date}>
                        <td>{formatDateBR(item.date)}</td>
                        <td>{formatCentsBRL(item.realizedInflowCents)}</td>
                        <td>{formatCentsBRL(item.realizedOutflowCents)}</td>
                        <td>{formatCentsBRL(item.projectedInflowCents)}</td>
                        <td>{formatCentsBRL(item.projectedOutflowCents)}</td>
                        <td><strong>{formatCentsBRL(item.netCents)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p style={{ margin: '14px 0 0', color: 'var(--muted)', fontSize: 13 }}>
                Nenhuma movimentação realizada ou prevista nesta janela.
              </p>
            )}
          </section>

          {aging && (
            <div className="fin-grid-2">
              <AgingCard bucket={aging.receivable} title="Aging — Contas a Receber" />
              <AgingCard bucket={aging.payable} title="Aging — Contas a Pagar" />
            </div>
          )}
        </>
      )}

      {subTab === 'entries' && (
        <section className="fin-panel is-accent">
          <div className="fin-section-heading">
            <h3>Títulos Financeiros</h3>
            {canWrite && (
              <div className="fin-actions-row" style={{ marginTop: 0 }}>
                <button
                  className="fin-btn is-primary"
                  onClick={() => {
                    setPastPaidChoice('no')
                    setPastSelectedNumbers({})
                    setPastAnyLate(false)
                    setPastLateDetails({})
                    setPastAffectBalance(false)
                    setPastAccountId((prev) => prev || accounts.find((a) => a.active)?.id || '')
                    setIsNewEntryOpen(true)
                  }}
                  type="button"
                >
                  + Novo Título
                </button>
                <button
                  className="fin-btn"
                  onClick={() => void openFromServiceModal()}
                  type="button"
                >
                  Gerar de Serviço
                </button>
                <button
                  className="fin-btn"
                  onClick={() => void handleExportCsv()}
                  type="button"
                >
                  Exportar CSV
                </button>
                <button
                  className="fin-btn"
                  onClick={() => setIsImportModalOpen(true)}
                  type="button"
                >
                  Importar Planilha
                </button>
              </div>
            )}
          </div>

          <div className="fin-quick-pills" role="group" aria-label="Atalhos rápidos de filtro">
            <button
              className={`fin-quick-pill ${isPresetAllActive ? 'is-active' : ''}`}
              onClick={() => applyQuickPreset('all')}
              type="button"
            >
              Todos
            </button>
            <button
              className={`fin-quick-pill ${isPresetOverdueActive ? 'is-active' : ''}`}
              onClick={() => applyQuickPreset('overdue')}
              type="button"
            >
              Vencidos
            </button>
            <button
              className={`fin-quick-pill ${isPresetTodayActive ? 'is-active' : ''}`}
              onClick={() => applyQuickPreset('today')}
              type="button"
            >
              Vence hoje
            </button>
            <button
              className={`fin-quick-pill ${isPresetNext7Active ? 'is-active' : ''}`}
              onClick={() => applyQuickPreset('next7')}
              type="button"
            >
              Próx. 7 dias
            </button>
            <button
              className={`fin-quick-pill ${isPresetThisMonthActive ? 'is-active' : ''}`}
              onClick={() => applyQuickPreset('thisMonth')}
              type="button"
            >
              Este mês
            </button>
            <button
              className={`fin-quick-pill ${isPresetNextMonthActive ? 'is-active' : ''}`}
              onClick={() => applyQuickPreset('nextMonth')}
              type="button"
            >
              Próximo mês
            </button>
            <button
              className={`fin-quick-pill ${isPresetLastMonthActive ? 'is-active' : ''}`}
              onClick={() => applyQuickPreset('lastMonth')}
              type="button"
            >
              Mês anterior
            </button>
            <button
              className={`fin-quick-pill ${isPresetPayableOpenActive ? 'is-active' : ''}`}
              onClick={() => applyQuickPreset('payableOpen')}
              type="button"
            >
              A Pagar em aberto
            </button>
            <button
              className={`fin-quick-pill ${isPresetReceivableOpenActive ? 'is-active' : ''}`}
              onClick={() => applyQuickPreset('receivableOpen')}
              type="button"
            >
              A Receber em aberto
            </button>
          </div>

          <div className="fin-form-grid">
            <label>
              Buscar descrição / documento / cliente
              <input
                onChange={(e) => {
                  setFilterSearch(e.target.value)
                }}
                placeholder="Ex.: Mensalidade, NF 102, ST1..."
                type="search"
                value={filterSearch}
              />
            </label>
            <label>
              Tipo
              <select
                onChange={(e) => {
                  setFilterType(e.target.value as '' | EntryType)
                  setEntriesPage(1)
                }}
                value={filterType}
              >
                <option value="">Todos</option>
                <option value="receivable">A Receber</option>
                <option value="payable">A Pagar</option>
              </select>
            </label>
            <label>
              Situação
              <select
                onChange={(e) => {
                  setFilterStatus(e.target.value as '' | EntryStatus)
                  setEntriesPage(1)
                }}
                value={filterStatus}
              >
                <option value="">Todas</option>
                {Object.entries(STATUS_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </label>
            <label>
              Categoria
              <select
                onChange={(e) => {
                  setFilterCategoryId(e.target.value)
                  setEntriesPage(1)
                }}
                value={filterCategoryId}
              >
                <option value="">Todas</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.code} · {c.name}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="fin-filter-bar-row">
            <label>
              Vencimento de
              <input
                onChange={(e) => {
                  setFilterDueFrom(e.target.value)
                  setEntriesPage(1)
                }}
                type="date"
                value={filterDueFrom}
              />
            </label>
            <label>
              Vencimento até
              <input
                onChange={(e) => {
                  setFilterDueTo(e.target.value)
                  setEntriesPage(1)
                }}
                type="date"
                value={filterDueTo}
              />
            </label>
            <label>
              Ordenar por
              <select
                onChange={(e) => {
                  setFilterSort(e.target.value as EntrySortOption)
                  setEntriesPage(1)
                }}
                value={filterSort}
              >
                {Object.entries(ENTRY_SORT_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </label>
            <div className="fin-filter-bar-actions">
              <button
                aria-expanded={showAdvancedFilters}
                className={`fin-btn ${showAdvancedFilters || advancedFilterCount > 0 ? 'is-active-filter' : ''}`}
                onClick={() => setShowAdvancedFilters((prev) => !prev)}
                type="button"
              >
                {showAdvancedFilters ? 'Ocultar avançados' : 'Filtros avançados'}
                {advancedFilterCount > 0 && (
                  <span className="fin-filter-count-badge">{advancedFilterCount}</span>
                )}
              </button>
              <button
                aria-pressed={showCancelledEntries}
                className={`fin-btn ${showCancelledEntries ? 'is-active-filter' : ''}`}
                onClick={() => {
                  setShowCancelledEntries((prev) => !prev)
                  setEntriesPage(1)
                }}
                type="button"
              >
                {showCancelledEntries ? 'Ocultar cancelados' : 'Mostrar cancelados'}
              </button>
              {activeFilterChips.length > 0 && (
                <button
                  className="fin-clear-btn"
                  onClick={clearAllEntryFilters}
                  type="button"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          </div>

          {showAdvancedFilters && (
            <div className="fin-advanced-filters">
              <div className="fin-form-grid" style={{ marginTop: 0 }}>
                <label>
                  Centro de Custo
                  <select
                    onChange={(e) => {
                      setFilterCostCenterId(e.target.value)
                      setEntriesPage(1)
                    }}
                    value={filterCostCenterId}
                  >
                    <option value="">Todos</option>
                    {costCenters.map((cc) => (
                      <option key={cc.id} value={cc.id}>{cc.code} · {cc.name}</option>
                    ))}
                  </select>
                </label>
                {!isPersonal && (
                  <label>
                    Cliente / Fornecedor
                    <select
                      onChange={(e) => {
                        setFilterClientId(e.target.value)
                        setEntriesPage(1)
                      }}
                      value={filterClientId}
                    >
                      <option value="">Todos</option>
                      {filterCounterparties.map((cp) => (
                        <option key={cp.id} value={cp.id}>
                          {cp.tradeName || cp.registeredCompanyName}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Competência de
                  <input
                    onChange={(e) => {
                      setFilterCompetenceFrom(e.target.value)
                      setEntriesPage(1)
                    }}
                    type="date"
                    value={filterCompetenceFrom}
                  />
                </label>
                <label>
                  Competência até
                  <input
                    onChange={(e) => {
                      setFilterCompetenceTo(e.target.value)
                      setEntriesPage(1)
                    }}
                    type="date"
                    value={filterCompetenceTo}
                  />
                </label>
                <label>
                  Valor líquido mín. (R$)
                  <input
                    inputMode="decimal"
                    onChange={(e) => setFilterMinAmount(e.target.value)}
                    placeholder="Ex.: 100,00"
                    type="text"
                    value={filterMinAmount}
                  />
                </label>
                <label>
                  Valor líquido máx. (R$)
                  <input
                    inputMode="decimal"
                    onChange={(e) => setFilterMaxAmount(e.target.value)}
                    placeholder="Ex.: 5000,00"
                    type="text"
                    value={filterMaxAmount}
                  />
                </label>
              </div>
              {!isPersonal && (
                <label className="fin-checkbox-inline">
                  <input
                    checked={filterExcludeIntercompany}
                    onChange={(e) => {
                      setFilterExcludeIntercompany(e.target.checked)
                      setEntriesPage(1)
                    }}
                    type="checkbox"
                  />
                  <span>Ocultar lançamentos intercompany (transferências entre Matriz e Filiais)</span>
                </label>
              )}
            </div>
          )}

          {activeFilterChips.length > 0 && (
            <div className="fin-active-chips" aria-label="Filtros ativos">
              <span>Filtros ativos:</span>
              {activeFilterChips.map((chip) => (
                <span className="fin-chip" key={chip.key}>
                  {chip.label}
                  <button
                    aria-label={`Remover filtro ${chip.label}`}
                    onClick={chip.onClear}
                    type="button"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="fin-results-summary" aria-live="polite">
            <div className="fin-summary-pill">
              <span>Exibindo</span>
              <strong>
                {displayedEntries.length} de {entriesTotal} título(s)
              </strong>
            </div>
            <div className="fin-summary-pill">
              <span>Total Líquido (filtro)</span>
              <strong>{formatCentsBRL(summaryNetTotalCents)}</strong>
            </div>
            <div className="fin-summary-pill">
              <span>Em Aberto (filtro)</span>
              <strong>{formatCentsBRL(summaryOpenTotalCents)}</strong>
            </div>
          </div>

          <div className="fin-table-wrap">
            <table className="fin-table">
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th>Descrição</th>
                  <th>Vencimento</th>
                  <th>Valor Líquido</th>
                  <th>Em Aberto</th>
                  <th>Situação</th>
                </tr>
              </thead>
              <tbody>
                {displayedEntries.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', color: 'var(--muted)' }}>
                      {loadErrorMessage
                        ? 'Não foi possível carregar os títulos devido a uma falha na API.'
                        : activeFilterChips.length > 0
                          ? 'Nenhum título encontrado para os filtros aplicados.'
                          : 'Nenhum título financeiro encontrado.'}
                    </td>
                  </tr>
                ) : (
                  displayedEntries.map((entry) => {
                    const isExpanded = expandedEntryId === entry.id
                    const settlements = entrySettlements[entry.id] ?? []
                    const reversedIds = new Set(
                      settlements
                        .filter((s) => s.reversedSettlementId)
                        .map((s) => s.reversedSettlementId as string),
                    )
                    const canSettle =
                      canWrite &&
                      entry.status !== 'paid' &&
                      entry.status !== 'cancelled' &&
                      entry.status !== 'draft'
                    const canCancel =
                      canWrite &&
                      entry.settledAmountCents === 0 &&
                      entry.status !== 'paid' &&
                      entry.status !== 'cancelled'

                    return (
                      <Fragment key={entry.id}>
                        <tr
                          className="is-clickable"
                          onClick={() => handleToggleExpand(entry)}
                        >
                          <td>
                            <span className={`fin-badge is-${entry.entryType}`}>
                              {entry.entryType === 'receivable' ? 'A Receber' : 'A Pagar'}
                            </span>
                          </td>
                          <td>
                            <strong>{entry.description}</strong>
                            {entry.categoryName && (
                              <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                                {entry.categoryCode} · {entry.categoryName}
                              </div>
                            )}
                            {entry.entryType === 'receivable' && (entry.hasBoleto || entry.autoReminderEnabled) && (
                              <div className="fin-entry-tags">
                                {entry.hasBoleto && (
                                  <span className="fin-badge">📄 Boleto</span>
                                )}
                                {entry.autoReminderEnabled && (
                                  <span className={`fin-badge ${entry.reminderPausedAt ? 'is-pending' : 'is-paid'}`}>
                                    {entry.reminderPausedAt ? 'Régua pausada' : 'Régua ativa'}
                                    {entry.reminderLastStage ? ` · ${entry.reminderLastStage}` : ''}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td>{formatDateBR(entry.dueDate)}</td>
                          <td>{formatCentsBRL(entry.netAmountCents)}</td>
                          <td>{formatCentsBRL(entry.remainingAmountCents)}</td>
                          <td>
                            <span className={`fin-badge is-${entry.status}`}>
                              {STATUS_LABELS[entry.status]}
                            </span>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="fin-detail-row">
                            <td colSpan={6}>
                              <div className="fin-detail-grid">
                                <div>
                                  <small>Competência</small>
                                  <span>{formatDateBR(entry.competenceDate)}</span>
                                </div>
                                <div>
                                  <small>Emissão</small>
                                  <span>{formatDateBR(entry.issueDate)}</span>
                                </div>
                                <div>
                                  <small>Contraparte</small>
                                  <span>{entry.counterpartyName || '—'}</span>
                                </div>
                                <div>
                                  <small>Parcela / Liquidado</small>
                                  <span>
                                    {entry.installmentNumber}/{entry.totalInstallments} ·{' '}
                                    {formatCentsBRL(entry.settledAmountCents)}
                                  </span>
                                </div>
                              </div>

                              {entry.cancelReason && (
                                <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--danger-text)' }}>
                                  Motivo do cancelamento: {entry.cancelReason}
                                </p>
                              )}

                              <div className="fin-actions-row">
                                {canSettle && (
                                  <button
                                    className="fin-btn is-primary"
                                    onClick={() => openSettleModal(entry)}
                                    type="button"
                                  >
                                    Registrar Baixa
                                  </button>
                                )}
                                {entry.entryType === 'receivable' &&
                                  (canWrite || entry.hasBoleto || entry.autoReminderEnabled) && (
                                    <button
                                      className="fin-btn"
                                      onClick={() => setReminderModalEntry(entry)}
                                      type="button"
                                    >
                                      Boleto & Cobrança
                                    </button>
                                  )}
                                {canCancel && (
                                  <button
                                    className="fin-btn is-danger"
                                    onClick={() => {
                                      setCancellingEntry(entry)
                                      setActionReason('')
                                    }}
                                    type="button"
                                  >
                                    Cancelar Título
                                  </button>
                                )}
                              </div>

                              {(() => {
                                const activeSettlements = settlements.filter(
                                  (s) => s.settlementType === 'payment' && !reversedIds.has(s.id),
                                )
                                const reversedCount = settlements.length - activeSettlements.length
                                const visibleSettlements = showReversedSettlements ? settlements : activeSettlements
                                return (
                                  <div style={{ marginTop: 14 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                                      <strong style={{ fontSize: 12 }}>Histórico de Baixas e Estornos (Imutável)</strong>
                                      {reversedCount > 0 && (
                                        <button
                                          aria-pressed={showReversedSettlements}
                                          className={`fin-btn ${showReversedSettlements ? 'is-active-filter' : ''}`}
                                          onClick={() => setShowReversedSettlements((prev) => !prev)}
                                          type="button"
                                        >
                                          {showReversedSettlements
                                            ? `Ocultar estornadas (${reversedCount})`
                                            : `Mostrar estornadas (${reversedCount})`}
                                        </button>
                                      )}
                                    </div>
                                    {visibleSettlements.length === 0 ? (
                                      <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                                        {reversedCount > 0
                                          ? `Nenhuma baixa ativa. Há ${reversedCount} registro(s) estornado(s) oculto(s).`
                                          : 'Nenhuma movimentação registrada ainda para este título.'}
                                      </p>
                                    ) : (
                                      <div className="fin-settlement-list">
                                        {visibleSettlements.map((s) => {
                                          const alreadyReversed = reversedIds.has(s.id)
                                          return (
                                            <div className="fin-settlement-item" key={s.id}>
                                              <div>
                                                <strong>
                                                  {s.settlementType === 'reversal' ? '↩ ESTORNO' : '✓ BAIXA'} ·{' '}
                                                  {formatCentsBRL(s.totalSettledCents)}
                                                </strong>{' '}
                                                <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                                                  (Principal {formatCentsBRL(s.principalCents)} · Taxa{' '}
                                                  {formatCentsBRL(s.gatewayFeeCents)} · {PAYMENT_METHOD_LABELS[s.paymentMethod]} ·{' '}
                                                  {s.accountName ?? 'Conta'} · {formatDateBR(s.settledAt)})
                                                </span>
                                                {s.notes && (
                                                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>{s.notes}</div>
                                                )}
                                              </div>
                                              {canWrite && s.settlementType === 'payment' && !alreadyReversed && (
                                                <button
                                                  className="fin-btn is-danger"
                                                  onClick={() => {
                                                    setReversingSettlement(s)
                                                    setActionReason('')
                                                  }}
                                                  type="button"
                                                >
                                                  Estornar
                                                </button>
                                              )}
                                              {alreadyReversed && (
                                                <span className="fin-badge is-cancelled">Estornada</span>
                                              )}
                                            </div>
                                          )
                                        })}
                                      </div>
                                    )}
                                  </div>
                                )
                              })()}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="fin-pagination-bar">
            <div className="fin-pagination-summary">
              <span>
                Página {entriesPage} de {entriesTotalPages} ({entriesTotal} título(s))
              </span>
              <label className="fin-page-size-label">
                Por página
                <select
                  onChange={(e) => {
                    setEntriesLimit(Number(e.target.value) as 15 | 25 | 50 | 100)
                    setEntriesPage(1)
                  }}
                  value={entriesLimit}
                >
                  <option value={15}>15</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </label>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="fin-btn"
                disabled={entriesPage <= 1}
                onClick={() => setEntriesPage((p) => Math.max(1, p - 1))}
                type="button"
              >
                Anterior
              </button>
              <button
                className="fin-btn"
                disabled={entriesPage >= entriesTotalPages}
                onClick={() => setEntriesPage((p) => p + 1)}
                type="button"
              >
                Próxima
              </button>
            </div>
          </div>
        </section>
      )}

      {subTab === 'structure' && (() => {
        const visibleAccounts = showInactiveStructure ? accounts : accounts.filter((a) => a.active)
        const visibleCategories = showInactiveStructure ? categories : categories.filter((c) => c.active)
        const visibleCostCenters = showInactiveStructure ? costCenters : costCenters.filter((cc) => cc.active)
        const inactiveStructureCount =
          accounts.filter((a) => !a.active).length +
          categories.filter((c) => !c.active).length +
          costCenters.filter((cc) => !cc.active).length

        return (
        <>
          {isCompanyAdmin && (
            <section className="fin-panel fin-code-mode-bar" aria-label="Preferência de códigos financeiros">
              <div>
                <strong>Codificação de Categorias e Centros de Custo</strong>
                <p className="fin-helper-note">
                  {allowManualFinanceCodes
                    ? 'Modo manual habilitado: você pode informar um código personalizado para integrar com outro sistema ou deixar em branco para gerar automaticamente.'
                    : 'Por padrão, os códigos são gerados automaticamente (ex.: CC-01, 3.04). Habilite o modo manual se precisar replicar códigos de outro sistema.'}
                </p>
              </div>
              <button
                className={`fin-btn ${allowManualFinanceCodes ? 'is-primary' : ''}`}
                disabled={isMutating}
                onClick={() => void handleToggleManualFinanceCodes()}
                type="button"
              >
                {allowManualFinanceCodes ? 'Códigos Manuais: Ativo ✓' : 'Habilitar Código Manual'}
              </button>
            </section>
          )}

          <section className="fin-panel is-accent">
            <div className="fin-section-heading">
              <h3>Contas Financeiras e Caixas</h3>
              {inactiveStructureCount > 0 && (
                <button
                  aria-pressed={showInactiveStructure}
                  className={`fin-btn ${showInactiveStructure ? 'is-active-filter' : ''}`}
                  onClick={() => setShowInactiveStructure((prev) => !prev)}
                  type="button"
                >
                  {showInactiveStructure
                    ? `Ocultar inativos (${inactiveStructureCount})`
                    : `Mostrar inativos (${inactiveStructureCount})`}
                </button>
              )}
            </div>
            <div className="fin-cards-grid">
              {visibleAccounts.map((acc) => (
                <article className="fin-account-card" key={acc.id}>
                  <div className="fin-card-top">
                    <strong>{acc.name}</strong>
                    <span className={`fin-badge ${acc.active ? 'is-paid' : 'is-cancelled'}`}>
                      {acc.active ? 'Ativa' : 'Inativa'}
                    </span>
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {ACCOUNT_TYPE_LABELS[acc.type]} {acc.bankCode ? `· Banco ${acc.bankCode}` : ''}
                  </span>
                  <strong style={{ fontSize: 20 }}>{formatCentsBRL(acc.currentBalanceCents)}</strong>
                  {canWrite && (
                    <button
                      className="fin-btn"
                      disabled={isMutating}
                      onClick={() => void handleToggleAccountActive(acc)}
                      type="button"
                    >
                      {acc.active ? 'Desativar Conta' : 'Reativar Conta'}
                    </button>
                  )}
                </article>
              ))}
            </div>

            {canWrite && (
              <form className="fin-form-grid" onSubmit={(e) => void handleCreateAccount(e)} style={{ marginTop: 20 }}>
                <label className="fin-span-2">
                  Nome da Nova Conta
                  <input
                    onChange={(e) => setAccName(e.target.value)}
                    placeholder="Ex.: Banco Inter PJ Matriz"
                    required
                    value={accName}
                  />
                </label>
                <label>
                  Tipo
                  <select onChange={(e) => setAccType(e.target.value as AccountType)} value={accType}>
                    {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Código Banco (opcional)
                  <input onChange={(e) => setAccBankCode(e.target.value)} placeholder="Ex.: 077" value={accBankCode} />
                </label>
                <label>
                  Saldo Inicial (R$)
                  <input onChange={(e) => setAccInitialBalance(e.target.value)} required value={accInitialBalance} />
                </label>
                <label>
                  Data do Saldo Inicial
                  <input
                    onChange={(e) => setAccInitialDate(e.target.value)}
                    required
                    type="date"
                    value={accInitialDate}
                  />
                </label>
                <div className="fin-span-2" style={{ display: 'flex', alignItems: 'end' }}>
                  <button className="fin-btn is-primary" disabled={isMutating} type="submit">
                    + Cadastrar Conta
                  </button>
                </div>
              </form>
            )}
          </section>

          <div className="fin-grid-2">
            <section className="fin-panel">
              <h3>Plano de Categorias ({visibleCategories.length})</h3>
              <div className="fin-table-wrap" style={{ maxHeight: 320, overflowY: 'auto' }}>
                <table className="fin-table">
                  <thead>
                    <tr>
                      <th>Código</th>
                      <th>Nome</th>
                      <th>Natureza</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleCategories.map((cat) => (
                      <tr key={cat.id}>
                        <td><strong>{cat.code}</strong></td>
                        <td>
                          {cat.name}{' '}
                          {cat.isSystem && <span className="fin-badge">Padrão</span>}
                        </td>
                        <td>{CATEGORY_KIND_LABELS[cat.kind]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {canWrite && (
                <form className="fin-inline-form" onSubmit={(e) => void handleCreateCategory(e)} style={{ marginTop: 14 }}>
                  {allowManualFinanceCodes && (
                    <label>
                      Código (opcional)
                      <input onChange={(e) => setCatCode(e.target.value)} placeholder="Vazio = automático (ex.: 3.04)" value={catCode} />
                    </label>
                  )}
                  <label className={allowManualFinanceCodes ? '' : 'fin-span-2'}>
                    Natureza
                    <select onChange={(e) => setCatKind(e.target.value as CategoryKind)} value={catKind}>
                      {Object.entries(CATEGORY_KIND_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label className="fin-span-2">
                    Nome da Categoria
                    <input onChange={(e) => setCatName(e.target.value)} placeholder="Ex.: Viagens e Hospedagem" required value={catName} />
                  </label>
                  <div className="fin-span-2" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                    {!allowManualFinanceCodes && (
                      <span className="fin-helper-note">Código gerado automaticamente pela natureza.</span>
                    )}
                    <button className="fin-btn is-primary" disabled={isMutating} type="submit">
                      + Adicionar Categoria
                    </button>
                  </div>
                </form>
              )}
            </section>

            <section className="fin-panel">
              <h3>Centros de Custo ({visibleCostCenters.length})</h3>
              <div className="fin-table-wrap" style={{ maxHeight: 320, overflowY: 'auto' }}>
                <table className="fin-table">
                  <thead>
                    <tr>
                      <th>Código</th>
                      <th>Nome</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleCostCenters.length === 0 ? (
                      <tr>
                        <td colSpan={3} style={{ color: 'var(--muted)' }}>
                          Nenhum centro de custo cadastrado.
                        </td>
                      </tr>
                    ) : (
                      visibleCostCenters.map((cc) => (
                        <tr key={cc.id}>
                          <td><strong>{cc.code}</strong></td>
                          <td>{cc.name}</td>
                          <td>{cc.active ? 'Ativo' : 'Inativo'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {canWrite && (
                <form className="fin-inline-form" onSubmit={(e) => void handleCreateCostCenter(e)} style={{ marginTop: 14 }}>
                  {allowManualFinanceCodes && (
                    <label>
                      Código (opcional)
                      <input onChange={(e) => setCcCode(e.target.value)} placeholder="Vazio = automático (CC-01)" value={ccCode} />
                    </label>
                  )}
                  <label className={allowManualFinanceCodes ? '' : 'fin-span-2'}>
                    Nome
                    <input onChange={(e) => setCcName(e.target.value)} placeholder="Ex.: Operações Cloud" required value={ccName} />
                  </label>
                  <div className="fin-span-2" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                    {!allowManualFinanceCodes && (
                      <span className="fin-helper-note">Código sequencial automático (ex.: CC-01).</span>
                    )}
                    <button className="fin-btn is-primary" disabled={isMutating} type="submit">
                      + Adicionar Centro de Custo
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>
        </>
        )
      })()}

      {/* Modal: Novo Título */}
      {isNewEntryOpen && (
        <div className="fin-modal-backdrop" role="dialog" aria-modal="true" aria-label="Novo Título Financeiro">
          <div className="fin-modal">
            <div className="fin-modal-header">
              <h3>Novo Título Financeiro</h3>
              <button
                aria-label="Fechar modal"
                className="fin-modal-close"
                onClick={() => setIsNewEntryOpen(false)}
                type="button"
              >
                ×
              </button>
            </div>
            <div className="fin-modal-body">
              <form className="fin-inline-form" onSubmit={(e) => void handleCreateEntry(e)}>
              <label>
                Tipo
                <select onChange={(e) => setEntryType(e.target.value as EntryType)} value={entryType}>
                  <option value="receivable">A Receber</option>
                  <option value="payable">A Pagar</option>
                </select>
              </label>
              <label>
                Categoria
                <select onChange={(e) => setEntryCategoryId(e.target.value)} required value={entryCategoryId}>
                  {categories.filter((c) => c.active).map((c) => (
                    <option key={c.id} value={c.id}>{c.code} · {c.name}</option>
                  ))}
                </select>
              </label>
              <label className="fin-span-2">
                Descrição
                <input
                  onChange={(e) => setEntryDescription(e.target.value)}
                  placeholder="Ex.: Assinatura Plano Pro - Cliente X"
                  required
                  value={entryDescription}
                />
              </label>
              <label>
                {isPersonal ? 'Buscar Cliente (opcional)' : 'Buscar Cliente / Fornecedor'}
                <input
                  onChange={(e) => setEntryClientSearch(e.target.value)}
                  placeholder="Filtrar por nome ou CNPJ/CPF..."
                  type="search"
                  value={entryClientSearch}
                />
              </label>
              <label>
                {isPersonal
                  ? 'Cliente vinculado (opcional para uso pessoal)'
                  : 'Cliente / Fornecedor cadastrado *'}
                <select
                  onChange={(e) => setEntryClientId(e.target.value)}
                  required={!isPersonal}
                  value={entryClientId}
                >
                  {isPersonal && (
                    <option value="">Sem vínculo (lançamento pessoal / avulso)</option>
                  )}
                  {counterparties.length === 0 && !isPersonal ? (
                    <option value="">Nenhum cadastro encontrado</option>
                  ) : (
                    counterparties.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.tradeName} {c.document ? `(${c.document})` : ''}
                      </option>
                    ))
                  )}
                </select>
                {!isPersonal && counterparties.length === 0 && (
                  <span className="fin-helper-note">
                    Cadastre clientes/fornecedores primeiro na aba Clientes.
                  </span>
                )}
              </label>
              {isPersonal && !entryClientId && (
                <label className="fin-span-2">
                  Nome do Estabelecimento / Pessoa (opcional)
                  <input
                    maxLength={120}
                    onChange={(e) => setEntryCounterpartyName(e.target.value)}
                    placeholder="Ex.: Supermercado, Energia Elétrica, Salário..."
                    value={entryCounterpartyName}
                  />
                </label>
              )}
              <label className="fin-span-2">
                <span className="fin-label-header">
                  <span>Centro de Custo</span>
                  <button
                    className="fin-link-btn"
                    onClick={() => setIsQuickCostCenterOpen((v) => !v)}
                    type="button"
                  >
                    {isQuickCostCenterOpen ? 'Fechar novo centro' : '+ Novo centro de custo'}
                  </button>
                </span>
                <select onChange={(e) => setEntryCostCenterId(e.target.value)} value={entryCostCenterId}>
                  <option value="">Nenhum</option>
                  {costCenters.filter((cc) => cc.active).map((cc) => (
                    <option key={cc.id} value={cc.id}>{cc.code} · {cc.name}</option>
                  ))}
                </select>
              </label>
              {isQuickCostCenterOpen && (
                <div className="fin-quick-box fin-span-2">
                  <div className="fin-quick-box-header">
                    <span className="fin-helper-note">
                      {allowManualFinanceCodes
                        ? 'Código manual ativo (deixe em branco para automático)'
                        : 'Código gerado automaticamente (ex.: CC-01)'}
                    </span>
                    {isCompanyAdmin && (
                      <button
                        className="fin-link-btn"
                        disabled={isMutating}
                        onClick={() => void handleToggleManualFinanceCodes()}
                        type="button"
                      >
                        {allowManualFinanceCodes ? 'Voltar p/ automático' : 'Habilitar código manual'}
                      </button>
                    )}
                  </div>
                  {allowManualFinanceCodes && (
                    <label>
                      Código (opcional)
                      <input
                        onChange={(e) => setQuickCcCode(e.target.value)}
                        placeholder="Vazio = automático (CC-01)"
                        value={quickCcCode}
                      />
                    </label>
                  )}
                  <label className={allowManualFinanceCodes ? '' : 'fin-span-2'}>
                    Nome do Centro de Custo
                    <input
                      onChange={(e) => setQuickCcName(e.target.value)}
                      placeholder="Ex.: Operações IA / Cloud"
                      value={quickCcName}
                    />
                  </label>
                  <button
                    className="fin-btn is-primary"
                    disabled={isMutating}
                    onClick={() => void handleQuickCreateCostCenter()}
                    type="button"
                  >
                    Salvar Centro
                  </button>
                </div>
              )}
              <label className="fin-span-2">
                Como deseja informar o valor?
                <select
                  onChange={(e) => {
                    setEntryAmountMode(e.target.value as 'total' | 'installment')
                    setPastLateDetails({})
                  }}
                  value={entryAmountMode}
                >
                  <option value="total">Valor Total (divide automaticamente entre as parcelas)</option>
                  <option value="installment">Valor da Parcela (repete este valor em cada parcela)</option>
                </select>
              </label>
              <label>
                {entryAmountMode === 'installment' && Number(entryInstallments) > 1
                  ? 'Valor da Parcela (R$)'
                  : 'Valor Total (R$)'}
                <input
                  onChange={(e) => {
                    setEntryAmount(e.target.value)
                    setPastLateDetails({})
                  }}
                  placeholder="Ex.: 600,00"
                  required
                  value={entryAmount}
                />
              </label>
              <label>
                Parcelas
                <input
                  max={60}
                  min={1}
                  onChange={(e) => {
                    setEntryInstallments(e.target.value)
                    setPastLateDetails({})
                  }}
                  required
                  type="number"
                  value={entryInstallments}
                />
              </label>
              {Number(entryInstallments) > 1 && (
                <label className="fin-span-2">
                  Dia do Mês de Vencimento das Parcelas (1 a 31) *
                  <input
                    max={31}
                    min={1}
                    onChange={(e) => setEntryInstallmentDueDay(e.target.value)}
                    placeholder="Ex.: 10 (ajustado ao último dia em meses mais curtos)"
                    required
                    type="number"
                    value={entryInstallmentDueDay}
                  />
                </label>
              )}
              {entryInstallmentPreview && (
                <div className="fin-installment-preview fin-span-2" role="status">
                  {entryInstallmentPreview}
                </div>
              )}
              <label>
                Data de Competência
                <input
                  onChange={(e) => setEntryCompetenceDate(e.target.value)}
                  required
                  type="date"
                  value={entryCompetenceDate}
                />
              </label>
              <label>
                {Number(entryInstallments) > 1 ? 'Mês/Data Base da 1ª Parcela' : 'Data de Vencimento'}
                <input
                  onChange={(e) => setEntryDueDate(e.target.value)}
                  required
                  type="date"
                  value={entryDueDate}
                />
              </label>

              {pastInstallments.length > 0 && (
                <div className="fin-past-box fin-span-2">
                  <div className="fin-past-head">
                    <div>
                      <strong>
                        {pastInstallments.length === 1
                          ? '1 parcela possui vencimento anterior a hoje'
                          : `${pastInstallments.length} parcelas possuem vencimento anterior a hoje`}
                      </strong>
                      <p>
                        {pastInstallments.length === 1
                          ? 'Esta parcela já foi quitada anteriormente?'
                          : 'As parcelas anteriores já foram quitadas?'}
                      </p>
                    </div>
                    <div className="fin-past-toggle" role="group" aria-label="Status das parcelas anteriores">
                      <button
                        className={`fin-btn ${pastPaidChoice === 'no' ? 'is-primary' : ''}`}
                        onClick={() => setPastPaidChoice('no')}
                        style={{ minHeight: 34, padding: '0 10px', fontSize: 12 }}
                        type="button"
                      >
                        Não (manter vencidas)
                      </button>
                      <button
                        className={`fin-btn ${pastPaidChoice === 'yes' ? 'is-primary' : ''}`}
                        onClick={() => setPastPaidChoice('yes')}
                        style={{ minHeight: 34, padding: '0 10px', fontSize: 12 }}
                        type="button"
                      >
                        Sim, já quitadas
                      </button>
                    </div>
                  </div>

                  {pastPaidChoice === 'yes' && (
                    <div className="fin-past-details">
                      <div className="fin-past-list">
                        {pastInstallments.map((part) => {
                          const isSelected = pastSelectedNumbers[part.installmentNumber] ?? true
                          const detail = pastLateDetails[part.installmentNumber]
                          const isLate = Boolean(pastAnyLate && detail?.paidLate)
                          const defaultPaidStr = (part.amountCents / 100)
                            .toFixed(2)
                            .replace('.', ',')
                          const currentPaidStr = detail?.totalPaidInput ?? defaultPaidStr
                          let liveInterestCents = 0
                          let underpaidWarning = false
                          if (isLate) {
                            try {
                              const parsedPaid = parseCurrencyInputToCents(currentPaidStr)
                              if (parsedPaid < part.amountCents) {
                                underpaidWarning = true
                              } else {
                                liveInterestCents = parsedPaid - part.amountCents
                              }
                            } catch {
                              underpaidWarning = true
                            }
                          }

                          return (
                            <div
                              className={`fin-past-row ${isSelected ? 'is-selected' : ''}`}
                              key={part.installmentNumber}
                            >
                              <div className="fin-past-row-top">
                                <label className="fin-past-check">
                                  <input
                                    checked={isSelected}
                                    onChange={(e) =>
                                      setPastSelectedNumbers((prev) => ({
                                        ...prev,
                                        [part.installmentNumber]: e.target.checked,
                                      }))
                                    }
                                    type="checkbox"
                                  />
                                  <span>
                                    Parcela {part.installmentNumber}/{Number(entryInstallments) || 1} · venc.{' '}
                                    {formatDateBR(part.dueDate)} ·{' '}
                                    <strong>{formatCentsBRL(part.amountCents)}</strong>
                                  </span>
                                </label>

                                {isSelected && pastAnyLate && (
                                  <label className="fin-past-check">
                                    <input
                                      checked={isLate}
                                      onChange={(e) =>
                                        setPastLateDetails((prev) => ({
                                          ...prev,
                                          [part.installmentNumber]: {
                                            paidLate: e.target.checked,
                                            settledAt:
                                              prev[part.installmentNumber]?.settledAt ||
                                              bounds.today,
                                            totalPaidInput:
                                              prev[part.installmentNumber]?.totalPaidInput ||
                                              defaultPaidStr,
                                          },
                                        }))
                                      }
                                      type="checkbox"
                                    />
                                    <span>Paga com atraso</span>
                                  </label>
                                )}
                              </div>

                              {isSelected && isLate && (
                                <div className="fin-past-late-grid">
                                  <label>
                                    Data do pagamento
                                    <input
                                      onChange={(e) =>
                                        setPastLateDetails((prev) => ({
                                          ...prev,
                                          [part.installmentNumber]: {
                                            paidLate: true,
                                            settledAt: e.target.value,
                                            totalPaidInput:
                                              prev[part.installmentNumber]?.totalPaidInput ||
                                              defaultPaidStr,
                                          },
                                        }))
                                      }
                                      type="date"
                                      value={detail?.settledAt || bounds.today}
                                    />
                                  </label>
                                  <label>
                                    Valor total pago c/ juros (R$)
                                    <input
                                      inputMode="decimal"
                                      onChange={(e) =>
                                        setPastLateDetails((prev) => ({
                                          ...prev,
                                          [part.installmentNumber]: {
                                            paidLate: true,
                                            settledAt:
                                              prev[part.installmentNumber]?.settledAt ||
                                              bounds.today,
                                            totalPaidInput: e.target.value,
                                          },
                                        }))
                                      }
                                      placeholder={defaultPaidStr}
                                      value={currentPaidStr}
                                    />
                                  </label>
                                  <div className="fin-past-interest-pill">
                                    {underpaidWarning ? (
                                      <span style={{ color: 'var(--danger-text)' }}>
                                        Informe valor maior ou igual a {formatCentsBRL(part.amountCents)}
                                      </span>
                                    ) : (
                                      <span style={{ color: liveInterestCents > 0 ? 'var(--warning-text)' : 'var(--muted)' }}>
                                        Juros/encargos: + {formatCentsBRL(liveInterestCents)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>

                      <div className="fin-past-head" style={{ marginTop: 4 }}>
                        <p style={{ margin: 0, color: 'var(--ink)', fontWeight: 650 }}>
                          Alguma dessas parcelas foi paga com atraso (juros/multa)?
                        </p>
                        <div className="fin-past-toggle" role="group" aria-label="Pagamento com atraso">
                          <button
                            className={`fin-btn ${!pastAnyLate ? 'is-primary' : ''}`}
                            onClick={() => setPastAnyLate(false)}
                            style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}
                            type="button"
                          >
                            Não (em dia)
                          </button>
                          <button
                            className={`fin-btn ${pastAnyLate ? 'is-primary' : ''}`}
                            onClick={() => setPastAnyLate(true)}
                            style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}
                            type="button"
                          >
                            Sim, informar atraso
                          </button>
                        </div>
                      </div>

                      <div className="fin-past-balance-box">
                        <label className="fin-past-check">
                          <input
                            checked={!pastAffectBalance}
                            name="pastBalanceMode"
                            onChange={() => setPastAffectBalance(false)}
                            type="radio"
                          />
                          <span>
                            <strong>Apenas histórico</strong> — marca como Liquidado sem alterar o saldo atual da conta
                          </span>
                        </label>
                        <label className="fin-past-check">
                          <input
                            checked={pastAffectBalance}
                            name="pastBalanceMode"
                            onChange={() => {
                              setPastAffectBalance(true)
                              setPastAccountId((prev) => prev || accounts.find((a) => a.active)?.id || '')
                            }}
                            type="radio"
                          />
                          <span>
                            <strong>Movimentar conta agora</strong> — gera baixa no extrato e atualiza o saldo da conta
                          </span>
                        </label>

                        {pastAffectBalance && (
                          <div className="fin-inline-form" style={{ marginTop: 8 }}>
                            <label>
                              Conta financeira
                              <select
                                onChange={(e) => setPastAccountId(e.target.value)}
                                required
                                value={pastAccountId || accounts.find((a) => a.active)?.id || ''}
                              >
                                {accounts.filter((a) => a.active).length === 0 ? (
                                  <option value="">Nenhuma conta ativa cadastrada</option>
                                ) : (
                                  accounts
                                    .filter((a) => a.active)
                                    .map((acc) => (
                                    <option key={acc.id} value={acc.id}>
                                      {acc.name} ({formatCentsBRL(acc.currentBalanceCents)})
                                    </option>
                                  ))
                                )}
                              </select>
                            </label>
                            <label>
                              Forma de pagamento
                              <select
                                onChange={(e) => setPastPaymentMethod(e.target.value as PaymentMethod)}
                                value={pastPaymentMethod}
                              >
                                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
                                  <option key={k} value={k}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="fin-actions-row fin-span-2" style={{ justifyContent: 'end' }}>
                <button className="fin-btn" onClick={() => setIsNewEntryOpen(false)} type="button">Cancelar</button>
                <button className="fin-btn is-primary" disabled={isMutating} type="submit">Lançar Título</button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Gerar de Serviço */}
      {isFromServiceOpen && (
        <div className="fin-modal-backdrop" role="dialog" aria-modal="true" aria-label="Gerar Título de Serviço">
          <div className="fin-modal">
            <div className="fin-modal-header">
              <h3>Gerar Conta a Receber de Serviço</h3>
              <button
                aria-label="Fechar modal"
                className="fin-modal-close"
                onClick={() => setIsFromServiceOpen(false)}
                type="button"
              >
                ×
              </button>
            </div>
            <div className="fin-modal-body">
              <form className="fin-inline-form" onSubmit={(e) => void handleCreateFromService(e)}>
              <label className="fin-span-2">
                Serviço
                <select
                  onChange={(e) => setSelectedServiceId(e.target.value)}
                  required
                  value={selectedServiceId}
                >
                  {serviceOptions.length === 0 ? (
                    <option value="">Nenhum serviço cadastrado neste espaço ainda</option>
                  ) : (
                    serviceOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.serviceName} (R$ {String(s.price)})
                      </option>
                    ))
                  )}
                </select>
              </label>
              {!isPersonal && (
                <label className="fin-span-2">
                  Nota Fiscal Vinculada (opcional)
                  <select onChange={(e) => setSelectedNfId(e.target.value)} value={selectedNfId}>
                    <option value="">Sem vínculo direto com NF</option>
                    {nfOptions.map((n) => (
                      <option key={n.id} value={n.id}>
                        NF {n.numberNf || 'S/N'} · R$ {n.totalValue}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="fin-span-2">
                Vencimento
                <input
                  onChange={(e) => setFromServiceDueDate(e.target.value)}
                  required
                  type="date"
                  value={fromServiceDueDate}
                />
              </label>
              <div className="fin-actions-row fin-span-2" style={{ justifyContent: 'end' }}>
                <button className="fin-btn" onClick={() => setIsFromServiceOpen(false)} type="button">Cancelar</button>
                <button className="fin-btn is-primary" disabled={isMutating || !selectedServiceId} type="submit">
                  Gerar Título
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Registrar Baixa */}
      {settlingEntry && (
        <div className="fin-modal-backdrop" role="dialog" aria-modal="true" aria-label="Registrar Baixa Financeira">
          <div className="fin-modal">
            <div className="fin-modal-header">
              <h3>Registrar Baixa — {settlingEntry.description}</h3>
              <button
                aria-label="Fechar modal"
                className="fin-modal-close"
                onClick={() => setSettlingEntry(null)}
                type="button"
              >
                ×
              </button>
            </div>
            <div className="fin-modal-body">
              <p style={{ margin: '0 0 12px', fontSize: 12, color: 'var(--muted)' }}>
                Saldo em aberto: <strong>{formatCentsBRL(settlingEntry.remainingAmountCents)}</strong>
              </p>
              <form className="fin-inline-form" onSubmit={(e) => void handleSettleSubmit(e)}>
              <label>
                Conta Financeira
                <select onChange={(e) => setSettleAccountId(e.target.value)} required value={settleAccountId}>
                  {accounts.filter((a) => a.active).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatCentsBRL(a.currentBalanceCents)})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Meio de Pagamento
                <select onChange={(e) => setSettleMethod(e.target.value as PaymentMethod)} value={settleMethod}>
                  {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Principal Amortizado (R$)
                <input onChange={(e) => setSettlePrincipal(e.target.value)} required value={settlePrincipal} />
              </label>
              <label>
                Taxa de Gateway / Banco (R$)
                <input onChange={(e) => setSettleFee(e.target.value)} value={settleFee} />
              </label>
              <label>
                Juros (R$)
                <input onChange={(e) => setSettleInterest(e.target.value)} value={settleInterest} />
              </label>
              <label>
                Multa (R$)
                <input onChange={(e) => setSettleFine(e.target.value)} value={settleFine} />
              </label>
              <label>
                Desconto Concedido (R$)
                <input onChange={(e) => setSettleDiscount(e.target.value)} value={settleDiscount} />
              </label>
              <label>
                Observação (opcional)
                <input onChange={(e) => setSettleNotes(e.target.value)} value={settleNotes} />
              </label>
              <div className="fin-actions-row fin-span-2" style={{ justifyContent: 'end' }}>
                <button className="fin-btn" onClick={() => setSettlingEntry(null)} type="button">Cancelar</button>
                <button className="fin-btn is-primary" disabled={isMutating || !settleAccountId} type="submit">
                  Confirmar Baixa
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Estornar Baixa */}
      {reversingSettlement && (
        <div className="fin-modal-backdrop" role="dialog" aria-modal="true" aria-label="Estornar Baixa">
          <div className="fin-modal">
            <div className="fin-modal-header">
              <h3>Estornar Baixa</h3>
              <button
                aria-label="Fechar modal"
                className="fin-modal-close"
                onClick={() => setReversingSettlement(null)}
                type="button"
              >
                ×
              </button>
            </div>
            <div className="fin-modal-body">
              <p style={{ margin: '0 0 12px', fontSize: 13 }}>
                Será gerado um lançamento contábil/financeiro inverso de{' '}
                <strong>{formatCentsBRL(reversingSettlement.totalSettledCents)}</strong> (modelo append-only).
              </p>
              <form onSubmit={(e) => void handleReverseSubmit(e)}>
                <label style={{ display: 'grid', gap: 6, fontSize: 12, fontWeight: 650 }}>
                  Motivo do estorno (obrigatório, mín. 5 caracteres)
                  <textarea
                    minLength={5}
                    onChange={(e) => setActionReason(e.target.value)}
                    required
                    value={actionReason}
                  />
                </label>
                <div className="fin-actions-row" style={{ justifyContent: 'end' }}>
                  <button className="fin-btn" onClick={() => setReversingSettlement(null)} type="button">Fechar</button>
                  <button className="fin-btn is-danger" disabled={isMutating} type="submit">Confirmar Estorno</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Cancelar Título */}
      {cancellingEntry && (
        <div className="fin-modal-backdrop" role="dialog" aria-modal="true" aria-label="Cancelar Título">
          <div className="fin-modal">
            <div className="fin-modal-header">
              <h3>Cancelar Título — {cancellingEntry.description}</h3>
              <button
                aria-label="Fechar modal"
                className="fin-modal-close"
                onClick={() => setCancellingEntry(null)}
                type="button"
              >
                ×
              </button>
            </div>
            <div className="fin-modal-body">
              <form onSubmit={(e) => void handleCancelSubmit(e)}>
                <label style={{ display: 'grid', gap: 6, fontSize: 12, fontWeight: 650 }}>
                  Justificativa do cancelamento (mín. 5 caracteres)
                  <textarea
                    minLength={5}
                    onChange={(e) => setActionReason(e.target.value)}
                    required
                    value={actionReason}
                  />
                </label>
                <div className="fin-actions-row" style={{ justifyContent: 'end' }}>
                  <button className="fin-btn" onClick={() => setCancellingEntry(null)} type="button">Fechar</button>
                  <button className="fin-btn is-danger" disabled={isMutating} type="submit">Confirmar Cancelamento</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {reminderModalEntry && (
        <BoletoReminderModal
          canWrite={canWrite}
          entry={reminderModalEntry}
          isPersonal={isPersonal}
          onClose={() => setReminderModalEntry(null)}
          onEntryUpdated={(updated) => {
            setReminderModalEntry(updated)
            setEntries((prev) =>
              prev.map((item) => (item.id === updated.id ? updated : item)),
            )
          }}
          onLogout={onLogout}
          token={token}
        />
      )}

      {isImportModalOpen && (
        <FinanceImportModal
          categories={categories}
          costCenters={costCenters}
          counterparties={counterparties}
          isPersonal={isPersonal}
          onClose={() => setIsImportModalOpen(false)}
          onImported={async () => {
            reportsDirtyRef.current = true
            await loadEntries()
          }}
          onLogout={onLogout}
          token={token}
        />
      )}
    </section>
  )
}
