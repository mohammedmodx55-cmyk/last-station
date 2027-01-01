import * as THREE from './three.module.min.js';
import { buildWorld, BREAKERS } from './world.js';
import { createControls, collides } from './player.js';
import { createInteractor } from './interact.js';
import { createPowerPuzzle } from './puzzle.js';
import { DOCS, THOUGHTS, OBJECTIVES } from './story.js';
import { audio } from './audio.js';
import { loadGame, saveGame, clearGame, freshState, loadSettings, saveSettings } from './save.js';

const $ = (id) => document.getElementById(id);
const EYE = 1.62, SPEED = 2.6;
const settings = loadSettings();
const QUALITY = { low: { ratio: 0.7, shadows: false }, medium: { ratio: 1, shadows: false }, high: { ratio: 1.75, shadows: true } };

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
scene.fog = new THREE.FogExp2(0x070a0d, 0.042);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 45);
camera.rotation.order = 'YXZ';
scene.add(camera);

const world = buildWorld(scene);
const flashlight = new THREE.SpotLight(0xfff0cc, 0, 16, 0.5, 0.55, 1.1);
flashlight.position.set(0.18, -0.15, 0);
flashlight.target.position.set(0, 0, -5);
flashlight.shadow.mapSize.set(512, 512);
camera.add(flashlight, flashlight.target);

const controls = createControls({ canvas, stick: $('stick'), knob: $('knob') });
const findTarget = createInteractor(camera, world.interactables, world.statics);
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
  endHorn: () => audio.play('horn', { x: -9, z: -24 }),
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
  scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  resize();
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 82 : 68;
  camera.updateProjectionMatrix();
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
  $('objective').textContent = OBJECTIVES.find(([test]) => test(flags()))[1];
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
  world.cabinetDoor.rotation.y = f.cabinet ? 1.9 : 0;
  world.cabinet.userData.label = f.cabinet ? 'الخزانة مفتوحة' : 'فتح خزانة الصيانة';
  // صندوق التقاط الخزانة يُعطَّل بعد فتحها حتى يصل الشعاع إلى المصهر
  world.cabinet.children[0].visible = !f.cabinet;
  world.cabinet.children[0].raycast = f.cabinet ? () => {} : THREE.Mesh.prototype.raycast;
  world.slotFuse.visible = !!f.fusePlaced;
  for (const b of BREAKERS) world.breakers[b.id].lever.position.y = puzzle.isUp(b.id) ? 0.12 : -0.12;
  world.mainArm.scale.y = f.power ? -1 : 1;
  world.panelLamp.color.setHex(f.power ? 0x33ff66 : f.fusePlaced ? 0xaa6a00 : 0x330000);
  if (f.power) {
    world.board.material.map = world.boardOn;
    world.poster.material.map = world.posterTex('٧');
    world.doors.platform.group.userData.label = 'فتح باب الرصيف';
  }
  for (const [key, door] of [['controlOpen', world.doors.control], ['platformOpen', world.doors.platform]]) {
    door.target = f[key] ? 1 : 0;
    door.col.on = !f[key];
    if (f[key]) door.group.userData.label = 'الباب مفتوح';
  }
  audio.setPowerHum(!!f.power);
  refreshHud();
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
  torch() { setFlag('torch'); lightOn = true; audio.play('pickup'); say('torch'); refreshHud(); later(5, 'torchBang'); },
  exit() { audio.play('locked', { x: 0, z: 9.7 }); say('exit'); },
  clock() { say(flags().power ? 'clockAfter' : 'clock'); },
  poster() { audio.play('paper'); say(flags().power ? 'posterChanged' : 'poster'); },
  controlDoor() {
    if (flags().controlOpen) return;
    audio.play('door', { x: 2, z: -7 }); setFlag('controlOpen'); setFlag('controlSeen');
  },
  cabinet() { if (!flags().cabinet) { audio.play('door', { x: -1.7, z: -11 }); setFlag('cabinet'); } },
  fuse() {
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
      audio.play('trip', { x: 4.5, z: -9.6 }); world.flicker = 1; syncWorld(); return say('trip');
    }
    setFlag('power'); audio.play('power'); world.flicker = 1.8;
    later(2.4, 'powerClick');
  },
  platformDoor() {
    if (flags().platformOpen) return;
    if (!flags().power) { audio.play('locked', { x: 0, z: -16 }); return say('platformLocked'); }
    audio.play('door', { x: 0, z: -16 }); setFlag('platformOpen');
  },
  callbox() { say(flags().power ? 'callboxAfter' : 'callbox'); if (flags().power) audio.play('horn', { x: 9, z: -24 }); },
};

