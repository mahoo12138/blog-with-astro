import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import gsap from 'gsap';
import { ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import { HOLIDAY_MESSAGES } from '../data/messages';
import {
  clampDay,
  clampMonth,
  verifyBirthdayPair,
  wrapDay,
  wrapMonth,
  type MonthDay,
} from '../utils/birthdayGate';
import { musicBox } from '../utils/musicBox';
import { ChristmasCountdown } from './ChristmasCountdown';

interface BirthdayGateProps {
  visible: boolean;
  onStarbeamsConverge: () => void;
  onUnlocked: () => void;
}

interface CelestialDialProps {
  index: 1 | 2;
  label: string;
  roman: string;
  value: MonthDay;
  disabled: boolean;
  ignited: boolean;
  onChange: (next: MonthDay) => void;
  dialRef: (el: HTMLDivElement | null) => void;
}

const MONTH_TICK_ANGLES = Array.from({ length: 12 }, (_, i) => i * 30);
const DAY_TICK_ANGLES = Array.from({ length: 31 }, (_, i) => (i * 360) / 31);

function CelestialDial({
  index,
  label,
  roman,
  value,
  disabled,
  ignited,
  onChange,
  dialRef,
}: CelestialDialProps) {
  const [monthDraft, setMonthDraft] = useState(
    String(value.month).padStart(2, '0')
  );
  const [dayDraft, setDayDraft] = useState(String(value.day).padStart(2, '0'));

  useEffect(() => {
    setMonthDraft(String(value.month).padStart(2, '0'));
  }, [value.month]);

  useEffect(() => {
    setDayDraft(String(value.day).padStart(2, '0'));
  }, [value.day]);

  const outerRotation = -((value.month - 1) * 30);
  const innerRotation = -((value.day - 1) * (360 / 31));

  const stepMonth = (delta: number) => {
    if (disabled) return;
    musicBox.playDialTick();
    const nextMonth = wrapMonth(value.month + delta);
    const nextDay = clampDay(nextMonth, value.day);
    onChange({ month: nextMonth, day: nextDay });
  };

  const stepDay = (delta: number) => {
    if (disabled) return;
    musicBox.playDialTick();
    const nextDay = wrapDay(value.month, value.day + delta);
    onChange({ month: value.month, day: nextDay });
  };

  const commitMonthDraft = (raw: string) => {
    const digits = raw.replace(/\D/g, '');
    if (!digits) {
      setMonthDraft(String(value.month).padStart(2, '0'));
      return;
    }
    const parsed = clampMonth(parseInt(digits, 10));
    const nextDay = clampDay(parsed, value.day);
    onChange({ month: parsed, day: nextDay });
    setMonthDraft(String(parsed).padStart(2, '0'));
  };

  const commitDayDraft = (raw: string) => {
    const digits = raw.replace(/\D/g, '');
    if (!digits) {
      setDayDraft(String(value.day).padStart(2, '0'));
      return;
    }
    const parsed = clampDay(value.month, parseInt(digits, 10));
    onChange({ month: value.month, day: parsed });
    setDayDraft(String(parsed).padStart(2, '0'));
  };

  const handleMonthKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      stepMonth(1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      stepMonth(-1);
    }
  };

  const handleDayKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      stepDay(1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      stepDay(-1);
    }
  };

  return (
    <div
      ref={dialRef}
      data-testid={`astrolabe-dial-${index}`}
      className="xmas-dial"
    >
      <svg
        viewBox="0 0 240 240"
        className="xmas-dial-svg"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`dialGlow-${index}`} cx="50%" cy="50%" r="50%">
            <stop
              offset="0%"
              stopColor={ignited ? '#FFEAB0' : '#EBD096'}
              stopOpacity={ignited ? '0.28' : '0.11'}
            />
            <stop offset="68%" stopColor="#0E203E" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#040814" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="120" cy="120" r="114" fill={`url(#dialGlow-${index})`} />

        <circle
          cx="120"
          cy="120"
          r="112"
          fill="none"
          stroke={ignited ? '#FFE6A3' : '#EBD096'}
          strokeOpacity={ignited ? '0.68' : '0.24'}
          strokeWidth="0.8"
        />
        <polygon
          points="120,2 124,10 120,16 116,10"
          fill={ignited ? '#FFF6D6' : '#EBD096'}
          fillOpacity={ignited ? '1' : '0.82'}
        />

        <g
          style={{
            transform: `rotate(${outerRotation}deg)`,
            transformOrigin: '120px 120px',
            transition: 'transform 460ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <circle
            cx="120"
            cy="120"
            r="102"
            fill="none"
            stroke="#EBD096"
            strokeOpacity={ignited ? '0.88' : '0.42'}
            strokeWidth="1"
            strokeDasharray="2 5"
          />
          {MONTH_TICK_ANGLES.map((angle, idx) => {
            const major = idx % 3 === 0;
            return (
              <g key={angle} transform={`rotate(${angle} 120 120)`}>
                <line
                  x1="120"
                  y1={major ? '12' : '16'}
                  x2="120"
                  y2="24"
                  stroke={major ? '#F9E3AA' : '#D5BA82'}
                  strokeOpacity={major ? '0.92' : '0.5'}
                  strokeWidth={major ? '1.4' : '0.9'}
                />
                {major && (
                  <circle
                    cx="120"
                    cy="29"
                    r="1.3"
                    fill="#FFEAB0"
                    fillOpacity="0.85"
                  />
                )}
              </g>
            );
          })}
        </g>

        <g
          style={{
            transform: `rotate(${innerRotation}deg)`,
            transformOrigin: '120px 120px',
            transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <circle
            cx="120"
            cy="120"
            r="84"
            fill="none"
            stroke="#A6D8F8"
            strokeOpacity={ignited ? '0.68' : '0.28'}
            strokeWidth="0.9"
          />
          {DAY_TICK_ANGLES.map((angle, idx) => (
            <line
              key={angle}
              x1="120"
              y1="36"
              x2="120"
              y2={idx % 5 === 0 ? '43' : '40'}
              stroke={idx % 5 === 0 ? '#EBD096' : '#A6D8F8'}
              strokeOpacity={idx % 5 === 0 ? '0.78' : '0.35'}
              strokeWidth={idx % 5 === 0 ? '1.1' : '0.75'}
              transform={`rotate(${angle} 120 120)`}
            />
          ))}
        </g>

        <circle
          cx="120"
          cy="120"
          r="74"
          fill="#060D1E"
          fillOpacity="0.86"
          stroke={ignited ? '#FFE6A6' : '#EBD096'}
          strokeOpacity={ignited ? '0.78' : '0.3'}
          strokeWidth="1"
        />
      </svg>

      <div className="xmas-dial-controls">
        <span className="xmas-dial-label">
          {label} {roman}
        </span>

        <div className="xmas-dial-inputs">
          <div className="xmas-dial-col">
            <button
              type="button"
              disabled={disabled}
              onClick={() => stepMonth(1)}
              aria-label={`Star ${index} next month`}
              className="xmas-dial-step"
            >
              <ChevronUp className="xmas-icon-md" aria-hidden="true" />
            </button>
            <input
              type="text"
              inputMode="numeric"
              maxLength={2}
              disabled={disabled}
              aria-label={`Star ${index} month`}
              value={monthDraft}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                setMonthDraft(digits);
                if (digits.length === 2) {
                  const parsed = clampMonth(parseInt(digits, 10));
                  const nextDay = clampDay(parsed, value.day);
                  onChange({ month: parsed, day: nextDay });
                }
              }}
              onBlur={() => commitMonthDraft(monthDraft)}
              onKeyDown={handleMonthKeyDown}
              className="font-display xmas-dial-input"
            />
            <button
              type="button"
              disabled={disabled}
              onClick={() => stepMonth(-1)}
              aria-label={`Star ${index} previous month`}
              className="xmas-dial-step"
            >
              <ChevronDown className="xmas-icon-md" aria-hidden="true" />
            </button>
            <span className="xmas-dial-unit">Mon</span>
          </div>

          <span className="font-display xmas-dial-sep" aria-hidden="true">
            ·
          </span>

          <div className="xmas-dial-col">
            <button
              type="button"
              disabled={disabled}
              onClick={() => stepDay(1)}
              aria-label={`Star ${index} next day`}
              className="xmas-dial-step"
            >
              <ChevronUp className="xmas-icon-md" aria-hidden="true" />
            </button>
            <input
              type="text"
              inputMode="numeric"
              maxLength={2}
              disabled={disabled}
              aria-label={`Star ${index} day`}
              value={dayDraft}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                setDayDraft(digits);
                if (digits.length === 2) {
                  const parsed = clampDay(value.month, parseInt(digits, 10));
                  onChange({ month: value.month, day: parsed });
                }
              }}
              onBlur={() => commitDayDraft(dayDraft)}
              onKeyDown={handleDayKeyDown}
              className="font-display xmas-dial-input"
            />
            <button
              type="button"
              disabled={disabled}
              onClick={() => stepDay(-1)}
              aria-label={`Star ${index} previous day`}
              className="xmas-dial-step"
            >
              <ChevronDown className="xmas-icon-md" aria-hidden="true" />
            </button>
            <span className="xmas-dial-unit">Day</span>
          </div>
        </div>
      </div>
    </div>
  );
}

