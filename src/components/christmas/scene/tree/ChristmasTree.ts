import * as THREE from 'three/webgpu';
import { TREE_CONFIG } from '../../app/config';
import type { Memory } from '../../data/memories';
import type { QualityProfile } from '../../utils/qualityConfig';
import type { SceneTextures } from '../textures';
import { createTreeDecorations, type TreeDecorationsHandle } from './TreeDecorations';
import { createTreeParticles, type TreeParticlesHandle } from './TreeParticles';

export interface ChristmasTreeHandle {
  group: THREE.Group;
  particles: TreeParticlesHandle;
  decorations: TreeDecorationsHandle;
  pointerProxy: THREE.Mesh;
  update: (params: {
    renderer: THREE.WebGPURenderer | unknown;
    supportsCompute: boolean;
    elapsed: number;
    delta: number;
    gatherProgress: number;
    ribbonProgress: number;
    starIgnite: number;
    breathWave: number;
  }) => void;
  dispose: () => void;
}

export function createChristmasTree(
  scene: THREE.Scene,
  memories: Memory[],
  profile: QualityProfile,
  textures: SceneTextures,
  isNodeRenderer: boolean,
  supportsCompute: boolean
): ChristmasTreeHandle {
  const group = new THREE.Group();

  const particles = createTreeParticles(
    profile.treeParticleCount,
    textures,
    isNodeRenderer,
    supportsCompute
  );
  const decorations = createTreeDecorations(
    memories,
    profile.spiralBeadCount,
    textures,
    isNodeRenderer
  );

  // Invisible tapered proxy cone strictly for 3D mouse hover particle perturbation (fast raycast)
  const proxyGeo = new THREE.ConeGeometry(
    TREE_CONFIG.baseRadius * 1.05,
    TREE_CONFIG.height,
    12
  );
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const pointerProxy = new THREE.Mesh(proxyGeo, proxyMat);
  pointerProxy.position.y = TREE_CONFIG.baseY + TREE_CONFIG.height * 0.5;

  group.add(particles.group, decorations.group, pointerProxy);
  scene.add(group);

  return {
    group,
    particles,
    decorations,
    pointerProxy,
    update: (params) => {
      particles.update({
        renderer: params.renderer,
        supportsCompute: params.supportsCompute,
        elapsed: params.elapsed,
        delta: params.delta,
        gatherProgress: params.gatherProgress,
        breathWave: params.breathWave,
      });
      decorations.update({
        elapsed: params.elapsed,
        delta: params.delta,
        ribbonProgress: params.ribbonProgress,
        starIgnite: params.starIgnite,
        gatherProgress: params.gatherProgress,
      });
    },
    dispose: () => {
      scene.remove(group);
      particles.dispose();
      decorations.dispose();
      proxyGeo.dispose();
      proxyMat.dispose();
    },
  };
}
