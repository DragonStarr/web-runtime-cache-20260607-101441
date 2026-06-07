// Скорость и режим перемещения друга — фишка Zenly/Bump/Blink ("see your friend's speed").
// Чистая логика: считаем по геоточкам + времени, сглаживаем по треку, навешиваем ярлык.
// Приватность: показываем грубый режим ("идёт/едет"), а не сырые координаты.

const EARTH_R = 6371000;
function toRad(d) {
  return (d * Math.PI) / 180;
}

export function haversineMeters(a, b) {
  if (!a || !b) return 0;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// м/с между двумя сэмплами вида {lat,lng,t} (t — мс).
export function speedMetersPerSec(p1, p2) {
  if (!p1 || !p2) return 0;
  const dt = (p2.t - p1.t) / 1000;
  if (!(dt > 0)) return 0;
  return haversineMeters(p1, p2) / dt;
}

export function kmh(metersPerSec) {
  return Math.max(0, (metersPerSec || 0) * 3.6);
}

export const MOVE_MODES = [
  { id: "still", maxKmh: 1.2, label: "На месте", icon: "🧍" },
  { id: "walk", maxKmh: 7, label: "Идёт пешком", icon: "🚶" },
  { id: "run", maxKmh: 16, label: "Бежит", icon: "🏃" },
  { id: "bike", maxKmh: 35, label: "На велосипеде", icon: "🚲" },
  { id: "drive", maxKmh: Infinity, label: "В пути", icon: "🚗" },
];

export function classifyMovement(speedKmh) {
  const v = Number.isFinite(speedKmh) ? Math.max(0, speedKmh) : 0;
  const mode = MOVE_MODES.find((m) => v <= m.maxKmh) || MOVE_MODES[MOVE_MODES.length - 1];
  return { id: mode.id, label: mode.label, icon: mode.icon, kmh: Math.round(v) };
}

// Среднее по последним сэмплам трека (сглаживание GPS-джиттера).
export function movementFromTrack(track = []) {
  const pts = (track || [])
    .filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Number.isFinite(p.t))
    .slice(-5);
  if (pts.length < 2) return classifyMovement(0);
  let dist = 0;
  let dt = 0;
  for (let i = 1; i < pts.length; i++) {
    dist += haversineMeters(pts[i - 1], pts[i]);
    dt += (pts[i].t - pts[i - 1].t) / 1000;
  }
  if (!(dt > 0)) return classifyMovement(0);
  return classifyMovement(kmh(dist / dt));
}

export function formatSpeed(speedKmh) {
  const v = Number.isFinite(speedKmh) ? Math.max(0, speedKmh) : 0;
  if (v < 1.2) return "на месте";
  return `~${Math.round(v)} км/ч`;
}
