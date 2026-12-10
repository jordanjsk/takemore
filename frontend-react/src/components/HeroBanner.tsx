import { useEffect, useState } from 'react'
import { fetchCarouselSlides } from '../services/carousel'
import type { CarouselSlide } from '../types/carousel'
import { getProductImageUrl, PLACEHOLDER_IMAGE } from '../utils/image'

interface HeroBannerProps {
  onCtaClick?: () => void
}

const FALLBACK_TITLE = "L'excellence au quotidien"
const FALLBACK_TEXT =
  'Explorez notre catalogue exclusif de produits authentiques, certifiés et soigneusement sélectionnés pour vous.'
const AUTO_PLAY_INTERVAL_MS = 5000

function SlideImage({ image, title }: { image: string; title: string }) {
  const [src, setSrc] = useState(() => getProductImageUrl(image))

  useEffect(() => {
    setSrc(getProductImageUrl(image))
  }, [image])

  return (
    <img
      src={src}
      alt={title || 'Bannière Takemore'}
      onError={() => {
        setSrc((current) => (current === PLACEHOLDER_IMAGE ? current : PLACEHOLDER_IMAGE))
      }}
    />
  )
}

export function HeroBanner({ onCtaClick }: HeroBannerProps) {
  const [slides, setSlides] = useState<CarouselSlide[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isPaused, setIsPaused] = useState(false)
  const [hasInteracted, setHasInteracted] = useState(false)

  useEffect(() => {
    let active = true
    setIsLoading(true)
    setError(null)

    fetchCarouselSlides()
      .then((data) => {
        if (!active) return
        setSlides(data)
        setCurrentIndex(0)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setSlides([])
        setError(
          reason instanceof Error
            ? reason.message
            : 'Impossible de charger les bannières.',
        )
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (slides.length <= 1 || isPaused || hasInteracted) {
      return undefined
    }

    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % slides.length)
    }, AUTO_PLAY_INTERVAL_MS)

    return () => {
      window.clearInterval(timer)
    }
  }, [slides.length, isPaused, hasInteracted])

  function handleScrollToProducts() {
    if (onCtaClick) {
      onCtaClick()
    } else {
      const section = document.querySelector('.pub-products')
      section?.scrollIntoView({ behavior: 'smooth' })
    }
  }

  function goToSlide(index: number) {
    if (slides.length === 0) return
    setHasInteracted(true)
    setCurrentIndex((index + slides.length) % slides.length)
  }

  function changeSlide(direction: -1 | 1) {
    if (slides.length === 0) return
    setHasInteracted(true)
    setCurrentIndex((prev) => (prev + direction + slides.length) % slides.length)
  }

  const activeSlide = slides[currentIndex] ?? null
  const displayTitle = activeSlide?.title || FALLBACK_TITLE
  const displayText = activeSlide?.text || FALLBACK_TEXT

  return (
    <section className="pub-hero" aria-label="Bannière principale">
      <div className="container">
        <div
          className={`carousel ${slides.length > 1 ? 'carousel-has-controls' : ''}`}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onFocus={() => setIsPaused(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              setIsPaused(false)
            }
          }}
        >
          {slides.length > 0 && (
            <div className="carousel-slides">
              {slides.map((slide, index) => (
                <div
                  key={slide.id}
                  className={`carousel-slide ${index === currentIndex ? 'active' : ''}`}
                  aria-hidden={index !== currentIndex}
                >
                  <SlideImage image={slide.image} title={slide.title} />
                </div>
              ))}
            </div>
          )}

          <div className="hero-overlay">
            {isLoading ? (
              <>
                <h2>Chargement des offres…</h2>
                <p className="hero-status-text">
                  Préparation des bannières de la boutique.
                </p>
              </>
            ) : (
              <>
                <h2>{displayTitle}</h2>
                <p>{displayText}</p>
                {error && (
                  <p className="hero-fallback-note" role="status">
                    Affichage de la bannière par défaut ({error}).
                  </p>
                )}
                <div className="hero-buttons">
                  <button
                    type="button"
                    className="pub-btn"
                    onClick={handleScrollToProducts}
                  >
                    Acheter maintenant
                  </button>
                </div>
              </>
            )}
          </div>

          {slides.length > 1 && (
            <>
              <button
                type="button"
                className="carousel-btn prev"
                onClick={() => changeSlide(-1)}
                aria-label="Diapositive précédente"
              >
                ❮
              </button>
              <button
                type="button"
                className="carousel-btn next"
                onClick={() => changeSlide(1)}
                aria-label="Diapositive suivante"
              >
                ❯
              </button>

              <div className="carousel-dots" role="tablist" aria-label="Choisir une diapositive">
                {slides.map((slide, index) => (
                  <button
                    key={slide.id}
                    type="button"
                    role="tab"
                    aria-selected={index === currentIndex}
                    aria-label={`Diapositive ${index + 1}`}
                    className={`carousel-dot ${index === currentIndex ? 'active' : ''}`}
                    onClick={() => goToSlide(index)}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <style>{`
        .hero-status-text {
          opacity: 0.9;
        }

        .hero-fallback-note {
          font-size: 0.9rem !important;
          color: rgba(255, 255, 255, 0.8) !important;
          margin-bottom: var(--space-4) !important;
        }

        .carousel-dots {
          position: absolute;
          left: 50%;
          bottom: var(--space-4);
          transform: translateX(-50%);
          z-index: 15;
          display: flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.35rem 0.65rem;
          border-radius: 999px;
          background: rgba(17, 24, 39, 0.35);
          backdrop-filter: blur(4px);
        }

        .carousel-dot {
          width: 10px;
          height: 10px;
          padding: 0;
          border-radius: 999px;
          border: none;
          background: rgba(255, 255, 255, 0.5);
          cursor: pointer;
          transition: width 0.2s ease, background-color 0.2s ease;
        }

        .carousel-dot.active {
          width: 24px;
          background: var(--white);
        }

        @media (min-width: 769px) {
          .carousel-has-controls .hero-overlay {
            padding-left: calc(var(--space-12) + 42px);
          }
        }

        @media (max-width: 768px) {
          .carousel-has-controls .hero-overlay {
            padding-bottom: calc(var(--space-8) + 28px);
          }

          .carousel-has-controls .carousel-btn {
            top: auto;
            bottom: var(--space-3);
            transform: none;
          }

          .carousel-has-controls .carousel-btn:hover {
            transform: scale(1.05);
          }

          .carousel-has-controls .carousel-btn.prev {
            left: var(--space-3);
          }

          .carousel-has-controls .carousel-btn.next {
            right: var(--space-3);
          }
        }

        @media (max-width: 640px) {
          .pub-hero {
            padding: var(--space-6) 0;
          }

          .carousel {
            min-height: 340px;
          }

          .hero-overlay h2 {
            font-size: var(--font-size-2xl);
          }
        }
      `}</style>
    </section>
  )
}
