import * as THREE from 'three/webgpu';
import {
  Fn,
  If,
  cos,
  float,
  instancedArray,
  instancedBufferAttribute,
  instanceIndex,
  sin,
  texture,
  uniform,
  uv,
  vec3,
} from 'three/tsl';
import type { SceneTextures } from '../textures';
import { createSeededRng } from '../tree/treeDistribution';
import type { GpuParticleLayer, ParticleUpdateContext } from './ParticleSystem';

/**
 * Multi-depth GPU Snowfall particle system.
 * - On WebGPU backend: executes a real TSL Compute Shader updating Storage Buffers on the GPU.
 * - On WebGL 2 Node backend: evaluates snow trajectories 100% on the GPU in TSL vertex/sprite nodes.
 * - On standalone WebGLRenderer fallback: updates lightweight Points cleanly.
 */
export function createSnowParticles(
  count: number,
  textures: SceneTextures,
  isNodeRenderer: boolean,
  supportsCompute: boolean
): GpuParticleLayer {
  const rng = createSeededRng(424242);

  const initPositions = new Float32Array(count * 3);
  const initVelocities = new Float32Array(count * 4); // x: fallSpeed, y: swayAmp, z: swayFreq, w: phase
  const scales = new Float32Array(count);

  const areaWidth = 42;
  const maxHeight = 20;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const i4 = i * 4;

    initPositions[i3] = (rng() - 0.5) * areaWidth;
    initPositions[i3 + 1] = rng() * maxHeight;
    initPositions[i3 + 2] = (rng() - 0.5) * areaWidth;

    initVelocities[i4] = 0.52 + rng() * 1.05; // Fall speed
    initVelocities[i4 + 1] = 0.18 + rng() * 0.55; // Horizontal flutter amplitude
    initVelocities[i4 + 2] = 0.45 + rng() * 1.1; // Flutter frequency
    initVelocities[i4 + 3] = rng() * Math.PI * 2; // Phase

    // Varied snowflake depths & sizes: mostly delicate flakes with occasional soft foreground bokeh flakes
    scales[i] = 0.055 + Math.pow(rng(), 2.1) * 0.21;
  }

  const uTime = uniform(0);
  const uDelta = uniform(0.016);
  const uOpacity = uniform(1.0);
  const uWindX = uniform(0.28);

  if (isNodeRenderer) {
    const velAttr = new THREE.InstancedBufferAttribute(initVelocities, 4);
    const scaleAttr = new THREE.InstancedBufferAttribute(scales, 1);
    const velAttrNode = instancedBufferAttribute<'vec4'>(velAttr, 'vec4');
    const scaleAttrNode = instancedBufferAttribute<'float'>(scaleAttr, 'float');

    const snowMat = new THREE.SpriteNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    let computeUpdate: THREE.ComputeNode | null = null;

    if (supportsCompute) {
      // Native WebGPU Compute Shader with GPU Storage Buffers
      const posBuffer = instancedArray(initPositions, 'vec3');
      const velBuffer = instancedArray(initVelocities, 'vec4');

      computeUpdate = Fn(() => {
        const pos = posBuffer.element(instanceIndex);
        const vel = velBuffer.element(instanceIndex);
        const dt = uDelta;

        const sway = sin(uTime.mul(vel.z).add(vel.w)).mul(vel.y);
        const driftZ = cos(uTime.mul(vel.z.mul(0.7)).add(vel.w)).mul(vel.y.mul(0.55));

        pos.x.addAssign(sway.add(uWindX).mul(dt));
        pos.y.subAssign(vel.x.mul(dt));
        pos.z.addAssign(driftZ.mul(dt));

        // Wrap smoothly back to winter sky
        If(pos.y.lessThan(-0.3), () => {
          pos.y.assign(float(maxHeight));
        });
        If(pos.x.greaterThan(float(areaWidth * 0.5)), () => {
          pos.x.subAssign(float(areaWidth));
        });
        If(pos.x.lessThan(float(-areaWidth * 0.5)), () => {
          pos.x.addAssign(float(areaWidth));
        });
      })().compute(count);

      snowMat.positionNode = posBuffer.toAttribute();
    } else {
      // GPU-driven TSL vertex shader path for WebGL 2 Backend (zero CPU loop)
      const basePosAttr = new THREE.InstancedBufferAttribute(initPositions, 3);
      const basePosNode = instancedBufferAttribute<'vec3'>(basePosAttr, 'vec3');

      snowMat.positionNode = Fn(() => {
        const fallSpeed = velAttrNode.x;
        const swayAmp = velAttrNode.y;
        const swayFreq = velAttrNode.z;
        const phase = velAttrNode.w;

        const yWrapped = basePosNode.y
          .sub(uTime.mul(fallSpeed))
          .mod(float(maxHeight))
          .add(float(maxHeight))
          .mod(float(maxHeight));

        const xWrapped = basePosNode.x
          .add(uTime.mul(uWindX))
          .add(sin(uTime.mul(swayFreq).add(phase)).mul(swayAmp))
          .add(float(areaWidth * 0.5))
          .mod(float(areaWidth))
          .sub(float(areaWidth * 0.5));

        const zPos = basePosNode.z.add(
          cos(uTime.mul(swayFreq.mul(0.75)).add(phase)).mul(swayAmp.mul(0.6))
        );

        return vec3(xWrapped, yWrapped, zPos);
      })();
    }

    snowMat.scaleNode = scaleAttrNode;
    snowMat.rotationNode = uTime.mul(0.45).add(velAttrNode.w);

    const flakeTex = texture(textures.snowflake, uv());
    snowMat.colorNode = vec3(0.86, 0.94, 1.0).mul(flakeTex.rgb);
    snowMat.opacityNode = flakeTex.a.mul(0.72).mul(uOpacity);

    const snowSprite = new THREE.Sprite(snowMat);
    snowSprite.count = count;
    snowSprite.frustumCulled = false;

    return {
      object: snowSprite,
      update: (ctx: ParticleUpdateContext) => {
        uTime.value = ctx.elapsed;
        uDelta.value = Math.min(ctx.delta, 0.05);
        uOpacity.value = Math.min(1, ctx.skyReveal * 1.15);
        uWindX.value = 0.26 + Math.sin(ctx.elapsed * 0.22) * 0.18;

        if (computeUpdate && ctx.supportsCompute) {
          (ctx.renderer as THREE.WebGPURenderer).compute(computeUpdate);
        }
      },
      dispose: () => {
        snowMat.dispose();
      },
    };
  }

  // Emergency standalone WebGLRenderer fallback
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(initPositions, 3);
  geo.setAttribute('position', posAttr);
  const mat = new THREE.PointsMaterial({
    size: 0.16,
    map: textures.snowflake,
    color: 0xdcf0ff,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);

  return {
    object: points,
    update: (ctx: ParticleUpdateContext) => {
      const dt = Math.min(ctx.delta, 0.05);
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        const i4 = i * 4;
        arr[i3 + 1] -= initVelocities[i4] * dt;
        arr[i3] += (0.24 + Math.sin(ctx.elapsed * initVelocities[i4 + 2] + initVelocities[i4 + 3]) * 0.2) * dt;
        if (arr[i3 + 1] < -0.2) arr[i3 + 1] = maxHeight;
        if (arr[i3] > areaWidth * 0.5) arr[i3] -= areaWidth;
      }
      posAttr.needsUpdate = true;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
