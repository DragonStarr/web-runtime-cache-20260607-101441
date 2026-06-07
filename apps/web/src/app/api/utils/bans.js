// Единая точка проверки банов на сервере (реиспользуется geo/likes/messages).
// Движок решения (временный/перманентный) живёт в lib/admin.js (чистый, покрыт тестами).
import sql from "@/app/api/utils/sql";
import { isBanned as isBannedState } from "@/lib/admin";

// Множество id активно забаненных (с учётом истёкших временных). Никогда не падаем.
export async function bannedIdSet() {
  try {
    const rows = await sql`SELECT user_id, until FROM bans
      WHERE until IS NULL OR until > now()`;
    return new Set(rows.map((r) => String(r.user_id)));
  } catch {
    // таблица bans может отсутствовать в preview без init — не блокируем
    return new Set();
  }
}

// Забанен ли конкретный пользователь ПРЯМО СЕЙЧАС.
export async function isUserBanned(userId) {
  if (!userId) return false;
  try {
    const rows = await sql`SELECT reason, by_admin, created_at, until
      FROM bans WHERE user_id = ${String(userId)} LIMIT 1`;
    if (!rows.length) return false;
    const r = rows[0];
    const state = {
      [String(userId)]: {
        reason: r.reason || "",
        byAdmin: r.by_admin || null,
        at: r.created_at ? new Date(r.created_at).getTime() : Date.now(),
        until: r.until ? new Date(r.until).getTime() : null,
      },
    };
    return isBannedState(state, userId, Date.now());
  } catch {
    return false;
  }
}
