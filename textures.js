// خامات مرسومة برمجيًا على Canvas (بدون أي ملفات صور)
import * as THREE from './three.module.min.js';

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export function canvasTexture(w, h, draw, repeat = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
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

// بلاط / طوب. كل خامة تغطي مترين × مترين
function tiles(base, grout, cw, ch, offset) {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = grout; g.fillRect(0, 0, w, h);
    for (let r = 0; r * ch < h; r++) {
      const shift = offset && r % 2 ? cw / 2 : 0;
      for (let x = -shift; x < w; x += cw) {
        const l = (rnd() - 0.5) * 9;
        g.fillStyle = `hsl(${base[0]},${base[1]}%,${base[2] + l}%)`;
        g.fillRect(x + 2, r * ch + 2, cw - 3, ch - 3);
      }
    }
    grime(g, w, h, 1500, 0.4);
  }, true);
}

export function makeTextures() {
  return {
    wall: tiles([75, 9, 46], '#282a24', 32, 21.333, true),
    dado: tiles([165, 24, 25], '#131a18', 32, 32, false),
    floor: tiles([30, 8, 32], '#181512', 64, 64, false),
    concrete: tiles([40, 4, 34], '#3a3732', 128, 128, true),
    ceiling: tiles([40, 6, 25], '#1c1a17', 128, 64, false),
    metal: tiles([200, 8, 30], '#222629', 128, 256, false),
    wood: canvasTexture(128, 128, (g, w, h) => {
      g.fillStyle = '#4a3220'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        g.fillStyle = `rgba(${rnd() < 0.5 ? '20,10,4' : '150,110,70'},0.25)`;
        g.fillRect(0, rnd() * h, w, 1 + rnd() * 2);
      }
      grime(g, w, h, 300, 0.4);
    }, true),
  };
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
