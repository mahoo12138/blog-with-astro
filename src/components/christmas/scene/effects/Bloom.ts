import * as THREE from 'three/webgpu';
import { Fn, float, pass, screenUV } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import type { QualityProfile } from '../../utils/qualityConfig';

export interface PostProcessingHandle {
  render: () => void;
  setBloomStrength: (strength: number) => void;
  setEnabled: (enabled: boolean) => void;
  dispose: () => void;
}

/**
 * Node-based WebGPU / TSL RenderPipeline with refined Unreal-style Bloom and soft cinematic vignette.
 * Automatically renders directly (zero overhead) on Software WebGL or Low quality profile.
 */
export function createPostProcessingPipeline(
  renderer: THREE.WebGPURenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  profile: QualityProfile,
  isSoftwareGl: boolean
): PostProcessingHandle {
  let enabled = profile.enableBloom && !isSoftwareGl;
  let pipeline: THREE.RenderPipeline | null = null;
  let bloomNode: ReturnType<typeof bloom> | null = null;

  if (!isSoftwareGl) {
    try {
      pipeline = new THREE.RenderPipeline(renderer);
      const scenePass = pass(scene, camera);
      const sceneColor = scenePass.getTextureNode('output');

      bloomNode = bloom(
        sceneColor,
        profile.bloomStrength,
        profile.bloomRadius,
        profile.bloomThreshold
      );

      // Subtle cinematic edge vignette so the dark midnight sky frames the glowing tree naturally
      const vignette = Fn(() => {
        const dist = screenUV.sub(0.5).length();
        return float(1.0).sub(dist.mul(0.58).pow(2.2)).clamp(0.62, 1.0);
      });

      const combined = sceneColor.add(bloomNode);
      pipeline.outputNode = combined.mul(vignette());
    } catch (err) {
      console.warn('TSL RenderPipeline setup unavailable, using direct rendering.', err);
      pipeline = null;
      bloomNode = null;
      enabled = false;
    }
  }

  return {
    render: () => {
      if (enabled && pipeline) {
        pipeline.render();
      } else {
        renderer.render(scene, camera);
      }
    },
    setBloomStrength: (strength: number) => {
      if (bloomNode) {
        bloomNode.strength.value = strength;
      }
    },
    setEnabled: (nextEnabled: boolean) => {
      enabled = nextEnabled && Boolean(pipeline) && !isSoftwareGl;
    },
    dispose: () => {
      if (pipeline && typeof (pipeline as unknown as { dispose?: () => void }).dispose === 'function') {
        (pipeline as unknown as { dispose: () => void }).dispose();
      }
      pipeline = null;
      bloomNode = null;
    },
  };
}
