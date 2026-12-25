import * as THREE from 'three/webgpu';
import {
  Fn,
  color,
  cos,
  float,
  instancedBufferAttribute,
  mix,
  positionLocal,
  sin,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { SCENE_PALETTE } from '../app/config';
import type { SceneTextures } from './textures';
import { createSeededRng, groundHeightAt } from './tree/treeDistribution';

export interface WinterEnvironmentHandle {
  group: THREE.Group;
  update: (elapsed: number, skyReveal: number, starReveal: number, breathWave: number) => void;
  dispose: () => void;
}

export function createWinterEnvironment(
  scene: THREE.Scene,
  textures: SceneTextures,
  starfieldCount: number,
  isNodeRenderer: boolean
): WinterEnvironmentHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  scene.background = new THREE.Color(0x030712);
  // Rich midnight winter fog blending distant snowy pine silhouettes seamlessly into horizon
  scene.fog = new THREE.FogExp2(0x060f21, 0.0215);

  const uTime = uniform(0);
  const uSkyReveal = uniform(1);
  const uStarReveal = uniform(1);
  const uGlowPool = uniform(1);

  // 1. Deep midnight sky dome — velvety dark upper-left for razor-sharp typography, subtle moonlit mist upper-right
  const skyGeo = new THREE.SphereGeometry(125, 36, 24);
  disposables.push(skyGeo);

  let skyMat: THREE.Material;
  if (isNodeRenderer) {
    const nodeMat = new THREE.MeshBasicNodeMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    nodeMat.colorNode = Fn(() => {
      const dir = positionLocal.normalize();
      const h = dir.y.clamp(0.0, 1.0);
      const topCol = color(0x02050f);
      const midCol = color(0x061022);
      const horizonCol = color(0x0c1c36);
      const baseGrad = mix(horizonCol, midCol, smoothstep(0.0, 0.28, h));
      const fullSky = mix(baseGrad, topCol, smoothstep(0.22, 0.82, h));

      // Subtle moonlit silver-blue mist positioned in the upper-right sky away from top-left text
      const moonDir = vec3(0.46, 0.36, -0.81).normalize();
      const moonDot = dir.dot(moonDir).clamp(0.0, 1.0);
      const moonHalo = moonDot.pow(24.0).mul(0.18).add(moonDot.pow(160.0).mul(0.32));
      const moonColor = color(0x9ec8f2).mul(moonHalo);

      return fullSky.add(moonColor).mul(uSkyReveal);
    })();
    skyMat = nodeMat;
  } else {
    skyMat = new THREE.MeshBasicMaterial({
      color: 0x081326,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
  }
  disposables.push(skyMat);
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyDome);

  // 2. Ethereal Northern Lights (Aurora Borealis) curtains sweeping across upper winter sky
  const auroraGroup = new THREE.Group();
  const auroraCurtainConfigs = [
    { radius: 74, y: 24, height: 22, arcStart: Math.PI * 0.62, arcLen: Math.PI * 0.78, speed: 0.14, phase: 0.0, opacity: 0.32 },
    { radius: 84, y: 28, height: 26, arcStart: Math.PI * 0.74, arcLen: Math.PI * 0.72, speed: 0.1, phase: 2.3, opacity: 0.24 },
  ];

  for (const cfg of auroraCurtainConfigs) {
    const curtainGeo = new THREE.CylinderGeometry(
      cfg.radius,
      cfg.radius * 1.04,
      cfg.height,
      72,
      12,
      true,
      cfg.arcStart,
      cfg.arcLen
    );
    disposables.push(curtainGeo);

    let curtainMat: THREE.Material;
    if (isNodeRenderer) {
      const nodeMat = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      });

      const phaseF = float(cfg.phase);
      const speedF = float(cfg.speed);
      const baseOp = float(cfg.opacity);

      nodeMat.positionNode = Fn(() => {
        const p = positionLocal.toVar();
        const wave = sin(uv().x.mul(10.0).add(uTime.mul(speedF)).add(phaseF))
          .mul(2.4)
          .add(cos(uv().x.mul(17.0).sub(uTime.mul(speedF.mul(1.3)))).mul(1.1));
        p.z.addAssign(wave);
        return p;
      })();

      nodeMat.colorNode = Fn(() => {
        const u = uv().x;
        const v = uv().y;
        const t = uTime.mul(speedF).add(phaseF);
        const shift = sin(u.mul(6.5).add(t)).mul(0.5).add(0.5);
        const teal = color(SCENE_PALETTE.auroraTeal);
        const ice = color(SCENE_PALETTE.auroraBlue);
        const rose = color(SCENE_PALETTE.auroraRose);
        const lowerMix = mix(teal, ice, shift);
        return mix(lowerMix, rose, smoothstep(0.45, 0.95, v).mul(0.55));
      })();

      nodeMat.opacityNode = Fn(() => {
        const u = uv().x;
        const v = uv().y;
        const t = uTime.mul(speedF).add(phaseF);

        const verticalMask = smoothstep(0.0, 0.26, v).mul(
          float(1.0).sub(smoothstep(0.42, 1.0, v))
        );
        const edgeMask = smoothstep(0.0, 0.18, u).mul(
          float(1.0).sub(smoothstep(0.82, 1.0, u))
        );
        const folds = sin(u.mul(19.0).add(t.mul(1.7)))
          .mul(0.5)
          .add(0.5)
          .mul(0.55)
          .add(
            sin(u.mul(31.0).sub(t.mul(1.1)).add(v.mul(2.5)))
              .mul(0.5)
              .add(0.5)
              .mul(0.45)
          );

        return verticalMask.mul(edgeMask).mul(folds).mul(baseOp).mul(uSkyReveal);
      })();

      curtainMat = nodeMat;
    } else {
      curtainMat = new THREE.MeshBasicMaterial({
        color: SCENE_PALETTE.auroraTeal,
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      });
    }
    disposables.push(curtainMat);

    const curtain = new THREE.Mesh(curtainGeo, curtainMat);
    curtain.position.y = cfg.y;
    auroraGroup.add(curtain);
  }
  group.add(auroraGroup);

  // 3. Twinkling Night Starfield
  const starRng = createSeededRng(90210);
  const starPos = new Float32Array(starfieldCount * 3);
  const starCol = new Float32Array(starfieldCount * 3);
  const starMeta = new Float32Array(starfieldCount * 3);

  for (let i = 0; i < starfieldCount; i++) {
    const i3 = i * 3;
    const theta = starRng() * Math.PI * 2;
    const phi = Math.acos(0.08 + starRng() * 0.92);
    const radius = 78 + starRng() * 34;

    starPos[i3] = radius * Math.sin(phi) * Math.cos(theta);
    starPos[i3 + 1] = radius * Math.cos(phi) + 2.5;
    starPos[i3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

    const tint = starRng();
    if (tint < 0.65) {
      starCol[i3] = 0.84;
      starCol[i3 + 1] = 0.91;
      starCol[i3 + 2] = 1.0;
    } else if (tint < 0.88) {
      starCol[i3] = 1.0;
      starCol[i3 + 1] = 0.9;
      starCol[i3 + 2] = 0.72;
    } else {
      starCol[i3] = 0.98;
      starCol[i3 + 1] = 0.82;
      starCol[i3 + 2] = 0.9;
    }

    starMeta[i3] = 0.28 + Math.pow(starRng(), 2.4) * 0.72;
    starMeta[i3 + 1] = starRng() * Math.PI * 2;
    starMeta[i3 + 2] = 0.9 + starRng() * 2.4;
  }

  if (isNodeRenderer) {
    const posAttr = new THREE.InstancedBufferAttribute(starPos, 3);
    const colAttr = new THREE.InstancedBufferAttribute(starCol, 3);
    const metaAttr = new THREE.InstancedBufferAttribute(starMeta, 3);

    const posNode = instancedBufferAttribute<'vec3'>(posAttr, 'vec3');
    const colNode = instancedBufferAttribute<'vec3'>(colAttr, 'vec3');
    const metaNode = instancedBufferAttribute<'vec3'>(metaAttr, 'vec3');

    const starMat = new THREE.SpriteNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    starMat.positionNode = posNode;
    starMat.scaleNode = metaNode.x;

    const atlasUv = uv().mul(0.5).add(vec2(0.5, 0.5));
    const atlasSample = texture(textures.particleAtlas, atlasUv);
    const twinkle = sin(uTime.mul(metaNode.z).add(metaNode.y))
      .mul(0.35)
      .add(0.65);

    starMat.colorNode = colNode.mul(atlasSample.rgb).mul(1.15);
    starMat.opacityNode = atlasSample.a.mul(twinkle).mul(uStarReveal);
    disposables.push(starMat);

    const starSprite = new THREE.Sprite(starMat);
    starSprite.count = starfieldCount;
    starSprite.frustumCulled = false;
    group.add(starSprite);
  } else {
    const fallbackStarGeo = new THREE.BufferGeometry();
    fallbackStarGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    fallbackStarGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    const fallbackStarMat = new THREE.PointsMaterial({
      size: 0.4,
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    disposables.push(fallbackStarGeo, fallbackStarMat);
    group.add(new THREE.Points(fallbackStarGeo, fallbackStarMat));
  }

  // 4. Deep Moonlit Midnight Snowfield Ground (dark indigo-blue under starlight so tree & warm glow pool shine!)
  const groundGeo = new THREE.PlaneGeometry(150, 150, 64, 64);
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < gPos.count; i++) {
    const x = gPos.getX(i);
    const z = gPos.getZ(i);
    gPos.setY(i, groundHeightAt(x, z));
  }
  groundGeo.computeVertexNormals();
  disposables.push(groundGeo);

  const groundMat = isNodeRenderer
    ? new THREE.MeshStandardNodeMaterial({
        color: 0x1a2a42,
        roughness: 0.62,
        metalness: 0.14,
        bumpMap: textures.snowMicroBump,
        bumpScale: 0.1,
      })
    : new THREE.MeshStandardMaterial({
        color: 0x1a2a42,
        roughness: 0.62,
        metalness: 0.14,
        bumpMap: textures.snowMicroBump,
        bumpScale: 0.1,
      });
  disposables.push(groundMat);

  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // Soft warm golden light reflection pool radiating across the snow beneath the Christmas tree
  const poolGeo = new THREE.CircleGeometry(7.2, 48);
  poolGeo.rotateX(-Math.PI / 2);
  disposables.push(poolGeo);

  let poolMat: THREE.Material;
  if (isNodeRenderer) {
    const nodeMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dist = uv().sub(0.5).length().mul(2.0);
    const falloff = float(1.0).sub(smoothstep(0.0, 1.0, dist)).pow(2.35);
    nodeMat.colorNode = mix(
      color(0x284d6e),
      color(SCENE_PALETTE.champagneGold),
      float(1.0).sub(dist).clamp(0.0, 1.0)
    );
    nodeMat.opacityNode = falloff.mul(0.32).mul(uGlowPool);
    poolMat = nodeMat;
  } else {
    poolMat = new THREE.MeshBasicMaterial({
      color: SCENE_PALETTE.champagneGold,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }
  disposables.push(poolMat);
  const poolMesh = new THREE.Mesh(poolGeo, poolMat);
  poolMesh.position.y = 0.03;
  group.add(poolMesh);

  // Contact shadow disc directly beneath trunk & gift boxes
  const treeShadowGeo = new THREE.CircleGeometry(3.5, 36);
  treeShadowGeo.rotateX(-Math.PI / 2);
  const treeShadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  disposables.push(treeShadowGeo, treeShadowMat);
  const treeShadow = new THREE.Mesh(treeShadowGeo, treeShadowMat);
  treeShadow.position.y = 0.02;
  group.add(treeShadow);

  // 5. Distant Hazy Snowy Pine Forest Silhouette Ring (farther back & unified misty midnight tones)
  const forestCount = 110;
  const forestRng = createSeededRng(77441);

  const tier1Geo = new THREE.ConeGeometry(1.55, 3.2, 8);
  tier1Geo.translate(0, 1.8, 0);
  const tier2Geo = new THREE.ConeGeometry(1.2, 2.9, 8);
  tier2Geo.translate(0, 3.3, 0);
  const tier3Geo = new THREE.ConeGeometry(0.8, 2.5, 8);
  tier3Geo.translate(0, 4.6, 0);
  disposables.push(tier1Geo, tier2Geo, tier3Geo);

  const forestMat = new THREE.MeshStandardMaterial({
    color: 0x0b182a,
    roughness: 0.94,
    metalness: 0.02,
  });
  disposables.push(forestMat);

  const forestLayer1 = new THREE.InstancedMesh(tier1Geo, forestMat, forestCount);
  const forestLayer2 = new THREE.InstancedMesh(tier2Geo, forestMat, forestCount);
  const forestLayer3 = new THREE.InstancedMesh(tier3Geo, forestMat, forestCount);

  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();

  for (let i = 0; i < forestCount; i++) {
    const angle = (i / forestCount) * Math.PI * 2 + (forestRng() - 0.5) * 0.16;
    const radius = 36 + forestRng() * 32;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = groundHeightAt(x, z) - 0.35;
    const scale = 0.72 + forestRng() * 1.15;

    dummy.position.set(x, y, z);
    dummy.rotation.set(0, forestRng() * Math.PI * 2, (forestRng() - 0.5) * 0.03);
    dummy.scale.set(
      scale * (0.85 + forestRng() * 0.32),
      scale,
      scale * (0.85 + forestRng() * 0.32)
    );
    dummy.updateMatrix();

    forestLayer1.setMatrixAt(i, dummy.matrix);
    forestLayer2.setMatrixAt(i, dummy.matrix);
    forestLayer3.setMatrixAt(i, dummy.matrix);

    const shade = 0.72 + forestRng() * 0.42;
    tintColor.setRGB(0.05 * shade, 0.11 * shade, 0.19 * shade);
    forestLayer1.setColorAt(i, tintColor);
    forestLayer2.setColorAt(i, tintColor);
    tintColor.setRGB(0.07 * shade, 0.14 * shade, 0.23 * shade);
    forestLayer3.setColorAt(i, tintColor);
  }

  for (const layer of [forestLayer1, forestLayer2, forestLayer3]) {
    layer.instanceMatrix.needsUpdate = true;
    if (layer.instanceColor) layer.instanceColor.needsUpdate = true;
    layer.computeBoundingSphere();
  }

  group.add(forestLayer1, forestLayer2, forestLayer3);
  scene.add(group);

  return {
    group,
    update: (elapsed: number, skyReveal: number, starReveal: number, breathWave: number) => {
      uTime.value = elapsed;
      uSkyReveal.value = skyReveal;
      uStarReveal.value = starReveal;
      uGlowPool.value = (0.78 + breathWave * 0.3) * Math.max(0.2, starReveal);
    },
    dispose: () => {
      scene.remove(group);
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
