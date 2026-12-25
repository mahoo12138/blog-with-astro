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
  vec2,
  vec3,
} from 'three/tsl';
import type { SceneTextures } from '../textures';
import { createSeededRng } from '../tree/treeDistribution';
import type { GpuParticleLayer, ParticleUpdateContext } from './ParticleSystem';

/**
 * Ambient floating stardust orbiting softly around the Christmas tree.
 * Runs as a GPU Storage Buffer Compute Shader on WebGPU and TSL GPU node shader on WebGL 2.
 */
export function createStardustParticles(
  count: number,
  textures: SceneTextures,
  isNodeRenderer: boolean,
  supportsCompute: boolean
): GpuParticleLayer {
  const rng = createSeededRng(8881225);

  // Orbit parameters per mote: x: radius, y: height, z: angle, w: angularSpeed
  const orbitData = new Float32Array(count * 4);
  const initPos = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count * 2); // x: size, y: phase

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const i4 = i * 4;
    const i2 = i * 2;

    const r = 1.9 + Math.pow(rng(), 0.72) * 8.2;
    const y = 0.25 + rng() * 10.6;
    const angle = rng() * Math.PI * 2;
    const angularSpeed = (0.045 + rng() * 0.11) * (rng() < 0.75 ? 1 : -1);

    orbitData[i4] = r;
    orbitData[i4 + 1] = y;
    orbitData[i4 + 2] = angle;
    orbitData[i4 + 3] = angularSpeed;

    initPos[i3] = Math.cos(angle) * r;
    initPos[i3 + 1] = y;
    initPos[i3 + 2] = Math.sin(angle) * r;

    const roll = rng();
    if (roll < 0.52) {
      // Champagne gold stardust
      colors[i3] = 0.98;
      colors[i3 + 1] = 0.85;
      colors[i3 + 2] = 0.56;
    } else if (roll < 0.8) {
      // Moonlit ice blue stardust
      colors[i3] = 0.68;
      colors[i3 + 1] = 0.88;
      colors[i3 + 2] = 1.0;
    } else {
      // Romantic soft rose stardust
      colors[i3] = 0.97;
      colors[i3 + 1] = 0.74;
      colors[i3 + 2] = 0.83;
    }

    sizes[i2] = 0.045 + Math.pow(rng(), 2.0) * 0.12;
    sizes[i2 + 1] = rng() * Math.PI * 2;
  }

  const uTime = uniform(0);
  const uDelta = uniform(0.016);
  const uReveal = uniform(1.0);

  if (isNodeRenderer) {
    const colAttr = new THREE.InstancedBufferAttribute(colors, 3);
    const sizeAttr = new THREE.InstancedBufferAttribute(sizes, 2);
    const colNode = instancedBufferAttribute<'vec3'>(colAttr, 'vec3');
    const sizeNode = instancedBufferAttribute<'vec2'>(sizeAttr, 'vec2');

    const dustMat = new THREE.SpriteNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    let computeUpdate: THREE.ComputeNode | null = null;

    if (supportsCompute) {
      const posBuffer = instancedArray(initPos, 'vec3');
      const orbitBuffer = instancedArray(orbitData, 'vec4');

      computeUpdate = Fn(() => {
        const pos = posBuffer.element(instanceIndex);
        const orb = orbitBuffer.element(instanceIndex);

        orb.z.addAssign(orb.w.mul(uDelta));
        orb.y.addAssign(uDelta.mul(0.14));
        If(orb.y.greaterThan(11.2), () => {
          orb.y.assign(0.25);
        });

        const bob = sin(uTime.mul(0.85).add(orb.z.mul(2.0))).mul(0.22);
        const breathR = orb.x.add(cos(uTime.mul(0.45).add(orb.y)).mul(0.18));

        pos.x.assign(cos(orb.z).mul(breathR));
        pos.y.assign(orb.y.add(bob));
        pos.z.assign(sin(orb.z).mul(breathR));
      })().compute(count);

      dustMat.positionNode = posBuffer.toAttribute();
    } else {
      const orbitAttr = new THREE.InstancedBufferAttribute(orbitData, 4);
      const orbNode = instancedBufferAttribute<'vec4'>(orbitAttr, 'vec4');

      dustMat.positionNode = Fn(() => {
        const angle = orbNode.z.add(uTime.mul(orbNode.w));
        const r = orbNode.x.add(cos(uTime.mul(0.45).add(orbNode.y)).mul(0.2));
        const y = orbNode.y
          .add(uTime.mul(0.14))
          .mod(11.0)
          .add(0.25)
          .add(sin(uTime.mul(0.85).add(angle.mul(2.0))).mul(0.18));
        return vec3(cos(angle).mul(r), y, sin(angle).mul(r));
      })();
    }

    const twinkle = sin(uTime.mul(2.2).add(sizeNode.y)).mul(0.42).add(0.58);
    dustMat.scaleNode = sizeNode.x.mul(twinkle.mul(0.45).add(0.65));

    // Sample quadrant 3 (crystalline diamond glint) of the 2x2 particle atlas
    const glintUv = uv().mul(0.5).add(vec2(0.5, 0.0));
    const tex = texture(textures.particleAtlas, glintUv);

    dustMat.colorNode = colNode.mul(tex.rgb).mul(1.35);
    dustMat.opacityNode = tex.a.mul(twinkle).mul(0.75).mul(uReveal);

    const sprite = new THREE.Sprite(dustMat);
    sprite.count = count;
    sprite.frustumCulled = false;

    return {
      object: sprite,
      update: (ctx: ParticleUpdateContext) => {
        uTime.value = ctx.elapsed;
        uDelta.value = Math.min(ctx.delta, 0.05);
        uReveal.value = Math.min(1, ctx.skyReveal * 0.4 + ctx.introProgress * 0.7);
        if (computeUpdate && ctx.supportsCompute) {
          (ctx.renderer as THREE.WebGPURenderer).compute(computeUpdate);
        }
      },
      dispose: () => {
        dustMat.dispose();
      },
    };
  }

  // Fallback Points
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(initPos, 3);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.1,
    vertexColors: true,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);

  return {
    object: pts,
    update: (ctx: ParticleUpdateContext) => {
      pts.rotation.y = ctx.elapsed * 0.06;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
