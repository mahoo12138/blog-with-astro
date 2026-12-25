import * as THREE from 'three/webgpu';

export interface ParticleUpdateContext {
  renderer: THREE.WebGPURenderer | unknown;
  elapsed: number;
  delta: number;
  supportsCompute: boolean;
  introProgress: number;
  skyReveal: number;
}

export interface GpuParticleLayer {
  object: THREE.Object3D;
  update: (ctx: ParticleUpdateContext) => void;
  dispose: () => void;
}
