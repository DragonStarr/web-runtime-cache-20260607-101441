import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TOPICS } from "../lib/theme.js";
import { REACTION_POLICY, checkRate, createMemoryStore } from "../lib/limits.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "../..");

let passed = 0;
function t(name, fn) {
  fn();
  passed++;
  console.log("ok -", name);
}

t("карта умеет показывать названия тем", () => {
  assert.ok(TOPICS.length > 0);
  assert.ok(TOPICS.every((topic) => topic.name && topic.id));
  const map = fs.readFileSync(path.join(root, "src/components/screens/MapScreen.jsx"), "utf8");
  assert.match(map, /t\.label \|\| t\.name/);
});

t("активный поиск подключён в нижнюю навигацию", () => {
  const app = fs.readFileSync(path.join(root, "src/components/RyadomApp.jsx"), "utf8");
  const tabs = fs.readFileSync(path.join(root, "src/components/TabBar.jsx"), "utf8");
  const active = fs.readFileSync(path.join(root, "src/components/screens/ActiveSearchScreen.jsx"), "utf8");
  assert.match(app, /ActiveSearchScreen/);
  assert.match(app, /tab === "search"/);
  assert.match(tabs, /label: "Позвать"/);
  assert.match(active, /defaultAgeFilter\(me\.age\)/);
  assert.match(active, /audience: \{ genders, radiusM, ageMin, ageMax \}/);
});

t("реакции ленты нельзя накликивать без паузы", () => {
  const store = createMemoryStore();
  const first = checkRate("react:me:p1", REACTION_POLICY, { now: 1000, store });
  const fast = checkRate("react:me:p1", REACTION_POLICY, { now: 1200, store });
  const later = checkRate("react:me:p1", REACTION_POLICY, { now: 1900, store });
  assert.equal(first.ok, true);
  assert.equal(fast.ok, false);
  assert.equal(later.ok, true);
});

t("лента показывает конкретные реакции, а не один общий счётчик", () => {
  const feed = fs.readFileSync(path.join(root, "src/components/screens/Feed.jsx"), "utf8");
  assert.match(feed, /function reactionSummary/);
  assert.match(feed, /aria-pressed=\{active\}/);
  assert.match(feed, /Это не бесконечная лента реакций/);
  assert.match(feed, /Реакции: \{reactionSummary\(p\)\}/);
});

t("мобильные горизонтальные ленты не показывают системный скроллбар", () => {
  const css = fs.readFileSync(path.join(root, "src/app/global.css"), "utf8");
  const map = fs.readFileSync(path.join(root, "src/components/screens/MapScreen.jsx"), "utf8");
  assert.match(css, /\.no-scrollbar/);
  assert.match(css, /scrollbar-width:\s*none/);
  assert.match(css, /::-webkit-scrollbar/);
  assert.match(map, /overflow-x-auto no-scrollbar/);
});

t("Telegram contact is wired from profile to mutual chats", () => {
  const anketa = fs.readFileSync(path.join(root, "src/components/screens/Anketa.jsx"), "utf8");
  const candidate = fs.readFileSync(path.join(root, "src/components/screens/Candidate.jsx"), "utf8");
  const matches = fs.readFileSync(path.join(root, "src/components/screens/Matches.jsx"), "utf8");
  const profileRoute = fs.readFileSync(path.join(root, "src/app/api/profile/route.js"), "utf8");
  const geoRoute = fs.readFileSync(path.join(root, "src/app/api/geo/route.js"), "utf8");
  const matchesRoute = fs.readFileSync(path.join(root, "src/app/api/matches/route.js"), "utf8");

  assert.match(anketa, /telegramUsername/);
  assert.match(profileRoute, /normalizeTelegramUsername/);
  assert.match(profileRoute, /telegram_username/);
  assert.match(geoRoute, /telegramUsername/);
  assert.match(matchesRoute, /telegramUsername/);
  assert.match(candidate, /telegramContact\(u\)/);
  assert.match(matches, /TelegramContactBox/);
});