interface StarbeamGeometry {
  width: number;
  height: number;
  leftPath: string;
  rightPath: string;
  bridgePath: string;
  apexX: number;
  apexY: number;
  leftStart: { x: number; y: number };
  rightStart: { x: number; y: number };
}

function cubicPointAt(
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number },
  t: number
): { x: number; y: number } {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x:
      mt2 * mt * p0.x +
      3 * mt2 * t * p1.x +
      3 * mt * t2 * p2.x +
      t2 * t * p3.x,
    y:
      mt2 * mt * p0.y +
      3 * mt2 * t * p1.y +
      3 * mt * t2 * p2.y +
      t2 * t * p3.y,
  };
}

export function BirthdayGate({
  visible,
  onStarbeamsConverge,
  onUnlocked,
}: BirthdayGateProps) {
  const [starOne, setStarOne] = useState<MonthDay>({ month: 1, day: 1 });
  const [starTwo, setStarTwo] = useState<MonthDay>({ month: 12, day: 25 });
  const [phase, setPhase] = useState<'locked' | 'checking' | 'launching'>(
    'locked'
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [beamGeometry, setBeamGeometry] = useState<StarbeamGeometry | null>(
    null
  );

  const rootRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const dialsWrapRef = useRef<HTMLDivElement>(null);
  const dialOneRef = useRef<HTMLDivElement | null>(null);
  const dialTwoRef = useRef<HTMLDivElement | null>(null);

  const bridgePathRef = useRef<SVGPathElement>(null);
  const leftBeamPathRef = useRef<SVGPathElement>(null);
  const rightBeamPathRef = useRef<SVGPathElement>(null);
  const leftCometRef = useRef<SVGGElement>(null);
  const rightCometRef = useRef<SVGGElement>(null);
  const apexFlareRef = useRef<SVGGElement>(null);

  const curveControlPointsRef = useRef<{
    left: [
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
    ];
    right: [
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
    ];
  } | null>(null);

  const launchTwinStarbeams = useCallback(() => {
    const w = window.innerWidth;
    const h = window.innerHeight;

    const r1 = dialOneRef.current?.getBoundingClientRect();
    const r2 = dialTwoRef.current?.getBoundingClientRect();

    const leftStart = r1
      ? { x: r1.left + r1.width / 2, y: r1.top + r1.height / 2 }
      : { x: w * 0.38, y: h * 0.56 };
    const rightStart = r2
      ? { x: r2.left + r2.width / 2, y: r2.top + r2.height / 2 }
      : { x: w * 0.62, y: h * 0.56 };

    const apexX = w * 0.5;
    const apexY = Math.max(76, h * 0.17);

    const spreadX = Math.min(220, w * 0.17);
    const leftC1 = {
      x: leftStart.x - spreadX * 0.55,
      y: leftStart.y - h * 0.16,
    };
    const leftC2 = {
      x: apexX - spreadX * 0.72,
      y: apexY + h * 0.14,
    };

    const rightC1 = {
      x: rightStart.x + spreadX * 0.55,
      y: rightStart.y - h * 0.16,
    };
    const rightC2 = {
      x: apexX + spreadX * 0.72,
      y: apexY + h * 0.14,
    };

    const midBridgeX = (leftStart.x + rightStart.x) * 0.5;
    const midBridgeY = Math.min(leftStart.y, rightStart.y) - 24;

    curveControlPointsRef.current = {
      left: [leftStart, leftC1, leftC2, { x: apexX, y: apexY }],
      right: [rightStart, rightC1, rightC2, { x: apexX, y: apexY }],
    };

    setBeamGeometry({
      width: w,
      height: h,
      leftPath: `M ${leftStart.x} ${leftStart.y} C ${leftC1.x} ${leftC1.y}, ${leftC2.x} ${leftC2.y}, ${apexX} ${apexY}`,
      rightPath: `M ${rightStart.x} ${rightStart.y} C ${rightC1.x} ${rightC1.y}, ${rightC2.x} ${rightC2.y}, ${apexX} ${apexY}`,
      bridgePath: `M ${leftStart.x} ${leftStart.y} Q ${midBridgeX} ${midBridgeY} ${rightStart.x} ${rightStart.y}`,
      apexX,
      apexY,
      leftStart,
      rightStart,
    });
  }, []);

  useEffect(() => {
    if (
      phase !== 'launching' ||
      !beamGeometry ||
      !curveControlPointsRef.current
    ) {
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      onStarbeamsConverge();
      const timer = window.setTimeout(() => {
        onUnlocked();
      }, 280);
      return () => window.clearTimeout(timer);
    }

    const bridgeEl = bridgePathRef.current;
    const leftPathEl = leftBeamPathRef.current;
    const rightPathEl = rightBeamPathRef.current;
    const leftCometEl = leftCometRef.current;
    const rightCometEl = rightCometRef.current;
    const apexEl = apexFlareRef.current;
    const curves = curveControlPointsRef.current;

    if (
      !bridgeEl ||
      !leftPathEl ||
      !rightPathEl ||
      !leftCometEl ||
      !rightCometEl ||
      !apexEl
    ) {
      onStarbeamsConverge();
      onUnlocked();
      return;
    }

    const bridgeLen = bridgeEl.getTotalLength();
    const leftLen = leftPathEl.getTotalLength();
    const rightLen = rightPathEl.getTotalLength();

    gsap.set(bridgeEl, {
      strokeDasharray: bridgeLen,
      strokeDashoffset: bridgeLen,
      opacity: 0.95,
    });
    gsap.set(leftPathEl, {
      strokeDasharray: leftLen,
      strokeDashoffset: leftLen,
      opacity: 0.95,
    });
    gsap.set(rightPathEl, {
      strokeDasharray: rightLen,
      strokeDashoffset: rightLen,
      opacity: 0.95,
    });
    gsap.set([leftCometEl, rightCometEl], {
      opacity: 0,
      scale: 0.6,
    });
    gsap.set(apexEl, {
      opacity: 0,
      scale: 0.25,
      transformOrigin: 'center center',
    });

    const flightState = { progress: 0 };
    const tl = gsap.timeline();

    tl.to(bridgeEl, {
      strokeDashoffset: 0,
      duration: 0.34,
      ease: 'power2.out',
    });

    if (contentRef.current) {
      tl.to(
        contentRef.current,
        {
          opacity: 0,
          scale: 0.96,
          duration: 0.52,
          ease: 'power2.inOut',
        },
        0.24
      );
    }

    tl.to(
      bridgeEl,
      {
        opacity: 0,
        duration: 0.35,
        ease: 'power1.out',
      },
      0.34
    );

    tl.to(
      [leftCometEl, rightCometEl],
      {
        opacity: 1,
        scale: 1,
        duration: 0.16,
        ease: 'power2.out',
      },
      0.26
    );

    tl.to(
      flightState,
      {
        progress: 1,
        duration: 0.86,
        ease: 'power2.inOut',
        onUpdate: () => {
          const t = flightState.progress;
          const pLeft = cubicPointAt(
            curves.left[0],
            curves.left[1],
            curves.left[2],
            curves.left[3],
            t
          );
          const pRight = cubicPointAt(
            curves.right[0],
            curves.right[1],
            curves.right[2],
            curves.right[3],
            t
          );
          leftCometEl.setAttribute(
            'transform',
            `translate(${pLeft.x.toFixed(1)}, ${pLeft.y.toFixed(1)})`
          );
          rightCometEl.setAttribute(
            'transform',
            `translate(${pRight.x.toFixed(1)}, ${pRight.y.toFixed(1)})`
          );
        },
      },
      0.28
    );

    tl.to(
      leftPathEl,
      {
        strokeDashoffset: 0,
        duration: 0.86,
        ease: 'power2.inOut',
      },
      0.28
    );

    tl.to(
      rightPathEl,
      {
        strokeDashoffset: 0,
        duration: 0.86,
        ease: 'power2.inOut',
      },
      0.28
    );

    tl.add(() => {
      musicBox.playChime(true);
      onStarbeamsConverge();
    }, 1.12);

    tl.to(
      apexEl,
      {
        opacity: 1,
        scale: 1.35,
        duration: 0.24,
        ease: 'power2.out',
      },
      1.12
    );

    tl.to(
      [leftPathEl, rightPathEl, leftCometEl, rightCometEl],
      {
        opacity: 0,
        duration: 0.38,
        ease: 'power2.out',
      },
      1.14
    );

    tl.to(
      apexEl,
      {
        opacity: 0,
        scale: 1.9,
        duration: 0.42,
        ease: 'power2.out',
      },
      1.32
    );

    if (rootRef.current) {
      tl.to(
        rootRef.current,
        {
          opacity: 0,
          duration: 0.44,
          ease: 'power2.out',
        },
        1.22
      );
    }

    tl.add(() => {
      onUnlocked();
    }, 1.68);

    return () => {
      tl.kill();
    };
  }, [beamGeometry, onStarbeamsConverge, onUnlocked, phase]);

  if (!visible) {
    return null;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (phase !== 'locked') return;

    // Prime Web Audio synchronously inside the click/submit gesture before any await
    musicBox.prime();

    setPhase('checking');
    setErrorMessage(null);

    const matched = await verifyBirthdayPair(starOne, starTwo);
    if (matched) {
      musicBox.playUnlockFanfare();
      setPhase('launching');
      launchTwinStarbeams();
      return;
    }

    setPhase('locked');
    setErrorMessage(HOLIDAY_MESSAGES.gateError);

    if (dialsWrapRef.current) {
      gsap.fromTo(
        dialsWrapRef.current,
        { x: 0 },
        {
          keyframes: [
            { x: -9, duration: 0.06 },
            { x: 9, duration: 0.06 },
            { x: -6, duration: 0.06 },
            { x: 6, duration: 0.06 },
            { x: -2, duration: 0.05 },
            { x: 0, duration: 0.05 },
          ],
          ease: 'power2.out',
          overwrite: 'auto',
        }
      );
    }
  };

  const controlsDisabled = phase !== 'locked';
  const ignited = phase === 'launching';

  return (
    <div
      ref={rootRef}
      data-testid="birthday-gate"
      className="xmas-gate"
    >
      <div ref={contentRef} className="xmas-gate-content">
        <ChristmasCountdown variant="gate" className="xmas-gate-countdown" />

        <p className="xmas-gate-kicker">{HOLIDAY_MESSAGES.gateKicker}</p>

        <h1 className="font-display xmas-gate-title">
          {HOLIDAY_MESSAGES.gateTitle}
        </h1>

        <p className="xmas-gate-subtitle">{HOLIDAY_MESSAGES.gateSubtitle}</p>

        <form onSubmit={handleSubmit} className="xmas-gate-form">
          <div ref={dialsWrapRef} className="xmas-dials-row">
            <CelestialDial
              index={1}
              label="Star"
              roman="I"
              value={starOne}
              disabled={controlsDisabled}
              ignited={ignited}
              onChange={(next) => {
                setStarOne(next);
                if (errorMessage) setErrorMessage(null);
              }}
              dialRef={(el) => {
                dialOneRef.current = el;
              }}
            />

            <div aria-hidden="true" className="xmas-dial-connector">
              <svg viewBox="0 0 64 24" className="xmas-dial-connector-svg">
                <line
                  x1="2"
                  y1="12"
                  x2="24"
                  y2="12"
                  stroke="currentColor"
                  strokeOpacity={ignited ? '0.9' : '0.35'}
                  strokeWidth="0.9"
                  strokeDasharray="2 3"
                />
                <polygon
                  points="32,5 34.2,9.8 39,12 34.2,14.2 32,19 29.8,14.2 25,12 29.8,9.8"
                  fill="currentColor"
                  fillOpacity={ignited ? '1' : '0.75'}
                />
                <line
                  x1="40"
                  y1="12"
                  x2="62"
                  y2="12"
                  stroke="currentColor"
                  strokeOpacity={ignited ? '0.9' : '0.35'}
                  strokeWidth="0.9"
                  strokeDasharray="2 3"
                />
              </svg>
            </div>

            <CelestialDial
              index={2}
              label="Star"
              roman="II"
              value={starTwo}
              disabled={controlsDisabled}
              ignited={ignited}
              onChange={(next) => {
                setStarTwo(next);
                if (errorMessage) setErrorMessage(null);
              }}
              dialRef={(el) => {
                dialTwoRef.current = el;
              }}
            />
          </div>

          <div className="xmas-gate-feedback" aria-live="polite">
            {errorMessage && (
              <p
                data-testid="birthday-gate-error"
                className="xmas-gate-error"
              >
                {errorMessage}
              </p>
            )}
            {phase === 'launching' && (
              <p className="font-display xmas-gate-launching">
                {HOLIDAY_MESSAGES.gateLaunching}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={controlsDisabled}
            data-testid="birthday-gate-submit"
            className="xmas-gate-submit"
          >
            <Sparkles className="xmas-icon-sm xmas-icon-gold" aria-hidden="true" />
            <span>{HOLIDAY_MESSAGES.gateButton}</span>
          </button>

          <p className="xmas-gate-hint">
            Turn the rings or enter month &amp; day in either order
          </p>
        </form>
      </div>

      {beamGeometry && (
        <svg
          data-testid="twin-starbeams-overlay"
          viewBox={`0 0 ${beamGeometry.width} ${beamGeometry.height}`}
          className="xmas-starbeams-overlay"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="beamGradGold" x1="0%" y1="100%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="#EBD096" stopOpacity="0.15" />
              <stop offset="55%" stopColor="#FFE6A3" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#FFFDF5" stopOpacity="1" />
            </linearGradient>
            <radialGradient id="cometCore" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="35%" stopColor="#FFE8A8" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#EBD096" stopOpacity="0" />
            </radialGradient>
            <filter id="beamSoftGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <path
            ref={bridgePathRef}
            d={beamGeometry.bridgePath}
            fill="none"
            stroke="#FFE6A8"
            strokeWidth="1.6"
            strokeLinecap="round"
            filter="url(#beamSoftGlow)"
          />

          <path
            ref={leftBeamPathRef}
            d={beamGeometry.leftPath}
            fill="none"
            stroke="url(#beamGradGold)"
            strokeWidth="2.8"
            strokeLinecap="round"
            filter="url(#beamSoftGlow)"
          />
          <path
            ref={rightBeamPathRef}
            d={beamGeometry.rightPath}
            fill="none"
            stroke="url(#beamGradGold)"
            strokeWidth="2.8"
            strokeLinecap="round"
            filter="url(#beamSoftGlow)"
          />

          <g
            ref={leftCometRef}
            transform={`translate(${beamGeometry.leftStart.x}, ${beamGeometry.leftStart.y})`}
          >
            <circle cx="0" cy="0" r="18" fill="url(#cometCore)" />
            <polygon
              points="0,-13 2.5,-2.5 13,0 2.5,2.5 0,13 -2.5,2.5 -13,0 -2.5,-2.5"
              fill="#FFFDF5"
            />
          </g>

          <g
            ref={rightCometRef}
            transform={`translate(${beamGeometry.rightStart.x}, ${beamGeometry.rightStart.y})`}
          >
            <circle cx="0" cy="0" r="18" fill="url(#cometCore)" />
            <polygon
              points="0,-13 2.5,-2.5 13,0 2.5,2.5 0,13 -2.5,2.5 -13,0 -2.5,-2.5"
              fill="#FFFDF5"
            />
          </g>

          <g
            ref={apexFlareRef}
            transform={`translate(${beamGeometry.apexX}, ${beamGeometry.apexY})`}
          >
            <circle cx="0" cy="0" r="56" fill="url(#cometCore)" />
            <polygon
              points="0,-42 4.5,-5 42,0 4.5,5 0,42 -4.5,5 -42,0 -4.5,-5"
              fill="#FFFBF0"
            />
          </g>
        </svg>
      )}
    </div>
  );
}
