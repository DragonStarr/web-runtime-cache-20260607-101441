// Единый источник состояния (Zustand). Действия зовут реальный API и падают в локальный
// режим деградации, если бэкенд/БД недоступны (preview без Neon продолжает работать).
import { create } from "zustand";
import { planarLaplace, latLngToCell, MOSCOW } from "./geo";
import { api } from "./api";
import { defaultAgeFilter } from "./features";
import { applyRewind } from "./rewind";
import { generateReferralCode } from "./referral";
import { decideOfflineMatch } from "./matchDecision";
import {
  confirmLocalMessage,
  mergeThreadMessages,
  settleLocalMessage,
} from "./mergeThread.js";
import { THREAD_CONNECTION, threadStreamUrl } from "./threadRealtime.js";
import { checkRate, looksLikeSpam, COMMENT_POLICY, POST_POLICY, REACTION_POLICY } from "./limits.js";
import {
  LOCAL_STATE_KEY,
  sanitizeLocalSnapshot,
  snapshotForLocalStorage,
} from "./localPersistence.js";
export {
  LOCAL_STATE_KEY,
  LOCAL_STATE_VERSION,
  sanitizeLocalSnapshot,
  snapshotForLocalStorage,
} from "./localPersistence.js";

const EPSILON = 0.005;
const noop = () => {};
const REACTION_IDS = new Set(["heart", "support", "fire", "hug"]);

function normalizePost(post) {
  if (!post) return post;
  const reactions = { ...(post.reactions || {}) };
  if (!Object.keys(reactions).length && Number(post.likes) > 0) {
    reactions.heart = Number(post.likes) || 0;
  }
  const likes = Object.values(reactions).reduce((sum, n) => sum + (Number(n) || 0), 0);
  return { ...post, reactions, likes };
}

function updatePostReaction(post, reaction) {
  const safeReaction = REACTION_IDS.has(reaction) ? reaction : "heart";
  const reactions = { ...(post.reactions || {}) };
  if (!Object.keys(reactions).length && Number(post.likes) > 0) {
    reactions.heart = Number(post.likes) || 0;
  }
  const prev = post.myReaction || null;
  if (prev && reactions[prev]) reactions[prev] = Math.max(0, reactions[prev] - 1);
  const nextMine = prev === safeReaction ? null : safeReaction;
  if (nextMine) reactions[nextMine] = (reactions[nextMine] || 0) + 1;
  for (const key of Object.keys(reactions)) {
    if (!reactions[key]) delete reactions[key];
  }
  const likes = Object.values(reactions).reduce((sum, n) => sum + (Number(n) || 0), 0);
  return { ...post, reactions, likes, myReaction: nextMine, reacted: !!nextMine };
}

