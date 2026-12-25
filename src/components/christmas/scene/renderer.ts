import * as THREE from 'three/webgpu';
import * as LegacyTHREE from 'three';

export type RendererBackendType = 'webgpu' | 'webgl2-node' | 'webgl-legacy';

export interface RendererHandle {
  renderer: THREE.WebGPURenderer | LegacyTHREE.WebGLRenderer;
  domElement: HTMLCanvasElement;
  backendType: RendererBackendType;
  supportsCompute: boolean;
  isNodeRenderer: boolean;
  isSoftwareGl: boolean;
  setSize: (width: number, height: number) => void;
  setPixelRatio: (dpr: number) => void;
  dispose: () => void;
}

/**
 * Detects CPU software WebGL (SwiftShader, llvmpipe, WARP) from the GPU renderer string.
 * Used solely for rendering cost & frame pacing — never alters scene content or UI.
 */
export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Initializes the Three.js renderer with strict WebGPU-first priority:
 * 1. WebGPURenderer (WebGPU backend preferred; auto-fallback to WebGL 2 backend)
 * 2. Independent legacy WebGLRenderer if WebGPURenderer.init() throws
 */
export async function createChristmasRenderer(
  container: HTMLElement,
  maxPixelRatio: number,
  onDeviceLost?: () => void
): Promise<RendererHandle> {
  const isSoftwareGl = detectSoftwareWebGL();
  const width = Math.max(1, container.clientWidth || window.innerWidth);
  const height = Math.max(1, container.clientHeight || window.innerHeight);
  const targetDpr = isSoftwareGl
    ? 1
    : Math.min(window.devicePixelRatio || 1, maxPixelRatio);

  // Attempt 1: WebGPURenderer (WebGPU primary + WebGL 2 automatic fallback)
  try {
    const renderer = new THREE.WebGPURenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });

    renderer.setPixelRatio(targetDpr);
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    if (!isSoftwareGl) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    await renderer.init();

    const backend = renderer.backend as unknown as {
      isWebGPUBackend?: boolean;
      device?: { lost?: Promise<{ reason?: string }> };
    };
    const isWebGPU = Boolean(backend?.isWebGPUBackend);

    if (isWebGPU && backend?.device?.lost && onDeviceLost) {
      backend.device.lost
        .then((info) => {
          if (info?.reason !== 'destroyed') {
            onDeviceLost();
          }
        })
        .catch(() => {
          // Ignore rejected promise during teardown
        });
    }

    container.appendChild(renderer.domElement);

    return {
      renderer,
      domElement: renderer.domElement,
      backendType: isWebGPU ? 'webgpu' : 'webgl2-node',
      supportsCompute: isWebGPU,
      isNodeRenderer: true,
      isSoftwareGl,
      setSize: (w: number, h: number) => renderer.setSize(w, h),
      setPixelRatio: (dpr: number) =>
        renderer.setPixelRatio(isSoftwareGl ? 1 : dpr),
      dispose: () => {
        renderer.setAnimationLoop(null);
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      },
    };
  } catch (err) {
    console.warn('WebGPURenderer initialization failed; falling back to WebGLRenderer.', err);
  }

  // Attempt 2: Independent standalone WebGLRenderer fallback
  const fallback = new LegacyTHREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    alpha: false,
    powerPreference: 'high-performance',
  });
  fallback.setPixelRatio(targetDpr);
  fallback.setSize(width, height);
  fallback.toneMapping = LegacyTHREE.ACESFilmicToneMapping;
  fallback.toneMappingExposure = 1.08;
  fallback.outputColorSpace = LegacyTHREE.SRGBColorSpace;
  fallback.shadowMap.enabled = !isSoftwareGl;

  container.appendChild(fallback.domElement);

  return {
    renderer: fallback,
    domElement: fallback.domElement,
    backendType: 'webgl-legacy',
    supportsCompute: false,
    isNodeRenderer: false,
    isSoftwareGl,
    setSize: (w: number, h: number) => fallback.setSize(w, h),
    setPixelRatio: (dpr: number) =>
      fallback.setPixelRatio(isSoftwareGl ? 1 : dpr),
    dispose: () => {
      fallback.setAnimationLoop(null);
      fallback.dispose();
      if (fallback.domElement.parentNode === container) {
        container.removeChild(fallback.domElement);
      }
    },
  };
}

/**
 * Software-WebGL frame pacer that waits for CPU GL draw completion (fenceSync) before
 * pausing 80ms so headless / software browsers remain responsive and never starve input.
 */
export function scheduleAfterSoftwareDraw(
  canvas: HTMLCanvasElement,
  callback: () => void,
  timerRef: { current: number }
): void {
  const gl = canvas.getContext('webgl2') as WebGL2RenderingContext | null;
  if (!gl || typeof gl.fenceSync !== 'function') {
    timerRef.current = window.setTimeout(callback, 90);
    return;
  }

  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();

  const poll = () => {
    const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
    if (status === gl.UNSIGNALED) {
      timerRef.current = window.setTimeout(poll, 8);
    } else {
      if (sync) gl.deleteSync(sync);
      timerRef.current = window.setTimeout(callback, 80);
    }
  };

  timerRef.current = window.setTimeout(poll, 8);
}
