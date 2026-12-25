import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { HOLIDAY_MESSAGES } from '../data/messages';

interface LoadingScreenProps {
  visible: boolean;
}

export function LoadingScreen({ visible }: LoadingScreenProps) {
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = overlayRef.current;
    if (!el) return;

    if (!visible) {
      gsap.to(el, {
        opacity: 0,
        duration: 0.9,
        ease: 'power2.out',
        onComplete: () => {
          el.style.pointerEvents = 'none';
          el.style.display = 'none';
        },
      });
    }
  }, [visible]);

  return (
    <div
      ref={overlayRef}
      data-testid="loading-screen"
      className="xmas-loading"
      aria-live="polite"
    >
      <div className="xmas-loading-inner">
        <svg
          width="36"
          height="36"
          viewBox="0 0 36 36"
          fill="none"
          aria-hidden="true"
          className="xmas-loading-star"
        >
          <path
            d="M18 2L20.8 14.2L33 17L20.8 19.8L18 32L15.2 19.8L3 17L15.2 14.2L18 2Z"
            fill="currentColor"
            fillOpacity="0.9"
          />
        </svg>
        <p className="font-display xmas-loading-line">
          {HOLIDAY_MESSAGES.loadingLine}
        </p>
      </div>
    </div>
  );
}
