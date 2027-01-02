// كل الخامات مولَّدة برمجيًا (لا ملفات صور ولا تراخيص خارجية)
// لكل سطح: لون + خريطة نتوءات (Normal) + خريطة خشونة، محسوبة من نفس خريطة الارتفاع
import * as THREE from './three.module.min.js';

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export function canvasTexture(w, h, draw, repeat = false, color = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* ---------- ضجيج متكرر بلا حواف ---------- */
const N = 256;
function makeNoise() {
  const out = new Float32Array(N * N);
  let amp = 0.5, total = 0;
  for (let cells = 4; cells <= 64; cells *= 2, amp *= 0.6) {
    const lat = Float32Array.from({ length: cells * cells }, rnd);
    total += amp;
    for (let y = 0; y < N; y++) {
      const fy = (y * cells) / N, y0 = fy | 0, y1 = (y0 + 1) % cells;
      let ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < N; x++) {
        const fx = (x * cells) / N, x0 = fx | 0, x1 = (x0 + 1) % cells;
        let tx = fx - x0; tx = tx * tx * (3 - 2 * tx);
        const a = lat[y0 * cells + x0], b = lat[y0 * cells + x1], c = lat[y1 * cells + x0], d = lat[y1 * cells + x1];
        out[y * N + x] += amp * (a + (b - a) * tx + (c - a + (a - b + d - c) * tx) * ty);
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}
let NA, NB, NC;
const at = (n, u, v) => n[(((v * N) | 0) & 255) * N + (((u * N) | 0) & 255)];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const mix = (p, rgb, t) => { p.r += (rgb[0] - p.r) * t; p.g += (rgb[1] - p.g) * t; p.b += (rgb[2] - p.b) * t; };
const shade = (p, k) => { p.r *= k; p.g *= k; p.b *= k; };
const paint = (p, rgb, h, rough) => { p.r = rgb[0]; p.g = rgb[1]; p.b = rgb[2]; p.h = h; p.rough = rough; };

/* ---------- وصف كل سطح. الإحداثيات 0..1 تغطي مترين × مترين ---------- */
const crackLine = (u, v) => at(NB, u * 2 + 0.3, v * 2) - 0.5;
function crack(p, u, v) {
  const gate = at(NC, u + 0.4, v + 0.7);
  if (gate > 0.6 && Math.abs(crackLine(u, v)) < 0.007) { shade(p, 0.45); p.h -= 0.35; p.rough = 0.95; }
}
// بلاط مزجّج قديم: فواصل، حواف مشطوفة، قطع مكسورة تكشف الملاط، وسيلان ماء
function tiled(p, u, v, { cols, rows, offset, base, grout, vary = 18, chips = 0.75, glaze = 0.32 }) {
  const row = Math.floor(v * rows), cu = u * cols + (offset && row % 2 ? 0.5 : 0), col = Math.floor(cu);
  const fx = cu - col, fy = v * rows - row;
  const d = Math.min(Math.min(fx, 1 - fx) / cols, Math.min(fy, 1 - fy) / rows);
  const id = hash(col % cols, row), fine = at(NB, u * 4, v * 4), broad = at(NA, u, v);
  if (d < 0.0042) paint(p, grout, 0.15 + fine * 0.1, 0.97);
  else {
    paint(p, base, Math.min(1, (d - 0.0042) / 0.006) * 0.35 + 0.5, glaze + fine * 0.15);
    shade(p, 1 + ((id - 0.5) * vary) / 100 + (fine - 0.5) * 0.12);
    const broken = at(NC, u * 3, v * 3) + (id > 0.93 ? 0.1 : 0);
    if (broken > chips && d < 0.022) { mix(p, [118, 104, 88], 0.92); p.h = 0.25 + fine * 0.25; p.rough = 0.95; }
    crack(p, u, v);
  }
  const dirt = smooth(0.5, 0.8, broad);
  mix(p, [52, 42, 28], dirt * 0.42); p.rough += dirt * 0.4;
  const drip = smooth(0.58, 0.8, at(NC, u * 9, v * 0.6)) * smooth(0.35, 0.65, at(NA, u * 2 + 0.5, v * 0.5));
  mix(p, [52, 34, 18], drip * 0.38);
}
const SURFACES = {
  wall: { size: 512, bump: 2.6, px: (p, u, v) => tiled(p, u, v, { cols: 8, rows: 16, offset: true, base: [164, 158, 128], grout: [66, 60, 48] }) },
  dado: { size: 256, bump: 2.4, px: (p, u, v) => tiled(p, u, v, { cols: 10, rows: 10, base: [52, 96, 82], grout: [24, 30, 26], vary: 28, glaze: 0.24 }) },
  floor: { size: 512, bump: 2.2, px: (p, u, v) => {
    tiled(p, u, v, { cols: 4, rows: 4, base: [118, 104, 90], grout: [40, 34, 28], vary: 30, chips: 0.76, glaze: 0.5 });
    const speck = at(NB, u * 11, v * 11); if (speck > 0.6) shade(p, 1.18); else if (speck < 0.38) shade(p, 0.82);
    p.rough -= smooth(0.5, 0.7, at(NA, u + 0.3, v + 0.1)) * 0.2;        // ممرات أقدام مصقولة
  } },
  concrete: { size: 256, bump: 2.4, px: (p, u, v) => {
    const broad = at(NA, u, v), fine = at(NB, u * 5, v * 5);
    paint(p, [122, 118, 108], 0.6 + (fine - 0.5) * 0.25, 0.9);
    shade(p, 0.78 + broad * 0.45 + (fine - 0.5) * 0.18);
    if (at(NB, u * 13, v * 13) > 0.69) { shade(p, 0.55); p.h -= 0.25; }            // مسام
    const oil = smooth(0.6, 0.72, at(NC, u * 2, v * 2)); mix(p, [34, 29, 22], oil * 0.7); p.rough -= oil * 0.35;
    if (Math.min(u, 1 - u, v, 1 - v) < 0.005) { shade(p, 0.35); p.h = 0.1; }       // فاصل صب
    crack(p, u, v);
  } },
  // أرضية صالة التذاكر: بلاط كبير بلونين متعاقبين، أبلاه المشي
  checker: { size: 512, bump: 1.8, px: (p, u, v) => {
    const cu = u * 4, cv = v * 4, col = Math.floor(cu), row = Math.floor(cv), fx = cu - col, fy = cv - row;
    const d = Math.min(fx, 1 - fx, fy, 1 - fy) / 4, fine = at(NB, u * 6, v * 6), dark = (col + row) % 2;
    if (d < 0.003) paint(p, [46, 40, 32], 0.15, 0.97);
    else {
      paint(p, dark ? [60, 63, 56] : [124, 112, 92], 0.6, 0.42 + fine * 0.15);
      shade(p, 0.9 + hash(col, row) * 0.2 + (at(NB, u * 14, v * 14) - 0.5) * 0.35);
      crack(p, u, v);
    }
    const dirt = smooth(0.4, 0.72, at(NA, u, v)); mix(p, [54, 44, 30], dirt * 0.65); p.rough += dirt * 0.45;
    const scuff = smooth(0.55, 0.75, at(NC, u * 5, v * 5)); mix(p, [86, 74, 56], scuff * 0.4);
  } },
  // رخام سطح الشباك
  marble: { size: 256, bump: 0.6, px: (p, u, v) => {
    const vein = Math.abs(Math.sin((u * 3 + v + at(NA, u * 2, v * 2) * 3.5) * Math.PI * 2));
    paint(p, [176, 170, 156], 0.6, 0.22 + at(NB, u * 5, v * 5) * 0.15);
    mix(p, [84, 78, 70], (1 - smooth(0, 0.18, vein)) * 0.75);
    mix(p, [70, 56, 36], smooth(0.55, 0.75, at(NC, u, v)) * 0.45);
  } },
  // طلاء قديم على صاج العربة: أملس، باهت، متقشر في بقع قليلة (يُلوَّن من الخامة)
  paint: { size: 256, bump: 1.2, px: (p, u, v) => {
    const fine = at(NB, u * 6, v * 6), chip = at(NA, u * 4 + 0.2, v * 4) + (fine - 0.5) * 0.4;
    paint(p, [214, 214, 206], 0.6, 0.42 + fine * 0.1);
    shade(p, 0.86 + at(NC, u, v) * 0.22 + (fine - 0.5) * 0.08);
    mix(p, [150, 128, 104], smooth(0.5, 0.75, at(NC, u * 8, v * 0.5)) * 0.35);     // سيلان رأسي
    if (chip > 0.765) paint(p, chip > 0.79 ? [128, 78, 46] : [176, 150, 124], 0.35 + fine * 0.2, 0.88);
  } },
  plaster: { size: 256, bump: 2, px: (p, u, v) => {
    const fine = at(NB, u * 4, v * 4), peel = at(NA, u * 2, v * 2) + (fine - 0.5) * 0.28;
    if (peel > 0.63) paint(p, [102, 93, 79], 0.3 + fine * 0.2, 0.98);               // دهان متقشر
    else paint(p, [128, 124, 110], peel > 0.605 ? 0.85 : 0.62, 0.88);
    shade(p, 0.88 + fine * 0.24);
    const damp = smooth(0.55, 0.72, at(NC, u, v)); mix(p, [70, 50, 28], damp * 0.55);
    crack(p, u, v);
  } },
  metal: { size: 256, bump: 1.6, px: (p, u, v) => {
    const fine = at(NB, u * 6, v * 6), wear = at(NA, u * 3, v * 3) + (fine - 0.5) * 0.35;
    paint(p, [188, 192, 188], 0.6 + (fine - 0.5) * 0.06, 0.52);                   // دهان (يُلوَّن من الخامة)
    shade(p, 0.84 + at(NC, u, v) * 0.32);
    if (wear > 0.65) { paint(p, wear > 0.7 ? [104, 66, 42] : [140, 112, 88], 0.4 + fine * 0.2, 0.85); }
    else if (at(NC, u * 14, v * 1.2) > 0.73 && fine > 0.5) { shade(p, 1.25); p.rough = 0.35; }   // خدوش
    const run = smooth(0.6, 0.78, at(NC, u * 11, v * 0.7)); mix(p, [92, 54, 28], run * 0.28);
  } },
  rust: { size: 256, bump: 2, px: (p, u, v) => {
    const a = at(NA, u * 3, v * 3), fine = at(NB, u * 7, v * 7);
    paint(p, [92, 60, 42], 0.5 + (fine - 0.5) * 0.5, 0.85);
    mix(p, [148, 78, 32], smooth(0.5, 0.68, a)); mix(p, [50, 40, 36], smooth(0.52, 0.34, a));
    shade(p, 0.75 + fine * 0.5);
  } },
  wood: { size: 256, bump: 2.2, px: (p, u, v) => {
    const plank = Math.floor(v * 8), fy = v * 8 - plank, id = hash(plank, 3);
    const end = (u + id) % 1, warp = at(NA, u + id, v * 3) * 5;
    const ring = Math.abs(Math.sin((fy * 2.5 + warp + id * 7) * Math.PI)), fine = at(NB, u * 2, v * 24);
    paint(p, [112, 76, 46], 0.6 + (fine - 0.5) * 0.25, 0.68 + (1 - ring) * 0.2);
    shade(p, 0.72 + ring * 0.22 + (id - 0.5) * 0.3 + (fine - 0.5) * 0.35);
    const worn = smooth(0.52, 0.72, at(NC, u * 2, v * 2)); mix(p, [128, 112, 90], worn * 0.45);
    if (fy < 0.03 || fy > 0.97 || end < 0.006) { shade(p, 0.25); p.h = 0.1; p.rough = 1; }
    const nx = (end - 0.035) * 8, ny = fy - 0.5;
    if (nx * nx + ny * ny < 0.006) { paint(p, [58, 54, 50], 0.9, 0.45); }
  } },
};

function build({ px, bump }, size, full) {
  const height = new Float32Array(size * size), rough = new Uint8ClampedArray(size * size);
  const p = { r: 0, g: 0, b: 0, h: 0, rough: 0 };
  const map = canvasTexture(size, size, (g) => {
    const img = g.createImageData(size, size), d = img.data;
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
      px(p, x / size, y / size);
      d[i * 4] = p.r; d[i * 4 + 1] = p.g; d[i * 4 + 2] = p.b; d[i * 4 + 3] = 255;
      height[i] = p.h; rough[i] = p.rough * 255;
    }
    g.putImageData(img, 0, 0);
  }, true);
  if (!full) return { map };
  const data = (fill) => canvasTexture(size, size, (g) => {
    const img = g.createImageData(size, size), d = img.data;
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) { fill(d, i * 4, x, y, i); d[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
  }, true, false);
  const H = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  const k = (bump * size) / 256;
  const normalMap = data((d, o, x, y) => {
    const nx = (H(x - 1, y) - H(x + 1, y)) * k, ny = (H(x, y + 1) - H(x, y - 1)) * k, len = Math.hypot(nx, ny, 1);
    d[o] = (nx / len) * 127 + 128; d[o + 1] = (ny / len) * 127 + 128; d[o + 2] = (1 / len) * 127 + 128;
  });
  const roughnessMap = data((d, o, x, y, i) => { d[o] = d[o + 1] = d[o + 2] = rough[i]; });
  return { map, normalMap, roughnessMap };
}

/** full=false للأجهزة الضعيفة: أحجام أصغر وبدون Normal/Roughness */
export function makeSurfaces(full) {
  seed = 7; NA = makeNoise(); NB = makeNoise(); NC = makeNoise();
  const out = {};
  for (const [name, def] of Object.entries(SURFACES)) out[name] = build(def, full ? def.size : def.size / 2, full);
  return out;
}

/* ---------- أطلس البقع والظلال المخبوزة (8 خلايا) ---------- */
export function decalAtlas() {
  return canvasTexture(512, 256, (g) => {
    g.clearRect(0, 0, 512, 256);
    const cell = (i, draw) => {
      g.save(); g.translate((i % 4) * 128, Math.floor(i / 4) * 128);
      g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); draw(); g.restore();
    };
    const blob = (x, y, r, color, a) => {
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, `rgba(${color},${a})`); grd.addColorStop(1, `rgba(${color},0)`);
      g.fillStyle = grd; g.fillRect(x - r, y - r, r * 2, r * 2);
    };
    cell(0, () => { blob(64, 64, 62, '0,0,0', 0.85); });                                   // ظل تلامس
    cell(1, () => {                                                                           // ظل زاوية
      const grd = g.createLinearGradient(0, 0, 0, 128);
      grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,0.75)');
      g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    });
    cell(2, () => {                                                                           // سيلان ماء
      for (let i = 0; i < 26; i++) {
        const x = 20 + rnd() * 88, len = 30 + rnd() * 95, grd = g.createLinearGradient(0, 0, 0, len);
        grd.addColorStop(0, 'rgba(34,22,8,0.55)'); grd.addColorStop(1, 'rgba(34,22,8,0)');
        g.fillStyle = grd; g.fillRect(x, 0, 1 + rnd() * 6, len);
      }
      blob(64, 0, 55, '30,20,8', 0.6);
    });
    cell(3, () => {                                                                           // شقوق
      g.strokeStyle = 'rgba(8,6,4,0.9)';
      const branch = (x, y, a, w) => {
        for (let i = 0; i < 9 && w > 0.4; i++) {
          const nx = x + Math.cos(a) * 9, ny = y + Math.sin(a) * 9;
          g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
          x = nx; y = ny; a += (rnd() - 0.5) * 1.2; w *= 0.86;
          if (rnd() < 0.18) branch(x, y, a + (rnd() < 0.5 ? 1 : -1), w * 0.7);
        }
      };
      branch(64, 64, -1.9, 3); branch(64, 64, 1.1, 3);
    });
    cell(4, () => {                                                                           // ملاط مكشوف وطوب
      const ragged = (scale) => {
        g.beginPath();
        for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283, r = (34 + Math.sin(i * 1.7) * 7 + rnd() * 13) * scale; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r * 0.72); }
        g.closePath();
      };
      ragged(1.12); g.fillStyle = 'rgba(112,102,84,0.85)'; g.fill();                          // حافة ملاط
      g.save(); ragged(0.86); g.clip();
      g.fillStyle = '#3f382f'; g.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y += 10) for (let x = (y / 10) % 2 ? -11 : 0; x < 128; x += 22) {
        g.fillStyle = `rgb(${76 + rnd() * 26},${54 + rnd() * 16},${42 + rnd() * 10})`; g.fillRect(x + 1, y + 1, 20, 8);
      }
      g.restore();
    });
    cell(5, () => { for (let i = 0; i < 30; i++) blob(30 + rnd() * 68, 30 + rnd() * 68, 8 + rnd() * 24, '96,48,16', 0.28); });  // صدأ
    cell(6, () => { for (let i = 0; i < 40; i++) blob(24 + rnd() * 80, 24 + rnd() * 80, 6 + rnd() * 22, '22,17,10', 0.3); });   // وسخ
    cell(7, () => {                                                                           // ملصق ممزق بلا نص
      g.beginPath(); g.moveTo(24, 10); g.lineTo(106, 14); g.lineTo(102, 74);
      for (let x = 102; x > 22; x -= 9) g.lineTo(x, 70 + rnd() * 48);
      g.closePath(); g.fillStyle = '#9a8c6a'; g.fill();
      g.fillStyle = 'rgba(60,40,20,0.55)'; for (let y = 24; y < 68; y += 9) g.fillRect(34, y, 30 + rnd() * 32, 3);
      for (let i = 0; i < 14; i++) blob(28 + rnd() * 72, 16 + rnd() * 70, 5 + rnd() * 14, '50,30,10', 0.4);
    });
  });
}

