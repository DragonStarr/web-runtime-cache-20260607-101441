// lib/admin.js — логика «админ-бота» «Рядом» (чистая, без сети).
// Диспетчер (grammY/aiogram на сервере) дергает эти функции; здесь — только логика,
// чтобы её можно было покрыть тестами и переиспользовать на web/боте.
//
// ЧТО ДОЛЖНО БЫТЬ В АДМИН-БОТЕ (по разбору отзывов и репозиториев, июнь 2026):
//  доступ по whitelist · рассылка (broadcast) с лимитами Telegram и flood-wait ·
//  бан/разбан (в т.ч. временный) · очередь жалоб/репортов + авто-эскалация ·
//  агрегированная статистика (DAU/новые/верифы/баны) · таргетинг аудитории ·
//  парсер команд. Опт-аут пользователей из рассылок (этика, анти-спам).
//
// REFERENCE (июнь 2026, копипаст-логика паттернов):
//  - UznetDev/Aiogram-Bot-Template — admin panel: manage users, send ads, add admins
//  - donbarbos/telegram-bot-template — postgres+redis+admin panel+prometheus/grafana
//  - NACBots/BroadcastBot v2 — semaphore MAX_CONCURRENT, UPDATE_INTERVAL, ban/unban, /settings opt-out
//  - JonahWhaler/Python-Telegram-Broadcast-Bot — master/worker split рассылки
//  - python-telegram-bot / aiogram 3 — лимиты Bot API (≈30 msg/sec, 429 retry_after)

// Лимиты Telegram Bot API: ~30 сообщений/сек глобально; в бакетах шлём пачками.
export const BROADCAST = {
  maxConcurrent: 25, // одновременных отправок в пачке (semaphore, как в BroadcastBot)
  minIntervalMs: 34, // ~30 msg/sec => 1000/30 ≈ 34ms между отправками
  updateEverySec: 2, // как часто обновлять прогресс рассылки
  maxPerSecond: 30,
};

// Сколько РАЗНЫХ репортёров на одну цель => авто-эскалация в бан-очередь.
export const AUTO_BAN_THRESHOLD = 5;

