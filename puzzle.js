// لغز استعادة الكهرباء: منطق خالص بلا رسوميات
// المطلوب: تركيب المصهر، رفع أربعة قواطع بترتيب المخطط (بدون النفق)، ثم سحب الذراع الرئيسي.
// لا تظهر أي استجابة لصحة الترتيب قبل سحب الذراع، فلا يمكن تخمينه خطوة بخطوة.
export const SOLUTION = ['entrance', 'corridor', 'signals', 'platform'];

export function createPowerPuzzle() {
  let order = [];
  return {
    get order() { return [...order]; },
    isUp: (id) => order.includes(id),
    toggle(id) {
      order = order.includes(id) ? order.filter((x) => x !== id) : [...order, id];
      return order.includes(id);
    },
    /** 'nofuse' | 'ok' | 'trip' */
    pull(hasFuse) {
      if (!hasFuse) return 'nofuse';
      const ok = order.length === SOLUTION.length && SOLUTION.every((id, i) => order[i] === id);
      if (!ok) order = [];
      return ok ? 'ok' : 'trip';
    },
    solve() { order = [...SOLUTION]; },
    reset() { order = []; },
    /** استعادة ترتيب محفوظ (بدون تكرار) */
    restore(ids) { order = [...new Set(ids)]; },
  };
}
