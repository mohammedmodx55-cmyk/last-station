// حفظ التقدم في LocalStorage (مع حماية من المتصفحات التي تمنعه)
const KEY = 'laststation.save.v1';
const SETTINGS_KEY = 'laststation.settings.v1';

export const freshState = () => ({
  flags: {},               // أحداث تمت
  pending: {},             // أحداث مؤجلة لم تنفَّذ: المعرّف → الثواني المتبقية
  breakers: [],            // القواطع المرفوعة بترتيب رفعها
  pos: { x: -2.6, z: 7.9 },
  yaw: -0.32,
  pitch: -0.45,
});

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// حدود الخريطة (مع هامش). وسّعها عند إضافة مناطق جديدة.
const inMap = (p) => Number.isFinite(p.x) && Number.isFinite(p.z) && Math.abs(p.x) <= 11 && p.z >= -27 && p.z <= 11;

/** يعيد الحفظ بعد التحقق منه، أو null إن كان غائبًا أو فاسدًا */
export function loadGame() {
  const s = read(KEY);
  if (!isObject(s) || !isObject(s.flags) || !isObject(s.pos) || !inMap(s.pos)) return null;
  // الحقول الثانوية: إن فسدت أو غابت (حفظ قديم) تأخذ قيمة سليمة دون خسارة التقدم
  const d = freshState();
  return {
    ...d, ...s,
    yaw: Number.isFinite(s.yaw) ? s.yaw : d.yaw,
    pitch: Number.isFinite(s.pitch) ? s.pitch : d.pitch,
    pending: isObject(s.pending) ? Object.fromEntries(Object.entries(s.pending).filter(([, t]) => Number.isFinite(t))) : {},
    breakers: Array.isArray(s.breakers) ? s.breakers : [],
  };
}
export const saveGame = (state) => write(KEY, state);
export function clearGame() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } }

const defaults = { volume: 0.8, ambience: 0.7, quality: 'medium', sensitivity: 1 };
export const loadSettings = () => ({ ...defaults, ...(read(SETTINGS_KEY) || {}) });
export const saveSettings = (s) => write(SETTINGS_KEY, s);
