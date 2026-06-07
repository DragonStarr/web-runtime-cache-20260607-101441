// Слияние треда чата при поллинге без realtime-сокета.
// Сервер — источник правды; локальные «pending»-сообщения (отправленные, но ещё
// не подтверждённые сервером) и offline-сообщения (не дошли до сервера, но
// остались у пользователя) сохраняются, чтобы они не мигали и не исчезали между
// опросами сервера. Это и есть корень бывшего «косяка с задержкой по ответам».
function sameOutgoingMessage(local, server) {
  if (!local || !server || local.from !== "me" || server.from !== "me") {
    return false;
  }
  const localKind = local.kind || "text";
  const serverKind = server.kind || "text";
  if (localKind !== serverKind) return false;
  if (localKind === "voice" || localKind === "circle") {
    return !!local.mediaUrl && local.mediaUrl === server.mediaUrl;
  }
  return String(local.text || "") === String(server.text || "");
}

export function confirmLocalMessage(localMsgs, confirmed) {
  const local = Array.isArray(localMsgs) ? localMsgs : [];
  if (!confirmed) return local;
  if (confirmed.id != null && local.some((m) => m && m.id === confirmed.id)) {
    return local.map((m) => (m && m.id === confirmed.id ? { ...m, ...confirmed } : m));
  }

  let replaced = false;
  const next = local.map((m) => {
    if (
      !replaced &&
      (m?.pending === true || m?.offline === true) &&
      sameOutgoingMessage(m, confirmed)
    ) {
      replaced = true;
      const merged = { ...m, ...confirmed };
      delete merged.pending;
      delete merged.offline;
      return merged;
    }
    return m;
  });
  return replaced ? next : [...next, confirmed];
}

export function settleLocalMessage(localMsgs, clientId, patch = {}) {
  const local = Array.isArray(localMsgs) ? localMsgs : [];
  if (!clientId) return local;
  return local.map((m) => (m?.clientId === clientId ? { ...m, ...patch } : m));
}

export function mergeThreadMessages(serverMsgs, localMsgs) {
  const server = Array.isArray(serverMsgs) ? serverMsgs : [];
  const local = Array.isArray(localMsgs) ? localMsgs : [];
  const usedServer = new Set();
  const localUnconfirmed = [];
  for (const lm of local) {
    if (!lm || (lm.pending !== true && lm.offline !== true)) continue;
    const idx = server.findIndex(
      (sm, i) => !usedServer.has(i) && sameOutgoingMessage(lm, sm),
    );
    if (idx >= 0) {
      usedServer.add(idx);
    } else {
      localUnconfirmed.push(lm);
    }
  }
  return [...server, ...localUnconfirmed];
}
