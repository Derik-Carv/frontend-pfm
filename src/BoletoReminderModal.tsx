import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { ApiRequestError } from './services/api'
import {
  deleteEntryBoleto,
  downloadEntryBoleto,
  fetchEntryBoletoBlobUrl,
  formatCentsBRL,
  formatDateBR,
  listEntryReminders,
  sendEntryReminderNow,
  updateEntryReminder,
  uploadEntryBoleto,
  type EntryRemindersResponse,
  type FinancialEntry,
} from './services/finance'
import { notifyError, notifySuccess } from './services/toast'

type BoletoReminderModalProps = {
  entry: FinancialEntry
  token: string
  canWrite: boolean
  isPersonal: boolean
  onClose: () => void
  onEntryUpdated: (updated: FinancialEntry) => void
  onLogout: () => void
}

const PRE_DUE_STAGES = ['D-20', 'D-10', 'D-5', 'D-3', 'D-2', 'D-1', 'D0'] as const
const POST_DUE_CHOICES = [1, 3, 7, 15, 30] as const

export default function BoletoReminderModal({
  entry,
  token,
  canWrite,
  isPersonal,
  onClose,
  onEntryUpdated,
  onLogout,
}: BoletoReminderModalProps) {
  const [digitableLine, setDigitableLine] = useState(entry.boletoDigitableLine ?? '')
  const [selectedPdf, setSelectedPdf] = useState<File | null>(null)
  const [isUploadingBoleto, setIsUploadingBoleto] = useState(false)
  const [isOpeningPdf, setIsOpeningPdf] = useState(false)

  const [autoEnabled, setAutoEnabled] = useState(entry.autoReminderEnabled)
  const [reminderEmail, setReminderEmail] = useState(entry.reminderEmail ?? '')
  const [postDueDays, setPostDueDays] = useState<number[]>(
    entry.reminderPostDueDays?.length ? entry.reminderPostDueDays : [1, 3, 7, 15, 30],
  )
  const [isSavingReminder, setIsSavingReminder] = useState(false)
  const [isSendingNow, setIsSendingNow] = useState(false)

  const [remindersInfo, setRemindersInfo] = useState<EntryRemindersResponse | null>(null)
  const [loadingLogs, setLoadingLogs] = useState(true)

  const isClosedEntry = !['pending', 'partially_paid', 'overdue'].includes(entry.status)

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

  const loadRemindersHistory = useCallback(async () => {
    try {
      const data = await listEntryReminders(token, entry.id)
      setRemindersInfo(data)
    } catch {
      // Silencioso para não bloquear o modal de boleto em contas que ainda não têm logs
    } finally {
      setLoadingLogs(false)
    }
  }, [entry.id, token])

  useEffect(() => {
    let cancelled = false
    listEntryReminders(token, entry.id)
      .then((data) => {
        if (!cancelled) setRemindersInfo(data)
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoadingLogs(false)
      })
    return () => {
      cancelled = true
    }
  }, [entry.id, token])

  async function handlePdfPicked(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0]
    e.target.value = ''
    if (!picked) return
    if (picked.size === 0 || picked.size > 10 * 1024 * 1024) {
      notifyError('O arquivo PDF do boleto deve ter entre 1 byte e 10 MB.')
      return
    }
    const header = new Uint8Array(await picked.slice(0, 5).arrayBuffer())
    const isPdfMagic =
      header.length >= 5 &&
      header[0] === 0x25 &&
      header[1] === 0x50 &&
      header[2] === 0x44 &&
      header[3] === 0x46 &&
      header[4] === 0x2d
    if (!isPdfMagic) {
      notifyError('Arquivo inválido: envie um documento PDF (%PDF-) autêntico.')
      return
    }
    setSelectedPdf(picked)
  }

  async function handleBoletoSubmit(e: FormEvent) {
    e.preventDefault()
    if (!selectedPdf && digitableLine.trim() === (entry.boletoDigitableLine ?? '')) {
      notifyError('Selecione um arquivo PDF ou altere a linha digitável antes de salvar.')
      return
    }
    setIsUploadingBoleto(true)
    try {
      const res = await uploadEntryBoleto(token, entry.id, {
        file: selectedPdf,
        digitableLine: digitableLine.trim() || null,
      })
      setSelectedPdf(null)
      onEntryUpdated(res.entry)
      notifySuccess('Boleto atualizado com sucesso.')
    } catch (err) {
      handleApiError(err, 'Falha ao enviar boleto.')
    } finally {
      setIsUploadingBoleto(false)
    }
  }

  async function handleViewPdf() {
    setIsOpeningPdf(true)
    try {
      const { blobUrl } = await fetchEntryBoletoBlobUrl(token, entry.id)
      window.open(blobUrl, '_blank', 'noopener,noreferrer')
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000)
    } catch (err) {
      handleApiError(err, 'Não foi possível abrir o PDF do boleto.')
    } finally {
      setIsOpeningPdf(false)
    }
  }

  async function handleDownloadPdf() {
    try {
      await downloadEntryBoleto(token, entry.id, entry.boletoOriginalName)
    } catch (err) {
      handleApiError(err, 'Falha ao baixar boleto.')
    }
  }

  async function handleRemoveBoleto() {
    setIsUploadingBoleto(true)
    try {
      const res = await deleteEntryBoleto(token, entry.id)
      setDigitableLine('')
      setSelectedPdf(null)
      onEntryUpdated(res.entry)
      notifySuccess('Boleto removido do título.')
    } catch (err) {
      handleApiError(err, 'Não foi possível remover o boleto.')
    } finally {
      setIsUploadingBoleto(false)
    }
  }

  async function handleCopyDigitableLine() {
    if (!digitableLine.trim()) return
    try {
      await navigator.clipboard.writeText(digitableLine.trim())
      notifySuccess('Linha digitável copiada para a área de transferência.')
    } catch {
      notifyError('Não foi possível copiar automaticamente.')
    }
  }

  function togglePostDueDay(day: number) {
    setPostDueDays((prev) =>
      prev.includes(day)
        ? prev.filter((item) => item !== day)
        : [...prev, day].sort((a, b) => a - b),
    )
  }

  async function handleSaveReminderConfig(e: FormEvent) {
    e.preventDefault()
    setIsSavingReminder(true)
    try {
      const res = await updateEntryReminder(token, entry.id, {
        autoReminderEnabled: autoEnabled,
        reminderEmail: reminderEmail.trim() || null,
        postDueDays,
      })
      onEntryUpdated(res.entry)
      notifySuccess('Régua de cobrança salva.')
      await loadRemindersHistory()
    } catch (err) {
      handleApiError(err, 'Falha ao salvar configuração de cobrança.')
    } finally {
      setIsSavingReminder(false)
    }
  }

  async function handleTogglePause() {
    setIsSavingReminder(true)
    try {
      const isCurrentlyPaused = Boolean(entry.reminderPausedAt)
      const res = await updateEntryReminder(token, entry.id, {
        paused: !isCurrentlyPaused,
      })
      onEntryUpdated(res.entry)
      notifySuccess(isCurrentlyPaused ? 'Régua de cobrança retomada.' : 'Régua pausada.')
      await loadRemindersHistory()
    } catch (err) {
      handleApiError(err, 'Não foi possível alterar a pausa.')
    } finally {
      setIsSavingReminder(false)
    }
  }

  async function handleSendNow() {
    setIsSendingNow(true)
    try {
      const res = await sendEntryReminderNow(token, entry.id, { force: true })
      notifySuccess(
        res.recipientMasked
          ? `Lembrete enviado para ${res.recipientMasked}.`
          : 'Lembrete de cobrança disparado.',
      )
      await loadRemindersHistory()
    } catch (err) {
      handleApiError(err, 'Não foi possível enviar o lembrete agora.')
    } finally {
      setIsSendingNow(false)
    }
  }

  const logs = remindersInfo?.logs ?? []
  const sentStages = new Set(logs.filter((l) => l.status === 'sent').map((l) => l.stage))
  const nextStage = remindersInfo?.nextStage ?? null

  return (
    <div
      aria-label="Boleto e Cobrança Automática"
      aria-modal="true"
      className="fin-modal-backdrop"
      role="dialog"
    >
      <div className="fin-modal fin-modal-wide">
        <div className="fin-modal-header">
          <div>
            <h3>Boleto & Cobrança — {entry.description}</h3>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--muted)' }}>
              Vencimento {formatDateBR(entry.dueDate)} · Em aberto {formatCentsBRL(entry.remainingAmountCents)}
            </p>
          </div>
          <button
            aria-label="Fechar modal"
            className="fin-modal-close"
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>

        <div className="fin-modal-body" style={{ display: 'grid', gap: 18 }}>
          {/* Seção A: Boleto PDF & Linha Digitável */}
          <form className="fin-reminder-box" onSubmit={(e) => void handleBoletoSubmit(e)}>
            <div className="fin-reminder-box-head">
              <div>
                <strong>1. Boleto Bancário (PDF e Linha Digitável)</strong>
                <p>Anexe o PDF emitido no seu banco para visualização rápida e envio junto aos lembretes.</p>
              </div>
              {entry.hasBoleto && <span className="fin-badge is-receivable">PDF anexado</span>}
            </div>

            {entry.hasBoleto && (
              <div className="fin-boleto-attached-row">
                <span style={{ fontSize: 12, color: 'var(--heading)', fontWeight: 600 }}>
                  📄 {entry.boletoOriginalName || 'boleto.pdf'}
                </span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    className="fin-btn"
                    disabled={isOpeningPdf}
                    onClick={() => void handleViewPdf()}
                    style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}
                    type="button"
                  >
                    {isOpeningPdf ? 'Abrindo...' : 'Visualizar PDF'}
                  </button>
                  <button
                    className="fin-btn"
                    onClick={() => void handleDownloadPdf()}
                    style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}
                    type="button"
                  >
                    Baixar
                  </button>
                  {canWrite && (
                    <button
                      className="fin-btn is-danger"
                      disabled={isUploadingBoleto}
                      onClick={() => void handleRemoveBoleto()}
                      style={{ minHeight: 32, padding: '0 10px', fontSize: 12 }}
                      type="button"
                    >
                      Remover
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="fin-inline-form">
              <label className="fin-span-2">
                Linha digitável / Código de barras
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    disabled={!canWrite}
                    maxLength={80}
                    onChange={(e) => setDigitableLine(e.target.value)}
                    placeholder="Ex.: 23793.38128 60000.000003 00000.000402 1 99990000150000"
                    value={digitableLine}
                  />
                  {digitableLine.trim() && (
                    <button
                      className="fin-btn"
                      onClick={() => void handleCopyDigitableLine()}
                      type="button"
                    >
                      Copiar
                    </button>
                  )}
                </div>
              </label>

              {canWrite && (
                <label className="fin-span-2">
                  {entry.hasBoleto ? 'Substituir arquivo PDF do boleto' : 'Selecionar arquivo PDF do boleto (máx. 10 MB)'}
                  <span className="fin-file-picker">
                    <input
                      accept="application/pdf,.pdf"
                      className="fin-file-input-hidden"
                      onChange={(e) => void handlePdfPicked(e)}
                      type="file"
                    />
                    <span
                      className="fin-btn"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        minHeight: 40,
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                        pointerEvents: 'none',
                      }}
                    >
                      Selecionar PDF
                    </span>
                    <span className="fin-file-picker-name">
                      {selectedPdf ? selectedPdf.name : 'Nenhum novo PDF selecionado'}
                    </span>
                  </span>
                  {selectedPdf && (
                    <small style={{ color: 'var(--success-text)', fontWeight: 600 }}>
                      Pronto para envio: {selectedPdf.name}
                    </small>
                  )}
                </label>
              )}
            </div>

            {canWrite && (
              <div style={{ display: 'flex', justifyContent: 'end' }}>
                <button
                  className="fin-btn is-primary"
                  disabled={isUploadingBoleto}
                  type="submit"
                >
                  {isUploadingBoleto ? 'Salvando boleto...' : 'Salvar Boleto'}
                </button>
              </div>
            )}
          </form>

          {/* Seção B: Régua de Cobrança Automática */}
          <div className="fin-reminder-box">
            <div className="fin-reminder-box-head">
              <div>
                <strong>2. Régua de Cobrança Automática por E-mail</strong>
                <p>
                  Disparos periódicos automáticos em dias úteis (08h–18h BRT) com trava anti-duplicidade até a baixa do título.
                  O envio usa o <strong>SMTP de Cobranças</strong> configurado em <em>Minha Empresa</em> (ou o SMTP padrão/PFM caso não configurado).
                </p>
              </div>
              {entry.reminderPausedAt ? (
                <span className="fin-badge is-pending">Pausada</span>
              ) : autoEnabled ? (
                <span className="fin-badge is-paid">Ativa</span>
              ) : (
                <span className="fin-badge">Desativada</span>
              )}
            </div>

            {isPersonal ? (
              <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
                Cobrança automática por e-mail está disponível apenas para workspaces empresariais (CNPJ).
              </p>
            ) : (
              <>
                <form
                  onSubmit={(e) => void handleSaveReminderConfig(e)}
                  style={{ display: 'grid', gap: 12 }}
                >
                  <div className="fin-inline-form">
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: canWrite && !isClosedEntry ? 'pointer' : 'default' }}>
                      <input
                        checked={autoEnabled}
                        disabled={!canWrite || isClosedEntry}
                        onChange={(e) => setAutoEnabled(e.target.checked)}
                        style={{ width: 18, height: 18, minHeight: 18 }}
                        type="checkbox"
                      />
                      <span>Ativar cobrança automática deste título</span>
                    </label>

                    <label>
                      E-mail de destino (opcional — usa e-mail do cliente se vazio)
                      <input
                        disabled={!canWrite || isClosedEntry}
                        maxLength={150}
                        onChange={(e) => setReminderEmail(e.target.value)}
                        placeholder="financeiro@cliente.com.br"
                        type="email"
                        value={reminderEmail}
                      />
                    </label>
                  </div>

                  <div>
                    <small style={{ display: 'block', marginBottom: 6, color: 'var(--muted)', fontWeight: 650 }}>
                      Etapas antes e no dia do vencimento (fixas):
                    </small>
                    <div className="fin-stage-pills">
                      {PRE_DUE_STAGES.map((stage) => {
                        const isSent = sentStages.has(stage)
                        const isNext = nextStage === stage
                        return (
                          <span
                            key={stage}
                            className={`fin-stage-pill ${isSent ? 'is-sent' : isNext ? 'is-next' : ''}`}
                          >
                            {isSent ? '✓ ' : ''}
                            {stage === 'D0' ? 'Vencimento' : stage}
                          </span>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <small style={{ display: 'block', marginBottom: 6, color: 'var(--muted)', fontWeight: 650 }}>
                      Etapas após vencimento (selecione os dias de reenvio):
                    </small>
                    <div className="fin-stage-pills">
                      {POST_DUE_CHOICES.map((day) => {
                        const stageKey = `D+${day}`
                        const isActive = postDueDays.includes(day)
                        const isSent = sentStages.has(stageKey)
                        const isNext = nextStage === stageKey
                        return (
                          <button
                            key={day}
                            className={`fin-stage-pill is-toggle ${isSent ? 'is-sent' : isNext ? 'is-next' : isActive ? 'is-selected' : ''}`}
                            disabled={!canWrite || isClosedEntry}
                            onClick={() => togglePostDueDay(day)}
                            type="button"
                          >
                            {isSent ? '✓ ' : ''}+{day}d
                          </button>
                        )
                      })}
                    </div>
                    {remindersInfo?.nextStage && (
                      <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--accent-text)', fontWeight: 600 }}>
                        Próximo disparo previsto: {remindersInfo.nextStage}{' '}
                        {remindersInfo.daysUntilNext === 0
                          ? '(hoje dentro da janela útil)'
                          : `(em ${remindersInfo.daysUntilNext} dia(s))`}
                      </p>
                    )}
                  </div>

                  {canWrite && !isClosedEntry && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {entry.autoReminderEnabled && (
                          <button
                            className="fin-btn"
                            disabled={isSavingReminder}
                            onClick={() => void handleTogglePause()}
                            type="button"
                          >
                            {entry.reminderPausedAt ? 'Retomar régua' : 'Pausar régua'}
                          </button>
                        )}
                        <button
                          className="fin-btn"
                          disabled={isSendingNow}
                          onClick={() => void handleSendNow()}
                          type="button"
                        >
                          {isSendingNow ? 'Enviando...' : 'Enviar lembrete agora'}
                        </button>
                      </div>

                      <button
                        className="fin-btn is-primary"
                        disabled={isSavingReminder}
                        type="submit"
                      >
                        {isSavingReminder ? 'Salvando...' : 'Salvar Configuração'}
                      </button>
                    </div>
                  )}
                </form>

                {/* Histórico de Envios */}
                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
                  <strong style={{ display: 'block', fontSize: 12, marginBottom: 8 }}>
                    Histórico de Lembretes Enviados ({logs.length})
                  </strong>
                  {loadingLogs ? (
                    <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
                      Carregando histórico...
                    </p>
                  ) : logs.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
                      Nenhum lembrete disparado para este título até o momento.
                    </p>
                  ) : (
                    <div className="fin-reminder-logs">
                      {logs.map((log) => (
                        <div className="fin-reminder-log-row" key={log.id}>
                          <div>
                            <span className={`fin-badge ${log.status === 'sent' ? 'is-paid' : 'is-overdue'}`}>
                              {log.stage} · {log.status === 'sent' ? 'Enviado' : 'Falha'}
                            </span>{' '}
                            <strong style={{ fontSize: 12 }}>{log.recipientMasked}</strong>{' '}
                            <small style={{ color: 'var(--muted)' }}>
                              ({log.transportUsed === 'company_smtp' ? 'SMTP da empresa' : 'SMTP PFM'})
                            </small>
                          </div>
                          <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                            {new Date(log.sentAt).toLocaleString('pt-BR')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
