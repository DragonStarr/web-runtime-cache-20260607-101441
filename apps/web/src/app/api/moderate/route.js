import { redactPII } from "@/lib/privacy";
import { decidePhotoModeration } from "@/lib/photoModeration";
import { applyTrustGate } from "@/lib/trustGate";
import { getUserId } from "@/app/api/utils/session";
import sql from "@/app/api/utils/sql";
// Слойная модерация: правила -> OpenAI Moderation -> очередь на ручную проверку.
// Фото: реальный NSFW-классификатор по NSFW_API_URL; без ключа фото уходит на
// ручную модерацию (status=pending), НИКОГДА не авто-одобряется (безопасный дефолт).

const STOP = [
  /(сука|бл[яa]д|х[уy]й|п[иe]зд|еба|муд[ао]к)/i,
  /(убью|сдохни|тварь)/i,
  /(нарко|эскорт|интим\s?услуг)/i,
];

// Нормализация против обхода: «с у к а» / «с.у.к.а» / «с-у-к-а».
function normalizeForRules(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[\s._\-*]+/g, "");
}

const RL = new Map();
function rateLimit(key, max = 20, windowMs = 60000) {
  const now = Date.now();
  const e = RL.get(key) || { n: 0, t: now };
  if (now - e.t > windowMs) {
    RL.set(key, { n: 1, t: now });
    return true;
  }
  if (e.n >= max) return false;
  e.n += 1;
  RL.set(key, e);
  return true;
}

// Реальная классификация фото на 18+. Поддерживает форматы ответа
// { nsfwScore } | { score } | { porn, hentai, sexy }. Без NSFW_API_URL → null
// (вызывающий уводит фото в pending, а не approve).
async function classifyPhoto(url) {
  const endpoint = process.env.NSFW_API_URL;
  if (!endpoint) return null;
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    if (!res.ok) throw new Error(`NSFW ${res.status}`);
    const data = await res.json();
    const score =
      typeof data.nsfwScore === "number"
        ? data.nsfwScore
        : typeof data.score === "number"
          ? data.score
          : Math.max(
              0,
              Number(data?.porn || 0),
              Number(data?.hentai || 0),
              Number(data?.sexy || 0),
            );
    return { nsfwScore: score };
  } catch (e) {
    console.error(
      "NSFW classify error",
      redactPII({ message: String((e && e.message) || e) }),
    );
    return null;
  }
}

async function openAIModeration(text) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null; // нет ключа — пропускаем слой LLM
  try {
    const res = await fetch("https://api.openai.com/v1/moderations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({ model: "omni-moderation-latest", input: text }),
    });
    if (!res.ok) throw new Error(`OpenAI ${res.status}`);
    const data = await res.json();
    const r = data.results?.[0];
    const score = Math.max(0, ...Object.values(r?.category_scores || { x: 0 }));
    return { flagged: !!r?.flagged, score };
  } catch (e) {
    console.error(
      "OpenAI Moderation error",
      redactPII({ message: String((e && e.message) || e) }),
    );
    return null;
  }
}

export async function POST(request) {
  const ip = request.headers.get("x-forwarded-for") || "anon";
  if (!rateLimit(`mod:${ip}`)) {
    return Response.json(
      { allowed: false, status: "pending", reason: "Слишком часто." },
      { status: 429 },
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }

  // Уровень доверия автора берём СЕРВЕРНО (клиенту не доверяем — иначе TL0
  // подделает trust_level и обойдёт премодерацию). Нет профиля/сессии -> TL0.
  let trustLevel = 1;
  try {
    const uid = await getUserId(request);
    if (!uid) {
      trustLevel = 0;
    } else {
      const rows =
        await sql`SELECT trust_level FROM profiles WHERE id = ${uid} LIMIT 1`;
      trustLevel = rows.length ? Number(rows[0].trust_level ?? 0) : 0;
    }
  } catch {
    trustLevel = 0;
  }

  // Фото: реальный NSFW-классификатор. Без настроенного URL — на ручную проверку
  // (status=pending), но НЕ авто-approve (безопасный дефолт против 18+/абьюза).
  if (body.kind === "photo") {
    if (!body.url) return Response.json({ error: "Нет фото" }, { status: 400 });
    const nsfw = await classifyPhoto(body.url);
    return Response.json(
      applyTrustGate(decidePhotoModeration(nsfw), trustLevel),
    );
  }

  // Текст: правила -> OpenAI -> очередь.
  const text = (body.text || "").toString();
  if (!text.trim())
    return Response.json({ error: "Пустой текст" }, { status: 400 });

  const norm = normalizeForRules(text);
  if (STOP.some((re) => re.test(text) || re.test(norm))) {
    return Response.json({
      allowed: false,
      status: "rejected",
      reason: "Грубые слова — переформулируйте мягче 🤝",
    });
  }

  const ai = await openAIModeration(text);
  if (ai) {
    if (ai.score > 0.8 || ai.flagged) {
      return Response.json({
        allowed: false,
        status: "rejected",
        reason: "Сообщение нарушает правила сообщества.",
      });
    }
    if (ai.score >= 0.4) {
      return Response.json({
        allowed: false,
        status: "pending",
        reason: "Отправлено на проверку модератору.",
      });
    }
  }

  return Response.json(
    applyTrustGate({ allowed: true, status: "approved" }, trustLevel),
  );
}
