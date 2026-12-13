import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { notifyError, notifySuccess, notifyWarning } from './services/toast'
import { TabGuideButton } from './TabGuideModal'
import {
  getMyCompanies,
  listBranches,
  createBranch,
  updateBranchCompany,
  updateMyCompanySettings,
  saveCompanySmtp,
  testCompanySmtp,
  removeCompanySmtp,
  getCompanyUsers,
  createCompanyUser,
  updateCompanyUser,
  SMTP_PROVIDER_OPTIONS,
  type Company,
  type CompanyUser,
  type PixKeyType,
  type SmtpProviderId,
  type SmtpPurpose,
} from './services/companies'
import {
  applyMaskedInput,
  formatCnpjDisplay,
  formatCnpjInput,
  formatCpfInput,
} from './utils/documentFormat'
import './CompanyManagementPanel.css'

type CompanyManagementProps = {
  token: string
  onLogout: () => void
  onCompanyChanged: () => void
}

type CompanySubTab = 'branches' | 'users'
type CompanyRoleOption = 'company_admin' | 'manager' | 'finance' | 'observer' | 'colaborator'

const roleLabels: Record<string, string> = {
  company_admin: 'Administrador da Empresa',
  manager: 'Gerente Operacional',
  finance: 'Financeiro',
  observer: 'Observador (Leitura)',
  colaborator: 'Colaborador (Campo)',
}

function slugifyPreview(name: string): string {
  return name
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '') || 'empresa'
}

const setError = (msg: string) => {
  if (msg) notifyError(msg)
}
const setNotice = (msg: string) => {
  if (msg) notifySuccess(msg)
}

