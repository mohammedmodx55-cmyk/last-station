import * as THREE from './three.module.min.js';
import { buildWorld, BREAKERS } from './world.js';
import { createControls, collides } from './player.js';
import { createInteractor, createHighlighter } from './interact.js';
import { createFlashlightRig } from './flashlight.js';
import { canvasTexture } from './textures.js';
import { createPowerPuzzle } from './puzzle.js';
import { DOCS, THOUGHTS, OBJECTIVES } from './story.js';
import { audio } from './audio.js';
import { loadGame, saveGame, clearGame, freshState, loadSettings, saveSettings } from './save.js';

const $ = (id) => document.getElementById(id);
const EYE = 1.62, SPEED = 2.6;
const settings = loadSettings();
// lamps: عدد المصابيح المحسوبة لكل بكسل (الأقرب للاعب)
const QUALITY = {
  low: { ratio: 0.7, shadows: false, pbr: false, normals: false, lamps: 3 },     // أرخص إضاءة، بلا غبار ولا برك
  medium: { ratio: 1, shadows: false, pbr: false, normals: true, lamps: 4 },     // إضافة نتوءات الأسطح
  high: { ratio: 1.5, shadows: true, pbr: true, normals: true, lamps: 5 },       // PBR كامل وظلال المصباح
};
const canvas = $('view');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (err) {
  $('loading').textContent = 'متصفحك لا يدعم WebGL. جرّب أحدث إصدار من Chrome.';
  throw err;
}
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070a);
scene.fog = new THREE.FogExp2(0x070a0d, 0.03);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 45);
camera.rotation.order = 'YXZ';
scene.add(camera);

const world = buildWorld(scene, { fullTextures: settings.quality !== 'low' });
const flashlight = new THREE.SpotLight(0xfff0cc, 0, 18, 0.52, 0.7, 1.15);
flashlight.shadow.mapSize.set(1024, 1024);
flashlight.shadow.bias = -0.0008;
flashlight.shadow.camera.near = 0.25;
camera.add(flashlight, flashlight.target);
const rig = createFlashlightRig(camera, flashlight);
for (const d of Object.values(world.doors)) d.group.traverse((o) => { if (o.isMesh && o.material.visible) o.castShadow = true; });

// حلقات خافتة داخل حزمة الضوء (جودة عالية فقط لأنها تتطلب تفعيل الظلال)
const beamPattern = canvasTexture(256, 256, (g) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, v] of [[0, 255], [0.22, 235], [0.3, 170], [0.55, 150], [0.66, 200], [0.74, 130], [1, 70]]) grd.addColorStop(at, `rgb(${v},${v},${v * 0.94 | 0})`);
  g.fillStyle = grd; g.beginPath(); g.arc(128, 128, 128, 0, 7); g.fill();
});

// خريطة بيئة صغيرة تولَّد مرة واحدة لتعطي المعادن انعكاسًا
function buildEnvironment() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial({ color: 0x15191e, side: THREE.BackSide })));
  for (const [color, x, y, z, w, h] of [[0xffd9a0, -2, 4.9, 0, 2, 2], [0x8fb4ff, 4.9, 1, -2, 1, 3], [0x5a4632, 0, -4.9, 0, 8, 8]]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    panel.position.set(x, y, z); panel.lookAt(0, 0, 0); room.add(panel);
  }
  const target = pmrem.fromScene(room, 0.04);
  pmrem.dispose();
  return target.texture;
}
let environment = null;

const controls = createControls({ canvas, stick: $('stick'), knob: $('knob') });
const findTarget = createInteractor(camera, world.interactables, world.occluders);
const highlighter = createHighlighter();
const puzzle = createPowerPuzzle();

let state = loadGame() || freshState();
let mode = 'menu';           // menu | play | pause | doc
let target = null, lightOn = false, elapsed = 0, stepDist = 0, saveTimer = 0, targetTimer = 0, dripTimer = 6;
let needsDraw = true;        // خارج اللعب لا نرسم إلا عند حدوث تغيير
const flags = () => state.flags;

/* ---------- الأحداث المؤجلة ----------
   لكل حدث معرّف ثابت، ووقته المتبقي محفوظ في state.pending (يتوقف العد خارج اللعب). */
