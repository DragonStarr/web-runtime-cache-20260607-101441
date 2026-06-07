// Возврат последней анкеты («rewind»). Чистая логика — без сети/БД.
//
// Монетизация продумана под старт БЕЗ бюджета на рекламу + цель «реальные знакомства»:
//  • НЕ чистый пэйволл: 1 бесплатный возврат в день каждому. Низкий порог помогает
//    не потерять случайный скип — это про знакомства, а не про выжимание денег.
//  • Сверх лимита возвраты ЗАрабатываются по реферальной программе или покупаются
//    за Telegram Stars (см. lib/referral.js + §10/§19 блокнота «Стек»). Так монетизация
//    завязана на рост (K-фактор), а не на pay-to-win.
//  • Возврат только ПОСЛЕДНЕЙ карточки; нельзя откатить уже состоявшийся мэтч или
//    заблокированного — иначе абьюз и неловкие ситуации.
// (референс монетизации undo: Tinder Rewind / Tinder Plus — но у нас free-quota-first)

export const REWIND_FREE_DAILY = 1;

export function rewindsUsedToday(history, now = Date.now()) {
  const DAY = 86400e3;
  const list = Array.isArray(history) ? history : [];
  return list.filter((t) => typeof t === "number" && now - t < DAY).length;
}

export function rewindBalance(state, now = Date.now()) {
  const used = rewindsUsedToday(state && state.rewindHistory, now);
  const free = Math.max(0, REWIND_FREE_DAILY - used);
  const earned = Math.max(0, Number(state && state.earnedRewinds) || 0);
  return { free, earned, total: free + earned };
}

export function canRewind(state, now = Date.now()) {
  const last = state && state.lastSwipe;
  if (!last || !last.userId) return { ok: false, reason: "nothing_to_undo" };
  if (last.matched) return { ok: false, reason: "already_matched" };
  if (last.blocked) return { ok: false, reason: "blocked" };
  if (last.undone) return { ok: false, reason: "already_undone" };
  const bal = rewindBalance(state, now);
  if (bal.total <= 0) return { ok: false, reason: "no_rewinds" };
  return { ok: true, source: bal.free > 0 ? "free" : "earned" };
}

// Чистый редьюсер: патч состояния после применения возврата (или причина отказа).
export function applyRewind(state, now = Date.now()) {
  const check = canRewind(state, now);
  if (!check.ok) return { ok: false, reason: check.reason, patch: null };
  const patch = {
    lastSwipe: { ...state.lastSwipe, undone: true },
    restoreUserId: state.lastSwipe.userId,
  };
  if (check.source === "free") {
    patch.rewindHistory = [...(state.rewindHistory || []), now];
  } else {
    patch.earnedRewinds = Math.max(0, (Number(state.earnedRewinds) || 0) - 1);
  }
  return { ok: true, source: check.source, patch };
}
