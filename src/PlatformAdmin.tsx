import { useEffect, useRef, useState, type FormEvent } from 'react'
import { notifyError, notifySuccess } from './services/toast'
import { TabGuideButton } from './TabGuideModal'
import {
  getSystemMetrics,
  getSystemHierarchy,
  getAdminCompanyClients,
  getCompanyRequests,
  approveCompanyRequest,
  rejectCompanyRequest,
  type SystemHealth,
  type SystemStats,
  type HierarchyMother,
  type HierarchyBranch,
  type AdminClient,
  type CompanyRegistrationRequest,
} from './services/adminSystem'
import { createMotherCompany, updateMotherCompany } from './services/companies'
import {
  getAdminAuditLogs,
  getSecurityIncidents,
  createSecurityIncident,
  updateSecurityIncident,
  triggerLgpdCleanup,
  type AuditLogItem,
  type SecurityIncident,
} from './services/privacy'
import {
  applyMaskedInput,
  formatCnpjDisplay,
  formatCnpjInput,
  formatCpfDisplay,
  formatCpfInput,
} from './utils/documentFormat'
import './PlatformAdmin.css'

type PlatformAdminProps = {
  token: string
  onLogout: () => void
  onOpenDatabase?: () => void
}

function slugifyTradeName(name: string): string {
  return name
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '') || 'empresa'
}

function formatUptime(seconds: number): string {
  if (!seconds || seconds < 0) return '0s'
  const d = Math.floor(seconds / (3600 * 24))
  const h = Math.floor((seconds % (3600 * 24)) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = Math.floor(seconds % 60)

  if (d > 0) return `${d}d ${h}h ${m}m`
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}

type AlertLevel = 'ok' | 'warning' | 'critical'

function getLevelLabel(level?: AlertLevel): string {
  if (level === 'critical') return 'CRÍTICO'
  if (level === 'warning') return 'ALERTA'
  return 'NORMAL'
}

function clampPercent(value: number | null | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, value))
}

const setError = (msg: string) => {
  if (msg) notifyError(msg)
}
const setNotice = (msg: string) => {
  if (msg) notifySuccess(msg)
}
const setCreateMotherError = (msg: string) => {
  if (msg) notifyError(msg)
}

