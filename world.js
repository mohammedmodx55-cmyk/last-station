// بناء المنطقة الأولى. الوحدة = متر. اللاعب ينظر مبدئيًا نحو -Z.
import * as THREE from './three.module.min.js';
import { makeTextures, sign, powerDiagram, canvasTexture } from './textures.js';

export const BREAKERS = [
  { id: 'tunnel', name: 'النفق' }, { id: 'signals', name: 'الإشارات' }, { id: 'entrance', name: 'المدخل' },
  { id: 'platform', name: 'الرصيف' }, { id: 'corridor', name: 'الممر' },
];

export function buildWorld(scene) {
  const tex = makeTextures();
  const mat = {};
  for (const [k, map] of Object.entries(tex)) mat[k] = new THREE.MeshLambertMaterial({ map });
  const flat = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
  Object.assign(mat, {
    iron: flat(0x25282a), rust: flat(0x5a3522), dark: flat(0x0b0c0d), brass: flat(0x8a7038),
    yellow: flat(0x8d7420), red: flat(0x7a1d16), paper: flat(0xbfb59a), train: flat(0x2c3d38),
  });

  const batches = new Map();       // دمج المجسمات الثابتة حسب الخامة لتقليل أوامر الرسم
  const colliders = [];
  const interactables = [];

  function addStatic(geo, material, x, y, z, ry = 0, rx = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(g);
  }
  // صندوق بإحداثيات UV متناسبة مع حجمه (الخامة تتكرر كل مترين)
  function boxGeo(w, h, d) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let i = 0; i < uv.count; i++) {
      const [a, b] = dims[Math.floor(i / 4)];
      uv.setXY(i, uv.getX(i) * a / 2, uv.getY(i) * b / 2);
    }
    return g;
  }
  const box = (w, h, d, m, x, y, z, ry, rx, rz) => addStatic(boxGeo(w, h, d), m, x, y, z, ry, rx, rz);
  const cyl = (r, h, m, x, y, z, rx, rz, seg = 10) => addStatic(new THREE.CylinderGeometry(r, r, h, seg), m, x, y, z, 0, rx, rz);
  const solid = (x1, z1, x2, z2) => { const c = { x1, z1, x2, z2, on: true }; colliders.push(c); return c; };

  // جدار على محور X أو Z مع قاعدة داكنة وإطار علوي
  function wall(x1, z1, x2, z2, h, from = 0) {
    const w = Math.max(x2 - x1, 0.3), d = Math.max(z2 - z1, 0.3);
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    if (from > 0) { box(w, h - from, d, mat.wall, cx, (h + from) / 2, cz); return; }
    box(w + 0.03, 1.1, d + 0.03, mat.dado, cx, 0.55, cz);
    box(w + 0.07, 0.07, d + 0.07, mat.iron, cx, 1.13, cz);
    box(w, h - 1.1, d, mat.wall, cx, (h + 1.1) / 2, cz);
    solid(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2);
  }
  const slab = (x1, z1, x2, z2, y, m) => box(x2 - x1, 0.2, z2 - z1, m, (x1 + x2) / 2, y, (z1 + z2) / 2);

  function plane(map, w, h, x, y, z, ry = 0, lit = true) {
    const m = lit ? new THREE.MeshLambertMaterial({ map }) : new THREE.MeshBasicMaterial({ map });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.position.set(x, y, z); mesh.rotation.y = ry; scene.add(mesh);
    return mesh;
  }

  // مجسم تفاعلي: مجموعة + صندوق التقاط غير مرئي
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  function item(id, label, x, y, z, hit) {
    const group = new THREE.Group(); group.position.set(x, y, z);
    group.add(new THREE.Mesh(new THREE.BoxGeometry(...hit), hitMat));
    group.userData = { id, label };
    scene.add(group); interactables.push(group);
    return group;
  }
  function part(parent, geo, m, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); parent.add(mesh); return mesh;
  }
  const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  /* ---------- الأرضيات والأسقف ---------- */
  slab(-6, 0, 6, 10, -0.1, mat.floor);    slab(-6, 0, 6, 10, 4.6, mat.ceiling);
  slab(-2, -16, 2, 0, -0.1, mat.floor);   slab(-2, -16, 2, 0, 3.3, mat.ceiling);
  slab(2, -10, 7, -4, -0.1, mat.wood);    slab(2, -10, 7, -4, 3.1, mat.ceiling);
  slab(-10, -22, 10, -16, -0.1, mat.concrete);
  slab(-10, -26, 10, -16, 5.1, mat.ceiling);
  slab(-10, -26, 10, -22, -1.1, mat.dark);

  /* ---------- الجدران ---------- */
  wall(-6.3, 10, 6.3, 10.3, 4.5);
  wall(-6.3, 0, -6, 10, 4.5); wall(6, 0, 6.3, 10, 4.5);
  wall(-6, -0.15, -2, 0.15, 4.5); wall(2, -0.15, 6, 0.15, 4.5);
  wall(-2, -0.15, 2, 0.15, 4.5, 3.2);
  wall(-2.3, -15.85, -2, 0, 3.2);
  wall(2, -6.2, 2.3, 0, 3.2); wall(2, -15.85, 2.3, -7.8, 3.2); wall(2, -7.8, 2.3, -6.2, 3.2, 2.5);
  wall(2.3, -4.15, 7.3, -3.85, 3); wall(2.3, -10.15, 7.3, -9.85, 3); wall(7, -9.85, 7.3, -4.15, 3);
  wall(-10, -16.15, -1.1, -15.85, 5); wall(1.1, -16.15, 10, -15.85, 5); wall(-1.1, -16.15, 1.1, -15.85, 5, 2.6);
  wall(-10.3, -26, -10, -16, 5); wall(10, -26, 10.3, -16, 5);
  box(20, 6.2, 0.3, mat.wall, 0, 2, -26.15);
  // حافة الرصيف (لا يمكن النزول للسكة)
  box(20, 1, 0.1, mat.concrete, 0, -0.6, -22);
  box(20, 0.02, 0.18, mat.yellow, 0, 0.012, -21.65);
  solid(-10, -23, 10, -21.8);

  /* ---------- مدخل المحطة ---------- */
  for (const x of [-3.6, 3.6]) for (const z of [2.6, 7.4]) {
    cyl(0.22, 4.5, mat.iron, x, 2.25, z);
    cyl(0.34, 0.25, mat.rust, x, 0.12, z); cyl(0.34, 0.18, mat.rust, x, 4.35, z);
    solid(x - 0.28, z - 0.28, x + 0.28, z + 0.28);
  }
  for (const z of [2.6, 7.4]) box(12, 0.25, 0.2, mat.iron, 0, 4.4, z);
  const bench = (x, z, ry) => {
    for (let i = -1; i <= 1; i++) {
      const o = i * 0.17;
      box(2, 0.05, 0.14, mat.wood, x + Math.sin(ry) * o, 0.48, z + Math.cos(ry) * o, ry);
      box(2, 0.13, 0.05, mat.wood, x - Math.sin(ry) * 0.3, 0.8 + i * 0.18, z - Math.cos(ry) * 0.3, ry);
    }
    for (const s of [-0.85, 0.85]) {
      box(0.07, 0.48, 0.55, mat.iron, x + Math.cos(ry) * s, 0.24, z - Math.sin(ry) * s, ry);
      box(0.07, 0.65, 0.05, mat.iron, x + Math.cos(ry) * s - Math.sin(ry) * 0.33, 0.78, z - Math.sin(ry) * s - Math.cos(ry) * 0.33, ry);
    }
    const hx = Math.abs(Math.cos(ry)) + Math.abs(Math.sin(ry)) * 0.35, hz = Math.abs(Math.sin(ry)) + Math.abs(Math.cos(ry)) * 0.35;
    solid(x - hx, z - hz, x + hx, z + hz);
  };
  bench(-4.6, 8.9, Math.PI); bench(0.2, 6.2, 0.15);
  // البوابة الخارجية المغلقة بالسلاسل
  for (let i = -7; i <= 7; i++) cyl(0.035, 3, mat.iron, i * 0.2, 1.5, 9.82, 0, 0, 6);
  for (const y of [0.15, 1.5, 3]) box(3, 0.1, 0.1, mat.iron, 0, y, 9.82);
  for (let i = 0; i < 9; i++) addStatic(new THREE.TorusGeometry(0.07, 0.018, 5, 8), mat.rust, -0.4 + i * 0.1, 1.3 - Math.sin(i / 8 * Math.PI) * 0.14, 9.72, i % 2 ? 1.2 : 0);
  item('exit', 'فحص البوابة', 0, 1.3, 9.7, [3, 2, 0.3]);
  plane(sign(['المحطة المركزية']), 3.4, 0.85, 0, 3.7, 9.83, Math.PI);
  // شباك التذاكر
  box(2.4, 1.05, 0.7, mat.wood, 4.6, 0.52, 5); box(2.55, 0.08, 0.85, mat.iron, 4.6, 1.09, 5);
  for (const x of [3.45, 4.6, 5.75]) box(0.08, 1.2, 0.08, mat.brass, x, 1.72, 5);
  box(2.4, 0.3, 0.12, mat.wood, 4.6, 2.45, 5);
  plane(sign(['التذاكر'], { w: 256, h: 64, size: 40 }), 1.2, 0.3, 4.6, 2.45, 5.07);
  solid(3.3, 4.55, 6, 5.45);
  // الساعة المتوقفة
  plane(canvasTexture(256, 256, (g) => {
    g.fillStyle = '#d6ccae'; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill();
    g.strokeStyle = '#1b150e'; g.lineWidth = 10; g.stroke();
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.beginPath(); g.moveTo(128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92); g.lineTo(128 + Math.sin(a) * 110, 128 - Math.cos(a) * 110); g.stroke(); }
    g.beginPath(); g.moveTo(128, 128); g.lineTo(66, 152); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(150, 36); g.stroke();
  }), 0.9, 0.9, -5.83, 2.9, 4, Math.PI / 2).material.alphaTest = 0.5;
  item('clock', 'فحص الساعة', -5.75, 2.3, 4, [0.3, 1.8, 1.2]);
  // حقائب متروكة
  box(0.7, 0.45, 0.3, mat.rust, -5.4, 0.23, 2, 0.4); box(0.55, 0.35, 0.25, mat.train, -5.3, 0.63, 2.05, 0.2);
  box(0.4, 0.6, 0.22, mat.wood, -5.5, 0.3, 2.7, -0.3);
  solid(-6, 1.6, -5, 3);

  // المصباح اليدوي بجوار نقطة البداية
  box(0.6, 0.45, 0.6, mat.wood, -2.1, 0.23, 6.4, 0.3); solid(-2.45, 6.05, -1.75, 6.75);
  const torch = item('torch', 'التقاط المصباح', -2.1, 0.55, 6.4, [0.6, 0.5, 0.6]);
  part(torch, new THREE.CylinderGeometry(0.05, 0.05, 0.3, 10), mat.brass).rotation.z = Math.PI / 2;
  part(torch, new THREE.CylinderGeometry(0.075, 0.055, 0.09, 10), new THREE.MeshBasicMaterial({ color: 0xffe9a8 }), -0.18).rotation.z = Math.PI / 2;

  /* ---------- الممر الرئيسي ---------- */
  for (let z = -2; z >= -14; z -= 4) {
    box(4, 0.22, 0.2, mat.iron, 0, 3.12, z);
    for (const x of [-1.93, 1.93]) box(0.14, 3.2, 0.2, mat.iron, x, 1.6, z);
  }
  cyl(0.07, 15.6, mat.rust, -1.75, 2.85, -8, Math.PI / 2);
  cyl(0.045, 15.6, mat.iron, -1.82, 2.62, -8, Math.PI / 2);
  cyl(0.05, 15.6, mat.iron, 1.8, 2.9, -8, Math.PI / 2);
  for (let i = 0; i < 26; i++) box(0.22, 0.01, 0.3, mat.paper, Math.sin(i * 7.3) * 1.6, 0.006 + i * 0.0002, -((i * 2.9) % 15), i * 1.7);
  plane(sign(['← الأرصفة ١ - ٢'], { size: 50 }), 1.9, 0.48, 0, 2.75, -1.9);

  // خزانة الصيانة (فيها المصهر)
  box(0.4, 1.7, 0.08, mat.metal, -1.8, 0.95, -11.45); box(0.4, 1.7, 0.08, mat.metal, -1.8, 0.95, -10.55);
  box(0.4, 0.08, 0.98, mat.metal, -1.8, 1.8, -11); box(0.4, 0.08, 0.98, mat.metal, -1.8, 1.05, -11);
  box(0.4, 0.3, 0.98, mat.metal, -1.8, 0.15, -11);
  box(0.05, 1.7, 0.98, mat.dark, -1.98, 0.95, -11);
  solid(-2, -11.5, -1.55, -10.5);
  const cabinet = item('cabinet', 'فتح خزانة الصيانة', -1.58, 1.42, -11, [0.12, 0.72, 0.84]);
  const cabinetDoor = new THREE.Group(); cabinetDoor.position.set(0, 0, -0.41); cabinet.add(cabinetDoor);
  part(cabinetDoor, bx(0.04, 0.7, 0.82), mat.metal, 0, 0, 0.41);
  part(cabinetDoor, bx(0.04, 0.12, 0.04), mat.brass, 0.04, 0, 0.72);
  const fuse = item('fuse', 'أخذ المصهر', -1.73, 1.2, -11, [0.3, 0.22, 0.36]);
  part(fuse, new THREE.CylinderGeometry(0.06, 0.06, 0.2, 10), mat.paper).rotation.x = Math.PI / 2;
  for (const z of [-0.12, 0.12]) part(fuse, new THREE.CylinderGeometry(0.07, 0.07, 0.05, 10), mat.brass, 0, 0, z).rotation.x = Math.PI / 2;
  plane(sign(['صيانة'], { w: 256, h: 80, size: 44, bg: '#6d5a18', fg: '#111' }), 0.6, 0.19, -1.82, 2.05, -11, Math.PI / 2);

  // ملصق يتغير رقمه بعد عودة الكهرباء
  const posterTex = (n) => sign(['رحلات الليلة', 'آخر قطار', `رصيف ${n}`], { w: 256, h: 340, bg: '#b3a684', fg: '#2a1a10', size: 40 });
  const poster = plane(posterTex('٢'), 0.8, 1.06, -1.83, 1.85, -5, Math.PI / 2);
  item('poster', 'قراءة الملصق', -1.8, 1.8, -5, [0.15, 1.1, 0.85]);

  /* ---------- الأبواب ---------- */
  function door(id, label, x, z, width, axis, slide) {
    const g = item(id, label, x, 1.25, z, axis === 'z' ? [0.24, 2.5, width] : [width, 2.5, 0.24]);
    const size = (t, w, h) => axis === 'z' ? bx(t, h, w) : bx(w, h, t);
    part(g, size(0.12, width, 2.5), mat.metal);
    for (const y of [-0.9, 0, 0.9]) part(g, size(0.16, width - 0.1, 0.09), mat.iron, 0, y, 0);
    part(g, size(0.2, 0.08, 0.3), mat.brass, axis === 'x' ? width * 0.35 : 0, -0.1, axis === 'z' ? width * 0.35 : 0);
    const col = axis === 'z' ? solid(x - 0.15, z - width / 2, x + 0.15, z + width / 2) : solid(x - width / 2, z - 0.15, x + width / 2, z + 0.15);
    return { group: g, col, axis, closed: axis === 'z' ? z : x, open: (axis === 'z' ? z : x) + slide, target: 0, t: 0 };
  }
  const doors = {
    control: door('controlDoor', 'فتح باب غرفة التحكم', 2.15, -7, 1.6, 'z', -1.55),
    platform: door('platformDoor', 'فتح باب الرصيف', 0, -16, 2.2, 'x', 2.15),
  };
  plane(sign(['غرفة التحكم'], { w: 384, h: 96, size: 48 }), 1.2, 0.3, 1.82, 2.72, -7, -Math.PI / 2);
  plane(sign(['إلى الرصيف'], { w: 384, h: 96, size: 48 }), 1.4, 0.35, 0, 2.85, -15.8);

  /* ---------- غرفة التحكم ---------- */
  box(0.9, 0.08, 2.2, mat.wood, 6.4, 0.85, -7);
  for (const z of [-8, -6]) box(0.8, 0.85, 0.08, mat.iron, 6.4, 0.42, z);
  solid(5.9, -8.15, 7, -5.85);
  for (const [z, c] of [[-7.6, mat.iron], [-6.9, mat.train]]) { box(0.35, 0.4, 0.5, c, 6.6, 1.1, z); box(0.02, 0.28, 0.38, mat.dark, 6.41, 1.12, z); }
  for (let i = 0; i < 8; i++) cyl(0.03, 0.05, i % 3 ? mat.brass : mat.red, 6.15, 0.91, -7.9 + i * 0.24);
  const note = item('note', 'قراءة ورقة العامل', 6.2, 0.93, -6.2, [0.45, 0.15, 0.45]);
  part(note, bx(0.26, 0.01, 0.34), mat.paper).rotation.y = 0.3;
  box(0.5, 0.06, 0.5, mat.iron, 5.3, 0.5, -6.6, 0.5); cyl(0.04, 0.5, mat.iron, 5.3, 0.25, -6.6); box(0.5, 0.55, 0.05, mat.iron, 5.08, 0.82, -6.72, 2.0);
  solid(5, -6.9, 5.6, -6.3);
  // مخطط التغذية على الجدار
  plane(powerDiagram(), 1.6, 1.2, 4, 1.8, -4.17, Math.PI);
  item('diagram', 'فحص المخطط', 4, 1.8, -4.22, [1.6, 1.2, 0.1]);
  // لوحة القواطع على الجدار الشمالي
  box(2.6, 1.5, 0.16, mat.metal, 4.4, 1.45, -9.78);
  const breakers = {};
  BREAKERS.forEach((b, i) => {
    const x = 3.45 + i * 0.4;
    const g = item(`breaker:${b.id}`, `قاطع ${b.name}`, x, 1.35, -9.62, [0.36, 0.62, 0.18]);
    part(g, bx(0.2, 0.5, 0.05), mat.dark, 0, 0, -0.04);
    const lever = part(g, bx(0.09, 0.2, 0.1), mat.red, 0, -0.12, 0.02);
    plane(sign([b.name], { w: 128, h: 64, size: 30 }), 0.36, 0.18, x, 1.82, -9.69);
    breakers[b.id] = { lever, group: g };
  });
  const main = item('mainLever', 'الذراع الرئيسي', 5.5, 1.35, -9.62, [0.4, 0.8, 0.22]);
  part(main, bx(0.26, 0.66, 0.05), mat.dark, 0, 0, -0.04);
  const mainArm = new THREE.Group(); main.add(mainArm);
  part(mainArm, bx(0.07, 0.3, 0.07), mat.brass, 0, -0.14, 0.04);
  part(mainArm, bx(0.18, 0.08, 0.1), mat.red, 0, -0.29, 0.05);
  plane(sign(['الرئيسي'], { w: 128, h: 64, size: 30 }), 0.4, 0.2, 5.5, 1.88, -9.69);
  const slot = item('fuseSlot', 'فحص خانة المصهر', 3.55, 0.88, -9.62, [0.5, 0.25, 0.18]);
  part(slot, bx(0.36, 0.14, 0.04), mat.dark, 0, 0, -0.04);
  const slotFuse = part(slot, new THREE.CylinderGeometry(0.045, 0.045, 0.28, 10), mat.paper); slotFuse.rotation.z = Math.PI / 2; slotFuse.visible = false;
  const panelLamp = new THREE.MeshBasicMaterial({ color: 0x220000 });
  const lampMesh = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), panelLamp); lampMesh.position.set(5.5, 2.05, -9.68); scene.add(lampMesh);

  /* ---------- الرصيف والسكة ---------- */
  for (const x of [-6, -2, 2.8, 7]) {
    cyl(0.14, 5, mat.iron, x, 2.5, -20.4);
    box(1.2, 0.12, 0.12, mat.iron, x, 4.3, -20.4, 0, 0, 0.5); box(1.2, 0.12, 0.12, mat.iron, x, 4.3, -20.4, 0, 0, -0.5);
    solid(x - 0.2, -20.6, x + 0.2, -20.2);
  }
  box(20, 0.2, 0.2, mat.iron, 0, 4.85, -20.4);
  for (const z of [-23.3, -24.7]) box(20, 0.12, 0.09, mat.rust, 0, -0.9, z);
  for (let x = -9.6; x < 10; x += 0.7) box(0.22, 0.07, 2.3, mat.wood, x, -0.98, -24);
  // عربة قطار مهجورة في طرف الرصيف
  box(7, 2.6, 2.5, mat.train, -6.2, 0.9, -24); box(7.1, 0.25, 2.6, mat.iron, -6.2, 2.3, -24);
  for (let x = -9; x <= -3.6; x += 1.3) { box(0.9, 0.8, 0.04, mat.dark, x, 1.35, -22.73); box(1, 0.06, 0.06, mat.brass, x, 0.92, -22.72); }
  for (const x of [-8.4, -4]) cyl(0.4, 2.3, mat.dark, x, -0.55, -24, Math.PI / 2);
  bench(5.5, -16.7, 0);
  plane(sign(['رصيف ١'], { w: 384, h: 128 }), 1.5, 0.5, -3, 3.4, -20.2);
  plane(sign(['رصيف ٢'], { w: 384, h: 128 }), 1.5, 0.5, 4, 3.4, -20.2);
  const board = plane(sign(['— — —'], { w: 512, h: 160, bg: '#050505', fg: '#3a2a10' }), 3.2, 1, 0, 3.6, -25.95, 0, false);
  const boardOn = sign(['القطار القادم', 'رصيف ٧'], { w: 512, h: 160, bg: '#0a0603', fg: '#ffae35', size: 58 });
  box(0.5, 0.9, 0.3, mat.metal, 2.2, 1.1, -16.35); solid(1.9, -16.55, 2.5, -16.2);
  const callBox = item('callbox', 'فحص هاتف الطوارئ', 2.2, 1.2, -16.55, [0.55, 0.8, 0.2]);
  part(callBox, bx(0.1, 0.36, 0.08), mat.red);

  /* ---------- دمج المجسمات الثابتة ---------- */
  const statics = [];
  for (const [material, geos] of batches) {
    const merged = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const size = geos[0].attributes[name].itemSize;
      const arr = new Float32Array(geos.reduce((n, g) => n + g.attributes[name].array.length, 0));
      let o = 0;
      for (const g of geos) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
      merged.setAttribute(name, new THREE.BufferAttribute(arr, size));
    }
    const mesh = new THREE.Mesh(merged, material);
    mesh.receiveShadow = true; mesh.castShadow = true; mesh.matrixAutoUpdate = false;
    scene.add(mesh); statics.push(mesh);
  }

  /* ---------- الإضاءة: عدد ثابت من المصابيح (نغيّر الشدة فقط) ---------- */
  scene.add(new THREE.HemisphereLight(0x8a9bb0, 0x2a2018, 0.55));
  const lamps = {};
  const lamp = (name, x, y, z, color, off, on, range = 11) => {
    const light = new THREE.PointLight(color, off, range, 1.3); light.position.set(x, y - 0.25, z); scene.add(light);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color }));
    bulb.position.set(x, y, z); scene.add(bulb);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.18, 12, 1, true), flat(0x1c2022, { side: THREE.DoubleSide }));
    shade.position.set(x, y + 0.1, z); scene.add(shade);
    lamps[name] = { light, bulb, off, on, color: new THREE.Color(color), pos: { x, y, z } };
  };
  lamp('entrance', -1.5, 3.7, 5, 0xffd49a, 7, 16, 13);
  lamp('corridorA', 0, 2.8, -4, 0xbfd8c8, 4.5, 8, 9);
  lamp('corridorB', 0, 2.8, -12, 0xbfd8c8, 2.5, 8, 9);
  lamp('control', 4.6, 2.65, -7, 0xff8a5a, 4, 9, 8);
  lamp('platform', -0.5, 4, -19, 0x8fb4ff, 7, 22, 17);

  return { colliders, interactables, statics, doors, breakers, main, mainArm, slotFuse, panelLamp, torch, fuse, cabinet, cabinetDoor, poster, posterTex, board, boardOn, lamps };
}
