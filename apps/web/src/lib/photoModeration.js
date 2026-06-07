// Чистая логика решения по фото-модерации (18+).
// БЕЗОПАСНЫЙ ДЕФОЛТ: если классификатор недоступен (nsfw=null) —
// фото уходит на ручную проверку (pending), НИКОГДА не авто-approve.
export function decidePhotoModeration(nsfw) {
  if (nsfw && typeof nsfw.nsfwScore === "number") {
    if (nsfw.nsfwScore >= 0.85) {
      return {
        allowed: false,
        status: "rejected",
        reason: "Фото не прошло проверку 18+.",
      };
    }
    if (nsfw.nsfwScore >= 0.4) {
      return {
        allowed: false,
        status: "pending",
        reason: "Фото отправлено на проверку модератору.",
      };
    }
    return { allowed: true, status: "approved", reason: "Фото одобрено" };
  }
  return { allowed: false, status: "pending", reason: "Фото на проверке модератора." };
}
