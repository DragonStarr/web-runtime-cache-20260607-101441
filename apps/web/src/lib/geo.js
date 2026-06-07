// Гео-математика «Рядом».
// РЕАЛЬНЫЙ Planar Laplace (geo-indistinguishability, алгоритм Location Guard),
// НЕ случайный jitter. + грид-ячейки (стаб H3 res 8) + k-анонимность.
import { latLngToCell as h3LatLngToCell, gridDisk } from "h3-js";

export const MOSCOW = { lat: 55.7558, lng: 37.6173 };
const EARTH_R = 6378137; // метры

// --- Lambert W (нижняя ветка -1), численно (порт из Location Guard) ---
function lambertWm1(x) {
  if (x === -1 / Math.E) return -1;
  if (x < -1 / Math.E) x = -1 / Math.E; // клампим к области определения
  // стартовое приближение для ветки -1
  const q = Math.log(-x);
  const p = Math.log(-q);
  let w = q - p + p / q + (p * (p - 2)) / (2 * q * q);
  // Ньютон–Рафсон
  for (let i = 0; i < 40; i++) {
    const e = Math.exp(w);
    const f = w * e - x;
    const wNext = w - f / (e * (w + 1) - ((w + 2) * f) / (2 * w + 2));
    if (Math.abs(wNext - w) < 1e-12) {
      w = wNext;
      break;
    }
    w = wNext;
  }
  return w;
}

// Обратная функция распределения радиуса для полярного Лапласа
function inverseCumulativeGamma(epsilon, z) {
  const x = (z - 1) / Math.E;
  return -(lambertWm1(x) + 1) / epsilon; // радиус в метрах
}

// Сдвиг точки на вектор (расстояние в метрах, угол) -> новые lat/lng
function addVectorToPos(lat, lng, distance, angle) {
  const dLat = (distance * Math.cos(angle)) / EARTH_R;
  const dLng =
    (distance * Math.sin(angle)) / (EARTH_R * Math.cos((Math.PI / 180) * lat));
  return {
    lat: lat + (dLat * 180) / Math.PI,
    lng: lng + (dLng * 180) / Math.PI,
  };
}

// Главная функция приватности: фаззинг координат на КЛИЕНТЕ.
// epsilon ≈ 0.005 -> масштаб шума ~200м -> зона 300–700м.
export function planarLaplace(lat, lng, epsilon = 0.005) {
  const theta = Math.random() * 2 * Math.PI;
  const z = Math.random();
  const r = inverseCumulativeGamma(epsilon, z);
  return addVectorToPos(lat, lng, r, theta);
}

// Радиус зоны для отрисовки (метры) — производный от масштаба шума.
export function zoneRadius(epsilon = 0.005) {
  // 1/epsilon = характерный масштаб; ограничиваем 300–700м.
  const base = 1 / epsilon;
  return Math.min(700, Math.max(300, Math.round(base * 1.6)));
}

// --- H3-ячейка: res 8 даёт районную приватную зону вместо точной координаты. ---
export const H3_RESOLUTION = 8;

export function latLngToCell(lat, lng, resolution = H3_RESOLUTION) {
  return h3LatLngToCell(lat, lng, resolution);
}

export function nearbyCells(cell, radius = 1) {
  if (!cell) return [];
  return gridDisk(cell, Math.max(0, Math.trunc(Number(radius)) || 0));
}

// Гаверсинус, метры
export function haversine(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.sqrt(h));
}

// Форматирование расстояния по-русски (зона, не точка)
export function formatZone(meters) {
  if (meters < 950) {
    const rounded = Math.max(100, Math.round(meters / 50) * 50);
    return `≈ ${rounded}\u2009м`;
  }
  return `≈ ${(meters / 1000).toFixed(1)}\u2009км`;
}

// k-анонимность: показываем ячейку только если в ней >= MIN_K людей.
// Прод-дефолт = 3 (приватность: не раскрываем одиночную анкету в ячейке).
// Демо/preview может опустить до 1 через GEO_MIN_K, чтобы карта на малой
// плотности сид-анкет не была пустой. typeof-guard — geo.js импортируется и на
// клиенте (Vite), где process может быть не определён.
const _envMinK =
  typeof process !== "undefined" && process.env
    ? Number(process.env.GEO_MIN_K)
    : NaN;
export const MIN_K = Math.max(1, _envMinK || 3);