/** هالة ناعمة للمصابيح ولمعة الأشياء القابلة للأخذ */
export function haloTexture() {
  return canvasTexture(64, 64, (g) => {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  });
}

function grime(g, w, h, n, alpha) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${rnd() < 0.8 ? '8,6,4' : '190,180,160'},${rnd() * alpha})`;
    const s = 1 + rnd() * 3; g.fillRect(rnd() * w, rnd() * h, s, s);
  }
  for (let i = 0; i < 7; i++) {
    const x = rnd() * w, y = rnd() * h, r = 12 + rnd() * 40;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(20,14,8,0.35)'); grd.addColorStop(1, 'rgba(20,14,8,0)');
    g.fillStyle = grd; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

/** لافتة/ملصق بنص عربي */
export function sign(lines, { w = 512, h = 128, bg = '#16262b', fg = '#d9d2b8', size = 56, border = true } = {}) {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    if (border) { g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    g.font = `bold ${size}px sans-serif`;
    lines.forEach((t, i) => g.fillText(t, w / 2, (h * (i + 0.5)) / lines.length, w - 30));
    grime(g, w, h, 500, 0.3);
  });
}

/** مخطط التغذية الكهربائية: دليل اللغز البيئي */
export function powerDiagram() {
  return canvasTexture(512, 384, (g, w, h) => {
    g.fillStyle = '#cfc4a3'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#20180f'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    g.font = 'bold 30px sans-serif'; g.fillText('تسلسل إعادة التغذية', w / 2, 34);
    g.font = 'bold 22px sans-serif'; g.fillText('مع مسير المسافر', w / 2, 70);
    const node = (x, y, name, n) => {
      g.strokeStyle = '#20180f'; g.lineWidth = 4; g.strokeRect(x - 52, y - 30, 104, 60);
      g.font = 'bold 24px sans-serif'; g.fillText(name, x, y);
      g.font = 'bold 26px sans-serif'; g.fillText(n, x, y - 50);
    };
    const arrow = (from, to, y) => {
      g.lineWidth = 5; g.beginPath(); g.moveTo(from, y); g.lineTo(to, y); g.lineTo(to + 10, y - 8);
      g.moveTo(to, y); g.lineTo(to + 10, y + 8); g.stroke();
    };
    node(442, 172, 'المدخل', '١'); node(318, 172, 'الممر', '٢'); node(194, 172, 'الإشارات', '٣'); node(70, 172, 'الرصيف', '٤');
    arrow(390, 372, 172); arrow(266, 248, 172); arrow(142, 124, 172);
    g.strokeStyle = '#8c1f17'; g.lineWidth = 4; g.strokeRect(204, 250, 104, 60);
    g.fillStyle = '#8c1f17'; g.font = 'bold 24px sans-serif'; g.fillText('النفق', 256, 280);
    g.beginPath(); g.moveTo(196, 244); g.lineTo(316, 316); g.moveTo(316, 244); g.lineTo(196, 316); g.stroke();
    g.fillText('لا تُغذِّه', 256, 344);
    grime(g, w, h, 700, 0.25);
  });
}
