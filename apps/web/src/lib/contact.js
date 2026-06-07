export function normalizeTelegramUsername(value) {
  const raw = String(value || "").trim().replace(/^https?:\/\/t\.me\//i, "");
  const username = raw.replace(/^@/, "").split(/[/?#]/)[0];
  if (!username) return "";
  if (!/^[a-zA-Z0-9_]{5,32}$/.test(username)) return "";
  return "@" + username;
}

export function telegramContact(profile) {
  const username = normalizeTelegramUsername(profile?.telegramUsername);
  if (!username) {
    return {
      available: false,
      label: "Telegram не указан",
      url: "",
    };
  }
  return {
    available: true,
    label: username,
    url: "https://t.me/" + username.slice(1),
  };
}
