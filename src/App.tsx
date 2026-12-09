import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  apiRequest,
  clearTenantContext,
  getSelectedCompanyId,
  setTenantContext,
  UNAUTHORIZED_EVENT,
} from './services/api'
import { getMyCompanies, type Company } from './services/companies'
import { acceptLegalDocuments, getPrivacyMe, getPublicLegalMetadata } from './services/privacy'
import { clearToasts, notifyError, notifySuccess, notifyWarning } from './services/toast'
import type { LegalDocKind } from './LegalDocumentsModal'
import { WorkspacePicker } from './WorkspacePicker'
import { APP_VERSION_LABEL } from './version'
import {
  applyMaskedInput,
  formatCnpjInitial,
  formatCnpjInput,
  formatCpfInitial,
  formatCpfInput,
} from './utils/documentFormat'
import './App.css'

const PlatformPresentation = lazy(() => import('./PlatformPresentation'))
const Dashboard = lazy(() => import('./Dashboard'))
const LegalDocumentsModal = lazy(() =>
  import('./LegalDocumentsModal').then((module) => ({ default: module.LegalDocumentsModal })),
)

function decodeJwtPayload(jwtToken: string): { role: string; exp: number | null } {
  try {
    const parts = jwtToken.split('.')
    if (parts.length !== 3 || !parts[1]) return { role: '', exp: null }
    const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    const decoded = new TextDecoder().decode(bytes)
    const payload = JSON.parse(decoded)
    return {
      role: typeof payload.role === 'string' ? payload.role : '',
      exp: typeof payload.exp === 'number' && Number.isFinite(payload.exp) ? payload.exp : null,
    }
  } catch {
    return { role: '', exp: null }
  }
}

function decodeJwtRole(jwtToken: string): string {
  return decodeJwtPayload(jwtToken).role
}

function isJwtExpired(jwtToken: string, skewMs = 5_000): boolean {
  const { exp } = decodeJwtPayload(jwtToken)
  if (exp === null) return true
  return exp * 1000 - skewMs <= Date.now()
}

type Screen = 'login' | 'register' | 'forgot' | 'presentation'
type Theme = 'dark' | 'light'

type CompanyRequestDraft = {
  accountType: 'business' | 'personal'
  registeredCompanyName?: string
  tradeName?: string
  cnpj?: string
  phone?: string
  adminName: string
  adminSurname: string
  adminEmail: string
  adminCpf: string
  adminPassword: string
  acceptedTerms: true
  acceptedPrivacy: true
}

type CompanyRequestResponse = {
  message: string
  autoApproved?: boolean
  username?: string
  request: {
    id: string
    accountType?: 'business' | 'personal'
    tradeName: string
    adminEmail: string
    status: string
  }
}

