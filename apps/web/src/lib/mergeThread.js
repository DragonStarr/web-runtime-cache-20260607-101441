// Слияние треда чата при поллинге без realtime-сокета.
// Сервер — источник правды; локальные «pending»-сообщения (отправленные, но ещё
// не подтверждённые сервером) сохраняются, чтобы они не мигали и не исчезали
// между опросами сервера. Это и есть корень бывшего «косяка с задержкой по ответам».
export function mergeThreadMessages(serverMsgs, localMsgs) {
  const server = Array.isArray(serverMsgs) ? serverMsgs : [];
  const local = Array.isArray(localMsgs) ? localMsgs : [];
  const stillPending = local.filter(
    (lm) =>
      lm &&
      lm.pending === true &&
      !server.some((sm) => sm && sm.from === "me" && sm.text === lm.text),
  );
  return [...server, ...stillPending];
}
