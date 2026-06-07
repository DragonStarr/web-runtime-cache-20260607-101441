// lib/trustGate.js
// Премодерация по уровню доверия (паттерн Discourse trust levels).
// TL0 (новый/непроверенный аккаунт) -> весь контент уходит в premoderation
// (status=pending), даже если прошёл правила и LLM. TL1+ -> решение как есть.
// Явный reject никогда не смягчается.
export function applyTrustGate(decision, trustLevel) {
  const tl = Number.isFinite(trustLevel) ? trustLevel : 0;
  if (decision && decision.status === "rejected") return decision;
  if (tl <= 0) {
    return {
      allowed: false,
      status: "pending",
      reason:
        "Премодерация: новый аккаунт — первые сообщения проверяет модератор.",
    };
  }
  return decision;
}
