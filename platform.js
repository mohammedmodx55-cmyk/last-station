// الرصيف والسكة وعربة القطار
// الرصيف: x من -15 إلى 15، z من -16 إلى -23.4 (الحافة). السكة تحته، والنفقان عند طرفيها
import * as THREE from './three.module.min.js';

const EDGE = -23.4, ZC = -24.97, HW = 1.375;      // حافة الرصيف، محور السكة، نصف عرض العربة
const RAILS = [ZC + 0.72, ZC - 0.72];

export function buildPlatform(k) {
  const { mat, box, bev, cyl, rod, tube, bolt, lathe, add, solid, occlude, shadowBlob, item, part, bake, bx, tor, cg, plane, sign, canvasTexture, scene, decals, column, ibeam, bench, suitcase, barrel, rnd } = k;

  /* ---------- حافة الرصيف ---------- */
  for (let x = -14.5; x < 15; x += 1) bev(0.985, 0.16, 0.34, mat.stone, x, -0.07, EDGE + 0.16, 0, 0, 0, 0.02);
  box(30, 1, 0.1, mat.concrete, 0, -0.62, EDGE - 0.02);
  box(30, 0.012, 0.3, mat.yellow, 0, 0.008, EDGE + 0.52);
  for (let x = -14.85; x < 15; x += 0.3) for (const o of [0.45, 0.59]) cyl(0.026, 0.012, mat.yellow, x, 0.018, EDGE + o, 0, 0, 6, 0.036);
  solid(-15, EDGE - 1.2, 15, EDGE + 0.1);          // لا يمكن النزول إلى السكة

  /* ---------- أعمدة وجمالونات السقف ---------- */
  for (const x of [-12, -7.5, -3, 3, 7.5, 12]) {
    const z = -21.4;
    column(x, z, 4.84, 0.14);
    for (const s of [-1, 1]) {
      tube([[x + s * 0.13, 3.85, z], [x + s * 0.3, 4.55, z], [x + s * 0.95, 4.82, z]], 0.04, mat.iron, 10);
      tube([[x, 3.85, z + s * 0.13], [x, 4.55, z + s * 0.3], [x, 4.85, z + s * 0.95]], 0.035, mat.iron, 10);
    }
    bev(0.1, 0.09, 11.3, mat.iron, x, 4.74, -21.9);
    for (let a = -27.4, up = 1; a < -16.6; a += 0.9, up = -up) rod([x, up > 0 ? 4.74 : 5.14, a], [x, up > 0 ? 5.14 : 4.74, a + 0.9], 0.02, mat.iron, 5);
    solid(x - 0.2, z - 0.2, x + 0.2, z + 0.2); occlude(x - 0.15, 0, z - 0.15, x + 0.15, 4.8, z + 0.15);
  }
  ibeam(30, 0, 4.95, -21.4);

  /* ---------- لافتات الرصيف ولوحة الرحلات ---------- */
  for (const [x, txt] of [[-6.2, 'رصيف ١'], [6.2, 'رصيف ٢']]) {
    bev(1.6, 0.6, 0.07, mat.iron, x, 3.5, -21.4);
    plane(sign([txt], { w: 384, h: 128 }), 1.5, 0.5, x, 3.5, -21.36);
    for (const s of [-0.65, 0.65]) rod([x + s, 3.8, -21.4], [x + s, 4.9, -21.4], 0.01, mat.iron, 4);
  }
  bev(2.72, 0.98, 0.12, mat.iron, 0, 3.95, -21.37, 0, 0, 0, 0.03);
  for (const x of [-1.28, 1.28]) { for (const y of [3.54, 4.36]) bolt(mat.brass, x, y, -21.3, 'z', 0.03); rod([x * 0.8, 4.44, -21.38], [x * 0.8, 4.9, -21.38], 0.02, mat.iron); }
  const board = plane(sign(['— — —'], { w: 512, h: 160, bg: '#050505', fg: '#3a2a10' }), 2.55, 0.8, 0, 3.95, -21.3, 0, false);
  const boardOn = sign(['القطار القادم', 'رصيف ٧'], { w: 512, h: 160, bg: '#0a0603', fg: '#ffae35', size: 58 });

  // خريطتا خطوط على الجدار (خطوط ومحطات بلا أسماء)
  const map = canvasTexture(384, 256, (g, w, h) => {
    g.fillStyle = '#c9c0a2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#231a10'; g.font = 'bold 28px sans-serif'; g.textAlign = 'center'; g.direction = 'rtl'; g.fillText('خريطة الخطوط', w / 2, 34);
    for (const [color, pts] of [['#7d2b22', [[30, 90], [130, 90], [200, 160], [350, 160]]], ['#275a48', [[60, 220], [140, 140], [250, 140], [340, 70]]]]) {
      g.strokeStyle = color; g.lineWidth = 9; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      for (const [x, y] of pts) { g.fillStyle = '#e8e0c4'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = '#231a10'; g.stroke(); }
    }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(60,40,18,${0.08 + rnd() * 0.18})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 4 + rnd() * 26, 0, 7); g.fill(); }
  });
  for (const x of [-4.2, 4.6]) {
    bev(1.62, 1.12, 0.05, mat.woodDark, x, 1.95, -16.18);
    plane(map, 1.5, 1, x, 1.95, -16.213, Math.PI);
  }

  /* ---------- متعلقات الرصيف ---------- */
  bench(-6.6, -16.7, Math.PI); bench(6.4, -16.7, Math.PI, true);
  bench(-10.5, -19.2, -Math.PI / 2); bench(10.5, -19.2, Math.PI / 2);
  suitcase(7.65, 0.17, -16.5, 0.5, 0.5, 0.32, 0.22, mat.leather2); shadowBlob(0.8, 0.6, 7.65, -16.5);
  barrel(14.5, -16.6); barrel(13.85, -16.55); barrel(14.55, -17.25);
  solid(13.5, -17.55, 15, -16.15);
  bev(0.9, 0.62, 0.7, mat.woodDark, -14.4, 0.31, -16.65, 0.08); bev(0.7, 0.5, 0.55, mat.wood, -14.45, 0.87, -16.6, -0.2); bev(0.6, 0.45, 0.6, mat.woodDark, -13.55, 0.23, -16.55, 0.4);
  solid(-15, -17.1, -13.2, -16.15); shadowBlob(2.4, 1.3, -14.1, -16.65);

  // هاتف الطوارئ (مكانه كما كان)
  bev(0.52, 0.92, 0.28, mat.panel, 2.2, 1.1, -16.33, 0, 0, 0, 0.035); bev(0.62, 0.07, 0.4, mat.red, 2.2, 1.62, -16.36); rod([2.2, 0.65, -16.22], [2.2, 0, -16.22], 0.03, mat.iron);
  solid(1.9, -16.55, 2.5, -16.2);
  const callBox = item('callbox', 'فحص هاتف الطوارئ', 2.2, 1.2, -16.55, [0.55, 0.8, 0.2]);
  part(callBox, bx(0.06, 0.34, 0.055, 0.02), mat.red, -0.11, 0.01, 0.05);
  for (const y of [-0.16, 0.18]) part(callBox, cg(0.052, 0.07, 12), mat.red, -0.11, y, 0.055, Math.PI / 2);
  part(callBox, bx(0.17, 0.2, 0.02, 0.008), mat.iron, 0.11, 0.04, 0.065);
  for (let i = 0; i < 12; i++) part(callBox, cg(0.014, 0.02, 8), mat.brass, 0.065 + (i % 3) * 0.045, 0.11 - Math.floor(i / 3) * 0.045, 0.05, Math.PI / 2);
  part(callBox, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.11, -0.2, 0.05], [-0.08, -0.42, 0.02], [0.06, -0.38, 0.05], [0.08, -0.16, 0.07]].map((p) => new THREE.Vector3(...p))), 14, 0.008, 5), mat.cloth);
  bake(callBox);

  /* ---------- السكة: قضبان وعوارض وحصى ---------- */
  for (const z of RAILS) {
    box(34, 0.04, 0.16, mat.rust, 0, -0.93, z); box(34, 0.08, 0.03, mat.rust, 0, -0.88, z); bev(34, 0.035, 0.075, mat.iron, 0, -0.825, z, 0, 0, 0, 0.01);
  }
  for (let x = -16.6; x < 17; x += 0.7) {
    bev(0.24, 0.09, 2.3, mat.woodDark, x, -0.99, ZC, (rnd() - 0.5) * 0.04);
    for (const z of RAILS) for (const o of [-0.11, 0.11]) bolt(mat.rust, x, -0.93, z + o, 'y', 0.022);
  }
  const ballast = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.07, 0), mat.stone, 760);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s3 = new THREE.Vector3();
  for (let i = 0; i < 760; i++) {
    const s = 0.5 + rnd();
    m4.compose(new THREE.Vector3(-17 + rnd() * 34, -0.995, EDGE - 0.15 - rnd() * 3.9), q.setFromEuler(e.set(rnd() * 3, rnd() * 3, 0)), s3.set(s, s * 0.55, s));
    ballast.setMatrixAt(i, m4);
  }
  scene.add(ballast);

  /* ---------- جدار السكة الخلفي ومدخلا النفق ---------- */
  box(34.6, 6.5, 0.3, mat.wall, 0, 2.15, -27.75);
  for (let x = -12; x <= 12; x += 6) {
    bev(0.6, 5.9, 0.16, mat.stone, x, 1.9, -27.56, 0, 0, 0, 0.05);
    bev(0.8, 0.22, 0.24, mat.stone, x, 4.95, -27.54, 0, 0, 0, 0.04);
  }
  for (const s of [-1, 1]) {
    // جدار بفتحة معقودة: إحداثي الشكل u = -z
    const wallShape = new THREE.Shape();
    wallShape.moveTo(23.15, -1.1); wallShape.lineTo(27.6, -1.1); wallShape.lineTo(27.6, 5.2); wallShape.lineTo(23.15, 5.2); wallShape.closePath();
    const hole = new THREE.Path();
    hole.moveTo(23.45, -1.05); hole.lineTo(23.45, 2.0); hole.absarc(25.25, 2.0, 1.8, Math.PI, 0, true); hole.lineTo(27.05, -1.05); hole.closePath();
    wallShape.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(wallShape, { depth: 0.3, bevelEnabled: false, curveSegments: 12 });
    g.rotateY(Math.PI / 2); g.translate(0, 0, 25);
    add(g, mat.wall, s * 15.15 - 0.15, 0, -25);
    // حلية حجرية حول الفتحة
    add(tor(1.92, 0.13, 22, Math.PI), mat.stone, s * 14.98, 2.0, -25.25, 0, Math.PI / 2);
    for (const z of [-23.33, -27.17]) bev(0.28, 3.1, 0.28, mat.stone, s * 14.98, 0.45, z, 0, 0, 0, 0.05);
    bev(0.34, 0.5, 0.34, mat.stone, s * 14.98, 3.98, -25.25, 0, 0, 0, 0.06);
    // عتمة النفق
    for (const z of [-23.4, -27.1]) box(2.2, 5, 0.06, mat.void, s * 16.4, 1.4, z);
    box(2.2, 0.06, 3.7, mat.void, s * 16.4, 3.85, -25.25);
    box(0.1, 5.2, 3.8, mat.void, s * 17.45, 1.4, -25.25);
    // إشارة ضوئية عند فم النفق
    rod([s * 14.6, -1, -23.75], [s * 14.6, 1.3, -23.75], 0.04, mat.iron, 8);
    bev(0.22, 0.52, 0.22, mat.iron, s * 14.6, 1.5, -23.75, 0, 0, 0, 0.04);
    add(new THREE.SphereGeometry(0.055, 10, 8), mat.red, s * 14.48, 1.62, -23.75);
    add(new THREE.SphereGeometry(0.055, 10, 8), mat.dark, s * 14.48, 1.4, -23.75);
  }

  const carLight = buildCar(k);
  return { board, boardOn, carLight, ballast };
}

