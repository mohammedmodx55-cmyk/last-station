// تحديد الشيء الذي ينظر إليه اللاعب (شعاع من منتصف الشاشة)
import * as THREE from './three.module.min.js';

export function createInteractor(camera, interactables, statics, reach = 2.5) {
  const ray = new THREE.Raycaster();
  ray.far = reach;
  const center = new THREE.Vector2(0, 0);
  return function find() {
    camera.updateMatrixWorld();
    ray.setFromCamera(center, camera);
    const active = interactables.filter((o) => o.visible);
    const hit = ray.intersectObjects(active, true)[0];
    if (!hit) return null;
    const wall = ray.intersectObjects(statics, false)[0];
    if (wall && wall.distance < hit.distance - 0.2) return null;   // لا تفاعل عبر الجدران
    let o = hit.object;
    while (o && !o.userData.id) o = o.parent;
    return o;
  };
}