const EVENTS = {
  wake: () => say('wake'),
  torchBang: () => audio.play('bang', { x: 0, y: 1, z: -20 }),
  fuseBang: () => { audio.play('bang', { x: 0, y: 2, z: -16.5 }); world.shake = 0.5; },
  powerClick: () => { audio.play('click', { x: 0, z: -16 }); say('power'); },
  bulbPop: () => { audio.play('pop', world.lamps.corridorB.pos); world.flicker = 0.7; },
  endHorn: () => audio.play('horn', { x: -15, z: -25 }),
  endShake: () => { world.shake = 3; world.flicker = 3; },
  endThought: () => say('done'),
  endCard: () => { flags().endingShown = true; setMode('doc', 'ending'); },
};
function later(sec, id) { state.pending[id] = sec; persist(); }
function runPending(dt) {
  const due = Object.keys(state.pending).filter((id) => (state.pending[id] -= dt) <= 0);
  for (const id of due) {
    delete state.pending[id];
    if (Object.hasOwn(EVENTS, id)) EVENTS[id]();
    persist();               // يُحفظ فورًا حتى لا يتكرر بعد إعادة التحميل
  }
}

/* ---------- الإعدادات ---------- */
function applyQuality() {
  const q = QUALITY[settings.quality] || QUALITY.medium;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.ratio));
  renderer.shadowMap.enabled = q.shadows;
  flashlight.castShadow = q.shadows;
  flashlight.map = q.shadows ? beamPattern : null;
  // تبديل خامات الأسطح بين PBR والبديل الرخيص
  highlighter.clear(); target = null;
  for (const [pbr, cheap] of world.pairs) cheap.normalMap = q.normals ? pbr.normalMap ?? null : null;
  const swap = new Map(world.pairs.map(([pbr, cheap]) => (q.pbr ? [cheap, pbr] : [pbr, cheap])));
  scene.traverse((o) => {
    if (swap.has(o.material)) o.material = swap.get(o.material);
    if (o.material) o.material.needsUpdate = true;
  });
  if (q.pbr) environment ??= buildEnvironment();
  scene.environment = q.pbr ? environment : null;
  scene.environmentIntensity = 0.55;
  world.hemi.intensity = q.pbr ? 0.5 : 0.8;
  world.dust.visible = world.water.visible = q.normals;
  world.grime.visible = q.normals;
  world.ballast.count = q.normals ? 760 : 380;          // نصف الحصى في الجودة المنخفضة
  resize();
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 82 : 68;
  camera.updateProjectionMatrix();
  rig.layout();
  needsDraw = true;         // تغيير الحجم يمسح اللوحة
}
addEventListener('resize', resize);