t("новый брендовый экран показывает радар, людей и 3D смысл", () => {
  const brand = fs.readFileSync(path.join(root, "src/components/BrandMark.jsx"), "utf8");
  const splash = fs.readFileSync(path.join(root, "src/components/screens/Splash.jsx"), "utf8");
  const onboarding = fs.readFileSync(path.join(root, "src/components/screens/Onboarding.jsx"), "utf8");

  assert.match(brand, /function Person/);
  assert.match(brand, /rd-brand-scan/);
  assert.match(brand, /role="img"/);
  assert.match(brand, /aria-label="Рядом"/);
  assert.match(splash, /3D карта/);
  assert.match(splash, /Темы/);
  assert.match(splash, /Чаты/);
  assert.match(onboarding, /title: "Позвать рядом"/);
});

t("стикер честно показывается до чата и оживает у получателя", () => {
  const candidate = fs.readFileSync(path.join(root, "src/components/screens/Candidate.jsx"), "utf8");
  const matches = fs.readFileSync(path.join(root, "src/components/screens/Matches.jsx"), "utf8");
  const message = fs.readFileSync(path.join(root, "src/components/ChatMessage.jsx"), "utf8");
  const css = fs.readFileSync(path.join(root, "src/app/global.css"), "utf8");

  assert.match(candidate, /title="Попробуй стикер"/);
  assert.match(candidate, /так стикер будет выглядеть в чате/);
  assert.match(matches, /latestIncomingStickerKey/);
  assert.match(matches, /haptic\("sticker"\)/);
  assert.match(message, /emphasizeSticker/);
  assert.match(css, /@keyframes rd-sticker-pop/);
  assert.match(css, /\.rd-sticker-pop/);
});

t("кнопки возврата имеют понятные имена", () => {
  const ui = fs.readFileSync(path.join(root, "src/components/ui.jsx"), "utf8");
  const matches = fs.readFileSync(path.join(root, "src/components/screens/Matches.jsx"), "utf8");

  assert.match(ui, /aria-label="Назад"/);
  assert.match(matches, /aria-label="Назад к чатам"/);
});

t("действия в анкете подписаны для доступности", () => {
  const candidate = fs.readFileSync(path.join(root, "src/components/screens/Candidate.jsx"), "utf8");

  assert.match(candidate, /aria-label="Пропустить"/);
  assert.match(candidate, /aria-label="Отправить симпатию"/);
});

t("chat keeps realtime transport internal and renders compact message metadata", () => {
  const store = fs.readFileSync(path.join(root, "src/lib/store.js"), "utf8");
  const matches = fs.readFileSync(path.join(root, "src/components/screens/Matches.jsx"), "utf8");
  const message = fs.readFileSync(path.join(root, "src/components/ChatMessage.jsx"), "utf8");

  assert.match(store, /chatConnections/);
  assert.match(store, /confirmLocalMessage/);
  assert.match(store, /settleLocalMessage/);
  assert.match(store, /chats\[x\.id\] = mergeThreadMessages\(serverSeed, s\.chats\[x\.id\]\)/);
  assert.match(store, /threadStreamUrl/);
  assert.match(store, /window\.EventSource/);
  assert.doesNotMatch(matches, /threadConnectionLabel/);
  assert.doesNotMatch(matches, /connectionText/);
  assert.match(message, /m\.pending/);
  assert.match(message, /m\.offline/);
  assert.match(message, /fmtTime/);
  assert.match(message, /Clock3/);
  assert.match(message, /WifiOff/);
  assert.doesNotMatch(message, /сохранено здесь/);
  assert.doesNotMatch(message, /отправим при связи/);
});

t("chat has no extra moderation banner in the message composer", () => {
  const matches = fs.readFileSync(path.join(root, "src/components/screens/Matches.jsx"), "utf8");

  assert.match(matches, /moderateText\(t, \{ allowPending: true \}\)/);
  assert.doesNotMatch(matches, /pendingModeration/);
  assert.doesNotMatch(matches, /setNotice/);
  assert.doesNotMatch(matches, /Сообщение ушло сразу/);
});

console.log(`\n${passed} ux-wiring tests passed`);
