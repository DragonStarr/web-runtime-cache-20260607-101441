// Тонкий клиент над fetch. Все вызовы возвращают JSON или бросают Error с .status/.data.
// store ловит ошибки и работает в режиме деградации, если БД/сеть недоступны.
async function jsonFetch(url, opts = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = new Error(data?.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

const body = (obj) => ({ method: "POST", body: JSON.stringify(obj) });
const q = (s) => encodeURIComponent(String(s));

export const api = {
  init: () => jsonFetch("/api/init"),

  // гео: ближайшие анкеты (фаззи-координаты + k-anon)
  nearby: (payload) => jsonFetch("/api/geo", body(payload)),
  // Presence «кто рядом сейчас»: heartbeat + онлайн-ячейки.
  presence: (center, radius) =>
    jsonFetch("/api/presence", body({ center, radius })),

  // профиль
  getProfile: () => jsonFetch("/api/profile"),
  saveProfile: (payload) => jsonFetch("/api/profile", body(payload)),

  // лайки / мэтчи
  like: (targetId, action) =>
    jsonFetch("/api/likes", body({ targetId, action })),
  unlike: (targetId) =>
    jsonFetch("/api/likes", {
      method: "DELETE",
      body: JSON.stringify({ targetId }),
    }),
  getMatches: () => jsonFetch("/api/matches"),

  // реферальная программа
  getReferral: () => jsonFetch("/api/referral"),
  attributeReferral: (startParam) =>
    jsonFetch("/api/referral", body({ action: "attribute", startParam })),
  activateReferral: () =>
    jsonFetch("/api/referral", body({ action: "activate" })),
  // партнёрская вкладка: история начислений по рефералу, статус самозанятости, согласия
  referralHistory: (inviteeId) =>
    jsonFetch("/api/referral", body({ action: "history", inviteeId })),
  setSelfEmployed: (value) =>
    jsonFetch("/api/referral", body({ action: "set_self_employed", value })),
  acceptTerms: (scope, docs) =>
    jsonFetch("/api/referral", body({ action: "accept_terms", scope, docs })),

  // сообщения
  getMessages: (matchId) => jsonFetch(`/api/messages?matchId=${q(matchId)}`),
  sendMessage: (matchId, text, kind) =>
    jsonFetch("/api/messages", body({ matchId, text, kind })),
  sendMedia: (matchId, { kind, mediaUrl, durationMs, text }) =>
    jsonFetch(
      "/api/messages",
      body({ matchId, kind, mediaUrl, durationMs, text }),
    ),
  editMessage: (matchId, messageId, text) =>
    jsonFetch("/api/messages", {
      method: "PATCH",
      body: JSON.stringify({ matchId, messageId, text }),
    }),
  deleteMessage: (matchId, messageId, scope) =>
    jsonFetch("/api/messages", {
      method: "DELETE",
      body: JSON.stringify({ matchId, messageId, scope }),
    }),
  uploadMedia: (payload) => jsonFetch("/api/media", body(payload)),

  // лента
  getFeed: () => jsonFetch("/api/feed"),
  post: (payload) =>
    jsonFetch("/api/feed", body({ action: "post", ...payload })),
  comment: (postId, text) =>
    jsonFetch("/api/feed", body({ action: "comment", postId, text })),
  react: (postId, reaction) =>
    jsonFetch("/api/feed", body({ action: "react", postId, reaction })),

  // отзывы (двусторонний reveal)
  getReview: (matchId, targetId) =>
    jsonFetch(`/api/reviews?matchId=${q(matchId)}&targetId=${q(targetId)}`),
  submitReview: (matchId, targetId, tags) =>
    jsonFetch("/api/reviews", body({ matchId, targetId, tags })),

  // жалобы (пользовательский репорт)
  report: (targetId, reason) =>
    jsonFetch("/api/reports", body({ targetId, reason })),

  // админ-модерация (гейтится по ADMIN_IDS на сервере)
  getAdminQueue: () => jsonFetch("/api/admin"),
  banUser: (targetId, days, reason) =>
    jsonFetch("/api/admin", body({ action: "ban", targetId, days, reason })),
  unbanUser: (targetId) =>
    jsonFetch("/api/admin", body({ action: "unban", targetId })),
  adminResolve: (targetId) =>
    jsonFetch("/api/admin", body({ action: "resolve", targetId })),

  // блокировки и анмэтч
  block: (targetId, action = "block") =>
    jsonFetch("/api/block", body({ targetId, action })),
  unmatch: (matchId) =>
    jsonFetch("/api/matches", body({ action: "unmatch", matchId })),

  // активный поиск (таксишный бродкаст «кто рядом сейчас»)
  getActiveSearch: () => jsonFetch("/api/active-search"),
  startActiveSearch: (payload) =>
    jsonFetch("/api/active-search", body({ action: "start", ...payload })),
  stopActiveSearch: () =>
    jsonFetch("/api/active-search", body({ action: "stop" })),
  subscribeActiveSearch: (topics) =>
    jsonFetch("/api/active-search", body({ action: "subscribe", topics })),
  respondActiveSearch: (initiatorId) =>
    jsonFetch("/api/active-search", body({ action: "respond", initiatorId })),
};

export default api;
