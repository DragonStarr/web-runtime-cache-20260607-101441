// lib/stableMatch.js
// Gale-Shapley stable matching (ТЗ §7 — устойчивый подбор).
// Чистая детерминированная реализация для батч-матчинга.
//
// proposers: { [id]: [receiverId по убыванию предпочтения, ...] }
// receivers: { [id]: [proposerId по убыванию предпочтения, ...] }
// Возвращает стабильное паросочетание без блокирующих пар.
export function galeShapley(proposers, receivers) {
  const next = {} // proposer -> индекс следующего предложения
  const engaged = {} // receiver -> proposer
  const rank = {} // receiver -> { proposerId: ранг }
  for (const r of Object.keys(receivers)) {
    rank[r] = {}
    receivers[r].forEach((p, i) => {
      rank[r][p] = i
    })
  }
  const queue = []
  for (const p of Object.keys(proposers)) {
    next[p] = 0
    queue.push(p)
  }
  while (queue.length) {
    const p = queue.shift()
    const prefs = proposers[p] || []
    if (next[p] >= prefs.length) continue // список исчерпан
    const r = prefs[next[p]++]
    // несуществующий или не ранжирующий p ресивер — пробуем следующего
    if (!(r in receivers) || !(r in rank) || !(p in rank[r])) {
      queue.push(p)
      continue
    }
    const cur = engaged[r]
    if (cur == null) {
      engaged[r] = p
    } else if (rank[r][p] < rank[r][cur]) {
      engaged[r] = p
      queue.push(cur) // бывший партнёр снова свободен
    } else {
      queue.push(p)
    }
  }
  const pairs = []
  for (const r of Object.keys(engaged)) {
    pairs.push({ proposer: engaged[r], receiver: r })
  }
  return { pairs, engaged }
}

// Проверка стабильности: нет блокирующей пары (p, r), которая предпочла бы друг друга.
export function isStable(proposers, receivers, engaged) {
  const partnerOf = {}
  for (const r in engaged) partnerOf[engaged[r]] = r
  const rankOf = (list, x) => {
    const i = (list || []).indexOf(x)
    return i < 0 ? Infinity : i
  }
  for (const p in proposers) {
    const myPartner = partnerOf[p]
    for (const r of proposers[p]) {
      if (rankOf(proposers[p], r) < rankOf(proposers[p], myPartner)) {
        const rPartner = engaged[r]
        if (rPartner == null) return false
        if (rankOf(receivers[r], p) < rankOf(receivers[r], rPartner)) return false
      }
    }
  }
  return true
}
