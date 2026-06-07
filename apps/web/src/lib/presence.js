// Presence / «кто рядом сейчас» — TTL-heartbeat + агрегация по гео-ячейкам.
// Референс-паттерны (адаптировано, dependency-free):
//  • Redis GEOSEARCH + TTL heartbeat (presence на миллионы) — infra-seam;
//  • H3 cell bucketing (latLngToCell из geo.js, стаб res8);
//  • k-анонимность ячейки (MIN_K) — не раскрываем одиночек на карте.
import { latLngToCell, haversine, MIN_K } from "./geo.js";

export const PRESENCE_TTL_MS = 75_000; // онлайн, если heartbeat моложе 75с (клиент шлёт ~раз в 30с)
export const HEARTBEAT_INTERVAL_MS = 30_000;

// Онлайн ли пользователь по последнему heartbeat.
export function isOnline(lastSeenMs, now = Date.now(), ttl = PRESENCE_TTL_MS) {
  if (!lastSeenMs) return false;
  return now - Number(lastSeenMs) <= ttl;
}

// Отбросить протухшие записи (аналог Redis ZREMRANGEBYSCORE по score=lastSeen).
export function prunePresence(entries, now = Date.now(), ttl = PRESENCE_TTL_MS) {
  return (Array.isArray(entries) ? entries : []).filter((e) =>
    isOnline(e.lastSeen, now, ttl),
  );
}

export function presenceCellKey(lat, lng) {
  return latLngToCell(lat, lng);
}

export function normalizeHeartbeatCenter(center) {
  const lat = Number(center?.lat);
  const lng = Number(center?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng, cell: presenceCellKey(lat, lng) };
}

// Агрегация онлайн-присутствия по ячейкам с k-анонимностью.
// entries: [{ userId, lat, lng, lastSeen }] -> [{ cell, count, lat, lng }]
// Только ячейки, где count >= minK (приватность). Дубли по userId схлопываются.
export function aggregatePresenceByCell(entries, opts = {}) {
  const now = opts.now ?? Date.now();
  const ttl = opts.ttl ?? PRESENCE_TTL_MS;
  const minK = Math.max(1, opts.minK ?? MIN_K);
  const buckets = new Map();
  for (const e of Array.isArray(entries) ? entries : []) {
    if (!isOnline(e.lastSeen, now, ttl)) continue;
    if (typeof e.lat !== "number" || typeof e.lng !== "number") continue;
    const cell = presenceCellKey(e.lat, e.lng);
    let b = buckets.get(cell);
    if (!b) {
      b = { cell, count: 0, sumLat: 0, sumLng: 0, users: new Set() };
      buckets.set(cell, b);
    }
    if (e.userId != null) {
      if (b.users.has(e.userId)) continue;
      b.users.add(e.userId);
    }
    b.count += 1;
    b.sumLat += e.lat;
    b.sumLng += e.lng;
  }
  const out = [];
  for (const b of buckets.values()) {
    if (b.count < minK) continue; // k-анонимность: не показываем разрежённые ячейки
    out.push({
      cell: b.cell,
      count: b.count,
      lat: b.sumLat / b.count,
      lng: b.sumLng / b.count,
    });
  }
  out.sort((a, b) => b.count - a.count);
  return out;
}

// Сколько онлайн рядом (в пределах radiusM) — для бейджа «N рядом сейчас».
export function countOnlineNearby(center, entries, radiusM = 3000, opts = {}) {
  const now = opts.now ?? Date.now();
  const ttl = opts.ttl ?? PRESENCE_TTL_MS;
  if (!center || typeof center.lat !== "number") return 0;
  let n = 0;
  for (const e of Array.isArray(entries) ? entries : []) {
    if (!isOnline(e.lastSeen, now, ttl)) continue;
    if (typeof e.lat !== "number" || typeof e.lng !== "number") continue;
    if (haversine(center, { lat: e.lat, lng: e.lng }) <= radiusM) n += 1;
  }
  return n;
}
