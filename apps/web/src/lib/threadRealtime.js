export const THREAD_CONNECTION = Object.freeze({
  off: "off",
  syncing: "syncing",
  live: "live",
  restoring: "restoring",
  polling: "polling",
});

export function threadStreamUrl(matchId) {
  return `/api/messages/stream?matchId=${encodeURIComponent(String(matchId))}`;
}

export function normalizeThreadConnection(value) {
  return Object.values(THREAD_CONNECTION).includes(value)
    ? value
    : THREAD_CONNECTION.syncing;
}
