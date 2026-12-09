import { useEffect, useRef, useState, type FormEvent } from 'react'
import { notifyError, notifySuccess } from './services/toast'
import {
  getMyCompanies,
  createBranch,
  createPersonalWorkspace,
  type Company,
  type CompaniesMeResponse,
} from './services/companies'
import {
  getSelectedCompanyId,
  getViewScope,
  setTenantContext,
} from './services/api'
import {
  applyMaskedInput,
  formatCnpjDisplay,
  formatCnpjInput,
  formatCpfDisplay,
} from './utils/documentFormat'
import './CompanySelector.css'

type CompanySelectorProps = {
  token: string
  role?: string
  refreshKey?: number
  onTenantChanged: () => void
  onAccountTypeChange?: (accountType: 'business' | 'personal') => void
  onAllowManualCodesChange?: (allow: boolean) => void
  onOpenWorkspacePicker?: () => void
  onLogout: () => void
}

const setModalError = (msg: string) => {
  if (msg) notifyError(msg)
}
const setModalSuccess = (msg: string) => {
  if (msg) notifySuccess(msg)
}

export function CompanySelector({
  token,
  role = '',
  refreshKey = 0,
  onTenantChanged,
  onAccountTypeChange,
  onAllowManualCodesChange,
  onOpenWorkspacePicker,
  onLogout,
}: CompanySelectorProps) {
  const [data, setData] = useState<CompaniesMeResponse | null>(null)
  const [loadError, setLoadError] = useState('')
  const [retryCount, setRetryCount] = useState(0)
  const [isOpen, setIsOpen] = useState(false)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isPersonalModalOpen, setIsPersonalModalOpen] = useState(false)
  const [personalTradeName, setPersonalTradeName] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const branchCloseTimerRef = useRef<number | null>(null)
  const onTenantChangedRef = useRef(onTenantChanged)
  const onAccountTypeChangeRef = useRef(onAccountTypeChange)
  const onAllowManualCodesChangeRef = useRef(onAllowManualCodesChange)

  useEffect(() => {
    onTenantChangedRef.current = onTenantChanged
  }, [onTenantChanged])

  useEffect(() => {
    onAccountTypeChangeRef.current = onAccountTypeChange
  }, [onAccountTypeChange])

  useEffect(() => {
    onAllowManualCodesChangeRef.current = onAllowManualCodesChange
  }, [onAllowManualCodesChange])

  const selectedCompanyId = getSelectedCompanyId()
  const viewScope = getViewScope()

  // Fechar dropdown ao clicar fora
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Limpar timer ao desmontar
  useEffect(() => {
    return () => {
      if (branchCloseTimerRef.current !== null) {
        window.clearTimeout(branchCloseTimerRef.current)
      }
    }
  }, [])

  // Carregar empresas acessíveis
  useEffect(() => {
    let active = true

    async function loadCompanies() {
      try {
        const response = await getMyCompanies(token)
        if (!active) return
        setLoadError('')
        setData(response)

        // Se ainda não houver empresa selecionada válida no localStorage, inicializa com a ativa do backend
        const storedCompanyId = getSelectedCompanyId()
        const matchedCompany = response.companies.find((c) => c.id === storedCompanyId)
        const activeCompany = matchedCompany || response.companies[0]
        const resolvedAccountType: 'business' | 'personal' =
          activeCompany?.accountType === 'personal' ? 'personal' : 'business'
        onAccountTypeChangeRef.current?.(resolvedAccountType)
        onAllowManualCodesChangeRef.current?.(Boolean(activeCompany?.allowManualFinanceCodes))
        if (!matchedCompany && response.activeCompanyId) {
          setTenantContext(response.activeCompanyId, 'single')
          onTenantChangedRef.current()
        } else if (resolvedAccountType === 'personal' && getViewScope() === 'consolidated' && activeCompany) {
          setTenantContext(activeCompany.id, 'single')
        }
      } catch (err) {
        if (!active) return
        if (err instanceof Error && 'status' in err && err.status === 401) {
          onLogout()
          return
        }
        const message = err instanceof Error ? err.message : 'Não foi possível carregar suas unidades.'
        setLoadError(message)
        notifyError(message)
      }
    }

    void loadCompanies()
    return () => {
      active = false
    }
  }, [token, onLogout, refreshKey, retryCount])

  const businessMotherCompany = data?.companies.find((c) => !c.motherId && c.accountType !== 'personal')
  const motherCompany = businessMotherCompany || data?.companies[0]
  const currentSelectedCompany = data?.companies.find((c) => c.id === selectedCompanyId) || motherCompany
  const isPersonalAccount = currentSelectedCompany?.accountType === 'personal'
  const hasPersonalAccount = Boolean(data?.companies.some((c) => c.accountType === 'personal'))
  const hasBusinessBranches = Boolean(data?.companies.some((c) => c.accountType !== 'personal' && Boolean(c.motherId)))
  const isMotherUser =
    Boolean(businessMotherCompany) &&
    Boolean(data?.isMother) &&
    role !== 'colaborator' &&
    !isPersonalAccount &&
    hasBusinessBranches
  const canCreateBranch = role === 'company_admin' && Boolean(businessMotherCompany) && !isPersonalAccount

  // Nome exibido no botão do seletor
  let currentLabel = loadError && !data ? 'Falha ao carregar · Tentar novamente' : 'Carregando unidades...'
  let currentIcon = loadError && !data ? '⚠' : '🏢'

  if (viewScope === 'consolidated' && !isPersonalAccount) {
    currentLabel = 'Todas as Unidades (Consolidado)'
    currentIcon = '🌐'
  } else if (data) {
    if (currentSelectedCompany) {
      currentLabel = currentSelectedCompany.tradeName || currentSelectedCompany.registeredCompanyName
      currentIcon =
        currentSelectedCompany.accountType === 'personal'
          ? '👤'
          : currentSelectedCompany.motherId
            ? '📍'
            : '🏢'
    }
  }

  function handleSelectConsolidated() {
    if (!businessMotherCompany) return
    setTenantContext(businessMotherCompany.id, 'consolidated')
    onAccountTypeChangeRef.current?.('business')
    onAllowManualCodesChangeRef.current?.(Boolean(businessMotherCompany.allowManualFinanceCodes))
    setIsOpen(false)
    onTenantChanged()
  }

  function handleSelectCompany(company: Company) {
    setTenantContext(company.id, 'single')
    onAccountTypeChangeRef.current?.(company.accountType === 'personal' ? 'personal' : 'business')
    onAllowManualCodesChangeRef.current?.(Boolean(company.allowManualFinanceCodes))
    setIsOpen(false)
    onTenantChanged()
  }

  async function handleCreatePersonal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsSaving(true)
    try {
      const trimmed = personalTradeName.trim()
      const response = await createPersonalWorkspace(token, trimmed ? { tradeName: trimmed } : {})
      setModalSuccess(response.message)
      const updated = await getMyCompanies(token)
      setData(updated)
      setTenantContext(response.company.id, 'single')
      onAccountTypeChangeRef.current?.('personal')
      onAllowManualCodesChangeRef.current?.(Boolean(response.company.allowManualFinanceCodes))
      setPersonalTradeName('')
      setIsPersonalModalOpen(false)
      onTenantChanged()
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Erro ao criar conta pessoal.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleCreateBranch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!motherCompany) return
    setIsSaving(true)
    setModalError('')
    setModalSuccess('')

    const formData = new FormData(event.currentTarget)
    const payload = {
      registeredCompanyName: String(formData.get('registeredCompanyName') ?? '').trim(),
      tradeName: String(formData.get('tradeName') ?? '').trim(),
      cnpj: String(formData.get('cnpj') ?? '').trim(),
      email: String(formData.get('email') ?? '').trim() || undefined,
      phone: String(formData.get('phone') ?? '').trim() || undefined,
    }

    try {
      const response = await createBranch(token, motherCompany.id, payload)
      setModalSuccess(`Filial "${response.company.tradeName}" cadastrada com sucesso!`)
      // Recarrega a lista de empresas
      const updated = await getMyCompanies(token)
      setData(updated)
      onTenantChanged()
      if (branchCloseTimerRef.current !== null) {
        window.clearTimeout(branchCloseTimerRef.current)
      }
      branchCloseTimerRef.current = window.setTimeout(() => {
        setIsModalOpen(false)
        setModalSuccess('')
        branchCloseTimerRef.current = null
      }, 1500)
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Erro ao cadastrar filial.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="company-selector-container" ref={menuRef}>
      <button
        type="button"
        className="company-selector-btn"
        onClick={() => {
          if (loadError && !data) {
            setLoadError('')
            setRetryCount((v) => v + 1)
            return
          }
          setIsOpen((prev) => !prev)
        }}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        title={loadError && !data ? 'Tentar carregar unidades novamente' : 'Alternar unidade ou filial'}
      >
        <span className="company-selector-icon">{currentIcon}</span>
        <span>{currentLabel}</span>
        <span className={`company-selector-arrow ${isOpen ? 'is-open' : ''}`}>▼</span>
      </button>

      {isOpen && data && (
        <>
          <div
            aria-hidden="true"
            className="company-dropdown-backdrop"
            onClick={() => setIsOpen(false)}
          />
          <div className="company-dropdown-menu" role="listbox">
          <div className="company-dropdown-header">
            {isPersonalAccount ? 'Conta Pessoal' : 'Escopo de Operação'}
          </div>

          <div className="company-dropdown-list">
            {isMotherUser && (
              <button
                type="button"
                className={`company-dropdown-item ${viewScope === 'consolidated' ? 'is-selected' : ''}`}
                onClick={handleSelectConsolidated}
              >
                <div className="company-dropdown-item-info">
                  <span className="company-dropdown-item-title">
                    <span>🌐</span> Todas as Unidades
                  </span>
                  <span className="company-dropdown-item-cnpj">Visão consolidada (Matriz + Filiais)</span>
                </div>
                {viewScope === 'consolidated' && <span>✓</span>}
              </button>
            )}

            {data.companies.map((company) => {
              const isSelected = viewScope === 'single' && selectedCompanyId === company.id
              const isPersonal = company.accountType === 'personal'
              const isMother = !company.motherId
              return (
                <button
                  key={company.id}
                  type="button"
                  className={`company-dropdown-item ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => handleSelectCompany(company)}
                >
                  <div className="company-dropdown-item-info">
                    <span className="company-dropdown-item-title">
                      <span>{isPersonal ? '👤' : isMother ? '🏢' : '📍'}</span>
                      {company.tradeName || company.registeredCompanyName}
                    </span>
                    {company.cnpj && (
                      <span className="company-dropdown-item-cnpj">
                        {isPersonal
                          ? `CPF: ${formatCpfDisplay(company.cnpj)} (Uso Pessoal)`
                          : `CNPJ: ${formatCnpjDisplay(company.cnpj)} ${isMother ? '(Matriz)' : '(Filial)'}`}
                      </span>
                    )}
                  </div>
                  {isSelected && <span>✓</span>}
                </button>
              )
            })}
          </div>

          {canCreateBranch && (
            <>
              <div className="company-dropdown-divider" />
              <button
                type="button"
                className="company-dropdown-action"
                onClick={() => {
                  setIsOpen(false)
                  setModalError('')
                  setModalSuccess('')
                  if (branchCloseTimerRef.current !== null) {
                    window.clearTimeout(branchCloseTimerRef.current)
                    branchCloseTimerRef.current = null
                  }
                  setIsModalOpen(true)
                }}
              >
                <span>➕</span> Cadastrar Nova Filial
              </button>
            </>
          )}

          {!hasPersonalAccount && role !== 'administrator' && (
            <>
              <div className="company-dropdown-divider" />
              <button
                type="button"
                className="company-dropdown-action"
                onClick={() => {
                  setIsOpen(false)
                  setIsPersonalModalOpen(true)
                }}
              >
                <span>👤</span> Criar Conta Pessoal (CPF)
              </button>
            </>
          )}

          {(data.companies.length > 1 && onOpenWorkspacePicker) && (
            <>
              <div className="company-dropdown-divider" />
              <button
                type="button"
                className="company-dropdown-action"
                onClick={() => {
                  setIsOpen(false)
                  onOpenWorkspacePicker()
                }}
              >
                <span>⇄</span> Tela de seleção de espaços
              </button>
            </>
          )}
        </div>
        </>
      )}

      {/* Modal de Criação de Conta Pessoal (CPF) */}
      {isPersonalModalOpen && (
        <div className="branch-modal-backdrop" onClick={() => setIsPersonalModalOpen(false)}>
          <div className="branch-modal" onClick={(e) => e.stopPropagation()}>
            <div className="branch-modal-header">
              <h3>Criar Espaço Pessoal (CPF)</h3>
              <button
                type="button"
                className="branch-modal-close"
                onClick={() => setIsPersonalModalOpen(false)}
                aria-label="Fechar"
              >
                ×
              </button>
            </div>

            <form className="branch-form" onSubmit={handleCreatePersonal}>
              <p style={{ margin: '0 0 8px', fontSize: 13, color: 'var(--muted)' }}>
                Este espaço usa o seu CPF e fica totalmente separado da empresa (apenas Financeiro, Serviços, Clientes e Privacidade).
              </p>
              <label>
                Apelido do Espaço Pessoal (Opcional)
                <input
                  maxLength={200}
                  minLength={2}
                  onChange={(e) => setPersonalTradeName(e.target.value)}
                  placeholder="Ex.: Minhas Finanças Pessoais"
                  value={personalTradeName}
                />
              </label>

              <div className="branch-form-actions">
                <button
                  type="button"
                  className="management-secondary"
                  onClick={() => setIsPersonalModalOpen(false)}
                  disabled={isSaving}
                >
                  Cancelar
                </button>
                <button type="submit" className="management-primary" disabled={isSaving}>
                  {isSaving ? 'Criando...' : 'Criar e Entrar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Cadastro de Filial */}
      {isModalOpen && (
        <div className="branch-modal-backdrop" onClick={() => setIsModalOpen(false)}>
          <div className="branch-modal" onClick={(e) => e.stopPropagation()}>
            <div className="branch-modal-header">
              <h3>Cadastrar Nova Filial</h3>
              <button
                type="button"
                className="branch-modal-close"
                onClick={() => setIsModalOpen(false)}
                aria-label="Fechar"
              >
                ×
              </button>
            </div>

            <form className="branch-form" onSubmit={handleCreateBranch}>
              <label>
                Razão Social da Filial
                <input name="registeredCompanyName" required placeholder="Ex: Filial Rio de Janeiro LTDA" />
              </label>

              <label>
                Nome Fantasia
                <input name="tradeName" required placeholder="Ex: Filial RJ" />
              </label>

              <label>
                CNPJ
                <input autoComplete="off" inputMode="numeric" name="cnpj" required maxLength={18} onChange={(event) => applyMaskedInput(event.currentTarget, formatCnpjInput)} placeholder="00.000.000/0000-00" />
              </label>

              <label>
                E-mail (Opcional)
                <input name="email" type="email" placeholder="financeiro.rj@empresa.com" />
              </label>

              <label>
                Telefone (Opcional)
                <input name="phone" placeholder="(21) 99999-9999" />
              </label>

              <div className="branch-form-actions">
                <button
                  type="button"
                  className="management-secondary"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSaving}
                >
                  Cancelar
                </button>
                <button type="submit" className="management-primary" disabled={isSaving}>
                  {isSaving ? 'Cadastrando...' : 'Cadastrar Filial'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