export function chunk(arr, n) {
  const out = [];
  const size = Math.max(1, n | 0);
  const list = Array.isArray(arr) ? arr : [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

// --- Доступ ---
export function parseAdminIds(envVal) {
  return String(envVal || "")
    .split(/[,\s]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

export function isAdmin(userId, adminIds) {
  if (!userId && userId !== 0) return false;
  const set = adminIds instanceof Set ? adminIds : new Set((adminIds || []).map(String));
  return set.has(String(userId));
}

// --- Бан (immutable, чтобы не ловить «singleton trap»/мутации из блокнота ошибок ИИ) ---
export function isBanned(state, userId, now = Date.now()) {
  const b = (state || {})[String(userId)];
  if (!b) return false;
  if (b.until && Number(b.until) <= now) return false; // временный бан истёк
  return true;
}

export function applyBan(state, userId, info = {}) {
  const next = Object.assign({}, state || {});
  next[String(userId)] = {
    reason: info.reason || "",
    byAdmin: info.byAdmin || null,
    at: info.at || Date.now(),
    until: info.until || null, // null => перманентный
  };
  return next;
}

export function liftBan(state, userId) {
  const next = Object.assign({}, state || {});
  delete next[String(userId)];
  return next;
}

// --- Рассылка ---
export function planBroadcast(recipients, opts = {}) {
  const optedOut = new Set((opts.optedOut || []).map(String));
  const banState = opts.banState || {};
  const now = opts.now || Date.now();
  const maxConcurrent = opts.maxConcurrent || BROADCAST.maxConcurrent;
  const seen = new Set();
  const targets = [];
  let skippedOptedOut = 0;
  let skippedBanned = 0;
  let skippedDupe = 0;
  for (const r of recipients || []) {
    const id = String(typeof r === "object" && r ? r.id : r);
    if (!id || id === "undefined") continue;
    if (seen.has(id)) {
      skippedDupe++;
      continue;
    }
    seen.add(id);
    if (optedOut.has(id)) {
      skippedOptedOut++;
      continue;
    }
    if (isBanned(banState, id, now)) {
      skippedBanned++;
      continue;
    }
    targets.push(id);
  }
  return {
    total: (recipients || []).length,
    targets,
    batches: chunk(targets, maxConcurrent),
    skippedOptedOut,
    skippedBanned,
    skippedDupe,
  };
}

// Backoff под flood-wait Telegram: если пришёл retry_after — уважаем его (+буфер),
// иначе экспонента с потолком.
export function floodWaitMs(retryAfterSec, attempt = 0) {
  const base = Math.max(0, Number(retryAfterSec) || 0) * 1000;
  if (base > 0) return base + 250;
  return Math.min(60000, 500 * Math.pow(2, attempt));
}

// Классификация ошибки отправки -> что делать диспетчеру.
export function classifySendError(statusCode, retryAfterSec) {
  const c = Number(statusCode);
  if (c === 429) return { action: "retry", waitMs: floodWaitMs(retryAfterSec), removeUser: false };
  if (c === 403) return { action: "drop", waitMs: 0, removeUser: true }; // бот заблокирован/удалён
  if (c === 400) return { action: "drop", waitMs: 0, removeUser: false }; // chat not found и т.п.
  if (c >= 500) return { action: "retry", waitMs: floodWaitMs(0, 1), removeUser: false };
  return { action: "ok", waitMs: 0, removeUser: false };
}

export function summarizeBroadcast(results) {
  const s = { sent: 0, failed: 0, blocked: 0, retried: 0, removable: [] };
  for (const r of results || []) {
    if (r && r.ok) {
      s.sent++;
      continue;
    }
    s.failed++;
    if (r && r.removeUser) {
      s.blocked++;
      s.removable.push(String(r.id));
    }
    if (r && r.retried) s.retried++;
  }
  return s;
}

// --- Таргетинг аудитории рассылки ---
export function audienceFilter(users, filter = {}, now = Date.now()) {
  const f = filter || {};
  return (users || []).filter((u) => {
    if (!u) return false;
    if (f.gender && f.gender !== "all" && u.gender !== f.gender) return false;
    if (typeof f.minTrust === "number" && (u.trust || 0) < f.minTrust) return false;
    if (f.verified && !u.verified) return false;
    if (f.hasPhoto && !(u.photos && u.photos.length)) return false;
    if (typeof f.activeWithinDays === "number") {
      const last = Number(u.lastActiveAt || 0);
      if (!last || now - last > f.activeWithinDays * 86400000) return false;
    }
    return true;
  });
}

// --- Жалобы/репорты ---
export function addReport(queue, report) {
  const q = Array.isArray(queue) ? queue.slice() : [];
  const target = String(report.targetId);
  const reporter = String(report.reporterId);
  // дедуп: один репортёр на одну цель — один раз (анти-«бан-бомбинг»)
  if (q.some((r) => String(r.targetId) === target && String(r.reporterId) === reporter && r.status === "open"))
    return q;
  q.push({
    id: report.id || reporter + ":" + target + ":" + (report.at || Date.now()),
    targetId: target,
    reporterId: reporter,
    reason: report.reason || "",
    at: report.at || Date.now(),
    status: "open",
  });
  return q;
}

export function distinctReporters(queue, targetId) {
  const t = String(targetId);
  const set = new Set(
    (queue || [])
      .filter((r) => String(r.targetId) === t && r.status === "open")
      .map((r) => String(r.reporterId)),
  );
  return set.size;
}

export function shouldAutoBan(queue, targetId, threshold = AUTO_BAN_THRESHOLD) {
  return distinctReporters(queue, targetId) >= threshold;
}

export function resolveReport(queue, id, status = "resolved") {
  return (queue || []).map((r) => (r.id === id ? Object.assign({}, r, { status }) : r));
}

// --- Статистика ---
export function aggregateStats(users, now = Date.now()) {
  const day = 86400000;
  const s = {
    total: 0,
    active24h: 0,
    new24h: 0,
    new7d: 0,
    banned: 0,
    verified: 0,
    withPhoto: 0,
    byGender: { f: 0, m: 0, other: 0, unknown: 0 },
  };
  for (const u of users || []) {
    if (!u) continue;
    s.total++;
    const created = Number(u.createdAt || 0);
    const last = Number(u.lastActiveAt || 0);
    if (last && now - last <= day) s.active24h++;
    if (created && now - created <= day) s.new24h++;
    if (created && now - created <= 7 * day) s.new7d++;
    if (u.banned) s.banned++;
    if (u.verified) s.verified++;
    if (u.photos && u.photos.length) s.withPhoto++;
    const g = u.gender === "f" || u.gender === "m" || u.gender === "other" ? u.gender : "unknown";
    s.byGender[g]++;
  }
  return s;
}

// --- Команды ---
export function parseAdminCommand(text) {
  const raw = String(text || "").trim();
  if (!raw.startsWith("/")) return { cmd: null, args: [], rest: "", raw };
  const m = raw.slice(1).match(/^([a-zA-Z0-9_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/);
  if (!m) return { cmd: null, args: [], rest: "", raw };
  const cmd = m[1].toLowerCase();
  const rest = (m[2] || "").trim();
  return { cmd, args: rest ? rest.split(/\s+/) : [], rest, raw };
}

export function formatStats(s) {
  return [
    "👥 Всего: " + s.total,
    "🟢 Активны 24ч: " + s.active24h,
    "🆕 Новые 24ч/7д: " + s.new24h + "/" + s.new7d,
    "✅ Верифицированы: " + s.verified,
    "📷 С фото: " + s.withPhoto,
    "⛔ Забанены: " + s.banned,
    "🚺 " + s.byGender.f + " · 🚹 " + s.byGender.m + " · ⚧ " + s.byGender.other,
  ].join("\n");
}
