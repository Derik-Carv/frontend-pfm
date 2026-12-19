import {
  parseCurrencyInputToCents,
  type AccountType,
  type CategoryKind,
  type EntryStatus,
  type PaymentMethod,
} from '../services/finance'

export const STATUS_LABELS: Record<EntryStatus, string> = {
  draft: 'Rascunho',
  pending: 'Em aberto',
  partially_paid: 'Parcial',
  paid: 'Liquidado',
  overdue: 'Vencido',
  cancelled: 'Cancelado',
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: 'PIX',
  boleto: 'Boleto',
  bank_transfer: 'Transferência (TED/DOC)',
  credit_card: 'Cartão de Crédito',
  debit_card: 'Cartão de Débito',
  cash: 'Dinheiro',
  other: 'Outro',
}

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: 'Conta Corrente',
  savings: 'Poupança',
  cash: 'Caixa Físico',
  gateway: 'Carteira / Gateway',
  credit_card: 'Cartão Corporativo',
}

export const CATEGORY_KIND_LABELS: Record<CategoryKind, string> = {
  revenue: 'Receita',
  deduction: 'Dedução / Imposto',
  direct_cost: 'Custo Direto',
  operating_expense: 'Despesa Operacional',
  financial_result: 'Resultado Financeiro',
  transfer: 'Transferência',
}

export type EntrySortOption =
  | 'default'
  | 'due_asc'
  | 'due_desc'
  | 'amount_desc'
  | 'amount_asc'
  | 'open_desc'

export const ENTRY_SORT_LABELS: Record<EntrySortOption, string> = {
  default: 'Padrão (mais recentes)',
  due_asc: 'Vencimento mais próximo',
  due_desc: 'Vencimento mais distante',
  amount_desc: 'Maior valor líquido',
  amount_asc: 'Menor valor líquido',
  open_desc: 'Maior saldo em aberto',
}

export function formatLocalDateIso(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getDatePresets() {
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

export function getMonthBounds() {
  const presets = getDatePresets()
  return {
    today: presets.today,
    from: presets.thisMonthFrom,
    to: presets.thisMonthTo,
  }
}

export function parseOptionalCents(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  try {
    return parseCurrencyInputToCents(trimmed)
  } catch {
    return null
  }
}

export function centsToInputValue(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',')
}
