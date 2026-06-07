import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isWomanFree,
  premiumActive,
  hasFullAccess,
  accessReason,
  normalizePhotos,
  visiblePhotos,
  PHOTO_FREE_LIMIT,
  MAX_PHOTOS,
} from "../lib/entitlements.js";

const NOW = 1_700_000_000_000;

test("isWomanFree: пол больше не выдаёт вечный полный доступ", () => {
  assert.equal(isWomanFree({ gender: "f" }), false);
  assert.equal(isWomanFree({ gender: "m" }), false);
  assert.equal(isWomanFree({ gender: "other" }), false);
  assert.equal(isWomanFree(null), false);
  assert.equal(isWomanFree({}), false);
});

test("premiumActive: срок премиума", () => {
  assert.equal(premiumActive(null, NOW), false);
  assert.equal(premiumActive(new Date(NOW + 1000).toISOString(), NOW), true);
  assert.equal(premiumActive(new Date(NOW - 1000).toISOString(), NOW), false);
  assert.equal(premiumActive(NOW + 1, NOW), true);
  assert.equal(premiumActive("не-дата", NOW), false);
});

test("hasFullAccess: полный доступ только по явному премиуму или сроку", () => {
  // девушка без премиума — нет вечного бесплатного доступа
  assert.equal(hasFullAccess({ gender: "f", is_premium: false }, NOW), false);
  // мужчина без премиума — нет
  assert.equal(hasFullAccess({ gender: "m", is_premium: false }, NOW), false);
  // мужчина с булевым премиумом — да
  assert.equal(hasFullAccess({ gender: "m", is_premium: true }, NOW), true);
  // мужчина со сроком премиума в будущем — да
  assert.equal(hasFullAccess({ gender: "m", premium_until: new Date(NOW + 1e6).toISOString() }, NOW), true);
  // истёкший премиум — нет
  assert.equal(hasFullAccess({ gender: "m", premium_until: new Date(NOW - 1e6).toISOString() }, NOW), false);
  // клиентский формат (isPremium / premiumUntil)
  assert.equal(hasFullAccess({ gender: "m", isPremium: true }, NOW), true);
  assert.equal(hasFullAccess(null, NOW), false);
});

test("accessReason: причина доступа для UI-бейджа", () => {
  assert.equal(accessReason({ gender: "f" }, NOW), null);
  assert.equal(accessReason({ gender: "m", is_premium: true }, NOW), "premium");
  assert.equal(accessReason({ gender: "m", premium_until: new Date(NOW + 1e6).toISOString() }, NOW), "premium");
  assert.equal(accessReason({ gender: "m" }, NOW), null);
  // премиум приоритетен независимо от пола
  assert.equal(accessReason({ gender: "f", is_premium: true }, NOW), "premium");
});

test("normalizePhotos: чистит, дедуп, лимит MAX_PHOTOS", () => {
  assert.deepEqual(normalizePhotos(null), []);
  assert.deepEqual(normalizePhotos(["a", "", "  ", "a", "b"]), ["a", "b"]);
  const many = Array.from({ length: MAX_PHOTOS + 5 }, (_, i) => "u" + i);
  assert.equal(normalizePhotos(many).length, MAX_PHOTOS);
  assert.deepEqual(normalizePhotos(["x", 5, null, { a: 1 }, "y"]), ["x", "y"]);
});

test("visiblePhotos: владелец/премиум видят всё, остальные — первые 3", () => {
  const photos = ["p1", "p2", "p3", "p4", "p5"];
  // владелец
  const owner = visiblePhotos(photos, { isOwner: true });
  assert.equal(owner.visible.length, 5);
  assert.equal(owner.gated, false);
  // премиум/явный доступ
  const prem = visiblePhotos(photos, { viewerHasAccess: true });
  assert.equal(prem.visible.length, 5);
  assert.equal(prem.lockedCount, 0);
  // обычный смотрящий — гейт
  const free = visiblePhotos(photos, {});
  assert.equal(free.visible.length, PHOTO_FREE_LIMIT);
  assert.equal(free.lockedCount, 2);
  assert.equal(free.gated, true);
  assert.equal(free.total, 5);
});

test("visiblePhotos: ровно 3 фото — гейта нет", () => {
  const r = visiblePhotos(["a", "b", "c"], {});
  assert.equal(r.gated, false);
  assert.equal(r.lockedCount, 0);
  assert.equal(r.visible.length, 3);
});
