import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ChevronDown, ChevronUp, RotateCcw, Sparkles } from 'lucide-react';
import { BirthdayGate } from './components/BirthdayGate';
import { ChristmasCountdown } from './components/ChristmasCountdown';
import { ChristmasScene } from './components/ChristmasScene';
import { LoadingScreen } from './components/LoadingScreen';
import { MemoryViewer } from './components/MemoryViewer';
import { MusicControl } from './components/MusicControl';
import { createMemories, generateSessionSeed } from './data/memories';
import { HOLIDAY_MESSAGES } from './data/messages';
import { musicBox } from './utils/musicBox';
import './christmas.css';

interface ChristmasAppProps {
  memoryImages: Record<string, string>;
}

export default function ChristmasApp({ memoryImages }: ChristmasAppProps) {
  const memories = useMemo(
    () => createMemories(generateSessionSeed(), memoryImages),
    [memoryImages]
  );

  const skipIntro = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1';
  }, []);

  const [sceneReady, setSceneReady] = useState(false);
  const [ceremonyStarted, setCeremonyStarted] = useState(skipIntro);
  const [isUnlocked, setIsUnlocked] = useState(skipIntro);
  const [introFinished, setIntroFinished] = useState(skipIntro);
  const [activeMemoryIndex, setActiveMemoryIndex] = useState<number | null>(
    null
  );
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(true);
  const [replayToken, setReplayToken] = useState(0);

  const headerRef = useRef<HTMLElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!introFinished || !isUnlocked) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (headerRef.current) {
      if (prefersReduced || skipIntro) {
        gsap.set(headerRef.current.children, { opacity: 1, y: 0 });
      } else {
        gsap.fromTo(
          headerRef.current.children,
          { opacity: 0, y: 18 },
          {
            opacity: 1,
            y: 0,
            duration: 1.05,
            stagger: 0.16,
            ease: 'power2.out',
            overwrite: 'auto',
          }
        );
      }
    }

    if (footerRef.current) {
      if (prefersReduced || skipIntro) {
        gsap.set(footerRef.current, { opacity: 1, y: 0 });
      } else {
        gsap.fromTo(
          footerRef.current,
          { opacity: 0, y: 14 },
          {
            opacity: 1,
            y: 0,
            duration: 0.95,
            delay: 0.35,
            ease: 'power2.out',
            overwrite: 'auto',
          }
        );
      }
    }
  }, [introFinished, isUnlocked, skipIntro]);

  useEffect(() => {
    return () => {
      musicBox.dispose();
    };
  }, []);

  const handleStarbeamsConverge = useCallback(() => {
    setCeremonyStarted(true);
    musicBox.start().then((started) => {
      if (started) {
        setMusicPlaying(true);
      }
    });
  }, []);

  const handleGateUnlocked = useCallback(() => {
    setCeremonyStarted(true);
    setIsUnlocked(true);
  }, []);

  const handleSelectMemoryById = useCallback(
    (memoryId: string) => {
      if (!isUnlocked) return;
      const idx = memories.findIndex((m) => m.id === memoryId);
      if (idx !== -1) {
        musicBox.playChime(false);
        setActiveMemoryIndex(idx);
      }
    },
    [isUnlocked, memories]
  );

  const handleToggleMusic = useCallback(async () => {
    const nextState = await musicBox.toggle();
    setMusicPlaying(nextState);
  }, []);

  const handleReplayIntro = useCallback(() => {
    setActiveMemoryIndex(null);
    setIntroFinished(false);
    setReplayToken((prev) => prev + 1);
  }, []);

  const handleStarBurst = useCallback(() => {
    musicBox.playChime(true);
  }, []);

  const selectedMemoryId =
    isUnlocked && activeMemoryIndex !== null
      ? (memories[activeMemoryIndex]?.id ?? null)
      : null;

  const showMainOverlay =
    isUnlocked && introFinished && activeMemoryIndex === null;

  return (
    <div className="xmas-root" data-pagefind-ignore>
      <ChristmasScene
        memories={memories}
        selectedMemoryId={selectedMemoryId}
        locked={!ceremonyStarted}
        skipIntro={skipIntro}
        replayToken={replayToken}
        onSceneReady={() => setSceneReady(true)}
        onIntroComplete={() => setIntroFinished(true)}
        onSelectMemory={handleSelectMemoryById}
        onStarBurst={handleStarBurst}
      />

      <LoadingScreen visible={!sceneReady} />

      {!isUnlocked && (
        <BirthdayGate
          visible={sceneReady}
          onStarbeamsConverge={handleStarbeamsConverge}
          onUnlocked={handleGateUnlocked}
        />
      )}

      <header
        ref={headerRef}
        className={`xmas-header ${showMainOverlay ? 'is-visible' : ''}`}
      >
        <p className="xmas-header-date">{HOLIDAY_MESSAGES.dateLabel}</p>

        <ChristmasCountdown variant="header" className="xmas-header-countdown" />

        {isUnlocked || !sceneReady ? (
          <h1 className="font-display xmas-header-title">
            {HOLIDAY_MESSAGES.title}
          </h1>
        ) : (
          <p className="font-display xmas-header-title" aria-hidden="true">
            {HOLIDAY_MESSAGES.title}
          </p>
        )}

        <p className="font-display xmas-header-subtitle">
          {HOLIDAY_MESSAGES.subtitle}
        </p>

        <p className="xmas-header-blessing">{HOLIDAY_MESSAGES.blessing}</p>
      </header>

      <div
        ref={footerRef}
        className={`xmas-footer ${showMainOverlay ? 'is-visible' : ''}`}
      >
        <p className="font-display xmas-footer-line">
          {HOLIDAY_MESSAGES.footerLine}
        </p>

        <div className="xmas-dock-wrap">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            aria-expanded={!dockCollapsed}
            aria-label={dockCollapsed ? 'Show controls' : 'Hide controls'}
            className="xmas-dock-toggle"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="xmas-icon-sm" aria-hidden="true" />
                <span>Show</span>
              </>
            ) : (
              <>
                <ChevronDown className="xmas-icon-sm" aria-hidden="true" />
                <span>Hide</span>
              </>
            )}
          </button>

          {!dockCollapsed && (
            <nav aria-label="Scene actions" className="xmas-dock">
              <button
                type="button"
                onClick={() => {
                  musicBox.playChime(false);
                  setActiveMemoryIndex(0);
                }}
                className="xmas-dock-btn xmas-dock-memories"
              >
                <Sparkles className="xmas-icon-md xmas-icon-gold" aria-hidden="true" />
                <span>Memories ({memories.length})</span>
              </button>

              <span className="xmas-dock-divider" aria-hidden="true" />

              <MusicControl
                isPlaying={musicPlaying}
                onToggle={handleToggleMusic}
              />

              <span className="xmas-dock-divider" aria-hidden="true" />

              <button
                type="button"
                onClick={handleReplayIntro}
                aria-label="Replay opening animation"
                className="xmas-dock-btn xmas-dock-replay"
              >
                <RotateCcw className="xmas-icon-sm" aria-hidden="true" />
                <span>Replay</span>
              </button>
            </nav>
          )}
        </div>
      </div>

      {isUnlocked && (
        <MemoryViewer
          memories={memories}
          activeIndex={activeMemoryIndex}
          onClose={() => setActiveMemoryIndex(null)}
          onSelectIndex={(idx) => {
            musicBox.playChime(false);
            setActiveMemoryIndex(idx);
          }}
        />
      )}
    </div>
  );
}