/* ====================== عربة الركاب ====================== */
function buildCar(k) {
  const { mat, box, bev, cyl, rod, tube, bolt, add, occlude, tor, cg, plane, sign, decals, rnd } = k;
  const X0 = -11.8, X1 = 3.0, LEN = X1 - X0, MID = (X0 + X1) / 2;
  const DOORS = [[-10.0, -8.6, 0], [-5.5, -4.1, 0.3], [-1.0, 0.4, 0]];        // بداية، نهاية، مقدار الانفتاح
  const WINDOWS = [[-11.45, -10.4], [-8.15, -7.1], [-6.9, -5.9], [-3.7, -2.65], [-2.45, -1.4], [0.8, 1.75], [2.0, 2.75]];
  const segments = (holes) => {
    const out = []; let from = X0;
    for (const [a, b] of [...holes].sort((p, q) => p[0] - q[0])) { if (a > from + 0.01) out.push([from, a]); from = b; }
    if (X1 > from + 0.01) out.push([from, X1]);
    return out;
  };
  const strip = (a, b, y1, y2, z, t, m) => box(b - a, y2 - y1, t, m, (a + b) / 2, (y1 + y2) / 2, z);

  /* ---------- الجانبان ---------- */
  for (const s of [1, -1]) {
    const z = ZC + s * (HW - 0.04), face = ZC + s * HW;
    for (const [a, b] of segments(DOORS)) {
      strip(a, b, 0, 0.94, z, 0.08, mat.carGreen);
      strip(a, b, 0.94, 1.05, z + s * 0.008, 0.08, mat.carRed);
      bev(b - a, 0.03, 0.03, mat.brass, (a + b) / 2, 0.935, face + s * 0.012);
    }
    for (const [a, b] of segments([...DOORS, ...WINDOWS])) strip(a, b, 1.05, 1.98, z, 0.08, mat.carCream);
    for (const [a, b] of segments(DOORS)) strip(a, b, 1.98, 2.1, z, 0.08, mat.carCream);
    strip(X0, X1, 2.1, 2.52, z, 0.08, mat.carCream);
    bev(LEN, 0.05, 0.05, mat.carRed, MID, 2.16, face + s * 0.012);
    bev(LEN + 0.04, 0.07, 0.09, mat.iron, MID, 2.52, face + s * 0.02);            // مزراب السقف
    bev(LEN, 0.27, 0.12, mat.iron, MID, -0.13, ZC + s * (HW - 0.08));             // العارضة السفلية
    // النوافذ: زجاج وإطار معدني وعارضة علوية
    for (const [a, b] of WINDOWS) {
      const cx = (a + b) / 2, w = b - a;
      box(w, 0.93, 0.012, mat.pane, cx, 1.515, ZC + s * (HW - 0.055));
      for (const y of [1.075, 1.955]) bev(w + 0.03, 0.055, 0.05, mat.iron, cx, y, face, 0, 0, 0, 0.012);
      for (const x of [a + 0.012, b - 0.012]) bev(0.055, 0.91, 0.05, mat.iron, x, 1.515, face, 0, 0, 0, 0.012);
      bev(w, 0.032, 0.04, mat.brass, cx, 1.68, face - s * 0.008);
    }
    // فواصل الصاج والبرشام
    for (const [a, b] of segments(DOORS)) {
      for (let x = a + 0.02; x <= b; x += Math.max(0.5, (b - a - 0.04) / Math.max(1, Math.round((b - a) / 1.05)))) {
        box(0.018, 0.92, 0.012, mat.dark, x, 0.47, face + s * 0.004);
      }
      for (let x = a + 0.12; x < b - 0.05; x += 0.26) {
        bolt(mat.rust, x, 1.0, face + s * 0.014, 'z', 0.014);
        if (s > 0) bolt(mat.rust, x, 0.1, face + s * 0.012, 'z', 0.015);
      }
    }
    // الأبواب: مصراعان منزلقان
    for (const [a, b, open] of DOORS) {
      const cx = (a + b) / 2, gap = s > 0 ? open : 0, w = (b - a) / 2 - 0.01;
      for (const side of [-1, 1]) {
        const x = cx + side * (w / 2 + gap + 0.005), dz = ZC + s * (HW - (gap ? 0.14 : 0.085));
        box(w, 0.96, 0.05, mat.carGreen, x, 0.49, dz);
        box(w, 0.18, 0.05, mat.carGreen, x, 2.01, dz);
        for (const o of [-w / 2 + 0.06, w / 2 - 0.06]) box(0.12, 0.96, 0.05, mat.carGreen, x + o, 1.44, dz);
        box(w - 0.24, 0.96, 0.012, mat.pane, x, 1.44, dz);
        bev(w - 0.2, 0.04, 0.064, mat.iron, x, 0.98, dz); bev(w - 0.2, 0.04, 0.064, mat.iron, x, 1.9, dz);
        bev(w - 0.2, 0.07, 0.062, mat.rust, x, 0.16, dz);
        bev(0.035, 0.34, 0.04, mat.brass, cx + side * (gap + 0.09), 1.1, dz + s * 0.045);
      }
      for (const x of [a - 0.03, b + 0.03]) bev(0.07, 2.12, 0.11, mat.iron, x, 1.06, face - s * 0.035);
      bev(b - a + 0.14, 0.09, 0.11, mat.iron, cx, 2.14, face - s * 0.035);
      bev(b - a, 0.05, 0.24, mat.iron, cx, -0.035, face + s * 0.07);           // عتبة الصعود
    }
  }
  // صدأ وسيلان على جانب الرصيف
  const Zd = ZC + HW + 0.006;
  for (const [cell, w, h, x, y] of [[5, 1.5, 0.7, -7.6, 0.35], [6, 1.6, 0.9, -11, 0.4], [5, 1.1, 0.8, -3.1, 0.3], [2, 0.9, 0.8, -6.4, 0.65], [2, 0.8, 0.9, 1.3, 0.6], [6, 1.2, 0.8, 2.3, 0.35], [2, 1.6, 0.5, -2.5, 2.3], [5, 1.4, 0.4, -9, 2.32], [2, 1.2, 0.5, 0.2, 2.28]]) {
    decals.grime(cell, w, h, x, y, Zd, {});
  }

  /* ---------- السقف المقوّس والمنور العلوي ---------- */
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1.43, 2.5);
  roofShape.bezierCurveTo(-1.41, 2.86, -0.85, 3.02, 0, 3.02);
  roofShape.bezierCurveTo(0.85, 3.02, 1.41, 2.86, 1.43, 2.5);
  roofShape.closePath();
  add(new THREE.ExtrudeGeometry(roofShape, { depth: LEN, bevelEnabled: false, curveSegments: 8 }), mat.carRoof, X0, 0, ZC, 0, Math.PI / 2);
  box(LEN - 1.4, 0.2, 1.1, mat.carCream, MID, 3.07, ZC);
  bev(LEN - 1.1, 0.07, 1.34, mat.carRoof, MID, 3.2, ZC, 0, 0, 0, 0.03);
  for (let x = X0 + 1; x < X1 - 0.8; x += 0.72) for (const s of [-1, 1]) {
    box(0.46, 0.1, 0.012, mat.dark, x, 3.08, ZC + s * 0.556);
    bev(0.5, 0.018, 0.03, mat.iron, x, 3.14, ZC + s * 0.565);
  }
  for (const x of [-10, -6.5, -3, 0.6]) bev(0.7, 0.1, 0.5, mat.carRoof, x, 3.29, ZC, 0, 0, 0, 0.04);
  for (let x = X0 + 0.5; x < X1; x += 1.5) for (const s of [-1, 1]) {                  // أضلاع السقف
    tube([[x, 2.53, ZC + s * 1.435], [x, 2.84, ZC + s * 1.24], [x, 2.99, ZC + s * 0.62]], 0.018, mat.iron, 8);
  }

  /* ---------- المقدمة: كابينة السائق ---------- */
  const plan = (pts, y, h, m) => {
    const sh = new THREE.Shape(); pts.forEach(([x, dz], i) => (i ? sh.lineTo(x, -dz) : sh.moveTo(x, -dz))); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    add(g, m, 0, y, ZC);
  };
  const nose = (f, w) => [[X1, w], [X1 + 0.12 * f, w], [X1 + 0.42 * f, w * 0.58], [X1 + 0.42 * f, -w * 0.58], [X1 + 0.12 * f, -w], [X1, -w]];
  plan(nose(1, HW), 0, 0.98, mat.carGreen);
  plan(nose(1.04, HW + 0.012), 0.94, 0.11, mat.carRed);
  plan(nose(1, HW), 1.05, 1.45, mat.carCream);
  plan(nose(1.06, HW + 0.05), 2.5, 0.16, mat.carRoof);
  plan(nose(0.8, HW - 0.18), 2.66, 0.2, mat.carRoof);
  plan(nose(0.55, HW - 0.55), 2.86, 0.14, mat.carRoof);
  plan(nose(1, HW - 0.06), -0.26, 0.26, mat.iron);
  const FX = X1 + 0.42;
  for (const o of [-0.5, 0, 0.5]) {                         // الزجاج الأمامي
    bev(0.035, 0.76, 0.46, mat.iron, FX + 0.008, 1.63, ZC + o, 0, 0, 0, 0.012);
    bev(0.02, 0.64, 0.36, mat.glass, FX + 0.024, 1.63, ZC + o, 0, 0, 0, 0.008);
    rod([FX + 0.045, 1.94, ZC + o + 0.12], [FX + 0.05, 1.62, ZC + o - 0.06], 0.008, mat.dark, 4);
  }
  for (const s of [-1, 1]) {                                 // نافذتا الزاويتين
    const ry = -s * 0.48, cx = X1 + 0.28, cz = ZC + s * 1.07;
    bev(0.035, 0.76, 0.4, mat.iron, cx, 1.63, cz, ry, 0, 0, 0.012);
    bev(0.02, 0.64, 0.3, mat.glass, cx + 0.018, 1.63, cz + s * 0.009, ry, 0, 0, 0.008);
    rod([X1 + 0.1, 0.25, ZC + s * 1.44], [X1 + 0.1, 1.85, ZC + s * 1.44], 0.018, mat.brass, 6);
    for (const y of [0.25, 1.85]) rod([X1 + 0.1, y, ZC + s * 1.44], [X1 + 0.1, y, ZC + s * 1.34], 0.015, mat.brass, 4);
  }
  bev(0.07, 0.3, 0.96, mat.iron, FX + 0.01, 2.27, ZC, 0, 0, 0, 0.02);                // صندوق الوجهة (فارغ)
  plane(sign(['— —'], { w: 256, h: 72, bg: '#070707', fg: '#6a5428', size: 40 }), 0.84, 0.22, FX + 0.05, 2.27, ZC, Math.PI / 2);
  for (const s of [-1, 1]) {                                 // المصابيح الأمامية
    cyl(0.15, 0.1, mat.iron, FX + 0.04, 0.52, ZC + s * 0.52, 0, Math.PI / 2, 16);
    add(tor(0.135, 0.022, 18), mat.brass, FX + 0.095, 0.52, ZC + s * 0.52, 0, Math.PI / 2);
    cyl(0.11, 0.015, mat.paper, FX + 0.095, 0.52, ZC + s * 0.52, 0, Math.PI / 2, 16);
  }
  box(0.012, 1.0, 0.02, mat.dark, FX + 0.004, 0.47, ZC);
  for (let o = -0.72; o <= 0.73; o += 0.24) bolt(mat.rust, FX + 0.012, 0.86, ZC + o, 'x', 0.016);
  const bumper = (x, dir) => {
    bev(0.16, 0.22, 2.3, mat.carRed, x, -0.13, ZC, 0, 0, 0, 0.03);
    for (const s of [-1, 1]) {
      cyl(0.085, 0.34, mat.iron, x + dir * 0.24, -0.13, ZC + s * 0.86, 0, Math.PI / 2, 10);
      cyl(0.2, 0.07, mat.iron, x + dir * 0.44, -0.13, ZC + s * 0.86, 0, Math.PI / 2, 16);
      for (const o of [-0.07, 0.07]) bolt(mat.brass, x + dir * 0.09, -0.07, ZC + s * 0.86 + o, 'x', 0.02);
    }
    bev(0.5, 0.14, 0.2, mat.rust, x + dir * 0.3, -0.28, ZC, 0, 0, 0, 0.03);
    add(tor(0.09, 0.03, 12), mat.iron, x + dir * 0.6, -0.3, ZC, Math.PI / 2);
  };
  bumper(FX + 0.02, 1);

  /* ---------- المؤخرة: باب الوصل ---------- */
  box(0.08, 0.98, HW * 2, mat.carGreen, X0 + 0.04, 0.49, ZC);
  box(0.08, 1.54, HW * 2, mat.carCream, X0 + 0.04, 1.75, ZC);
  box(0.02, 2.02, 0.86, mat.paintDoor, X0 - 0.01, 1.01, ZC);
  box(0.02, 0.6, 0.5, mat.glass, X0 - 0.025, 1.5, ZC);
  for (let i = 0; i < 3; i++) {                              // منفاخ الوصل
    const x = X0 - 0.06 - i * 0.07, w = 0.6 - i * 0.015;
    for (const s of [-1, 1]) bev(0.05, 2.24, 0.09, mat.cloth, x, 1.1, ZC + s * w);
    bev(0.05, 0.09, w * 2 + 0.09, mat.cloth, x, 2.22, ZC);
  }
  for (const s of [-1, 1]) { box(0.02, 0.6, 0.36, mat.glass, X0 - 0.01, 1.55, ZC + s * 0.98); cyl(0.06, 0.05, mat.red, X0 - 0.03, 0.42, ZC + s * 1.05, 0, Math.PI / 2, 10); }
  plan([[X0 - 0.05, HW + 0.05], [X0 + 0.05, HW + 0.05], [X0 + 0.05, -HW - 0.05], [X0 - 0.05, -HW - 0.05]], 2.5, 0.16, mat.carRoof);
  bumper(X0 - 0.06, -1);

  /* ---------- المقصورة: أرضية وسقف ومقاعد ومقابض ومصابيح ---------- */
  box(LEN, 0.05, HW * 2 - 0.12, mat.woodDark, MID, -0.02, ZC);
  box(LEN, 0.04, HW * 2 - 0.16, mat.carCream, MID, 2.49, ZC);
  box(0.06, 2.46, HW * 2 - 0.16, mat.woodDark, X1 - 0.02, 1.23, ZC);          // حاجز كابينة السائق
  for (const [a, b] of [[-11.5, -10.15], [-8.4, -5.65], [-3.95, -1.15], [0.55, 2.8]]) {
    const cx = (a + b) / 2, w = b - a;
    bev(w, 0.13, 0.5, mat.leather, cx, 0.46, ZC - 0.97, 0, 0, 0, 0.04);
    bev(w, 0.56, 0.11, mat.leather, cx, 0.9, ZC - 1.21, 0, 0, -0.06, 0.04);
    bev(w, 0.36, 0.42, mat.woodDark, cx, 0.2, ZC - 1.0);
    for (const x of [a + 0.03, cx, b - 0.03]) tube([[x, 0.38, ZC - 0.74], [x, 0.7, ZC - 0.72], [x, 0.72, ZC - 1.2]], 0.02, mat.brass, 8);
  }
  for (const [a, b] of DOORS) for (const x of [a - 0.12, b + 0.12]) for (const dz of [-0.6, 0.62]) rod([x, 0, ZC + dz], [x, 2.47, ZC + dz], 0.022, mat.brass, 6);
  for (const dz of [-0.6, 0.62]) {
    rod([X0 + 0.15, 1.98, ZC + dz], [X1 - 0.15, 1.98, ZC + dz], 0.018, mat.brass, 6);
    for (let x = X0 + 0.7; x < X1 - 0.4; x += 0.62) {
      const lean = (rnd() - 0.5) * 0.14;
      box(0.022, 0.17, 0.006, mat.cloth, x, 1.88, ZC + dz);
      add(new THREE.TorusGeometry(0.055, 0.01, 4, 8), mat.cloth, x + lean * 0.3, 1.75, ZC + dz, 0, 0, lean);
    }
  }
  const carLight = new THREE.MeshBasicMaterial({ color: 0x1a150e });
  for (let x = X0 + 1.2; x < X1 - 0.6; x += 2.1) {
    add(new THREE.BoxGeometry(0.9, 0.045, 0.22), carLight, x, 2.45, ZC);
    bev(1.0, 0.025, 0.3, mat.iron, x, 2.47, ZC);
  }

  /* ---------- الهيكل السفلي: العجلات ومجموعتا الدفع ---------- */
  const wy = -0.41;
  for (const bx0 of [-9.2, 0.35]) {
    bev(0.55, 0.22, 1.85, mat.iron, bx0, -0.36, ZC, 0, 0, 0, 0.04);
    for (const s of [-1, 1]) {
      const zf = ZC + s * 0.98;
      bev(2.5, 0.13, 0.09, mat.iron, bx0, -0.4, zf, 0, 0, 0, 0.025);
      bev(1.0, 0.1, 0.07, mat.rust, bx0, -0.58, zf);
      for (const e of [-1, 1]) tube([[bx0 + e * 1.2, -0.42, zf], [bx0 + e * 0.75, -0.5, zf], [bx0 + e * 0.45, -0.58, zf]], 0.03, mat.iron, 8);
      for (const o of [-0.22, 0.22]) for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(0.075, 0.019, 4, 8), mat.rust, bx0 + o, -0.31 + i * 0.05, zf + s * 0.04, Math.PI / 2);
    }
    for (const o of [-0.85, 0.85]) {
      rod([bx0 + o, wy, ZC - 1.0], [bx0 + o, wy, ZC + 1.0], 0.055, mat.iron, 8);
      for (const z of RAILS) {
        const s = Math.sign(z - ZC);
        cyl(0.4, 0.1, mat.rust, bx0 + o, wy, z, Math.PI / 2, 0, 20);
        cyl(0.44, 0.025, mat.iron, bx0 + o, wy, z - s * 0.06, Math.PI / 2, 0, 20);
        add(tor(0.3, 0.025, 20), mat.iron, bx0 + o, wy, z + s * 0.055);
        cyl(0.11, 0.17, mat.iron, bx0 + o, wy, z + s * 0.05, Math.PI / 2, 0, 12);
        for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; bolt(mat.brass, bx0 + o + Math.cos(a) * 0.2, wy + Math.sin(a) * 0.2, z + s * 0.058, 'z', 0.022); }
        bev(0.08, 0.26, 0.09, mat.dark, bx0 + o * 1.55, wy, z);
      }
      for (const s of [-1, 1]) {
        bev(0.26, 0.24, 0.15, mat.iron, bx0 + o, wy, ZC + s * 1.03, 0, 0, 0, 0.04);
        cyl(0.065, 0.05, mat.brass, bx0 + o, wy, ZC + s * 1.125, Math.PI / 2, 0, 12);
      }
    }
  }
  bev(1.4, 0.46, 0.85, mat.panel, -6.4, -0.52, ZC + 0.6, 0, 0, 0, 0.06);
  for (let x = -6.9; x <= -5.9; x += 0.14) box(0.05, 0.28, 0.012, mat.dark, x, -0.52, ZC + 1.028);
  bev(1.1, 0.4, 0.8, mat.rust, -4.9, -0.5, ZC + 0.6, 0, 0, 0, 0.05);
  cyl(0.21, 1.5, mat.iron, -3.1, -0.5, ZC + 0.75, 0, Math.PI / 2, 16);
  for (const x of [-3.6, -2.6]) cyl(0.225, 0.07, mat.rust, x, -0.5, ZC + 0.75, 0, Math.PI / 2, 16);
  tube([[-7.6, -0.3, ZC + 0.9], [-5.6, -0.34, ZC + 1.1], [-4, -0.3, ZC + 0.95], [-1.8, -0.36, ZC + 1.05]], 0.028, mat.rust, 20);
  tube([[-7.4, -0.38, ZC + 0.8], [-5, -0.44, ZC + 1.12], [-2.2, -0.28, ZC + 1.12]], 0.016, mat.cloth, 20);
  box(9, 0.3, 1.6, mat.void, -4.4, -0.62, ZC - 0.25);

  occlude(X0 - 0.3, -0.5, ZC - HW, FX + 0.5, 3.25, ZC + HW);
  decals.shadow(0, LEN + 2.4, 3.4, MID, -0.985, ZC, { flat: true });
  return carLight;
}