function App() {
  const [theme, setTheme] = useState<Theme>(() =>
    localStorage.getItem('theme') === 'light' ? 'light' : 'dark',
  )
  const [screen, setScreen] = useState<Screen>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.toLowerCase()
      const search = window.location.search.toLowerCase()
      if (hash === '#apresentacao' || search.includes('apresentacao')) {
        return 'presentation'
      }
    }
    return 'login'
  })
  const [username, setUsername] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [token, setToken] = useState(() => {
    const stored = localStorage.getItem('token')
    if (!stored) return null
    if (isJwtExpired(stored)) {
      clearTenantContext()
      localStorage.removeItem('token')
      localStorage.removeItem('passwordChangeRequired')
      localStorage.removeItem('legalAcceptanceRequired')
      return null
    }
    return stored
  })
  const [passwordChangeRequired, setPasswordChangeRequired] = useState(() => localStorage.getItem('passwordChangeRequired') === 'true')
  const [legalAcceptanceRequired, setLegalAcceptanceRequired] = useState(() => localStorage.getItem('legalAcceptanceRequired') === 'true')
  const [sessionGateState, setSessionGateState] = useState<'idle' | 'verifying' | 'ready' | 'error'>(() =>
    token ? 'verifying' : 'idle',
  )
  const [sessionGateError, setSessionGateError] = useState('')
  const [sessionGateRetryKey, setSessionGateRetryKey] = useState(0)
  const [legalModalDoc, setLegalModalDoc] = useState<LegalDocKind | null>(null)
  const [legalAgreeChecked, setLegalAgreeChecked] = useState(false)
  const [dpoEmail, setDpoEmail] = useState('')
  const [selectedCompanyIdState, setSelectedCompanyIdState] = useState<string | null>(() => getSelectedCompanyId())
  const [workspaceCompanies, setWorkspaceCompanies] = useState<Company[] | null>(null)
  const [workspaceMother, setWorkspaceMother] = useState(false)
  const [workspaceLoadError, setWorkspaceLoadError] = useState('')
  const [workspaceRetryKey, setWorkspaceRetryKey] = useState(0)

  useEffect(() => {
    let active = true
    void getPublicLegalMetadata()
      .then((meta) => {
        if (active && meta.dpo?.email) setDpoEmail(meta.dpo.email)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  // Fluxo de cadastro (empresa CNPJ ou conta pessoal CPF) em 2 etapas (dados -> código OTP no e-mail)
  const [registerAccountType, setRegisterAccountType] = useState<'business' | 'personal'>('business')
  const [registerStep, setRegisterStep] = useState<'form' | 'code'>('form')
  const [companyDraft, setCompanyDraft] = useState<CompanyRequestDraft | null>(null)
  const [registerCode, setRegisterCode] = useState('')

  // Fluxo de recuperação de senha em 2 etapas (e-mail -> código OTP + nova senha)
  const [forgotStep, setForgotStep] = useState<'email' | 'reset'>('email')
  const [forgotEmail, setForgotEmail] = useState('')
  const [resetCode, setResetCode] = useState('')

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('theme', theme)
    const themeColorMeta = document.querySelector('meta[name="theme-color"]')
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', theme === 'dark' ? '#090c0a' : '#eef2ed')
    }
  }, [theme])

  function showMessage(text: string, tone: boolean | 'error' | 'warning' | 'success' = false) {
    if (!text.trim()) return
    if (tone === true || tone === 'error') {
      notifyError(text)
    } else if (tone === 'warning') {
      notifyWarning(text)
    } else {
      notifySuccess(text)
    }
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsLoading(true)
    showMessage('')

    const formData = new FormData(event.currentTarget)
    const loginUsername = String(formData.get('username') ?? '').trim()
    const password = String(formData.get('password') ?? '')

    try {
      const result = await apiRequest<{
        message: string
        token: string
        passwordChangeRequired: boolean
        legalAcceptanceRequired?: boolean
      }>(
        '/public/login',
        {
          method: 'POST',
          body: JSON.stringify({ username: loginUsername, password }),
        },
      )
      clearTenantContext()
      setSelectedCompanyIdState(null)
      setWorkspaceCompanies(null)
      setSessionGateError('')
      setSessionGateState('verifying')
      setCompanyDraft(null)
      setRegisterCode('')
      setForgotEmail('')
      setResetCode('')
      localStorage.setItem('token', result.token)
      setToken(result.token)
      setUsername(loginUsername)
      setPasswordChangeRequired(result.passwordChangeRequired)
      localStorage.setItem('passwordChangeRequired', String(result.passwordChangeRequired))
      const needsLegal = Boolean(result.legalAcceptanceRequired)
      setLegalAcceptanceRequired(needsLegal)
      localStorage.setItem('legalAcceptanceRequired', String(needsLegal))
      setLegalAgreeChecked(false)
      showMessage(
        result.passwordChangeRequired
          ? 'Por segurança, defina uma nova senha antes de acessar o painel.'
          : needsLegal
            ? 'Confirme a leitura dos Termos de Uso e Política de Privacidade (LGPD).'
            : 'Login realizado com sucesso.',
        result.passwordChangeRequired || needsLegal ? 'warning' : 'success',
      )
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : 'Não foi possível entrar.',
        true,
      )
    } finally {
      setIsLoading(false)
    }
  }

  async function handleRequestCompanyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsLoading(true)
    showMessage('')

    const formData = new FormData(event.currentTarget)
    const phoneVal = String(formData.get('phone') ?? '').trim()
    const registeredCompanyNameVal = String(formData.get('registeredCompanyName') ?? '').trim()
    const tradeNameVal = String(formData.get('tradeName') ?? '').trim()
    const cnpjVal = String(formData.get('cnpj') ?? '').trim()
    const acceptedLegal = formData.get('acceptedLegal') === 'on'
    if (!acceptedLegal) {
      setIsLoading(false)
      showMessage('É obrigatório aceitar os Termos de Uso e a Política de Privacidade (LGPD).', 'warning')
      return
    }
    const draft: CompanyRequestDraft = {
      accountType: registerAccountType,
      ...(registeredCompanyNameVal ? { registeredCompanyName: registeredCompanyNameVal } : {}),
      ...(tradeNameVal ? { tradeName: tradeNameVal } : {}),
      ...(cnpjVal ? { cnpj: cnpjVal } : {}),
      ...(phoneVal ? { phone: phoneVal } : {}),
      adminName: String(formData.get('adminName') ?? '').trim(),
      adminSurname: String(formData.get('adminSurname') ?? '').trim(),
      adminEmail: String(formData.get('adminEmail') ?? '').trim().toLowerCase(),
      adminCpf: String(formData.get('adminCpf') ?? '').trim(),
      adminPassword: String(formData.get('adminPassword') ?? ''),
      acceptedTerms: true,
      acceptedPrivacy: true,
    }

    try {
      const res = await apiRequest<{ message: string; expiresInMinutes: number }>('/public/company-requests/request-code', {
        method: 'POST',
        body: JSON.stringify(
          registerAccountType === 'personal'
            ? {
                accountType: 'personal',
                email: draft.adminEmail,
                cpf: draft.adminCpf,
                name: draft.adminName,
              }
            : {
                accountType: 'business',
                email: draft.adminEmail,
                cnpj: draft.cnpj,
                name: draft.adminName,
              },
        ),
      })
      setCompanyDraft(draft)
      setRegisterCode('')
      setRegisterStep('code')
      showMessage(res.message)
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : 'Não foi possível enviar o código de verificação.',
        true,
      )
    } finally {
      setIsLoading(false)
    }
  }

  async function handleResendCompanyCode() {
    if (!companyDraft) return
    setIsLoading(true)
    showMessage('')
    try {
      const res = await apiRequest<{ message: string; expiresInMinutes: number }>('/public/company-requests/request-code', {
        method: 'POST',
        body: JSON.stringify(
          companyDraft.accountType === 'personal'
            ? {
                accountType: 'personal',
                email: companyDraft.adminEmail,
                cpf: companyDraft.adminCpf,
                name: companyDraft.adminName,
              }
            : {
                accountType: 'business',
                email: companyDraft.adminEmail,
                cnpj: companyDraft.cnpj,
                name: companyDraft.adminName,
              },
        ),
      })
      showMessage(res.message)
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : 'Não foi possível reenviar o código.',
        true,
      )
    } finally {
      setIsLoading(false)
    }
  }

  async function handleSubmitCompanyRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!companyDraft) return
    setIsLoading(true)
    showMessage('')

    try {
      const response = await apiRequest<CompanyRequestResponse>('/public/company-requests', {
        method: 'POST',
        body: JSON.stringify({ ...companyDraft, code: registerCode.trim() }),
      })
      setUsername(response.username || companyDraft.adminEmail)
      const isPersonal = companyDraft.accountType === 'personal' || response.autoApproved
      setCompanyDraft(null)
      setRegisterCode('')
      setRegisterStep('form')
      setScreen('login')
      showMessage(
        isPersonal
          ? 'Conta pessoal criada e ativada com sucesso! Já pode fazer login com seu e-mail e senha.'
          : 'Solicitação enviada! Seu cadastro está aguardando aprovação do administrador da plataforma. Você receberá um e-mail assim que for aprovado.',
      )
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : 'Não foi possível validar o código ou enviar a solicitação.',
        true,
      )
    } finally {
      setIsLoading(false)
    }
  }

  async function handleForgotSendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsLoading(true)
    showMessage('')

    const formData = new FormData(event.currentTarget)
    const email = String(formData.get('email') ?? '').trim().toLowerCase()

    try {
      const result = await apiRequest<{ message: string; expiresInMinutes: number }>('/public/password/forgot', {
        method: 'POST',
        body: JSON.stringify({ email }),
      })
      setForgotEmail(email)
      setResetCode('')
      setForgotStep('reset')
      showMessage(result.message)
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : 'Não foi possível solicitar o código.',
        true,
      )
    } finally {
      setIsLoading(false)
    }
  }

  async function handleResendForgotCode() {
    if (!forgotEmail) return
    setIsLoading(true)
    showMessage('')
    try {
      const result = await apiRequest<{ message: string; expiresInMinutes: number }>('/public/password/forgot', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
      })
      setResetCode('')
      showMessage(result.message)
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : 'Não foi possível reenviar o código.',
        true,
      )
    } finally {
      setIsLoading(false)
    }
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsLoading(true)
    showMessage('')

    const formData = new FormData(event.currentTarget)
    const code = resetCode.trim()
    const newPassword = String(formData.get('newPassword') ?? '')
    const confirmPassword = String(formData.get('confirmPassword') ?? '')

    if (newPassword !== confirmPassword) {
      showMessage('A confirmação não corresponde à nova senha.', 'warning')
      setIsLoading(false)
      return
    }

    try {
      await apiRequest<{ message: string }>('/public/password/reset', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail, code, newPassword }),
      })
      setUsername(forgotEmail)
      setForgotEmail('')
      setResetCode('')
      setForgotStep('email')
      setScreen('login')
      showMessage('Senha redefinida com sucesso. Já pode entrar com a nova senha.')
    } catch (error) {
      showMessage(
        error instanceof Error ? error.message : 'Não foi possível redefinir a senha.',
        true,
      )
    } finally {
      setIsLoading(false)
    }
  }

  async function handlePasswordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsLoading(true)
    showMessage('')

    const formData = new FormData(event.currentTarget)
    const currentPassword = String(formData.get('currentPassword') ?? '')
    const newPassword = String(formData.get('newPassword') ?? '')
    const confirmation = String(formData.get('confirmPassword') ?? '')

    if (newPassword !== confirmation) {
      showMessage('A confirmação não corresponde à nova senha.', 'warning')
      setIsLoading(false)
      return
    }
    if (newPassword === currentPassword) {
      showMessage('A nova senha precisa ser diferente da senha atual.', 'warning')
      setIsLoading(false)
      return
    }

    try {
      const result = await apiRequest<{ message: string; passwordChangeRequired: boolean; token?: string }>(
        '/account/password',
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}` },
          body: JSON.stringify({ currentPassword, newPassword }),
        },
      )
      if (result.token) {
        localStorage.setItem('token', result.token)
        setToken(result.token)
      }
      setPasswordChangeRequired(false)
      localStorage.removeItem('passwordChangeRequired')
      showMessage('Senha alterada. O painel está liberado.')
    } catch (error) {
      if (error instanceof Error && 'status' in error && error.status === 401 && error.message.includes('Unauthorized')) {
        handleLogout()
        return
      }
      showMessage(error instanceof Error ? error.message : 'Não foi possível alterar a senha.', true)
    } finally {
      setIsLoading(false)
    }
  }

  const handleLogout = useCallback((reason?: unknown, tone: boolean | 'error' | 'warning' | 'success' = false) => {
    // Idempotente: se a sessão já foi encerrada (ex.: handler central de 401),
    // chamadas tardias dos painéis não devem sobrescrever o aviso com "Sucesso".
    if (!localStorage.getItem('token') && typeof reason !== 'string') return
    clearTenantContext()
    localStorage.removeItem('token')
    localStorage.removeItem('passwordChangeRequired')
    localStorage.removeItem('legalAcceptanceRequired')
    setSelectedCompanyIdState(null)
    setWorkspaceCompanies(null)
    setToken(null)
    setUsername('')
    setCompanyDraft(null)
    setRegisterCode('')
    setForgotEmail('')
    setResetCode('')
    setPasswordChangeRequired(false)
    setLegalAcceptanceRequired(false)
    setSessionGateState('idle')
    setSessionGateError('')
    setScreen('login')
    clearToasts()
    const message =
      typeof reason === 'string' && reason.trim()
        ? reason
        : 'Você saiu da sua conta.'
    showMessage(message, tone)
  }, [])

  useEffect(() => {
    const onUnauthorized = () => {
      if (localStorage.getItem('token')) {
        handleLogout('Sua sessão expirou. Faça login novamente.', 'warning')
      }
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'token' && !event.newValue) {
        handleLogout('Sua sessão foi encerrada em outra aba.', 'warning')
      }
    }
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
      window.removeEventListener('storage', onStorage)
    }
  }, [handleLogout])

  useEffect(() => {
    if (!token) return
    const { exp } = decodeJwtPayload(token)
    if (exp === null) {
      handleLogout('Sua sessão expirou. Faça login novamente.', 'warning')
      return
    }

    const expireAtMs = exp * 1000
    const remainingMs = expireAtMs - Date.now()
    if (remainingMs <= 0) {
      handleLogout('Sua sessão expirou. Faça login novamente.', 'warning')
      return
    }

    const MAX_TIMEOUT_MS = 2_147_483_647
    const warningLeadMs = 5 * 60_000
    let warningTimer: number | undefined
    if (remainingMs > warningLeadMs && remainingMs - warningLeadMs <= MAX_TIMEOUT_MS) {
      warningTimer = window.setTimeout(() => {
        notifyWarning('Sua sessão expira em 5 minutos. Salve seus lançamentos.')
      }, remainingMs - warningLeadMs)
    }

    let expiryTimer: number | undefined
    if (remainingMs <= MAX_TIMEOUT_MS) {
      expiryTimer = window.setTimeout(() => {
        handleLogout('Sua sessão expirou. Faça login novamente.', 'warning')
      }, remainingMs)
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isJwtExpired(token, 0)) {
        handleLogout('Sua sessão expirou. Faça login novamente.', 'warning')
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      if (warningTimer !== undefined) window.clearTimeout(warningTimer)
      if (expiryTimer !== undefined) window.clearTimeout(expiryTimer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [token, handleLogout])

  const sessionRole = token ? decodeJwtRole(token) : ''
  const needsWorkspaceSelection = Boolean(
    token &&
    sessionGateState === 'ready' &&
    !passwordChangeRequired &&
    !legalAcceptanceRequired &&
    sessionRole !== 'administrator' &&
    !selectedCompanyIdState,
  )

  useEffect(() => {
    if (!token || !needsWorkspaceSelection) return
    let active = true
    void getMyCompanies(token)
      .then((res) => {
        if (!active) return
        setWorkspaceLoadError('')
        if (res.companies.length === 1 && res.companies[0]) {
          setTenantContext(res.companies[0].id, 'single')
          setSelectedCompanyIdState(res.companies[0].id)
          setWorkspaceCompanies(res.companies)
          setWorkspaceMother(res.isMother)
          return
        }
        setWorkspaceCompanies(res.companies)
        setWorkspaceMother(res.isMother)
      })
      .catch((error) => {
        if (!active) return
        if (error instanceof Error && 'status' in error && error.status === 401) {
          handleLogout()
          return
        }
        setWorkspaceLoadError(
          error instanceof Error ? error.message : 'Não foi possível carregar seus espaços.',
        )
        setWorkspaceCompanies([])
      })
    return () => {
      active = false
    }
  }, [token, needsWorkspaceSelection, handleLogout, workspaceRetryKey])

  function handleOpenWorkspacePicker() {
    clearTenantContext()
    setWorkspaceLoadError('')
    setWorkspaceCompanies(null)
    setSelectedCompanyIdState(null)
  }

  useEffect(() => {
    if (!token) return
    let active = true
    void getPrivacyMe(token)
      .then((me) => {
        if (!active) return
        const needsPassword = Boolean(me.user.passwordChangeRequired)
        const needsLegal = Boolean(me.legalAcceptanceRequired)
        setPasswordChangeRequired(needsPassword)
        localStorage.setItem('passwordChangeRequired', String(needsPassword))
        setLegalAcceptanceRequired(needsLegal)
        localStorage.setItem('legalAcceptanceRequired', String(needsLegal))
        setSessionGateError('')
        setSessionGateState('ready')
      })
      .catch((error) => {
        if (!active) return
        if (error instanceof Error && 'status' in error && error.status === 401) {
          handleLogout('Sua sessão expirou. Faça login novamente.', 'warning')
          return
        }
        setSessionGateError(
          error instanceof Error ? error.message : 'Não foi possível validar sua sessão.',
        )
        setSessionGateState('error')
      })
    return () => {
      active = false
    }
  }, [token, handleLogout, sessionGateRetryKey])

  async function handleAcceptLegalGate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token || !legalAgreeChecked) return
    setIsLoading(true)
    showMessage('')
    try {
      await acceptLegalDocuments(token)
      setLegalAcceptanceRequired(false)
      localStorage.setItem('legalAcceptanceRequired', 'false')
      showMessage('Aceite registrado com sucesso.')
    } catch (error) {
      if (error instanceof Error && 'status' in error && error.status === 401) {
        handleLogout()
        return
      }
      showMessage(error instanceof Error ? error.message : 'Não foi possível registrar o aceite.', true)
    } finally {
      setIsLoading(false)
    }
  }

  const headingEyebrow = screen === 'login'
    ? 'BEM-VINDO DE VOLTA'
    : screen === 'register'
      ? (registerStep === 'form'
          ? (registerAccountType === 'personal' ? 'CONTA PESSOAL (CPF)' : 'SOLICITAÇÃO EMPRESARIAL (CNPJ)')
          : 'CONFIRMAÇÃO POR E-MAIL')
      : 'RECUPERAÇÃO DE ACESSO'

  const headingTitle = screen === 'login'
    ? 'Entre na sua conta'
    : screen === 'register'
      ? (registerStep === 'form'
          ? (registerAccountType === 'personal' ? 'Criar conta pessoal' : 'Solicitar cadastro')
          : 'Valide seu e-mail')
      : 'Redefinir senha'

  const headingSubtitle = screen === 'login'
    ? 'Acesse seu espaço financeiro.'
    : screen === 'register'
      ? (registerStep === 'form'
          ? (registerAccountType === 'personal'
              ? 'Gerencie seus gastos pessoais e serviços informais com seu CPF. Acesso liberado na hora após validar o e-mail.'
              : 'Cadastre os dados da sua empresa e do administrador responsável. O acesso é liberado após aprovação do Admin SaaS.')
          : (companyDraft?.accountType === 'personal'
              ? `Digite o código enviado para ${companyDraft?.adminEmail || 'seu e-mail'} para ativar sua conta pessoal.`
              : `Digite o código enviado para ${companyDraft?.adminEmail || 'seu e-mail'} para enviar a solicitação.`))
      : (forgotStep === 'email'
          ? 'Informe seu e-mail cadastrado para receber o código de recuperação.'
          : `Digite o código enviado para ${forgotEmail} e escolha a nova senha.`)

  return (
    <>
      {token && sessionGateState !== 'ready' ? (
        <main className="workspace-picker-shell">
          <section className="workspace-picker-card">
            {sessionGateState === 'error' ? (
              <>
                <p className="eyebrow">CONEXÃO</p>
                <h1>Não foi possível validar sua sessão</h1>
                <p className="workspace-picker-subtitle">{sessionGateError}</p>
                <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
                  <button
                    className="submit-button"
                    onClick={() => {
                      setSessionGateError('')
                      setSessionGateState('verifying')
                      setSessionGateRetryKey((v) => v + 1)
                    }}
                    type="button"
                  >
                    Tentar novamente
                  </button>
                  <button
                    className="text-button"
                    onClick={() => handleLogout('Você saiu da sua conta.')}
                    type="button"
                  >
                    Sair
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="eyebrow">VALIDANDO SESSÃO</p>
                <h1>Verificando permissões e termos de acesso...</h1>
                <p className="workspace-picker-subtitle">Aguarde um instante.</p>
              </>
            )}
          </section>
        </main>
      ) : token && !passwordChangeRequired && !legalAcceptanceRequired ? (
        needsWorkspaceSelection ? (
          workspaceCompanies === null ? (
            <main className="workspace-picker-shell">
              <section className="workspace-picker-card">
                <p className="eyebrow">CARREGANDO</p>
                <h1>Identificando suas empresas e espaços...</h1>
                <p className="workspace-picker-subtitle">Aguarde um instante.</p>
              </section>
            </main>
          ) : (
            <WorkspacePicker
              companies={workspaceCompanies}
              isMother={workspaceMother}
              loadError={workspaceLoadError}
              onLogout={handleLogout}
              onPersonalCreated={(created) => {
                setTenantContext(created.id, 'single')
                setWorkspaceCompanies((prev) => (prev ? [...prev, created] : [created]))
                setSelectedCompanyIdState(created.id)
              }}
              onRetry={() => {
                setWorkspaceLoadError('')
                setWorkspaceCompanies(null)
                setWorkspaceRetryKey((v) => v + 1)
              }}
              onSelect={(companyId, scope) => {
                setTenantContext(companyId, scope)
                setSelectedCompanyIdState(companyId)
              }}
              onThemeChange={setTheme}
              role={sessionRole}
              theme={theme}
              token={token}
            />
          )
        ) : (
          <Suspense
            fallback={(
              <main className="workspace-picker-shell">
                <section className="workspace-picker-card">
                  <p className="eyebrow">CARREGANDO</p>
                  <h1>Carregando módulo...</h1>
                </section>
              </main>
            )}
          >
            <Dashboard
              onLogout={handleLogout}
              onOpenWorkspacePicker={handleOpenWorkspacePicker}
              onThemeChange={setTheme}
              theme={theme}
              token={token}
            />
          </Suspense>
        )
      ) : token && !passwordChangeRequired && legalAcceptanceRequired ? (
        <main className="auth-shell">
          <div className="theme-switch" role="group" aria-label="Tema da tela">
            <button aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')} type="button">Escuro</button>
            <button aria-pressed={theme === 'light'} onClick={() => setTheme('light')} type="button">Claro</button>
          </div>
          <section className="form-panel">
            <div className="form-wrap">
              <div className="form-heading">
                <p className="eyebrow">CONFORMIDADE LGPD</p>
                <h2>Termos e Privacidade</h2>
                <p>Para continuar usando o painel, confirme ciência da Política de Privacidade e dos Termos de Uso vigentes.</p>
              </div>
              <form className="auth-form" onSubmit={handleAcceptLegalGate}>
                <label className="legal-consent-box">
                  <input
                    checked={legalAgreeChecked}
                    onChange={(e) => setLegalAgreeChecked(e.target.checked)}
                    required
                    type="checkbox"
                  />
                  <span>
                    Li e aceito os{' '}
                    <button className="text-button" onClick={() => setLegalModalDoc('terms')} type="button">
                      Termos de Uso &amp; DPA
                    </button>{' '}
                    e a{' '}
                    <button className="text-button" onClick={() => setLegalModalDoc('privacy')} type="button">
                      Política de Privacidade (LGPD)
                    </button>.
                  </span>
                </label>
                <button className="submit-button" disabled={isLoading || !legalAgreeChecked} type="submit">
                  {isLoading ? 'Registrando aceite...' : 'Aceitar e acessar o painel'}
                  <span aria-hidden="true">→</span>
                </button>
              </form>
              <button className="text-button password-logout" onClick={handleLogout} type="button">Sair</button>
              <p className="form-footnote">© 2026 PFM · {APP_VERSION_LABEL}</p>
            </div>
          </section>
        </main>
      ) : token ? (
    <main className="auth-shell">
      <div className="theme-switch" role="group" aria-label="Tema da tela">
        <button aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')} type="button">Escuro</button>
        <button aria-pressed={theme === 'light'} onClick={() => setTheme('light')} type="button">Claro</button>
      </div>
      <section className="form-panel">
        <div className="form-wrap">
          <div className="form-heading">
            <p className="eyebrow">PRIMEIRO ACESSO</p>
            <h2>Troque sua senha</h2>
            <p>Por segurança, atualize a senha temporária para continuar ao painel.</p>
          </div>
          <form className="auth-form" onSubmit={handlePasswordChange}>
            <label htmlFor="current-password">Senha atual</label>
            <input autoComplete="current-password" id="current-password" name="currentPassword" required type="password" />
            <label htmlFor="new-password">Nova senha</label>
            <input autoComplete="new-password" id="new-password" maxLength={128} minLength={8} name="newPassword" required type="password" />
            <label htmlFor="confirm-password">Confirme a nova senha</label>
            <input autoComplete="new-password" id="confirm-password" maxLength={128} minLength={8} name="confirmPassword" required type="password" />
            <p className="password-guidance">Use de 8 a 128 caracteres. A nova senha deve ser diferente da atual.</p>
            <button className="submit-button" disabled={isLoading} type="submit">
              {isLoading ? 'Atualizando...' : 'Atualizar senha'}
              <span aria-hidden="true">→</span>
            </button>
          </form>
          <button className="text-button password-logout" onClick={handleLogout} type="button">Sair</button>
          <p className="form-footnote">© 2026 PFM · {APP_VERSION_LABEL}</p>
        </div>
      </section>
    </main>
  ) : screen === 'presentation' ? (
    <Suspense
      fallback={(
        <main className="workspace-picker-shell">
          <section className="workspace-picker-card">
            <p className="eyebrow">CARREGANDO</p>
            <h1>Carregando apresentação...</h1>
          </section>
        </main>
      )}
    >
      <PlatformPresentation
        dpoEmail={dpoEmail}
        onBackToLogin={() => {
          setScreen('login')
          if (window.location.hash === '#apresentacao') {
            window.history.replaceState(null, '', window.location.pathname + window.location.search)
          }
        }}
        onOpenLegal={setLegalModalDoc}
        onRequestAccess={() => {
          setScreen('register')
          setRegisterStep('form')
        }}
        onThemeChange={setTheme}
        theme={theme}
      />
    </Suspense>
  ) : (
    <main className="auth-shell">
      <div className="theme-switch" role="group" aria-label="Tema da tela">
        <button
          aria-pressed={theme === 'dark'}
          onClick={() => setTheme('dark')}
          type="button"
        >
          Escuro
        </button>
        <button
          aria-pressed={theme === 'light'}
          onClick={() => setTheme('light')}
          type="button"
        >
          Claro
        </button>
      </div>
      <section className="form-panel">
        <div className="form-wrap">
          <>
              <div className="form-heading">
                <div className="form-heading-top">
                  <p className="eyebrow">{headingEyebrow}</p>
                  <span className="version-pill" title={`Versão ${APP_VERSION_LABEL}`}>
                    {APP_VERSION_LABEL}
                  </span>
                </div>
                <h2>{headingTitle}</h2>
                <p>{headingSubtitle}</p>
              </div>

              {screen === 'login' ? (
                <form className="auth-form" key="login" onSubmit={handleLogin}>
                  <label htmlFor="login-username">Usuário ou e-mail</label>
                  <input
                    autoComplete="username"
                    id="login-username"
                    name="username"
                    onChange={(event) => setUsername(event.target.value)}
                    placeholder="seu.usuario ou email@exemplo.com"
                    required
                    value={username}
                  />
                  <label htmlFor="login-password">Senha</label>
                  <input
                    autoComplete="current-password"
                    id="login-password"
                    maxLength={128}
                    minLength={6}
                    name="password"
                    placeholder="Digite sua senha"
                    required
                    type="password"
                  />
                  <button
                    className="text-button auth-forgot-btn"
                    onClick={() => {
                      setScreen('forgot')
                      setForgotStep('email')
                      setResetCode('')
                      showMessage('')
                    }}
                    type="button"
                  >
                    Esqueci minha senha
                  </button>
                  <button className="submit-button" disabled={isLoading} type="submit">
                    {isLoading ? 'Entrando...' : 'Entrar'}
                    <span aria-hidden="true">→</span>
                  </button>
                </form>
              ) : screen === 'register' ? (
                registerStep === 'form' ? (
                  <form className="auth-form register-form" key="register-form" onSubmit={handleRequestCompanyCode}>
                    <div className="account-type-switch" role="group" aria-label="Tipo de conta">
                      <button
                        aria-pressed={registerAccountType === 'business'}
                        className={`account-type-btn ${registerAccountType === 'business' ? 'is-active' : ''}`}
                        onClick={() => {
                          setRegisterAccountType('business')
                          setCompanyDraft(null)
                        }}
                        type="button"
                      >
                        Empresa (CNPJ)
                      </button>
                      <button
                        aria-pressed={registerAccountType === 'personal'}
                        className={`account-type-btn ${registerAccountType === 'personal' ? 'is-active' : ''}`}
                        onClick={() => {
                          setRegisterAccountType('personal')
                          setCompanyDraft(null)
                        }}
                        type="button"
                      >
                        Uso Pessoal (CPF)
                      </button>
                    </div>

                    {registerAccountType === 'business' ? (
                      <>
                        <p className="auth-section-caption">Dados da Empresa</p>
                        <label htmlFor="req-registered-name">Razão Social *</label>
                        <input
                          defaultValue={companyDraft?.registeredCompanyName ?? ''}
                          id="req-registered-name"
                          minLength={2}
                          name="registeredCompanyName"
                          placeholder="Ex.: Empresa Alpha Serviços LTDA"
                          required
                        />
                        <div className="field-row">
                          <div className="field-group">
                            <label htmlFor="req-trade-name">Nome Fantasia *</label>
                            <input defaultValue={companyDraft?.tradeName ?? ''} id="req-trade-name" minLength={2} name="tradeName" placeholder="Ex.: Alpha Serviços" required />
                          </div>
                          <div className="field-group">
                            <label htmlFor="req-cnpj">CNPJ *</label>
                            <input autoComplete="off" defaultValue={formatCnpjInitial(companyDraft?.cnpj)} id="req-cnpj" inputMode="numeric" maxLength={18} name="cnpj" onChange={(event) => applyMaskedInput(event.currentTarget, formatCnpjInput)} placeholder="00.000.000/0000-00" required />
                          </div>
                        </div>
                        <label htmlFor="req-phone">Telefone da Empresa (Opcional)</label>
                        <input defaultValue={companyDraft?.phone ?? ''} id="req-phone" name="phone" placeholder="(11) 99999-9999" />

                        <p className="auth-section-caption">Administrador Responsável</p>
                      </>
                    ) : (
                      <>
                        <p className="auth-section-caption">Seus Dados Pessoais</p>
                        <label htmlFor="req-trade-name">Apelido do Espaço Financeiro (Opcional)</label>
                        <input
                          defaultValue={companyDraft?.tradeName ?? ''}
                          id="req-trade-name"
                          maxLength={200}
                          minLength={2}
                          name="tradeName"
                          placeholder="Ex.: Minhas Finanças ou meu nome"
                        />
                        <p className="password-guidance" style={{ marginBottom: 4 }}>
                          Já possui login em alguma empresa no PFM? Entre com sua conta normal e clique em <strong>Criar Conta Pessoal (CPF)</strong> dentro do painel.
                        </p>
                      </>
                    )}
                    <div className="field-row">
                      <div className="field-group">
                        <label htmlFor="req-admin-name">Nome *</label>
                        <input autoComplete="given-name" defaultValue={companyDraft?.adminName ?? ''} id="req-admin-name" minLength={2} name="adminName" required />
                      </div>
                      <div className="field-group">
                        <label htmlFor="req-admin-surname">Sobrenome *</label>
                        <input autoComplete="family-name" defaultValue={companyDraft?.adminSurname ?? ''} id="req-admin-surname" minLength={2} name="adminSurname" required />
                      </div>
                    </div>
                    <label htmlFor="req-admin-email">
                      {registerAccountType === 'personal' ? 'Seu E-mail *' : 'E-mail do Administrador *'}
                    </label>
                    <input
                      autoComplete="email"
                      defaultValue={companyDraft?.adminEmail ?? ''}
                      id="req-admin-email"
                      name="adminEmail"
                      placeholder={registerAccountType === 'personal' ? 'voce@email.com' : 'admin@suaempresa.com'}
                      required
                      type="email"
                    />
                    <div className="field-row">
                      <div className="field-group">
                        <label htmlFor="req-admin-cpf">CPF *</label>
                        <input autoComplete="off" defaultValue={formatCpfInitial(companyDraft?.adminCpf)} id="req-admin-cpf" inputMode="numeric" maxLength={14} name="adminCpf" onChange={(event) => applyMaskedInput(event.currentTarget, formatCpfInput)} placeholder="000.000.000-00" required />
                      </div>
                      <div className="field-group">
                        <label htmlFor="req-admin-password">Senha de Acesso *</label>
                        <input autoComplete="new-password" defaultValue={companyDraft?.adminPassword ?? ''} id="req-admin-password" minLength={8} name="adminPassword" placeholder="Mínimo 8 caracteres" required type="password" />
                      </div>
                    </div>
                    <label className="legal-consent-box">
                      <input defaultChecked={Boolean(companyDraft?.acceptedTerms)} name="acceptedLegal" required type="checkbox" />
                      <span>
                        Li e concordo com os{' '}
                        <button className="text-button" onClick={() => setLegalModalDoc('terms')} type="button">
                          Termos de Uso &amp; DPA
                        </button>{' '}
                        e a{' '}
                        <button className="text-button" onClick={() => setLegalModalDoc('privacy')} type="button">
                          Política de Privacidade (LGPD)
                        </button>.
                      </span>
                    </label>
                    <button className="submit-button" disabled={isLoading} type="submit">
                      {isLoading ? 'Enviando código...' : 'Enviar código para o e-mail'}
                      <span aria-hidden="true">→</span>
                    </button>
                  </form>
                ) : (
                  <form className="auth-form" key="register-code" onSubmit={handleSubmitCompanyRequest}>
                    <label htmlFor="register-code">Código de verificação (6 dígitos)</label>
                    <input
                      autoCapitalize="off"
                      autoComplete="one-time-code"
                      autoCorrect="off"
                      className="auth-code-input"
                      data-1p-ignore="true"
                      data-bwignore="true"
                      data-form-type="otp"
                      data-lpignore="true"
                      id="register-code"
                      inputMode="numeric"
                      maxLength={6}
                      minLength={6}
                      onChange={(e) => setRegisterCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      pattern="\d{6}"
                      placeholder="000000"
                      required
                      spellCheck={false}
                      type="text"
                      value={registerCode}
                    />
                    <button className="submit-button" disabled={isLoading} type="submit">
                      {isLoading
                        ? 'Validando...'
                        : companyDraft?.accountType === 'personal'
                          ? 'Confirmar e ativar conta'
                          : 'Confirmar e enviar solicitação'}
                      <span aria-hidden="true">→</span>
                    </button>
                    <div className="auth-secondary-actions">
                      <button className="text-button" disabled={isLoading} onClick={() => void handleResendCompanyCode()} type="button">
                        Reenviar código
                      </button>
                      <button
                        className="text-button"
                        disabled={isLoading}
                        onClick={() => {
                          setRegisterStep('form')
                          showMessage('')
                        }}
                        type="button"
                      >
                        Alterar dados
                      </button>
                    </div>
                  </form>
                )
              ) : forgotStep === 'email' ? (
                <form className="auth-form" key="forgot-email" onSubmit={handleForgotSendCode}>
                  <label htmlFor="forgot-email">E-mail cadastrado</label>
                  <input
                    autoComplete="email"
                    defaultValue={forgotEmail}
                    id="forgot-email"
                    name="email"
                    placeholder="voce@empresa.com"
                    required
                    type="email"
                  />
                  <button className="submit-button" disabled={isLoading} type="submit">
                    {isLoading ? 'Enviando código...' : 'Enviar código'}
                    <span aria-hidden="true">→</span>
                  </button>
                </form>
              ) : (
                <form className="auth-form" key="forgot-reset" onSubmit={handleResetPassword}>
                  <input
                    aria-hidden="true"
                    autoComplete="username"
                    className="sr-only-autofill"
                    name="username"
                    readOnly
                    tabIndex={-1}
                    type="email"
                    value={forgotEmail}
                  />
                  <label htmlFor="reset-code">Código de 6 dígitos</label>
                  <input
                    autoCapitalize="off"
                    autoComplete="one-time-code"
                    autoCorrect="off"
                    className="auth-code-input"
                    data-1p-ignore="true"
                    data-bwignore="true"
                    data-form-type="otp"
                    data-lpignore="true"
                    id="reset-code"
                    inputMode="numeric"
                    maxLength={6}
                    minLength={6}
                    name="code"
                    onChange={(event) => setResetCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    pattern="\d{6}"
                    placeholder="000000"
                    required
                    spellCheck={false}
                    type="text"
                    value={resetCode}
                  />
                  <label htmlFor="reset-new-password">Nova senha</label>
                  <input
                    autoComplete="new-password"
                    id="reset-new-password"
                    maxLength={128}
                    minLength={8}
                    name="newPassword"
                    placeholder="Mínimo de 8 caracteres"
                    required
                    type="password"
                  />
                  <label htmlFor="reset-confirm-password">Confirmar nova senha</label>
                  <input
                    autoComplete="new-password"
                    id="reset-confirm-password"
                    maxLength={128}
                    minLength={8}
                    name="confirmPassword"
                    placeholder="Repita a nova senha"
                    required
                    type="password"
                  />
                  <button className="submit-button" disabled={isLoading} type="submit">
                    {isLoading ? 'Redefinindo...' : 'Redefinir senha'}
                    <span aria-hidden="true">→</span>
                  </button>
                  <div className="auth-secondary-actions">
                    <button className="text-button" disabled={isLoading} onClick={() => void handleResendForgotCode()} type="button">
                      Reenviar código
                    </button>
                    <button
                      className="text-button"
                      disabled={isLoading}
                      onClick={() => {
                        setForgotStep('email')
                        setResetCode('')
                        showMessage('')
                      }}
                      type="button"
                    >
                      Alterar e-mail
                    </button>
                  </div>
                </form>
              )}

              <p className="switch-prompt">
                {screen === 'login'
                  ? 'Sua empresa quer usar o sistema?'
                  : screen === 'forgot'
                    ? 'Lembrou sua senha?'
                    : 'Sua empresa já tem acesso?'}{' '}
                <button
                  className="text-button"
                  onClick={() => {
                    if (screen === 'login') {
                      setScreen('register')
                      setRegisterStep('form')
                    } else {
                      setScreen('login')
                      setRegisterStep('form')
                      setCompanyDraft(null)
                      setRegisterCode('')
                      setForgotStep('email')
                      setForgotEmail('')
                      setResetCode('')
                    }
                    showMessage('')
                  }}
                  type="button"
                >
                  {screen === 'login' ? 'Solicitar cadastro' : 'Voltar para o login'}
                </button>
              </p>
              {screen === 'login' && (
                <button
                  className="auth-presentation-shortcut"
                  onClick={() => {
                    setCompanyDraft(null)
                    setRegisterCode('')
                    setForgotEmail('')
                    setResetCode('')
                    setScreen('presentation')
                    showMessage('')
                  }}
                  type="button"
                >
                  <div>
                    <strong>Conheça o PFM na prática</strong>
                    <span>Veja como funciona no dia a dia, o demonstrativo e as próximas novidades</span>
                  </div>
                  <span className="auth-shortcut-arrow" aria-hidden="true">→</span>
                </button>
              )}
          </>
          <p className="form-footnote">
            © 2026 PFM · {APP_VERSION_LABEL} ·{' '}
            <button className="text-button footnote-link" onClick={() => setLegalModalDoc('privacy')} type="button">
              Política de Privacidade
            </button>{' '}
            ·{' '}
            <button className="text-button footnote-link" onClick={() => setLegalModalDoc('terms')} type="button">
              Termos de Uso
            </button>
            {dpoEmail ? ` · DPO: ${dpoEmail}` : ''}
          </p>
        </div>
      </section>
    </main>
  )}
      {legalModalDoc && (
        <Suspense fallback={null}>
          <LegalDocumentsModal
            initialDoc={legalModalDoc}
            onClose={() => setLegalModalDoc(null)}
          />
        </Suspense>
      )}
    </>
  )
}

export default App
