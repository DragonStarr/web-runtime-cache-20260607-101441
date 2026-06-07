export function stickerMessageKey(message) {
  return message?.id ?? message?.ts ?? null;
}

export function latestIncomingStickerKey(messages) {
  const list = Array.isArray(messages) ? messages : [];
  for (let index = list.length - 1; index >= 0; index -= 1) {
    const message = list[index];
    if (message?.kind === "sticker" && message?.from !== "me") {
      return stickerMessageKey(message);
    }
  }
  return null;
}
