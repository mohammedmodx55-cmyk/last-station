// بناء المنطقة الأولى. الوحدة = متر. اللاعب ينظر مبدئيًا نحو -Z.
// التخطيط (الجدران، التصادم، العناصر التفاعلية، المصابيح) هنا. الأدوات في props.js والخامات في textures.js
import * as THREE from './three.module.min.js';
import { makeSurfaces, decalAtlas, haloTexture, sign, powerDiagram, canvasTexture } from './textures.js';
import { createKit, createDecals, bake, bevelGeo } from './props.js';

export const BREAKERS = [
  { id: 'tunnel', name: 'النفق' }, { id: 'signals', name: 'الإشارات' }, { id: 'entrance', name: 'المدخل' },
  { id: 'platform', name: 'الرصيف' }, { id: 'corridor', name: 'الممر' },
];

// مولّد ثابت حتى يظهر المكان نفسه في كل تشغيل
let seed = 41;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function makeMaterials(full) {
  const tex = makeSurfaces(full);
  const pairs = [];   // [الخامة الفيزيائية PBR، بديلها الرخيص للجودة المنخفضة]
  function make(surface, { color = 0xffffff, metalness = 0, roughness = 1, ...extra } = {}) {
    const t = surface ? tex[surface] : {};
    const pbr = new THREE.MeshStandardMaterial({ color, metalness, roughness, ...t, envMapIntensity: metalness > 0.2 ? 1 : 0.35, ...extra });
    const cheap = new THREE.MeshLambertMaterial({ color, map: t.map ?? null, ...extra });
    pairs.push([pbr, cheap]);
    return pbr;
  }
  const mat = {
    wall: make('wall'), dado: make('dado'), floor: make('floor'), concrete: make('concrete'),
    ceiling: make('plaster', { color: 0x9a968c }), stone: make('concrete', { color: 0xc4b8a2 }),
    wood: make('wood'), woodDark: make('wood', { color: 0x8d7260 }),
    panel: make('metal', { color: 0x8b998f, metalness: 0.25 }), iron: make('metal', { color: 0x41484c, metalness: 0.55 }),
    rust: make('rust', { metalness: 0.35 }), train: make('metal', { color: 0x4d7866, metalness: 0.25 }),
    paintDoor: make('metal', { color: 0x67837e, metalness: 0.25 }), red: make('metal', { color: 0xc4453a, metalness: 0.2 }),
    yellow: make('concrete', { color: 0xe0b63c }),
    brass: make(null, { color: 0xa9813c, metalness: 0.75, roughness: 0.38 }), dark: make(null, { color: 0x0b0c0d, roughness: 0.7 }),
    paper: make(null, { color: 0xbdb298, roughness: 0.95 }), glass: make(null, { color: 0x0c1418, metalness: 0.6, roughness: 0.08 }),
    leather: make(null, { color: 0x4e2c1b, roughness: 0.6 }), leather2: make(null, { color: 0x27332f, roughness: 0.65 }),
    cloth: make(null, { color: 0x24211d, roughness: 1 }),
  };
  return { mat, pairs };
}

