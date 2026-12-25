import { useEffect, useState } from 'react';
import {
  getChristmasCountdown,
  padTwo,
  type ChristmasCountdownState,
} from '../utils/christmasCountdown';

interface ChristmasCountdownProps {
  variant?: 'gate' | 'header';
  className?: string;
}

/**
 * December-only live Christmas countdown.
 * Automatically hides itself from January through November.
 */
export function ChristmasCountdown({
  variant = 'gate',
  className = '',
}: ChristmasCountdownProps) {
  const [countdown, setCountdown] = useState<ChristmasCountdownState>(() =>
    getChristmasCountdown(new Date())
  );

  useEffect(() => {
    if (!countdown.visible) return;
    const intervalId = window.setInterval(() => {
      setCountdown(getChristmasCountdown(new Date()));
    }, 1000);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [countdown.visible]);

  if (!countdown.visible) {
    return null;
  }

  const isCounting =
    countdown.phase === 'countdown' || countdown.phase === 'eve';

  if (variant === 'header') {
    return (
      <div
        data-testid="christmas-countdown-header"
        className={`xmas-countdown-header ${className}`}
      >
        {isCounting ? (
          <>
            <span className="xmas-cd-h-label">{countdown.shortLabel}</span>
            <span className="xmas-cd-h-dot" aria-hidden="true">
              ·
            </span>
            <span className="xmas-cd-h-time">
              {countdown.days}d · {padTwo(countdown.hours)}h ·{' '}
              {padTwo(countdown.minutes)}m · {padTwo(countdown.seconds)}s
            </span>
          </>
        ) : (
          <span className="font-display xmas-cd-h-headline">
            {countdown.headline}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="christmas-countdown-gate"
      className={`xmas-countdown-gate ${className}`}
    >
      <div className="xmas-cd-g-top">
        <span className="xmas-cd-g-rule xmas-cd-g-rule-l" />
        <span>{countdown.headline}</span>
        <span className="xmas-cd-g-rule xmas-cd-g-rule-r" />
      </div>

      {isCounting && (
        <div aria-live="off" className="font-display xmas-cd-g-row">
          <span className="xmas-cd-g-unit-wrap">
            <span className="xmas-cd-g-num">{countdown.days}</span>
            <span className="font-sans xmas-cd-g-unit">d</span>
          </span>
          <span className="xmas-cd-g-dot" aria-hidden="true">
            ·
          </span>
          <span className="xmas-cd-g-unit-wrap">
            <span className="xmas-cd-g-num">{padTwo(countdown.hours)}</span>
            <span className="font-sans xmas-cd-g-unit">h</span>
          </span>
          <span className="xmas-cd-g-dot" aria-hidden="true">
            ·
          </span>
          <span className="xmas-cd-g-unit-wrap">
            <span className="xmas-cd-g-num">{padTwo(countdown.minutes)}</span>
            <span className="font-sans xmas-cd-g-unit">m</span>
          </span>
          <span className="xmas-cd-g-dot" aria-hidden="true">
            ·
          </span>
          <span className="xmas-cd-g-unit-wrap">
            <span className="xmas-cd-g-num">{padTwo(countdown.seconds)}</span>
            <span className="font-sans xmas-cd-g-unit">s</span>
          </span>
        </div>
      )}
    </div>
  );
}
