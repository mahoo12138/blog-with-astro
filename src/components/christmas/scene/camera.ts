import * as THREE from 'three/webgpu';
import { CAMERA_CONFIG } from '../app/config';

export function createChristmasCamera(
  width: number,
  height: number
): THREE.PerspectiveCamera {
  const aspect = Math.max(0.25, width / Math.max(1, height));
  const camera = new THREE.PerspectiveCamera(
    CAMERA_CONFIG.fov,
    aspect,
    CAMERA_CONFIG.near,
    CAMERA_CONFIG.far
  );

  applyResponsiveCameraPosition(camera, aspect);
  camera.lookAt(
    CAMERA_CONFIG.target.x,
    CAMERA_CONFIG.target.y,
    CAMERA_CONFIG.target.z
  );

  return camera;
}

export function applyResponsiveCameraPosition(
  camera: THREE.PerspectiveCamera,
  aspect: number
): void {
  // Pull back gracefully on narrow mobile portrait viewports so the full tree + star stay framed
  const portraitPullback = aspect < 0.85 ? (0.85 - aspect) * 11.5 : 0;
  camera.position.set(
    CAMERA_CONFIG.initialPosition.x,
    CAMERA_CONFIG.initialPosition.y + portraitPullback * 0.08,
    CAMERA_CONFIG.initialPosition.z + portraitPullback
  );
}
