import { TREE_CONFIG } from '../../app/config';

export interface TreeParticleBuffers {
  count: number;
  basePositions: Float32Array;
  startPositions: Float32Array;
  colors: Float32Array;
  /**
   * vec4 per particle:
   * x = base size
   * y = phase offset (0..TWO_PI)
   * z = normalized height (0..1)
   * w = sprite quadrant / role (0 = emerald orb, 1 = star sparkle, 2 = warm bokeh, 3 = stardust glint)
   */
  meta: Float32Array;
}

export interface SpiralPoint {
  x: number;
  y: number;
  z: number;
  t: number;
  scale: number;
  strand: number;
}

/**
 * Mulberry32 deterministic PRNG so particle distribution is visually repeatable and testable.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Smooth rolling snow ground elevation function used by terrain, gifts, and distant pine trees
 * so nothing floats above or sinks beneath the snowfield.
 */
export function groundHeightAt(x: number, z: number): number {
  const distSq = x * x + z * z;
  const centerFlat = Math.min(1, Math.max(0, (Math.sqrt(distSq) - 3.6) / 6.0));
  const gentleRoll =
    Math.sin(x * 0.14) * Math.cos(z * 0.13) * 0.42 +
    Math.sin(x * 0.06 - z * 0.08) * 0.35;
  const outerRimRise = Math.max(0, (Math.sqrt(distSq) - 18) * 0.065);
  return (gentleRoll + outerRimRise) * centerFlat;
}

/**
 * Returns the outer conifer silhouette radius at a given normalized height u (0 = bottom, 1 = tip)
 * and azimuth angle theta, with distinct layered pine tiers and scalloped bough lobes.
 */
export function evaluatePineRadius(u: number, theta: number): number {
  const clampedU = Math.min(1, Math.max(0, u));
  const { baseRadius, tierCount } = TREE_CONFIG;

  // Overall gracefully concave pine taper
  const envelope = Math.pow(1 - clampedU, 0.88) * baseRadius;

  // Tier sawtooth scalloping: each tier flares outward near its bottom and tucks inward beneath the tier above
  const tierPos = clampedU * tierCount;
  const tierIndex = Math.floor(tierPos);
  const tierLocal = tierPos - tierIndex; // 0 at bottom of tier, 1 at top of tier
  const tierFlare = 0.72 + 0.34 * Math.pow(1 - tierLocal, 0.65);

  // Per-tier branch lobe count decreases gently toward the top
  const branchCount = Math.max(5, Math.round(9 - clampedU * 4));
  const tierPhase = tierIndex * 1.17;
  const lobeWave = Math.cos(theta * branchCount + tierPhase);
  const branchLobe = 0.85 + 0.18 * (0.5 + 0.5 * lobeWave);

  // Subtle tip pinch near the very apex
  const apexTaper = clampedU > 0.9 ? 1 - ((clampedU - 0.9) / 0.1) * 0.45 : 1;

  return Math.max(0.06, envelope * tierFlare * branchLobe * apexTaper);
}

/**
 * Computes natural pine branch droop offset along Y so outer tips sweep gracefully downward
 * and curl slightly upward at the outermost needles.
 */
export function evaluateBranchDroop(u: number, radialFrac: number): number {
  const droopScale = (1 - u * 0.72) * 0.48;
  const sag = -Math.pow(radialFrac, 1.7) * droopScale;
  const tipCurl = Math.pow(Math.max(0, radialFrac - 0.72) / 0.28, 2) * 0.09;
  return sag + tipCurl;
}

/**
 * Generates tens of thousands of layered 3D Christmas tree particles with:
 * - Deep emerald pine interior volume & bough fronds
 * - Champagne gold, warm white, ice blue, and soft rose decorative light accents
 * - Ground stardust origin positions for the cinematic opening gather sequence
 */