function interact() {
  if (mode !== 'play' || !target) return;
  const id = target.userData.id;
  if (id.startsWith('breaker:')) {
    if (flags().power) return;
    puzzle.toggle(id.slice(8)); audio.play('click'); syncWorld();
    state.breakers = puzzle.order; persist();
    return;
  }
  actions[id]?.();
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
    audio.play('rumble', { x: -9, z: -24 });
    later(3, 'endHorn');
    later(3.5, 'endShake');
    later(8, 'endThought');
    later(13, 'endCard');
  }
}

/* ---------- حلقة اللعبة ---------- */
function updateLights(dt) {
  const f = flags(), L = world.lamps;
  world.flicker = Math.max(0, (world.flicker || 0) - dt);
  for (const [name, l] of Object.entries(L)) {
    let v = f.power ? l.on : l.off;
    if (!f.power && name === 'corridorB') v = f.evBulb ? 0 : l.off;
    if (!f.power && name === 'corridorA') v *= Math.sin(elapsed * 2.1) * Math.sin(elapsed * 5.7) > 0.55 ? 0.2 : 1;
    if (world.flicker > 0 && Math.random() < 0.45) v *= 0.08;
    l.light.intensity = v;
    l.bulb.material.color.copy(l.color).multiplyScalar(v > 0.6 ? 1 : 0.08);
  }
  flashlight.intensity = lightOn ? 17 : 0;
}

function update(dt) {
  elapsed += dt;
  const sens = 0.0052 * settings.sensitivity;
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

  for (const d of Object.values(world.doors)) {
    d.t += Math.sign(d.target - d.t) * Math.min(Math.abs(d.target - d.t), dt * 1.2);
    d.group.position[d.axis] = d.closed + (d.open - d.closed) * d.t;
  }
  if (world.shake > 0) {
    world.shake -= dt;
    p.y += (Math.random() - 0.5) * 0.035;
  }
  runPending(dt);

  triggers();
  audio.setListener(p.x, p.y, p.z, camera.rotation.y);
  if ((dripTimer -= dt) < 0) { dripTimer = 4 + Math.random() * 9; audio.ambientTick(p); }
  if ((saveTimer += dt) > 3) { saveTimer = 0; persist(); }
  if ((targetTimer += dt) > 0.1) {
    targetTimer = 0;
    target = findTarget();
    $('prompt').textContent = target ? target.userData.label : '';
    $('use').disabled = !target;
    $('crosshair').classList.toggle('active', !!target);
  }
}

let last = performance.now(), frames = 0, fpsTime = 0;
function loop(now) {
  const raw = (now - last) / 1000;
  const dt = Math.min(0.05, raw);
  last = now;
  const playing = mode === 'play';
  if (playing) update(dt);
  else if (!needsDraw) return;   // القوائم والمستندات: الصورة الأخيرة تبقى ظاهرة
  needsDraw = false;
  updateLights(mode === 'play' ? dt : 0);
  renderer.render(scene, camera);
  if (!playing) return;
  frames++; fpsTime += raw;
  if (fpsTime > 1) { $('fps').textContent = `${Math.round(frames / fpsTime)} fps`; frames = 0; fpsTime = 0; }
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
  syncWorld();
  for (const d of Object.values(world.doors)) { d.t = d.target; d.group.position[d.axis] = d.closed + (d.open - d.closed) * d.t; }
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
press('light', () => { if (mode === 'play' && flags().torch) { lightOn = !lightOn; audio.play('click'); refreshHud(); } });
addEventListener('keydown', (e) => {
  if (e.code === 'KeyE') interact();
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
  window.__game = { camera, world, renderer, puzzle, collides, get state() { return state; }, get mode() { return mode; }, get target() { return target?.userData.id ?? null; }, get light() { return lightOn; }, audio };
}
