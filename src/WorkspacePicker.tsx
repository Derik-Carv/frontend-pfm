import { useState, type FormEvent } from 'react'
import { createPersonalWorkspace, type Company } from './services/companies'
import { notifyError, notifySuccess } from './services/toast'
import { APP_VERSION_LABEL } from './version'
import { formatCnpjDisplay, formatCpfDisplay } from './utils/documentFormat'
import './WorkspacePicker.css'

type WorkspacePickerProps = {
  token: string
  companies: Company[]
  isMother: boolean
  role: string
  theme: 'dark' | 'light'
  loadError?: string
  onThemeChange: (theme: 'dark' | 'light') => void
  onSelect: (companyId: string, scope: 'single' | 'consolidated') => void
  onPersonalCreated: (company: Company) => void
  onRetry?: () => void
  onLogout: () => void
}

export function WorkspacePicker({
  token,
  companies,
  isMother,
  role,
  theme,
  loadError,
  onThemeChange,
  onSelect,
  onPersonalCreated,
  onRetry,
  onLogout,
}: WorkspacePickerProps) {
  const [isCreatingPersonal, setIsCreatingPersonal] = useState(false)
  const [personalTradeName, setPersonalTradeName] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const personalCompanies = companies.filter((c) => c.accountType === 'personal')
  const businessCompanies = companies.filter((c) => c.accountType !== 'personal')
  const businessMother = businessCompanies.find((c) => !c.motherId) || businessCompanies[0]
  const hasBranches = businessCompanies.some((c) => Boolean(c.motherId))
  const canConsolidated = isMother && Boolean(businessMother) && hasBranches
  const hasPersonal = personalCompanies.length > 0

  async function handleCreatePersonal(event: FormEvent) {
    event.preventDefault()
    setIsSaving(true)
    try {
      const trimmed = personalTradeName.trim()
      const res = await createPersonalWorkspace(
        token,
        trimmed ? { tradeName: trimmed } : {},
      )
      notifySuccess(res.message)
      onPersonalCreated(res.company)
    } catch (err) {
      notifyError(
        err instanceof Error
          ? err.message
          : 'Não foi possível criar a conta pessoal.',
      )
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <main className="workspace-picker-shell">
      <div className="workspace-picker-topbar">
        <div className="workspace-picker-brand">
          <span className="dashboard-monogram" aria-hidden="true">P</span>
          <span>PFM <i>/</i> <strong>Seleção de Espaço</strong></span>
        </div>
        <div className="workspace-picker-top-actions">
          <div className="dashboard-theme-control" role="group" aria-label="Tema da tela">
            <button aria-pressed={theme === 'light'} onClick={() => onThemeChange('light')} type="button">Claro</button>
            <button aria-pressed={theme === 'dark'} onClick={() => onThemeChange('dark')} type="button">Escuro</button>
          </div>
          <button className="dashboard-logout" onClick={onLogout} type="button">
            Sair <span aria-hidden="true">↗</span>
          </button>
        </div>
      </div>

      <section className="workspace-picker-card" aria-labelledby="workspace-picker-title">
        <p className="eyebrow">AMBIENTES DISPONÍVEIS</p>
        <h1 id="workspace-picker-title">Por qual empresa ou espaço você deseja entrar?</h1>
        <p className="workspace-picker-subtitle">
          Cada espaço mantém dados financeiros, clientes, serviços e permissões completamente separados.
        </p>

        {loadError && (
          <div className="api-error-banner" role="alert">
            <div className="api-error-banner-body">
              <strong>Falha ao carregar seus espaços</strong>
              <span>{loadError}</span>
            </div>
            {onRetry && (
              <button className="api-error-retry" onClick={onRetry} type="button">
                Tentar novamente
              </button>
            )}
          </div>
        )}

        <div className="workspace-cards-grid">
          {canConsolidated && businessMother && (
            <button
              type="button"
              className="workspace-option-card is-highlight"
              onClick={() => onSelect(businessMother.id, 'consolidated')}
            >
              <span className="workspace-option-icon" aria-hidden="true">🌐</span>
              <div className="workspace-option-body">
                <div className="workspace-option-head">
                  <strong>Todas as Unidades (Consolidado)</strong>
                  <span className="workspace-badge is-business">Matriz + Filiais</span>
                </div>
                <span className="workspace-option-meta">
                  Visão consolidada do grupo {businessMother.tradeName || businessMother.registeredCompanyName}
                </span>
              </div>
              <span className="workspace-option-arrow" aria-hidden="true">→</span>
            </button>
          )}

          {businessCompanies.map((company) => {
            const isMotherCompany = !company.motherId
            return (
              <button
                key={company.id}
                type="button"
                className="workspace-option-card"
                onClick={() => onSelect(company.id, 'single')}
              >
                <span className="workspace-option-icon" aria-hidden="true">
                  {isMotherCompany ? '🏢' : '📍'}
                </span>
                <div className="workspace-option-body">
                  <div className="workspace-option-head">
                    <strong>{company.tradeName || company.registeredCompanyName}</strong>
                    <span className="workspace-badge is-business">
                      {isMotherCompany ? 'Empresa · Matriz' : 'Empresa · Filial'}
                    </span>
                  </div>
                  <span className="workspace-option-meta">
                    {company.registeredCompanyName}
                    {company.cnpj ? ` · CNPJ: ${formatCnpjDisplay(company.cnpj)}` : ''}
                  </span>
                </div>
                <span className="workspace-option-arrow" aria-hidden="true">→</span>
              </button>
            )
          })}

          {personalCompanies.map((company) => (
            <button
              key={company.id}
              type="button"
              className="workspace-option-card is-personal"
              onClick={() => onSelect(company.id, 'single')}
            >
              <span className="workspace-option-icon" aria-hidden="true">👤</span>
              <div className="workspace-option-body">
                <div className="workspace-option-head">
                  <strong>{company.tradeName || company.registeredCompanyName}</strong>
                  <span className="workspace-badge is-personal">Uso Pessoal (CPF)</span>
                </div>
                <span className="workspace-option-meta">
                  Finanças pessoais &amp; negócios informais
                  {company.cnpj ? ` · CPF: ${formatCpfDisplay(company.cnpj)}` : ''}
                </span>
              </div>
              <span className="workspace-option-arrow" aria-hidden="true">→</span>
            </button>
          ))}
        </div>

        {!hasPersonal && role !== 'administrator' && (
          <div className="workspace-create-personal">
            {!isCreatingPersonal ? (
              <button
                type="button"
                className="workspace-create-trigger"
                onClick={() => setIsCreatingPersonal(true)}
              >
                <span>👤</span>
                <div>
                  <strong>Criar meu Espaço Pessoal (CPF)</strong>
                  <small>Controle seus gastos pessoais e serviços informais com seu CPF, isolado da empresa.</small>
                </div>
                <span aria-hidden="true">+</span>
              </button>
            ) : (
              <form className="workspace-create-form" onSubmit={(e) => void handleCreatePersonal(e)}>
                <label>
                  Apelido do Espaço Pessoal (opcional)
                  <input
                    maxLength={200}
                    minLength={2}
                    onChange={(e) => setPersonalTradeName(e.target.value)}
                    placeholder="Ex.: Minhas Finanças ou deixe em branco"
                    value={personalTradeName}
                  />
                </label>
                <div className="workspace-create-actions">
                  <button
                    className="fin-btn"
                    disabled={isSaving}
                    onClick={() => setIsCreatingPersonal(false)}
                    type="button"
                  >
                    Cancelar
                  </button>
                  <button className="fin-btn is-primary" disabled={isSaving} type="submit">
                    {isSaving ? 'Criando espaço...' : 'Criar e Entrar'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </section>

      <footer className="workspace-picker-footer">
        <span>© 2026 PFM · {APP_VERSION_LABEL}</span>
      </footer>
    </main>
  )
}
