import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiRequestError } from './services/api'
import {
  commitImportFinancialEntries,
  createIdempotencyKey,
  downloadImportTemplateCsv,
  formatCentsBRL,
  previewImportFinancialEntries,
  type CostCenter,
  type EntryType,
  type FinanceCounterparty,
  type FinancialCategory,
  type ImportCommitEntryInput,
  type ImportPreviewResponse,
  type ImportPreviewRow,
} from './services/finance'
import { notifyError, notifySuccess, notifyWarning } from './services/toast'

type FinanceImportModalProps = {
  token: string
  isPersonal: boolean
  categories: FinancialCategory[]
  costCenters: CostCenter[]
  counterparties: FinanceCounterparty[]
  onClose: () => void
  onImported: () => Promise<void> | void
  onLogout: () => void
}

type EditableImportRow = ImportPreviewRow & {
  amountInput: string
}

const IMPORT_ROW_STATUS_LABELS: Record<'valid' | 'error' | 'skipped', string> = {
  valid: 'Válida',
  error: 'Erro',
  skipped: 'Ignorada',
}

function formatCentsForInput(cents: number): string {
  if (!Number.isFinite(cents) || cents <= 0) return ''
  return (cents / 100).toFixed(2).replace('.', ',')
}

function isValidIsoDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!m) return false
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  const dt = new Date(Date.UTC(year, month - 1, day))
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  )
}

function parseBrOrUsAmountToCents(raw: string): number {
  const cleaned = raw.replace(/R\$/gi, '').replace(/\s+/g, '')
  if (!cleaned || !/^[\d.,]+$/.test(cleaned)) return 0
  const hasComma = cleaned.includes(',')
  const hasDot = cleaned.includes('.')
  let normalized: string
  if (hasComma && hasDot) {
    normalized =
      cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned.replace(/,/g, '')
  } else if (hasComma) {
    const parts = cleaned.split(',')
    if (parts.length > 2 || parts[1].length > 2) return 0
    normalized = `${parts[0]}.${parts[1]}`
  } else if (hasDot) {
    const parts = cleaned.split('.')
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      normalized = cleaned.replace(/\./g, '')
    } else if (parts.length === 2 && parts[1].length <= 2) {
      normalized = cleaned
    } else {
      return 0
    }
  } else {
    normalized = cleaned
  }
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(normalized)
  if (!match) return 0
  const whole = Number(match[1])
  const frac = Number((match[2] ?? '').padEnd(2, '0'))
  const total = whole * 100 + frac
  return Number.isSafeInteger(total) && total > 0 ? total : 0
}

function revalidateRow(
  row: EditableImportRow,
  activeCategories: FinancialCategory[],
): EditableImportRow {
  if (row.status === 'skipped') {
    return row
  }

  const matchedCat = row.categoryId
    ? activeCategories.find((c) => c.id === row.categoryId) ?? null
    : null

  const errors: string[] = []
  if (row.description.trim().length < 2) {
    errors.push('Descrição deve ter ao menos 2 caracteres')
  }
  if (!isValidIsoDate(row.dueDate)) {
    errors.push('Vencimento inválido')
  }
  if (!matchedCat) {
    errors.push('Selecione uma categoria')
  }
  if (row.amountCents <= 0) {
    errors.push('Informe um valor maior que zero')
  }

  return {
    ...row,
    categoryId: matchedCat?.id ?? null,
    categoryCode: matchedCat?.code ?? null,
    categoryName: matchedCat?.name ?? null,
    status: errors.length > 0 ? 'error' : 'valid',
    reason: errors.length > 0 ? errors.join('; ') : null,
  }
}

