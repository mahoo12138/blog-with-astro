import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three/webgpu';
import { INTRO_CONFIG, TREE_CONFIG } from '../app/config';
import type { Memory } from '../data/memories';
import { createChristmasCamera, applyResponsiveCameraPosition } from '../scene/camera';
import { createPostProcessingPipeline } from '../scene/effects/Bloom';
import { setupSceneLighting } from '../scene/effects/Lighting';
import { createWinterEnvironment } from '../scene/environment';
import { createCameraControls } from '../scene/interaction/CameraControls';
import {
  attachSceneRaycaster,
  type HoverPayload,
} from '../scene/interaction/Raycaster';
import { createExplosionParticles } from '../scene/particles/ExplosionParticles';
import { createSnowParticles } from '../scene/particles/SnowParticles';
import { createStardustParticles } from '../scene/particles/StardustParticles';
import {
  createChristmasRenderer,
  scheduleAfterSoftwareDraw,
  type RendererBackendType,
} from '../scene/renderer';
import { createSceneTextures } from '../scene/textures';
import { createChristmasTree } from '../scene/tree/ChristmasTree';
import { evaluatePineRadius } from '../scene/tree/treeDistribution';
import {
  AdaptivePerformanceMonitor,
  QUALITY_PROFILES,
  detectDeviceHints,
  selectInitialQualityTier,
} from '../utils/qualityConfig';

interface ChristmasSceneProps {
  memories: Memory[];
  selectedMemoryId: string | null;
  locked: boolean;
  skipIntro: boolean;
  replayToken: number;
  onSceneReady: () => void;
  onIntroComplete: () => void;
  onSelectMemory: (memoryId: string) => void;
  onStarBurst: () => void;
}

const _tmpVec = new THREE.Vector3();

/**
 * Graceful static winter night fallback rendered only if both WebGPU and WebGL fail entirely.
 */
