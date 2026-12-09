import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { TAB_GUIDES, type TabGuideId } from './data/tabGuides'
import './TabGuideModal.css'

type TabGuideButtonProps = {
  tabId: TabGuideId
  label?: string
  className?: string
}

export function TabGuideButton({
  tabId,
  label = 'Guia da aba',
  className = '',
}: TabGuideButtonProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [slideIndex, setSlideIndex] = useState(0)

  const guide = TAB_GUIDES[tabId]
  const totalSlides = guide.slides.length
  const safeIndex = Math.min(slideIndex, Math.max(0, totalSlides - 1))
  const currentSlide = guide.slides[safeIndex]

  const openModal = useCallback(() => {
    setSlideIndex(0)
    setIsOpen(true)
  }, [])

  const closeModal = useCallback(() => {
    setIsOpen(false)
  }, [])

  const goPrev = useCallback(() => {
    setSlideIndex((prev) => Math.max(0, prev - 1))
  }, [])

  const goNext = useCallback(() => {
    setSlideIndex((prev) => {
      if (prev >= totalSlides - 1) {
        setIsOpen(false)
        return prev
      }
      return prev + 1
    })
  }, [totalSlides])

  useEffect(() => {
    if (!isOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeModal()
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        setSlideIndex((prev) => Math.min(totalSlides - 1, prev + 1))
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        setSlideIndex((prev) => Math.max(0, prev - 1))
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [closeModal, isOpen, totalSlides])

  return (
    <>
      <button
        aria-haspopup="dialog"
        className={`tab-guide-trigger ${className}`.trim()}
        onClick={openModal}
        title={`Abrir apresentação e guia de uso da aba ${guide.tabLabel}`}
        type="button"
      >
        <span aria-hidden="true" className="tab-guide-trigger-icon">?</span>
        <span>{label}</span>
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            aria-labelledby={`tab-guide-title-${guide.id}`}
            aria-modal="true"
            className="tab-guide-backdrop"
            onClick={closeModal}
            role="dialog"
          >
            <div
              className="tab-guide-modal"
              onClick={(event) => event.stopPropagation()}
            >
              <header className="tab-guide-header">
                <div className="tab-guide-header-copy">
                  <p className="tab-guide-eyebrow">{guide.eyebrow}</p>
                  <h2 id={`tab-guide-title-${guide.id}`}>
                    {guide.tabLabel} — Como usar e benefícios
                  </h2>
                  <p className="tab-guide-subtitle">{guide.subtitle}</p>
                </div>
                <div className="tab-guide-header-right">
                  <span className="tab-guide-counter" aria-live="polite">
                    {safeIndex + 1} / {totalSlides}
                  </span>
                  <button
                    aria-label="Fechar guia da aba"
                    className="tab-guide-close"
                    onClick={closeModal}
                    type="button"
                  >
                    ×
                  </button>
                </div>
              </header>

              <div className="tab-guide-progress-track" aria-hidden="true">
                <div
                  className="tab-guide-progress-fill"
                  style={{ width: `${((safeIndex + 1) / totalSlides) * 100}%` }}
                />
              </div>

              <div className="tab-guide-body" key={`${guide.id}-${safeIndex}`}>
                <div className="tab-guide-slide-hero">
                  <span aria-hidden="true" className="tab-guide-slide-icon">
                    {currentSlide.icon}
                  </span>
                  <div className="tab-guide-slide-hero-copy">
                    <span className="tab-guide-slide-badge">{currentSlide.badge}</span>
                    <h3>{currentSlide.title}</h3>
                    <p>{currentSlide.summary}</p>
                  </div>
                </div>

                <div className="tab-guide-sections">
                  <section className="tab-guide-card">
                    <h4>Principais ferramentas</h4>
                    <ul className="tab-guide-list">
                      {currentSlide.tools.map((tool) => (
                        <li key={tool}>{tool}</li>
                      ))}
                    </ul>
                  </section>

                  <section className="tab-guide-card">
                    <h4>Como usar na prática</h4>
                    <ol className="tab-guide-steps">
                      {currentSlide.howToUse.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </section>
                </div>

                <section className="tab-guide-benefits">
                  <h4>Benefícios para o dia a dia</h4>
                  <ul>
                    {currentSlide.benefits.map((benefit) => (
                      <li key={benefit}>{benefit}</li>
                    ))}
                  </ul>
                </section>
              </div>

              <footer className="tab-guide-footer">
                <div className="tab-guide-dots" role="tablist" aria-label="Slides do guia">
                  {guide.slides.map((slide, index) => (
                    <button
                      aria-label={`Ir para slide ${index + 1}: ${slide.title}`}
                      aria-selected={index === safeIndex}
                      className={`tab-guide-dot ${index === safeIndex ? 'is-active' : ''}`}
                      key={slide.title}
                      onClick={() => setSlideIndex(index)}
                      role="tab"
                      type="button"
                    />
                  ))}
                </div>

                <div className="tab-guide-nav-actions">
                  <button
                    className="tab-guide-nav-btn"
                    disabled={safeIndex === 0}
                    onClick={goPrev}
                    type="button"
                  >
                    ← Anterior
                  </button>
                  <button
                    className="tab-guide-nav-btn is-primary"
                    onClick={goNext}
                    type="button"
                  >
                    {safeIndex === totalSlides - 1 ? 'Concluir ✓' : 'Próximo →'}
                  </button>
                </div>
              </footer>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
