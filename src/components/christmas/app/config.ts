export const SCENE_PALETTE = {
  midnightSkyTop: 0x030712,
  midnightSkyHorizon: 0x0c1b36,
  fogColor: 0x081326,
  snowGround: 0xdce7f5,
  emeraldDeep: 0x0c4a34,
  emeraldMid: 0x157352,
  emeraldBright: 0x22996f,
  champagneGold: 0xf4d38b,
  warmWhite: 0xfff6e5,
  iceBlue: 0xa6d8f8,
  softPink: 0xf4b6c8,
  auroraTeal: 0x2ca58d,
  auroraBlue: 0x5ca4dc,
  auroraRose: 0xb77da8,
} as const;

export const TREE_CONFIG = {
  baseY: 0.45,
  height: 8.6,
  baseRadius: 3.35,
  tierCount: 10,
  starY: 9.35,
} as const;

export const CAMERA_CONFIG = {
  fov: 44,
  near: 0.1,
  far: 220,
  initialPosition: { x: 0, y: 4.85, z: 16.8 },
  target: { x: 0, y: 3.85, z: 0 },
  minDistance: 8.5,
  maxDistance: 24.5,
  minPolarAngle: Math.PI * 0.18,
  maxPolarAngle: Math.PI * 0.495,
} as const;

export const INTRO_CONFIG = {
  totalDuration: 6.4,
  skyRevealEnd: 1.0,
  gatherStart: 0.65,
  gatherEnd: 3.7,
  ribbonStart: 2.8,
  ribbonEnd: 4.9,
  starIgniteTime: 4.75,
  uiRevealTime: 5.1,
} as const;
