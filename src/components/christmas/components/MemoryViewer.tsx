import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { Memory } from '../data/memories';

interface MemoryViewerProps {
  memories: Memory[];
  activeIndex: number | null;
  onClose: () => void;
  onSelectIndex: (index: number) => void;
}

/**
 * Curated dreamy twilight winter illustration rendered smoothly whenever
 * an external placeholder image cannot load (offline or blocked network).
 */
function MemoryFallbackArt({ memory }: { memory: Memory }) {
  const { skyTop, skyBottom, accent } = memory.fallbackPalette;
  const gradId = `sky-${memory.id}`;

  return (
    <div
      data-testid="memory-fallback-art"
      className="xmas-mem-fallback"
      style={{
        background: `linear-gradient(180deg, ${skyTop} 0%, ${skyBottom} 100%)`,
      }}
    >
      <svg
        viewBox="0 0 300 400"
        preserveAspectRatio="xMidYMid slice"
        className="xmas-mem-fallback-svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={skyTop} />
            <stop offset="100%" stopColor={skyBottom} />
          </linearGradient>
        </defs>
        <rect width="300" height="400" fill={`url(#${gradId})`} />

        <circle cx="58" cy="74" r="2.2" fill={accent} opacity="0.88" />
        <circle cx="122" cy="52" r="1.5" fill="#FFFFFF" opacity="0.72" />
        <circle cx="226" cy="88" r="2.8" fill={accent} opacity="0.8" />
        <circle cx="190" cy="128" r="1.4" fill="#FFFFFF" opacity="0.65" />
        <circle cx="88" cy="144" r="1.8" fill="#D5EAFF" opacity="0.6" />
        <circle cx="252" cy="158" r="1.6" fill={accent} opacity="0.7" />
        <circle cx="150" cy="112" r="24" fill={accent} opacity="0.14" />
        <circle cx="150" cy="112" r="9" fill={accent} opacity="0.28" />

        <path
          d="M150 96 L152.5 109.5 L166 112 L152.5 114.5 L150 128 L147.5 114.5 L134 112 L147.5 109.5 Z"
          fill="#FFF8EA"
          opacity="0.92"
        />

        <path
          d="M0 318 Q85 288 165 314 T300 302 L300 400 L0 400 Z"
          fill="#091324"
          opacity="0.72"
        />
        <path
          d="M34 330 L48 278 L62 330 Z M68 334 L86 266 L104 334 Z M208 326 L224 274 L240 326 Z M242 332 L262 260 L282 332 Z"
          fill="#07101E"
          opacity="0.86"
        />
        <path
          d="M0 342 Q125 322 220 342 T300 338 L300 400 L0 400 Z"
          fill="#DCE8F6"
          opacity="0.18"
        />
      </svg>

      <div className="xmas-mem-fallback-copy">
        <p className="font-display xmas-mem-fallback-title">{memory.title}</p>
        <p className="xmas-mem-fallback-date">{memory.date}</p>
      </div>
    </div>
  );
}

