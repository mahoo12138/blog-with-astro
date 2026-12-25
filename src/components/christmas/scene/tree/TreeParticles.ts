import * as THREE from 'three/webgpu';
import {
  Fn,
  If,
  cos,
  float,
  floor,
  instancedArray,
  instancedBufferAttribute,
  instanceIndex,
  mix,
  mod,
  sin,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import type { SceneTextures } from '../textures';
import { generateTreeParticles } from './treeDistribution';

export interface TreeParticlesHandle {
  group: THREE.Group;
  setPointerWorld: (pos: THREE.Vector3 | null) => void;
  triggerLocalScatter: (origin: THREE.Vector3) => void;
  update: (params: {
    renderer: THREE.WebGPURenderer | unknown;
    supportsCompute: boolean;
    elapsed: number;
    delta: number;
    gatherProgress: number;
    breathWave: number;
  }) => void;
  dispose: () => void;
}

interface PartitionedParticles {
  count: number;
  basePositions: Float32Array;
  startPositions: Float32Array;
  colors: Float32Array;
  meta: Float32Array;
}

/**
 * Splits generated tree particles into:
 * 1. Foliage layer (deep-to-bright emerald pine needles & boughs — rendered with normal alpha blending so
 *    overlapping branches build lush, saturated evergreen depth without ever clipping to white)
 * 2. Fairy-light layer (champagne gold, warm candlelight, ice-blue, and soft pink outer sparkles —
 *    rendered with additive blending so every light glows like a star against the emerald boughs)
 */
function partitionTreeParticles(count: number): {
  foliage: PartitionedParticles;
  lights: PartitionedParticles;
} {
  const raw = generateTreeParticles(count);

  const foliageIndices: number[] = [];
  const lightIndices: number[] = [];

  for (let i = 0; i < raw.count; i++) {
    const shapeType = raw.meta[i * 4 + 3];
    // shapeType 0 & 3 are emerald pine needles / inner core; 1 & 2 are outer fairy lights & sparkles
    if (shapeType < 0.5 || shapeType > 2.5) {
      foliageIndices.push(i);
    } else {
      lightIndices.push(i);
    }
  }

  const pack = (indices: number[]): PartitionedParticles => {
    const n = indices.length;
    const basePositions = new Float32Array(n * 3);
    const startPositions = new Float32Array(n * 3);
    const colors = new Float32Array(n * 3);
    const meta = new Float32Array(n * 4);

    for (let k = 0; k < n; k++) {
      const src = indices[k];
      const k3 = k * 3;
      const s3 = src * 3;
      const k4 = k * 4;
      const s4 = src * 4;

      basePositions[k3] = raw.basePositions[s3];
      basePositions[k3 + 1] = raw.basePositions[s3 + 1];
      basePositions[k3 + 2] = raw.basePositions[s3 + 2];

      startPositions[k3] = raw.startPositions[s3];
      startPositions[k3 + 1] = raw.startPositions[s3 + 1];
      startPositions[k3 + 2] = raw.startPositions[s3 + 2];

      colors[k3] = raw.colors[s3];
      colors[k3 + 1] = raw.colors[s3 + 1];
      colors[k3 + 2] = raw.colors[s3 + 2];

      meta[k4] = raw.meta[s4];
      meta[k4 + 1] = raw.meta[s4 + 1];
      meta[k4 + 2] = raw.meta[s4 + 2];
      meta[k4 + 3] = raw.meta[s4 + 3];
    }

    return { count: n, basePositions, startPositions, colors, meta };
  };

  return {
    foliage: pack(foliageIndices),
    lights: pack(lightIndices),
  };
}

/**
 * Centerpiece 3D Christmas Tree composed of tens of thousands of GPU-simulated particles:
 * - Saturated emerald pine foliage particles (NormalBlending — lush layered evergreen volume, zero white clipping)
 * - Sparkling fairy-light particles (AdditiveBlending — champagne gold, warm white, ice-blue, soft pink)
 * - WebGPU Backend runs native TSL Compute Shaders on GPU Storage Buffers; WebGL 2 Backend runs 100% GPU TSL node shaders.
 */
export function createTreeParticles(
  count: number,
  textures: SceneTextures,
  isNodeRenderer: boolean,
  supportsCompute: boolean
): TreeParticlesHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const { foliage, lights } = partitionTreeParticles(count);

  const uTime = uniform(0);
  const uDelta = uniform(0.016);
  const uGather = uniform(1.0);
  const uBreath = uniform(0.5);
  const uPointerPos = uniform(new THREE.Vector3(0, -50, 0));
  const uPointerActive = uniform(0.0);
  const uScatterOrigin = uniform(new THREE.Vector3(0, 4, 0));
  const uScatterAge = uniform(10.0);

  let pointerActiveTarget = 0;
  let pointerActiveSmooth = 0;
  let scatterAge = 10.0;

  // Subtle dark pine trunk grounded cleanly at base among the gifts
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 1.3, 12);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x241710,
    roughness: 0.92,
    metalness: 0.04,
  });
  disposables.push(trunkGeo, trunkMat);
  const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
  trunkMesh.position.y = 0.65;
  group.add(trunkMesh);

  if (isNodeRenderer) {
    const computeNodes: THREE.ComputeNode[] = [];

    const buildParticleLayer = (
      part: PartitionedParticles,
      isAdditiveLights: boolean
    ) => {
      const colorAttr = new THREE.InstancedBufferAttribute(part.colors, 3);
      const metaAttr = new THREE.InstancedBufferAttribute(part.meta, 4);
      const colorAttrNode = instancedBufferAttribute<'vec3'>(colorAttr, 'vec3');
      const metaAttrNode = instancedBufferAttribute<'vec4'>(metaAttr, 'vec4');

      const spriteMat = new THREE.SpriteNodeMaterial({
        transparent: true,
        depthWrite: false,
        blending: isAdditiveLights
          ? THREE.AdditiveBlending
          : THREE.NormalBlending,
      });

      if (supportsCompute) {
        const posBuffer = instancedArray(part.startPositions, 'vec3');
        const velBuffer = instancedArray(part.count, 'vec3');
        const baseBuffer = instancedArray(part.basePositions, 'vec3');
        const startBuffer = instancedArray(part.startPositions, 'vec3');
        const metaBuffer = instancedArray(part.meta, 'vec4');

        const computeNode = Fn(() => {
          const pos = posBuffer.element(instanceIndex);
          const vel = velBuffer.element(instanceIndex);
          const basePos = baseBuffer.element(instanceIndex);
          const startPos = startBuffer.element(instanceIndex);
          const m = metaBuffer.element(instanceIndex);

          const dt = uDelta;
          const phase = m.y;
          const hNorm = m.z;

          const localGather = smoothstep(
            hNorm.mul(0.55),
            hNorm.mul(0.55).add(0.45),
            uGather
          );
          const swirlAngle = float(1.0).sub(localGather).mul(3.4);
          const ca = cos(swirlAngle);
          const sa = sin(swirlAngle);
          const rawTarget = mix(startPos, basePos, localGather);
          const swirledTarget = vec3(
            rawTarget.x.mul(ca).sub(rawTarget.z.mul(sa)),
            rawTarget.y,
            rawTarget.x.mul(sa).add(rawTarget.z.mul(ca))
          );

          const floatOffset = vec3(
            sin(uTime.mul(0.95).add(phase)).mul(0.03),
            cos(uTime.mul(1.15).add(phase.mul(1.3))).mul(0.035),
            cos(uTime.mul(0.85).add(phase.mul(0.7))).mul(0.03)
          ).mul(localGather);

          const target = swirledTarget.add(floatOffset);
          vel.addAssign(target.sub(pos).mul(float(14.0).mul(dt)));

          If(uPointerActive.greaterThan(0.01), () => {
            const toP = pos.sub(uPointerPos);
            const pDist = toP.length().add(0.001);
            If(pDist.lessThan(2.2), () => {
              const strength = float(1.0)
                .sub(pDist.div(2.2))
                .pow(2.0)
                .mul(uPointerActive)
                .mul(11.0);
              const pushDir = toP.div(pDist);
              const swirlDir = vec3(pushDir.z.negate(), float(0.25), pushDir.x);
              vel.addAssign(
                pushDir.mul(0.65).add(swirlDir.mul(0.55)).mul(strength).mul(dt)
              );
            });
          });

          If(uScatterAge.lessThan(0.45), () => {
            const fromBurst = pos.sub(uScatterOrigin);
            const bDist = fromBurst.length().add(0.001);
            If(bDist.lessThan(3.0), () => {
              const bFade = float(1.0).sub(uScatterAge.div(0.45));
              const bForce = float(1.0).sub(bDist.div(3.0)).mul(bFade).mul(26.0);
              vel.addAssign(fromBurst.div(bDist).mul(bForce).mul(dt));
            });
          });

          vel.mulAssign(float(1.0).sub(dt.mul(5.8)).clamp(0.6, 0.98));
          pos.addAssign(vel.mul(dt));
        })().compute(part.count);

        computeNodes.push(computeNode);
        spriteMat.positionNode = posBuffer.toAttribute();
      } else {
        const basePosAttr = new THREE.InstancedBufferAttribute(
          part.basePositions,
          3
        );
        const startPosAttr = new THREE.InstancedBufferAttribute(
          part.startPositions,
          3
        );
        const basePosNode = instancedBufferAttribute<'vec3'>(basePosAttr, 'vec3');
        const startPosNode = instancedBufferAttribute<'vec3'>(startPosAttr, 'vec3');

        spriteMat.positionNode = Fn(() => {
          const phase = metaAttrNode.y;
          const hNorm = metaAttrNode.z;

          const localGather = smoothstep(
            hNorm.mul(0.55),
            hNorm.mul(0.55).add(0.45),
            uGather
          );
          const swirlAngle = float(1.0).sub(localGather).mul(3.4);
          const ca = cos(swirlAngle);
          const sa = sin(swirlAngle);
          const blended = mix(startPosNode, basePosNode, localGather);
          const pos = vec3(
            blended.x.mul(ca).sub(blended.z.mul(sa)),
            blended.y,
            blended.x.mul(sa).add(blended.z.mul(ca))
          ).toVar();

          pos.x.addAssign(sin(uTime.mul(0.95).add(phase)).mul(0.03).mul(localGather));
          pos.y.addAssign(cos(uTime.mul(1.15).add(phase.mul(1.3))).mul(0.035).mul(localGather));
          pos.z.addAssign(cos(uTime.mul(0.85).add(phase.mul(0.7))).mul(0.03).mul(localGather));

          const toP = pos.sub(uPointerPos);
          const pDist = toP.length().add(0.001);
          const pFactor = float(1.0)
            .sub(pDist.div(2.2).clamp(0.0, 1.0))
            .pow(2.0)
            .mul(uPointerActive)
            .mul(0.42);
          pos.addAssign(toP.div(pDist).mul(pFactor));

          const fromBurst = pos.sub(uScatterOrigin);
          const bDist = fromBurst.length().add(0.001);
          const bProx = float(1.0).sub(bDist.div(2.9).clamp(0.0, 1.0));
          const bEnv = smoothstep(0.0, 0.22, uScatterAge).mul(
            float(1.0).sub(smoothstep(0.22, 1.35, uScatterAge))
          );
          pos.addAssign(fromBurst.div(bDist).mul(bProx).mul(bEnv).mul(0.95));

          return pos;
        })();
      }

      const hNorm = metaAttrNode.z;
      const phase = metaAttrNode.y;
      const shapeType = metaAttrNode.w;

      const breathPulse = sin(hNorm.mul(6.2).sub(uTime.mul(1.4))).mul(0.5).add(0.5);
      const twinkle = sin(uTime.mul(2.5).add(phase)).mul(0.38).add(0.62);
      const localReveal = smoothstep(
        hNorm.mul(0.45),
        hNorm.mul(0.45).add(0.32),
        uGather
      );

      // Sample per-particle quadrant from 2x2 sprite atlas
      const qIndex = floor(shapeType.add(0.5));
      const qCol = mod(qIndex, float(2.0));
      const qRow = float(1.0).sub(floor(qIndex.div(2.0)));
      const atlasUv = uv().mul(0.5).add(vec2(qCol.mul(0.5), qRow.mul(0.5)));
      const spriteSample = texture(textures.particleAtlas, atlasUv);

      if (isAdditiveLights) {
        // Crisp diamond-like pinpoint fairy lights: staggered twinkle prevents flat white-out while keeping peak brilliance vivid
        const peakTwinkle = twinkle.pow(2.1);
        const gain = peakTwinkle.mul(1.05).add(breathPulse.mul(0.24)).add(0.22);
        spriteMat.scaleNode = metaAttrNode.x
          .mul(0.052)
          .mul(peakTwinkle.mul(0.42).add(0.66))
          .mul(localReveal.mul(0.65).add(0.35));
        spriteMat.colorNode = colorAttrNode.mul(spriteSample.rgb).mul(gain);
        spriteMat.opacityNode = spriteSample.a
          .mul(0.66)
          .mul(localReveal.mul(0.85).add(0.15));
      } else {
        // Velvety jewel-emerald pine foliage (NormalBlending — builds sculpted dark-to-bright conifer depth)
        const foliageGlow = float(0.86).add(breathPulse.mul(0.24)).add(uBreath.mul(0.12));
        spriteMat.scaleNode = metaAttrNode.x
          .mul(0.084)
          .mul(localReveal.mul(0.65).add(0.35));
        spriteMat.colorNode = colorAttrNode.mul(foliageGlow);
        spriteMat.opacityNode = spriteSample.a
          .mul(0.76)
          .mul(localReveal.mul(0.88).add(0.12));
      }

      disposables.push(spriteMat);

      const sprite = new THREE.Sprite(spriteMat);
      sprite.count = part.count;
      sprite.frustumCulled = false;
      sprite.renderOrder = isAdditiveLights ? 2 : 1;
      group.add(sprite);
    };

    buildParticleLayer(foliage, false);
    buildParticleLayer(lights, true);

    return {
      group,
      setPointerWorld: (pos: THREE.Vector3 | null) => {
        if (pos) {
          uPointerPos.value.copy(pos);
          pointerActiveTarget = 1;
        } else {
          pointerActiveTarget = 0;
        }
      },
      triggerLocalScatter: (origin: THREE.Vector3) => {
        uScatterOrigin.value.copy(origin);
        scatterAge = 0;
        uScatterAge.value = 0;
      },
      update: ({
        renderer,
        supportsCompute: canCompute,
        elapsed,
        delta,
        gatherProgress,
        breathWave,
      }) => {
        const dt = Math.min(delta, 0.05);
        uTime.value = elapsed;
        uDelta.value = dt;
        uGather.value = gatherProgress;
        uBreath.value = breathWave;

        pointerActiveSmooth = THREE.MathUtils.damp(
          pointerActiveSmooth,
          pointerActiveTarget,
          6.5,
          dt
        );
        uPointerActive.value = pointerActiveSmooth;

        if (scatterAge < 4.0) {
          scatterAge += dt;
          uScatterAge.value = scatterAge;
        }

        trunkMesh.scale.setScalar(
          Math.max(0.001, THREE.MathUtils.smoothstep(gatherProgress, 0.15, 0.75))
        );

        if (canCompute && computeNodes.length > 0) {
          const gpuRenderer = renderer as THREE.WebGPURenderer;
          for (const node of computeNodes) {
            gpuRenderer.compute(node);
          }
        }
      },
      dispose: () => {
        for (const d of disposables) d.dispose();
      },
    };
  }

  // Emergency standalone WebGLRenderer fallback
  const fallbackGeo = new THREE.BufferGeometry();
  const raw = generateTreeParticles(count);
  fallbackGeo.setAttribute('position', new THREE.BufferAttribute(raw.basePositions, 3));
  fallbackGeo.setAttribute('color', new THREE.BufferAttribute(raw.colors, 3));
  const fallbackMat = new THREE.PointsMaterial({
    size: 0.1,
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  disposables.push(fallbackGeo, fallbackMat);
  const fallbackPoints = new THREE.Points(fallbackGeo, fallbackMat);
  group.add(fallbackPoints);

  return {
    group,
    setPointerWorld: () => {},
    triggerLocalScatter: () => {},
    update: ({ gatherProgress }) => {
      const s = 0.25 + 0.75 * gatherProgress;
      fallbackPoints.scale.setScalar(s);
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
