// تحديد الشيء الذي ينظر إليه اللاعب (شعاع من منتصف الشاشة) وإبرازه
import * as THREE from './three.module.min.js';

export function createInteractor(camera, interactables, occluders, reach = 2.5) {
  const ray = new THREE.Raycaster();
  ray.far = reach;
  const center = new THREE.Vector2(0, 0);
  const point = new THREE.Vector3();
  return function find() {
    camera.updateMatrixWorld();
    ray.setFromCamera(center, camera);
    const hit = ray.intersectObjects(interactables.filter((o) => o.visible), true)[0];
    if (!hit) return null;
    // الجدران صناديق بسيطة: أرخص بكثير من فحص كل المثلثات، ولا تفاعل عبرها
    for (const box of occluders) {
      if (ray.ray.intersectBox(box, point) && point.distanceTo(ray.ray.origin) < hit.distance - 0.05) return null;
    }
    let o = hit.object;
    while (o && !o.userData.id) o = o.parent;
    return o;
  };
}

/** توهج خفيف على الشيء المستهدف (بتبديل خامة، دون أي معالجة لاحقة) */
export function createHighlighter() {
  const cache = new Map();
  let current = [];
  const glow = (material) => {
    if (!cache.has(material)) {
      const m = material.clone();
      if (m.emissive) { m.emissive.setHex(0x3a2a10); m.emissiveMap = null; } else m.color.multiplyScalar(1.35);
      cache.set(material, m);
    }
    return cache.get(material);
  };
  function clear() {
    for (const [mesh, original] of current) mesh.material = original;
    current = [];
  }
  return {
    clear,
    set(object) {
      clear();
      object?.traverse((mesh) => {
        if (!mesh.isMesh || !mesh.material.visible) return;
        current.push([mesh, mesh.material]);
        mesh.material = glow(mesh.material);
      });
    },
  };
}
