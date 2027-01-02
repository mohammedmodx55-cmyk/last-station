// أدوات بناء المجسمات: صناديق مشطوفة، دمج حسب الخامة والمنطقة، أنابيب ومسامير
import * as THREE from './three.module.min.js';

/** صندوق مشطوف الحواف (44 مثلثًا): الشطف يلتقط الضوء فلا يبدو مكعبًا */
export function bevelGeo(w, h, d, c = 0.015) {
  const hx = w / 2, hy = h / 2, hz = d / 2;
  c = Math.min(c, hx * 0.45, hy * 0.45, hz * 0.45);
  const pos = [], nor = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), mid = new THREE.Vector3();
  function poly(pts) {
    mid.set(0, 0, 0); pts.forEach((p) => mid.add(p));
    n.crossVectors(a.subVectors(pts[1], pts[0]), b.subVectors(pts[2], pts[0])).normalize();
    if (n.dot(mid) < 0) { pts.reverse(); n.negate(); }
    for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); }
  }
  const X = (x, y, z) => new THREE.Vector3(x * hx, y * (hy - c), z * (hz - c));
  const Y = (x, y, z) => new THREE.Vector3(x * (hx - c), y * hy, z * (hz - c));
  const Z = (x, y, z) => new THREE.Vector3(x * (hx - c), y * (hy - c), z * hz);
  const S = [-1, 1], Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const s of S) {
    poly(Q.map(([i, j]) => X(s, i, j))); poly(Q.map(([i, j]) => Y(i, s, j))); poly(Q.map(([i, j]) => Z(i, j, s)));
  }
  for (const s of S) for (const t of S) {
    poly([X(s, t, -1), X(s, t, 1), Y(s, t, 1), Y(s, t, -1)]);
    poly([Y(-1, s, t), Y(1, s, t), Z(1, s, t), Z(-1, s, t)]);
    poly([X(s, -1, t), X(s, 1, t), Z(s, 1, t), Z(s, -1, t)]);
    for (const u of S) poly([X(s, t, u), Y(s, t, u), Z(s, t, u)]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  worldUV(g);
  return g;
}

/** إسقاط UV من الإحداثيات: الخامة تتكرر كل مترين وتستمر بين القطع المتجاورة */
export function worldUV(g) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ay >= ax && ay >= az) uv.setXY(i, p.getX(i) / 2, p.getZ(i) / 2);
    else if (ax >= az) uv.setXY(i, p.getZ(i) / 2, p.getY(i) / 2);
    else uv.setXY(i, p.getX(i) / 2, p.getY(i) / 2);
  }
}

export function mergeGeos(geos) {
  const merged = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const size = geos[0].attributes[name].itemSize;
    const arr = new Float32Array(geos.reduce((s, g) => s + g.attributes[name].array.length, 0));
    let o = 0;
    for (const g of geos) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    merged.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return merged;
}

