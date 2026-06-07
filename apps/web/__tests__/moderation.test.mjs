// Тесты модерации (lib/moderation.js) — быстрые правила + анти-увод в личку.
import assert from "node:assert";
import { quickRuleCheck, containsExternalContact } from "../src/lib/moderation.js";

let passed = 0;
function t(name, fn) {
  fn();
  passed++;
  console.log("ok -", name);
}

t("чистый текст — ок", () => {
  assert.strictEqual(quickRuleCheck("Давай выпьем кофе у метро в 6").allowed, true);
});
t("мат/грубость — reject", () => {
  assert.strictEqual(quickRuleCheck("ты дебил").allowed, false);
});
t("обфускация с.у.к.а — reject", () => {
  assert.strictEqual(quickRuleCheck("ты с.у.к.а").allowed, false);
});
t("latin transliteration cyka — reject", () => {
  assert.strictEqual(quickRuleCheck("cyka").allowed, false);
});
t("ссылка http — reject", () => {
  const r = quickRuleCheck("пиши сюда https://t.me/scam");
  assert.strictEqual(r.allowed, false);
  assert.strictEqual(r.kind, "link");
});
t("домен без http — reject", () => {
  assert.strictEqual(quickRuleCheck("заходи на mysite.online").allowed, false);
});
t("@ник — reject", () => {
  const r = quickRuleCheck("мой тг @cool_scammer");
  assert.strictEqual(r.allowed, false);
  assert.strictEqual(r.kind, "handle");
});
t("телефон — reject", () => {
  const r = quickRuleCheck("звони +7 905 123 45 67");
  assert.strictEqual(r.allowed, false);
  assert.strictEqual(r.kind, "phone");
});
t("allowExternalContact=true — пропускает ссылку", () => {
  assert.strictEqual(
    quickRuleCheck("https://example.com", { allowExternalContact: true }).allowed,
    true,
  );
});
t("containsExternalContact: kinds", () => {
  assert.strictEqual(containsExternalContact("www.foo.ru").kind, "link");
  assert.strictEqual(containsExternalContact("@abcd").kind, "handle");
  assert.strictEqual(containsExternalContact("+79051234567").kind, "phone");
  assert.strictEqual(containsExternalContact("просто текст").hit, false);
});
t("не ловит обычные числа/время", () => {
  assert.strictEqual(quickRuleCheck("встретимся в 18:30 у дома 12").allowed, true);
});

console.log("\nmoderation.test.mjs:", passed, "passed");
