import * as THREE from 'three/webgpu';
import {
  Fn,
  If,
  float,
  instancedArray,
  instancedBufferAttribute,
  instanceIndex,
  max,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import type { SceneTextures } from '../textures';
import { createSeededRng } from '../tree/treeDistribution';
import type { GpuParticleLayer, ParticleUpdateContext } from './ParticleSystem';

export interface ExplosionParticlesHandle extends GpuParticleLayer {
  triggerBurst: (
    origin: THREE.Vector3,
    intensity?: number,
    tintHex?: number
  ) => void;
}

/**
 * GPU-driven radial particle burst system used for:
 * - Tree-top star ignition & interactive star clicks
 * - Memory ornament selection burst & expanding golden halo
 * - Subtle periodic micro-sparkles across the pine tree
 */
export function createExplosionParticles(
  count: number,
  textures: SceneTextures,
  isNodeRenderer: boolean,
  supportsCompute: boolean
): ExplosionParticlesHandle {
  const rng = createSeededRng(2026999);

  // Pre-generate normalized spherical burst directions + varied speeds
  const dirs = new Float32Array(count * 4); // xyz = direction, w = speed
  const initPos = new Float32Array(count * 3);
  const initVel = new Float32Array(count * 3);
  const lifeData = new Float32Array(count * 2); // x = maxLife, y = size

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const i4 = i * 4;
    const i2 = i * 2;

    const u = rng() * 2 - 1;
    const theta = rng() * Math.PI * 2;
    const rXY = Math.sqrt(Math.max(0, 1 - u * u));
    const dx = rXY * Math.cos(theta);
    const dy = u * 0.85 + 0.18; // Slight upward romantic loft
    const dz = rXY * Math.sin(theta);

    const speed = 0.85 + Math.pow(rng(), 0.7) * 3.8;
    dirs[i4] = dx;
    dirs[i4 + 1] = dy;
    dirs[i4 + 2] = dz;
    dirs[i4 + 3] = speed;

    initPos[i3] = 0;
    initPos[i3 + 1] = -100;
    initPos[i3 + 2] = 0;

    initVel[i3] = 0;
    initVel[i3 + 1] = 0;
    initVel[i3 + 2] = 0;

    lifeData[i2] = 1.2 + rng() * 1.45; // lifetime seconds
    lifeData[i2 + 1] = 0.08 + rng() * 0.16; // sprite scale
  }

  const uOrigin = uniform(new THREE.Vector3(0, 9.3, 0));
  const uBurstAge = uniform(99.0);
  const uDelta = uniform(0.016);
  const uIntensity = uniform(1.0);
  const uTint = uniform(new THREE.Color(0xf8de9c));

  let burstAge = 99.0;
  let pendingComputeReset = false;

  if (isNodeRenderer) {
    const dirAttr = new THREE.InstancedBufferAttribute(dirs, 4);
    const lifeAttr = new THREE.InstancedBufferAttribute(lifeData, 2);
    const dirAttrNode = instancedBufferAttribute<'vec4'>(dirAttr, 'vec4');
    const lifeAttrNode = instancedBufferAttribute<'vec2'>(lifeAttr, 'vec2');

    const mat = new THREE.SpriteNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    let computeReset: THREE.ComputeNode | null = null;
    let computeStep: THREE.ComputeNode | null = null;

    if (supportsCompute) {
      const posBuffer = instancedArray(initPos, 'vec3');
      const velBuffer = instancedArray(initVel, 'vec3');
      const dirBuffer = instancedArray(dirs, 'vec4');

      computeReset = Fn(() => {
        const pos = posBuffer.element(instanceIndex);
        const vel = velBuffer.element(instanceIndex);
        const d = dirBuffer.element(instanceIndex);

        pos.assign(uOrigin);
        vel.assign(d.xyz.mul(d.w).mul(uIntensity));
      })().compute(count);

      computeStep = Fn(() => {
        const pos = posBuffer.element(instanceIndex);
        const vel = velBuffer.element(instanceIndex);
        const dt = uDelta;

        If(uBurstAge.lessThan(3.2), () => {
          // Gentle gravity + silky air drag
          vel.y.subAssign(float(1.45).mul(dt));
          vel.mulAssign(float(1.0).sub(dt.mul(1.65)).clamp(0.75, 1.0));
          pos.addAssign(vel.mul(dt));
        });
      })().compute(count);

      mat.positionNode = posBuffer.toAttribute();
    } else {
      // Closed-form GPU physics on WebGL 2 Backend (drag + gravity integrated analytically)
      mat.positionNode = Fn(() => {
        const t = uBurstAge.clamp(0.0, 3.2);
        const dragFactor = float(1.0)
          .sub(t.mul(-1.55).exp())
          .div(1.55);
        const v0 = dirAttrNode.xyz.mul(dirAttrNode.w).mul(uIntensity);
        const gravityOffset = vec3(0.0, t.mul(t).mul(-0.62), 0.0);
        return uOrigin.add(v0.mul(dragFactor)).add(gravityOffset);
      })();
    }

    const lifeProgress = uBurstAge.div(lifeAttrNode.x).clamp(0.0, 1.0);
    const fadeIn = smoothstep(0.0, 0.08, lifeProgress);
    const fadeOut = float(1.0).sub(smoothstep(0.28, 1.0, lifeProgress));
    const alphaLife = max(float(0.0), fadeIn.mul(fadeOut));

    mat.scaleNode = lifeAttrNode.y
      .mul(float(1.2).sub(lifeProgress.mul(0.65)))
      .mul(uIntensity.clamp(0.65, 1.45));

    // Sample quadrant 1 (crisp 4-point star flare) of particle atlas
    const flareUv = uv().mul(0.5).add(vec2(0.5, 0.5));
    const tex = texture(textures.particleAtlas, flareUv);

    mat.colorNode = vec3(uTint.r, uTint.g, uTint.b).mul(tex.rgb).mul(1.65);
    mat.opacityNode = tex.a.mul(alphaLife);

    const sprite = new THREE.Sprite(mat);
    sprite.count = count;
    sprite.frustumCulled = false;

    return {
      object: sprite,
      triggerBurst: (
        origin: THREE.Vector3,
        intensity = 1.0,
        tintHex = 0xf8de9c
      ) => {
        uOrigin.value.copy(origin);
        uIntensity.value = intensity;
        uTint.value.setHex(tintHex);
        burstAge = 0;
        uBurstAge.value = 0;
        pendingComputeReset = true;
      },
      update: (ctx: ParticleUpdateContext) => {
        if (burstAge < 3.5) {
          const dt = Math.min(ctx.delta, 0.05);
          if (pendingComputeReset && computeReset && ctx.supportsCompute) {
            (ctx.renderer as THREE.WebGPURenderer).compute(computeReset);
            pendingComputeReset = false;
          }
          burstAge += dt;
          uBurstAge.value = burstAge;
          uDelta.value = dt;
          if (computeStep && ctx.supportsCompute) {
            (ctx.renderer as THREE.WebGPURenderer).compute(computeStep);
          }
        }
      },
      dispose: () => {
        mat.dispose();
      },
    };
  }

  // Fallback Points
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(initPos, 3);
  geo.setAttribute('position', posAttr);
  const mat = new THREE.PointsMaterial({
    size: 0.16,
    color: 0xf8de9c,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  const fallbackOrigin = new THREE.Vector3();
  let fallbackIntensity = 1;

  return {
    object: pts,
    triggerBurst: (origin: THREE.Vector3, intensity = 1.0, tintHex = 0xf8de9c) => {
      fallbackOrigin.copy(origin);
      fallbackIntensity = intensity;
      mat.color.setHex(tintHex);
      burstAge = 0;
    },
    update: (ctx: ParticleUpdateContext) => {
      if (burstAge >= 2.6) {
        mat.opacity = 0;
        return;
      }
      burstAge += Math.min(ctx.delta, 0.05);
      const t = burstAge;
      const drag = (1 - Math.exp(-1.55 * t)) / 1.55;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        const i4 = i * 4;
        const spd = dirs[i4 + 3] * fallbackIntensity * drag;
        arr[i3] = fallbackOrigin.x + dirs[i4] * spd;
        arr[i3 + 1] = fallbackOrigin.y + dirs[i4 + 1] * spd - 0.62 * t * t;
        arr[i3 + 2] = fallbackOrigin.z + dirs[i4 + 2] * spd;
      }
      posAttr.needsUpdate = true;
      mat.opacity = Math.max(0, 1 - t / 2.4);
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