/** يدمج أبناء المجموعة المتشابهين في الخامة لتقليل أوامر الرسم */
export function bake(group) {
  const by = new Map();
  for (const mesh of [...group.children]) {
    if (!mesh.isMesh || mesh.userData.keep || !mesh.material.visible) continue;
    mesh.updateMatrix();
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    g.applyMatrix4(mesh.matrix);
    if (!by.has(mesh.material)) by.set(mesh.material, []);
    by.get(mesh.material).push(g);
    group.remove(mesh);
  }
  for (const [material, geos] of by) {
    const mesh = new THREE.Mesh(mergeGeos(geos), material);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

// المناطق: تفصل الدمج حتى يُستبعد ما هو خارج مجال الرؤية
// 0 الصالة، 1 الممر وغرفة التحكم (وجدار باب الرصيف)، 2 ما خلف ذلك الباب
const zoneOf = (x, z) => (z > 0 ? 0 : z < -16.3 ? 2 : 1);

export function createKit() {
  const batches = new Map();
  const m4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), euler = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();

  function add(geo, material, x, y, z, rx = 0, ry = 0, rz = 0, projectUV = true) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(m4.compose(at.set(x, y, z), quat.setFromEuler(euler.set(rx, ry, rz)), one));
    if (projectUV) worldUV(g);
    const key = `${zoneOf(x, z)}|${material.uuid}`;
    if (!batches.has(key)) batches.set(key, { material, geos: [] });
    batches.get(key).geos.push(g);
  }
  const box = (w, h, d, m, x, y, z, ry = 0, rx = 0, rz = 0) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, rx, ry, rz);
  const bev = (w, h, d, m, x, y, z, ry = 0, rx = 0, rz = 0, c) => add(bevelGeo(w, h, d, c), m, x, y, z, rx, ry, rz);
  const cyl = (r, h, m, x, y, z, rx = 0, rz = 0, seg = 10, r2 = r) => add(new THREE.CylinderGeometry(r, r2, h, seg), m, x, y, z, rx, 0, rz);
  /** أسطوانة بين نقطتين */
  function rod(a, b, r, m, seg = 6) {
    const va = new THREE.Vector3(...a), dir = new THREE.Vector3(...b).sub(va), len = dir.length();
    const g = new THREE.CylinderGeometry(r, r, len, seg).toNonIndexed();
    g.applyQuaternion(quat.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    add(g, m, va.x + (dir.x * len) / 2, va.y + (dir.y * len) / 2, va.z + (dir.z * len) / 2);
  }
  /** كابل أو أنبوب منحنٍ يمر بالنقاط */
  function tube(points, r, m, segments = 16) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const g = new THREE.TubeGeometry(curve, segments, r, 5).toNonIndexed();
    const mid = points[Math.floor(points.length / 2)];
    const key = `${zoneOf(mid[0], mid[2])}|${m.uuid}`;
    worldUV(g);
    if (!batches.has(key)) batches.set(key, { material: m, geos: [] });
    batches.get(key).geos.push(g);
  }
  /** رأس مسمار: ثماني أوجه مفلطح (8 مثلثات) يظهر من الجهتين. axis: اتجاه بروزه */
  const bolt = (m, x, y, z, axis = 'y', r = 0.022) => {
    const g = new THREE.OctahedronGeometry(r * 1.3);
    g.scale(1, 0.55, 1);
    add(g, m, x, y, z, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0);
  };
  /** جسم دوراني من مقطع [نصف قطر، ارتفاع] */
  const lathe = (profile, m, x, y, z, seg = 14) => {
    const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), seg);
    add(g, m, x, y, z);
  };

  function finish(scene) {
    return [...batches].map(([key, { material, geos }]) => {
      const mesh = new THREE.Mesh(mergeGeos(geos), material);
      mesh.userData.zone = Number(key.split('|')[0]);
      mesh.receiveShadow = true; mesh.castShadow = true; mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      return mesh;
    });
  }
  return { add, box, bev, cyl, rod, tube, bolt, lathe, finish };
}

/** بقع وظلال مخبوزة: كلها مجسم واحد فوق الأسطح */
export function createDecals(atlas) {
  const layers = { shadow: [], grime: [] };
  /** cell: رقم الخلية في الأطلس. rot حول العمود، flat للأرض/السقف */
  function place(layer, cell, w, h, x, y, z, { ry = 0, flat = false, spin = 0, flip = false } = {}) {
    const g = new THREE.PlaneGeometry(w, h).toNonIndexed();
    const uv = g.attributes.uv, cx = (cell % 4) / 4, cy = 0.5 - Math.floor(cell / 4) * 0.5;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i), v = flip ? 1 - uv.getY(i) : uv.getY(i);
      uv.setXY(i, cx + (0.01 + u * 0.98) / 4, cy + (0.01 + v * 0.98) / 2);
    }
    if (spin) g.rotateZ(spin);
    if (flat) g.rotateX(-Math.PI / 2);
    g.rotateY(ry); g.translate(x, y, z);
    layers[layer].push(g);
  }
  function finish(scene) {
    const common = { map: atlas, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide };
    const materials = {
      shadow: new THREE.MeshBasicMaterial({ ...common, color: 0x000000 }),
      grime: new THREE.MeshLambertMaterial(common),
    };
    const meshes = {};
    for (const [name, geos] of Object.entries(layers)) {
      const mesh = new THREE.Mesh(mergeGeos(geos), materials[name]);
      mesh.matrixAutoUpdate = false; mesh.renderOrder = name === 'shadow' ? 1 : 2;
      scene.add(mesh);
      meshes[name] = mesh;
    }
    return meshes;
  }
  return { shadow: (...a) => place('shadow', ...a), grime: (...a) => place('grime', ...a), finish };
}