/* ---------- الواجهة ---------- */
let thoughtTimer;
function say(key) {
  $('thought').textContent = THOUGHTS[key];
  $('thought').classList.add('show');
  clearTimeout(thoughtTimer);
  thoughtTimer = setTimeout(() => $('thought').classList.remove('show'), 4200);
}
function refreshHud() {
  const goal = OBJECTIVES.find(([test]) => test(flags()))[1];
  if ($('objective').textContent !== goal) {
    $('objective').textContent = goal;
    $('objective').animate?.([{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'ease-out' });
  }
  $('light').disabled = !flags().torch;
  $('light').classList.toggle('on', lightOn);
  $('inventory').textContent = flags().fuse && !flags().fusePlaced ? 'معك: مصهر' : '';
}
function screen(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  $('hud').hidden = id !== null;
}
function setMode(next, screenId = null) {
  mode = next;
  needsDraw = true;
  controls.reset();
  screen(screenId);
  if (next === 'play') audio.resume(); else if (next === 'pause') audio.suspend();
}
let docReturn = 'play';
function openDoc(key, then) {
  $('docTitle').textContent = DOCS[key].title;
  $('docBody').textContent = DOCS[key].body;
  docReturn = then || (() => setMode('play'));
  setMode('doc', 'doc');
}

/* ---------- حالة العالم (تُطبَّق عند التحميل وبعد كل حدث) ---------- */
function syncWorld() {
  const f = flags();
  world.torch.visible = !f.torch;
  world.fuse.visible = !!f.cabinet && !f.fuse;
  world.cabinet.visible = true;
  world.cabinet.userData.label = f.cabinet ? 'الخزانة مفتوحة' : 'فتح خزانة الصيانة';
  world.cabinet.userData.done = !!f.cabinet;
  world.cabinetDoor.traverse((o) => { if (o.isMesh) o.raycast = f.cabinet ? () => {} : THREE.Mesh.prototype.raycast; });
  // صندوق التقاط الخزانة يُعطَّل بعد فتحها حتى يصل الشعاع إلى المصهر
  world.cabinet.children[0].visible = !f.cabinet;
  world.cabinet.children[0].raycast = f.cabinet ? () => {} : THREE.Mesh.prototype.raycast;
  world.slotFuse.visible = !!f.fusePlaced;
  for (const b of BREAKERS) world.breakers[b.id].group.userData.done = !!f.power;
  world.main.userData.done = !!f.power;
  if (f.power) {
    world.board.material.map = world.boardOn;
    world.poster.material.map = world.posterTex('٧');
    world.doors.platform.group.userData.label = 'فتح باب الرصيف';
  }
  for (const [key, door] of [['controlOpen', world.doors.control], ['platformOpen', world.doors.platform]]) {
    door.target = f[key] ? 1 : 0;
    door.col.on = !f[key];
    door.group.userData.label = f[key] ? 'الباب مفتوح' : door.group.userData.label;
    door.group.userData.done = !!f[key];
  }
  rig.set(!!f.torch, lightOn);
  audio.setPowerHum(!!f.power);
  refreshHud();
}

/** حركات الأذرع والأبواب. dt كبير = الانتقال فورًا (عند التحميل) */
function animate(dt) {
  const f = flags(), k = Math.min(1, dt * 14);
  const ease = (obj, key, to, speed = k) => { obj[key] += (to - obj[key]) * speed; };
  for (const b of BREAKERS) ease(world.breakers[b.id].lever.position, 'y', puzzle.isUp(b.id) ? 0.13 : -0.13);
  ease(world.mainArm.rotation, 'x', f.power ? -2.4 : 0, Math.min(1, dt * 7));
  ease(world.cabinetDoor.rotation, 'y', f.cabinet ? 1.9 : 0, Math.min(1, dt * 5));
  ease(world.slotFuse.position, 'z', f.fusePlaced ? -0.005 : 0.14, Math.min(1, dt * 8));
  for (const needle of world.needles) ease(needle.rotation, 'z', f.power ? -0.7 : 2.2, Math.min(1, dt * 1.6));
  for (const d of Object.values(world.doors)) {
    d.t += Math.sign(d.target - d.t) * Math.min(Math.abs(d.target - d.t), dt * 1.2);
    d.jiggle = Math.max(0, (d.jiggle || 0) - dt);
    const s = d.t * d.t * (3 - 2 * d.t);
    d.group.position[d.axis] = d.closed + (d.open - d.closed) * s + Math.sin(d.jiggle * 70) * 0.035 * d.jiggle;
  }
  const hidden = world.doors.platform.t === 0 && camera.position.z > -15.9;
  for (const m of world.beyondDoor) m.visible = !hidden;
  world.trip = Math.max(0, (world.trip || 0) - dt);
  if (world.trip > 0) world.panelLamp.color.setHex(Math.sin(world.trip * 30) > 0 ? 0xff2a1a : 0x200000);
  else world.panelLamp.color.setHex(f.power ? 0x33ff66 : f.fusePlaced ? 0xaa6a00 : 0x330000);
}

function persist() {
  state.pos = { x: +camera.position.x.toFixed(2), z: +camera.position.z.toFixed(2) };
  state.yaw = +camera.rotation.y.toFixed(3);
  state.pitch = +camera.rotation.x.toFixed(3);
  saveGame(state);
}
function setFlag(name) { flags()[name] = true; syncWorld(); persist(); }

/* ---------- التفاعل ---------- */
const actions = {
  torch() {
    if (flags().torch) return;
    lightOn = true; setFlag('torch'); audio.play('pickup'); say('torch'); later(5, 'torchBang');
  },
  exit() { audio.play('locked', { x: 0, z: 11.7 }); say('exit'); },
  clock() { say(flags().power ? 'clockAfter' : 'clock'); },
  poster() { audio.play('paper'); say(flags().power ? 'posterChanged' : 'poster'); },
  controlDoor() {
    if (flags().controlOpen) return;
    audio.play('door', { x: 2, z: -7 }); setFlag('controlOpen'); setFlag('controlSeen');
  },
  cabinet() { if (!flags().cabinet) { audio.play('door', { x: -1.7, z: -11 }); setFlag('cabinet'); } },
  fuse() {
    if (flags().fuse) return;
    audio.play('pickup'); setFlag('fuse'); say('fuse');
    later(3.5, 'fuseBang');
  },
  fuseSlot() {
    const f = flags();
    if (f.fusePlaced) return say('slotFull');
    if (!f.fuse) return say('slotEmpty');
    audio.play('click'); setFlag('fusePlaced'); say('slotPlaced');
  },
  note() { audio.play('paper'); openDoc('note'); },
  diagram() { audio.play('paper'); openDoc('diagram'); },
  mainLever() {
    if (flags().power) return;
    audio.play('click');
    const result = puzzle.pull(!!flags().fusePlaced);
    if (result === 'nofuse') return say('nofuse');
    if (result === 'trip') {
      state.breakers = []; persist();
      audio.play('trip', { x: 4.5, z: -9.6 }); world.flicker = 1; world.trip = 0.9; syncWorld(); return say('trip');
    }
    setFlag('power'); audio.play('power'); world.flicker = 1.8;
    later(2.4, 'powerClick');
  },
  platformDoor() {
    if (flags().platformOpen) return;
    if (!flags().power) { world.doors.platform.jiggle = 0.45; audio.play('locked', { x: 0, z: -16 }); return say('platformLocked'); }
    audio.play('door', { x: 0, z: -16 }); setFlag('platformOpen');
  },
  callbox() { say(flags().power ? 'callboxAfter' : 'callbox'); if (flags().power) audio.play('horn', { x: 15, z: -25 }); },
};

/** يحدّث الهدف والنص والإبراز معًا */
function refreshTarget() {
  const next = findTarget();
  const done = !!next?.userData.done;
  if (next !== target) highlighter.set(done ? null : next);
  else if (done) highlighter.clear();
  target = next;
  $('prompt').textContent = target ? target.userData.label : '';
  $('prompt').classList.toggle('show', !!target);
  $('prompt').classList.toggle('done', done);
  $('use').disabled = !target || done;
  $('crosshair').classList.toggle('active', !!target && !done);
}

function interact() {
  if (mode !== 'play' || !target || target.userData.done) return;
  const now = performance.now();
  if (now - (target.userData.usedAt || 0) < 350) return;     // ضغطة مزدوجة لا تكرر الحدث
  target.userData.usedAt = now;
  try { navigator.vibrate?.(12); } catch { /* غير مدعوم */ }
  $('crosshair').animate?.([{ transform: 'scale(1.9)' }, { transform: 'scale(1)' }], { duration: 220 });
  const id = target.userData.id;
  if (id.startsWith('breaker:')) {
    puzzle.toggle(id.slice(8)); audio.play('click');
    state.breakers = puzzle.order; persist();
  } else actions[id]?.();
  highlighter.clear(); target = null;
  if (mode === 'play') refreshTarget();
}

/* ---------- أحداث تعتمد على المكان (كل حدث مرة واحدة) ---------- */
function triggers() {
  const { x, z } = camera.position, f = flags();
  if (!f.evBulb && f.torch && z < -2.5 && x < 2) {
    setFlag('evBulb');
    later(0.6, 'bulbPop');
  }
  if (!f.ending && f.power && z < -18.3) {
    setFlag('ending');
    audio.play('rumble', { x: -15, z: -25 });
    later(3, 'endHorn');
    later(3.5, 'endShake');
    later(8, 'endThought');
    later(13, 'endCard');
  }
}

/* ---------- حلقة اللعبة ---------- */
/** يبقي عددًا ثابتًا من المصابيح فعّالًا (فلا يُعاد بناء الـ shader)، مع تلاشٍ ناعم عند التبديل */
function lampWeights() {
  const count = (QUALITY[settings.quality] || QUALITY.medium).lamps, p = camera.position;
  const ranked = Object.entries(world.lamps)
    .map(([name, l]) => [name, Math.hypot(p.x - l.pos.x, p.z - l.pos.z) / l.light.distance])
    .sort((a, b) => a[1] - b[1]);
  const limit = ranked[count]?.[1] ?? Infinity;
  return Object.fromEntries(ranked.map(([name, s], i) => [name, i < count ? Math.min(1, (limit - s) / 0.2) : null]));
}

function updateLights(dt) {
  const f = flags(), L = world.lamps, weights = lampWeights();
  world.flicker = Math.max(0, (world.flicker || 0) - dt);
  for (const [name, l] of Object.entries(L)) {
    let v = f.power ? l.on : l.off;
    if (!f.power && name === 'corridorB') v = f.evBulb ? 0 : l.off;
    if (!f.power && name === 'corridorA') v *= Math.sin(elapsed * 2.1) * Math.sin(elapsed * 5.7) > 0.55 ? 0.2 : 1;
    if (world.flicker > 0 && Math.random() < 0.45) v *= 0.08;
    else v *= 0.965 + 0.035 * Math.sin(elapsed * 11 + l.pos.z);    // تذبذب خفيف
    l.light.visible = weights[name] !== null;
    l.light.intensity = v * (weights[name] ?? 0);
    l.bulb.material.color.copy(l.color).multiplyScalar(v > 0.6 ? 1 : 0.08);
    l.glow.material.opacity = Math.min(0.55, v / 22);
  }
  const pulse = 0.22 + 0.16 * Math.sin(elapsed * 2.6);
  for (const g of world.glints) g.material.opacity = pulse;
  world.dust.material.opacity = lightOn ? 0.34 : 0.14;
}

function update(dt) {
  elapsed += dt;
  const sens = 0.0052 * settings.sensitivity;
  const lookX = controls.look.dx, lookY = controls.look.dy;
  camera.rotation.y -= controls.look.dx * sens;
  camera.rotation.x = Math.max(-1.35, Math.min(1.35, camera.rotation.x - controls.look.dy * sens));
  controls.look.dx = controls.look.dy = 0;

  const m = controls.read();
  const len = Math.max(1, Math.hypot(m.x, m.y));
  const sin = Math.sin(camera.rotation.y), cos = Math.cos(camera.rotation.y);
  const vx = (m.x * cos + m.y * sin) / len * SPEED * dt;
  const vz = (m.y * cos - m.x * sin) / len * SPEED * dt;
  const p = camera.position;
  const ox = p.x, oz = p.z;
  if (!collides(world.colliders, p.x + vx, p.z)) p.x += vx;
  if (!collides(world.colliders, p.x, p.z + vz)) p.z += vz;
  stepDist += Math.hypot(p.x - ox, p.z - oz);
  if (stepDist > 0.75) { stepDist = 0; audio.play('step'); }
  p.y = EYE + Math.sin(stepDist / 0.75 * Math.PI) * 0.035;

  animate(dt);
  rig.update(dt, (stepDist / 0.75) * Math.PI, lookX, lookY);
  if (world.dust.visible) world.driftDust(dt, p);
  if (world.shake > 0) {
    world.shake -= dt;
    p.y += (Math.random() - 0.5) * 0.035;
  }
  runPending(dt);

  triggers();
  audio.setListener(p.x, p.y, p.z, camera.rotation.y);
  if ((dripTimer -= dt) < 0) { dripTimer = 4 + Math.random() * 9; audio.ambientTick(p); }
  if ((saveTimer += dt) > 3) { saveTimer = 0; persist(); }
  if ((targetTimer += dt) > 0.1) { targetTimer = 0; refreshTarget(); }
}

let last = performance.now(), frames = 0, fpsTime = 0, slowSeconds = 0;
function loop(now) {
  const raw = (now - last) / 1000;
  const dt = Math.min(0.1, raw);   // السرعة صحيحة حتى 10 إطارات؛ الخطوة (26 سم) أقل من سمك أي حاجز
  last = now;
  const playing = mode === 'play';
  if (playing) update(dt);
  else if (!needsDraw) return;   // القوائم والمستندات: الصورة الأخيرة تبقى ظاهرة
  needsDraw = false;
  updateLights(mode === 'play' ? dt : 0);
  renderer.render(scene, camera);
  if (!playing) return;
  frames++; fpsTime += raw;
  if (fpsTime > 1) {
    const fps = frames / fpsTime;
    $('fps').textContent = `${Math.round(fps)} fps`; frames = 0; fpsTime = 0;
    slowSeconds = fps < 22 && settings.quality !== 'low' ? slowSeconds + 1 : 0;
    if (slowSeconds === 8) {          // مرة واحدة في الجلسة، والقرار يبقى للاعب
      $('notice').classList.add('show');
      setTimeout(() => $('notice').classList.remove('show'), 6000);
    }
  }
}

/* ---------- البداية، الإيقاف، الإعدادات ---------- */
function loadIntoWorld() {
  world.shake = world.flicker = 0; lightOn = !!flags().torch;
  if (flags().power) puzzle.solve();
  else puzzle.restore(state.breakers.filter((id) => BREAKERS.some((b) => b.id === id)));
  // النهاية لها أولوية: إن بدأت ولم تظهر بطاقتها ولا يوجد موعد محفوظ (حفظ قديم) نعيد جدولتها
  if (flags().ending && !flags().endingShown && !('endCard' in state.pending)) state.pending.endCard = 3;
  camera.position.set(state.pos.x, EYE, state.pos.z);
  camera.rotation.set(state.pitch, state.yaw, 0);
  highlighter.clear(); target = null;
  syncWorld();
  for (const d of Object.values(world.doors)) d.t = d.target;
  world.trip = 0;
  animate(1000);
  rig.set(!!flags().torch, lightOn, true);
  unstick();
}
/** موقع محفوظ داخل مجسم (حفظ قديم أو معدَّل): انقله لأقرب نقطة حرة */
function unstick() {
  const p = camera.position;
  if (!collides(world.colliders, p.x, p.z)) return;
  for (let r = 0.1; r <= 1.5; r += 0.1) for (let a = 0; a < 16; a++) {
    const x = p.x + Math.cos(a * Math.PI / 8) * r, z = p.z + Math.sin(a * Math.PI / 8) * r;
    if (!collides(world.colliders, x, z)) { p.x = x; p.z = z; return; }
  }
  const spawn = freshState().pos; p.x = spawn.x; p.z = spawn.z;
}
function start(isNew) {
  audio.init();
  audio.setVolume(settings.volume); audio.setAmbience(settings.ambience);
  if (isNew) { clearGame(); state = freshState(); }
  loadIntoWorld();
  try { document.documentElement.requestFullscreen?.()?.catch(() => {}); } catch { /* ignore */ }
  if (isNew) openDoc('instructions', () => { setMode('play'); later(0.8, 'wake'); });
  else setMode('play');
}
function pause() {
  if (mode !== 'play') return;
  persist();
  setMode('pause', 'pause');
}
function refreshMenu() {
  const has = !!loadGame();
  $('continue').hidden = !has;
  $('new').textContent = has ? 'لعبة جديدة' : 'ابدأ اللعب';
}

$('continue').onclick = () => start(false);
let confirmNew = false;
$('new').onclick = () => {
  if (loadGame() && !confirmNew) { confirmNew = true; $('new').textContent = 'اضغط مجددًا لمسح التقدم'; return; }
  confirmNew = false; start(true);
};
$('docClose').onclick = () => docReturn();
$('pauseBtn').onclick = pause;
$('resume').onclick = () => setMode('play');
$('toMenu').onclick = () => { persist(); confirmNew = false; refreshMenu(); setMode('menu', 'menu'); };
$('keepExploring').onclick = () => setMode('play');
$('endMenu').onclick = () => $('toMenu').onclick();
let settingsFrom = 'menu';
for (const b of document.querySelectorAll('[data-settings]')) b.onclick = () => { settingsFrom = mode === 'pause' ? 'pause' : 'menu'; screen('settings'); };
$('settingsBack').onclick = () => screen(settingsFrom);

// الأزرار تستجيب فور اللمس حتى أثناء تحريك الإصبع الآخر
const press = (id, fn) => $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); fn(); });
press('use', interact);
press('light', () => {
  if (mode !== 'play' || !flags().torch) return;
  lightOn = !lightOn; audio.play('click'); rig.set(true, lightOn); refreshHud();
  try { navigator.vibrate?.(8); } catch { /* غير مدعوم */ }
});
addEventListener('keydown', (e) => {
  if (e.code === 'KeyE' && !e.repeat) interact();
  if (e.code === 'Escape') pause();
});

for (const key of ['volume', 'ambience', 'sensitivity', 'quality']) {
  const el = $(`set-${key}`);
  el.value = settings[key];
  el.oninput = () => {
    settings[key] = key === 'quality' ? el.value : Number(el.value);
    saveSettings(settings);
    if (key === 'quality') applyQuality();
    audio.setVolume(settings.volume); audio.setAmbience(settings.ambience);
  };
}

document.addEventListener('visibilitychange', () => { needsDraw = true; if (document.hidden) { pause(); audio.suspend(); } else if (mode !== 'pause') audio.resume(); });
addEventListener('pagehide', () => { if (mode !== 'menu') persist(); });
addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); persist(); location.reload(); });

applyQuality();
loadIntoWorld();
refreshMenu();
setMode('menu', 'menu');
renderer.setAnimationLoop(loop);

// للاختبار فقط: يُفعَّل بإضافة ?debug إلى الرابط
if (new URLSearchParams(location.search).has('debug')) {
  window.__game = { camera, world, renderer, puzzle, collides, get state() { return state; }, get mode() { return mode; }, get target() { return target?.userData.id ?? null; }, get light() { return lightOn; }, rig, flashlight, scene, refreshTarget, interact, audio };
}