function StaticWinterFallback({
  memories,
  onSelectMemory,
}: {
  memories: Memory[];
  onSelectMemory: (id: string) => void;
}) {
  return (
    <div
      data-testid="static-winter-fallback"
      className="xmas-static-fallback"
    >
      <svg
        viewBox="0 0 400 500"
        className="xmas-static-tree-svg"
        aria-label="Illustrated starry Christmas tree"
      >
        <path
          d="M200 42 L205 56 L220 58 L208 67 L212 82 L200 73 L188 82 L192 67 L180 58 L195 56 Z"
          fill="#F5D78E"
        />
        <path
          d="M200 84 L128 212 L156 212 L106 318 L142 318 L84 424 L316 424 L258 318 L294 318 L244 212 L272 212 Z"
          fill="#0F4E38"
          fillOpacity="0.88"
        />
        {memories.map((m, idx) => {
          const row = idx / memories.length;
          const cy = 128 + row * 265;
          const spread = (row * 0.78 + 0.14) * 95;
          const cx = 200 + Math.sin(idx * 2.1) * spread;
          return (
            <g
              key={m.id}
              onClick={() => onSelectMemory(m.id)}
              className="cursor-pointer"
            >
              <circle cx={cx} cy={cy} r="10" fill="#F4D38B" fillOpacity="0.22" />
              <circle cx={cx} cy={cy} r="4.5" fill="#FFE6A8" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function ChristmasScene({
  memories,
  selectedMemoryId,
  locked,
  skipIntro,
  replayToken,
  onSceneReady,
  onIntroComplete,
  onSelectMemory,
  onStarBurst,
}: ChristmasSceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [hoverInfo, setHoverInfo] = useState<HoverPayload | null>(null);
  const [sceneState, setSceneState] = useState<
    'loading' | 'intro' | 'ready' | 'fallback'
  >('loading');
  const [backendAttr, setBackendAttr] = useState<
    RendererBackendType | 'static-fallback'
  >('webgpu');

  // Keep latest React callbacks & props in refs so the 3D WebGPU/WebGL canvas mounts once and never resets
  const callbacksRef = useRef({
    onSceneReady,
    onIntroComplete,
    onSelectMemory,
    onStarBurst,
  });
  callbacksRef.current = {
    onSceneReady,
    onIntroComplete,
    onSelectMemory,
    onStarBurst,
  };

  const pausedRef = useRef<boolean>(false);
  pausedRef.current = selectedMemoryId !== null;

  const lockedRef = useRef<boolean>(locked);
  const prevLockedRef = useRef<boolean>(locked);
  lockedRef.current = locked;

  const sceneActionsRef = useRef<{
    triggerMemoryEffect: (memoryId: string) => void;
    replayIntro: () => void;
    beginUnlockCeremony: () => void;
  }>({
    triggerMemoryEffect: () => {},
    replayIntro: () => {},
    beginUnlockCeremony: () => {},
  });

  // Trigger golden halo + particle scatter whenever selectedMemoryId changes
  useEffect(() => {
    if (selectedMemoryId) {
      sceneActionsRef.current.triggerMemoryEffect(selectedMemoryId);
    }
  }, [selectedMemoryId]);

  // Hand off from the Twin Starbeams convergence into the 3D tree gathering ceremony
  useEffect(() => {
    if (prevLockedRef.current && !locked) {
      sceneActionsRef.current.beginUnlockCeremony();
    }
    prevLockedRef.current = locked;
  }, [locked]);

  // Replay opening ceremony when requested from UI
  useEffect(() => {
    if (replayToken > 0) {
      sceneActionsRef.current.replayIntro();
    }
  }, [replayToken]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    const swTimerRef = { current: 0 };
    let cleanupCallbacks: Array<() => void> = [];

    const hints = detectDeviceHints();
    const initialTier = selectInitialQualityTier(hints);
    const profile = QUALITY_PROFILES[initialTier];
    const reducedMotion = Boolean(hints.prefersReducedMotion);

    async function bootstrapScene() {
      if (!container || disposed) return;

      let rendererHandle;
      try {
        rendererHandle = await createChristmasRenderer(
          container,
          profile.maxPixelRatio,
          () => {
            if (!disposed) {
              setSceneState('fallback');
            }
          }
        );
      } catch {
        if (!disposed) {
          setBackendAttr('static-fallback');
          setSceneState('fallback');
          callbacksRef.current.onSceneReady();
          callbacksRef.current.onIntroComplete();
        }
        return;
      }

      if (disposed) {
        rendererHandle.dispose();
        return;
      }

      setBackendAttr(rendererHandle.backendType);

      const width = Math.max(1, container.clientWidth || window.innerWidth);
      const height = Math.max(1, container.clientHeight || window.innerHeight);

      const scene = new THREE.Scene();
      const camera = createChristmasCamera(width, height);
      const textures = createSceneTextures();

      const lighting = setupSceneLighting(
        scene,
        rendererHandle.renderer,
        rendererHandle.isNodeRenderer,
        rendererHandle.isSoftwareGl,
        profile.shadowMapSize
      );

      const environment = createWinterEnvironment(
        scene,
        textures,
        profile.starfieldCount,
        rendererHandle.isNodeRenderer
      );

      const christmasTree = createChristmasTree(
        scene,
        memories,
        profile,
        textures,
        rendererHandle.isNodeRenderer,
        rendererHandle.supportsCompute
      );

      const snow = createSnowParticles(
        profile.snowCount,
        textures,
        rendererHandle.isNodeRenderer,
        rendererHandle.supportsCompute
      );
      scene.add(snow.object);

      const stardust = createStardustParticles(
        profile.stardustCount,
        textures,
        rendererHandle.isNodeRenderer,
        rendererHandle.supportsCompute
      );
      scene.add(stardust.object);

      const explosion = createExplosionParticles(
        profile.explosionCount,
        textures,
        rendererHandle.isNodeRenderer,
        rendererHandle.supportsCompute
      );
      scene.add(explosion.object);

      const postProcessing = rendererHandle.isNodeRenderer
        ? createPostProcessingPipeline(
            rendererHandle.renderer as THREE.WebGPURenderer,
            scene,
            camera,
            profile,
            rendererHandle.isSoftwareGl
          )
        : null;

      const cameraControls = createCameraControls(
        camera,
        rendererHandle.domElement,
        rendererHandle.isSoftwareGl
      );

      // Intro ceremony state
      const startImmediately =
        !lockedRef.current && (skipIntro || reducedMotion);
      let introTime = startImmediately ? INTRO_CONFIG.totalDuration + 0.5 : 0;
      let introStarFired = startImmediately;
      let introUiSignaled = startImmediately;
      let totalElapsed = startImmediately ? 10 : 0;
      let nextMicroBurst = 5.2;

      const triggerMemoryEffect = (memoryId: string) => {
        christmasTree.decorations.pulseOrnament(memoryId);
        if (christmasTree.decorations.getOrnamentWorldPosition(memoryId, _tmpVec)) {
          christmasTree.particles.triggerLocalScatter(_tmpVec);
          explosion.triggerBurst(_tmpVec, 0.92, 0xf8de9c);
        }
      };

      const triggerTopStarBurst = () => {
        christmasTree.decorations.pulseTopStar();
        _tmpVec.set(0, TREE_CONFIG.starY, 0);
        christmasTree.particles.triggerLocalScatter(_tmpVec);
        explosion.triggerBurst(_tmpVec, 1.38, 0xffe8a6);
        callbacksRef.current.onStarBurst();
      };

      const beginUnlockCeremony = () => {
        _tmpVec.set(0, TREE_CONFIG.starY, 0);
        explosion.triggerBurst(_tmpVec, 1.38, 0xffe8a6);
        if (reducedMotion) {
          introTime = INTRO_CONFIG.totalDuration + 0.5;
          introStarFired = true;
          introUiSignaled = true;
          setSceneState('ready');
          callbacksRef.current.onIntroComplete();
          return;
        }
        introTime = INTRO_CONFIG.gatherStart;
        introStarFired = false;
        introUiSignaled = false;
        setSceneState('intro');
      };

      sceneActionsRef.current = {
        triggerMemoryEffect,
        beginUnlockCeremony,
        replayIntro: () => {
          introTime = 0;
          introStarFired = false;
          introUiSignaled = false;
          setSceneState('intro');
        },
      };

      const raycaster = attachSceneRaycaster(
        rendererHandle.domElement,
        camera,
        christmasTree.decorations.interactables,
        christmasTree.pointerProxy,
        {
          onHoverChange: (payload) => {
            if (lockedRef.current) {
              setHoverInfo(null);
              return;
            }
            christmasTree.decorations.setHoveredId(
              payload?.type === 'memory' ? payload.id : null
            );
            setHoverInfo(payload);
          },
          onPointerTreeHit: (worldPos) => {
            if (lockedRef.current) return;
            christmasTree.particles.setPointerWorld(worldPos);
          },
          onSelectMemory: (memoryId) => {
            if (lockedRef.current) return;
            triggerMemoryEffect(memoryId);
            callbacksRef.current.onSelectMemory(memoryId);
          },
          onSelectTopStar: () => {
            if (lockedRef.current) return;
            triggerTopStarBurst();
          },
          onParallaxNdc: (x, y) => {
            cameraControls.setParallaxNdc(x, y);
          },
        }
      );

      // Context loss safety on canvas
      const onContextLost = (e: Event) => {
        e.preventDefault();
      };
      rendererHandle.domElement.addEventListener(
        'webglcontextlost',
        onContextLost
      );

      // Resize handling
      const onResize = () => {
        if (!container) return;
        const w = Math.max(1, container.clientWidth || window.innerWidth);
        const h = Math.max(1, container.clientHeight || window.innerHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        rendererHandle.setSize(w, h);
        applyResponsiveCameraPosition(camera, w / h);
      };
      window.addEventListener('resize', onResize);

      // Pause rendering when browser tab is hidden
      let tabHidden = document.hidden;
      const onVisibilityChange = () => {
        tabHidden = document.hidden;
      };
      document.addEventListener('visibilitychange', onVisibilityChange);

      // Adaptive performance monitoring (on real GPU devices only)
      const perfMonitor = new AdaptivePerformanceMonitor(initialTier);

      setSceneState(introUiSignaled ? 'ready' : 'intro');
      callbacksRef.current.onSceneReady();
      if (introUiSignaled) {
        callbacksRef.current.onIntroComplete();
      }

      let lastTimeMs = performance.now();

      const renderFrame = (nowMs: number) => {
        if (disposed) return;

        const rawDelta = Math.max(0.001, (nowMs - lastTimeMs) / 1000);
        lastTimeMs = nowMs;

        if (tabHidden) return;

        const delta = Math.min(rawDelta, 0.08);
        const introDelta = Math.min(
          rawDelta,
          rendererHandle.isSoftwareGl ? 0.5 : 0.12
        );
        const motionScale = reducedMotion ? 0.25 : 1.0;

        const isLocked = lockedRef.current;

        totalElapsed += delta * motionScale;
        if (!isLocked) {
          introTime += introDelta;
        }

        // Compute layered intro ceremony progress curves.
        // While locked behind the Twin Star Astrolabe, keep the starry aurora sky & snowfall alive.
        const skyReveal = isLocked
          ? 1.0
          : THREE.MathUtils.smoothstep(
              introTime,
              0,
              INTRO_CONFIG.skyRevealEnd
            );
        const starReveal = isLocked
          ? 1.0
          : THREE.MathUtils.smoothstep(introTime, 0.35, 1.85);
        const gatherProgress = isLocked
          ? 0
          : THREE.MathUtils.smoothstep(
              introTime,
              INTRO_CONFIG.gatherStart,
              INTRO_CONFIG.gatherEnd
            );
        const ribbonProgress = isLocked
          ? 0
          : THREE.MathUtils.smoothstep(
              introTime,
              INTRO_CONFIG.ribbonStart,
              INTRO_CONFIG.ribbonEnd
            );
        const starIgnite = isLocked
          ? 0
          : THREE.MathUtils.smoothstep(
              introTime,
              INTRO_CONFIG.starIgniteTime,
              INTRO_CONFIG.starIgniteTime + 0.85
            );

        // Climax star burst during opening ceremony
        if (
          !isLocked &&
          !introStarFired &&
          introTime >= INTRO_CONFIG.starIgniteTime + 0.12
        ) {
          introStarFired = true;
          christmasTree.decorations.pulseTopStar();
          _tmpVec.set(0, TREE_CONFIG.starY, 0);
          explosion.triggerBurst(_tmpVec, 1.32, 0xffe6a6);
        }

        if (
          !isLocked &&
          !introUiSignaled &&
          introTime >= INTRO_CONFIG.uiRevealTime
        ) {
          introUiSignaled = true;
          setSceneState('ready');
          callbacksRef.current.onIntroComplete();
        }

        // Occasional subtle micro-bursts across random tree boughs once intro completes
        if (
          !isLocked &&
          introUiSignaled &&
          !reducedMotion &&
          totalElapsed >= nextMicroBurst
        ) {
          nextMicroBurst = totalElapsed + 5.0 + Math.random() * 4.5;
          const randU = 0.2 + Math.random() * 0.65;
          const randAngle = Math.random() * Math.PI * 2;
          const randR = evaluatePineRadius(randU, randAngle) * 0.96;
          _tmpVec.set(
            Math.cos(randAngle) * randR,
            TREE_CONFIG.baseY + randU * TREE_CONFIG.height,
            Math.sin(randAngle) * randR
          );
          const tints = [0xf4d38b, 0xa9d8f7, 0xf4b6c8, 0xfff6e5];
          const chosenTint = tints[Math.floor(Math.random() * tints.length)];
          explosion.triggerBurst(_tmpVec, 0.45, chosenTint);
        }

        const breathWave = Math.sin(totalElapsed * 1.15) * 0.5 + 0.5;

        // Update all scene subsystems
        cameraControls.setPaused(pausedRef.current || isLocked);
        cameraControls.update(delta, introTime, reducedMotion);

        lighting.update(totalElapsed, starIgnite, breathWave);
        environment.update(totalElapsed, skyReveal, starReveal, breathWave);

        christmasTree.update({
          renderer: rendererHandle.renderer,
          supportsCompute: rendererHandle.supportsCompute,
          elapsed: totalElapsed,
          delta: delta * motionScale,
          gatherProgress,
          ribbonProgress,
          starIgnite,
          breathWave,
        });

        const particleCtx = {
          renderer: rendererHandle.renderer,
          elapsed: totalElapsed,
          delta: delta * motionScale,
          supportsCompute: rendererHandle.supportsCompute,
          introProgress: gatherProgress,
          skyReveal,
        };
        snow.update(particleCtx);
        stardust.update(particleCtx);
        explosion.update(particleCtx);

        if (postProcessing) {
          postProcessing.render();
        } else {
          rendererHandle.renderer.render(scene, camera);
        }

        // Dynamic quality adaptation on real GPU devices
        if (!rendererHandle.isSoftwareGl) {
          const nextTier = perfMonitor.recordFrame(rawDelta);
          if (nextTier) {
            const nextProfile = QUALITY_PROFILES[nextTier];
            rendererHandle.setPixelRatio(
              Math.min(window.devicePixelRatio || 1, nextProfile.maxPixelRatio)
            );
            postProcessing?.setEnabled(nextProfile.enableBloom);
            if (nextProfile.enableBloom) {
              postProcessing?.setBloomStrength(nextProfile.bloomStrength);
            }
          }
        }
      };

      // Use renderer.setAnimationLoop() on GPU devices; pace with afterDraw() on software WebGL
      if (rendererHandle.isSoftwareGl) {
        const swTick = () => {
          if (disposed) return;
          renderFrame(performance.now());
          scheduleAfterSoftwareDraw(
            rendererHandle.domElement,
            swTick,
            swTimerRef
          );
        };
        rafId = requestAnimationFrame(swTick);
      } else {
        rendererHandle.renderer.setAnimationLoop((timeMs: number) => {
          renderFrame(timeMs || performance.now());
        });
      }

      cleanupCallbacks = [
        () => {
          window.removeEventListener('resize', onResize);
          document.removeEventListener('visibilitychange', onVisibilityChange);
          rendererHandle.domElement.removeEventListener(
            'webglcontextlost',
            onContextLost
          );
          raycaster.dispose();
          cameraControls.dispose();
          postProcessing?.dispose();
          explosion.dispose();
          stardust.dispose();
          snow.dispose();
          christmasTree.dispose();
          environment.dispose();
          lighting.dispose();
          textures.dispose();
          rendererHandle.dispose();
        },
      ];
    }

    bootstrapScene();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(swTimerRef.current);
      for (const fn of cleanupCallbacks) {
        fn();
      }
      cleanupCallbacks = [];
    };
    // Mount 3D WebGPU/WebGL canvas strictly once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      data-testid="christmas-scene-container"
      data-state={sceneState}
      data-backend={backendAttr}
      className="xmas-scene-shell"
    >
      {sceneState === 'fallback' ? (
        <StaticWinterFallback
          memories={memories}
          onSelectMemory={onSelectMemory}
        />
      ) : (
        <div
          ref={mountRef}
          data-testid="christmas-canvas-mount"
          className="xmas-canvas-mount"
        />
      )}

      {/* Subtle floating hover hint near an interactive memory ornament or top star */}
      {!locked && hoverInfo && !selectedMemoryId && (
        <div
          aria-hidden="true"
          style={{
            transform: `translate3d(${Math.round(hoverInfo.screenX)}px, ${Math.round(hoverInfo.screenY - 22)}px, 0) translate(-50%, -100%)`,
          }}
          className="xmas-hover-tooltip"
        >
          <span className="xmas-hover-tooltip-kicker">
            {hoverInfo.type === 'top-star' ? 'Star' : 'Memory'}
          </span>
          <span className="xmas-hover-tooltip-sep">·</span>
          <span>{hoverInfo.label}</span>
        </div>
      )}
    </div>
  );
}
