export const LOCAL_STATE_KEY = "ryadom-local-session-v1";
export const LOCAL_STATE_VERSION = 1;

const DEFAULT_EPSILON = 0.005;
const SCREENS = new Set(["splash", "onboarding", "location", "anketa", "main", "candidate", "paywall"]);
const TABS = new Set(["map", "search", "swipe", "feed", "matches", "profile", "invite"]);

function safePlainObject(value, fallback) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value
    : fallback;
}

function safeArray(value) {
  return Array.isArray(value) ? value : [];
}

function persistedMessage(message) {
  const next = safePlainObject(message, {});
  if (next.pending === true) {
    return { ...next, pending: false, offline: true };
  }
  return next;
}

function persistedChats(chats = {}) {
  const source = safePlainObject(chats, {});
  return Object.fromEntries(
    Object.entries(source).map(([peerId, messages]) => [
      peerId,
      safeArray(messages).map(persistedMessage),
    ]),
  );
}

function persistedGeo(geo = {}) {
  return {
    granted: !!geo.granted,
    ghostMode: !!geo.ghostMode,
    whoCanSee: geo.whoCanSee === "matches" ? "matches" : "all",
    trueLoc: null,
    fuzzedLoc: geo.fuzzedLoc || null,
    cell: geo.cell || null,
    epsilon: Number.isFinite(Number(geo.epsilon))
      ? Number(geo.epsilon)
      : DEFAULT_EPSILON,
  };
}

export function snapshotForLocalStorage(state = {}) {
  return {
    version: LOCAL_STATE_VERSION,
    state: {
      screen: state.screen,
      tab: state.tab,
      topic: state.topic,
      filters: state.filters,
      filtersTouched: !!state.filtersTouched,
      theme: state.theme,
      me: state.me,
      geo: persistedGeo(state.geo),
      posts: safeArray(state.posts),
      matches: safeArray(state.matches),
      chats: persistedChats(state.chats),
      likes: safePlainObject(state.likes, {}),
      blocked: safeArray(state.blocked),
      reviews: safePlainObject(state.reviews, {}),
      sortMode: state.sortMode,
      mutedWords: safeArray(state.mutedWords),
      quietHours: safePlainObject(state.quietHours, {
        enabled: false,
        startHour: 23,
        endHour: 8,
      }),
    },
  };
}

export function sanitizeLocalSnapshot(raw) {
  if (!raw || typeof raw !== "object" || raw.version !== LOCAL_STATE_VERSION) {
    return null;
  }
  const state = safePlainObject(raw.state, null);
  if (!state) return null;
  return {
    screen: SCREENS.has(state.screen) ? state.screen : "splash",
    tab: TABS.has(state.tab) ? state.tab : "map",
    topic: typeof state.topic === "string" ? state.topic : "all",
    filters: safePlainObject(state.filters, undefined),
    filtersTouched: !!state.filtersTouched,
    theme: state.theme === "light" ? "light" : "dark",
    me: safePlainObject(state.me, undefined),
    geo: persistedGeo(state.geo),
    posts: safeArray(state.posts),
    matches: safeArray(state.matches),
    chats: persistedChats(state.chats),
    likes: safePlainObject(state.likes, {}),
    blocked: safeArray(state.blocked),
    reviews: safePlainObject(state.reviews, {}),
    sortMode: typeof state.sortMode === "string" ? state.sortMode : "smart",
    mutedWords: safeArray(state.mutedWords),
    quietHours: safePlainObject(state.quietHours, {
      enabled: false,
      startHour: 23,
      endHour: 8,
    }),
  };
}
