// Единый источник состояния (Zustand). Действия зовут реальный API и падают в локальный
// режим деградации, если бэкенд/БД недоступны (preview без Neon продолжает работать).
import { create } from "zustand";
import { planarLaplace, latLngToCell, MOSCOW } from "./geo";
import { api } from "./api";
import { defaultAgeFilter } from "./features";
import { applyRewind } from "./rewind";
import { generateReferralCode } from "./referral";
import { decideOfflineMatch } from "./matchDecision";
import { mergeThreadMessages } from "./mergeThread.js";

const EPSILON = 0.005;
const noop = () => {};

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
    set((s) => ({
      chats: {
        ...s.chats,
        [id]: [
          ...(s.chats[id] || []),
          { from: "me", text, kind, ts: Date.now(), pending: true },
        ],
      },
    }));
    const m = get().matches.find((x) => x.id === id);
    if (m?.matchId) {
      // Отправляем и СРАЗУ подтягиваем тред, не дожидаясь следующего поллинга,
      // чтобы ответ собеседника появлялся без искусственной задержки.
      api
        .sendMessage(m.matchId, text, kind)
        .then(() => get().loadThread(id))
        .catch(noop);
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
    // Первичная загрузка — чтобы история появилась сразу, не дожидаясь тика.
    get().loadThread(peerId);
    // Окружение без EventSource (SSR / старые webview) — чистый polling.
    if (typeof window === "undefined" || typeof EventSource === "undefined") {
      const t = setInterval(() => get().loadThread(peerId), 2500);
      return () => clearInterval(t);
    }
    let es = null;
    let pollTimer = null;
    const startPoll = () => {
      if (pollTimer) return;
      pollTimer = setInterval(() => get().loadThread(peerId), 4000);
    };
    const stopPoll = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    };
    try {
      es = new EventSource(
        `/api/messages/stream?matchId=${encodeURIComponent(matchId)}`,
      );
    } catch {
      startPoll();
      return stopPoll;
    }
    es.addEventListener("thread", (e) => {
      try {
        const data = JSON.parse(e.data);
        if (Array.isArray(data.messages)) {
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
    es.onopen = () => stopPoll();
    // Ошибка: EventSource переподключится сам, но включаем polling-страховку.
    es.onerror = () => startPoll();
    return () => {
      if (es) es.close();
      stopPoll();
    };
  },

  // Отправить голосовое (voice) или видео-кружок (circle). mediaUrl уже загружен/локален.
  sendMedia: (peerId, { kind, mediaUrl, durationMs = 0, text = "" }) => {
    if (!mediaUrl || (kind !== "voice" && kind !== "circle")) return;
    set((s) => ({
      chats: {
        ...s.chats,
        [peerId]: [
          ...(s.chats[peerId] || []),
          {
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
        .then(() => get().loadThread(peerId))
        .catch(noop);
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
  setPosts: (posts) => set({ posts }),
  loadFeed: async () => {
    try {
      const f = await api.getFeed();
      if (f?.posts?.length) set({ posts: f.posts });
    } catch {
      noop();
    }
  },
  addPost: (post) => {
    set((s) => ({ posts: [post, ...s.posts] }));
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
              p === post || p.id === post.id ? { ...p, ...r.post } : p,
            ),
          }));
      })
      .catch(noop);
  },
  reactPost: (id) => {
    set((s) => ({
      posts: s.posts.map((p) =>
        p.id === id ? { ...p, likes: (p.likes || 0) + 1 } : p,
      ),
    }));
    api
      .react(id)
      .then((r) => {
        if (r && typeof r.likes === "number")
          set((s) => ({
            posts: s.posts.map((p) =>
              p.id === id ? { ...p, likes: r.likes } : p,
            ),
          }));
      })
      .catch(noop);
  },
  commentPost: (id, text) => {
    api
      .comment(id, text)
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
                    { a: get().me.name || "Я", t: text },
                  ],
                }
              : p,
          ),
        }));
      });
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
      if (f?.posts?.length) set({ posts: f.posts });
    } catch {
      noop();
    }
    try {
      const m = await api.getMatches();
      if (m?.matches?.length) {
        const matches = m.matches.map((x) => ({ ...x }));
        const chats = {};
        matches.forEach((x) => {
          chats[x.id] = x.lastMessage
            ? [
                {
                  from: x.lastMessage.from,
                  text: x.lastMessage.text,
                  ts: x.lastMessage.ts,
                },
              ]
            : [];
        });
        set({ matches, chats });
      }
    } catch {
      noop();
    }
  },
}));