export function PlatformAdminDashboard({ token, onLogout, onOpenDatabase }: PlatformAdminProps) {
  const [health, setHealth] = useState<SystemHealth | null>(null)
  const [stats, setStats] = useState<SystemStats | null>(null)
  const [mothers, setMothers] = useState<HierarchyMother[]>([])
  const [pendingRequests, setPendingRequests] = useState<CompanyRegistrationRequest[]>([])
  const [reviewingId, setReviewingId] = useState<string | null>(null)
  const [rejectingRequest, setRejectingRequest] = useState<CompanyRegistrationRequest | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0)
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([])
  const [auditTotal, setAuditTotal] = useState(0)
  const [auditLoading, setAuditLoading] = useState(false)
  const [cleaningUp, setCleaningUp] = useState(false)
  const [incidents, setIncidents] = useState<SecurityIncident[]>([])
  const [isIncidentModalOpen, setIsIncidentModalOpen] = useState(false)
  const [savingIncident, setSavingIncident] = useState(false)

  // Modal de nova empresa Mother + Admin Cliente
  const [isCreateMotherOpen, setIsCreateMotherOpen] = useState(false)
  const [motherTradeName, setMotherTradeName] = useState('')
  const [isCreatingMother, setIsCreatingMother] = useState(false)

  // Controle de expansão de Matrizes na cascata
  const [expandedMotherIds, setExpandedMotherIds] = useState<Set<string>>(new Set())

  // Modal para visualização de clientes da empresa/filial selecionada
  const clientsModalReqIdRef = useRef(0)
  const [clientsModal, setClientsModal] = useState<{
    companyName: string
    companyId: string
    clients: AdminClient[]
    loading: boolean
    error: string
  } | null>(null)

  useEffect(() => {
    let active = true

    async function loadData() {
      setIsLoading(true)
      setError('')
      try {
        const [metricsRes, hierarchyRes, requestsRes, auditRes, incidentsRes] = await Promise.all([
          getSystemMetrics(token),
          getSystemHierarchy(token),
          getCompanyRequests(token, 'pending'),
          getAdminAuditLogs(token, { page: 1, limit: 25 }),
          getSecurityIncidents(token),
        ])
        if (!active) return
        setHealth(metricsRes.data.systemHealth)
        setStats(metricsRes.data.stats)
        setMothers(hierarchyRes.mothers)
        setPendingRequests(requestsRes.requests)
        setAuditLogs(auditRes.logs)
        setAuditTotal(auditRes.total)
        setIncidents(incidentsRes.incidents)

        // Por padrão, se houver apenas uma matriz, já deixa expandida
        if (hierarchyRes.mothers.length === 1) {
          setExpandedMotherIds(new Set([hierarchyRes.mothers[0].id]))
        }
      } catch (err) {
        if (!active) return
        if (err instanceof Error && 'status' in err && err.status === 401) {
          onLogout()
          return
        }
        setError(err instanceof Error ? err.message : 'Não foi possível carregar os dados da plataforma.')
      } finally {
        if (active) setIsLoading(false)
      }
    }

    void loadData()
    return () => {
      active = false
    }
  }, [token, onLogout, refreshKey])

  function toggleMotherExpand(motherId: string) {
    setExpandedMotherIds((prev) => {
      const next = new Set(prev)
      if (next.has(motherId)) {
        next.delete(motherId)
      } else {
        next.add(motherId)
      }
      return next
    })
  }

  function closeClientsModal() {
    clientsModalReqIdRef.current += 1
    setClientsModal(null)
  }

  async function handleOpenClients(companyId: string, companyName: string) {
    const reqId = ++clientsModalReqIdRef.current
    setClientsModal({
      companyId,
      companyName,
      clients: [],
      loading: true,
      error: '',
    })

    try {
      const response = await getAdminCompanyClients(token, companyId)
      if (clientsModalReqIdRef.current !== reqId) return
      setClientsModal({
        companyId,
        companyName,
        clients: response.clients,
        loading: false,
        error: '',
      })
    } catch (err) {
      if (clientsModalReqIdRef.current !== reqId) return
      setClientsModal((prev) =>
        prev
          ? {
              ...prev,
              loading: false,
              error: err instanceof Error ? err.message : 'Não foi possível carregar os clientes.',
            }
          : null,
      )
    }
  }

  async function handleCreateMother(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsCreatingMother(true)
    setCreateMotherError('')
    setNotice('')

    const formData = new FormData(event.currentTarget)
    const adminName = String(formData.get('adminName') ?? '').trim()
    const adminSurname = String(formData.get('adminSurname') ?? '').trim()
    const adminEmail = String(formData.get('adminEmail') ?? '').trim().toLowerCase()
    const adminCpf = String(formData.get('adminCpf') ?? '').trim()
    const adminPassword = String(formData.get('adminPassword') ?? '')
    const adminUsername = String(formData.get('adminUsername') ?? '').trim()

    try {
      const response = await createMotherCompany(token, {
        registeredCompanyName: String(formData.get('registeredCompanyName') ?? '').trim(),
        tradeName: motherTradeName.trim(),
        cnpj: String(formData.get('cnpj') ?? '').trim(),
        email: String(formData.get('email') ?? '').trim() || undefined,
        phone: String(formData.get('phone') ?? '').trim() || undefined,
        ...(adminName && adminEmail && adminCpf && adminPassword
          ? {
              admin: {
                name: adminName,
                surname: adminSurname || 'Administrador',
                email: adminEmail,
                cpf: adminCpf,
                password: adminPassword,
                ...(adminUsername ? { username: adminUsername } : {}),
              },
            }
          : {}),
      })

      setIsCreateMotherOpen(false)
      setMotherTradeName('')
      setNotice(
        response.adminUser
          ? `Empresa "${response.company.tradeName}" criada! Login do Admin Cliente: ${response.adminUser.username}`
          : `Empresa "${response.company.tradeName}" criada com sucesso.`,
      )
      setRefreshKey((k) => k + 1)
    } catch (err) {
      setCreateMotherError(err instanceof Error ? err.message : 'Não foi possível cadastrar a empresa.')
    } finally {
      setIsCreatingMother(false)
    }
  }

  async function handleToggleMotherActive(mother: HierarchyMother) {
    setError('')
    setNotice('')
    try {
      await updateMotherCompany(token, mother.id, { active: !mother.active })
      setNotice(`Empresa "${mother.tradeName}" ${mother.active ? 'desativada' : 'reativada'}.`)
      setRefreshKey((k) => k + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar o status da empresa.')
    }
  }

  async function handleToggleManualFinanceCodes(mother: HierarchyMother) {
    setError('')
    setNotice('')
    const nextVal = !mother.allowManualFinanceCodes
    try {
      await updateMotherCompany(token, mother.id, { allowManualFinanceCodes: nextVal })
      setNotice(
        `Códigos financeiros manuais ${nextVal ? 'habilitados' : 'desabilitados (automático)'} para "${mother.tradeName}".`,
      )
      setRefreshKey((k) => k + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível alterar a configuração de códigos.')
    }
  }

  async function handleApproveRequest(req: CompanyRegistrationRequest) {
    setReviewingId(req.id)
    setError('')
    setNotice('')
    try {
      const res = await approveCompanyRequest(token, req.id)
      setNotice(
        `Empresa "${res.company.tradeName}" aprovada! Admin criado: ${res.adminUser.username} (${res.adminUser.email})`,
      )
      setRefreshKey((k) => k + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível aprovar a solicitação.')
    } finally {
      setReviewingId(null)
    }
  }

  async function handleRejectSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!rejectingRequest) return
    setReviewingId(rejectingRequest.id)
    setError('')
    setNotice('')
    try {
      await rejectCompanyRequest(token, rejectingRequest.id, rejectReason.trim())
      setNotice(`Solicitação da empresa "${rejectingRequest.tradeName}" recusada.`)
      setRejectingRequest(null)
      setRejectReason('')
      setRefreshKey((k) => k + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível recusar a solicitação.')
    } finally {
      setReviewingId(null)
    }
  }

  return (
    <div className="platform-admin-shell">
      <div className="platform-admin-header">
        <div>
          <p className="dashboard-card-index">PLATAFORMA SAAS · CENTRO DE COMANDO</p>
          <h2>Monitoramento Global & Gestão em Cascata</h2>
          <p className="platform-admin-subtitle">
            Visão consolidada de infraestrutura, telemetria em tempo real e hierarquia multi-tenant de todas as empresas.
          </p>
        </div>
        <div className="platform-admin-actions">
          <TabGuideButton tabId="admin" />
          <button
            className="management-primary"
            onClick={() => {
              setCreateMotherError('')
              setIsCreateMotherOpen(true)
            }}
            type="button"
          >
            + Nova Empresa (Mother)
          </button>
          {onOpenDatabase && (
            <button
              className="management-secondary"
              onClick={onOpenDatabase}
              type="button"
            >
              Tabelas Brutas
            </button>
          )}
          <button
            className="management-secondary"
            onClick={() => setRefreshKey((k) => k + 1)}
            disabled={isLoading}
            type="button"
            title="Atualizar métricas e hierarquia"
          >
            {isLoading ? 'Atualizando...' : '↻ Atualizar'}
          </button>
        </div>
      </div>

      {/* 1. ALERTAS CRÍTICOS DE INFRAESTRUTURA + CARDS SUPERIORES */}
      {health?.alerts && health.alerts.length > 0 && (
        <section
          className={`platform-alerts-banner ${
            health.alerts.some((a) => a.level === 'critical') ? 'is-critical' : 'is-warning'
          }`}
          role="alert"
        >
          <div className="platform-alerts-header">
            <strong>
              {health.alerts.some((a) => a.level === 'critical')
                ? '🚨 ALERTA CRÍTICO DE INFRAESTRUTURA NA VPS'
                : '⚠️ ALERTA PREVENTIVO DE RECURSOS NA VPS'}
            </strong>
            <span>
              {health.alerts.length}{' '}
              {health.alerts.length === 1 ? 'alerta ativo' : 'alertas ativos'}
            </span>
          </div>
          <div className="platform-alerts-list">
            {health.alerts.map((alert) => (
              <div
                key={`${alert.resource}-${alert.level}`}
                className={`platform-alert-item is-${alert.level}`}
              >
                <div className="platform-alert-title-row">
                  <span className={`platform-level-badge is-${alert.level}`}>
                    {alert.level === 'critical' ? 'CRÍTICO' : 'ALERTA'} · {alert.currentPercent}%
                  </span>
                  <strong>{alert.title}</strong>
                </div>
                <p>{alert.message}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="platform-metrics-grid">
        {/* Status do Sistema */}
        {(() => {
          const hasCritical =
            health?.status === 'down' ||
            Boolean(health?.alerts?.some((a) => a.level === 'critical'))
          const hasWarning =
            !hasCritical &&
            (health?.status === 'degraded' ||
              Boolean(health?.alerts?.some((a) => a.level === 'warning')))
          const cardState = hasCritical ? 'is-critical' : hasWarning ? 'is-warning' : ''
          const statusColor = hasCritical
            ? 'var(--danger-text)'
            : hasWarning
              ? 'var(--warning-text)'
              : 'var(--success-text)'
          const statusIcon = hasCritical ? '🔴' : hasWarning ? '🟠' : '🟢'

          return (
            <div className={`platform-metric-card ${cardState}`}>
              <div className="platform-metric-header">
                <span className="platform-metric-title">Saúde do Sistema</span>
                <span className="platform-metric-icon">{statusIcon}</span>
              </div>
              <div className="platform-metric-value" style={{ color: statusColor }}>
                {health?.status ? health.status.toUpperCase() : 'OPERACIONAL'}
              </div>
              <div className="platform-metric-meta">
                Banco de Dados: <strong>{health?.databaseConnection ? 'Conectado' : 'Indisponível'}</strong>
                {health?.alerts && health.alerts.length > 0 && (
                  <>
                    {' '}· <strong>{health.alerts.length} alerta(s)</strong>
                  </>
                )}
              </div>
            </div>
          )
        })()}

        {/* Memória RAM (VPS + Container + Limite) */}
        {(() => {
          const mem = health?.memory
          const memLevel: AlertLevel = mem?.level ?? 'ok'
          const hostPct = mem ? clampPercent(mem.hostPercent) : 0
          const containerPct = mem?.containerPercent != null ? clampPercent(mem.containerPercent) : null
          const barPct = mem ? Math.max(hostPct, containerPct ?? 0) : 0

          return (
            <div className={`platform-metric-card is-${memLevel}`}>
              <div className="platform-metric-header">
                <span className="platform-metric-title">Memória RAM · VPS & API</span>
                <span className={`platform-level-badge is-${memLevel}`}>
                  {getLevelLabel(memLevel)}
                </span>
              </div>
              <div className="platform-metric-value-row">
                <div className="platform-metric-value">
                  {mem
                    ? `${mem.hostUsedMb} / ${mem.hostTotalMb} MB`
                    : health?.memoryUsageMb
                      ? `${health.memoryUsageMb} MB`
                      : '—'}
                </div>
                {mem && (
                  <span className={`platform-metric-pct is-${memLevel}`}>
                    {mem.hostPercent}%
                  </span>
                )}
              </div>
              {mem && (
                <div className="platform-progress-track" title="Uso de RAM vs Limite da VPS (marcador em 85%)">
                  <div
                    className={`platform-progress-fill is-${memLevel}`}
                    style={{ width: `${barPct}%` }}
                  />
                  <span className="platform-progress-threshold" style={{ left: '85%' }} />
                </div>
              )}
              <div className="platform-metric-breakdown">
                {mem ? (
                  <>
                    <div>
                      Container API:{' '}
                      <strong>
                        {mem.containerLimitMb
                          ? `${mem.containerUsedMb} / ${mem.containerLimitMb} MB (${mem.containerPercent}%)`
                          : `${mem.containerUsedMb} MB`}
                      </strong>
                    </div>
                    <div>
                      Swap / ZRAM:{' '}
                      <strong>
                        {mem.swapTotalMb > 0
                          ? `${mem.swapUsedMb} / ${mem.swapTotalMb} MB (${mem.swapPercent ?? 0}%)`
                          : 'Desativado'}
                      </strong>
                    </div>
                    <div className="platform-threshold-hint">
                      Alerta ≥ 70% · Risco OOM ≥ 85%
                    </div>
                  </>
                ) : (
                  <div>Runtime Bun / Fastify Backend</div>
                )}
              </div>
            </div>
          )
        })()}

        {/* Armazenamento (Disco VPS + Banco + PDFs) */}
        {(() => {
          const st = health?.storage
          const stLevel: AlertLevel = st?.level ?? 'ok'
          const usedPct = st ? clampPercent(st.usedPercent) : 0

          return (
            <div className={`platform-metric-card is-${stLevel}`}>
              <div className="platform-metric-header">
                <span className="platform-metric-title">Armazenamento · Disco VPS</span>
                <span className={`platform-level-badge is-${stLevel}`}>
                  {getLevelLabel(stLevel)}
                </span>
              </div>
              <div className="platform-metric-value-row">
                <div className="platform-metric-value">
                  {st ? `${st.usedGb} / ${st.totalGb} GB` : '—'}
                </div>
                {st && (
                  <span className={`platform-metric-pct is-${stLevel}`}>
                    {st.usedPercent}%
                  </span>
                )}
              </div>
              {st && (
                <div className="platform-progress-track" title="Uso de disco vs Limite total da VPS (marcador em 85%)">
                  <div
                    className={`platform-progress-fill is-${stLevel}`}
                    style={{ width: `${usedPct}%` }}
                  />
                  <span className="platform-progress-threshold" style={{ left: '85%' }} />
                </div>
              )}
              <div className="platform-metric-breakdown">
                {st ? (
                  <>
                    <div>
                      Livre: <strong>{st.availableGb} GB</strong> · Banco: <strong>{st.databaseMb} MB</strong>
                    </div>
                    <div>
                      PDFs (archives): <strong>{st.archivesMb} MB</strong>
                    </div>
                    <div className="platform-threshold-hint">
                      Alerta ≥ 70% · Crítico ≥ 85%
                    </div>
                  </>
                ) : (
                  <div>Coleta de disco indisponível</div>
                )}
              </div>
            </div>
          )
        })()}

        {/* Uptime Contínuo */}
        <div className="platform-metric-card">
          <div className="platform-metric-header">
            <span className="platform-metric-title">Tempo de Atividade (Uptime)</span>
            <span className="platform-metric-icon">⏱️</span>
          </div>
          <div className="platform-metric-value">
            {health ? formatUptime(health.uptimeSeconds) : '—'}
          </div>
          <div className="platform-metric-meta">
            Ambiente: <strong>{health?.environment || 'produção'}</strong>
          </div>
        </div>

        {/* Acessos Diários Estimados */}
        <div className="platform-metric-card">
          <div className="platform-metric-header">
            <span className="platform-metric-title">Acessos Estimados/Dia</span>
            <span className="platform-metric-icon">⚡</span>
          </div>
          <div className="platform-metric-value">
            {stats?.estimatedDailyAccess ? stats.estimatedDailyAccess.toLocaleString('pt-BR') : '—'}
          </div>
          <div className="platform-metric-meta">
            Total de Usuários Ativos: <strong>{stats?.totalUsers ?? '—'}</strong>
          </div>
        </div>

        {/* Total de Empresas na Plataforma */}
        <div className="platform-metric-card">
          <div className="platform-metric-header">
            <span className="platform-metric-title">Empresas na Plataforma</span>
            <span className="platform-metric-icon">🏢</span>
          </div>
          <div className="platform-metric-value">
            {stats?.totalCompanies ?? '—'}
          </div>
          <div className="platform-metric-meta">
            <strong>{stats?.totalMothers ?? 0} Matrizes</strong> · <strong>{stats?.totalBranches ?? 0} Filiais</strong>
          </div>
        </div>
      </section>

      {/* 2. FILA DE SOLICITAÇÕES DE CADASTRO PENDENTES */}
      <section className="platform-cascade-section">
        <div className="platform-cascade-header">
          <div>
            <p className="dashboard-card-index">APROVAÇÃO DE ONBOARDING</p>
            <h3>Solicitações de Cadastro Pendentes</h3>
          </div>
          <span className="platform-cascade-count">
            {pendingRequests.length} {pendingRequests.length === 1 ? 'Pendente' : 'Pendentes'}
          </span>
        </div>

        {!pendingRequests.length ? (
          <div className="management-empty" style={{ padding: '20px 10px' }}>
            Nenhuma solicitação aguardando aprovação no momento.
          </div>
        ) : (
          <div className="platform-requests-list">
            {pendingRequests.map((req) => (
              <div className="platform-request-card" key={req.id}>
                <div className="platform-request-info">
                  <div className="platform-request-title">
                    <span className="platform-pending-badge">Pendente</span>
                    <span className={`platform-type-badge ${req.accountType === 'personal' ? 'is-personal' : ''}`}>
                      {req.accountType === 'personal' ? 'PF · CPF' : 'PJ · CNPJ'}
                    </span>
                    <strong>{req.tradeName}</strong>
                    <small>{req.accountType === 'personal' ? `CPF: ${formatCpfDisplay(req.cnpj)}` : `CNPJ: ${formatCnpjDisplay(req.cnpj)}`}</small>
                  </div>
                  {req.accountType !== 'personal' && (
                    <p className="platform-request-meta">
                      Razão Social: <strong>{req.registeredCompanyName}</strong>
                    </p>
                  )}
                  <p className="platform-request-meta">
                    Responsável: <strong>{req.adminName} {req.adminSurname}</strong> · E-mail: <strong>{req.adminEmail}</strong> (verificado) · CPF: {formatCpfDisplay(req.adminCpf)}
                  </p>
                </div>
                <div className="platform-request-actions">
                  <button
                    type="button"
                    className="management-primary"
                    disabled={reviewingId === req.id}
                    onClick={() => void handleApproveRequest(req)}
                  >
                    {reviewingId === req.id ? 'Processando...' : '✓ Aprovar'}
                  </button>
                  <button
                    type="button"
                    className="management-secondary"
                    disabled={reviewingId === req.id}
                    onClick={() => {
                      setRejectReason('')
                      setRejectingRequest(req)
                    }}
                  >
                    ✕ Recusar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. ÁRVORE EM CASCATA: MATRIZ -> FILIAIS */}
      <section className="platform-cascade-section">
        <div className="platform-cascade-header">
          <div>
            <p className="dashboard-card-index">MULTI-TENANT HIERÁRQUICO</p>
            <h3>Árvore de Empresas Contratantes</h3>
          </div>
          <span className="platform-cascade-count">
            {mothers.length} {mothers.length === 1 ? 'Matriz cadastrada' : 'Matrizes cadastradas'}
          </span>
        </div>

        {isLoading ? (
          <div className="management-loading">Carregando hierarquia da plataforma...</div>
        ) : !mothers.length ? (
          <div className="management-empty">Nenhuma empresa matriz encontrada no sistema.</div>
        ) : (
          <div className="platform-tree">
            {mothers.map((mother) => {
              const isExpanded = expandedMotherIds.has(mother.id)
              const hasBranches = mother.branches && mother.branches.length > 0

              return (
                <div className={`platform-mother-card ${isExpanded ? 'is-expanded' : ''}`} key={mother.id}>
                  {/* Linha Principal da Matriz */}
                  <div
                    className="platform-mother-row"
                    onClick={() => toggleMotherExpand(mother.id)}
                    role="button"
                    tabIndex={0}
                    aria-expanded={isExpanded}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        toggleMotherExpand(mother.id)
                      }
                    }}
                  >
                    <div className="platform-mother-identity">
                      {mother.accountType !== 'personal' && (
                        <span className={`table-chevron ${isExpanded ? 'is-open' : ''}`}>▶</span>
                      )}
                      <span className={`platform-mother-badge ${mother.accountType === 'personal' ? 'is-personal' : ''}`}>
                        {mother.accountType === 'personal' ? 'Pessoa Física' : 'Matriz'}
                      </span>
                      <div className="platform-mother-names">
                        <strong>{mother.tradeName || mother.registeredCompanyName}</strong>
                        {mother.cnpj && (
                          <small>
                            {mother.accountType === 'personal' ? `CPF: ${formatCpfDisplay(mother.cnpj)}` : `CNPJ: ${formatCnpjDisplay(mother.cnpj)}`}
                          </small>
                        )}
                      </div>
                    </div>

                    <div className="platform-mother-stats">
                      {mother.accountType !== 'personal' && (
                        <div className="platform-stat-pill" title="Quantidade de Filiais vinculadas">
                          <span>Filiais:</span> <strong>{mother.branchesCount ?? mother.branches?.length ?? 0}</strong>
                        </div>
                      )}
                      <div className="platform-stat-pill" title="Clientes cadastrados">
                        <span>Clientes:</span> <strong>{mother.clientsCount ?? 0}</strong>
                      </div>
                      <div className="platform-stat-pill" title="Serviços registrados">
                        <span>Serviços:</span> <strong>{mother.servicesCount ?? 0}</strong>
                      </div>
                      <div className="platform-stat-pill" title="Usuários com acesso">
                        <span>Usuários:</span> <strong>{mother.usersCount ?? 0}</strong>
                      </div>

                      <button
                        type="button"
                        className="platform-view-clients-btn"
                        onClick={(e) => {
                          e.stopPropagation()
                          void handleOpenClients(mother.id, mother.tradeName || mother.registeredCompanyName)
                        }}
                      >
                        👥 Ver Clientes
                      </button>

                      <button
                        type="button"
                        className="platform-view-clients-btn"
                        onClick={(e) => {
                          e.stopPropagation()
                          void handleToggleManualFinanceCodes(mother)
                        }}
                        title="Alternar geração automática vs manual de códigos de categorias e centros de custo"
                      >
                        {mother.allowManualFinanceCodes ? 'Códigos: Manual' : 'Códigos: Auto'}
                      </button>

                      <button
                        type="button"
                        className={`platform-toggle-btn ${mother.active ? 'is-active' : 'is-inactive'}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          void handleToggleMotherActive(mother)
                        }}
                        title={mother.active ? 'Desativar empresa contratante' : 'Reativar empresa contratante'}
                      >
                        {mother.active ? 'Ativa' : 'Inativa'}
                      </button>
                    </div>
                  </div>

                  {/* Filiais em Cascata (Expandido — apenas PJ) */}
                  {isExpanded && mother.accountType !== 'personal' && (
                    <div className="platform-branches-container">
                      {!hasBranches ? (
                        <div className="platform-no-branches">
                          Nenhuma filial cadastrada para esta Matriz.
                        </div>
                      ) : (
                        <div className="platform-branches-list">
                          {mother.branches.map((branch: HierarchyBranch) => (
                            <div className="platform-branch-row" key={branch.id}>
                              <div className="platform-branch-identity">
                                <span className="platform-branch-arrow">↳</span>
                                <span className="platform-branch-badge">Filial</span>
                                <div className="platform-branch-names">
                                  <strong>{branch.tradeName}</strong>
                                  {branch.cnpj && <small>CNPJ: {formatCnpjDisplay(branch.cnpj)}</small>}
                                </div>
                              </div>

                              <div className="platform-branch-stats">
                                <div className="platform-stat-pill">
                                  <span>Clientes:</span> <strong>{branch.clientsCount ?? 0}</strong>
                                </div>
                                <div className="platform-stat-pill">
                                  <span>Serviços:</span> <strong>{branch.servicesCount ?? 0}</strong>
                                </div>
                                <div className="platform-stat-pill">
                                  <span>Usuários:</span> <strong>{branch.usersCount ?? 0}</strong>
                                </div>

                                <button
                                  type="button"
                                  className="platform-view-clients-btn"
                                  onClick={() => void handleOpenClients(branch.id, branch.tradeName)}
                                >
                                  👥 Ver Clientes
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* GOVERNANÇA & AUDITORIA LGPD */}
      <section className="platform-hierarchy-section">
        <div className="platform-section-header">
          <div>
            <h2>Governança &amp; Auditoria LGPD</h2>
            <p className="platform-section-sub">
              Trilha de auditoria persistida ({auditTotal} eventos) e limpeza automática de retenção (OTPs &gt; 24h e solicitações rejeitadas &gt; 90d).
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="platform-view-clients-btn"
              disabled={auditLoading}
              onClick={async () => {
                setAuditLoading(true)
                try {
                  const res = await getAdminAuditLogs(token, { page: 1, limit: 25 })
                  setAuditLogs(res.logs)
                  setAuditTotal(res.total)
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Erro ao atualizar logs LGPD.')
                } finally {
                  setAuditLoading(false)
                }
              }}
            >
              {auditLoading ? 'Atualizando...' : '↻ Atualizar Logs'}
            </button>
            <button
              type="button"
              className="platform-create-btn"
              disabled={cleaningUp}
              onClick={async () => {
                setCleaningUp(true)
                setError('')
                setNotice('')
                try {
                  const res = await triggerLgpdCleanup(token)
                  setNotice(
                    `${res.message} OTPs removidos: ${res.deletedOtpCodes}, hashes limpos: ${res.scrubbedRequestHashes}, rejeições antigas expurgadas: ${res.deletedRejectedRequests}, logs > 5 anos: ${res.deletedExpiredAuditLogs}.`,
                  )
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Erro ao executar limpeza LGPD.')
                } finally {
                  setCleaningUp(false)
                }
              }}
            >
              {cleaningUp ? 'Limpando...' : 'Executar Limpeza de Retenção'}
            </button>
          </div>
        </div>

        {auditLogs.length === 0 ? (
          <div className="management-empty">Nenhum evento registrado ainda na trilha de auditoria.</div>
        ) : (
          <div className="platform-clients-table-scroll">
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th>Data/Hora</th>
                  <th>Ação</th>
                  <th>Papel</th>
                  <th>Alvo</th>
                  <th>Status</th>
                  <th>IP</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td>{new Date(log.createdAt).toLocaleString('pt-BR')}</td>
                    <td><code>{log.action}</code></td>
                    <td>{log.actorRole || 'público'}</td>
                    <td>{log.targetTable ? `${log.targetTable}${log.targetId ? ` (${log.targetId.slice(0, 8)}…)` : ''}` : '—'}</td>
                    <td>{log.statusCode ?? '—'}</td>
                    <td>{log.ipAddress || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="platform-section-header" style={{ marginTop: 28 }}>
          <div>
            <h2>Registro de Incidentes de Segurança (Res. CD/ANPD nº 15/2024)</h2>
            <p className="platform-section-sub">
              Guarda obrigatória mínima de 5 anos. Comunicação à ANPD e titulares em até 3 dias úteis (ou 6 dias úteis para Agente de Pequeno Porte) quando houver risco/dano relevante.
            </p>
          </div>
          <button
            type="button"
            className="platform-create-btn"
            onClick={() => setIsIncidentModalOpen(true)}
          >
            + Registrar Incidente
          </button>
        </div>

        {incidents.length === 0 ? (
          <div className="management-empty">Nenhum incidente de segurança registrado.</div>
        ) : (
          <div className="platform-clients-table-scroll">
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th>Detectado em</th>
                  <th>Incidente</th>
                  <th>Severidade</th>
                  <th>Risco Relevante / ANPD</th>
                  <th>Status</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((inc) => (
                  <tr key={inc.id}>
                    <td>{new Date(inc.detectedAt).toLocaleString('pt-BR')}</td>
                    <td>
                      <strong>{inc.title}</strong>
                      <div className="platform-section-sub">{inc.affectedDataCategories}</div>
                    </td>
                    <td>{inc.severity.toUpperCase()}</td>
                    <td>
                      {inc.relevantRisk ? 'Sim' : 'Não'} ·{' '}
                      {inc.notifiedAnpd ? 'ANPD notificada' : 'ANPD pendente'}
                    </td>
                    <td>{inc.status}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {!inc.notifiedAnpd && (
                          <button
                            type="button"
                            className="platform-view-clients-btn"
                            onClick={async () => {
                              try {
                                const res = await updateSecurityIncident(token, inc.id, { notifiedAnpd: true })
                                setIncidents((prev) => prev.map((item) => item.id === inc.id ? res.incident : item))
                                setNotice(res.message)
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'Erro ao atualizar incidente.')
                              }
                            }}
                          >
                            Marcar ANPD Notificada
                          </button>
                        )}
                        {inc.status !== 'closed' && (
                          <button
                            type="button"
                            className="platform-view-clients-btn"
                            onClick={async () => {
                              try {
                                const res = await updateSecurityIncident(token, inc.id, { status: 'closed' })
                                setIncidents((prev) => prev.map((item) => item.id === inc.id ? res.incident : item))
                                setNotice(res.message)
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'Erro ao encerrar incidente.')
                              }
                            }}
                          >
                            Encerrar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 3. MODAL: LISTAGEM DE CLIENTES DA FILIAL/MATRIZ SELECIONADA */}
      {clientsModal && (
        <div className="branch-modal-backdrop" onClick={closeClientsModal}>
          <div className="branch-modal platform-clients-modal" onClick={(e) => e.stopPropagation()}>
            <div className="branch-modal-header">
              <div>
                <p className="dashboard-card-index">CARTEIRA DE CLIENTES</p>
                <h3>{clientsModal.companyName}</h3>
              </div>
              <button
                type="button"
                className="branch-modal-close"
                onClick={closeClientsModal}
                aria-label="Fechar"
              >
                ×
              </button>
            </div>

            {clientsModal.loading ? (
              <div className="management-loading">Consultando clientes da empresa...</div>
            ) : clientsModal.error ? (
              <div className="management-message is-error">{clientsModal.error}</div>
            ) : !clientsModal.clients.length ? (
              <div className="management-empty">Nenhum cliente vinculado diretamente a esta unidade.</div>
            ) : (
              <div className="platform-clients-table-scroll">
                <table className="dashboard-table">
                  <thead>
                    <tr>
                      <th>Nome Fantasia</th>
                      <th>Razão Social</th>
                      <th>Documento</th>
                      <th>Situação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clientsModal.clients.map((c) => (
                      <tr key={c.id}>
                        <td><strong>{c.tradeName}</strong></td>
                        <td>{c.registeredCompanyName || '—'}</td>
                        <td>{c.cnpj ? `CNPJ: ${formatCnpjDisplay(c.cnpj)}` : c.cpf ? `CPF: ${formatCpfDisplay(c.cpf)}` : '—'}</td>
                        <td>
                          <span className={`management-status ${c.active ? 'is-active' : 'is-inactive'}`}>
                            {c.active ? 'Ativo' : 'Inativo'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. MODAL: CADASTRO DE NOVA EMPRESA MOTHER + ADMIN CLIENTE */}
      {isCreateMotherOpen && (
        <div className="branch-modal-backdrop" onClick={() => setIsCreateMotherOpen(false)}>
          <div className="branch-modal platform-mother-modal" onClick={(e) => e.stopPropagation()}>
            <div className="branch-modal-header">
              <div>
                <p className="dashboard-card-index">ONBOARDING DE CLIENTE SAAS</p>
                <h3>Cadastrar Empresa Matriz (Mother)</h3>
              </div>
              <button
                type="button"
                className="branch-modal-close"
                onClick={() => setIsCreateMotherOpen(false)}
                aria-label="Fechar"
              >
                ×
              </button>
            </div>

            <form className="branch-form" onSubmit={handleCreateMother}>
              <label>
                Razão Social *
                <input name="registeredCompanyName" required placeholder="Ex.: Empresa Alpha Engenharia LTDA" />
              </label>
              <label>
                Nome Fantasia *
                <input
                  name="tradeName"
                  required
                  value={motherTradeName}
                  onChange={(e) => setMotherTradeName(e.target.value)}
                  placeholder="Ex.: Alpha Engenharia"
                />
              </label>
              <label>
                CNPJ *
                <input autoComplete="off" inputMode="numeric" name="cnpj" required maxLength={18} onChange={(event) => applyMaskedInput(event.currentTarget, formatCnpjInput)} placeholder="00.000.000/0000-00" />
              </label>
              <div className="platform-form-pair">
                <label>
                  E-mail (Opcional)
                  <input name="email" type="email" placeholder="contato@empresa.com" />
                </label>
                <label>
                  Telefone (Opcional)
                  <input name="phone" placeholder="(11) 99999-9999" />
                </label>
              </div>

              <div className="platform-form-divider">
                Admin Inicial da Empresa (perfil company_admin)
              </div>

              <div className="platform-form-pair">
                <label>
                  Nome do Admin *
                  <input name="adminName" required placeholder="Ex.: Carlos" />
                </label>
                <label>
                  Sobrenome *
                  <input name="adminSurname" required placeholder="Ex.: Silva" />
                </label>
              </div>
              <label>
                E-mail do Admin *
                <input name="adminEmail" type="email" required placeholder="admin@empresa.com" />
              </label>
              <div className="platform-form-pair">
                <label>
                  CPF do Admin *
                  <input autoComplete="off" inputMode="numeric" name="adminCpf" required maxLength={14} onChange={(event) => applyMaskedInput(event.currentTarget, formatCpfInput)} placeholder="000.000.000-00" />
                </label>
                <label>
                  Senha Inicial *
                  <input name="adminPassword" type="password" required minLength={8} maxLength={128} autoComplete="new-password" placeholder="Mínimo 8 caracteres" />
                </label>
              </div>
              <label>
                Login do Admin Cliente (automático se vazio)
                <input
                  name="adminUsername"
                  placeholder={`administrator.${slugifyTradeName(motherTradeName)}`}
                />
              </label>

              <div className="branch-form-actions">
                <button
                  type="button"
                  className="management-secondary"
                  onClick={() => setIsCreateMotherOpen(false)}
                  disabled={isCreatingMother}
                >
                  Cancelar
                </button>
                <button type="submit" className="management-primary" disabled={isCreatingMother}>
                  {isCreatingMother ? 'Cadastrando...' : 'Criar Empresa + Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* 5. MODAL: RECUSA DE SOLICITAÇÃO */}
      {rejectingRequest && (
        <div className="branch-modal-backdrop" onClick={() => setRejectingRequest(null)}>
          <div className="branch-modal" onClick={(e) => e.stopPropagation()}>
            <div className="branch-modal-header">
              <div>
                <p className="dashboard-card-index">RECUSAR SOLICITAÇÃO</p>
                <h3>{rejectingRequest.tradeName}</h3>
              </div>
              <button
                type="button"
                className="branch-modal-close"
                onClick={() => setRejectingRequest(null)}
                aria-label="Fechar"
              >
                ×
              </button>
            </div>
            <form className="branch-form" onSubmit={handleRejectSubmit}>
              <label>
                Motivo da recusa *
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Explique o motivo que será enviado ao solicitante por e-mail"
                />
              </label>
              <div className="branch-form-actions">
                <button
                  type="button"
                  className="management-secondary"
                  onClick={() => setRejectingRequest(null)}
                  disabled={reviewingId === rejectingRequest.id}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="management-primary"
                  disabled={reviewingId === rejectingRequest.id}
                >
                  {reviewingId === rejectingRequest.id ? 'Recusando...' : 'Confirmar recusa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {isIncidentModalOpen && (
        <div className="branch-modal-backdrop" onClick={() => setIsIncidentModalOpen(false)}>
          <div className="branch-modal" onClick={(e) => e.stopPropagation()}>
            <div className="branch-modal-header">
              <div>
                <p className="dashboard-card-index">RES. CD/ANPD Nº 15/2024</p>
                <h3>Registrar Incidente de Segurança</h3>
              </div>
              <button
                type="button"
                className="branch-modal-close"
                onClick={() => setIsIncidentModalOpen(false)}
                aria-label="Fechar"
              >
                ×
              </button>
            </div>
            <form
              className="branch-form"
              onSubmit={async (event: FormEvent<HTMLFormElement>) => {
                event.preventDefault()
                const fd = new FormData(event.currentTarget)
                const estRaw = String(fd.get('affectedSubjectsEstimate') ?? '').trim()
                setSavingIncident(true)
                setError('')
                setNotice('')
                try {
                  const res = await createSecurityIncident(token, {
                    title: String(fd.get('title') ?? '').trim(),
                    description: String(fd.get('description') ?? '').trim(),
                    severity: String(fd.get('severity') ?? 'medium') as 'low' | 'medium' | 'high' | 'critical',
                    affectedDataCategories: String(fd.get('affectedDataCategories') ?? '').trim(),
                    ...(estRaw ? { affectedSubjectsEstimate: Number(estRaw) } : {}),
                    relevantRisk: fd.get('relevantRisk') === 'on',
                    notifiedAnpd: fd.get('notifiedAnpd') === 'on',
                    notifiedSubjects: fd.get('notifiedSubjects') === 'on',
                    containmentMeasures: String(fd.get('containmentMeasures') ?? '').trim() || undefined,
                  })
                  setIncidents((prev) => [res.incident, ...prev])
                  setNotice(res.message)
                  setIsIncidentModalOpen(false)
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Erro ao registrar incidente.')
                } finally {
                  setSavingIncident(false)
                }
              }}
            >
              <label>
                Título do Incidente *
                <input name="title" required minLength={3} placeholder="Ex.: Tentativa de acesso não autorizado" />
              </label>
              <div className="platform-form-pair">
                <label>
                  Severidade *
                  <select name="severity" defaultValue="medium">
                    <option value="low">Baixa</option>
                    <option value="medium">Média</option>
                    <option value="high">Alta</option>
                    <option value="critical">Crítica</option>
                  </select>
                </label>
                <label>
                  Titulares afetados (estimativa)
                  <input name="affectedSubjectsEstimate" type="number" min={0} placeholder="Opcional" />
                </label>
              </div>
              <label>
                Categorias de Dados Afetados *
                <input name="affectedDataCategories" required minLength={2} placeholder="Ex.: E-mail cadastral, logs de sessão" />
              </label>
              <label>
                Descrição Detalhada *
                <textarea name="description" required minLength={5} rows={3} placeholder="Descreva o ocorrido e a origem identificada" />
              </label>
              <label>
                Medidas de Contenção e Mitigação
                <textarea name="containmentMeasures" rows={2} placeholder="Ações técnicas adotadas para conter o risco" />
              </label>
              <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <input name="relevantRisk" type="checkbox" style={{ width: 16, height: 16 }} />
                <span>Acarreta risco ou dano relevante aos titulares</span>
              </label>
              <div className="platform-form-pair">
                <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <input name="notifiedAnpd" type="checkbox" style={{ width: 16, height: 16 }} />
                  <span>ANPD já comunicada</span>
                </label>
                <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <input name="notifiedSubjects" type="checkbox" style={{ width: 16, height: 16 }} />
                  <span>Titulares já comunicados</span>
                </label>
              </div>
              <div className="branch-form-actions">
                <button type="button" className="management-secondary" onClick={() => setIsIncidentModalOpen(false)} disabled={savingIncident}>
                  Cancelar
                </button>
                <button type="submit" className="management-primary" disabled={savingIncident}>
                  {savingIncident ? 'Registrando...' : 'Salvar Incidente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
