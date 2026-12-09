import { useEffect, useState } from 'react'
import { isIosSafari, isStandalonePwa, type BeforeInstallPromptEvent } from './services/pwa'
import { notifySuccess } from './services/toast'
import './InstallAppPrompt.css'

const DISMISS_STORAGE_KEY = 'pfm_pwa_install_dismissed_at'
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000

function isRecentlyDismissed(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_STORAGE_KEY)
    if (!raw) return false
    const timestamp = Number(raw)
    return Number.isFinite(timestamp) && Date.now() - timestamp < DISMISS_COOLDOWN_MS
  } catch {
    return false
  }
}

function persistDismissal(): void {
  try {
    localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()))
  } catch {
    // Ignore storage failures in restricted contexts
  }
}

export function InstallAppPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [showIosGuide, setShowIosGuide] = useState(false)
  const [showIosBanner, setShowIosBanner] = useState(() => {
    if (isStandalonePwa() || isRecentlyDismissed()) return false
    return isIosSafari()
  })
  const [dismissed, setDismissed] = useState(() => isStandalonePwa() || isRecentlyDismissed())
  const [isPrompting, setIsPrompting] = useState(false)

  useEffect(() => {
    if (isStandalonePwa()) return

    function handleBeforeInstallPrompt(event: Event) {
      const installEvent = event as BeforeInstallPromptEvent
      installEvent.preventDefault()
      if (isRecentlyDismissed()) return
      setDeferredPrompt(installEvent)
      setShowIosBanner(false)
      setDismissed(false)
    }

    function handleAppInstalled() {
      setDeferredPrompt(null)
      setShowIosBanner(false)
      setShowIosGuide(false)
      setDismissed(true)
      notifySuccess('Aplicativo PFM instalado com sucesso!')
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  function handleDismiss() {
    persistDismissal()
    setDismissed(true)
    setShowIosBanner(false)
    setShowIosGuide(false)
    setDeferredPrompt(null)
  }

  async function handleInstallClick() {
    if (!deferredPrompt) {
      setShowIosGuide(true)
      return
    }
    setIsPrompting(true)
    try {
      await deferredPrompt.prompt()
      const choice = await deferredPrompt.userChoice
      if (choice.outcome === 'dismissed') {
        persistDismissal()
        setDismissed(true)
      }
      setDeferredPrompt(null)
    } catch {
      setDeferredPrompt(null)
    } finally {
      setIsPrompting(false)
    }
  }

  const shouldShowBanner = !dismissed && (Boolean(deferredPrompt) || showIosBanner)

  if (!shouldShowBanner && !showIosGuide) {
    return null
  }

  return (
    <>
      {shouldShowBanner && (
        <aside className="pwa-install-banner" role="region" aria-label="Instalar aplicativo PFM">
          <div className="pwa-install-badge" aria-hidden="true">P</div>
          <div className="pwa-install-copy">
            <strong>Instalar PFM no dispositivo</strong>
            <span>Acesse com tela cheia e atalho direto na tela inicial.</span>
          </div>
          <div className="pwa-install-actions">
            <button
              type="button"
              className="pwa-install-btn"
              disabled={isPrompting}
              onClick={() => void handleInstallClick()}
            >
              {deferredPrompt ? (isPrompting ? 'Abrindo...' : 'Instalar') : 'Como instalar'}
            </button>
            <button
              type="button"
              className="pwa-dismiss-btn"
              onClick={handleDismiss}
              aria-label="Dispensar aviso de instalação"
            >
              ×
            </button>
          </div>
        </aside>
      )}

      {showIosGuide && (
        <div
          className="pwa-ios-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Como instalar o PFM no iPhone ou iPad"
          onClick={() => setShowIosGuide(false)}
        >
          <div className="pwa-ios-modal" onClick={(e) => e.stopPropagation()}>
            <header className="pwa-ios-header">
              <div>
                <p className="pwa-ios-eyebrow">INSTALAÇÃO NO IOS (SAFARI)</p>
                <h3>Adicionar PFM à Tela de Início</h3>
              </div>
              <button
                type="button"
                className="pwa-ios-close"
                onClick={() => setShowIosGuide(false)}
                aria-label="Fechar instruções"
              >
                ×
              </button>
            </header>
            <div className="pwa-ios-body">
              <ol className="pwa-ios-steps">
                <li>
                  <strong>Toque no botão Compartilhar</strong>
                  <span>Na barra do Safari, toque no ícone de quadrado com seta para cima.</span>
                </li>
                <li>
                  <strong>Escolha &ldquo;Adicionar à Tela de Início&rdquo;</strong>
                  <span>Confirme o nome <strong>PFM</strong> e toque em <strong>Adicionar</strong> no canto superior direito.</span>
                </li>
              </ol>
              <div className="pwa-ios-footer">
                <button type="button" className="pwa-install-btn" onClick={() => setShowIosGuide(false)}>
                  Entendi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