export default function FinanceImportModal({
  token,
  isPersonal,
  categories,
  costCenters,
  counterparties,
  onClose,
  onImported,
  onLogout,
}: FinanceImportModalProps) {
  const activeCategories = useMemo(
    () => categories.filter((c) => c.active),
    [categories],
  )
  const activeCostCenters = useMemo(
    () => costCenters.filter((cc) => cc.active),
    [costCenters],
  )

  const defaultExpenseCategoryId = useMemo(() => {
    const match = activeCategories.find(
      (c) =>
        c.kind === 'operating_expense' ||
        c.kind === 'direct_cost' ||
        c.kind === 'financial_result',
    )
    return match?.id ?? activeCategories[0]?.id ?? ''
  }, [activeCategories])

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [defaultCategoryId, setDefaultCategoryId] = useState(defaultExpenseCategoryId)
  const [defaultDueDate, setDefaultDueDate] = useState('')
  const [defaultCostCenterId, setDefaultCostCenterId] = useState('')
  const [defaultClientId, setDefaultClientId] = useState('')

  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null)
  const [editableRows, setEditableRows] = useState<EditableImportRow[]>([])
  const [selectedRows, setSelectedRows] = useState<Record<number, boolean>>({})
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false)
  const [isPreviewing, setIsPreviewing] = useState(false)
  const [isCommitting, setIsCommitting] = useState(false)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const handleApiError = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof ApiRequestError && err.status === 401) {
        onLogout()
        return
      }
      notifyError(err instanceof Error ? err.message : fallback)
    },
    [onLogout],
  )

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isCommitting) {
        onClose()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isCommitting, onClose])

  const runPreview = useCallback(
    async (
      file: File,
      opts?: { categoryId?: string; dueDate?: string; costCenterId?: string },
    ) => {
      setIsPreviewing(true)
      try {
        const nextCat = opts?.categoryId ?? defaultCategoryId
        const nextDue = opts?.dueDate ?? defaultDueDate
        const nextCc = opts?.costCenterId ?? defaultCostCenterId
        const res = await previewImportFinancialEntries(token, {
          file,
          defaultCategoryId: nextCat || null,
          defaultDueDate: nextDue || null,
          defaultCostCenterId: nextCc || null,
        })
        setPreview(res)
        const nextEditable = res.rows.map((row) =>
          revalidateRow(
            {
              ...row,
              amountInput: formatCentsForInput(row.amountCents),
            },
            activeCategories,
          ),
        )
        setEditableRows(nextEditable)
        if (!nextDue && res.suggestedDueDate) {
          setDefaultDueDate(res.suggestedDueDate)
        }
        const initialSelection: Record<number, boolean> = {}
        for (const row of nextEditable) {
          if (row.status === 'valid') {
            initialSelection[row.rowNumber] = true
          }
        }
        setSelectedRows(initialSelection)
        if (res.headerErrors.length > 0) {
          notifyWarning(res.headerErrors[0])
        }
      } catch (err) {
        setPreview(null)
        setEditableRows([])
        handleApiError(err, 'Não foi possível validar a planilha enviada.')
      } finally {
        setIsPreviewing(false)
      }
    },
    [activeCategories, defaultCategoryId, defaultCostCenterId, defaultDueDate, handleApiError, token],
  )

  async function handleDownloadTemplate() {
    setIsDownloadingTemplate(true)
    try {
      await downloadImportTemplateCsv(token)
      notifySuccess('Planilha modelo PFM (.xlsx) baixada com colunas e instruções.')
    } catch (err) {
      handleApiError(err, 'Falha ao baixar a planilha modelo.')
    } finally {
      setIsDownloadingTemplate(false)
    }
  }

  function handleFilePicked(file: File | null) {
    if (!file) return
    setSelectedFile(file)
    setDefaultDueDate('')
    void runPreview(file, { dueDate: '' })
  }

  const validRows = useMemo(
    () => editableRows.filter((r) => r.status === 'valid'),
    [editableRows],
  )

  const errorCount = useMemo(
    () => editableRows.filter((r) => r.status === 'error').length,
    [editableRows],
  )

  const skippedCount = useMemo(
    () => editableRows.filter((r) => r.status === 'skipped').length,
    [editableRows],
  )

  const checkedValidRows = useMemo(
    () => validRows.filter((r) => selectedRows[r.rowNumber]),
    [selectedRows, validRows],
  )

  const selectedTotalCents = useMemo(
    () => checkedValidRows.reduce((acc, r) => acc + r.amountCents, 0),
    [checkedValidRows],
  )

  const allValidChecked =
    validRows.length > 0 && checkedValidRows.length === validRows.length

  function updateRowField(
    rowNumber: number,
    patch: Partial<Pick<EditableImportRow, 'entryType' | 'description' | 'dueDate' | 'categoryId' | 'amountInput' | 'amountCents'>>,
  ) {
    const current = editableRows.find((r) => r.rowNumber === rowNumber)
    if (!current || current.status === 'skipped') return

    const updated = revalidateRow({ ...current, ...patch }, activeCategories)
    setEditableRows((prev) =>
      prev.map((row) => (row.rowNumber === rowNumber ? updated : row)),
    )

    if (current.status === 'error' && updated.status === 'valid') {
      setSelectedRows((prev) => ({ ...prev, [rowNumber]: true }))
    } else if (updated.status === 'error') {
      setSelectedRows((prev) => ({ ...prev, [rowNumber]: false }))
    }
  }

  function toggleAllValid() {
    if (allValidChecked) {
      setSelectedRows({})
      return
    }
    const next: Record<number, boolean> = {}
    for (const r of validRows) {
      next[r.rowNumber] = true
    }
    setSelectedRows(next)
  }

  async function handleCommitImport() {
    if (!preview || preview.detectedFormat === 'unknown') return
    if (checkedValidRows.length === 0) {
      notifyWarning('Selecione ao menos uma linha válida para importar.')
      return
    }

    const items: ImportCommitEntryInput[] = []
    for (const row of checkedValidRows) {
      if (!row.categoryId) continue
      items.push({
        entryType: row.entryType,
        description: row.description.trim().slice(0, 240),
        amountCents: row.amountCents,
        competenceDate: row.competenceDate,
        issueDate: row.issueDate,
        dueDate: row.dueDate,
        categoryId: row.categoryId,
        costCenterId: row.costCenterId ?? (defaultCostCenterId || null),
        clientId: !isPersonal && defaultClientId ? defaultClientId : null,
        counterpartyName: row.counterpartyName,
        documentNumber: row.documentNumber,
        notes: row.notes,
      })
    }

    if (items.length === 0) {
      notifyWarning('Nenhuma linha possui categoria válida para importação.')
      return
    }

    setIsCommitting(true)
    try {
      const payload = {
        sourceFormat: preview.detectedFormat,
        fileName: preview.fileName,
        entries: items,
      }
      const res = await commitImportFinancialEntries(
        token,
        createIdempotencyKey(),
        payload,
      )
      notifySuccess(`${res.message} Total: ${formatCentsBRL(res.totalAmountCents)}`)
      await onImported()
      onClose()
    } catch (err) {
      handleApiError(err, 'Falha ao confirmar importação em lote.')
    } finally {
      setIsCommitting(false)
    }
  }

  return (
    <div
      aria-label="Importar lançamentos por planilha"
      aria-modal="true"
      className="fin-modal-backdrop"
      onClick={() => {
        if (!isCommitting) onClose()
      }}
      role="dialog"
    >
      <div
        className="fin-modal fin-modal-wide fin-modal-import"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="fin-modal-header">
          <div>
            <h3>Importar Dados via Planilha (.xlsx ou .csv)</h3>
            <p className="fin-helper-note">
              Baixe o modelo oficial em Excel (<code>.xlsx</code>), preencha os campos obrigatórios na aba <strong>Lancamentos</strong> e faça o upload para validar antes de lançar. Também aceita faturas CSV no formato Nubank (<code>date,title,amount</code>).
            </p>
          </div>
          <button
            aria-label="Fechar janela de importação"
            className="fin-btn"
            disabled={isCommitting}
            onClick={onClose}
            type="button"
          >
            ✕
          </button>
        </header>

        <div className="fin-modal-body fin-import-steps">
          {/* Passo 1: Modelo oficial + Campos Obrigatórios */}
          <section className="fin-reminder-box">
            <div className="fin-section-heading" style={{ marginBottom: 4 }}>
              <strong>1. Baixe a Planilha Modelo no padrão PFM</strong>
              <button
                className="fin-btn is-primary"
                disabled={isDownloadingTemplate || isCommitting}
                onClick={() => void handleDownloadTemplate()}
                type="button"
              >
                {isDownloadingTemplate ? 'Gerando...' : 'Baixar Planilha Modelo (.xlsx)'}
              </button>
            </div>
            <p className="fin-helper-note">
              <strong>Atenção ao padrão:</strong> a planilha modelo possui 2 abas: preencha seus lançamentos na aba <strong>Lancamentos</strong> (colunas <code>A</code> até <code>J</code> já formatadas na linha 1) e consulte as regras e códigos ativos da sua conta na aba <strong>Instrucoes_e_Codigos</strong>.
            </p>
            <div className="fin-import-req-grid">
              <div className="fin-import-req-card is-required">
                <strong>Colunas OBRIGATÓRIAS (5)</strong>
                <ul>
                  <li><code>tipo (OBRIGATORIO)</code>: <em>A Pagar</em> ou <em>A Receber</em></li>
                  <li><code>descricao (OBRIGATORIO)</code>: nome/detalhe do lançamento</li>
                  <li><code>valor_reais (OBRIGATORIO)</code>: valor em R$ (ex.: <code>150,00</code>)</li>
                  <li><code>data_vencimento (OBRIGATORIO)</code>: <code>DD/MM/AAAA</code> ou <code>AAAA-MM-DD</code></li>
                  <li><code>categoria_codigo (OBRIGATORIO)</code>: código exato da conta (ex.: <code>{activeCategories[0]?.code || '3.02'}</code>)</li>
                </ul>
              </div>
              <div className="fin-import-req-card">
                <strong>Colunas OPCIONAIS (5)</strong>
                <ul>
                  <li><code>data_competencia (OPCIONAL)</code>: se vazio, usa o vencimento</li>
                  <li><code>contraparte (OPCIONAL)</code>: cliente, estabelecimento ou fornecedor</li>
                  <li><code>centro_custo_codigo (OPCIONAL)</code>: código ativo (ex.: <code>{activeCostCenters[0]?.code || 'CC-01'}</code>)</li>
                  <li><code>numero_documento (OPCIONAL)</code>: NF, fatura ou recibo</li>
                  <li><code>observacoes (OPCIONAL)</code>: anotações extras</li>
                </ul>
              </div>
            </div>
          </section>

          {/* Passo 2: Upload & Regras da Fatura */}
          <section className="fin-reminder-box">
            <strong>2. Envie a Planilha preenchida (.xlsx ou .csv) ou Fatura CSV</strong>
            <label className="fin-file-picker">
              <input
                ref={fileInputRef}
                accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                className="fin-file-input-hidden"
                disabled={isPreviewing || isCommitting}
                onChange={(e) => {
                  handleFilePicked(e.target.files?.[0] ?? null)
                  e.target.value = ''
                }}
                type="file"
              />
              <span className="fin-btn">
                {isPreviewing
                  ? 'Lendo planilha...'
                  : selectedFile
                    ? 'Trocar planilha'
                    : 'Selecionar planilha (.xlsx ou .csv)'}
              </span>
              <span className="fin-file-picker-name">
                {selectedFile
                  ? `${selectedFile.name} (${(selectedFile.size / 1024).toFixed(1)} KB)`
                  : 'Nenhum arquivo selecionado (.xlsx ou .csv · máx. 2 MB e 500 linhas)'}
              </span>
            </label>

            {preview?.detectedFormat === 'nubank_invoice' && (
              <div className="fin-advanced-filters" style={{ marginTop: 4 }}>
                <p className="fin-helper-note" style={{ marginBottom: 8 }}>
                  <strong>Formato Fatura Nubank reconhecido automaticamente</strong> (<code>date,title,amount</code>). Defina a categoria e o vencimento padrão abaixo para aplicar aos itens da fatura:
                </p>
                <div className="fin-form-grid" style={{ marginTop: 0 }}>
                  <label>
                    Categoria padrão da fatura *
                    <select
                      onChange={(e) => {
                        const val = e.target.value
                        setDefaultCategoryId(val)
                        if (selectedFile) {
                          void runPreview(selectedFile, { categoryId: val })
                        }
                      }}
                      value={defaultCategoryId}
                    >
                      <option value="">Selecione...</option>
                      {activeCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} · {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Vencimento padrão da fatura *
                    <input
                      onChange={(e) => {
                        const val = e.target.value
                        setDefaultDueDate(val)
                        if (selectedFile && val) {
                          void runPreview(selectedFile, { dueDate: val })
                        }
                      }}
                      type="date"
                      value={defaultDueDate}
                    />
                  </label>
                  <label>
                    Centro de Custo (opcional)
                    <select
                      onChange={(e) => {
                        const val = e.target.value
                        setDefaultCostCenterId(val)
                        if (selectedFile) {
                          void runPreview(selectedFile, { costCenterId: val })
                        }
                      }}
                      value={defaultCostCenterId}
                    >
                      <option value="">Nenhum</option>
                      {activeCostCenters.map((cc) => (
                        <option key={cc.id} value={cc.id}>
                          {cc.code} · {cc.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!isPersonal && (
                    <label>
                      Cliente/Fornecedor vinculado (opcional)
                      <select
                        onChange={(e) => setDefaultClientId(e.target.value)}
                        value={defaultClientId}
                      >
                        <option value="">Usar estabelecimento da fatura</option>
                        {counterparties.map((cp) => (
                          <option key={cp.id} value={cp.id}>
                            {cp.tradeName || cp.registeredCompanyName}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              </div>
            )}

            {preview && preview.headerErrors.length > 0 && (
              <div className="fin-import-error-box" role="alert">
                <strong>Planilha fora do padrão esperado:</strong>
                <ul>
                  {preview.headerErrors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Passo 3: Pré-visualização */}
          {preview && preview.headerErrors.length === 0 && (
            <section className="fin-reminder-box">
              <div className="fin-section-heading" style={{ marginBottom: 2 }}>
                <strong>
                  3. Pré-visualização (
                  {preview.detectedFormat === 'nubank_invoice'
                    ? 'Fatura Nubank CSV'
                    : 'Padrão Oficial PFM'}
                  )
                </strong>
                {validRows.length > 0 && (
                  <button className="fin-btn" onClick={toggleAllValid} type="button">
                    {allValidChecked ? 'Desmarcar todas' : 'Selecionar todas válidas'}
                  </button>
                )}
              </div>

              <div className="fin-import-summary">
                <span className="fin-badge is-paid">Válidas: {validRows.length}</span>
                <span className="fin-badge is-overdue">Com erro: {errorCount}</span>
                <span className="fin-badge is-cancelled">Ignoradas: {skippedCount}</span>
                <span className="fin-badge">
                  Selecionadas: {checkedValidRows.length} · Total: {formatCentsBRL(selectedTotalCents)}
                </span>
              </div>

              <p className="fin-helper-note">
                Clique em qualquer campo abaixo (<strong>Tipo</strong>, <strong>Descrição</strong>, <strong>Vencimento</strong>, <strong>Categoria</strong> ou <strong>Valor</strong>) para corrigir pendências ou ajustar os dados antes de importar.
              </p>

              <div className="fin-import-preview-wrap">
                <table className="fin-table">
                  <thead>
                    <tr>
                      <th aria-label="Selecionar" style={{ width: 34 }} />
                      <th>Linha</th>
                      <th>Situação</th>
                      <th>Tipo</th>
                      <th>Descrição</th>
                      <th>Vencimento</th>
                      <th>Categoria</th>
                      <th>Valor (R$)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {editableRows.map((row) => {
                      const isValid = row.status === 'valid'
                      const isSkipped = row.status === 'skipped'
                      const isInvalidDesc = !isSkipped && row.description.trim().length < 2
                      const isInvalidDue = !isSkipped && !isValidIsoDate(row.dueDate)
                      const isInvalidCat = !isSkipped && !row.categoryId
                      const isInvalidAmt = !isSkipped && row.amountCents <= 0

                      return (
                        <tr key={row.rowNumber}>
                          <td>
                            {isValid ? (
                              <input
                                aria-label={`Selecionar linha ${row.rowNumber}`}
                                checked={Boolean(selectedRows[row.rowNumber])}
                                onChange={(e) =>
                                  setSelectedRows((prev) => ({
                                    ...prev,
                                    [row.rowNumber]: e.target.checked,
                                  }))
                                }
                                style={{ width: 16, height: 16, minHeight: 16 }}
                                type="checkbox"
                              />
                            ) : (
                              '—'
                            )}
                          </td>
                          <td>#{row.rowNumber}</td>
                          <td>
                            <span
                              className={`fin-badge ${
                                row.status === 'valid'
                                  ? 'is-paid'
                                  : row.status === 'error'
                                    ? 'is-overdue'
                                    : 'is-cancelled'
                              }`}
                            >
                              {IMPORT_ROW_STATUS_LABELS[row.status]}
                            </span>
                          </td>
                          <td>
                            {isSkipped ? (
                              <span className={`fin-badge is-${row.entryType}`}>
                                {row.entryType === 'receivable' ? 'A Receber' : 'A Pagar'}
                              </span>
                            ) : (
                              <select
                                aria-label={`Tipo da linha ${row.rowNumber}`}
                                className="fin-import-inline-select is-type"
                                disabled={isCommitting}
                                onChange={(e) =>
                                  updateRowField(row.rowNumber, {
                                    entryType: e.target.value as EntryType,
                                  })
                                }
                                value={row.entryType}
                              >
                                <option value="payable">A Pagar</option>
                                <option value="receivable">A Receber</option>
                              </select>
                            )}
                          </td>
                          <td>
                            {isSkipped ? (
                              <strong>{row.description}</strong>
                            ) : (
                              <input
                                aria-label={`Descrição da linha ${row.rowNumber}`}
                                className={`fin-import-inline-input is-desc ${isInvalidDesc ? 'is-invalid' : ''}`}
                                disabled={isCommitting}
                                maxLength={240}
                                onChange={(e) =>
                                  updateRowField(row.rowNumber, {
                                    description: e.target.value,
                                  })
                                }
                                type="text"
                                value={row.description}
                              />
                            )}
                            {row.counterpartyName && (
                              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                                {row.counterpartyName}
                              </div>
                            )}
                            {row.reason && (
                              <div
                                style={{
                                  fontSize: 11,
                                  marginTop: 2,
                                  color: row.status === 'error' ? 'var(--danger-text)' : 'var(--muted)',
                                }}
                              >
                                {row.reason}
                              </div>
                            )}
                          </td>
                          <td>
                            {isSkipped ? (
                              row.dueDate
                            ) : (
                              <input
                                aria-label={`Vencimento da linha ${row.rowNumber}`}
                                className={`fin-import-inline-input is-date ${isInvalidDue ? 'is-invalid' : ''}`}
                                disabled={isCommitting}
                                onChange={(e) =>
                                  updateRowField(row.rowNumber, {
                                    dueDate: e.target.value,
                                  })
                                }
                                type="date"
                                value={isValidIsoDate(row.dueDate) ? row.dueDate : ''}
                              />
                            )}
                          </td>
                          <td>
                            {isSkipped ? (
                              '—'
                            ) : (
                              <select
                                aria-label={`Categoria da linha ${row.rowNumber}`}
                                className={`fin-import-inline-select is-category ${isInvalidCat ? 'is-invalid' : ''}`}
                                disabled={isCommitting}
                                onChange={(e) =>
                                  updateRowField(row.rowNumber, {
                                    categoryId: e.target.value || null,
                                  })
                                }
                                value={row.categoryId ?? ''}
                              >
                                <option value="">Selecione uma categoria...</option>
                                {activeCategories.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.code} · {c.name}
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td>
                            {isSkipped ? (
                              row.amountCents > 0 ? formatCentsBRL(row.amountCents) : '—'
                            ) : (
                              <input
                                aria-label={`Valor da linha ${row.rowNumber}`}
                                className={`fin-import-inline-input is-amount ${isInvalidAmt ? 'is-invalid' : ''}`}
                                disabled={isCommitting}
                                inputMode="decimal"
                                onChange={(e) =>
                                  updateRowField(row.rowNumber, {
                                    amountInput: e.target.value,
                                    amountCents: parseBrOrUsAmountToCents(e.target.value),
                                  })
                                }
                                placeholder="0,00"
                                type="text"
                                value={row.amountInput}
                              />
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        <footer className="fin-modal-footer">
          <button
            className="fin-btn"
            disabled={isCommitting}
            onClick={onClose}
            type="button"
          >
            Cancelar
          </button>
          <button
            className="fin-btn is-primary"
            disabled={isCommitting || isPreviewing || checkedValidRows.length === 0}
            onClick={() => void handleCommitImport()}
            type="button"
          >
            {isCommitting
              ? 'Importando...'
              : `Confirmar Importação (${checkedValidRows.length})`}
          </button>
        </footer>
      </div>
    </div>
  )
}
