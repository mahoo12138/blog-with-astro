import * as THREE from 'three/webgpu';
import {
  Fn,
  color,
  float,
  instancedBufferAttribute,
  mix,
  sin,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl';
import { SCENE_PALETTE, TREE_CONFIG } from '../../app/config';
import type { Memory } from '../../data/memories';
import type { SceneTextures } from '../textures';
import {
  evaluateBranchDroop,
  evaluatePineRadius,
  generateSpiralRibbonPoints,
  groundHeightAt,
} from './treeDistribution';

export interface OrnamentInteractiveItem {
  memory: Memory;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  haloMesh: THREE.Mesh;
  pulseRing: THREE.Mesh;
  baseY: number;
  phase: number;
  hoverAmount: number;
  pulseAge: number;
}

export interface TreeDecorationsHandle {
  group: THREE.Group;
  interactables: THREE.Object3D[];
  ornaments: OrnamentInteractiveItem[];
  starGroup: THREE.Group;
  setHoveredId: (id: string | null) => void;
  pulseOrnament: (memoryId: string) => void;
  pulseTopStar: () => void;
  getOrnamentWorldPosition: (memoryId: string, out: THREE.Vector3) => boolean;
  update: (params: {
    elapsed: number;
    delta: number;
    ribbonProgress: number;
    starIgnite: number;
    gatherProgress: number;
  }) => void;
  dispose: () => void;
}

/**
 * Creates a faceted 3D 5-pointed star geometry via ExtrudeGeometry with bevels.
 */
function createBeveledStarGeometry(
  outerRadius: number,
  innerRadius: number,
  depth: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const spikes = 5;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (i * Math.PI) / spikes - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.55,
    bevelSize: outerRadius * 0.08,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/**
 * Creates a handcrafted multi-part luxury gift box (box body, overhanging lid,
 * crossed metallic ribbons, sculpted bow loops, and contact grounding).
 */
function createGiftBoxGroup(
  width: number,
  height: number,
  depth: number,
  wrapHex: number,
  ribbonHex: number,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const gift = new THREE.Group();

  const boxMat = new THREE.MeshStandardMaterial({
    color: wrapHex,
    roughness: 0.76,
    metalness: 0.06,
  });
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: ribbonHex,
    emissive: ribbonHex,
    emissiveIntensity: 0.12,
    roughness: 0.24,
    metalness: 0.78,
  });
  disposables.push(boxMat, ribbonMat);

  // 1. Primary box body (grounded at y = 0)
  const bodyGeo = new THREE.BoxGeometry(width, height * 0.84, depth);
  disposables.push(bodyGeo);
  const body = new THREE.Mesh(bodyGeo, boxMat);
  body.position.y = (height * 0.84) / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  gift.add(body);

  // 2. Overhanging lid
  const lidH = height * 0.22;
  const lidGeo = new THREE.BoxGeometry(width * 1.06, lidH, depth * 1.06);
  disposables.push(lidGeo);
  const lid = new THREE.Mesh(lidGeo, boxMat);
  lid.position.y = height - lidH * 0.5;
  lid.castShadow = true;
  lid.receiveShadow = true;
  gift.add(lid);

  // 3. Crossed satin metallic ribbons
  const bandW = Math.min(width, depth) * 0.16;
  const ribbonXGeo = new THREE.BoxGeometry(width * 1.08, height * 1.02, bandW);
  const ribbonZGeo = new THREE.BoxGeometry(bandW, height * 1.02, depth * 1.08);
  disposables.push(ribbonXGeo, ribbonZGeo);

  const ribbonX = new THREE.Mesh(ribbonXGeo, ribbonMat);
  ribbonX.position.y = height * 0.505;
  const ribbonZ = new THREE.Mesh(ribbonZGeo, ribbonMat);
  ribbonZ.position.y = height * 0.505;
  gift.add(ribbonX, ribbonZ);

  // 4. Twin sculpted bow loops + knot on top
  const loopGeo = new THREE.TorusGeometry(bandW * 1.05, bandW * 0.24, 8, 18);
  const knotGeo = new THREE.SphereGeometry(bandW * 0.45, 10, 10);
  disposables.push(loopGeo, knotGeo);

  const bowLeft = new THREE.Mesh(loopGeo, ribbonMat);
  bowLeft.position.set(-bandW * 0.85, height + bandW * 0.65, 0);
  bowLeft.rotation.set(0.35, 0.4, 0.55);
  const bowRight = new THREE.Mesh(loopGeo, ribbonMat);
  bowRight.position.set(bandW * 0.85, height + bandW * 0.65, 0);
  bowRight.rotation.set(-0.35, -0.4, -0.55);
  const knot = new THREE.Mesh(knotGeo, ribbonMat);
  knot.position.set(0, height + bandW * 0.3, 0);
  gift.add(bowLeft, bowRight, knot);

  return gift;
}

