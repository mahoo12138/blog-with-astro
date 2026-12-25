import * as THREE from 'three/webgpu';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SCENE_PALETTE, TREE_CONFIG } from '../../app/config';

export interface SceneLightingHandle {
  starLight: THREE.PointLight;
  coreLight: THREE.PointLight;
  update: (elapsed: number, introStarFactor: number, breathWave: number) => void;
  dispose: () => void;
}

export function setupSceneLighting(
  scene: THREE.Scene,
  renderer: THREE.WebGPURenderer | unknown,
  isNodeRenderer: boolean,
  isSoftwareGl: boolean,
  shadowMapSize: number
): SceneLightingHandle {
  // Studio PMREM reflection environment so metallic ribbons, gold stars, and baubles sparkle realistically
  let envRT: THREE.RenderTarget | null = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer as THREE.WebGPURenderer);
    const room = new RoomEnvironment();
    envRT = pmrem.fromScene(room, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.45;
    room.dispose();
    pmrem.dispose();
  } catch {
    // Graceful skip if PMREM unsupported on emergency fallback
  }

  // Cool midnight winter sky / deep snow bounce fill
  const hemiLight = new THREE.HemisphereLight(0x507cb0, 0x0b162a, 0.52);
  scene.add(hemiLight);

  // Crisp silver-blue moonlight directional rim light for 3D ornament & gift bevels
  const moonKey = new THREE.DirectionalLight(0xa8ccf2, 0.9);
  moonKey.position.set(12, 18, 10);
  if (!isSoftwareGl && isNodeRenderer) {
    moonKey.castShadow = true;
    moonKey.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    moonKey.shadow.camera.near = 2;
    moonKey.shadow.camera.far = 42;
    const d = 10;
    moonKey.shadow.camera.left = -d;
    moonKey.shadow.camera.right = d;
    moonKey.shadow.camera.top = d;
    moonKey.shadow.camera.bottom = -d;
    moonKey.shadow.bias = -0.0005;
    moonKey.shadow.normalBias = 0.02;
  }
  scene.add(moonKey);

  // Warm golden candle-hearth core light inside the Christmas tree illuminating snow & gifts
  const coreLight = new THREE.PointLight(SCENE_PALETTE.champagneGold, 10.5, 15, 1.8);
  coreLight.position.set(0, 2.6, 0.25);
  scene.add(coreLight);

  // Warm starlight beacon at the crown of the tree
  const starLight = new THREE.PointLight(SCENE_PALETTE.warmWhite, 10, 14, 1.85);
  starLight.position.set(0, TREE_CONFIG.starY + 0.1, 0);
  scene.add(starLight);

  // Sculptural warm candlelight fill from front-left so ornaments & gifts model crisply in 3D
  const giftFill = new THREE.PointLight(0xffd296, 6.2, 13, 1.75);
  giftFill.position.set(-2.6, 3.4, 5.2);
  scene.add(giftFill);

  return {
    starLight,
    coreLight,
    update: (elapsed: number, introStarFactor: number, breathWave: number) => {
      const starPulse = 0.88 + 0.2 * Math.sin(elapsed * 2.1);
      starLight.intensity = 10.5 * introStarFactor * starPulse;
      coreLight.intensity = 9.5 + breathWave * 3.0;
    },
    dispose: () => {
      if (envRT) {
        envRT.dispose();
        scene.environment = null;
      }
      scene.remove(hemiLight, moonKey, coreLight, starLight, giftFill);
    },
  };
}
