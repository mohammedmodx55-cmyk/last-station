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
const inMap = (p) => Number.isFinite(p.x) && Number.isFinite(p.z) && Math.abs(p.x) <= 16 && p.z >= -28 && p.z <= 13;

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

export const QUALITY_LEVELS = ['low', 'medium', 'high'];
const RANGES = { volume: [0, 1], ambience: [0, 1], sensitivity: [0.4, 2] };

// الأجهزة الضعيفة تبدأ بالجودة المنخفضة (ما لم يختر اللاعب غير ذلك)
const weakDevice = () => (navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 4;

/** كل قيمة تُفحص وحدها: غير الصالح يعود للافتراضي، والرقم خارج المدى يُقصّ */
export function loadSettings() {
  const out = { volume: 0.8, ambience: 0.7, sensitivity: 1, quality: weakDevice() ? 'low' : 'medium' };
  const stored = read(SETTINGS_KEY);
  if (!isObject(stored)) return out;
  for (const [key, [min, max]] of Object.entries(RANGES)) {
    const v = stored[key];
    if (Number.isFinite(v)) out[key] = Math.min(max, Math.max(min, v));
  }
  if (QUALITY_LEVELS.includes(stored.quality)) out.quality = stored.quality;
  return out;
}
export const saveSettings = (s) => write(SETTINGS_KEY, s);
