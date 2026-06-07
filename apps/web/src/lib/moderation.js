// СЛОЙНАЯ модерация (не только LLM): быстрые правила -> OpenAI Moderation -> очередь.
// Клиентская часть: быстрый стоп-лист + вызов /api/moderate.

// ВАЖНО: не используем \b — в JS граница слова работает только по ASCII \w
// и не срабатывает на кириллице (пропускал мат/угрозы). Матчим по основам.
const STOP_PATTERNS = [
  /(сука|бл[яa]д|х[уy]й|п[иe]зд|еба|муд[ао]к|дебил|урод)/i,
  /(c+y+k+a|s+u+k+a|b+l+y+a+t?|h+u+[yi]+|p+i+z+d|e+b+a|m+u+d+a+k|d+e+b+i+l)/i,
  /(убью|сдохни|ненавижу тебя|тварь)/i,
  /(прод[аю]м?\s?(нарко|вещества)|интим\s?услуги|эскорт)/i,
];

// Нормализация против обхода стоп-листа: «с у к а» / «с.у.к.а» / «с-у-к-а».
function normalizeForRules(text) {
  return String(text || "").toLowerCase().replace(/[\s._\-*]+/g, "");
}

// Анти-«увод в личку/мессенджер» — паттерн бота-скамера №1 в отзывах конкурентов
// (Tinder/Bumble/Hinge 2026: «бот пишет hi и зовёт в Telegram/WhatsApp/Instagram»,
// 34% жалоб по безопасности). Также закрывает [MED] из user-sim: «no link/spam
// detection in quick rules». До знакомства ссылки/телефоны/ники не пропускаем.
const URL_RE = /(https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(com|ru|net|org|io|me|app|link|xyz|online|site|info|tg)\b/i;
const HANDLE_RE = /(^|[^\w@])@[a-z0-9_]{4,}/i;
const PHONE_RE = /(?:\+?\d[\s\-().]?){9,}\d/;

export function containsExternalContact(text) {
  const raw = String(text || "");
  if (URL_RE.test(raw)) return { hit: true, kind: "link" };
  if (HANDLE_RE.test(raw)) return { hit: true, kind: "handle" };
  if (PHONE_RE.test(raw)) return { hit: true, kind: "phone" };
  return { hit: false, kind: null };
}

// Быстрый клиентский фильтр (до отправки на сервер).
// opts.allowExternalContact=true — разрешить ссылки/телефоны (напр. для доверенных полей).
export function quickRuleCheck(text, opts = {}) {
  const raw = String(text || "");
  const norm = normalizeForRules(raw);
  const hit = STOP_PATTERNS.find((re) => re.test(raw) || re.test(norm));
  if (hit) {
    return {
      allowed: false,
      status: "rejected",
      reason: "Грубые слова. Попробуйте переформулировать мягче 🤝",
    };
  }
  if (!opts.allowExternalContact) {
    const ext = containsExternalContact(raw);
    if (ext.hit) {
      return {
        allowed: false,
        status: "rejected",
        kind: ext.kind,
        reason: "Ссылки, телефоны и ники до знакомства лучше не отправлять — это частый признак спама. Познакомьтесь здесь 💛",
      };
    }
  }
  return { allowed: true, status: "approved" };
}

function maybeAllowPending(decision, opts = {}) {
  if (opts.allowPending && decision?.status === "pending" && !decision.allowed) {
    return { ...decision, allowed: true, pendingModeration: true };
  }
  return decision;
}

// Полная проверка текста: правила -> сервер (OpenAI Moderation).
export async function moderateText(text, opts = {}) {
  const quick = quickRuleCheck(text);
  if (!quick.allowed) return quick;
  try {
    const res = await fetch("/api/moderate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "text", text }),
    });
    if (!res.ok) {
      throw new Error(
        `Модерация недоступна: [${res.status}] ${res.statusText}`,
      );
    }
    return maybeAllowPending(await res.json(), opts);
  } catch (e) {
    if (!opts.allowPending) console.error(e);
    // Безопасный дефолт: не публикуем при сбое.
    return maybeAllowPending({
      allowed: false,
      status: "pending",
      reason: "Не удалось проверить текст. Отправлено на ручную проверку.",
    }, opts);
  }
}

// Фото проходит через гейт модерации ДО публикации.
export async function moderatePhoto(dataUrl) {
  try {
    const res = await fetch("/api/moderate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "photo", url: dataUrl }),
    });
    if (!res.ok) {
      throw new Error(`Модерация фото недоступна: [${res.status}]`);
    }
    return await res.json();
  } catch (e) {
    console.error(e);
    return { allowed: false, status: "pending", reason: "Фото на проверке." };
  }
}