export const useApp = create((set, get) => ({
  // навигация
  screen: "splash", // splash | onboarding | location | anketa | main | candidate | paywall
  tab: "map", // map | feed | matches | profile
  go: (screen) => set({ screen }),
  setTab: (tab) => set({ tab }),

  // «мясо»-настройки сессии: сортировка свайпа, mute-лист ленты, тихие часы
  sortMode: "smart",
  setSortMode: (m) => set({ sortMode: m }),
  mutedWords: [],
  setMutedWords: (list) => set({ mutedWords: Array.isArray(list) ? list : [] }),
  quietHours: { enabled: false, startHour: 23, endHour: 8 },
  setQuietHours: (patch) =>
    set((s) => ({ quietHours: { ...s.quietHours, ...patch } })),

  // тема оформления
  theme: "dark", // dark | light
  setTheme: (t) => {
    if (typeof document !== "undefined")
      document.documentElement.dataset.theme = t;
    if (typeof localStorage !== "undefined")
      localStorage.setItem("ryadom-theme", t);
    set({ theme: t });
  },
  toggleTheme: () => {
    const next = get().theme === "dark" ? "light" : "dark";
    get().setTheme(next);
  },

  // профиль текущего пользователя
  me: {
    id: "me",
    name: "",
    age: 23,
    interests: [],
    bio: "",
    status: "",
    photo: null,
    photos: [],
    photoStatus: "none", // none | pending | approved | rejected
    telegramUsername: "",
    interests_done: false,
    trustLevel: 0,
    isPremium: false,
    hasFullAccess: false,
    accessReason: null,
    gender: null,
    activeTopics: [],
    lastActive: Date.now(),
  },
  setMe: (patch) => set((s) => ({ me: { ...s.me, ...patch } })),
  setActiveTopics: (topics) =>
    set((s) => ({ me: { ...s.me, activeTopics: topics } })),

  // Сохранить профиль на сервер (локация фаззится на сервере, точные коорды не уходят в UI).
  saveProfile: async (patch) => {
    const me = { ...get().me, ...(patch || {}) };
    set({ me });
    try {
      const loc = get().geo.trueLoc;
      const r = await api.saveProfile({
        name: me.name,
        age: me.age,
        gender: me.gender,
        topic: get().topic,
        interests: me.interests,
        bio: me.bio,
        status: me.status,
        photo: me.photo,
        photos: Array.isArray(me.photos) ? me.photos : [],
        photoStatus: me.photoStatus,
        telegramUsername: me.telegramUsername,
        answers: me.answers || {},
        whoCanSee: get().geo.whoCanSee,
        ghostMode: get().geo.ghostMode,
        location: loc ? { lat: loc.lat, lng: loc.lng } : null,
      });
      if (r?.profile) set((s) => ({ me: { ...s.me, ...r.profile } }));
    } catch {
      noop();
    }
  },

  // гео / приватность
  geo: {
    granted: false,
    ghostMode: false,
    whoCanSee: "all", // all | matches
    trueLoc: null, // не уходит на сервер сырым
    fuzzedLoc: null,
    cell: null,
    epsilon: EPSILON,
  },
  grantGeo: (loc = MOSCOW) => {
    const cell = latLngToCell(loc.lat, loc.lng);
    const fuzzed = planarLaplace(loc.lat, loc.lng, EPSILON);
    set((s) => ({
      geo: { ...s.geo, granted: true, trueLoc: loc, fuzzedLoc: fuzzed, cell },
    }));
  },
  updateLoc: (loc) => {
    const s = get();
    const cell = latLngToCell(loc.lat, loc.lng);
    if (cell === s.geo.cell) {
      set({ geo: { ...s.geo, trueLoc: loc } });
      return;
    }
    const fuzzed = planarLaplace(loc.lat, loc.lng, EPSILON);
    set({ geo: { ...s.geo, trueLoc: loc, fuzzedLoc: fuzzed, cell } });
  },
  setGhost: (v) => set((s) => ({ geo: { ...s.geo, ghostMode: v } })),
  setWhoCanSee: (v) => set((s) => ({ geo: { ...s.geo, whoCanSee: v } })),

  // Подтянуть ближайшие анкеты с сервера (фаззи-коорды + k-anon). Возвращает массив или null.
  fetchNearby: async () => {
    try {
      const g = get().geo;
      const r = await api.nearby({
        whoCanSee: g.whoCanSee,
        ghostMode: g.ghostMode,
        topic: get().topic,
      });
      return r?.users || null;
    } catch {
      return null;
    }
  },

  // карта
  topic: "all",
  setTopic: (topic) => set({ topic }),

  // UI-фильтры (мультифильтр по всем направлениям). Уходят в /api/geo, rankCandidates и applyAllFilters.
  filters: {
    ageMin: 18,
    ageMax: 99,
    radius: 6000,
    interests: [],
    verifiedOnly: false,
    onlineRecently: false,
    minCompatibility: 0,
  },
  filtersTouched: false,
  setFilters: (patch) =>
    set((s) => ({ filters: { ...s.filters, ...patch }, filtersTouched: true })),
  // Умный дефолт возраста от возраста пользователя (если фильтры ещё не трогали).
  // Пример из ТЗ: пользователю 24 → фильтр стартует от 24, ползунок можно утянуть до 18.
  smartInitAgeFilter: () => {
    const s = get();
    if (s.filtersTouched) return;
    const age = Number(s.me?.age);
    if (!age) return;
    const { ageMin, ageMax } = defaultAgeFilter(age);
    set({ filters: { ...s.filters, ageMin, ageMax } });
  },

  // блокировки (в обе стороны скрывают друг друга) + анмэтч
  blocked: [],
  block: (targetId) => {
    set((s) => ({
      blocked: [...s.blocked, targetId],
      matches: s.matches.filter((m) => m.id !== targetId),
    }));
    if (targetId) api.block(targetId).catch(noop);
  },
  unmatch: (peerId) => {
    const m = get().matches.find((x) => x.id === peerId);
    set((s) => ({ matches: s.matches.filter((x) => x.id !== peerId) }));
    if (m?.matchId) api.unmatch(m.matchId).catch(noop);
  },

  // Админ-модерация: очередь жалоб (по РАЗНЫМ репортёрам) + список банов.
  // Эндпоинт гейтится по ADMIN_IDS: не-админ получит 403 → блок просто не покажется.
  reportsQueue: [],
  adminBans: [],
  adminStats: null,
  isAdmin: false,
  autoBanThreshold: 5,
  loadReports: async () => {
    try {
      const r = await api.getAdminQueue();
      set({
        reportsQueue: r?.queue || [],
        adminBans: r?.bans || [],
        adminStats: r?.stats || null,
        autoBanThreshold: r?.autoBanThreshold || 5,
        isAdmin: true,
      });
    } catch (e) {
      // 403/401 — не админ; очищаем флаг и очередь.
      set({ isAdmin: false, reportsQueue: [], adminBans: [] });
    }
  },
  resolveReports: (targetId) => {
    set((s) => ({
      reportsQueue: s.reportsQueue.filter((x) => x.target_id !== targetId),
    }));
    if (targetId) api.adminResolve(targetId).catch(noop);
  },
  banUser: async (targetId, opts = {}) => {
    if (!targetId) return;
    // Оптимистично убираем из очереди (бан закрывает жалобы на сервере).
    set((s) => ({
      reportsQueue: s.reportsQueue.filter((x) => x.target_id !== targetId),
    }));
    try {
      await api.banUser(targetId, opts.days, opts.reason);
      await get().loadReports();
    } catch {
      noop();
    }
  },
  unbanUser: async (targetId) => {
    if (!targetId) return;
    set((s) => ({
      adminBans: s.adminBans.filter((b) => b.user_id !== targetId),
    }));
    try {
      await api.unbanUser(targetId);
    } catch {
      noop();
    }
  },

  // лайки / матчи / чаты
  likes: {}, // id -> 'like' | 'skip'
  matches: [], // [{id, name, matchId, ...}]
  chats: {}, // id -> [{from:'me'|'them', text, ts}]
  chatConnections: {}, // peerId -> syncing | live | restoring | polling | off
  // Свайп. Источник истины о мэтче — СЕРВЕР (взаимный лайк). Локальный
  // оптимистичный мэтч включается ТОЛЬКО если бэкенд недоступен (оффлайн-превью),
  // и без фейковых входящих сообщений — чат всегда подтягивает реальную историю.
  swipe: async (user, action) => {
    const s = get();
    set({
      likes: { ...s.likes, [user.id]: action },
      lastSwipe: { userId: user.id, action, matched: false, user },
    });

    const addMatch = (matchId) => {
      const st = get();
      if (!st.matches.find((m) => m.id === user.id)) {
        set({
          matches: [...st.matches, { ...user, matchId }],
          chats: { ...st.chats, [user.id]: st.chats[user.id] || [] },
        });
      }
      set((st2) => ({
        lastSwipe: st2.lastSwipe
          ? { ...st2.lastSwipe, matched: true }
          : st2.lastSwipe,
      }));
    };

    let matched = false;
    try {
      const r = await api.like(user.id, action);
      if (r?.match) {
        matched = true;
        addMatch(r.matchId);
      }
    } catch {
      // Оффлайн-превью без БД: деградация. Мэтч только при явной взаимной
      // симпатии по эвристике совместимости — без подделки входящих сообщений.
      if (decideOfflineMatch(action, user.score)) {
        matched = true;
        addMatch([String(s.me.id), String(user.id)].sort().join(":"));
      }
    }
    return matched;
  },

  // Возврат последней анкеты (rewind). Лимиты/логика — lib/rewind.js.
  lastSwipe: null,
  rewindHistory: [],
  earnedRewinds: 0,
  restoreUserId: null,
  rewind: () => {
    const r = applyRewind(get());
    if (!r.ok) return { ok: false, reason: r.reason };
    const undoId = r.patch.restoreUserId;
    set((s) => {
      const likes = { ...s.likes };
      delete likes[undoId];
      return { ...r.patch, likes };
    });
    // Сервер: снять записанный лайк/скип (graceful).
    if (api.unlike) api.unlike(undoId).catch(noop);
    return { ok: true, source: r.source, restoreUserId: undoId };
  },
  // Реферальный код текущего юзера (детерминиров��н от id).
  refCode: () => generateReferralCode(get().me.id),

  sendMessage: (id, text, kind = "text") => {
    const clientId = `local:${Date.now()}:${Math.random().toString(36).slice(2)}`;
    set((s) => ({
      chats: {
        ...s.chats,
        [id]: [
          ...(s.chats[id] || []),
          { clientId, from: "me", text, kind, ts: Date.now(), pending: true },
        ],
      },
    }));
    const m = get().matches.find((x) => x.id === id);
    if (m?.matchId) {
      // Отправляем и СРАЗУ подтягиваем тред, не дожидаясь следующего поллинга,
      // чтобы ответ собеседника появлялся без искусственной задержки.
      api
        .sendMessage(m.matchId, text, kind)
        .then((r) => {
          if (r?.message) {
            set((s) => ({
              chats: {
                ...s.chats,
                [id]: confirmLocalMessage(s.chats[id], r.message),
              },
            }));
          }
          return get().loadThread(id);
        })
        .catch(() => {
          set((s) => ({
            chats: {
              ...s.chats,
              [id]: settleLocalMessage(s.chats[id], clientId, {
                pending: false,
                offline: true,
              }),
            },
          }));
        });
    } else {
      set((s) => ({
        chats: {
          ...s.chats,
          [id]: settleLocalMessage(s.chats[id], clientId, {
            pending: false,
            offline: true,
          }),
        },
      }));
    }
  },

  // Подтянуть историю сообщений мэтча с сервера (чат + polling). Сервер уже отдаёт {from,text,ts}.
  loadThread: async (peerId) => {
    const m = get().matches.find((x) => x.id === peerId);
    if (!m?.matchId) return;
    try {
      const r = await api.getMessages(m.matchId);
      if (Array.isArray(r?.messages)) {
        set((s) => ({
          chats: {
            ...s.chats,
            [peerId]: mergeThreadMessages(r.messages, s.chats[peerId]),
          },
        }));
      }
    } catch {
      noop();
    }
  },

  // Realtime-подписка на тред через SSE (/api/messages/stream). Сервер пушит
  // тред ТОЛЬКО при реальном изменении (новое/правка/удаление). EventSource сам
  // переподключается; при отсутствии EventSource или ошибке — мягкий polling-
  // fallback. Возвращает функцию отписки. Это заменяет слепой 2s-polling.
  subscribeThread: (peerId) => {
    const m = get().matches.find((x) => x.id === peerId);
    if (!m?.matchId) return noop;
    const matchId = m.matchId;
    const setConnection = (status) =>
      set((s) => ({
        chatConnections: {
          ...s.chatConnections,
          [peerId]: status,
        },
      }));
    setConnection(THREAD_CONNECTION.syncing);
    // Первичная загрузка — чтобы история появилась сразу, не дожидаясь тика.
    get().loadThread(peerId);
    // Окружение без EventSource (SSR / старые webview) — чистый polling.
    if (typeof window === "undefined" || typeof window.EventSource === "undefined") {
      setConnection(THREAD_CONNECTION.polling);
      const t = setInterval(() => get().loadThread(peerId), 2500);
      return () => {
        clearInterval(t);
        setConnection(THREAD_CONNECTION.off);
      };
    }
    let es = null;
    let pollTimer = null;
    let closed = false;
    const startPoll = (status = THREAD_CONNECTION.restoring) => {
      if (pollTimer) return;
      setConnection(status);
      pollTimer = setInterval(() => get().loadThread(peerId), 4000);
    };
    const stopPoll = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    };
    try {
      es = new window.EventSource(threadStreamUrl(matchId));
    } catch {
      startPoll(THREAD_CONNECTION.polling);
      return () => {
        stopPoll();
        setConnection(THREAD_CONNECTION.off);
      };
    }
    const markLive = () => {
      if (!closed) setConnection(THREAD_CONNECTION.live);
    };
    es.addEventListener("ready", markLive);
    es.addEventListener("ping", markLive);
    es.addEventListener("thread", (e) => {
      try {
        const data = JSON.parse(e.data);
        if (Array.isArray(data.messages)) {
          markLive();
          set((s) => ({
            chats: {
              ...s.chats,
              [peerId]: mergeThreadMessages(data.messages, s.chats[peerId]),
            },
          }));
        }
      } catch {
        noop();
      }
    });
    // Успешное (пере)подключение — снимаем polling-страховку.
    es.onopen = () => {
      stopPoll();
      markLive();
    };
    // Ошибка: EventSource переподключится сам, но включаем polling-страховку.
    es.onerror = () => startPoll();
    return () => {
      closed = true;
      if (es) es.close();
      stopPoll();
      setConnection(THREAD_CONNECTION.off);
    };
  },

  // Отправить голосовое (voice) или видео-кружок (circle). mediaUrl уже загружен/локален.
  sendMedia: (peerId, { kind, mediaUrl, durationMs = 0, text = "" }) => {
    if (!mediaUrl || (kind !== "voice" && kind !== "circle")) return;
    const clientId = `local:${Date.now()}:${Math.random().toString(36).slice(2)}`;
    set((s) => ({
      chats: {
        ...s.chats,
        [peerId]: [
          ...(s.chats[peerId] || []),
          {
            clientId,
            from: "me",
            kind,
            text,
            mediaUrl,
            durationMs,
            ts: Date.now(),
            pending: true,
          },
        ],
      },
    }));
    const m = get().matches.find((x) => x.id === peerId);
    if (m?.matchId) {
      api
        .sendMedia(m.matchId, { kind, mediaUrl, durationMs, text })
        .then((r) => {
          if (r?.message) {
            set((s) => ({
              chats: {
                ...s.chats,
                [peerId]: confirmLocalMessage(s.chats[peerId], r.message),
              },
            }));
          }
          return get().loadThread(peerId);
        })
        .catch(() => {
          set((s) => ({
            chats: {
              ...s.chats,
              [peerId]: settleLocalMessage(s.chats[peerId], clientId, {
                pending: false,
                offline: true,
              }),
            },
          }));
        });
    } else {
      set((s) => ({
        chats: {
          ...s.chats,
          [peerId]: settleLocalMessage(s.chats[peerId], clientId, {
            pending: false,
            offline: true,
          }),
        },
      }));
    }
  },

  // Редактирование своего текстового сообщения (нужен серверный id).
  editMessage: (peerId, messageId, text) => {
    const value = (text || "").trim();
    if (!value || messageId == null) return;
    set((s) => ({
      chats: {
        ...s.chats,
        [peerId]: (s.chats[peerId] || []).map((m) =>
          m.id === messageId ? { ...m, text: value, edited: true } : m,
        ),
      },
    }));
    const m = get().matches.find((x) => x.id === peerId);
    if (m?.matchId) {
      api
        .editMessage(m.matchId, messageId, value)
        .then(() => get().loadThread(peerId))
        .catch(noop);
    }
  },

  // Удаление сообщения: scope "me" (у себя) или "all" (у всех). Нужен серверный id.
  deleteMessage: (peerId, messageId, scope = "me") => {
    if (messageId == null) return;
    set((s) => ({
      chats: {
        ...s.chats,
        [peerId]: (s.chats[peerId] || []).filter((m) => m.id !== messageId),
      },
    }));
    const m = get().matches.find((x) => x.id === peerId);
    if (m?.matchId) {
      api
        .deleteMessage(m.matchId, messageId, scope)
        .then(() => get().loadThread(peerId))
        .catch(noop);
    }
  },

  // активный кандидат (для экрана профиля)
  activeCandidate: null,
  openCandidate: (c) => set({ activeCandidate: c, screen: "candidate" }),

  // лента
  posts: [],
  setPosts: (posts) => set({ posts: (posts || []).map(normalizePost) }),
  loadFeed: async () => {
    try {
      const f = await api.getFeed();
      if (f?.posts?.length) set({ posts: f.posts.map(normalizePost) });
    } catch {
      noop();
    }
  },
  addPost: (post) => {
    const text = (post?.text || "").trim();
    const meId = get().me.id || "local";
    const spam = looksLikeSpam(text, POST_POLICY);
    if (spam.spam) return { ok: false, error: "Похоже на спам — переформулируй мягче." };
    const rate = checkRate(`post:${meId}`, POST_POLICY, { text });
    if (!rate.ok) return { ok: false, error: "Слишком часто. Передохни немного." };
    const localPost = normalizePost({ ...post, reactions: post.reactions || {}, myReaction: null });
    set((s) => ({ posts: [localPost, ...s.posts] }));
    const g = get().geo;
    const t = get().topic;
    api
      .post({
        text: post.text,
        mood: post.mood,
        place: post.place,
        topic: t && t !== "all" ? t : null,
        cell: g.cell || null,
      })
      .then((r) => {
        if (r?.post)
          set((s) => ({
            posts: s.posts.map((p) =>
              p === localPost || p.id === localPost.id ? normalizePost({ ...p, ...r.post }) : p,
            ),
          }));
      })
      .catch(noop);
    return { ok: true };
  },
  reactPost: (id, reaction = "heart") => {
    const safeReaction = REACTION_IDS.has(reaction) ? reaction : "heart";
    const meId = get().me.id || "local";
    const rate = checkRate(`react:${meId}:${id}`, REACTION_POLICY);
    if (!rate.ok) return { ok: false, error: "Слишком быстро — реакция уже учтена." };
    set((s) => ({
      posts: s.posts.map((p) =>
        p.id === id ? updatePostReaction(p, safeReaction) : p,
      ),
    }));
    api
      .react(id, safeReaction)
      .then((r) => {
        if (r && (typeof r.likes === "number" || r.reactions))
          set((s) => ({
            posts: s.posts.map((p) =>
              p.id === id
                ? normalizePost({
                    ...p,
                    likes: r.likes,
                    reactions: r.reactions || p.reactions,
                    myReaction: r.myReaction || null,
                    reacted: !!r.myReaction,
                  })
                : p,
            ),
          }));
      })
      .catch(noop);
    return { ok: true };
  },
  commentPost: (id, text) => {
    const value = (text || "").trim();
    const meId = get().me.id || "local";
    const spam = looksLikeSpam(value, COMMENT_POLICY);
    if (spam.spam) return { ok: false, error: "Похоже на спам — давай мягче." };
    const rate = checkRate(`cmt:${meId}`, COMMENT_POLICY, { text: value });
    if (!rate.ok) return { ok: false, error: "Слишком часто. Подожди немного." };
    api
      .comment(id, value)
      .then((r) => {
        if (r?.comment)
          set((s) => ({
            posts: s.posts.map((p) =>
              p.id === id
                ? { ...p, comments: [...(p.comments || []), r.comment] }
                : p,
            ),
          }));
      })
      .catch(() => {
        // локальный fallback
        set((s) => ({
          posts: s.posts.map((p) =>
            p.id === id
                ? {
                  ...p,
                  comments: [
                    ...(p.comments || []),
                    { a: get().me.name || "Я", t: value },
                  ],
                }
              : p,
          ),
        }));
      });
    return { ok: true };
  },

  // отзывы (двусторонний скрытый reveal)
  reviews: {}, // matchId|id -> { mine, revealed, targetTags }
  submitReview: (id, tags) => {
    set((s) => ({
      reviews: {
        ...s.reviews,
        [id]: { mine: tags, revealed: s.reviews[id]?.revealed || false },
      },
    }));
    const m = get().matches.find((x) => x.matchId === id || x.id === id);
    const matchId = m?.matchId || id;
    const targetId = m?.id;
    if (targetId) {
      api
        .submitReview(matchId, targetId, tags)
        .then((r) => {
          set((s) => ({
            reviews: {
              ...s.reviews,
              [id]: {
                mine: tags,
                revealed: !!r?.revealed,
                targetTags: r?.targetTags || [],
              },
            },
          }));
        })
        .catch(() => {
          set((s) => ({
            reviews: { ...s.reviews, [id]: { mine: tags, revealed: true } },
          }));
        });
    } else {
      set((s) => ({
        reviews: { ...s.reviews, [id]: { mine: tags, revealed: true } },
      }));
    }
  },

  // жалобы
  reports: [],
  report: (target, reason) => {
    set((s) => ({
      reports: [...s.reports, { target, reason, ts: Date.now() }],
    }));
    const targetId = typeof target === "string" ? target : target?.id;
    if (targetId) api.report(targetId, reason).catch(noop);
  },

  // Бутстрап: подтянуть профиль/ленту/мэтчи с сервера. Безопасно при оффлайне.
  bootstrap: async () => {
    try {
      const p = await api.getProfile();
      if (p?.authed && p.profile)
        set((s) => ({ me: { ...s.me, ...p.profile } }));
    } catch {
      noop();
    }
    get().smartInitAgeFilter();
    try {
      const f = await api.getFeed();
      if (f?.posts?.length) set({ posts: f.posts.map(normalizePost) });
    } catch {
      noop();
    }
    try {
      const m = await api.getMatches();
      if (m?.matches?.length) {
        const matches = m.matches.map((x) => ({ ...x }));
        set((s) => {
          const chats = { ...s.chats };
          matches.forEach((x) => {
            const serverSeed = x.lastMessage
              ? [
                  {
                    from: x.lastMessage.from,
                    text: x.lastMessage.text,
                    ts: x.lastMessage.ts,
                  },
                ]
              : [];
            chats[x.id] = mergeThreadMessages(serverSeed, s.chats[x.id]);
          });
          return { matches, chats };
        });
      }
    } catch {
      noop();
    }
  },
}));

function readLocalSnapshot() {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(LOCAL_STATE_KEY);
    return raw ? sanitizeLocalSnapshot(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function writeLocalSnapshot(state) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      LOCAL_STATE_KEY,
      JSON.stringify(snapshotForLocalStorage(state)),
    );
  } catch {
    noop();
  }
}

function installLocalPersistence() {
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return;
  }
  const saved = readLocalSnapshot();
  if (saved) useApp.setState(saved);
  let timer = null;
  useApp.subscribe((state) => {
    if (timer) window.clearTimeout(timer);
    timer = window.setTimeout(() => writeLocalSnapshot(state), 80);
  });
}

installLocalPersistence();