export function createTreeDecorations(
  memories: Memory[],
  spiralBeadCount: number,
  textures: SceneTextures,
  isNodeRenderer: boolean
): TreeDecorationsHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const interactables: THREE.Object3D[] = [];

  const uTime = uniform(0);
  const uRibbonProgress = uniform(1.0);

  // =========================================================================
  // 1. DOUBLE-HELIX CHAMPAGNE GOLD LIGHT RIBBON (Instanced Sprites + Soft Filament)
  // =========================================================================
  const spiralPoints = generateSpiralRibbonPoints(spiralBeadCount);
  const spPositions = new Float32Array(spiralPoints.length * 3);
  const spMeta = new Float32Array(spiralPoints.length * 3); // x: t (0..1), y: scale, z: strand

  for (let i = 0; i < spiralPoints.length; i++) {
    const p = spiralPoints[i];
    spPositions[i * 3] = p.x;
    spPositions[i * 3 + 1] = p.y;
    spPositions[i * 3 + 2] = p.z;
    spMeta[i * 3] = p.t;
    spMeta[i * 3 + 1] = p.scale;
    spMeta[i * 3 + 2] = p.strand;
  }

  if (isNodeRenderer) {
    const spPosAttr = new THREE.InstancedBufferAttribute(spPositions, 3);
    const spMetaAttr = new THREE.InstancedBufferAttribute(spMeta, 3);
    const spPosNode = instancedBufferAttribute<'vec3'>(spPosAttr, 'vec3');
    const spMetaNode = instancedBufferAttribute<'vec3'>(spMetaAttr, 'vec3');

    const ribbonMat = new THREE.SpriteNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const tVal = spMetaNode.x;
    const reveal = float(1.0).sub(smoothstep(uRibbonProgress.sub(0.08), uRibbonProgress, tVal));
    // Flowing golden light wave climbing along the spiral ribbon
    const flowWave = sin(tVal.mul(26.0).sub(uTime.mul(3.4))).mul(0.35).add(0.75);
    const goldColor = color(SCENE_PALETTE.champagneGold);
    const warmWhite = color(SCENE_PALETTE.warmWhite);

    ribbonMat.positionNode = spPosNode;
    ribbonMat.scaleNode = spMetaNode.y.mul(0.105).mul(flowWave.mul(0.32).add(0.72)).mul(reveal);

    // Quadrant 1 (4-point star flare) for crisp golden garland shimmer
    const flareUv = uv().mul(0.5).add(vec2(0.5, 0.5));
    const flareTex = texture(textures.particleAtlas, flareUv);

    ribbonMat.colorNode = mix(
      goldColor,
      warmWhite,
      flowWave.clamp(0.0, 1.0).mul(0.35)
    )
      .mul(flareTex.rgb)
      .mul(1.25);
    ribbonMat.opacityNode = flareTex.a.mul(reveal).mul(0.82);
    disposables.push(ribbonMat);

    const ribbonSprite = new THREE.Sprite(ribbonMat);
    ribbonSprite.count = spiralPoints.length;
    ribbonSprite.frustumCulled = false;
    group.add(ribbonSprite);
  } else {
    const fbGeo = new THREE.BufferGeometry();
    fbGeo.setAttribute('position', new THREE.BufferAttribute(spPositions, 3));
    const fbMat = new THREE.PointsMaterial({
      size: 0.14,
      color: SCENE_PALETTE.champagneGold,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    disposables.push(fbGeo, fbMat);
    group.add(new THREE.Points(fbGeo, fbMat));
  }

  // Delicate physical golden filament wrapping smoothly up the primary helix
  const curvePts: THREE.Vector3[] = [];
  const curveSamples = 140;
  for (let i = 0; i <= curveSamples; i++) {
    const t = i / curveSamples;
    const u = 0.04 + t * 0.92;
    const theta = t * 5.25 * Math.PI * 2;
    const r = evaluatePineRadius(u, theta) * 1.045 + 0.09;
    const droop = evaluateBranchDroop(u, 0.95) * 0.45;
    curvePts.push(
      new THREE.Vector3(
        Math.cos(theta) * r,
        TREE_CONFIG.baseY + u * TREE_CONFIG.height + droop,
        Math.sin(theta) * r
      )
    );
  }
  const helixCurve = new THREE.CatmullRomCurve3(curvePts);
  const tubeGeo = new THREE.TubeGeometry(helixCurve, 180, 0.018, 6, false);
  const tubeMat = new THREE.MeshBasicMaterial({
    color: SCENE_PALETTE.champagneGold,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(tubeGeo, tubeMat);
  const ribbonTube = new THREE.Mesh(tubeGeo, tubeMat);
  group.add(ribbonTube);

  // =========================================================================
  // 2. 3D COMPOSITE CROWN STAR AT TREE APEX
  // =========================================================================
  const starGroup = new THREE.Group();
  starGroup.position.set(0, TREE_CONFIG.starY, 0);

  const mainStarGeo = createBeveledStarGeometry(0.56, 0.23, 0.13);
  const innerStarGeo = createBeveledStarGeometry(0.32, 0.14, 0.2);
  disposables.push(mainStarGeo, innerStarGeo);

  const mainStarMat = new THREE.MeshStandardMaterial({
    color: 0xf7cf74,
    emissive: 0xe6a832,
    emissiveIntensity: 0.95,
    roughness: 0.16,
    metalness: 0.9,
  });
  const innerStarMat = new THREE.MeshBasicMaterial({
    color: 0xfff2cc,
  });
  disposables.push(mainStarMat, innerStarMat);

  const mainStarMesh = new THREE.Mesh(mainStarGeo, mainStarMat);
  const innerStarMesh = new THREE.Mesh(innerStarGeo, innerStarMat);
  starGroup.add(mainStarMesh, innerStarMesh);

  // Soft radiant celestial starlight halo behind the 3D crown star so beveled star facets stay crisp
  let starHaloMesh: THREE.Object3D;
  let setStarHaloOpacity = (_op: number) => {};
  if (isNodeRenderer) {
    const uStarHaloOp = uniform(0.78);
    const starFlareMat = new THREE.SpriteNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const flareUv = uv().mul(0.5).add(vec2(0.5, 0.5));
    const flareTex = texture(textures.particleAtlas, flareUv);
    starFlareMat.colorNode = vec3(1.0, 0.85, 0.48).mul(flareTex.rgb).mul(1.22);
    starFlareMat.opacityNode = flareTex.a.mul(uStarHaloOp);
    disposables.push(starFlareMat);
    const flareSprite = new THREE.Sprite(starFlareMat);
    flareSprite.scale.set(2.3, 2.3, 1);
    starHaloMesh = flareSprite;
    setStarHaloOpacity = (op: number) => {
      uStarHaloOp.value = op;
    };
  } else {
    const starGlowMat = new THREE.SpriteMaterial({
      color: 0xffe4a0,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    disposables.push(starGlowMat);
    const fallbackSprite = new THREE.Sprite(starGlowMat);
    fallbackSprite.scale.set(1.8, 1.8, 1);
    starHaloMesh = fallbackSprite;
    setStarHaloOpacity = (op: number) => {
      starGlowMat.opacity = op * 0.6;
    };
  }
  starGroup.add(starHaloMesh);

  // Generous invisible raycast collider for effortless top-star clicking
  const starHitGeo = new THREE.SphereGeometry(0.92, 14, 14);
  const hitMat = new THREE.MeshBasicMaterial({
    visible: false,
  });
  disposables.push(starHitGeo, hitMat);
  const starHitMesh = new THREE.Mesh(starHitGeo, hitMat);
  starHitMesh.userData = {
    interactionType: 'top-star',
    label: 'Wish Upon the Star',
  };
  starGroup.add(starHitMesh);
  interactables.push(starHitMesh);

  group.add(starGroup);

  // =========================================================================
  // 3. LUXURY MULTI-PART GIFT BOXES UNDER THE TREE
  // =========================================================================
  const giftsGroup = new THREE.Group();
  const giftSpecs = [
    { x: -1.65, z: 1.55, w: 0.88, h: 0.66, d: 0.82, rotY: 0.38, wrap: 0x5c182a, ribbon: 0xebd096 },
    { x: -0.65, z: 2.05, w: 0.66, h: 0.52, d: 0.66, rotY: -0.22, wrap: 0x132744, ribbon: 0xf7e3b5 },
    { x: 0.88, z: 1.92, w: 0.96, h: 0.72, d: 0.78, rotY: 0.52, wrap: 0x104535, ribbon: 0xe6c37a },
    { x: 1.95, z: 1.25, w: 0.72, h: 0.84, d: 0.72, rotY: -0.45, wrap: 0xd9cbb6, ribbon: 0x8f243b },
    { x: 1.55, z: -1.45, w: 0.86, h: 0.62, d: 0.86, rotY: 0.25, wrap: 0x1b3352, ribbon: 0xebd096 },
    { x: -1.78, z: -1.25, w: 0.82, h: 0.74, d: 0.74, rotY: -0.62, wrap: 0x6b2033, ribbon: 0xf3d89c },
    { x: -0.15, z: -2.1, w: 0.74, h: 0.54, d: 0.74, rotY: 0.82, wrap: 0x124c3a, ribbon: 0xf7e6be },
  ];

  for (const spec of giftSpecs) {
    const box = createGiftBoxGroup(
      spec.w,
      spec.h,
      spec.d,
      spec.wrap,
      spec.ribbon,
      disposables
    );
    const y = groundHeightAt(spec.x, spec.z);
    box.position.set(spec.x, y, spec.z);
    box.rotation.y = spec.rotY;
    giftsGroup.add(box);
  }
  group.add(giftsGroup);

  // =========================================================================
  // 4. 10 INTERACTIVE MEMORY KEEPSAKE ORNAMENTS ON THE TREE
  // =========================================================================
  const ornaments: OrnamentInteractiveItem[] = [];

  const miniStarGeo = createBeveledStarGeometry(0.28, 0.125, 0.068);
  const orbCoreGeo = new THREE.SphereGeometry(0.215, 24, 24);
  const orbCapGeo = new THREE.CylinderGeometry(0.062, 0.082, 0.08, 12);
  const polaroidFrameGeo = new THREE.BoxGeometry(0.38, 0.46, 0.032);
  const polaroidPhotoGeo = new THREE.PlaneGeometry(0.3, 0.3);
  const ornamentHaloGeo = new THREE.RingGeometry(0.29, 0.325, 36);
  const pulseRingGeo = new THREE.RingGeometry(0.25, 0.31, 36);
  const ornamentHitGeo = new THREE.SphereGeometry(0.5, 12, 12);
  disposables.push(
    miniStarGeo,
    orbCoreGeo,
    orbCapGeo,
    polaroidFrameGeo,
    polaroidPhotoGeo,
    ornamentHaloGeo,
    pulseRingGeo,
    ornamentHitGeo
  );

  // High-contrast metallic & jewel-toned ornament materials so every keepsake stands out cleanly
  const goldMetalMat = new THREE.MeshStandardMaterial({
    color: 0xf4c762,
    emissive: 0xc98a22,
    emissiveIntensity: 0.36,
    roughness: 0.16,
    metalness: 0.9,
  });
  const champagneOrbMat = new THREE.MeshStandardMaterial({
    color: 0xeed197,
    emissive: 0xc28f3d,
    emissiveIntensity: 0.24,
    roughness: 0.15,
    metalness: 0.74,
  });
  const roseOrbMat = new THREE.MeshStandardMaterial({
    color: 0xd96b88,
    emissive: 0x993552,
    emissiveIntensity: 0.28,
    roughness: 0.18,
    metalness: 0.62,
  });
  const sapphireOrbMat = new THREE.MeshStandardMaterial({
    color: 0x5ba3d9,
    emissive: 0x265b8a,
    emissiveIntensity: 0.28,
    roughness: 0.16,
    metalness: 0.68,
  });
  const polaroidPaperMat = new THREE.MeshStandardMaterial({
    color: 0xf5efe2,
    emissive: 0xd8c39e,
    emissiveIntensity: 0.16,
    roughness: 0.72,
    metalness: 0.04,
  });
  disposables.push(
    goldMetalMat,
    champagneOrbMat,
    roseOrbMat,
    sapphireOrbMat,
    polaroidPaperMat
  );

  memories.forEach((memory, index) => {
    const ornamentGroup = new THREE.Group();
    ornamentGroup.position.set(
      memory.position.x,
      memory.position.y,
      memory.position.z
    );
    // Orient keepsake outward away from tree center
    const outwardAngle = Math.atan2(memory.position.x, memory.position.z);
    ornamentGroup.rotation.y = outwardAngle;

    if (memory.ornamentStyle === 'star') {
      const starMesh = new THREE.Mesh(miniStarGeo, goldMetalMat);
      ornamentGroup.add(starMesh);
    } else if (memory.ornamentStyle === 'orb') {
      const orbPalette = [roseOrbMat, champagneOrbMat, sapphireOrbMat];
      const orbMat = orbPalette[index % orbPalette.length];
      const orbMesh = new THREE.Mesh(orbCoreGeo, orbMat);
      const capMesh = new THREE.Mesh(orbCapGeo, goldMetalMat);
      capMesh.position.y = 0.225;
      ornamentGroup.add(orbMesh, capMesh);
    } else {
      // Miniature floating Polaroid charm with rich dark-tinted photo window for instant legibility
      const frameMesh = new THREE.Mesh(polaroidFrameGeo, polaroidPaperMat);
      const photoMat = new THREE.MeshStandardMaterial({
        color: memory.fallbackPalette.skyBottom,
        emissive: memory.fallbackPalette.accent,
        emissiveIntensity: 0.22,
        roughness: 0.35,
        metalness: 0.15,
      });
      disposables.push(photoMat);
      const frontPhoto = new THREE.Mesh(polaroidPhotoGeo, photoMat);
      frontPhoto.position.set(0, 0.036, 0.018);
      const backPhoto = new THREE.Mesh(polaroidPhotoGeo, photoMat);
      backPhoto.position.set(0, 0.036, -0.018);
      backPhoto.rotation.y = Math.PI;
      const hookCap = new THREE.Mesh(orbCapGeo, goldMetalMat);
      hookCap.position.y = 0.255;
      ornamentGroup.add(frameMesh, frontPhoto, backPhoto, hookCap);
    }

    // Crisp subtle golden halo ring signaling an interactive memory keepsake without glare
    const haloMat = new THREE.MeshBasicMaterial({
      color: SCENE_PALETTE.champagneGold,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    disposables.push(haloMat);
    const haloMesh = new THREE.Mesh(ornamentHaloGeo, haloMat);
    ornamentGroup.add(haloMesh);

    // Expanding golden click-ripple ring
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xffe4a3,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    disposables.push(pulseMat);
    const pulseRing = new THREE.Mesh(pulseRingGeo, pulseMat);
    ornamentGroup.add(pulseRing);

    // Generous raycast target sphere
    const hitMesh = new THREE.Mesh(ornamentHitGeo, hitMat);
    hitMesh.userData = {
      interactionType: 'memory',
      memoryId: memory.id,
      memoryTitle: memory.title,
    };
    ornamentGroup.add(hitMesh);
    interactables.push(hitMesh);

    group.add(ornamentGroup);
    ornaments.push({
      memory,
      group: ornamentGroup,
      hitMesh,
      haloMesh,
      pulseRing,
      baseY: memory.position.y,
      phase: index * 0.92 + 0.4,
      hoverAmount: 0,
      pulseAge: 99,
    });
  });

  let hoveredId: string | null = null;
  let starPulseAge = 99;

  return {
    group,
    interactables,
    ornaments,
    starGroup,
    setHoveredId: (id: string | null) => {
      hoveredId = id;
    },
    pulseOrnament: (memoryId: string) => {
      const target = ornaments.find((o) => o.memory.id === memoryId);
      if (target) {
        target.pulseAge = 0;
      }
    },
    pulseTopStar: () => {
      starPulseAge = 0;
    },
    getOrnamentWorldPosition: (memoryId: string, out: THREE.Vector3) => {
      const target = ornaments.find((o) => o.memory.id === memoryId);
      if (!target) return false;
      target.group.getWorldPosition(out);
      return true;
    },
    update: ({ elapsed, delta, ribbonProgress, starIgnite, gatherProgress }) => {
      const dt = Math.min(delta, 0.05);
      uTime.value = elapsed;
      uRibbonProgress.value = ribbonProgress;

      // Filament opacity reveals with spiral ribbon
      tubeMat.opacity = ribbonProgress * 0.3;

      // Crown star gentle rotation, rhythmic pulse, and click-burst bloom
      if (starPulseAge < 2.0) {
        starPulseAge += dt;
      }
      const clickKick =
        starPulseAge < 1.2
          ? Math.sin((starPulseAge / 1.2) * Math.PI) * 0.32
          : 0;
      const starBeat = 1.0 + Math.sin(elapsed * 2.1) * 0.06 + clickKick;
      const starScale = Math.max(0.001, starIgnite * starBeat);
      starGroup.scale.setScalar(starScale);
      mainStarMesh.rotation.y = elapsed * 0.55;
      innerStarMesh.rotation.y = -elapsed * 0.7;
      setStarHaloOpacity((0.64 + Math.sin(elapsed * 2.4) * 0.14 + clickKick * 0.55) * starIgnite);
      mainStarMat.emissiveIntensity = 0.9 + Math.sin(elapsed * 2.1) * 0.24 + clickKick * 1.9;

      // Gifts gently appear once tree begins forming
      const giftScale = THREE.MathUtils.smoothstep(gatherProgress, 0.25, 0.85);
      giftsGroup.scale.setScalar(Math.max(0.001, giftScale));

      // Memory ornaments hover, bob, halo shimmer, and golden click pulse ring
      const ornamentReveal = THREE.MathUtils.smoothstep(gatherProgress, 0.6, 1.0);
      for (const item of ornaments) {
        const isHovered = hoveredId === item.memory.id;
        item.hoverAmount = THREE.MathUtils.damp(
          item.hoverAmount,
          isHovered ? 1 : 0,
          9.0,
          dt
        );

        const bob = Math.sin(elapsed * 1.35 + item.phase) * 0.045;
        item.group.position.y = item.baseY + bob;

        const baseScale = ornamentReveal * (1 + item.hoverAmount * 0.34);
        item.group.scale.setScalar(Math.max(0.001, baseScale));

        // Gentle shimmer tilt on halo ring
        item.haloMesh.rotation.z = elapsed * 0.65 + item.phase;
        item.haloMesh.rotation.x = Math.sin(elapsed * 0.9 + item.phase) * 0.32;
        const haloMat = item.haloMesh.material as THREE.MeshBasicMaterial;
        haloMat.opacity =
          (0.28 + Math.sin(elapsed * 2.2 + item.phase) * 0.1 + item.hoverAmount * 0.45) *
          ornamentReveal;

        // Expanding golden halo ring when clicked
        if (item.pulseAge < 1.35) {
          item.pulseAge += dt;
          const p = Math.min(1, item.pulseAge / 1.35);
          const easeOut = 1 - Math.pow(1 - p, 3);
          item.pulseRing.scale.setScalar(1 + easeOut * 4.2);
          const pMat = item.pulseRing.material as THREE.MeshBasicMaterial;
          pMat.opacity = (1 - p) * 0.85;
        } else {
          const pMat = item.pulseRing.material as THREE.MeshBasicMaterial;
          pMat.opacity = 0;
        }
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
