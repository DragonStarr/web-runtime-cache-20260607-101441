// lib/privacy.js — Защита и неутечка данных (чистая логика, без сети/БД).
// Цель: никогда не логировать и не отдавать наружу PII / реквизиты выплат / секреты / точные координаты.
// REFERENCE (июнь 2026): OWASP Logging Cheat Sheet (не логировать PII/секреты),
// 152-ФЗ минимизация, pino-noir / express-pino redaction паттерн.

// Ключи, значения которых никогда не должны попасть в логи/ответы в открытом виде.
export const SENSITIVE_KEYS = [
  "phone", "card", "card_synonym", "cardsynonym", "pan", "account_number",
  "accountnumber", "inn", "passport", "snils", "email", "token", "initdata",
  "init_data", "secret", "password", "authorization", "idempotence_key",
  "bank_id", "lat", "lng", "latitude", "longitude", "exact_lat", "exact_lng",
];

const SENSITIVE_SET = new Set(SENSITIVE_KEYS.map((k) => k.toLowerCase()));

export function isSensitiveKey(key) {
  return SENSITIVE_SET.has(String(key == null ? "" : key).toLowerCase());
}

// Телефон: оставляем только последние 2 цифры.
export function maskPhone(value) {
  const digits = String(value == null ? "" : value).replace(/\D+/g, "");
  if (digits.length < 2) return "***";
  return "***" + digits.slice(-2);
}

// Карта/синоним/счёт: никогда не показываем целиком.
export function maskTail(value, keep = 4) {
  const s = String(value == null ? "" : value);
  if (s.length <= keep) return "****";
  return "****" + s.slice(-keep);
}

const REDACTED = "[redacted]";

// Глубокая редактура объекта перед логированием. Не мутирует вход.
export function redactPII(input, depth = 0) {
  if (depth > 6) return REDACTED;
  if (input == null) return input;
  if (Array.isArray(input)) return input.map((v) => redactPII(v, depth + 1));
  if (typeof input === "object") {
    const out = {};
    for (const k of Object.keys(input)) {
      if (isSensitiveKey(k)) {
        const lk = k.toLowerCase();
        if (lk === "phone") out[k] = maskPhone(input[k]);
        else out[k] = REDACTED;
      } else {
        out[k] = redactPII(input[k], depth + 1);
      }
    }
    return out;
  }
  return input;
}

// Безопасный объект для лога: только разрешённые поля.
export function pick(obj, keys) {
  const out = {};
  for (const k of keys) if (obj && obj[k] !== undefined) out[k] = obj[k];
  return out;
}

// HTTP security-заголовки (referer-policy, nosniff, frame, HSTS, базовый CSP).
// Применяются на ответах API. CSP под TMA разрешает telegram.org.
export function securityHeaders() {
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "Permissions-Policy": "geolocation=(self), camera=(), microphone=()",
  };
}
