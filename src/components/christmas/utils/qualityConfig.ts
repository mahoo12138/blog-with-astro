export type QualityTier = 'high' | 'medium' | 'low';

export interface QualityProfile {
  tier: QualityTier;
  treeParticleCount: number;
  snowCount: number;
  stardustCount: number;
  spiralBeadCount: number;
  explosionCount: number;
  starfieldCount: number;
  maxPixelRatio: number;
  enableBloom: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  shadowMapSize: number;
}

export const QUALITY_PROFILES: Record<QualityTier, QualityProfile> = {
  high: {
    tier: 'high',
    treeParticleCount: 42000,
    snowCount: 4200,
    stardustCount: 2400,
    spiralBeadCount: 1800,
    explosionCount: 1800,
    starfieldCount: 2600,
    maxPixelRatio: 2,
    enableBloom: true,
    bloomStrength: 0.44,
    bloomRadius: 0.34,
    bloomThreshold: 0.86,
    shadowMapSize: 1024,
  },
  medium: {
    tier: 'medium',
    treeParticleCount: 28000,
    snowCount: 2600,
    stardustCount: 1500,
    spiralBeadCount: 1200,
    explosionCount: 1200,
    starfieldCount: 1800,
    maxPixelRatio: 1.5,
    enableBloom: true,
    bloomStrength: 0.36,
    bloomRadius: 0.3,
    bloomThreshold: 0.88,
    shadowMapSize: 512,
  },
  low: {
    tier: 'low',
    treeParticleCount: 16000,
    snowCount: 1400,
    stardustCount: 900,
    spiralBeadCount: 750,
    explosionCount: 800,
    starfieldCount: 1200,
    maxPixelRatio: 1,
    enableBloom: false,
    bloomStrength: 0,
    bloomRadius: 0,
    bloomThreshold: 1,
    shadowMapSize: 512,
  },
};

export interface DeviceHints {
  viewportWidth: number;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  isTouchDevice?: boolean;
  prefersReducedMotion?: boolean;
}

export function selectInitialQualityTier(hints: DeviceHints): QualityTier {
  const {
    viewportWidth,
    hardwareConcurrency = 4,
    deviceMemory = 4,
    isTouchDevice = false,
    prefersReducedMotion = false,
  } = hints;

  if (prefersReducedMotion) {
    return 'low';
  }

  const isMobileSize = viewportWidth < 768;
  if (isMobileSize || (isTouchDevice && viewportWidth < 1024)) {
    if (hardwareConcurrency <= 4 || deviceMemory <= 4) {
      return 'low';
    }
    return 'medium';
  }

  if (hardwareConcurrency >= 6 && deviceMemory >= 8) {
    return 'high';
  }
  if (hardwareConcurrency <= 2 || deviceMemory <= 2) {
    return 'low';
  }
  return 'medium';
}

export function detectDeviceHints(): DeviceHints {
  if (typeof window === 'undefined') {
    return { viewportWidth: 1440 };
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouchDevice =
    'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;

  return {
    viewportWidth: window.innerWidth,
    hardwareConcurrency: navigator.hardwareConcurrency ?? 4,
    deviceMemory: nav.deviceMemory ?? 4,
    isTouchDevice,
    prefersReducedMotion,
  };
}

export class AdaptivePerformanceMonitor {
  private samples: number[] = [];
  private lowStreak = 0;
  private highStreak = 0;
  private currentTier: QualityTier;
  private readonly windowSize: number;

  constructor(initialTier: QualityTier, windowSize = 45) {
    this.currentTier = initialTier;
    this.windowSize = windowSize;
  }

  getTier(): QualityTier {
    return this.currentTier;
  }

  /**
   * Records a frame delta in seconds. Returns a new QualityTier if adaptation is recommended,
   * or null if no change is needed.
   */
  recordFrame(deltaSeconds: number): QualityTier | null {
    if (deltaSeconds <= 0 || deltaSeconds > 0.5) return null;
    const fps = 1 / deltaSeconds;
    this.samples.push(fps);
    if (this.samples.length < this.windowSize) {
      return null;
    }

    const avgFps =
      this.samples.reduce((sum, v) => sum + v, 0) / this.samples.length;
    this.samples.length = 0;

    if (avgFps < 28) {
      this.lowStreak += 1;
      this.highStreak = 0;
      if (this.lowStreak >= 2 && this.currentTier !== 'low') {
        this.lowStreak = 0;
        this.currentTier = this.currentTier === 'high' ? 'medium' : 'low';
        return this.currentTier;
      }
    } else if (avgFps > 55) {
      this.highStreak += 1;
      this.lowStreak = 0;
      if (this.highStreak >= 4 && this.currentTier !== 'high') {
        this.highStreak = 0;
        this.currentTier = this.currentTier === 'low' ? 'medium' : 'high';
        return this.currentTier;
      }
    } else {
      this.lowStreak = 0;
      this.highStreak = 0;
    }

    return null;
  }
}
