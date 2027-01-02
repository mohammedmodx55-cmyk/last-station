// صالة المدخل والتذاكر: البوابة، مكتب التذاكر، طوابير الشبابيك، منطقة الانتظار
// الحدود: x من -9 إلى 9، z من 0 إلى 12، الارتفاع 5.4. واجهة مكتب التذاكر عند x = 6
import * as THREE from './three.module.min.js';

export function buildHall(k) {
  const { mat, box, bev, cyl, rod, tube, bolt, lathe, add, solid, occlude, shadowBlob, item, part, bake, bx, tor, cg, plane, sign, canvasTexture, halo, scene, decals, column, ibeam, bench, suitcase, rnd } = k;

  /* ---------- الهيكل: أعمدة وجسور وأكتاف جدارية ونوافذ علوية ---------- */
  for (const x of [-3.4, 3.4]) for (const z of [3.2, 8.8]) {
    column(x, z, 5.3);
    for (const s of [-1, 1]) tube([[x + s * 0.18, 4.3, z], [x + s * 0.34, 4.9, z], [x + s * 0.95, 5.16, z]], 0.035, mat.iron, 10);
    solid(x - 0.26, z - 0.26, x + 0.26, z + 0.26); occlude(x - 0.22, 0, z - 0.22, x + 0.22, 5.3, z + 0.22);
  }
  for (const z of [3.2, 8.8]) ibeam(18, 0, 5.26, z);
  for (const x of [-3.4, 3.4]) ibeam(12, x, 5.32, 6, Math.PI / 2);

  const pilaster = (x, z, axis) => {
    const [w, d] = axis === 'x' ? [0.5, 0.16] : [0.16, 0.5];
    bev(w, 4.2, d, mat.stone, x, 3.25, z, 0, 0, 0, 0.04);
    bev(w + 0.14, 0.18, d + 0.1, mat.stone, x, 5.22, z, 0, 0, 0, 0.04);
  };
  for (const z of [1.2, 4.4, 7.6, 10.8]) pilaster(-8.94, z, 'z');
  for (const z of [1.2, 10.8]) pilaster(8.94, z, 'z');      // ما بينهما خلف مكتب التذاكر
  for (const x of [-7.4, -4.4, 4.4, 7.4]) pilaster(x, 11.94, 'x');

  // نوافذ علوية معقودة يظهر خلفها ليل خافت (خامة ثابتة، بلا ضوء حقيقي)
  const night = new THREE.MeshBasicMaterial({ color: 0x121d2b });
  function arched(x, y, z, ry) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const P = (lx, ly, lz) => [x + c * lx + s * lz, y + ly, z - s * lx + c * lz];
    add(new THREE.PlaneGeometry(1.3, 0.9), night, ...P(0, 0, 0.012), 0, ry);
    add(new THREE.CircleGeometry(0.65, 14, 0, Math.PI), night, ...P(0, 0.45, 0.012), 0, ry);
    add(tor(0.68, 0.06, 20, Math.PI), mat.stone, ...P(0, 0.45, 0.03), 0, ry);
    for (const lx of [-0.68, 0, 0.68]) bev(0.07, lx ? 0.96 : 1.55, 0.06, mat.iron, ...P(lx, lx ? 0 : 0.3, 0.035), ry);
    for (const ly of [-0.15, 0.45]) bev(1.4, 0.05, 0.05, mat.iron, ...P(0, ly, 0.035), ry);
    bev(1.6, 0.12, 0.18, mat.stone, ...P(0, -0.52, 0.06), ry);
  }
  for (const z of [2.8, 6, 9.2]) arched(-9, 3.6, z, Math.PI / 2);
  for (const z of [2.8, 10.4]) arched(9, 3.6, z, -Math.PI / 2);
  for (const x of [-5.9, 5.9]) arched(x, 3.6, 12, Math.PI);

  /* ---------- البوابة الخارجية المغلقة بالسلاسل، داخل قوس حجري ---------- */
  const GZ = 11.82;
  for (let i = -8; i <= 8; i++) {
    cyl(0.03, 3.15, mat.iron, i * 0.2, 1.6, GZ, 0, 0, 7);
    cyl(0.001, 0.14, mat.rust, i * 0.2, 3.25, GZ, 0, 0, 7, 0.045);
  }
  for (const y of [0.15, 1.05, 2.95]) { bev(3.5, 0.09, 0.09, mat.iron, 0, y, GZ); for (let i = -8; i <= 8; i++) bolt(mat.rust, i * 0.2, y, GZ - 0.055, 'z', 0.02); }
  for (const s of [-1.98, 1.98]) {
    bev(0.42, 3.45, 0.3, mat.stone, s, 1.72, 11.86, 0, 0, 0, 0.04);
    bev(0.54, 0.24, 0.38, mat.stone, s, 3.55, 11.83, 0, 0, 0, 0.04); bev(0.54, 0.32, 0.38, mat.stone, s, 0.16, 11.83, 0, 0, 0, 0.04);
  }
  add(tor(1.98, 0.14, 28, Math.PI), mat.stone, 0, 3.65, 11.9);
  const gate = item('exit', 'فحص البوابة', 0, 1.3, GZ - 0.12, [3.4, 2, 0.3]);
  for (let i = 0; i < 13; i++) part(gate, tor(0.07, 0.016, 10), mat.rust, -0.48 + i * 0.08, 0.02 - Math.sin((i / 12) * Math.PI) * 0.17, 0.02, i % 2 ? 1.35 : 0, 0, 0);
  part(gate, bx(0.16, 0.2, 0.07, 0.025), mat.brass, 0, -0.3, 0.02);
  part(gate, tor(0.052, 0.014, 10, Math.PI), mat.iron, 0, -0.2, 0.02);
  bake(gate);
  bev(3.6, 0.92, 0.07, mat.woodDark, 0, 4.25, 11.93);
  plane(sign(['المحطة المركزية']), 3.4, 0.78, 0, 4.25, 11.89, Math.PI);

  /* ---------- مكتب التذاكر ---------- */
  const F = 6, Z1 = 2, Z2 = 9, WIN = [3.7, 7.3];   // الواجهة، بداية ونهاية المكتب، مراكز الشباكين
  const wallX = (y1, y2, z1, z2, m, t = 0.2) => box(t, y2 - y1, z2 - z1, m, F + 0.05, (y1 + y2) / 2, (z1 + z2) / 2);
  // قاعدة حجرية وسفل خشبي بحشوات
  bev(0.3, 0.2, Z2 - Z1 + 0.06, mat.stone, F + 0.02, 0.1, (Z1 + Z2) / 2, 0, 0, 0, 0.02);
  wallX(0.2, 1.08, Z1, Z2, mat.woodDark);
  for (let z = Z1 + 0.18; z <= Z2 - 0.15; z += 0.664) bev(0.04, 0.88, 0.07, mat.wood, F - 0.065, 0.64, z);
  for (const y of [0.28, 1.0]) bev(0.045, 0.08, Z2 - Z1, mat.wood, F - 0.068, y, (Z1 + Z2) / 2);
  // الأكتاف بين الشبابيك والجزء العلوي
  for (const [a, b] of [[Z1, WIN[0] - 0.75], [WIN[0] + 0.75, WIN[1] - 0.75], [WIN[1] + 0.75, Z2]]) {
    wallX(1.08, 2.5, a, b, mat.woodDark);
    for (const z of [a + 0.09, b - 0.09]) bev(0.08, 1.42, 0.12, mat.wood, F - 0.06, 1.79, z);
  }
  wallX(2.5, 3.0, Z1, Z2, mat.woodDark);
  bev(0.42, 0.14, Z2 - Z1 + 0.16, mat.wood, F - 0.04, 3.06, (Z1 + Z2) / 2, 0, 0, 0, 0.035);   // كورنيش
  box(0.16, 0.66, Z2 - Z1, mat.woodDark, F + 0.04, 3.46, (Z1 + Z2) / 2);
  bev(0.36, 0.12, Z2 - Z1 + 0.12, mat.wood, F, 3.85, (Z1 + Z2) / 2, 0, 0, 0, 0.03);
  plane(sign(['التذاكر'], { w: 512, h: 128, size: 84 }), 2.2, 0.55, F - 0.046, 3.46, (Z1 + Z2) / 2, -Math.PI / 2);
  for (const z of [Z1 + 0.35, (Z1 + Z2) / 2 - 1.5, (Z1 + Z2) / 2 + 1.5, Z2 - 0.35]) {          // كوابيل تحت الكورنيش
    tube([[F - 0.06, 2.62, z], [F - 0.14, 2.86, z], [F - 0.22, 2.99, z]], 0.028, mat.iron, 8);
  }

  WIN.forEach((z, i) => {
    // الرخام البارز وتحته كابولان
    bev(0.55, 0.07, 1.72, mat.marble, F - 0.16, 1.11, z, 0, 0, 0, 0.018);
    for (const s of [-0.7, 0.7]) tube([[F - 0.06, 0.78, z + s], [F - 0.16, 0.98, z + s], [F - 0.36, 1.07, z + s]], 0.022, mat.brass, 8);
    // الزجاج: تبقى تحته فتحة لتبادل النقود والتذاكر
    box(0.012, 1.18, 1.5, mat.pane, F, 1.88, z);
    for (const s of [-0.53, 0.53]) bev(0.05, 0.14, 0.44, mat.woodDark, F, 1.22, z + s);
    bev(0.06, 0.05, 1.5, mat.brass, F - 0.01, 1.31, z); bev(0.07, 0.07, 1.56, mat.brass, F - 0.01, 2.49, z);
    for (const s of [-0.76, -0.27, 0.27, 0.76]) bev(0.05, 1.36, 0.045, mat.brass, F - 0.012, 1.82, z + s);
    add(tor(0.115, 0.018, 18), mat.brass, F - 0.025, 1.66, z, 0, Math.PI / 2);                   // فتحة الكلام
    for (let o = -0.075; o <= 0.08; o += 0.037) bev(0.012, 0.18, 0.009, mat.brass, F - 0.025, 1.66, z + o, 0, 0, 0, 0.002);
    // صينية النقود
    box(0.3, 0.012, 0.36, mat.brass, F - 0.17, 1.152, z);
    for (const s of [-0.18, 0.18]) bev(0.3, 0.035, 0.02, mat.brass, F - 0.17, 1.162, z + s);
    bev(0.02, 0.035, 0.36, mat.brass, F - 0.32, 1.162, z);
    bev(0.14, 0.004, 0.09, mat.paper, F - 0.19, 1.162, z + 0.05, 0.4);
    // قوس خشبي ورقم الشباك
    const arch = new THREE.TorusGeometry(0.78, 0.045, 6, 20, Math.PI); arch.scale(1, 0.28, 1);
    add(arch, mat.wood, F - 0.08, 2.5, z, 0, -Math.PI / 2);
    plane(sign([i ? 'شباك ٢' : 'شباك ١'], { w: 256, h: 72, size: 42 }), 0.72, 0.2, F - 0.072, 2.83, z, -Math.PI / 2);
    // داخل المكتب: لمبة مكتب خافتة خلف الزجاج
    lathe([[0.07, 0], [0.05, 0.02], [0.012, 0.03], [0.012, 0.3], [0, 0.3]], mat.brass, F + 0.5, 0.98, z + 0.45, 10);
    add(cg(0.05, 0.08, 10, 0.11), mat.train, F + 0.46, 1.3, z + 0.45, 0, 0, 0.35);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: 0xffb968, transparent: true, depthWrite: false, opacity: 0.55, blending: THREE.AdditiveBlending }));
    glow.position.set(F + 0.43, 1.24, z + 0.45); glow.scale.set(0.5, 0.5, 1); glow.raycast = () => {}; scene.add(glow);
  });
  // لوحة مواعيد باهتة بين الشباكين
  bev(0.05, 1.32, 1.7, mat.brass, F - 0.04, 1.82, 5.5);
  plane(canvasTexture(384, 288, (g, w, h) => {
    g.fillStyle = '#17211f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#d6cfb4'; g.textAlign = 'center'; g.direction = 'rtl'; g.font = 'bold 34px sans-serif'; g.fillText('مواعيد الرحلات', w / 2, 44);
    g.strokeStyle = 'rgba(214,207,180,0.5)'; g.lineWidth = 2;
    for (let y = 66; y < h - 10; y += 30) {
      g.beginPath(); g.moveTo(20, y); g.lineTo(w - 20, y); g.stroke();
      g.fillStyle = 'rgba(214,207,180,0.35)';
      for (const [x, len] of [[250, 100], [140, 70], [40, 55]]) g.fillRect(x + ((y * 7) % 13), y + 11, len - ((y * 3) % 29), 7);
    }
  }), 1.6, 1.22, F - 0.068, 1.82, 5.5, -Math.PI / 2);

  // الجانبان والسقف، وباب الموظفين المغلق
  for (const z of [Z1, Z2]) {
    box(2.95, 3.0, 0.16, mat.woodDark, F + 1.525, 1.5, z);
    bev(3.05, 0.14, 0.3, mat.wood, F + 1.5, 3.06, z, 0, 0, 0, 0.03);
    bev(3.02, 0.2, 0.24, mat.stone, F + 1.5, 0.1, z);
  }
  box(3, 0.1, Z2 - Z1, mat.woodDark, F + 1.5, 3.08, (Z1 + Z2) / 2);
  bev(1.06, 2.3, 0.05, mat.wood, F + 1.5, 1.15, Z2 + 0.1);
  for (const y of [0.62, 1.62]) { bev(0.72, 0.7, 0.025, mat.woodDark, F + 1.5, y, Z2 + 0.125); bev(0.56, 0.54, 0.018, mat.wood, F + 1.5, y, Z2 + 0.14); }
  for (const s of [-0.6, 0.6]) bev(0.1, 2.42, 0.08, mat.iron, F + 1.5 + s, 1.21, Z2 + 0.11);
  bev(1.3, 0.1, 0.09, mat.iron, F + 1.5, 2.41, Z2 + 0.11);
  add(cg(0.032, 0.06, 10), mat.brass, F + 1.12, 1.08, Z2 + 0.16, Math.PI / 2);
  plane(sign(['للموظفين فقط'], { w: 320, h: 80, size: 40 }), 0.8, 0.2, F + 1.5, 2.66, Z2 + 0.095);
  // أثاث الموظف: طاولة خلف الشباكين، كرسيان، خزانة تذاكر على الجدار الخلفي
  bev(0.7, 0.06, 6.4, mat.wood, F + 0.52, 0.95, 5.5);
  for (const z of [2.5, 4.6, 6.4, 8.5]) bev(0.6, 0.9, 0.06, mat.woodDark, F + 0.52, 0.47, z);
  for (const z of WIN) {
    cyl(0.17, 0.05, mat.leather2, F + 1.25, 0.62, z - 0.2, 0, 0, 14); cyl(0.025, 0.6, mat.iron, F + 1.25, 0.3, z - 0.2);
    cyl(0.18, 0.025, mat.iron, F + 1.25, 0.02, z - 0.2, 0, 0, 14);
    bev(0.2, 0.05, 0.28, mat.leather, F + 0.5, 1.01, z - 0.45, 0.25);
  }
  box(0.04, 3, Z2 - Z1 - 0.2, mat.woodDark, 8.96, 1.5, 5.5);
  bev(0.3, 1.5, 3.8, mat.woodDark, 8.82, 1.75, 5.5);
  for (let y = 1.12; y <= 2.4; y += 0.25) {
    bev(0.04, 0.025, 3.7, mat.wood, 8.66, y - 0.1, 5.5);
    for (let z = 3.75; z <= 7.3; z += 0.22) if (rnd() > 0.3) box(0.02, 0.13, 0.15, mat.paper, 8.66, y, z);
  }
  solid(F - 0.44, Z1 - 0.1, 9, Z2 + 0.16);
  occlude(F - 0.08, 0, Z1, 9, 3.9, Z2);
  decals.shadow(1, Z2 - Z1, 0.6, F - 0.42, 0.007, (Z1 + Z2) / 2, { flat: true, ry: Math.PI / 2 });

  // حواجز الطابور: أعمدة نحاسية وقضبان تفصل صف كل شباك
  for (const z of [2.25, 5.5, 8.75]) {
    for (const x of [4.35, 4.95, 5.5]) {
      lathe([[0, 0], [0.11, 0], [0.1, 0.03], [0.035, 0.07], [0.028, 0.92], [0.048, 0.96], [0.03, 1.02], [0, 1.03]], mat.brass, x, 0, z, 10);
    }
    for (const y of [0.55, 0.9]) rod([4.35, y, z], [5.5, y, z], 0.016, mat.brass, 6);
    solid(4.28, z - 0.07, 5.57, z + 0.07);
    decals.shadow(0, 1.6, 0.35, 4.92, 0.008, z, { flat: true });
  }

  /* ---------- فاصل فحص التذاكر عند مدخل الممر ---------- */
  for (const s of [-1, 1]) {
    const x = s * 1.72;
    bev(0.34, 0.98, 0.78, mat.panel, x, 0.49, 0.66, 0, 0, 0, 0.05);
    bev(0.4, 0.07, 0.86, mat.brass, x, 1.01, 0.66, 0, 0, 0, 0.02);
    bev(0.02, 0.5, 0.5, mat.iron, x - s * 0.17, 0.5, 0.66);
    add(cg(0.06, 0.08, 12), mat.iron, x - s * 0.2, 0.82, 0.66, 0, 0, Math.PI / 2);
    for (const [dy, dz] of [[0.32, -0.12], [0.32, 0.12], [-0.06, 0]]) rod([x - s * 0.22, 0.82, 0.66], [x - s * 0.34, 0.82 + dy, 0.66 + dz], 0.018, mat.brass, 6);
    solid(x - 0.2, 0.25, x + 0.2, 1.08);
    shadowBlob(0.8, 1.2, x, 0.66);
  }

  /* ---------- منطقة الانتظار (الغرب) ---------- */
  for (const z of [3.5, 8.3]) { bench(-6.75, z, -Math.PI / 2); bench(-6.15, z, Math.PI / 2, z > 5); }
  bench(-2.1, 6.4, Math.PI / 2);   // المقعد الذي تُرك عليه المصباح

  // الساعة المتوقفة
  const clock = item('clock', 'فحص الساعة', -8.72, 2.35, 6, [0.3, 1.8, 1.2]);
  plane(canvasTexture(256, 256, (g) => {
    g.fillStyle = '#d6ccae'; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill();
    g.strokeStyle = '#1b150e'; g.lineWidth = 10; g.stroke();
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.beginPath(); g.moveTo(128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92); g.lineTo(128 + Math.sin(a) * 110, 128 - Math.cos(a) * 110); g.stroke(); }
    g.beginPath(); g.moveTo(128, 128); g.lineTo(66, 152); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(150, 36); g.stroke();
    g.strokeStyle = 'rgba(40,40,40,0.5)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(60, 40); g.lineTo(120, 95); g.lineTo(108, 150); g.lineTo(190, 215); g.stroke();
  }), 0.9, 0.9, -0.05, 0.25, 0, Math.PI / 2, true, clock, { alphaTest: 0.5 });
  part(clock, tor(0.46, 0.05, 28), mat.brass, -0.05, 0.25, 0, 0, Math.PI / 2, 0);
  part(clock, cg(0.47, 0.08, 28), mat.woodDark, -0.11, 0.25, 0, 0, 0, Math.PI / 2);
  part(clock, bx(0.1, 0.5, 0.28, 0.02), mat.woodDark, -0.12, -0.42, 0);
  bake(clock);
  tube([[-9, 3.3, 6], [-8.82, 3.2, 6], [-8.84, 3.06, 6]], 0.03, mat.iron, 8);

  // عربة أمتعة وحقائب متروكة
  bev(0.7, 0.07, 1.35, mat.wood, -8.45, 0.36, 1.5);
  for (const z of [0.95, 2.05]) for (const x of [-8.72, -8.18]) add(tor(0.13, 0.03, 12), mat.iron, x, 0.16, z, 0, Math.PI / 2);
  tube([[-8.75, 0.38, 2.17], [-8.75, 1.05, 2.27], [-8.15, 1.05, 2.27], [-8.15, 0.38, 2.17]], 0.022, mat.iron, 20);
  suitcase(-8.45, 0.57, 1.25, 1.62, 0.6, 0.35, 0.42, mat.leather2); suitcase(-8.46, 0.86, 1.27, 1.45, 0.45, 0.22, 0.34, mat.leather);
  suitcase(-8.48, 0.55, 1.85, 1.5, 0.45, 0.31, 0.3, mat.leather);
  solid(-9, 0.7, -8, 2.35); shadowBlob(1.3, 2, -8.45, 1.5);
  suitcase(-8.5, 0.23, 10.7, 0.4, 0.7, 0.45, 0.3, mat.leather); suitcase(-8.4, 0.63, 10.75, 0.2, 0.55, 0.35, 0.25, mat.leather2);
  suitcase(-7.8, 0.3, 11.5, -0.3, 0.4, 0.6, 0.22, mat.leather);
  solid(-9, 10.3, -7.5, 12); shadowBlob(1.8, 1.8, -8.3, 10.9);
  // قبعة على المقعد ومظلة مسنودة
  lathe([[0.17, 0], [0.16, 0.012], [0.1, 0.015], [0.092, 0.1], [0.07, 0.125], [0, 0.118]], mat.cloth, -6.12, 0.5, 4.05, 16);
  rod([-8.9, 0.05, 7.9], [-8.97, 0.95, 7.75], 0.012, mat.iron, 5);
  add(cg(0.012, 0.6, 8, 0.055), mat.cloth, -8.932, 0.44, 7.835, 0.165, 0, -0.075);
  tube([[-8.97, 0.95, 7.75], [-8.97, 1.03, 7.74], [-8.93, 1.04, 7.69], [-8.91, 0.98, 7.68]], 0.014, mat.woodDark, 10);
  // سلتا مهملات ولوحة إرشادية
  for (const [x, z] of [[-4.2, 11.4], [3.9, 11.4]]) {
    lathe([[0, 0], [0.2, 0], [0.24, 0.72], [0.27, 0.76], [0.23, 0.78], [0, 0.74]], mat.iron, x, 0, z, 14);
    solid(x - 0.25, z - 0.25, x + 0.25, z + 0.25); shadowBlob(0.8, 0.8, x, z);
  }
  bev(0.06, 0.62, 2.1, mat.woodDark, -8.94, 2.35, 9.6);
  plane(sign(['قاعة الانتظار'], { w: 384, h: 96, size: 48 }), 1.9, 0.48, -8.9, 2.35, 9.6, Math.PI / 2);

  /* ---------- المصباح اليدوي على المقعد ---------- */
  const torch = item('torch', 'التقاط المصباح', -2.1, 0.55, 6.4, [0.6, 0.5, 0.6]);
  const torchBody = new THREE.Group(); torchBody.position.set(0, 0.02, 0); torchBody.rotation.y = -0.5; torch.add(torchBody);
  part(torchBody, cg(0.042, 0.24, 14), mat.iron, 0.02, 0, 0, 0, 0, Math.PI / 2);
  part(torchBody, cg(0.072, 0.08, 16, 0.045), mat.brass, -0.135, 0, 0, 0, 0, Math.PI / 2);
  for (const x of [0.02, 0.08, 0.14]) part(torchBody, tor(0.043, 0.005), mat.brass, x, 0, 0, 0, Math.PI / 2, 0);
  bake(torchBody);
  part(torchBody, new THREE.CircleGeometry(0.062, 16), new THREE.MeshBasicMaterial({ color: 0xffe9a8 }), -0.176, 0, 0, 0, -Math.PI / 2, 0);
  k.glint(torch, -0.1, 0.06, 0.05, 0.3);

  return { torch };
}