export function buildWorld(scene, { fullTextures = true } = {}) {
  seed = 41;
  const { mat, pairs } = makeMaterials(fullTextures);
  const kit = createKit();
  const { box, bev, cyl, rod, tube, bolt, lathe } = kit;
  const decals = createDecals(decalAtlas());
  const halo = haloTexture();
  const colliders = [], interactables = [], occluders = [];
  const solid = (x1, z1, x2, z2) => { const c = { x1, z1, x2, z2, on: true }; colliders.push(c); return c; };
  const occlude = (x1, y1, z1, x2, y2, z2) => occluders.push(new THREE.Box3(new THREE.Vector3(x1, y1, z1), new THREE.Vector3(x2, y2, z2)));
  const shadowBlob = (w, d, x, z, y = 0.006) => decals.shadow(0, w, d, x, y, z, { flat: true });

  /* ---------- مجسمات تفاعلية: مجموعة + صندوق التقاط غير مرئي ---------- */
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  function item(id, label, x, y, z, hit) {
    const group = new THREE.Group(); group.position.set(x, y, z);
    group.add(new THREE.Mesh(new THREE.BoxGeometry(...hit), hitMat));
    group.userData = { id, label };
    scene.add(group); interactables.push(group);
    return group;
  }
  function part(parent, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); parent.add(mesh); return mesh;
  }
  const bx = (w, h, d, c) => bevelGeo(w, h, d, c);
  const cg = (r, h, seg = 10, r2 = r) => new THREE.CylinderGeometry(r, r2, h, seg);
  const tor = (r, t, seg = 16, arc) => new THREE.TorusGeometry(r, t, 6, seg, arc);

  /** لمعة نابضة على ما يمكن أخذه أو قراءته */
  const glints = [];
  function glint(parent, x, y, z, size = 0.16) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: 0xffd27a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.3 }));
    s.position.set(x, y, z); s.scale.set(size, size, 1); s.raycast = () => {};
    parent.add(s); glints.push(s);
  }

  function plane(map, w, h, x, y, z, ry = 0, lit = true, parent = scene, extra = {}) {
    const m = lit ? new THREE.MeshLambertMaterial({ map, ...extra }) : new THREE.MeshBasicMaterial({ map, ...extra });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    mesh.position.set(x, y, z); mesh.rotation.y = ry; mesh.userData.keep = true; parent.add(mesh);
    return mesh;
  }

  /* ---------- الأرضيات والأسقف ---------- */
  const slab = (x1, z1, x2, z2, y, m) => box(x2 - x1, 0.2, z2 - z1, m, (x1 + x2) / 2, y, (z1 + z2) / 2);
  slab(-6, 0, 6, 10, -0.1, mat.floor);    slab(-6, 0, 6, 10, 4.6, mat.ceiling);
  slab(-2, -16, 2, 0, -0.1, mat.floor);   slab(-2, -16, 2, 0, 3.3, mat.ceiling);
  slab(2, -10, 7, -4, -0.1, mat.wood);    slab(2, -10, 7, -4, 3.1, mat.ceiling);
  slab(-10, -22, 10, -16, -0.1, mat.concrete);
  slab(-10, -26, 10, -16, 5.1, mat.ceiling);
  slab(-10, -26, 10, -22, -1.1, mat.cloth);

  /* ---------- الجدران: طوب مزجّج، قاعدة حجرية، إزار خشبي وكورنيش ---------- */
  function wall(x1, z1, x2, z2, h, from = 0) {
    const w = Math.max(x2 - x1, 0.3), d = Math.max(z2 - z1, 0.3);
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    occlude(cx - w / 2, from, cz - d / 2, cx + w / 2, h, cz + d / 2);
    bev(w + 0.07, 0.11, d + 0.07, mat.stone, cx, h - 0.055, cz);
    if (from > 0) {
      box(w, h - from, d, mat.wall, cx, (h + from) / 2, cz);
      bev(w + 0.06, 0.09, d + 0.06, mat.iron, cx, from + 0.045, cz);
      return;
    }
    box(w + 0.03, 1.1, d + 0.03, mat.dado, cx, 0.55, cz);
    bev(w + 0.09, 0.17, d + 0.09, mat.stone, cx, 0.085, cz);
    bev(w + 0.09, 0.08, d + 0.09, mat.woodDark, cx, 1.135, cz);
    box(w, h - 1.1, d, mat.wall, cx, (h + 1.1) / 2, cz);
    solid(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2);
  }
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
  solid(-10, -23, 10, -21.8);      // حافة الرصيف (لا يمكن النزول للسكة)

  /* ---------- ظلال مخبوزة عند التقاء الأسطح (بديل رخيص لـ Ambient Occlusion) ---------- */
  function corner(x1, z1, x2, z2, nx, nz, h) {
    const len = Math.hypot(x2 - x1, z2 - z1), mx = (x1 + x2) / 2, mz = (z1 + z2) / 2, face = Math.atan2(nx, nz);
    decals.shadow(1, len, 0.55, mx + nx * 0.3, 0.007, mz + nz * 0.3, { flat: true, ry: face + Math.PI });
    decals.shadow(1, len, 0.7, mx + nx * 0.05, 0.35, mz + nz * 0.05, { ry: face });
    decals.shadow(1, len, 0.8, mx + nx * 0.008, h - 0.5, mz + nz * 0.008, { ry: face, flip: true });
  }
  corner(-6, 10, 6, 10, 0, -1, 4.5); corner(-6, 0, -6, 10, 1, 0, 4.5); corner(6, 0, 6, 10, -1, 0, 4.5);
  corner(-6, 0.15, -2, 0.15, 0, 1, 4.5); corner(2, 0.15, 6, 0.15, 0, 1, 4.5);
  corner(-2, -15.85, -2, 0, 1, 0, 3.2); corner(2, -6.2, 2, 0, -1, 0, 3.2); corner(2, -15.85, 2, -7.8, -1, 0, 3.2);
  corner(2.3, -9.85, 7, -9.85, 0, 1, 3); corner(2.3, -4.15, 7, -4.15, 0, -1, 3); corner(7, -9.85, 7, -4.15, -1, 0, 3);
  corner(-10, -16.15, -1.1, -16.15, 0, -1, 5); corner(1.1, -16.15, 10, -16.15, 0, -1, 5);
  corner(-10, -22, -10, -16, 1, 0, 5); corner(10, -22, 10, -16, -1, 0, 5);

  /* ---------- قطع متكررة ---------- */
  function column(x, z, h, r = 0.19) {
    lathe([[0, 0], [r + 0.15, 0], [r + 0.15, 0.13], [r + 0.07, 0.17], [r + 0.11, 0.23], [r + 0.04, 0.29], [r, 0.42],
      [r - 0.025, h - 0.6], [r + 0.02, h - 0.55], [r - 0.015, h - 0.5], [r + 0.03, h - 0.3], [r + 0.13, h - 0.18], [r + 0.13, h]], mat.iron, x, 0, z, 16);
    lathe([[r + 0.012, 0], [r + 0.012, 0.09]], mat.rust, x, 0.43, z, 16);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      bolt(mat.rust, x + Math.cos(a) * (r + 0.1), 0.145, z + Math.sin(a) * (r + 0.1), 'y', 0.028);
    }
    for (let i = 0; i < 8; i++) {          // أضلاع طولية
      const a = (i * Math.PI) / 4;
      rod([x + Math.cos(a) * r, 0.52, z + Math.sin(a) * r], [x + Math.cos(a) * (r - 0.02), h - 0.62, z + Math.sin(a) * (r - 0.02)], 0.012, mat.iron, 4);
    }
    shadowBlob((r + 0.35) * 2, (r + 0.35) * 2, x, z);
  }
  function ibeam(len, x, y, z, ry = 0) {
    const ux = Math.cos(ry), uz = -Math.sin(ry);
    for (const s of [-0.11, 0.11]) box(len, 0.035, 0.18, mat.iron, x, y + s, z, ry);
    box(len, 0.2, 0.035, mat.iron, x, y, z, ry);
    for (let t = -len / 2 + 0.25; t < len / 2; t += 0.55) for (const side of [-0.022, 0.022]) {
      bolt(mat.rust, x + ux * t - uz * side, y + 0.055, z + uz * t + ux * side, ry ? 'x' : 'z', 0.017);
    }
  }
  function bench(x, z, ry, broken = false) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const P = (lx, y, lz) => [x + c * lx + s * lz, y, z - s * lx + c * lz];
    for (let i = -1; i <= 1; i++) {
      bev(2, 0.045, 0.14, mat.wood, ...P(0, 0.48, i * 0.17), ry);
      const loose = broken && i === 1;
      bev(loose ? 1.3 : 2, 0.12, 0.04, mat.wood, ...P(loose ? 0.3 : 0, loose ? 0.9 : 0.8 + i * 0.18, -0.3), ry, 0, loose ? -0.2 : 0);
      for (const lx of [-0.85, 0.85]) { bolt(mat.iron, ...P(lx, 0.51, i * 0.17), 'y', 0.015); }
    }
    for (const lx of [-0.88, 0, 0.88]) {
      tube([P(lx, 0, 0.28), P(lx, 0.2, 0.2), P(lx, 0.44, 0.24), P(lx, 0.45, -0.1)], 0.028, mat.iron, 10);
      tube([P(lx, 0, -0.34), P(lx, 0.25, -0.22), P(lx, 0.55, -0.3), P(lx, 1.02, -0.36)], 0.028, mat.iron, 10);
      if (lx) tube([P(lx, 0.45, 0.24), P(lx, 0.66, 0.2), P(lx, 0.68, -0.02), P(lx, 0.66, -0.28)], 0.022, mat.iron, 10);
    }
    const hx = Math.abs(c) + Math.abs(s) * 0.35, hz = Math.abs(s) + Math.abs(c) * 0.35;
    solid(x - hx, z - hz, x + hx, z + hz);
    decals.shadow(0, 2.5, 0.95, x, 0.008, z, { flat: true, ry });
  }
  function suitcase(x, y, z, ry, w, h, d, m) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const P = (lx, py, lz) => [x + c * lx + s * lz, py, z - s * lx + c * lz];
    bev(w, h, d, m, x, y, z, ry, 0, 0, 0.045);
    for (const lx of [-w * 0.28, w * 0.28]) bev(0.045, h + 0.012, d + 0.012, mat.cloth, ...P(lx, y, 0), ry);
    tube([P(-0.08, y + h / 2, 0), P(-0.05, y + h / 2 + 0.05, 0), P(0.05, y + h / 2 + 0.05, 0), P(0.08, y + h / 2, 0)], 0.012, mat.cloth, 8);
    for (const lx of [-w / 2 + 0.03, w / 2 - 0.03]) for (const py of [y - h / 2 + 0.03, y + h / 2 - 0.03]) bolt(mat.brass, ...P(lx, py, d / 2 + 0.004), 'z', 0.018);
  }
  function barrel(x, z) {
    lathe([[0, 0], [0.24, 0], [0.26, 0.04], [0.29, 0.44], [0.26, 0.84], [0.24, 0.88], [0.22, 0.86], [0, 0.86]], mat.rust, x, 0, z, 16);
    for (const y of [0.14, 0.44, 0.74]) add(tor(y === 0.44 ? 0.292 : 0.275, 0.012), mat.iron, x, y, z, Math.PI / 2);
    shadowBlob(0.9, 0.9, x, z);
  }
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => kit.add(geo, m, x, y, z, rx, ry, rz);
  /** إطار حول فتحة باب على وجه جدار */
  function frame(axis, x, z, width, h) {
    const along = (t, y) => (axis === 'z' ? [x, y, z + t] : [x + t, y, z]);
    const dim = (a, b) => (axis === 'z' ? [0.1, b, a] : [a, b, 0.1]);
    for (const s of [-1, 1]) {
      bev(...dim(0.14, h), mat.iron, ...along(s * (width / 2 + 0.07), h / 2));
      for (let y = 0.25; y < h; y += 0.42) {
        const [px, py, pz] = along(s * (width / 2 + 0.07), y);
        for (const f of [-0.055, 0.055]) bolt(mat.rust, axis === 'z' ? px + f : px, py, axis === 'z' ? pz : pz + f, axis === 'z' ? 'x' : 'z', 0.02);
      }
    }
    bev(...dim(width + 0.3, 0.16), mat.iron, ...along(0, h + 0.08));
  }

  /* ---------- مدخل المحطة ---------- */
  for (const x of [-3.6, 3.6]) for (const z of [2.6, 7.4]) {
    column(x, z, 4.4);
    for (const s of [-1, 1]) tube([[x + s * 0.18, 3.5, z], [x + s * 0.34, 4.05, z], [x + s * 0.85, 4.28, z]], 0.035, mat.iron, 10);
    solid(x - 0.28, z - 0.28, x + 0.28, z + 0.28); occlude(x - 0.22, 0, z - 0.22, x + 0.22, 4.4, z + 0.22);
  }
  for (const z of [2.6, 7.4]) ibeam(12, 0, 4.36, z);
  for (const x of [-3.6, 3.6]) ibeam(10, x, 4.42, 5, Math.PI / 2);
  bench(-4.6, 8.9, Math.PI); bench(0.2, 6.2, 0.15);

  // البوابة الخارجية المغلقة بالسلاسل، داخل قوس حجري
  for (let i = -7; i <= 7; i++) {
    cyl(0.03, 2.95, mat.iron, i * 0.2, 1.5, 9.82, 0, 0, 7);
    cyl(0.001, 0.14, mat.rust, i * 0.2, 3.05, 9.82, 0, 0, 7, 0.045);
  }
  for (const y of [0.15, 1.05, 2.75]) { bev(3.1, 0.09, 0.09, mat.iron, 0, y, 9.82); for (let i = -7; i <= 7; i++) bolt(mat.rust, i * 0.2, y, 9.765, 'z', 0.02); }
  for (const s of [-1.72, 1.72]) {
    bev(0.36, 3.15, 0.24, mat.stone, s, 1.57, 9.88, 0, 0, 0, 0.04);
    bev(0.46, 0.22, 0.3, mat.stone, s, 3.25, 9.86, 0, 0, 0, 0.04); bev(0.46, 0.3, 0.3, mat.stone, s, 0.15, 9.86, 0, 0, 0, 0.04);
  }
  const gate = item('exit', 'فحص البوابة', 0, 1.3, 9.7, [3, 2, 0.3]);
  for (let i = 0; i < 13; i++) part(gate, tor(0.07, 0.016, 10), mat.rust, -0.48 + i * 0.08, 0.02 - Math.sin((i / 12) * Math.PI) * 0.17, 0.02, i % 2 ? 1.35 : 0, 0, 0);
  part(gate, bx(0.16, 0.2, 0.07, 0.025), mat.brass, 0, -0.3, 0.02);
  part(gate, tor(0.052, 0.014, 10, Math.PI), mat.iron, 0, -0.2, 0.02);
  bake(gate);
  bev(3.6, 1.02, 0.07, mat.woodDark, 0, 3.72, 9.9);
  plane(sign(['المحطة المركزية']), 3.4, 0.85, 0, 3.72, 9.855, Math.PI);

  // شباك التذاكر
  bev(2.4, 1.05, 0.7, mat.woodDark, 4.6, 0.52, 5, 0, 0, 0, 0.03); bev(2.6, 0.09, 0.88, mat.stone, 4.6, 1.09, 5, 0, 0, 0, 0.03);
  bev(2.52, 0.14, 0.8, mat.woodDark, 4.6, 0.08, 5);
  for (const face of [4.638, 5.362]) for (const x of [3.85, 4.6, 5.35]) {
    for (const y of [0.25, 0.9]) bev(0.62, 0.06, 0.03, mat.wood, x, y, face);
    for (const s of [-0.3, 0.3]) bev(0.06, 0.62, 0.03, mat.wood, x + s, 0.575, face);
    bev(0.42, 0.45, 0.018, mat.wood, x, 0.575, face);
  }
  for (const x of [3.45, 5.75]) {
    cyl(0.04, 1.2, mat.brass, x, 1.72, 5, 0, 0, 10);
    for (const y of [1.17, 2.28]) cyl(0.065, 0.06, mat.brass, x, y, 5, 0, 0, 10);
  }
  for (let x = 3.65; x < 5.6; x += 0.19) rod([x, x > 4.35 && x < 4.85 ? 1.55 : 1.13, 5.3], [x, 2.3, 5.3], 0.01, mat.brass, 5);
  for (const y of [1.55, 2.0]) rod([3.5, y, 5.3], [5.7, y, 5.3], 0.012, mat.brass, 5);
  bev(2.55, 0.34, 0.16, mat.woodDark, 4.6, 2.45, 5, 0, 0, 0, 0.03); bev(2.7, 0.07, 0.24, mat.wood, 4.6, 2.65, 5);
  plane(sign(['التذاكر'], { w: 256, h: 64, size: 40 }), 1.2, 0.3, 4.6, 2.45, 5.085);
  bev(0.42, 0.05, 0.3, mat.leather, 3.95, 1.16, 4.95, 0.3); bev(0.38, 0.012, 0.27, mat.paper, 3.95, 1.19, 4.95, 0.3);
  bev(0.3, 0.035, 0.2, mat.brass, 5.15, 1.15, 5.12, -0.2);
  for (let i = 0; i < 5; i++) cyl(0.022, 0.006 + i * 0.002, mat.brass, 5.08 + rnd() * 0.16, 1.175, 5.08 + rnd() * 0.08);
  solid(3.3, 4.55, 6, 5.45); occlude(3.4, 0, 4.65, 5.8, 1.08, 5.35); shadowBlob(3.4, 1.7, 4.6, 5);

  // الساعة المتوقفة
  const clock = item('clock', 'فحص الساعة', -5.75, 2.3, 4, [0.3, 1.8, 1.2]);
  const face = plane(canvasTexture(256, 256, (g) => {
    g.fillStyle = '#d6ccae'; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill();
    g.strokeStyle = '#1b150e'; g.lineWidth = 10; g.stroke();
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.beginPath(); g.moveTo(128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92); g.lineTo(128 + Math.sin(a) * 110, 128 - Math.cos(a) * 110); g.stroke(); }
    g.beginPath(); g.moveTo(128, 128); g.lineTo(66, 152); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(150, 36); g.stroke();
    g.strokeStyle = 'rgba(40,40,40,0.5)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(60, 40); g.lineTo(120, 95); g.lineTo(108, 150); g.lineTo(190, 215); g.stroke();
  }), 0.9, 0.9, -0.05, 0.6, 0, Math.PI / 2, true, clock, { alphaTest: 0.5 });
  part(clock, tor(0.46, 0.05, 28), mat.brass, -0.05, 0.6, 0, 0, Math.PI / 2, 0);
  part(clock, cg(0.47, 0.08, 28), mat.woodDark, -0.11, 0.6, 0, 0, 0, Math.PI / 2);
  bake(clock);
  tube([[-6, 3.75, 4], [-5.85, 3.6, 4], [-5.86, 3.4, 4]], 0.03, mat.iron, 8);

  // متعلقات متروكة
  suitcase(-5.4, 0.23, 2, 0.4, 0.7, 0.45, 0.3, mat.leather); suitcase(-5.3, 0.63, 2.05, 0.2, 0.55, 0.35, 0.25, mat.leather2);
  suitcase(-5.5, 0.3, 2.75, -0.3, 0.4, 0.6, 0.22, mat.leather);
  solid(-6, 1.6, -5, 3); shadowBlob(1.4, 1.9, -5.4, 2.35);
  // عربة أمتعة على الجدار الغربي
  bev(0.62, 0.07, 1.25, mat.wood, -5.65, 0.36, 6);
  for (const z of [5.5, 6.5]) for (const x of [-5.9, -5.42]) add(tor(0.13, 0.03, 12), mat.iron, x, 0.16, z, 0, Math.PI / 2);
  tube([[-5.9, 0.38, 6.62], [-5.9, 1.05, 6.72], [-5.4, 1.05, 6.72], [-5.4, 0.38, 6.62]], 0.022, mat.iron, 20);
  suitcase(-5.65, 0.57, 5.75, 1.62, 0.6, 0.35, 0.42, mat.leather2); suitcase(-5.66, 0.86, 5.77, 1.45, 0.45, 0.22, 0.34, mat.leather);
  solid(-6, 5.3, -5.3, 6.75); shadowBlob(1.1, 1.8, -5.65, 6);
  // قبعة ومظلة منسيتان
  lathe([[0.17, 0], [0.16, 0.012], [0.1, 0.015], [0.092, 0.1], [0.07, 0.125], [0, 0.118]], mat.cloth, 1.0, 0.49, 6.33, 16);
  rod([-5.93, 0.05, 8.2], [-5.99, 0.95, 8.05], 0.012, mat.iron, 5);
  add(cg(0.012, 0.6, 8, 0.055), mat.cloth, -5.955, 0.44, 8.135, 0.165, 0, -0.06);
  tube([[-5.99, 0.95, 8.05], [-5.99, 1.03, 8.04], [-5.95, 1.04, 7.99], [-5.93, 0.98, 7.98]], 0.014, mat.woodDark, 10);

  // المصباح اليدوي فوق صندوق خشبي
  bev(0.6, 0.43, 0.6, mat.woodDark, -2.1, 0.215, 6.4, 0.3);
  for (const y of [0.05, 0.4]) bev(0.63, 0.06, 0.63, mat.wood, -2.1, y, 6.4, 0.3);
  solid(-2.45, 6.05, -1.75, 6.75); shadowBlob(1.15, 1.15, -2.1, 6.4);
  const torch = item('torch', 'التقاط المصباح', -2.1, 0.55, 6.4, [0.6, 0.5, 0.6]);
  const torchBody = new THREE.Group(); torchBody.position.set(0, -0.05, 0); torchBody.rotation.y = -0.5; torch.add(torchBody);
  part(torchBody, cg(0.042, 0.24, 14), mat.iron, 0.02, 0, 0, 0, 0, Math.PI / 2);
  part(torchBody, cg(0.072, 0.08, 16, 0.045), mat.brass, -0.135, 0, 0, 0, 0, Math.PI / 2);
  for (const x of [0.02, 0.08, 0.14]) part(torchBody, tor(0.043, 0.005), mat.brass, x, 0, 0, 0, Math.PI / 2, 0);
  bake(torchBody);
  part(torchBody, new THREE.CircleGeometry(0.062, 16), new THREE.MeshBasicMaterial({ color: 0xffe9a8 }), -0.176, 0, 0, 0, -Math.PI / 2, 0);
  glint(torch, -0.1, 0.06, 0.05, 0.3);

  /* ---------- الممر الرئيسي ---------- */
  for (let z = -2; z >= -14; z -= 4) {
    bev(4, 0.2, 0.22, mat.iron, 0, 3.1, z);
    for (const x of [-1.93, 1.93]) {
      bev(0.1, 3.05, 0.2, mat.iron, x, 1.52, z); bev(0.16, 0.12, 0.28, mat.rust, x, 0.06, z); bev(0.16, 0.08, 0.28, mat.iron, x, 2.96, z);
      for (const y of [0.35, 1.1, 1.85, 2.6]) for (const o of [-0.065, 0.065]) bolt(mat.rust, x - Math.sign(x) * 0.055, y, z + o, 'x', 0.018);
      rod([x, 2.55, z], [x - Math.sign(x) * 0.5, 3.0, z], 0.025, mat.iron, 5);
    }
    for (let x = -1.5; x <= 1.5; x += 0.5) bolt(mat.rust, x, 2.99, z, 'y', 0.018);
  }
  // أنابيب بوصلات وحوامل
  const pipe = (x, y, r, m) => {
    cyl(r, 15.6, m, x, y, -8, Math.PI / 2, 0, 10);
    for (let z = -1.2; z > -15; z -= 2.6) { cyl(r * 1.45, 0.07, mat.iron, x, y, z, Math.PI / 2, 0, 10); rod([x, y, z - 0.4], [Math.sign(x) * 2, y, z - 0.4], 0.012, mat.iron, 4); }
  };
  pipe(-1.75, 2.85, 0.07, mat.rust); pipe(-1.82, 2.62, 0.045, mat.panel); pipe(1.8, 2.9, 0.05, mat.iron);
  tube([[-1.75, 2.85, -15.6], [-1.76, 2.82, -15.78], [-1.84, 2.4, -15.76], [-1.86, 0.1, -15.74]], 0.06, mat.rust, 20);
  add(tor(0.14, 0.018), mat.red, -1.62, 2.85, -3.4, 0, Math.PI / 2);
  for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; rod([-1.62, 2.85 - Math.sin(a) * 0.13, -3.4 - Math.cos(a) * 0.13], [-1.62, 2.85 + Math.sin(a) * 0.13, -3.4 + Math.cos(a) * 0.13], 0.01, mat.red, 4); }
  rod([-1.75, 2.85, -3.4], [-1.61, 2.85, -3.4], 0.02, mat.iron);
  // كابلات متدلية وصناديق توصيل
  for (let z = -2; z > -14; z -= 4) for (const [o, sag] of [[0, 0.22], [0.04, 0.38]]) {
    tube([[1.9 - o, 2.72, z], [1.9 - o, 2.72 - sag, z - 2], [1.9 - o, 2.72, z - 4]], 0.012, mat.cloth, 14);
  }
  for (const [z, y] of [[-3.5, 1.6], [-12.4, 1.7]]) {
    bev(0.1, 0.34, 0.28, mat.panel, 1.95, y, z); rod([1.94, y + 0.17, z], [1.94, 2.72, z], 0.018, mat.iron);
    for (const a of [-0.1, 0.1]) for (const b of [-0.13, 0.13]) bolt(mat.rust, 1.895, y + b, z + a, 'x', 0.013);
  }
  // فتحات تهوية
  for (const [x, z] of [[1.965, -9.9], [-1.965, -7.6]]) {
    bev(0.04, 0.42, 0.66, mat.iron, x, 0.52, z); box(0.012, 0.34, 0.58, mat.dark, x - Math.sign(x) * 0.022, 0.52, z);
    for (let y = 0.4; y <= 0.66; y += 0.065) bev(0.03, 0.022, 0.58, mat.panel, x - Math.sign(x) * 0.032, y, z, 0, 0, Math.sign(x) * 0.35);
  }
  // طفاية حريق
  lathe([[0, 0], [0.085, 0.01], [0.09, 0.42], [0.06, 0.5], [0.028, 0.52], [0.028, 0.58], [0, 0.58]], mat.red, 1.86, 0.5, -2.7, 14);
  tube([[1.86, 1.06, -2.7], [1.82, 1.14, -2.62], [1.86, 0.92, -2.54], [1.9, 0.7, -2.6]], 0.012, mat.cloth, 12);
  bev(0.05, 0.05, 0.26, mat.iron, 1.95, 0.85, -2.7);
  // أوراق متناثرة وأنقاض
  for (let i = 0; i < 26; i++) box(0.22, 0.004, 0.3, mat.paper, Math.sin(i * 7.3) * 1.6, 0.006 + i * 0.0002, -((i * 2.9) % 15), i * 1.7);
  bev(0.08, 0.7, 0.9, mat.ceiling, 1.88, 0.35, -13.2, 0.1, 0, -0.22);
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : -1, z = -13.2 + (rnd() - 0.5) * (i < 30 ? 1.4 : 11);
    bev(0.03 + rnd() * 0.09, 0.02 + rnd() * 0.05, 0.03 + rnd() * 0.08, i % 3 ? mat.stone : mat.ceiling, side * (1.6 + rnd() * 0.3), 0.025, z, rnd() * 3, rnd(), 0);
  }
  decals.grime(4, 1.1, 0.9, -1, 3.185, -13, { flat: true, flip: true }); decals.grime(3, 1.8, 1.8, 0.4, 3.186, -12.4, { flat: true, flip: true });
  plane(sign(['← الأرصفة ١ - ٢'], { size: 50 }), 1.9, 0.48, 0, 2.75, -1.86);
  bev(2.02, 0.56, 0.05, mat.iron, 0, 2.75, -1.9);

  // خزانة الصيانة (فيها المصهر)
  for (const z of [-11.45, -10.55]) bev(0.42, 1.74, 0.08, mat.panel, -1.8, 0.95, z);
  for (const [h, y] of [[0.08, 1.8], [0.06, 1.05], [0.3, 0.15]]) bev(0.4, h, 0.98, mat.panel, -1.8, y, -11);
  box(0.04, 1.7, 0.94, mat.iron, -1.975, 0.95, -11);
  for (let y = 0.45; y < 0.95; y += 0.09) bev(0.02, 0.03, 0.8, mat.iron, -1.62, y, -11, 0, 0, 0.4);
  for (let y = 0.35; y <= 1.75; y += 0.35) for (const z of [-11.45, -10.55]) bolt(mat.rust, -1.58, y, z, 'x', 0.016);
  add(tor(0.11, 0.016, 18), mat.cloth, -1.93, 1.57, -11.18, 0, Math.PI / 2); add(tor(0.09, 0.016, 18), mat.cloth, -1.91, 1.55, -11.15, 0, Math.PI / 2);
  rod([-1.94, 1.72, -10.75], [-1.94, 1.38, -10.78], 0.016, mat.iron); add(tor(0.035, 0.012, 10, 4.6), mat.iron, -1.94, 1.35, -10.78, 0, Math.PI / 2);
  lathe([[0, 0], [0.06, 0], [0.06, 0.13], [0.03, 0.16], [0.02, 0.19], [0, 0.19]], mat.rust, -1.82, 1.08, -10.7);
  lathe([[0, 0], [0.05, 0], [0.05, 0.1], [0, 0.1]], mat.brass, -1.84, 0.3, -11.2);
  for (const z of [-11.13, -10.87]) bev(0.14, 0.04, 0.05, mat.brass, -1.73, 1.095, z);
  solid(-2, -11.5, -1.55, -10.5); shadowBlob(0.9, 1.4, -1.75, -11);
  const cabinet = item('cabinet', 'فتح خزانة الصيانة', -1.58, 1.42, -11, [0.12, 0.72, 0.84]);
  const cabinetDoor = new THREE.Group(); cabinetDoor.position.set(0, 0, -0.41); cabinet.add(cabinetDoor);
  part(cabinetDoor, bx(0.035, 0.7, 0.82, 0.012), mat.panel, 0, 0, 0.41);
  part(cabinetDoor, bx(0.02, 0.56, 0.68, 0.008), mat.panel, 0.024, 0, 0.41);
  for (let y = 0.1; y < 0.25; y += 0.05) part(cabinetDoor, bx(0.012, 0.016, 0.42, 0.004), mat.dark, 0.036, y, 0.41);
  part(cabinetDoor, bx(0.04, 0.13, 0.035, 0.01), mat.brass, 0.045, -0.02, 0.72);
  for (const y of [-0.24, 0.24]) part(cabinetDoor, cg(0.022, 0.12, 8), mat.rust, 0.012, y, 0.01);
  bake(cabinetDoor);
  const fuse = item('fuse', 'أخذ المصهر', -1.73, 1.2, -11, [0.3, 0.22, 0.36]);
  const fuseModel = (parent, axis) => {
    const g = new THREE.Group(); if (axis === 'x') g.rotation.y = Math.PI / 2; parent.add(g);
    part(g, cg(0.055, 0.19, 14), mat.paper, 0, 0, 0, Math.PI / 2);
    for (const z of [-0.115, 0.115]) part(g, cg(0.064, 0.05, 14), mat.brass, 0, 0, z, Math.PI / 2);
    for (const z of [-0.05, 0.05]) part(g, tor(0.056, 0.005), mat.red, 0, 0, z);
    return bake(g);
  };
  fuseModel(fuse, 'z'); glint(fuse, 0.08, 0.05, 0, 0.24);
  plane(sign(['صيانة'], { w: 256, h: 80, size: 44, bg: '#6d5a18', fg: '#111' }), 0.6, 0.19, -1.975, 2.05, -11, Math.PI / 2);

  // ملصق يتغير رقمه بعد عودة الكهرباء
  const posters = {};
  const posterTex = (n) => (posters[n] ??= sign(['رحلات الليلة', 'آخر قطار', `رصيف ${n}`], { w: 256, h: 340, bg: '#b3a684', fg: '#2a1a10', size: 40 }));
  const posterItem = item('poster', 'قراءة الملصق', -1.8, 1.8, -5, [0.15, 1.1, 0.85]);
  const poster = plane(posterTex('٢'), 0.8, 1.06, -0.165, 0.05, 0, Math.PI / 2, true, posterItem);
  for (const [w, h, y, z] of [[0.94, 0.07, 2.42, -5], [0.94, 0.07, 1.28, -5], [0.07, 1.14, 1.85, -5.44], [0.07, 1.14, 1.85, -4.56]]) {
    bev(0.06, h, w, mat.woodDark, -1.975, y, z);
  }

  /* ---------- الأبواب ---------- */
  function door(id, label, x, z, width, axis, slide, glazed) {
    const g = item(id, label, x, 1.25, z, axis === 'z' ? [0.24, 2.5, width] : [width, 2.5, 0.24]);
    // u: على امتداد الباب، v: ارتفاع، f: بروز من الوجهين
    const P = (m, w, h, t, u, v, f = 0) => part(g, axis === 'z' ? bx(t, h, w, 0.012) : bx(w, h, t, 0.012), m, axis === 'z' ? f : u, v, axis === 'z' ? u : f);
    P(mat.paintDoor, width, 2.5, 0.1, 0, 0);
    for (const f of [-0.06, 0.06]) {
      for (const v of [-1.18, -0.28, 0.2, 1.18]) P(mat.iron, width - 0.04, 0.11, 0.03, 0, v, f);
      for (const u of [-width / 2 + 0.07, 0, width / 2 - 0.07]) P(mat.iron, 0.1, 2.46, 0.028, u, 0, f);
      for (const u of [-width / 2 + 0.07, width / 2 - 0.07]) for (let v = -1.1; v <= 1.1; v += 0.22) P(mat.rust, 0.032, 0.032, 0.02, u, v, f * 1.3);
      if (glazed) for (const u of [-width / 4, width / 4]) {
        P(mat.brass, width * 0.34, 0.66, 0.02, u, 0.68, f * 0.9);
        P(mat.glass, width * 0.29, 0.58, 0.02, u, 0.68, f * 1.08);
        P(mat.iron, 0.018, 0.58, 0.012, u, 0.68, f * 1.28);
        P(mat.iron, width * 0.29, 0.018, 0.012, u, 0.68, f * 1.28);
      }
      P(mat.brass, 0.07, 0.34, 0.045, width * 0.36, -0.08, f * 1.5);
    }
    bake(g);
    const col = axis === 'z' ? solid(x - 0.15, z - width / 2, x + 0.15, z + width / 2) : solid(x - width / 2, z - 0.15, x + width / 2, z + 0.15);
    return { group: g, col, axis, closed: axis === 'z' ? z : x, open: (axis === 'z' ? z : x) + slide, target: 0, t: 0 };
  }
  const doors = {
    control: door('controlDoor', 'فتح باب غرفة التحكم', 2.15, -7, 1.6, 'z', -1.55, false),
    platform: door('platformDoor', 'فتح باب الرصيف', 0, -16, 2.2, 'x', 2.15, true),
  };
  frame('z', 1.97, -7, 1.6, 2.5); frame('z', 2.33, -7, 1.6, 2.5);
  frame('x', 0, -15.8, 2.2, 2.6); frame('x', 0, -16.2, 2.2, 2.6);
  bev(0.04, 0.36, 1.28, mat.iron, 1.975, 2.82, -7);
  plane(sign(['غرفة التحكم'], { w: 384, h: 96, size: 48 }), 1.2, 0.3, 1.95, 2.82, -7, -Math.PI / 2);
  bev(1.5, 0.4, 0.05, mat.iron, 0, 2.95, -15.79);
  plane(sign(['إلى الرصيف'], { w: 384, h: 96, size: 48 }), 1.4, 0.35, 0, 2.95, -15.755);

  /* ---------- غرفة التحكم ---------- */
  for (const x of [3.6, 5.6]) bev(0.18, 0.18, 5.7, mat.woodDark, x, 2.93, -7);
  // مكتب المراقبة
  bev(0.94, 0.07, 2.25, mat.wood, 6.4, 0.86, -7, 0, 0, 0, 0.025);
  for (const z of [-8.05, -5.95]) for (const x of [6.0, 6.8]) bev(0.07, 0.83, 0.07, mat.iron, x, 0.415, z);
  bev(0.8, 0.5, 0.62, mat.panel, 6.5, 0.56, -7.75);
  for (const y of [0.43, 0.62, 0.74]) { bev(0.02, 0.11, 0.54, mat.panel, 6.095, y, -7.75); bev(0.025, 0.025, 0.14, mat.brass, 6.07, y, -7.75); }
  rod([6.8, 0.3, -8], [6.8, 0.3, -6], 0.025, mat.iron);
  solid(5.9, -8.15, 7, -5.85); shadowBlob(1.5, 2.8, 6.4, -7);
  for (const [z, ry] of [[-7.6, 0.12], [-6.85, -0.1]]) {
    bev(0.38, 0.4, 0.5, z < -7 ? mat.panel : mat.train, 6.62, 1.12, z, ry, 0, 0, 0.05);
    bev(0.03, 0.31, 0.4, mat.iron, 6.43, 1.14, z + ry * 0.19, ry); bev(0.02, 0.26, 0.35, mat.glass, 6.418, 1.14, z + ry * 0.19, ry, 0, 0, 0.008);
    for (const o of [-0.08, 0.02]) cyl(0.014, 0.03, mat.brass, 6.41, 0.955, z + o, 0, Math.PI / 2, 8);
    tube([[6.8, 1.05, z], [6.96, 0.95, z + 0.1], [6.95, 0.1, z + 0.15]], 0.014, mat.cloth, 12);
  }
  bev(0.3, 0.035, 1.1, mat.iron, 6.15, 0.91, -7.2);
  for (let i = 0; i < 8; i++) { cyl(0.032, 0.03, mat.brass, 6.15, 0.935, -7.72 + i * 0.15); cyl(0.018, 0.04, i % 3 ? mat.iron : mat.red, 6.15, 0.955, -7.72 + i * 0.15); }
  lathe([[0.09, 0], [0.07, 0.02], [0.02, 0.03], [0, 0.03]], mat.brass, 6.7, 0.9, -6.15);
  tube([[6.7, 0.92, -6.15], [6.72, 1.25, -6.15], [6.55, 1.36, -6.22]], 0.012, mat.brass, 10);
  add(cg(0.03, 0.09, 14, 0.09), mat.train, 6.52, 1.33, -6.23, 0, 0, -0.5);
  lathe([[0, 0], [0.042, 0], [0.045, 0.1], [0.037, 0.1], [0.035, 0.015], [0, 0.015]], mat.paper, 6.08, 0.895, -6.62);
  const note = item('note', 'قراءة ورقة العامل', 6.2, 0.93, -6.2, [0.45, 0.15, 0.45]);
  part(note, bx(0.27, 0.006, 0.35, 0.002), mat.paper, 0, -0.026, 0, 0, 0.3);
  for (let i = 0; i < 6; i++) part(note, bx(i === 5 ? 0.1 : 0.2, 0.002, 0.012, 0), mat.leather2, i * 0.014 - 0.035, -0.021, (i - 2.5) * -0.012 + i * 0.004, 0, 0.3 + Math.PI / 2);
  part(note, cg(0.007, 0.17, 6), mat.red, -0.16, -0.022, 0.06, Math.PI / 2, 0, 0.5);
  glint(note, 0, 0.02, 0, 0.22);
  // كرسي دوّار
  bev(0.46, 0.08, 0.46, mat.leather2, 5.3, 0.52, -6.6, 0.5, 0, 0, 0.03); bev(0.44, 0.48, 0.07, mat.leather2, 5.07, 0.92, -6.73, 2.07, 0, 0, 0.03);
  rod([5.14, 0.52, -6.69], [5.07, 0.75, -6.73], 0.022, mat.iron); cyl(0.035, 0.4, mat.iron, 5.3, 0.29, -6.6);
  for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5; rod([5.3, 0.12, -6.6], [5.3 + Math.cos(a) * 0.28, 0.04, -6.6 + Math.sin(a) * 0.28], 0.022, mat.iron); }
  solid(5, -6.9, 5.6, -6.3); shadowBlob(1, 1, 5.3, -6.6);
  // خزانة ملفات في الزاوية
  bev(0.62, 1.36, 0.55, mat.panel, 6.66, 0.68, -4.44, 0, 0, 0, 0.025);
  for (let i = 0; i < 4; i++) { bev(0.54, 0.29, 0.02, mat.panel, 6.66, 0.2 + i * 0.32, -4.72); bev(0.16, 0.035, 0.025, mat.brass, 6.66, 0.27 + i * 0.32, -4.74); }
  suitcase(6.66, 1.48, -4.44, 0.1, 0.42, 0.22, 0.34, mat.leather);
  solid(6.3, -4.8, 7, -4.15); occlude(6.35, 0, -4.72, 7, 1.36, -4.15); shadowBlob(1.1, 1, 6.66, -4.46);
  // مخطط التغذية
  bev(1.76, 1.36, 0.05, mat.woodDark, 4, 1.8, -4.16);
  for (const x of [3.18, 4.82]) for (const y of [1.18, 2.42]) bolt(mat.brass, x, y, -4.19, 'z', 0.022);
  const diagram = item('diagram', 'فحص المخطط', 4, 1.8, -4.22, [1.6, 1.2, 0.1]);
  plane(powerDiagram(), 1.6, 1.2, 0, 0, 0.027, Math.PI, true, diagram);

  // لوحة القواطع على الجدار الشمالي
  bev(2.62, 1.52, 0.15, mat.panel, 4.4, 1.45, -9.785, 0, 0, 0, 0.03);
  for (const y of [0.68, 2.22]) bev(2.72, 0.08, 0.19, mat.iron, 4.4, y, -9.77);
  for (const x of [3.07, 5.73]) { bev(0.08, 1.56, 0.19, mat.iron, x, 1.45, -9.77); for (const y of [0.8, 1.2, 1.7, 2.1]) bolt(mat.rust, x, y, -9.665, 'z', 0.022); }
  for (let x = 3.35; x <= 5.4; x += 0.5) { rod([x, 2.25, -9.8], [x, 2.98, -9.8], 0.028, mat.iron, 8); cyl(0.04, 0.05, mat.rust, x, 2.5, -9.8); }
  bev(2.8, 0.05, 0.2, mat.iron, 4.4, 2.62, -9.74);
  tube([[3.07, 2.1, -9.76], [2.7, 2.3, -9.76], [2.6, 1.2, -9.78], [2.75, 0.1, -9.7]], 0.022, mat.cloth, 20);
  const needles = [];
  const dial = canvasTexture(128, 128, (g) => {
    g.fillStyle = '#cfc6aa'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
    g.strokeStyle = '#1b150e'; g.lineWidth = 2;
    for (let i = 0; i <= 10; i++) { const a = -2.2 + i * 0.44; g.beginPath(); g.moveTo(64 + Math.sin(a) * 42, 64 - Math.cos(a) * 42); g.lineTo(64 + Math.sin(a) * 54, 64 - Math.cos(a) * 54); g.stroke(); }
    g.fillStyle = '#1b150e'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.fillText('V', 64, 94);
  });
  for (const x of [3.6, 4.05, 4.5]) {
    plane(dial, 0.17, 0.17, x, 2.07, -9.697, 0, true, scene, { alphaTest: 0.5 });
    add(tor(0.09, 0.012, 20), mat.brass, x, 2.07, -9.695);
    const needle = new THREE.Group(); needle.position.set(x, 2.07, -9.69); scene.add(needle);
    part(needle, bx(0.006, 0.068, 0.004, 0), mat.dark, 0, 0.028, 0);
    needle.rotation.z = 2.2; needles.push(needle);
  }
  const breakers = {};
  BREAKERS.forEach((b, i) => {
    const x = 3.45 + i * 0.4;
    const g = item(`breaker:${b.id}`, `قاطع ${b.name}`, x, 1.35, -9.62, [0.36, 0.62, 0.18]);
    bev(0.24, 0.56, 0.035, mat.iron, x, 1.35, -9.7);
    box(0.07, 0.46, 0.012, mat.dark, x, 1.35, -9.678);
    for (const sx of [-0.065, 0.065]) bev(0.022, 0.44, 0.05, mat.brass, x + sx, 1.35, -9.67, 0, 0, 0, 0.007);
    for (const y of [-0.255, 0.255]) for (const sx of [-0.09, 0.09]) bolt(mat.rust, x + sx, 1.35 + y, -9.68, 'z', 0.012);
    const lever = new THREE.Group(); lever.position.y = -0.12; g.add(lever);
    part(lever, bx(0.045, 0.045, 0.1, 0.01), mat.brass, 0, 0, -0.015);
    part(lever, cg(0.034, 0.15, 12), mat.red, 0, 0, 0.045, 0, 0, Math.PI / 2);
    for (const sx of [-0.078, 0.078]) part(lever, cg(0.038, 0.014, 12), mat.brass, sx, 0, 0.045, 0, 0, Math.PI / 2);
    bake(lever);
    bev(0.36, 0.2, 0.012, mat.brass, x, 1.82, -9.7);
    plane(sign([b.name], { w: 128, h: 64, size: 30 }), 0.33, 0.17, x, 1.82, -9.692);
    breakers[b.id] = { lever, group: g };
  });
  const main = item('mainLever', 'الذراع الرئيسي', 5.5, 1.35, -9.62, [0.4, 0.8, 0.22]);
  bev(0.28, 0.72, 0.035, mat.iron, 5.5, 1.35, -9.7);
  for (const sx of [-0.09, 0.09]) cyl(0.04, 0.05, mat.brass, 5.5 + sx, 1.35, -9.665, Math.PI / 2, 0, 12);
  const mainArm = new THREE.Group(); main.add(mainArm);
  for (const sx of [-0.075, 0.075]) part(mainArm, bx(0.028, 0.32, 0.028, 0.008), mat.brass, sx, -0.14, 0.02, -0.12);
  part(mainArm, cg(0.038, 0.2, 14), mat.red, 0, -0.29, 0.04, 0, 0, Math.PI / 2);
  bake(mainArm);
  bev(0.4, 0.2, 0.012, mat.brass, 5.5, 1.9, -9.7);
  plane(sign(['الرئيسي'], { w: 128, h: 64, size: 30 }), 0.37, 0.17, 5.5, 1.9, -9.692);
  const slot = item('fuseSlot', 'فحص خانة المصهر', 3.55, 0.88, -9.62, [0.5, 0.25, 0.18]);
  bev(0.44, 0.17, 0.035, mat.iron, 3.55, 0.88, -9.7);
  for (const sx of [-0.115, 0.115]) for (const y of [-0.055, 0.055]) bev(0.045, 0.022, 0.08, mat.brass, 3.55 + sx, 0.88 + y, -9.65, 0, 0, 0, 0.006);
  part(slot, bx(0.36, 0.11, 0.012, 0), mat.dark, 0, 0, -0.06);
  bake(slot);
  const slotFuse = new THREE.Group(); slot.add(slotFuse); fuseModel(slotFuse, 'x'); slotFuse.position.z = -0.005; slotFuse.visible = false;
  const panelLamp = new THREE.MeshBasicMaterial({ color: 0x220000 });
  const lampMesh = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), panelLamp); lampMesh.position.set(5.5, 2.09, -9.69); scene.add(lampMesh);
  add(tor(0.052, 0.014, 14), mat.brass, 5.5, 2.09, -9.695);

  /* ---------- الرصيف ---------- */
  for (let x = -9.5; x < 10; x += 1) bev(0.985, 0.16, 0.34, mat.stone, x, -0.07, -21.84, 0, 0, 0, 0.02);
  box(20, 1, 0.1, mat.concrete, 0, -0.62, -22);
  box(20, 0.012, 0.3, mat.yellow, 0, 0.008, -21.5);
  for (let x = -9.9; x < 10; x += 0.22) for (const z of [-21.57, -21.43]) cyl(0.026, 0.012, mat.yellow, x, 0.018, z, 0, 0, 6, 0.036);
  for (const x of [-6, -2, 2.8, 7]) {
    column(x, -20.4, 4.74, 0.14);
    for (const s of [-1, 1]) {
      tube([[x + s * 0.13, 3.75, -20.4], [x + s * 0.3, 4.45, -20.4], [x + s * 0.95, 4.72, -20.4]], 0.04, mat.iron, 12);
      tube([[x, 3.75, -20.4 + s * 0.13], [x, 4.45, -20.4 + s * 0.3], [x, 4.75, -20.4 + s * 0.95]], 0.035, mat.iron, 12);
    }
    // جمالون السقف
    bev(0.1, 0.09, 9.7, mat.iron, x, 4.62, -21);
    for (let z = -25.2, up = 1; z < -16.6; z += 0.85, up = -up) rod([x, up > 0 ? 4.62 : 5.0, z], [x, up > 0 ? 5.0 : 4.62, z + 0.85], 0.02, mat.iron, 5);
    solid(x - 0.2, -20.6, x + 0.2, -20.2); occlude(x - 0.15, 0, -20.55, x + 0.15, 4.7, -20.25);
  }
  ibeam(20, 0, 4.85, -20.4);
  for (const [x, txt] of [[-3, 'رصيف ١'], [4, 'رصيف ٢']]) {
    bev(1.6, 0.6, 0.07, mat.iron, x, 3.4, -20.25);
    plane(sign([txt], { w: 384, h: 128 }), 1.5, 0.5, x, 3.4, -20.21);
    for (const s of [-0.65, 0.65]) rod([x + s, 3.7, -20.25], [x + s, 4.75, -20.35], 0.01, mat.iron, 4);
  }
  bench(5.5, -16.7, 0, true);
  suitcase(6.75, 0.17, -16.5, 0.5, 0.5, 0.32, 0.22, mat.leather2); shadowBlob(0.8, 0.6, 6.75, -16.5);
  barrel(9.4, -16.6); barrel(8.75, -16.55); barrel(9.5, -17.25);
  solid(8.4, -17.55, 10, -16.15);
  bev(0.9, 0.62, 0.7, mat.woodDark, -9.4, 0.31, -16.65, 0.08); bev(0.7, 0.5, 0.55, mat.wood, -9.45, 0.87, -16.6, -0.2); bev(0.6, 0.45, 0.6, mat.woodDark, -8.55, 0.23, -16.55, 0.4);
  solid(-10, -17.1, -8.2, -16.15); shadowBlob(2.4, 1.3, -9.1, -16.65);

  // السكة: قضبان بمقطع حقيقي وعوارض وحصى
  for (const z of [-23.3, -24.7]) {
    box(20, 0.04, 0.16, mat.rust, 0, -0.93, z); box(20, 0.08, 0.03, mat.rust, 0, -0.88, z); bev(20, 0.035, 0.075, mat.iron, 0, -0.825, z, 0, 0, 0, 0.01);
  }
  for (let x = -9.6; x < 10; x += 0.7) {
    bev(0.24, 0.09, 2.3, mat.woodDark, x, -0.99, -24, (rnd() - 0.5) * 0.04);
    for (const z of [-23.3, -24.7]) for (const o of [-0.11, 0.11]) bolt(mat.rust, x, -0.93, z + o, 'y', 0.022);
  }
  const ballast = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.07, 0), mat.stone, 520);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s3 = new THREE.Vector3();
  for (let i = 0; i < 520; i++) {
    const k = 0.5 + rnd();
    m4.compose(new THREE.Vector3(-10 + rnd() * 20, -0.995, -22.15 - rnd() * 3.8), q.setFromEuler(e.set(rnd() * 3, rnd() * 3, 0)), s3.set(k, k * 0.55, k));
    ballast.setMatrixAt(i, m4);
  }
  scene.add(ballast);

  // عربة قطار مهجورة في طرف الرصيف
  const section = new THREE.Shape();
  section.moveTo(-1.2, -0.4); section.lineTo(1.2, -0.4); section.lineTo(1.24, -0.2); section.lineTo(1.24, 2.05);
  section.bezierCurveTo(1.22, 2.5, 0.6, 2.62, 0, 2.62); section.bezierCurveTo(-0.6, 2.62, -1.22, 2.5, -1.24, 2.05);
  section.lineTo(-1.24, -0.2); section.closePath();
  const body = new THREE.ExtrudeGeometry(section, { depth: 6.9, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 1, curveSegments: 8 });
  body.translate(0, 0, -3.45);
  add(body, mat.train, -6.2, 0, -24, 0, Math.PI / 2, 0);
  bev(6.8, 0.09, 1.7, mat.iron, -6.2, 2.61, -24);
  for (let x = -9; x <= -3.6; x += 1.3) {
    bev(1.04, 0.94, 0.05, mat.iron, x, 1.35, -22.76, 0, 0, 0, 0.02);
    bev(0.9, 0.8, 0.03, mat.glass, x, 1.35, -22.725, 0, 0, 0, 0.008);
    bev(0.9, 0.035, 0.035, mat.brass, x, 1.52, -22.715); bev(1.1, 0.07, 0.1, mat.brass, x, 0.87, -22.73);
  }
  bev(0.56, 2.2, 0.05, mat.train, -3.04, 0.82, -22.76); bev(0.4, 0.62, 0.03, mat.glass, -3.04, 1.4, -22.73); bev(0.035, 0.3, 0.05, mat.brass, -2.84, 0.8, -22.72);
  for (const y of [0.1, 0.6, 2.02]) {
    if (y !== 2.02) bev(6.3, 0.05, 0.025, mat.iron, -6.5, y, -22.75);
    for (let x = -9.55; x < -3.4; x += 0.24) bolt(mat.rust, x, y, -22.735, 'z', 0.018);
  }
  bev(6.95, 0.18, 2.56, mat.iron, -6.2, -0.34, -24);
  for (const x of [-8.4, -4]) {
    bev(1.7, 0.16, 0.08, mat.iron, x, -0.5, -23.12);
    for (const o of [-0.45, 0.45]) {
      cyl(0.34, 0.09, mat.rust, x + o, -0.48, -23.3, Math.PI / 2, 0, 18);
      cyl(0.38, 0.03, mat.iron, x + o, -0.48, -23.36, Math.PI / 2, 0, 18);
      cyl(0.09, 0.14, mat.iron, x + o, -0.48, -23.22, Math.PI / 2, 0, 10);
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; bolt(mat.brass, x + o + Math.cos(a) * 0.17, -0.48 + Math.sin(a) * 0.17, -23.245, 'z', 0.022); }
    }
    box(1.3, 0.4, 1.9, mat.dark, x, -0.45, -24);
  }
  for (const z of [-23.35, -24.65]) { cyl(0.07, 0.3, mat.iron, -2.6, -0.1, z, 0, Math.PI / 2, 10); cyl(0.17, 0.05, mat.rust, -2.43, -0.1, z, 0, Math.PI / 2, 14); }
  occlude(-9.7, -0.5, -25.25, -2.7, 2.62, -22.76); decals.shadow(0, 8.4, 3.6, -6.2, -0.94, -24, { flat: true });

  // لوحة الرحلات
  bev(3.42, 1.22, 0.12, mat.iron, 0, 3.6, -26.02, 0, 0, 0, 0.03);
  for (const x of [-1.6, 1.6]) for (const y of [3.08, 4.12]) bolt(mat.brass, x, y, -25.95, 'z', 0.035);
  for (const x of [-1.3, 1.3]) rod([x, 4.2, -26], [x, 5, -25.7], 0.02, mat.iron);
  const board = plane(sign(['— — —'], { w: 512, h: 160, bg: '#050505', fg: '#3a2a10' }), 3.2, 1, 0, 3.6, -25.95, 0, false);
  const boardOn = sign(['القطار القادم', 'رصيف ٧'], { w: 512, h: 160, bg: '#0a0603', fg: '#ffae35', size: 58 });

  // هاتف الطوارئ
  bev(0.52, 0.92, 0.28, mat.panel, 2.2, 1.1, -16.33, 0, 0, 0, 0.035); bev(0.62, 0.07, 0.4, mat.red, 2.2, 1.62, -16.36); rod([2.2, 0.65, -16.22], [2.2, 0, -16.22], 0.03, mat.iron);
  solid(1.9, -16.55, 2.5, -16.2);
  const callBox = item('callbox', 'فحص هاتف الطوارئ', 2.2, 1.2, -16.55, [0.55, 0.8, 0.2]);
  part(callBox, bx(0.06, 0.34, 0.055, 0.02), mat.red, -0.11, 0.01, 0.05);
  for (const y of [-0.16, 0.18]) part(callBox, cg(0.052, 0.07, 12), mat.red, -0.11, y, 0.055, Math.PI / 2);
  part(callBox, bx(0.17, 0.2, 0.02, 0.008), mat.iron, 0.11, 0.04, 0.065);
  for (let i = 0; i < 12; i++) part(callBox, cg(0.014, 0.02, 8), mat.brass, 0.065 + (i % 3) * 0.045, 0.11 - Math.floor(i / 3) * 0.045, 0.05, Math.PI / 2);
  part(callBox, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.11, -0.2, 0.05], [-0.08, -0.42, 0.02], [0.06, -0.38, 0.05], [0.08, -0.16, 0.07]].map((p) => new THREE.Vector3(...p))), 14, 0.008, 5), mat.cloth);
  bake(callBox);

  /* ---------- آثار الإهمال ---------- */
  const W = (cell, w, h, x, y, z, ry) => decals.grime(cell, w, h, x, y, z, { ry });
  const S = 9.975, Wst = -5.975, Est = 5.975, Nst = 0.175;
  W(2, 1.4, 2.4, -3.4, 3.2, S, Math.PI); W(4, 1.3, 1.1, 3.6, 2.4, S, Math.PI); W(3, 1.5, 1.5, 4.6, 3.1, S, Math.PI); W(7, 0.75, 0.9, -4.4, 1.9, S, Math.PI); W(7, 0.65, 0.8, -3.55, 1.85, S, Math.PI);
  W(2, 1.8, 3, Wst, 2.9, 7.4, Math.PI / 2); W(3, 1.6, 1.6, Wst, 2.2, 1.4, Math.PI / 2); W(4, 1, 0.9, Wst, 3.3, 5.6, Math.PI / 2); W(6, 1.4, 1.2, Wst, 0.7, 7.6, Math.PI / 2);
  W(2, 1.5, 2.6, Est, 3.1, 3, -Math.PI / 2); W(4, 1.5, 1.2, Est, 2.1, 7.8, -Math.PI / 2); W(3, 1.4, 1.4, Est, 2.6, 5.6, -Math.PI / 2); W(7, 0.75, 0.9, Est, 1.95, 2, -Math.PI / 2);
  W(3, 1.3, 1.3, -4.4, 2.6, Nst, 0); W(2, 1.2, 2.2, 3.4, 3.3, Nst, 0);
  for (const [z, cell, y, h] of [[-3.2, 2, 2.3, 1.7], [-8.6, 3, 2.1, 1.2], [-13.8, 4, 1.9, 0.9], [-12.2, 5, 1.6, 1.2]]) {
    W(cell, 1.2, h, -1.975, y, z, Math.PI / 2); W(cell === 4 ? 3 : cell, 1.1, h, 1.975, y - 0.1, z - 1.3, -Math.PI / 2);
  }
  W(5, 0.9, 1.4, -1.974, 2.2, -1.4, Math.PI / 2); W(5, 0.7, 1.1, -1.974, 2.2, -9.2, Math.PI / 2);
  W(2, 1.6, 2.6, -6.4, 3.6, -16.175, Math.PI); W(7, 0.8, 1, -4.2, 1.85, -16.175, Math.PI); W(7, 0.8, 1, -3.3, 1.9, -16.175, Math.PI); W(4, 1.6, 1.3, 4.5, 2.7, -16.175, Math.PI);
  W(2, 1.5, 2.8, -9.975, 3.4, -19, Math.PI / 2); W(3, 1.8, 1.8, 9.975, 2.4, -19.5, -Math.PI / 2); W(2, 2.4, 3.6, 4.5, 2.6, -25.97, 0); W(4, 2, 1.6, -3.4, 3.6, -25.97, 0); W(5, 1.6, 1.2, 7.4, 1.2, -25.97, 0);
  W(5, 2.2, 0.9, -7.6, 0.4, -22.7, 0); W(2, 1.2, 1.4, -5.2, 0.35, -22.7, 0); W(6, 1.6, 1, -8.9, 0.3, -22.7, 0);
  // بقع على الأرض والسقف
  for (const [cell, w, x, z, a] of [[6, 2.2, -1.5, 8.2, 1], [3, 1.8, 2.2, 3.4, 2], [6, 1.5, 4.6, 6.4, 3], [6, 2, -3.5, 1.4, 4], [3, 2, 0.6, -4.6, 5], [6, 1.6, -0.8, -9.4, 6], [6, 1.5, 4, -8.8, 2], [6, 2.6, -4, -18, 1], [3, 2.4, 2, -19.4, 3], [6, 2, 6.4, -18.2, 5]]) {
    decals.grime(cell, w, w, x, 0.009, z, { flat: true, spin: a });
  }
  for (const [cell, w, x, y, z] of [[6, 3, -2.5, 4.495, 6], [3, 2.6, 2.6, 4.494, 3.4], [6, 2.4, 4.8, 2.995, -8], [6, 3.5, -3, 4.995, -18.5], [3, 2, 0, 3.194, -6]]) {
    decals.grime(cell, w, w, x, y, z, { flat: true, flip: true });
  }
  // برك ماء صغيرة تعكس الضوء
  const water = new THREE.MeshStandardMaterial({ color: 0x07090b, roughness: 0.06, metalness: 0.7, transparent: true, opacity: 0.7, depthWrite: false });
  const puddles = new THREE.Group(); scene.add(puddles);
  for (const [x, z, r] of [[-1.1, -12.2, 0.55], [1.2, -5.6, 0.35], [-2.6, -18.6, 0.8]]) {
    const g = new THREE.CircleGeometry(r, 22), p = g.attributes.position;
    for (let i = 1; i < p.count; i++) { const k = 0.65 + 0.35 * Math.sin(i * 2.3) * Math.sin(i * 0.7) + rnd() * 0.15; p.setXY(i, p.getX(i) * k, p.getY(i) * k); }
    const puddle = new THREE.Mesh(g, water); puddle.rotation.x = -Math.PI / 2; puddle.position.set(x, 0.011, z); puddles.add(puddle);
  }

  /* ---------- الإضاءة: عدد ثابت من المصابيح (نغيّر الشدة فقط) ---------- */
  const hemi = new THREE.HemisphereLight(0x8fa3bd, 0x2a1e14, 0.5); scene.add(hemi);
  const lamps = {};
  const lamp = (name, x, y, z, ceil, color, off, on, range = 11) => {
    const light = new THREE.PointLight(color, off, range, 1.35); light.position.set(x, y - 0.25, z); scene.add(light);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial({ color })); bulb.position.set(x, y, z); scene.add(bulb);
    rod([x, y + 0.22, z], [x, ceil, z], 0.012, mat.iron, 5);
    lathe([[0.3, 0], [0.27, 0.04], [0.12, 0.13], [0.06, 0.18], [0.05, 0.25], [0, 0.25]], mat.train, x, y + 0.02, z, 16);
    for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; tube([[x + Math.cos(a) * 0.1, y + 0.08, z + Math.sin(a) * 0.1], [x + Math.cos(a) * 0.11, y - 0.06, z + Math.sin(a) * 0.11], [x, y - 0.13, z]], 0.006, mat.iron, 6); }
    add(tor(0.11, 0.007, 14), mat.iron, x, y - 0.03, z, Math.PI / 2);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.set(x, y - 0.02, z); glow.scale.set(1.1, 1.1, 1); scene.add(glow);
    lamps[name] = { light, bulb, glow, off, on, color: new THREE.Color(color), pos: { x, y, z } };
  };
  lamp('entrance', -1.5, 3.7, 5, 4.5, 0xffd49a, 9, 18, 13);
  lamp('corridorA', 0, 2.8, -4, 3.2, 0xbfd8c8, 5, 8.5, 9);
  lamp('corridorB', 0, 2.8, -12, 3.2, 0xbfd8c8, 3, 8.5, 9);
  lamp('control', 4.6, 2.65, -7, 3, 0xff9a66, 4.5, 9, 8);
  lamp('platform', -0.5, 4, -19, 5, 0x8fb4ff, 9, 24, 17);

  /* ---------- غبار عالق حول اللاعب ---------- */
  const dustCount = 140, dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount * 3; i++) dustPos[i] = rnd() * 5;
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: halo, color: 0xcdbfa0, size: 0.022, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
  dust.frustumCulled = false; scene.add(dust);
  /** يبقي ذرات الغبار داخل مكعب 5 أمتار حول اللاعب */
  function driftDust(dt, cam) {
    const wrap = (v, c) => c + ((((v - c + 2.5) % 5) + 5) % 5) - 2.5;
    for (let i = 0; i < dustCount; i++) {
      const j = i * 3;
      dustPos[j] = wrap(dustPos[j] + Math.sin(i + dustPos[j + 1] * 3) * dt * 0.04, cam.x);
      dustPos[j + 1] = wrap(dustPos[j + 1] - dt * (0.015 + (i % 5) * 0.006), cam.y);
      dustPos[j + 2] = wrap(dustPos[j + 2] + Math.cos(i * 1.7) * dt * 0.03, cam.z);
    }
    dustGeo.attributes.position.needsUpdate = true;
  }

  const statics = kit.finish(scene);
  const { grime } = decals.finish(scene);

  return {
    colliders, interactables, occluders, statics, pairs, doors, breakers, main, mainArm, slotFuse, panelLamp, needles, torch, fuse,
    cabinet, cabinetDoor, poster, posterTex, board, boardOn, lamps, hemi, dust, driftDust, glints, water: puddles, grime,
  };
}