export function MemoryViewer({
  memories,
  activeIndex,
  onClose,
  onSelectIndex,
}: MemoryViewerProps) {
  const isOpen = activeIndex !== null && memories[activeIndex] !== undefined;
  const memory = isOpen ? memories[activeIndex] : null;

  const backdropRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const touchStartXRef = useRef<number | null>(null);
  const slideDirRef = useRef<number>(0);

  const [imgStatus, setImgStatus] = useState<'loading' | 'loaded' | 'error'>(
    'loading'
  );

  useEffect(() => {
    if (!memory) return;
    setImgStatus(memory.image ? 'loading' : 'error');
  }, [memory?.id, memory?.image]);

  useEffect(() => {
    if (!isOpen || !backdropRef.current || !cardRef.current) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      gsap.set(backdropRef.current, { opacity: 1 });
      gsap.set(cardRef.current, { opacity: 1, scale: 1, x: 0, y: 0 });
      return;
    }

    const dir = slideDirRef.current;
    gsap.fromTo(
      backdropRef.current,
      { opacity: 0 },
      { opacity: 1, duration: 0.35, ease: 'power2.out', overwrite: 'auto' }
    );

    if (dir === 0) {
      gsap.fromTo(
        cardRef.current,
        { opacity: 0, scale: 0.9, y: 26, rotate: -1.4 },
        {
          opacity: 1,
          scale: 1,
          y: 0,
          rotate: -0.6,
          duration: 0.52,
          ease: 'power3.out',
          overwrite: 'auto',
        }
      );
    } else {
      gsap.fromTo(
        cardRef.current,
        { opacity: 0, x: dir * 42, scale: 0.97, rotate: dir * 1.1 },
        {
          opacity: 1,
          x: 0,
          scale: 1,
          rotate: -0.6,
          duration: 0.38,
          ease: 'power3.out',
          overwrite: 'auto',
        }
      );
    }
    slideDirRef.current = 0;
  }, [isOpen, activeIndex]);

  useEffect(() => {
    if (!isOpen || activeIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        slideDirRef.current = 1;
        onSelectIndex((activeIndex + 1) % memories.length);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        slideDirRef.current = -1;
        onSelectIndex((activeIndex - 1 + memories.length) % memories.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, activeIndex, memories.length, onClose, onSelectIndex]);

  if (!isOpen || !memory || activeIndex === null) {
    return null;
  }

  const goPrev = () => {
    slideDirRef.current = -1;
    onSelectIndex((activeIndex - 1 + memories.length) % memories.length);
  };

  const goNext = () => {
    slideDirRef.current = 1;
    onSelectIndex((activeIndex + 1) % memories.length);
  };

  const isLandscape = memory.aspect === 'landscape';

  return (
    <div
      ref={backdropRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Memory: ${memory.title}`}
      data-testid="memory-viewer"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      onTouchStart={(e) => {
        touchStartXRef.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartXRef.current === null) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
        const deltaX = endX - touchStartXRef.current;
        touchStartXRef.current = null;
        if (Math.abs(deltaX) > 48) {
          if (deltaX < 0) goNext();
          else goPrev();
        }
      }}
      className="xmas-viewer-backdrop"
    >
      <div
        className={`xmas-viewer-stage ${
          isLandscape ? 'is-landscape' : 'is-portrait'
        }`}
      >
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous memory"
          className="xmas-viewer-arrow xmas-viewer-arrow-desktop"
        >
          <ChevronLeft className="xmas-icon-lg" aria-hidden="true" />
        </button>

        <div
          ref={cardRef}
          className={`xmas-polaroid ${
            isLandscape ? 'is-landscape' : 'is-portrait'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close memory"
            className="xmas-polaroid-close"
          >
            <X className="xmas-icon-md" aria-hidden="true" />
          </button>

          <div
            className={`xmas-polaroid-aperture ${
              isLandscape ? 'is-landscape' : 'is-portrait'
            }`}
          >
            {imgStatus === 'loading' && memory.image && (
              <div
                aria-hidden="true"
                className="memory-skeleton xmas-polaroid-skeleton"
              />
            )}

            {!memory.image || imgStatus === 'error' ? (
              <MemoryFallbackArt memory={memory} />
            ) : (
              <img
                key={memory.id}
                src={memory.image}
                alt={`${memory.title} — ${memory.caption}`}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                style={{
                  objectPosition: memory.objectPosition ?? '50% 50%',
                }}
                onLoad={() => setImgStatus('loaded')}
                onError={() => setImgStatus('error')}
                className={`xmas-polaroid-img ${
                  imgStatus === 'loaded' ? 'is-loaded' : ''
                }`}
              />
            )}
          </div>

          <div className="xmas-polaroid-chin">
            <div className="xmas-polaroid-head">
              <h2 className="font-display xmas-polaroid-title">
                {memory.title}
              </h2>
              <span className="xmas-polaroid-date">{memory.date}</span>
            </div>

            <p className="xmas-polaroid-caption">{memory.caption}</p>

            <div className="xmas-polaroid-footer">
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous memory"
                className="xmas-polaroid-nav-mobile"
              >
                <ChevronLeft className="xmas-icon-md" aria-hidden="true" />
                <span>Prev</span>
              </button>

              <span className="xmas-polaroid-counter">
                {String(activeIndex + 1).padStart(2, '0')} /{' '}
                {String(memories.length).padStart(2, '0')}
              </span>

              <button
                type="button"
                onClick={goNext}
                aria-label="Next memory"
                className="xmas-polaroid-nav-mobile"
              >
                <span>Next</span>
                <ChevronRight className="xmas-icon-md" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={goNext}
          aria-label="Next memory"
          className="xmas-viewer-arrow xmas-viewer-arrow-desktop"
        >
          <ChevronRight className="xmas-icon-lg" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
