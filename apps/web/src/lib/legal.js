// lib/legal.js — Юридический слой «Рядом»: пользовательское соглашение, политика
// конфиденциальности, согласия (галочки) и партнёрское соглашение с обязательным условием самозанятости.
// Чистая логика + контент, без сети/БД. Тексты — рабочий ДРАФТ под вычитку юристом.

export const LEGAL_VERSIONS = { tos: "2026-06-05", privacy: "2026-06-05", partner: "2026-06-05" };

export const CONSENTS = {
  signup: [
    { key: "tos", required: true, version: LEGAL_VERSIONS.tos, label: "Я принимаю Пользовательское соглашение" },
    { key: "privacy", required: true, version: LEGAL_VERSIONS.privacy, label: "Я согласен(на) с Политикой конфиденциальности и обработкой персональных данных" },
    { key: "age18", required: true, version: LEGAL_VERSIONS.tos, label: "Мне исполнилось 18 лет" },
    { key: "marketing", required: false, version: LEGAL_VERSIONS.tos, label: "Согласен(на) получать новости и подсказки (необязательно)" },
  ],
  partner: [
    { key: "partner_terms", required: true, version: LEGAL_VERSIONS.partner, label: "Я принимаю Партнёрское соглашение" },
    { key: "partner_selfemployed", required: true, version: LEGAL_VERSIONS.partner, label: "Я подтверждаю, что являюсь самозанятым (НПД) или оформлю статус до первой выплаты" },
    { key: "partner_tax", required: true, version: LEGAL_VERSIONS.partner, label: "Я понимаю, что сам(а) уплачиваю налог на профессиональный доход с вознаграждения" },
  ],
};

export function consentsFor(scope) { return CONSENTS[scope] ? CONSENTS[scope].slice() : []; }
export function requiredConsentKeys(scope) { return consentsFor(scope).filter((c) => c.required).map((c) => c.key); }
export function hasAllRequiredConsents(scope, accepted) {
  const set = Array.isArray(accepted) ? new Set(accepted.map(String)) : new Set(Object.keys(accepted || {}).filter((k) => accepted[k]));
  return requiredConsentKeys(scope).every((k) => set.has(k));
}
export function canCompleteSignup(accepted) { return hasAllRequiredConsents("signup", accepted); }

export const SELF_EMPLOYED = { YES: "yes", NO: "no", UNKNOWN: "unknown" };
export function normalizeSelfEmployed(value) {
  if (value === true || value === "yes") return SELF_EMPLOYED.YES;
  if (value === false || value === "no") return SELF_EMPLOYED.NO;
  return SELF_EMPLOYED.UNKNOWN;
}
export function canReceivePayout(input) {
  const se = normalizeSelfEmployed(input && input.selfEmployed);
  const accepted = (input && input.consents) || {};
  if (se !== SELF_EMPLOYED.YES) return { ok: false, reason: "not_self_employed", needsSelfEmployed: true };
  if (!hasAllRequiredConsents("partner", accepted)) return { ok: false, reason: "partner_terms_not_accepted", needsSelfEmployed: false };
  return { ok: true, reason: null, needsSelfEmployed: false };
}

export const SELF_EMPLOYED_STEPS = [
  { n: 1, title: "Скачай «Мой налог»", body: "Официальное приложение ФНС (App Store / Google Play / RuStore / AppGallery). Регистрация бесплатная, ~10 минут, без визита в налоговую.", photo: "step-download" },
  { n: 2, title: "Выбери способ регистрации", body: "По паспорту РФ (камера распознаёт данные + фото), через Госуслуги или личный кабинет на nalog.ru.", photo: "step-method" },
  { n: 3, title: "Подтверди данные и регион", body: "Проверь ИНН и регион, отправь заявление — статус НПД присваивается почти сразу.", photo: "step-confirm" },
  { n: 4, title: "Вернись в «Рядом»", body: "Нажми «Я уже самозанятый» в партнёрском разделе — выплаты по СБП станут доступны.", photo: "step-back" },
];

export const SELF_EMPLOYED_FACTS = { taxIndividual: "4%", taxBusiness: "6%", yearLimitRub: 2400000, registrationApp: "Мой налог", note: "Самозанятый сам формирует чек; ЮKassa может отправлять чеки в ФНС автоматически (комиссия 1% за чек)." };

export const TOS_TEXT = [
  "1. Общие положения. «Рядом» — гео-социальный сервис для знакомств и общения рядом.",
  "2. Возраст. Сервис доступен только лицам 18+.",
  "3. Правила. Запрещены оскорбления, спам, мошенничество, чужие персданные, 18+ и противоправные действия.",
  "4. Модерация. Контент проверяется; нарушители ограничиваются или блокируются.",
  "5. Геолокация. Точные координаты не сохраняются: показывается только зона.",
  "6. Платные услуги. Премиум и бусты — добровольно.",
  "7. Ответственность. Сервис «как есть»; соблюдайте безопасность при встречах.",
  "8. Изменения. Продолжение использования = согласие с новой версией.",
];
export const PRIVACY_TEXT = [
  "1. Оператор. Обработка ПДн в соответствии с 152-ФЗ.",
  "2. Данные. Профиль, приблизительная геозона (H3), действия, платежи и реквизиты выплат.",
  "3. Цели. Подбор, безопасность, выплаты, поддержка.",
  "4. Минимизация. Точные координаты не хранятся; данные шифруются; доступ ограничен.",
  "5. Передача. Платежи/выплаты — через провайдера (ЮKassa); чеки — через ФНС.",
  "6. Регион. Данные граждан РФ хранятся на серверах в РФ.",
  "7. Права. Доступ, исправление, удаление, отзыв согласия.",
];
export const PARTNER_AGREEMENT_TEXT = [
  "1. Предмет. Партнёр продвигает «Рядом» и получает вознаграждение за оплативших приглашённых.",
  "2. ОБЯЗАТЕЛЬНОЕ УСЛОВИЕ — самозанятость. Вознаграждение выплачивается ТОЛЬКО самозанятым (НПД). Статус обязателен до первой выплаты.",
  "3. Налоги. Партнёр сам уплачивает НПД и формирует чек.",
  "4. Вознаграждение. За подтверждённые оплаты (L1/L2), не за регистрацию. Выплаты по СБП после порога.",
  "5. Запрет накрутки. Самоприглашения, фрод, спам — аннулирование начислений.",
  "6. Отчётность. Партнёр видит рефералов и историю начислений в личном разделе.",
  "7. Расторжение. Нарушение — приостановка выплат и блокировка.",
];
export const LEGAL_DOCS = {
  tos: { title: "Пользовательское соглашение", version: LEGAL_VERSIONS.tos, sections: TOS_TEXT },
  privacy: { title: "Политика конфиденциальности", version: LEGAL_VERSIONS.privacy, sections: PRIVACY_TEXT },
  partner: { title: "Партнёрское соглашение", version: LEGAL_VERSIONS.partner, sections: PARTNER_AGREEMENT_TEXT },
};