export function CompanyManagementPanel({
  token,
  onLogout,
  onCompanyChanged,
}: CompanyManagementProps) {
  const [subTab, setSubTab] = useState<CompanySubTab>('branches')
  const [motherCompany, setMotherCompany] = useState<Company | null>(null)
  const [activeCompany, setActiveCompany] = useState<Company | null>(null)
  const [accessibleCompanies, setAccessibleCompanies] = useState<Company[]>([])
  const [branches, setBranches] = useState<Company[]>([])
  const [users, setUsers] = useState<CompanyUser[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0)

  // Modal de nova filial
  const [isBranchModalOpen, setIsBranchModalOpen] = useState(false)
  const [isSavingBranch, setIsSavingBranch] = useState(false)

  // Modal de criação/edição de usuário
  const [isUserModalOpen, setIsUserModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<CompanyUser | null>(null)
  const [userRoleInput, setUserRoleInput] = useState<CompanyRoleOption>('manager')
  const [userCompanyInput, setUserCompanyInput] = useState('')
  const [isSavingUser, setIsSavingUser] = useState(false)
  const [isUpdatingSettings, setIsUpdatingSettings] = useState(false)

  // Contato & PIX da empresa ativa para e-mails de Nota Fiscal
  const [contactEmail, setContactEmail] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [pixKeyType, setPixKeyType] = useState<'' | PixKeyType>('')
  const [pixKeyInput, setPixKeyInput] = useState('')
  const [pixBankName, setPixBankName] = useState('')
  const [isSavingContactPix, setIsSavingContactPix] = useState(false)

  // SMTP próprio da empresa ativa (opcional, criptografado AES-256-GCM)
  const [smtpPurpose, setSmtpPurpose] = useState<SmtpPurpose>('default')
  const smtpPurposeRef = useRef<SmtpPurpose>('default')
  const [smtpProvider, setSmtpProvider] = useState<SmtpProviderId>('hostinger')
  const [smtpUser, setSmtpUser] = useState('')
  const [smtpPassword, setSmtpPassword] = useState('')
  const [smtpCurrentPassword, setSmtpCurrentPassword] = useState('')
  const [smtpConsentAccepted, setSmtpConsentAccepted] = useState(false)
  const [isSavingSmtp, setIsSavingSmtp] = useState(false)
  const [isTestingSmtp, setIsTestingSmtp] = useState(false)

  function syncContactPixForm(company: Company | null) {
    setContactEmail(company?.email || '')
    setContactPhone(company?.phone || '')
    setPixKeyType(company?.pixKeyType ?? '')
    setPixKeyInput(company?.pixKey || '')
    setPixBankName(company?.pixBankName || '')
  }

  const syncSmtpForm = useCallback((company: Company | null, purpose: SmtpPurpose) => {
    if (purpose === 'billing') {
      setSmtpProvider(company?.billingSmtpProvider ?? 'hostinger')
      setSmtpUser(company?.billingSmtpUser || '')
    } else {
      setSmtpProvider(company?.smtpProvider ?? 'hostinger')
      setSmtpUser(company?.smtpUser || '')
    }
    setSmtpPassword('')
    setSmtpCurrentPassword('')
    setSmtpConsentAccepted(false)
  }, [])

  function switchSmtpPurpose(nextPurpose: SmtpPurpose) {
    smtpPurposeRef.current = nextPurpose
    setSmtpPurpose(nextPurpose)
    syncSmtpForm(activeCompany, nextPurpose)
  }

  useEffect(() => {
    let active = true

    async function loadData() {
      setIsLoading(true)
      setError('')
      try {
        const [meRes, branchesRes, usersRes] = await Promise.all([
          getMyCompanies(token),
          listBranches(token),
          getCompanyUsers(token),
        ])
        if (!active) return

        const businessCompanies = meRes.companies.filter((c) => c.accountType !== 'personal')
        const mother = businessCompanies.find((c) => !c.motherId) || businessCompanies[0] || null
        const currentActive =
          businessCompanies.find((c) => c.id === meRes.activeCompanyId) || mother
        setMotherCompany(mother)
        setActiveCompany(currentActive)
        syncContactPixForm(currentActive)
        syncSmtpForm(currentActive, smtpPurposeRef.current)
        setAccessibleCompanies(businessCompanies)
        setBranches(branchesRes.companies)
        setUsers(usersRes.users)
      } catch (err) {
        if (!active) return
        if (err instanceof Error && 'status' in err && err.status === 401) {
          onLogout()
          return
        }
        setError(err instanceof Error ? err.message : 'Não foi possível carregar os dados da empresa.')
      } finally {
        if (active) setIsLoading(false)
      }
    }

    void loadData()
    return () => {
      active = false
    }
  }, [token, onLogout, refreshKey, syncSmtpForm])

  async function handleCreateBranch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!motherCompany) return

    setIsSavingBranch(true)
    setError('')
    setNotice('')

    const formData = new FormData(event.currentTarget)
    try {
      const response = await createBranch(token, motherCompany.id, {
        registeredCompanyName: String(formData.get('registeredCompanyName') ?? '').trim(),
        tradeName: String(formData.get('tradeName') ?? '').trim(),
        cnpj: String(formData.get('cnpj') ?? '').trim(),
        email: String(formData.get('email') ?? '').trim() || undefined,
        phone: String(formData.get('phone') ?? '').trim() || undefined,
      })
      setIsBranchModalOpen(false)
      setNotice(`Filial "${response.company.tradeName}" cadastrada com sucesso.`)
      setRefreshKey((k) => k + 1)
      onCompanyChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível cadastrar a filial.')
    } finally {
      setIsSavingBranch(false)
    }
  }

  async function handleToggleBranchActive(branch: Company) {
    setError('')
    setNotice('')
    try {
      await updateBranchCompany(token, branch.id, { active: !branch.active })
      setNotice(`Filial "${branch.tradeName}" ${branch.active ? 'desativada' : 'reativada'}.`)
      setRefreshKey((k) => k + 1)
      onCompanyChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar a filial.')
    }
  }

  function openCreateUser() {
    setEditingUser(null)
    setUserRoleInput('manager')
    setUserCompanyInput(motherCompany?.id ?? accessibleCompanies[0]?.id ?? '')
    setIsUserModalOpen(true)
  }

  function openEditUser(user: CompanyUser) {
    setEditingUser(user)
    setUserRoleInput((user.roleName as CompanyRoleOption) || 'manager')
    setUserCompanyInput(user.primaryCompanyId ?? motherCompany?.id ?? '')
    setIsUserModalOpen(true)
  }

  async function handleSubmitUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsSavingUser(true)
    setError('')
    setNotice('')

    const formData = new FormData(event.currentTarget)

    try {
      if (editingUser) {
        const passwordVal = String(formData.get('password') ?? '')
        const emailVal = String(formData.get('email') ?? '').trim().toLowerCase()
        await updateCompanyUser(token, editingUser.id, {
          name: String(formData.get('name') ?? '').trim(),
          surname: String(formData.get('surname') ?? '').trim(),
          ...(emailVal ? { email: emailVal } : {}),
          roleName: userRoleInput,
          companyId: userCompanyInput || undefined,
          ...(passwordVal.length > 0 ? { password: passwordVal } : {}),
        })
        setNotice(`Conta "${editingUser.username}" atualizada com sucesso.`)
      } else {
        const usernameVal = String(formData.get('username') ?? '').trim()
        const res = await createCompanyUser(token, {
          name: String(formData.get('name') ?? '').trim(),
          surname: String(formData.get('surname') ?? '').trim(),
          email: String(formData.get('email') ?? '').trim().toLowerCase(),
          cpf: String(formData.get('cpf') ?? '').trim(),
          password: String(formData.get('password') ?? ''),
          roleName: userRoleInput,
          companyId: userCompanyInput || undefined,
          ...(usernameVal ? { username: usernameVal } : {}),
        })
        setNotice(`Conta "${res.user.username}" criada com senha provisória.`)
      }
      setIsUserModalOpen(false)
      setRefreshKey((k) => k + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a conta.')
    } finally {
      setIsSavingUser(false)
    }
  }

  async function handleToggleUserActive(user: CompanyUser) {
    setError('')
    setNotice('')
    try {
      await updateCompanyUser(token, user.id, { active: !user.active })
      setNotice(`Usuário "${user.username}" ${user.active ? 'desativado' : 'reativado'}.`)
      setRefreshKey((k) => k + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível atualizar o status do usuário.')
    }
  }

  async function handleSaveContactAndPix(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!activeCompany) return
    setIsSavingContactPix(true)
    setError('')
    setNotice('')

    try {
      const payload = {
        email: contactEmail.trim() || null,
        phone: contactPhone.trim() || null,
        pixKeyType: pixKeyType === '' ? null : pixKeyType,
        ...(pixKeyType && pixKeyType !== 'cnpj' ? { pixKey: pixKeyInput.trim() } : {}),
        ...(pixKeyType ? { pixBankName: pixBankName.trim() || null } : {}),
      }
      const res = await updateMyCompanySettings(token, payload)
      setActiveCompany(res.company)
      if (motherCompany && res.company.id === motherCompany.id) {
        setMotherCompany(res.company)
      }
      syncContactPixForm(res.company)
      setNotice('Dados de contato e PIX atualizados com sucesso.')
      onCompanyChanged()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar os dados de contato e PIX.',
      )
    } finally {
      setIsSavingContactPix(false)
    }
  }

  async function handleSaveCompanySmtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!activeCompany) return
    if (!smtpConsentAccepted) {
      notifyWarning('Confirme a ciência LGPD de uso de conta dedicada ou Senha de Aplicativo.')
      return
    }

    setIsSavingSmtp(true)
    setError('')
    setNotice('')
    try {
      const res = await saveCompanySmtp(token, {
        purpose: smtpPurpose,
        provider: smtpProvider,
        smtpUser: smtpUser.trim().toLowerCase(),
        smtpPassword,
        currentPassword: smtpCurrentPassword,
        acceptDedicatedAccountNotice: true,
      })
      setActiveCompany(res.company)
      if (motherCompany && res.company.id === motherCompany.id) {
        setMotherCompany(res.company)
      }
      syncSmtpForm(res.company, smtpPurpose)
      setNotice(res.message)
      onCompanyChanged()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar as credenciais SMTP.',
      )
    } finally {
      setIsSavingSmtp(false)
    }
  }

  async function handleTestCompanySmtp() {
    setIsTestingSmtp(true)
    setError('')
    setNotice('')
    try {
      const res = await testCompanySmtp(token, smtpPurpose)
      setNotice(`${res.message} (${res.smtpUser})`)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Falha ao testar conexão SMTP.',
      )
    } finally {
      setIsTestingSmtp(false)
    }
  }

  async function handleRemoveCompanySmtp() {
    const isCurrentConfigured =
      smtpPurpose === 'billing'
        ? activeCompany?.billingSmtpConfigured
        : activeCompany?.smtpConfigured
    if (!isCurrentConfigured) return
    setIsSavingSmtp(true)
    setError('')
    setNotice('')
    try {
      const res = await removeCompanySmtp(token, smtpPurpose)
      setActiveCompany(res.company)
      if (motherCompany && res.company.id === motherCompany.id) {
        setMotherCompany(res.company)
      }
      syncSmtpForm(res.company, smtpPurpose)
      setNotice(res.message)
      onCompanyChanged()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível remover as credenciais SMTP.',
      )
    } finally {
      setIsSavingSmtp(false)
    }
  }

  const selectedSmtpMeta =
    SMTP_PROVIDER_OPTIONS.find((item) => item.id === smtpProvider) ||
    SMTP_PROVIDER_OPTIONS[0]

  const allCompanyOptions = motherCompany
    ? [motherCompany, ...branches.filter((b) => b.id !== motherCompany.id)]
    : accessibleCompanies

  const selectedTargetCompany = allCompanyOptions.find((c) => c.id === userCompanyInput)
  const adminUsernameHint = selectedTargetCompany
    ? `administrator.${slugifyPreview(selectedTargetCompany.tradeName)}`
    : 'administrator.empresa'

  return (
    <section className="company-mgmt-shell" aria-labelledby="company-mgmt-title">
      <header className="management-heading">
        <div>
          <p className="dashboard-card-index">
            ADMINISTRAÇÃO DA EMPRESA · {motherCompany?.tradeName || 'MATRIZ'}
          </p>
          <h2 id="company-mgmt-title">Gestão de Filiais & Contas</h2>
          <p>
            Administre suas unidades vinculadas e gerencie os acessos da sua equipe sem sair do contexto da empresa.
          </p>
        </div>

        <div className="management-actions">
          <TabGuideButton tabId="company" />
          <div className="company-mgmt-tabs" role="tablist" aria-label="Subáreas da empresa">
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'branches'}
              className={`company-mgmt-tab ${subTab === 'branches' ? 'is-active' : ''}`}
              onClick={() => setSubTab('branches')}
            >
              📍 Filiais ({branches.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'users'}
              className={`company-mgmt-tab ${subTab === 'users' ? 'is-active' : ''}`}
              onClick={() => setSubTab('users')}
            >
              👥 Equipe & Contas ({users.length})
            </button>
          </div>

          {subTab === 'branches' ? (
            <button
              type="button"
              className="management-primary"
              onClick={() => setIsBranchModalOpen(true)}
              disabled={!motherCompany}
            >
              + Nova Filial
            </button>
          ) : (
            <button
              type="button"
              className="management-primary"
              onClick={openCreateUser}
              disabled={!allCompanyOptions.length}
            >
              + Novo Usuário
            </button>
          )}
        </div>
      </header>

      {(activeCompany || motherCompany) && (() => {
        const settingsCompany = activeCompany ?? motherCompany!
        return (
          <div className="company-mgmt-card company-mgmt-settings-bar">
            <div>
              <strong>Códigos Manuais (Financeiro &amp; Integração ERP)</strong>
              <p className="company-mgmt-settings-hint">
                Por padrão, centros de custo (ex.: CC-01) e categorias são numerados automaticamente. Habilite se quiser informar códigos próprios para manter controle com outro sistema.
              </p>
            </div>
            <button
              type="button"
              className={settingsCompany.allowManualFinanceCodes ? 'management-primary' : 'management-secondary'}
              disabled={isUpdatingSettings}
              onClick={() => {
                setIsUpdatingSettings(true)
                setError('')
                setNotice('')
                const nextVal = !settingsCompany.allowManualFinanceCodes
                void updateMyCompanySettings(token, { allowManualFinanceCodes: nextVal })
                  .then((res) => {
                    setActiveCompany(res.company)
                    setAccessibleCompanies((prev) =>
                      prev.map((c) => (c.id === res.company.id ? res.company : c)),
                    )
                    if (motherCompany?.id === res.company.id) {
                      setMotherCompany(res.company)
                    }
                    setNotice(
                      nextVal
                        ? 'Códigos manuais habilitados no módulo Financeiro.'
                        : 'Geração automática de códigos financeiros ativada.',
                    )
                    onCompanyChanged()
                  })
                  .catch((err) => {
                    setError(err instanceof Error ? err.message : 'Não foi possível atualizar a preferência.')
                  })
                  .finally(() => setIsUpdatingSettings(false))
              }}
            >
              {settingsCompany.allowManualFinanceCodes ? 'Códigos Manuais: Ativo ✓' : 'Habilitar Código Manual'}
            </button>
          </div>
        )
      })()}

      {activeCompany && (
        <form
          className="company-mgmt-card company-mgmt-nf-settings"
          onSubmit={(e) => void handleSaveContactAndPix(e)}
        >
          <div className="company-mgmt-nf-settings-head">
            <div>
              <p className="dashboard-card-index">COMUNICAÇÃO &amp; PAGAMENTO DE NF</p>
              <h3>Dados de Contato &amp; E-mail de Nota Fiscal ({activeCompany.tradeName})</h3>
              <p className="company-mgmt-settings-hint">
                Favorecido fixo: <strong>{activeCompany.registeredCompanyName}</strong> · CNPJ:{' '}
                <strong>{formatCnpjDisplay(activeCompany.cnpj)}</strong>
              </p>
            </div>
          </div>

          <div className="company-mgmt-nf-grid">
            <label>
              E-mail de contato (Reply-To e rodapé da NF)
              <input
                type="email"
                maxLength={150}
                placeholder="financeiro@suaempresa.com.br"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
              />
            </label>

            <label>
              Telefone de contato (rodapé da NF)
              <input
                type="text"
                maxLength={25}
                placeholder="(11) 99999-9999"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
              />
            </label>

            <label>
              Chave PIX no e-mail de NF
              <select
                value={pixKeyType}
                onChange={(e) => {
                  const next = e.target.value as '' | PixKeyType
                  setPixKeyType(next)
                  if (next === 'cnpj') {
                    setPixKeyInput(activeCompany.cnpj || '')
                  } else if (next === '') {
                    setPixKeyInput('')
                    setPixBankName('')
                  }
                }}
              >
                <option value="">Não incluir PIX no e-mail</option>
                <option value="cnpj">CNPJ da empresa (automático)</option>
                <option value="email">E-mail</option>
                <option value="phone">Telefone</option>
                <option value="evp">Chave aleatória (EVP / UUID)</option>
              </select>
            </label>

            {pixKeyType === 'cnpj' && (
              <label>
                Chave PIX (CNPJ vinculado)
                <input
                  type="text"
                  readOnly
                  value={formatCnpjDisplay(activeCompany.cnpj)}
                />
              </label>
            )}

            {pixKeyType !== '' && pixKeyType !== 'cnpj' && (
              <label>
                {pixKeyType === 'email'
                  ? 'Chave PIX (E-mail)'
                  : pixKeyType === 'phone'
                    ? 'Chave PIX (Telefone com DDD)'
                    : 'Chave PIX Aleatória (UUID)'}
                <input
                  autoComplete="off"
                  type={pixKeyType === 'email' ? 'email' : 'text'}
                  required
                  maxLength={120}
                  placeholder={
                    pixKeyType === 'email'
                      ? 'pix@suaempresa.com.br'
                      : pixKeyType === 'phone'
                        ? '(11) 99999-9999'
                        : '00000000-0000-0000-0000-000000000000'
                  }
                  value={pixKeyInput}
                  onChange={(e) => setPixKeyInput(e.target.value)}
                />
              </label>
            )}

            {pixKeyType !== '' && (
              <label>
                Banco (opcional)
                <input
                  type="text"
                  maxLength={60}
                  placeholder="Ex.: Banco Inter, Itaú, Nubank"
                  value={pixBankName}
                  onChange={(e) => setPixBankName(e.target.value)}
                />
              </label>
            )}
          </div>

          <p className="company-mgmt-nf-security-note">
            Por segurança contra golpes e phishing, o texto-base do e-mail de Nota Fiscal é padronizado pela plataforma e o favorecido exibido no bloco PIX é sempre a Razão Social e o CNPJ desta unidade.
          </p>

          <div className="company-mgmt-nf-actions">
            <button
              type="submit"
              className="management-primary"
              disabled={isSavingContactPix}
            >
              {isSavingContactPix ? 'Salvando...' : 'Salvar Contato e PIX'}
            </button>
          </div>
        </form>
      )}

      {activeCompany && (
        <form
          className="company-mgmt-card company-mgmt-nf-settings"
          onSubmit={(e) => void handleSaveCompanySmtp(e)}
        >
          <div className="company-mgmt-nf-settings-head">
            <div>
              <p className="dashboard-card-index">ENVIO AUTOMÁTICO POR DOMÍNIO PRÓPRIO (OPCIONAL)</p>
              <h3>E-mail Próprio de Envio ({activeCompany.tradeName})</h3>
              <p className="company-mgmt-settings-hint">
                Configure um remetente próprio para Notas Fiscais e, se desejar, um remetente separado exclusivo para Cobranças e Boletos. Se Cobranças não for configurado, o sistema usa o SMTP principal (ou o PFM).
              </p>
            </div>
            {(() => {
              const isConfigured =
                smtpPurpose === 'billing'
                  ? activeCompany.billingSmtpConfigured
                  : activeCompany.smtpConfigured
              const currentProv =
                smtpPurpose === 'billing'
                  ? activeCompany.billingSmtpProvider
                  : activeCompany.smtpProvider
              const currentMail =
                smtpPurpose === 'billing'
                  ? activeCompany.billingSmtpUser
                  : activeCompany.smtpUser
              return (
                <span className={`company-mgmt-smtp-badge ${isConfigured ? 'is-active' : ''}`}>
                  {isConfigured
                    ? `Ativo (${smtpPurpose === 'billing' ? 'Cobranças' : 'NF/Geral'}): ${SMTP_PROVIDER_OPTIONS.find((p) => p.id === currentProv)?.label || currentProv} · ${currentMail}`
                    : smtpPurpose === 'billing'
                      ? activeCompany.smtpConfigured
                        ? `Herdando ${activeCompany.smtpUser}`
                        : 'Usando remetente padrão da plataforma'
                      : 'Usando remetente padrão da plataforma'}
                </span>
              )
            })()}
          </div>

          <div aria-label="Finalidade do SMTP" className="company-mgmt-smtp-tabs" role="tablist">
            <button
              aria-selected={smtpPurpose === 'default'}
              className="company-mgmt-smtp-tab"
              onClick={() => switchSmtpPurpose('default')}
              role="tab"
              type="button"
            >
              <span>Notas Fiscais / Geral</span>
              <span className="company-mgmt-smtp-tab-status">
                {activeCompany.smtpConfigured ? activeCompany.smtpUser : 'Padrão PFM'}
              </span>
            </button>
            <button
              aria-selected={smtpPurpose === 'billing'}
              className="company-mgmt-smtp-tab"
              onClick={() => switchSmtpPurpose('billing')}
              role="tab"
              type="button"
            >
              <span>Cobranças &amp; Boletos (Opcional)</span>
              <span className="company-mgmt-smtp-tab-status">
                {activeCompany.billingSmtpConfigured
                  ? activeCompany.billingSmtpUser
                  : activeCompany.smtpConfigured
                    ? 'Herda NF'
                    : 'Padrão PFM'}
              </span>
            </button>
          </div>

          <div className="company-mgmt-nf-grid">
            <label>
              Provedor SMTP pré-configurado
              <select
                value={smtpProvider}
                onChange={(e) => setSmtpProvider(e.target.value as SmtpProviderId)}
              >
                {SMTP_PROVIDER_OPTIONS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Servidor / Porta (fixos por segurança)
              <input
                type="text"
                readOnly
                value={`${selectedSmtpMeta.host}:${selectedSmtpMeta.port}`}
              />
            </label>

            <label>
              E-mail ({smtpPurpose === 'billing' ? 'Cobranças' : 'NF / Geral'}) — login SMTP
              <input
                type="email"
                required
                maxLength={150}
                autoComplete="off"
                placeholder={
                  smtpPurpose === 'billing'
                    ? 'cobranca@suaempresa.com.br'
                    : 'fiscal@suaempresa.com.br'
                }
                value={smtpUser}
                onChange={(e) => setSmtpUser(e.target.value)}
              />
            </label>

            <label>
              {selectedSmtpMeta.requiresAppPassword
                ? 'Senha de Aplicativo (App Password)'
                : 'Senha SMTP / Senha de Aplicativo'}
              <input
                type="password"
                required
                minLength={4}
                maxLength={200}
                autoComplete="new-password"
                placeholder={
                  (smtpPurpose === 'billing'
                    ? activeCompany.billingSmtpConfigured
                    : activeCompany.smtpConfigured)
                    ? '•••••••• (informe para substituir)'
                    : 'Informe a senha SMTP'
                }
                value={smtpPassword}
                onChange={(e) => setSmtpPassword(e.target.value)}
              />
            </label>

            <label>
              Sua senha atual no PFM (confirmação)
              <input
                type="password"
                required
                maxLength={128}
                autoComplete="current-password"
                placeholder="Confirme sua senha de acesso"
                value={smtpCurrentPassword}
                onChange={(e) => setSmtpCurrentPassword(e.target.value)}
              />
            </label>
          </div>

          {selectedSmtpMeta.requiresAppPassword && (
            <p className="company-mgmt-smtp-warn">
              <strong>Atenção ({selectedSmtpMeta.label}):</strong> provedores corporativos modernos bloqueiam senha comum de login. Ative a verificação em 2 etapas no provedor e gere uma <strong>Senha de Aplicativo</strong> exclusiva para envio SMTP.
            </p>
          )}

          <p className="company-mgmt-nf-security-note">
            <strong>Conformidade LGPD &amp; Segurança:</strong> a senha informada é cifrada com AES-256-GCM (chave fora do banco), nunca é exibida novamente nem exportada, e é usada <strong>exclusivamente</strong> para disparos de saída de cobrança/NF desta unidade (sem leitura de caixa de entrada). Você pode revogar e apagar a credencial a qualquer momento.
          </p>

          <label className="company-mgmt-smtp-consent">
            <input
              type="checkbox"
              checked={smtpConsentAccepted}
              onChange={(e) => setSmtpConsentAccepted(e.target.checked)}
            />
            <span>
              Declaro que a conta informada é dedicada para cobrança/NF (ou usa Senha de Aplicativo), pertence à empresa e autorizo seu uso estrito para envio automatizado conforme a Política de Privacidade e Termos LGPD.
            </span>
          </label>

          <div className="company-mgmt-nf-actions">
            {(smtpPurpose === 'billing'
              ? activeCompany.billingSmtpConfigured
              : activeCompany.smtpConfigured) && (
              <>
                <button
                  type="button"
                  className="management-secondary"
                  disabled={isTestingSmtp || isSavingSmtp}
                  onClick={() => void handleTestCompanySmtp()}
                >
                  {isTestingSmtp ? 'Testando conexão...' : 'Testar conexão SMTP'}
                </button>
                <button
                  type="button"
                  className="management-danger"
                  disabled={isSavingSmtp || isTestingSmtp}
                  onClick={() => void handleRemoveCompanySmtp()}
                >
                  {smtpPurpose === 'billing'
                    ? 'Remover SMTP de Cobranças'
                    : 'Remover SMTP Padrão (NF)'}
                </button>
              </>
            )}
            <button
              type="submit"
              className="management-primary"
              disabled={isSavingSmtp || isTestingSmtp}
            >
              {isSavingSmtp
                ? 'Salvando...'
                : (smtpPurpose === 'billing'
                    ? activeCompany.billingSmtpConfigured
                    : activeCompany.smtpConfigured)
                  ? smtpPurpose === 'billing'
                    ? 'Atualizar SMTP de Cobranças'
                    : 'Atualizar SMTP Padrão'
                  : smtpPurpose === 'billing'
                    ? 'Salvar SMTP de Cobranças'
                    : 'Salvar Credenciais SMTP'}
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="management-loading">Carregando estrutura da empresa...</div>
      ) : subTab === 'branches' ? (
        <div className="company-mgmt-card">
          {motherCompany && (
            <div className="company-mgmt-mother-banner">
              <div>
                <span className="platform-mother-badge">Matriz Principal</span>
                <h3>{motherCompany.tradeName}</h3>
                <p>{motherCompany.registeredCompanyName} · CNPJ: {formatCnpjDisplay(motherCompany.cnpj)}</p>
              </div>
              <span className={`management-status ${motherCompany.active ? 'is-active' : 'is-inactive'}`}>
                {motherCompany.active ? 'Ativa' : 'Inativa'}
              </span>
            </div>
          )}

          {!branches.length ? (
            <div className="management-empty">
              Nenhuma filial cadastrada até o momento. Clique em <strong>+ Nova Filial</strong> para adicionar uma unidade.
            </div>
          ) : (
            <div className="management-table-scroll">
              <table className="dashboard-table">
                <thead>
                  <tr>
                    <th>Nome Fantasia</th>
                    <th>Razão Social</th>
                    <th>CNPJ</th>
                    <th>Status</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {branches.map((branch) => (
                    <tr key={branch.id}>
                      <td><strong>{branch.tradeName}</strong></td>
                      <td>{branch.registeredCompanyName}</td>
                      <td>{formatCnpjDisplay(branch.cnpj)}</td>
                      <td>
                        <span className={`management-status ${branch.active ? 'is-active' : 'is-inactive'}`}>
                          {branch.active ? 'Ativa' : 'Inativa'}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="management-secondary company-mgmt-action-btn"
                          onClick={() => void handleToggleBranchActive(branch)}
                        >
                          {branch.active ? 'Desativar' : 'Reativar'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="company-mgmt-card">
          {!users.length ? (
            <div className="management-empty">
              Nenhuma conta cadastrada para esta empresa além da conta raiz.
            </div>
          ) : (
            <div className="management-table-scroll">
              <table className="dashboard-table">
                <thead>
                  <tr>
                    <th>Usuário</th>
                    <th>Nome</th>
                    <th>E-mail</th>
                    <th>Perfil</th>
                    <th>Unidade</th>
                    <th>Status</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td><strong>{u.username}</strong></td>
                      <td>{u.name} {u.surname}</td>
                      <td>{u.email || 'Sem e-mail'}</td>
                      <td>{roleLabels[u.roleName] || u.roleName}</td>
                      <td>{u.companyName || 'Matriz'}</td>
                      <td>
                        <span className={`management-status ${u.active ? 'is-active' : 'is-inactive'}`}>
                          {u.active ? 'Ativo' : 'Inativo'}
                        </span>
                      </td>
                      <td>
                        <div className="company-mgmt-row-actions">
                          <button
                            type="button"
                            className="management-secondary company-mgmt-action-btn"
                            onClick={() => openEditUser(u)}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className="management-secondary company-mgmt-action-btn"
                            onClick={() => void handleToggleUserActive(u)}
                          >
                            {u.active ? 'Desativar' : 'Reativar'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal: Nova Filial */}
      {isBranchModalOpen && (
        <div className="branch-modal-backdrop" onClick={() => setIsBranchModalOpen(false)}>
          <div className="branch-modal" onClick={(e) => e.stopPropagation()}>
            <div className="branch-modal-header">
              <h3>Cadastrar Nova Filial</h3>
              <button
                type="button"
                className="branch-modal-close"
                onClick={() => setIsBranchModalOpen(false)}
                aria-label="Fechar"
              >
                ×
              </button>
            </div>

            <form className="branch-form" onSubmit={handleCreateBranch}>
              <label>
                Razão Social *
                <input name="registeredCompanyName" required placeholder="Ex.: Filial Norte LTDA" />
              </label>
              <label>
                Nome Fantasia *
                <input name="tradeName" required placeholder="Ex.: Filial Norte" />
              </label>
              <label>
                CNPJ *
                <input autoComplete="off" inputMode="numeric" name="cnpj" required maxLength={18} onChange={(event) => applyMaskedInput(event.currentTarget, formatCnpjInput)} placeholder="00.000.000/0000-00" />
              </label>
              <label>
                E-mail (Opcional)
                <input name="email" type="email" placeholder="unidade@empresa.com" />
              </label>
              <label>
                Telefone (Opcional)
                <input name="phone" placeholder="(11) 99999-9999" />
              </label>

              <div className="branch-form-actions">
                <button
                  type="button"
                  className="management-secondary"
                  onClick={() => setIsBranchModalOpen(false)}
                  disabled={isSavingBranch}
                >
                  Cancelar
                </button>
                <button type="submit" className="management-primary" disabled={isSavingBranch}>
                  {isSavingBranch ? 'Salvando...' : 'Cadastrar Filial'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Criar / Editar Usuário */}
      {isUserModalOpen && (
        <div className="branch-modal-backdrop" onClick={() => setIsUserModalOpen(false)}>
          <div className="branch-modal" onClick={(e) => e.stopPropagation()}>
            <div className="branch-modal-header">
              <h3>{editingUser ? `Editar ${editingUser.username}` : 'Novo Usuário da Empresa'}</h3>
              <button
                type="button"
                className="branch-modal-close"
                onClick={() => setIsUserModalOpen(false)}
                aria-label="Fechar"
              >
                ×
              </button>
            </div>

            <form className="branch-form" onSubmit={handleSubmitUser}>
              <label>
                Nome *
                <input name="name" required defaultValue={editingUser?.name ?? ''} />
              </label>
              <label>
                Sobrenome *
                <input name="surname" required defaultValue={editingUser?.surname ?? ''} />
              </label>
              <label>
                E-mail *
                <input
                  name="email"
                  type="email"
                  required={!editingUser}
                  defaultValue={editingUser?.email ?? ''}
                  placeholder="usuario@empresa.com"
                />
              </label>
              {!editingUser && (
                <label>
                  CPF (11 dígitos) *
                  <input autoComplete="off" inputMode="numeric" name="cpf" required maxLength={14} onChange={(event) => applyMaskedInput(event.currentTarget, formatCpfInput)} placeholder="000.000.000-00" />
                </label>
              )}
              <label>
                Perfil de Acesso *
                <select
                  value={userRoleInput}
                  onChange={(e) => setUserRoleInput(e.target.value as CompanyRoleOption)}
                >
                  <option value="company_admin">Administrador da Empresa</option>
                  <option value="manager">Gerente Operacional</option>
                  <option value="finance">Financeiro</option>
                  <option value="observer">Observador (Somente Leitura)</option>
                  <option value="colaborator">Colaborador (Campo / Restrito)</option>
                </select>
              </label>
              <label>
                Unidade Principal *
                <select
                  value={userCompanyInput}
                  onChange={(e) => setUserCompanyInput(e.target.value)}
                >
                  {allCompanyOptions.map((comp) => (
                    <option key={comp.id} value={comp.id}>
                      {comp.tradeName} {!comp.motherId ? '(Matriz)' : '(Filial)'}
                    </option>
                  ))}
                </select>
              </label>
              {!editingUser && (
                <label>
                  Usuário (Opcional — gerado automaticamente se vazio)
                  <input
                    name="username"
                    placeholder={userRoleInput === 'company_admin' ? adminUsernameHint : 'nome.sobrenome'}
                  />
                </label>
              )}
              <label>
                {editingUser ? 'Nova Senha (deixe em branco para manter)' : 'Senha Provisória *'}
                <input
                  autoComplete="new-password"
                  name="password"
                  type="password"
                  required={!editingUser}
                  minLength={8}
                  maxLength={128}
                  placeholder={editingUser ? 'Opcional (mín. 8 caracteres)' : 'Mínimo 8 caracteres'}
                />
              </label>

              <div className="branch-form-actions">
                <button
                  type="button"
                  className="management-secondary"
                  onClick={() => setIsUserModalOpen(false)}
                  disabled={isSavingUser}
                >
                  Cancelar
                </button>
                <button type="submit" className="management-primary" disabled={isSavingUser}>
                  {isSavingUser ? 'Salvando...' : editingUser ? 'Salvar Alterações' : 'Criar Conta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
