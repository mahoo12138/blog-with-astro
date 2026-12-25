import * as THREE from 'three/webgpu';

export interface SceneTextures {
  particleAtlas: THREE.CanvasTexture;
  snowflake: THREE.CanvasTexture;
  snowMicroBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates a 2x2 procedural particle sprite atlas (512x512):
 * Quadrant 0 (u: 0..0.5, v: 0.5..1): Soft luminous orb
 * Quadrant 1 (u: 0.5..1, v: 0.5..1): Crisp 4-point star flare
 * Quadrant 2 (u: 0..0.5, v: 0..0.5): Dreamy bokeh disc with luminous rim
 * Quadrant 3 (u: 0.5..1, v: 0..0.5): Crystalline diamond glint
 */
function createParticleAtlasTexture(): THREE.CanvasTexture {
  const size = 512;
  const half = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Q0: Top-left (canvas y: 0..half -> WebGL v: 0.5..1.0) — Soft glowing orb
  {
    const cx = half * 0.5;
    const cy = half * 0.5;
    const r = half * 0.45;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.22, 'rgba(255, 255, 255, 0.88)');
    grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.28)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, half, half);
  }

  // Q1: Top-right (canvas x: half..size, y: 0..half) — 4-point star flare
  {
    const cx = half * 1.5;
    const cy = half * 0.5;
    const r = half * 0.46;

    // Soft core halo
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 0.65);
    core.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    core.addColorStop(0.25, 'rgba(255, 255, 255, 0.72)');
    core.addColorStop(0.65, 'rgba(255, 255, 255, 0.14)');
    core.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = core;
    ctx.fillRect(half, 0, half, half);

    // Tapered horizontal & vertical star rays
    ctx.save();
    ctx.translate(cx, cy);
    for (let k = 0; k < 2; k++) {
      ctx.rotate((k * Math.PI) / 2);
      const rayGrad = ctx.createLinearGradient(-r, 0, r, 0);
      rayGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
      rayGrad.addColorStop(0.42, 'rgba(255,255,255,0.65)');
      rayGrad.addColorStop(0.5, 'rgba(255,255,255,1.0)');
      rayGrad.addColorStop(0.58, 'rgba(255,255,255,0.65)');
      rayGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.quadraticCurveTo(0, -r * 0.11, r, 0);
      ctx.quadraticCurveTo(0, r * 0.11, -r, 0);
      ctx.fill();
    }
    ctx.restore();
  }

  // Q2: Bottom-left (canvas x: 0..half, y: half..size -> WebGL v: 0..0.5) — Dreamy bokeh disc
  {
    const cx = half * 0.5;
    const cy = half * 1.5;
    const r = half * 0.42;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.78)');
    grad.addColorStop(0.58, 'rgba(255, 255, 255, 0.55)');
    grad.addColorStop(0.76, 'rgba(255, 255, 255, 0.82)');
    grad.addColorStop(0.88, 'rgba(255, 255, 255, 0.25)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, half, half, half);
  }

  // Q3: Bottom-right (canvas x: half..size, y: half..size) — Fine crystalline glint
  {
    const cx = half * 1.5;
    const cy = half * 1.5;
    const r = half * 0.36;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.65)');
    grad.addColorStop(0.75, 'rgba(255, 255, 255, 0.12)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(half, half, half, half);

    // Subtle 6-ray diamond twinkle
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 3;
    for (let a = 0; a < 3; a++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(-r * 0.68, 0);
      ctx.lineTo(r * 0.68, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a delicate winter snowflake sprite with crystalline arms and soft frosted halo.
 */
function createSnowflakeTexture(): THREE.CanvasTexture {
  const size = 256;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Soft icy glow halo
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.45);
  halo.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  halo.addColorStop(0.35, 'rgba(220, 240, 255, 0.45)');
  halo.addColorStop(0.75, 'rgba(185, 222, 255, 0.12)');
  halo.addColorStop(1, 'rgba(185, 222, 255, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Delicate 6-fold crystal branches
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -size * 0.34);
    ctx.stroke();

    ctx.lineWidth = 2.0;
    for (const frac of [0.16, 0.25]) {
      const y = -size * frac;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(-size * 0.075, y - size * 0.055);
      ctx.moveTo(0, y);
      ctx.lineTo(size * 0.075, y - size * 0.055);
      ctx.stroke();
    }
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a tileable grayscale snow micro-relief texture for realistic ground sparkle.
 */
function createSnowMicroBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Deterministic pseudo-noise for soft snow ripples + crystalline glints
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const ripple =
        Math.sin((x / size) * Math.PI * 6 + Math.cos((y / size) * Math.PI * 4)) *
          26 +
        Math.cos((y / size) * Math.PI * 8) * 18;
      const glint = rand() > 0.965 ? 95 : rand() * 24;
      const v = Math.min(255, Math.max(0, Math.round(128 + ripple + glint)));
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft radial shadow disc for grounding the tree and gift boxes on the snowfield.
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.5);
  grad.addColorStop(0.0, 'rgba(3, 8, 22, 0.72)');
  grad.addColorStop(0.45, 'rgba(4, 10, 26, 0.36)');
  grad.addColorStop(0.8, 'rgba(4, 10, 26, 0.08)');
  grad.addColorStop(1.0, 'rgba(4, 10, 26, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createSceneTextures(): SceneTextures {
  const particleAtlas = createParticleAtlasTexture();
  const snowflake = createSnowflakeTexture();
  const snowMicroBump = createSnowMicroBumpTexture();
  const contactShadow = createContactShadowTexture();

  return {
    particleAtlas,
    snowflake,
    snowMicroBump,
    contactShadow,
    dispose: () => {
      particleAtlas.dispose();
      snowflake.dispose();
      snowMicroBump.dispose();
      contactShadow.dispose();
    },
  };
}
