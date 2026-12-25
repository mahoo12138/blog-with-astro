import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA_CONFIG } from '../../app/config';

export interface CameraControlsHandle {
  controls: OrbitControls;
  setParallaxNdc: (x: number, y: number) => void;
  setPaused: (paused: boolean) => void;
  update: (delta: number, introElapsed: number, reducedMotion: boolean) => void;
  dispose: () => void;
}

export function createCameraControls(
  camera: THREE.PerspectiveCamera,
  domElement: HTMLCanvasElement,
  isSoftwareGl: boolean
): CameraControlsHandle {
  const controls = new OrbitControls(camera, domElement);
  controls.target.set(
    CAMERA_CONFIG.target.x,
    CAMERA_CONFIG.target.y,
    CAMERA_CONFIG.target.z
  );

  controls.enablePan = false;
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.055;
  controls.rotateSpeed = 0.52;
  controls.zoomSpeed = 0.65;
  controls.minDistance = CAMERA_CONFIG.minDistance;
  controls.maxDistance = CAMERA_CONFIG.maxDistance;
  controls.minPolarAngle = CAMERA_CONFIG.minPolarAngle;
  controls.maxPolarAngle = CAMERA_CONFIG.maxPolarAngle;

  controls.autoRotate = !isSoftwareGl;
  controls.autoRotateSpeed = 0.34;

  let userInteracting = false;
  let paused = false;
  let targetParallaxX = 0;
  let targetParallaxY = 0;
  let currentParallaxX = 0;
  let currentParallaxY = 0;

  const baseTarget = new THREE.Vector3(
    CAMERA_CONFIG.target.x,
    CAMERA_CONFIG.target.y,
    CAMERA_CONFIG.target.z
  );

  const onStart = () => {
    userInteracting = true;
  };
  const onEnd = () => {
    userInteracting = false;
  };
  controls.addEventListener('start', onStart);
  controls.addEventListener('end', onEnd);

  return {
    controls,
    setParallaxNdc: (x: number, y: number) => {
      targetParallaxX = THREE.MathUtils.clamp(x, -1, 1);
      targetParallaxY = THREE.MathUtils.clamp(y, -1, 1);
    },
    setPaused: (nextPaused: boolean) => {
      paused = nextPaused;
      controls.enabled = !nextPaused;
    },
    update: (delta: number, introElapsed: number, reducedMotion: boolean) => {
      const dt = Math.min(delta, 0.05);
      controls.autoRotate =
        !isSoftwareGl && !paused && !userInteracting && !reducedMotion && introElapsed > 1.2;

      // Subtle atmospheric mouse parallax by gently nudging look target
      const desiredX = paused || reducedMotion ? 0 : targetParallaxX * 0.38;
      const desiredY = paused || reducedMotion ? 0 : targetParallaxY * 0.22;
      currentParallaxX = THREE.MathUtils.damp(currentParallaxX, desiredX, 3.6, dt);
      currentParallaxY = THREE.MathUtils.damp(currentParallaxY, desiredY, 3.6, dt);

      controls.target.set(
        baseTarget.x + currentParallaxX,
        baseTarget.y + currentParallaxY,
        baseTarget.z
      );

      controls.update();
    },
    dispose: () => {
      controls.removeEventListener('start', onStart);
      controls.removeEventListener('end', onEnd);
      controls.dispose();
    },
  };
}
