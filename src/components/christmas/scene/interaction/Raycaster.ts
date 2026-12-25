import * as THREE from 'three/webgpu';

export interface HoverPayload {
  type: 'memory' | 'top-star';
  id: string;
  label: string;
  screenX: number;
  screenY: number;
}

export interface SceneRaycasterCallbacks {
  onHoverChange: (hover: HoverPayload | null) => void;
  onPointerTreeHit: (worldPos: THREE.Vector3 | null) => void;
  onSelectMemory: (memoryId: string) => void;
  onSelectTopStar: () => void;
  onParallaxNdc: (x: number, y: number) => void;
}

export interface SceneRaycasterHandle {
  dispose: () => void;
}

const _ndc = new THREE.Vector2();
const _hitPoint = new THREE.Vector3();

/**
 * Throttled raycaster over the lightweight interactables array (10 ornaments + crown star)
 * plus a single tree cone proxy for 3D particle mouse perturbation.
 * Cleanly distinguishes clicks from orbit drags (< 9px travel) on desktop and mobile touch.
 */
export function attachSceneRaycaster(
  domElement: HTMLCanvasElement,
  camera: THREE.PerspectiveCamera,
  interactables: THREE.Object3D[],
  treeProxy: THREE.Object3D,
  callbacks: SceneRaycasterCallbacks
): SceneRaycasterHandle {
  const raycaster = new THREE.Raycaster();
  let lastHoverKey: string | null = null;
  let lastMoveTime = 0;
  let pointerDownX = 0;
  let pointerDownY = 0;
  let pointerDownTime = 0;

  const updateNdc = (clientX: number, clientY: number) => {
    const rect = domElement.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    _ndc.x = ((clientX - rect.left) / w) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / h) * 2 + 1;
    return rect;
  };

  const onPointerMove = (e: PointerEvent) => {
    updateNdc(e.clientX, e.clientY);
    callbacks.onParallaxNdc(_ndc.x, _ndc.y);

    // Throttle raycasting to ~30Hz so pointer movement never causes frame drops
    const now = performance.now();
    if (now - lastMoveTime < 32) return;
    lastMoveTime = now;

    raycaster.setFromCamera(_ndc, camera);

    // 1. Check ornament & crown star hover
    const hits = raycaster.intersectObjects(interactables, false);
    if (hits.length > 0) {
      const ud = hits[0].object.userData as {
        interactionType?: 'memory' | 'top-star';
        memoryId?: string;
        memoryTitle?: string;
        label?: string;
      };
      const id = ud.interactionType === 'top-star' ? 'top-star' : (ud.memoryId ?? '');
      const label = ud.interactionType === 'top-star' ? (ud.label ?? 'Star') : (ud.memoryTitle ?? 'Memory');
      const key = `${id}:${Math.round(e.clientX / 6)}:${Math.round(e.clientY / 6)}`;
      if (key !== lastHoverKey) {
        lastHoverKey = key;
        domElement.style.cursor = 'pointer';
        callbacks.onHoverChange({
          type: ud.interactionType ?? 'memory',
          id,
          label,
          screenX: e.clientX,
          screenY: e.clientY,
        });
      }
    } else if (lastHoverKey !== null) {
      lastHoverKey = null;
      domElement.style.cursor = 'grab';
      callbacks.onHoverChange(null);
    }

    // 2. Check tree silhouette proxy for gentle 3D particle mouse perturbation
    const proxyHits = raycaster.intersectObject(treeProxy, false);
    if (proxyHits.length > 0) {
      _hitPoint.copy(proxyHits[0].point);
      callbacks.onPointerTreeHit(_hitPoint);
    } else {
      callbacks.onPointerTreeHit(null);
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
    pointerDownTime = performance.now();
    if (lastHoverKey === null) {
      domElement.style.cursor = 'grabbing';
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (lastHoverKey === null) {
      domElement.style.cursor = 'grab';
    }

    const travel = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
    const elapsed = performance.now() - pointerDownTime;
    // Ignore orbit drags or long holds
    if (travel > 9 || elapsed > 550) return;

    updateNdc(e.clientX, e.clientY);
    raycaster.setFromCamera(_ndc, camera);
    const hits = raycaster.intersectObjects(interactables, false);
    if (hits.length === 0) return;

    const ud = hits[0].object.userData as {
      interactionType?: 'memory' | 'top-star';
      memoryId?: string;
    };

    if (ud.interactionType === 'top-star') {
      callbacks.onSelectTopStar();
    } else if (ud.interactionType === 'memory' && ud.memoryId) {
      callbacks.onSelectMemory(ud.memoryId);
    }
  };

  const onPointerLeave = () => {
    if (lastHoverKey !== null) {
      lastHoverKey = null;
      callbacks.onHoverChange(null);
    }
    callbacks.onPointerTreeHit(null);
    callbacks.onParallaxNdc(0, 0);
  };

  domElement.style.cursor = 'grab';
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('pointerleave', onPointerLeave);

  return {
    dispose: () => {
      domElement.removeEventListener('pointermove', onPointerMove);
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('pointerleave', onPointerLeave);
    },
  };
}
