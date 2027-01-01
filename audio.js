// نظام صوت مولَّد برمجيًا (Web Audio). لا يحتوي أي ملفات أو كلام.
// لاستبدال صوت مؤقت بملف نهائي لاحقًا:  audio.useFile('door', 'door.ogg')
let ctx, master, ambBus, sfxBus, noiseBuf, humGain;
const files = {};
const settings = { volume: 0.8, ambience: 0.7 };

function init() {
  if (ctx) { ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.connect(ctx.destination);
  ambBus = ctx.createGain(); ambBus.connect(master);
  sfxBus = ctx.createGain(); sfxBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  apply();
  startAmbience();
}

function apply() {
  if (!ctx) return;
  master.gain.value = settings.volume;
  ambBus.gain.value = settings.ambience;
}

function noise(dest, { dur, type = 'lowpass', freq = 800, q = 1, gain = 0.3, attack = 0.01, delay = 0, sweep }) {
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(t, Math.random()); src.stop(t + dur + 0.05);
}

function tone(dest, { dur, freq, end, type = 'sine', gain = 0.2, attack = 0.005, delay = 0 }) {
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (end) o.frequency.exponentialRampToValueAtTime(end, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(dest);
  o.start(t); o.stop(t + dur + 0.05);
}

const synth = {
  step: (d) => noise(d, { dur: 0.13, freq: 380, gain: 0.22 }),
  click: (d) => { noise(d, { dur: 0.05, type: 'highpass', freq: 2000, gain: 0.3 }); tone(d, { dur: 0.06, freq: 160, gain: 0.2 }); },
  pickup: (d) => { tone(d, { dur: 0.12, freq: 520, type: 'triangle', gain: 0.12 }); noise(d, { dur: 0.1, freq: 3000, gain: 0.1 }); },
  paper: (d) => noise(d, { dur: 0.3, type: 'bandpass', freq: 2600, gain: 0.16, attack: 0.08 }),
  door: (d) => { tone(d, { dur: 0.9, freq: 92, end: 58, type: 'sawtooth', gain: 0.07, attack: 0.2 }); noise(d, { dur: 0.9, type: 'bandpass', freq: 500, sweep: 220, q: 5, gain: 0.25, attack: 0.15 }); },
  locked: (d) => { [0, 0.11].forEach((delay) => { tone(d, { dur: 0.09, freq: 110, type: 'square', gain: 0.09, delay }); noise(d, { dur: 0.07, freq: 900, gain: 0.25, delay }); }); },
  bang: (d) => { noise(d, { dur: 1.6, freq: 260, gain: 0.9 }); tone(d, { dur: 1.4, freq: 66, end: 36, gain: 0.5 }); tone(d, { dur: 1.1, freq: 431, type: 'triangle', gain: 0.05 }); },
  pop: (d) => { noise(d, { dur: 0.22, type: 'highpass', freq: 3000, gain: 0.55 }); noise(d, { dur: 0.6, type: 'bandpass', freq: 5200, q: 8, gain: 0.14, delay: 0.1 }); },
  trip: (d) => { tone(d, { dur: 0.5, freq: 120, end: 40, type: 'sawtooth', gain: 0.22 }); noise(d, { dur: 0.25, freq: 2400, gain: 0.4 }); },
  power: (d) => { tone(d, { dur: 2.6, freq: 34, end: 100, type: 'sawtooth', gain: 0.12, attack: 1.6 }); noise(d, { dur: 2.4, freq: 120, sweep: 900, gain: 0.25, attack: 1.4 }); },
  rumble: (d) => { noise(d, { dur: 7, freq: 140, sweep: 420, gain: 0.9, attack: 3.5 }); tone(d, { dur: 7, freq: 41, gain: 0.3, attack: 3 }); for (let i = 0; i < 12; i++) noise(d, { dur: 0.12, freq: 700, gain: 0.3, delay: 1.5 + i * 0.36 }); },
  horn: (d) => { [155, 185, 233].forEach((f) => tone(d, { dur: 2.8, freq: f, end: f * 0.94, type: 'sawtooth', gain: 0.035, attack: 0.4 })); },
  drip: (d) => tone(d, { dur: 0.09, freq: 1250 + Math.random() * 300, end: 620, gain: 0.07 }),
};

/** تشغيل صوت؛ pos اختياري {x,y,z} لجعله مكانيًا */
function play(name, pos) {
  if (!ctx || ctx.state !== 'running') return;
  const bus = name === 'drip' ? ambBus : sfxBus;   // قطرات الماء تتبع منزلق «أصوات البيئة»
  let dest = bus;
  if (pos) {
    const p = ctx.createPanner();
    p.panningModel = 'equalpower'; p.refDistance = 3; p.rolloffFactor = 0.8;
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y ?? 1.5; p.positionZ.value = pos.z; }
    else p.setPosition(pos.x, pos.y ?? 1.5, pos.z);
    p.connect(bus); dest = p;
  }
  if (files[name]) {
    const s = ctx.createBufferSource(); s.buffer = files[name]; s.connect(dest); s.start();
  } else synth[name]?.(dest);
}

function setListener(x, y, z, yaw) {
  if (!ctx) return;
  const l = ctx.listener, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  if (l.positionX) {
    l.positionX.value = x; l.positionY.value = y; l.positionZ.value = z;
    l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz;
    l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
  } else { l.setPosition(x, y, z); l.setOrientation(fx, 0, fz, 0, 1, 0); }
}

function startAmbience() {
  const wind = ctx.createBufferSource(); wind.buffer = noiseBuf; wind.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 230;
  const g = ctx.createGain(); g.gain.value = 0.16;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const depth = ctx.createGain(); depth.gain.value = 0.09;
  lfo.connect(depth).connect(g.gain);
  wind.connect(lp).connect(g).connect(ambBus); wind.start(); lfo.start();

  const drone = ctx.createOscillator(); drone.frequency.value = 48;
  const dg = ctx.createGain(); dg.gain.value = 0.06;
  drone.connect(dg).connect(ambBus); drone.start();

  const hum = ctx.createOscillator(); hum.type = 'triangle'; hum.frequency.value = 100;
  humGain = ctx.createGain(); humGain.gain.value = 0;
  hum.connect(humGain).connect(ambBus); hum.start();
}

export const audio = {
  init, play, setListener,
  setPowerHum(on) { if (humGain) humGain.gain.value = on ? 0.035 : 0; },
  setVolume(v) { settings.volume = v; apply(); },
  setAmbience(v) { settings.ambience = v; apply(); },
  suspend() { ctx?.suspend(); },
  resume() { ctx?.resume(); },
  ambientTick(pos) { play('drip', { x: pos.x + Math.random() * 8 - 4, y: 2.5, z: pos.z + Math.random() * 8 - 4 }); },
  async useFile(name, url) {
    init(); if (!ctx) return;
    const res = await fetch(url);
    files[name] = await ctx.decodeAudioData(await res.arrayBuffer());
  },
  get state() { return ctx?.state ?? 'none'; },
};
