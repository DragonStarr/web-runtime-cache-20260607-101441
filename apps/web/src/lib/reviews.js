import { POSITIVE_REVIEW_TAGS } from "./theme.js";

const POSITIVE_REVIEW_TAG_SET = new Set(POSITIVE_REVIEW_TAGS);

export function normalizePositiveReviewTags(tags, opts = {}) {
  const limit = Math.max(1, Number(opts.limit) || 8);
  if (!Array.isArray(tags)) {
    return { ok: false, tags: [], error: "tags[] required" };
  }

  const clean = [];
  for (const tag of tags) {
    if (typeof tag !== "string") {
      return { ok: false, tags: [], error: "unknown review tag" };
    }
    const normalized = tag.trim();
    if (!POSITIVE_REVIEW_TAG_SET.has(normalized)) {
      return { ok: false, tags: [], error: "unknown review tag" };
    }
    if (!clean.includes(normalized)) clean.push(normalized);
    if (clean.length >= limit) break;
  }

  if (!clean.length) {
    return { ok: false, tags: [], error: "at least one positive tag required" };
  }

  return { ok: true, tags: clean };
}
