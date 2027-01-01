// الحركة، التصادم، وأزرار اللمس
const RADIUS = 0.3;

export function collides(colliders, x, z) {
  return colliders.some((c) => {
    if (!c.on) return false;
    const dx = x - Math.max(c.x1, Math.min(x, c.x2));
    const dz = z - Math.max(c.z1, Math.min(z, c.z2));
    return dx * dx + dz * dz < RADIUS * RADIUS;
  });
}

export function createControls({ canvas, stick, knob }) {
  const move = { x: 0, y: 0 };
  const look = { dx: 0, dy: 0 };
  const keys = new Set();
  let stickId = null, lookId = null, lx = 0, ly = 0;

  function moveStick(e) {
    const r = stick.getBoundingClientRect(), max = r.width / 2 - 14;
    let x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(x, y);
    if (len > max) { x *= max / len; y *= max / len; }
    knob.style.transform = `translate(${x}px,${y}px)`;
    move.x = x / max; move.y = y / max;
  }
  const capture = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ } };
  stick.addEventListener('pointerdown', (e) => { if (stickId !== null) return; stickId = e.pointerId; capture(stick, e); moveStick(e); e.preventDefault(); });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) moveStick(e); });
  canvas.addEventListener('pointerdown', (e) => { if (lookId !== null) return; lookId = e.pointerId; capture(canvas, e); lx = e.clientX; ly = e.clientY; e.preventDefault(); });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId) return;
    look.dx += e.clientX - lx; look.dy += e.clientY - ly; lx = e.clientX; ly = e.clientY;
  });
  function release(e) {
    if (e.pointerId === stickId) { stickId = null; move.x = move.y = 0; knob.style.transform = ''; }
    if (e.pointerId === lookId) lookId = null;
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stick.addEventListener(type, release); canvas.addEventListener(type, release);
  }
  addEventListener('keydown', (e) => keys.add(e.code));
  addEventListener('keyup', (e) => keys.delete(e.code));

  return {
    look,
    read() {
      const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
      return {
        x: move.x + k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'),
        y: move.y + k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp'),
      };
    },
    reset() { stickId = lookId = null; move.x = move.y = look.dx = look.dy = 0; keys.clear(); knob.style.transform = ''; },
  };
}