export function generateTreeParticles(
  count: number,
  seed = 20261225
): TreeParticleBuffers {
  const rng = createSeededRng(seed);
  const basePositions = new Float32Array(count * 3);
  const startPositions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const meta = new Float32Array(count * 4);

  const { baseY, height, tierCount } = TREE_CONFIG;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const i4 = i * 4;

    // Role distribution:
    // 0..0.79 => Pine foliage & bough needles (velvety deep-to-jewel emerald for strong contrast)
    // 0.79..0.91 => Saturated champagne gold fairy lights along outer boughs
    // 0.91..0.945 => Crisp ice-blue frost sparkles
    // 0.945..0.975 => Romantic jewel rose-pink accent lights
    // 0.975..1.00 => Warm golden inner hearth glow
    const roleRoll = rng();

    let x = 0;
    let y = 0;
    let z = 0;
    let u = 0;
    let r = 0.04;
    let g = 0.22;
    let b = 0.14;
    let size = 1.0;
    let shapeType = 0;

    if (roleRoll >= 0.975) {
      // Subtle warm inner core / trunk hearth shimmer
      u = rng() * 0.86;
      const theta = rng() * Math.PI * 2;
      const trunkR = (0.14 + (1 - u) * 0.2) * Math.sqrt(rng());
      x = Math.cos(theta) * trunkR;
      z = Math.sin(theta) * trunkR;
      y = baseY + u * height;

      r = 0.36 + rng() * 0.14;
      g = 0.24 + rng() * 0.08;
      b = 0.1 + rng() * 0.04;
      size = 0.8 + rng() * 0.45;
      shapeType = 3;
    } else {
      // Height distribution weighted slightly toward wider lower tiers so particle density stays uniform
      u = 1 - Math.pow(rng(), 0.62);
      const tierStep = 1 / tierCount;
      // Gently bias particles toward branch planes while keeping natural volumetric fullness
      const tierSnap = Math.floor(u * tierCount) * tierStep;
      const withinTier = (u - tierSnap) / tierStep;
      const biasedWithin = Math.pow(withinTier, 1.35);
      u = Math.min(0.995, tierSnap + biasedWithin * tierStep);

      const theta = rng() * Math.PI * 2;
      const maxR = evaluatePineRadius(u, theta);

      if (roleRoll < 0.79) {
        // Pine foliage: velvety dark inner core transitioning to jewel emerald outer bough tips
        const radialFrac = Math.pow(rng(), 0.44);
        const radius = maxR * radialFrac;
        const droop = evaluateBranchDroop(u, radialFrac);

        x = Math.cos(theta) * radius + (rng() - 0.5) * 0.07;
        z = Math.sin(theta) * radius + (rng() - 0.5) * 0.07;
        y = baseY + u * height + droop + (rng() - 0.5) * 0.06;

        // Strong radial shading builds sculpted 3D branch depth behind ornaments
        const tipGlow = Math.pow(radialFrac, 2.0);
        const hueJitter = (rng() - 0.5) * 0.012;
        r = Math.max(0.002, 0.004 + tipGlow * 0.02 + hueJitter * 0.25);
        g = Math.min(0.28, 0.02 + tipGlow * 0.16 + u * 0.045 + hueJitter);
        b = Math.min(0.16, 0.014 + tipGlow * 0.082 + u * 0.022);
        size = 0.7 + (1 - radialFrac * 0.28) * 0.48 + rng() * 0.28;
        shapeType = rng() < 0.82 ? 0 : 3;
      } else {
        // Crisp pinpoint fairy lights nestled cleanly on the pine boughs (never engulfing ornaments)
        const radialFrac = 0.74 + rng() * 0.24;
        const radius = maxR * radialFrac;
        const droop = evaluateBranchDroop(u, Math.min(1, radialFrac));

        x = Math.cos(theta) * radius + (rng() - 0.5) * 0.04;
        z = Math.sin(theta) * radius + (rng() - 0.5) * 0.04;
        y = baseY + u * height + droop + (rng() - 0.5) * 0.04;

        if (roleRoll < 0.91) {
          // Saturated warm champagne gold fairy lights (low blue prevents additive white-out)
          const warmMix = rng();
          r = 0.94 + warmMix * 0.06;
          g = 0.76 + warmMix * 0.08;
          b = 0.22 + warmMix * 0.16;
          size = 0.78 + rng() * 0.72;
          shapeType = rng() < 0.72 ? 1 : 3;
        } else if (roleRoll < 0.945) {
          // Crisp saturated ice-blue frost glints
          r = 0.28 + rng() * 0.18;
          g = 0.72 + rng() * 0.16;
          b = 0.98;
          size = 0.72 + rng() * 0.62;
          shapeType = 1;
        } else {
          // Jewel soft-pink romantic accent lights
          r = 0.96;
          g = 0.42 + rng() * 0.14;
          b = 0.6 + rng() * 0.12;
          size = 0.76 + rng() * 0.62;
          shapeType = rng() < 0.65 ? 1 : 2;
        }
      }
    }

    basePositions[i3] = x;
    basePositions[i3 + 1] = y;
    basePositions[i3 + 2] = z;

    // Ground stardust swirl origin for the cinematic opening ceremony
    const startAngle = Math.atan2(z, x) - (1.8 + u * 3.8);
    const startRadius = 2.4 + rng() * 7.8 + (1 - u) * 1.5;
    startPositions[i3] = Math.cos(startAngle) * startRadius;
    startPositions[i3 + 1] = 0.08 + rng() * 0.45;
    startPositions[i3 + 2] = Math.sin(startAngle) * startRadius;

    colors[i3] = r;
    colors[i3 + 1] = g;
    colors[i3 + 2] = b;

    meta[i4] = size;
    meta[i4 + 1] = rng() * Math.PI * 2;
    meta[i4 + 2] = u;
    meta[i4 + 3] = shapeType;
  }

  return {
    count,
    basePositions,
    startPositions,
    colors,
    meta,
  };
}

/**
 * Generates sampling points along a graceful double-helix golden light ribbon
 * wrapping around the outer pine boughs from base to star crown.
 */
export function generateSpiralRibbonPoints(
  count: number,
  turns = 5.25,
  seed = 20261226
): SpiralPoint[] {
  const rng = createSeededRng(seed);
  const points: SpiralPoint[] = [];
  const { baseY, height } = TREE_CONFIG;

  for (let i = 0; i < count; i++) {
    const strand = i % 2;
    const t = i / Math.max(1, count - 1);
    const u = 0.03 + t * 0.93;
    const theta = t * turns * Math.PI * 2 + strand * Math.PI;

    const baseR = evaluatePineRadius(u, theta) * 1.045 + 0.09;
    const spread = (rng() - 0.5) * 0.11;
    const verticalJitter = (rng() - 0.5) * 0.09;
    const droop = evaluateBranchDroop(u, 0.95) * 0.45;

    points.push({
      x: Math.cos(theta) * (baseR + spread),
      y: baseY + u * height + droop + verticalJitter,
      z: Math.sin(theta) * (baseR + spread),
      t,
      scale: strand === 0 ? 0.8 + rng() * 0.7 : 0.55 + rng() * 0.5,
      strand,
    });
  }

  return points;
}
