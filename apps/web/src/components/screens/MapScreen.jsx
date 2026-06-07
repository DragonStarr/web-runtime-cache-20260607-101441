// Реальная карта на MapLibre GL (растровые тайлы CARTO/OSM, без API-ключа).
// Зоны приватности рисуются честно — геодезическими кругами в метрах (фаззинг + k-anon).
// Клик по зоне открывает кандидата. Есть UI-фильтры возраст/радиус и переключатель тем.
import { useEffect, useRef, useState, useCallback } from "react";
import { useApp } from "../../lib/store";
import { C, TOPICS } from "../../lib/theme";
import { MOSCOW, zoneRadius, formatZone, haversine } from "../../lib/geo";
import { rankCandidates } from "../../lib/matching";
import { SEED_USERS } from "../../lib/seed";
import {
  Users,
  EyeOff,
  SlidersHorizontal,
  Crosshair,
  MapPinOff,
  X,
  Radar,
  Globe2,
  Map as MapIcon,
} from "lucide-react";

// Подложки без ключа (CARTO на базе OpenStreetMap). Тема выбирает тёмную/светлую.
const T = "/{z}/{x}/{y}.png";
const TILES_DARK = [
  "https://a.basemaps.cartocdn.com/dark_all" + T,
  "https://b.basemaps.cartocdn.com/dark_all" + T,
  "https://c.basemaps.cartocdn.com/dark_all" + T,
];
const TILES_LIGHT = [
  "https://a.basemaps.cartocdn.com/light_all" + T,
  "https://b.basemaps.cartocdn.com/light_all" + T,
  "https://c.basemaps.cartocdn.com/light_all" + T,
];

function rasterStyle(theme, projectionType = "mercator") {
  const style = {
    version: 8,
    projection: { type: projectionType },
    sources: {
      base: {
        type: "raster",
        tiles: theme === "light" ? TILES_LIGHT : TILES_DARK,
        tileSize: 256,
        attribution: "\u00a9 OpenStreetMap \u00b7 \u00a9 CARTO",
      },
    },
    layers: [{ id: "base", type: "raster", source: "base" }],
    sky: {
      "atmosphere-blend": [
        "interpolate",
        ["linear"],
        ["zoom"],
        0,
        1,
        5,
        0.8,
        7,
        0,
      ],
    },
    light: {
      anchor: "map",
      position: [1.5, 90, 80],
    },
  };
  return style;
}

// Геодезический круг (полигон) для зоны приватности заданного радиуса в метрах.
function circlePolygon(lng, lat, radiusM, steps) {
  const n = steps || 48;
  const coords = [];
  const dLat = radiusM / 111320;
  const dLng = radiusM / (111320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * Math.PI;
    coords.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return [coords];
}

function topicColor(t) {
  const found = TOPICS.find((x) => x.id === t);
  return found ? found.color : C.cool;
}

function emptyFC() {
  return { type: "FeatureCollection", features: [] };
}

function buildGeo(users, radiusM) {
  const polys = {
    type: "FeatureCollection",
    features: users.map((u) => ({
      type: "Feature",
      properties: { id: String(u.id), color: topicColor(u.topic) },
      geometry: {
        type: "Polygon",
        coordinates: circlePolygon(u.fuzzedLng, u.fuzzedLat, radiusM),
      },
    })),
  };
  const pts = {
    type: "FeatureCollection",
    features: users.map((u) => ({
      type: "Feature",
      properties: { id: String(u.id), color: topicColor(u.topic) },
      geometry: { type: "Point", coordinates: [u.fuzzedLng, u.fuzzedLat] },
    })),
  };
  return { polys, pts };
}

// Точки presence «кто рядом сейчас» — центроиды k-анон ячеек (count людей онлайн).
function buildPresence(cells) {
  return {
    type: "FeatureCollection",
    features: (cells || []).map((c) => ({
      type: "Feature",
      properties: { count: c.count, cell: c.cell },
      geometry: { type: "Point", coordinates: [c.lng, c.lat] },
    })),
  };
}

function localGeoFallback({ center, topic, ageMin, ageMax, radius }) {
  const maxRadius = Number(radius) || 6000;
  const users = SEED_USERS.map((u) => {
    const loc = { lat: u.trueLat, lng: u.trueLng };
    const distance = Math.round(haversine(center, loc));
    return {
      ...u,
      photo: null,
      fuzzedLat: loc.lat,
      fuzzedLng: loc.lng,
      distance,
      online: Date.now() - u.lastActive < 3.6e6,
      kAnon: true,
    };
  })
    .filter((u) => u.distance <= maxRadius)
    .filter((u) => (topic && topic !== "all" ? u.topic === topic : true))
    .filter((u) => (ageMin ? u.age >= Number(ageMin) : true))
    .filter((u) => (ageMax ? u.age <= Number(ageMax) : true));

  return {
    users,
    viewerSignals: null,
    minK: 1,
    retrievedRadius: maxRadius,
    presence: {
      online: users.filter((u) => u.online).length,
      total: users.length,
    },
  };
}

export default function MapScreen() {
  const {
    topic,
    setTopic,
    geo,
    openCandidate,
    me,
    theme,
    filters,
    setFilters,
    setTab,
  } = useApp();
  const center = geo.fuzzedLoc || MOSCOW;

  const [data, setData] = useState({
    users: [],
    presence: { online: 0, total: 0 },
    minK: 1,
  });
  const [presence, setPresence] = useState({ cells: [], onlineNearby: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showFilters, setShowFilters] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [mapMode, setMapMode] = useState("city");

  const mapEl = useRef(null);
  const mapRef = useRef(null);
  const mlRef = useRef(null);
  const meMarker = useRef(null);
  const visibleRef = useRef([]);
  const projectionRef = useRef("mercator");

  const f = filters || { ageMin: 18, ageMax: 99, radius: 6000 };
  const isGlobe = mapMode === "world";

  // k-anon уже посчитан на сервере (u.kAnon); затем реципрокное ранжирование.
  // viewerSignals (история лайков) с сервера → зритель получает RECON-сигналы,
  // у кандидатов signals уже проставлены сервером.
  const visibleRaw = (data.users || []).filter((u) => u.kAnon);
  const viewer = data.viewerSignals
    ? { ...me, signals: data.viewerSignals }
    : me;
  const visible = rankCandidates(viewer, visibleRaw, {
    topic,
    maxRadiusM: f.radius,
    ageMin: f.ageMin,
    ageMax: f.ageMax,
  });
  visibleRef.current = visible;
  const hiddenByK = (data.users || []).length - visibleRaw.length;
  const zoneR = zoneRadius(geo.epsilon);

  // Загрузка ближайших (фаззи-коорды + k-anon + фильтры)
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/geo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          center,
          topic,
          ageMin: f.ageMin,
          ageMax: f.ageMax,
          radius: f.radius,
          whoCanSee: geo.whoCanSee,
          ghostMode: geo.ghostMode,
        }),
      });
      if (!res.ok) throw new Error("geo " + res.status);
      const json = await res.json();
      setData(json);
    } catch (e) {
      if (import.meta.env.DEV) {
        setData(
          localGeoFallback({
            center,
            topic,
            ageMin: f.ageMin,
            ageMax: f.ageMax,
            radius: f.radius,
          }),
        );
        return;
      }
      setError("Не удалось загрузить карту. Попробуй ещё раз.");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    center.lat,
    center.lng,
    topic,
    f.ageMin,
    f.ageMax,
    f.radius,
    geo.whoCanSee,
    geo.ghostMode,
  ]);

  useEffect(() => {
    load();
  }, [load]);

  // Presence heartbeat: каждые ~30с шлём своё присутствие и тянем онлайн-ячейки.
  useEffect(() => {
    if (geo.ghostMode) {
      setPresence({ cells: [], onlineNearby: 0 });
      return;
    }
    let stop = false;
    const beat = async () => {
      try {
        const res = await fetch("/api/presence", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ center, radius: f.radius }),
        });
        if (!res.ok) return;
        const json = await res.json();
        if (!stop)
          setPresence({
            cells: json.cells || [],
            onlineNearby: json.onlineNearby || 0,
          });
      } catch {
        /* офлайн — не критично */
      }
    };
    beat();
    const id = setInterval(beat, 30000);
    return () => {
      stop = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center.lat, center.lng, f.radius, geo.ghostMode]);

  // Накладываем источники/слои поверх стиля (вызывается на каждый style.load)
  const addOverlays = useCallback(
    (map) => {
      if (!map.getSource("zones"))
        map.addSource("zones", { type: "geojson", data: emptyFC() });
      if (!map.getSource("people"))
        map.addSource("people", { type: "geojson", data: emptyFC() });
      if (!map.getLayer("zones-fill"))
        map.addLayer({
          id: "zones-fill",
          type: "fill",
          source: "zones",
          paint: { "fill-color": ["get", "color"], "fill-opacity": 0.16 },
        });
      if (!map.getLayer("zones-line"))
        map.addLayer({
          id: "zones-line",
          type: "line",
          source: "zones",
          paint: {
            "line-color": ["get", "color"],
            "line-width": 1.5,
            "line-opacity": 0.55,
          },
        });
      if (!map.getLayer("people-dot"))
        map.addLayer({
          id: "people-dot",
          type: "circle",
          source: "people",
          paint: {
            "circle-radius": 6,
            "circle-color": ["get", "color"],
            "circle-stroke-width": 2,
            "circle-stroke-color": "#ffffff",
          },
        });
      if (!map.getSource("presence"))
        map.addSource("presence", { type: "geojson", data: emptyFC() });
      if (!map.getLayer("presence-pulse"))
        map.addLayer(
          {
            id: "presence-pulse",
            type: "circle",
            source: "presence",
            paint: {
              "circle-radius": [
                "interpolate",
                ["linear"],
                ["get", "count"],
                1,
                10,
                20,
                30,
              ],
              "circle-color": "#34E2C0",
              "circle-opacity": 0.18,
              "circle-stroke-color": "#34E2C0",
              "circle-stroke-width": 1.5,
              "circle-stroke-opacity": 0.5,
            },
          },
          "zones-fill",
        );
      const built = buildGeo(visibleRef.current, zoneR);
      const zs = map.getSource("zones");
      const ps = map.getSource("people");
      if (zs) zs.setData(built.polys);
      if (ps) ps.setData(built.pts);
    },
    [zoneR],
  );

  // Инициализация карты (один раз)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const ml = await import("maplibre-gl");
        await import("maplibre-gl/dist/maplibre-gl.css");
        if (cancelled || !mapEl.current) return;
        const maplibregl = ml.default || ml;
        mlRef.current = maplibregl;
        const map = new maplibregl.Map({
          container: mapEl.current,
          style: rasterStyle(theme, projectionRef.current),
          center: [center.lng, center.lat],
          zoom: 13,
          dragRotate: true,
          pitchWithRotate: true,
          canvasContextAttributes: { antialias: true },
        });
        mapRef.current = map;

        const openByFeature = (e) => {
          const ft = e.features && e.features[0];
          if (!ft) return;
          const id = ft.properties && ft.properties.id;
          const u = visibleRef.current.find((x) => String(x.id) === String(id));
          if (u) openCandidate(u);
        };
        map.on("click", "people-dot", openByFeature);
        map.on("click", "zones-fill", openByFeature);
        map.on("mouseenter", "people-dot", () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "people-dot", () => {
          map.getCanvas().style.cursor = "";
        });

        // style.load срабатывает на старте и после каждого setStyle (смена темы).
        map.on("style.load", () => {
          if (cancelled) return;
          const projectionType = projectionRef.current;
          map.setProjection({ type: projectionType });
          addOverlays(map);
          setMapReady(true);
        });
      } catch (e) {
        if (!cancelled) setMapError(true);
      }
    })();
    return () => {
      cancelled = true;
      if (meMarker.current) {
        meMarker.current.remove();
        meMarker.current = null;
      }
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Маркер "я" в центре зоны
  useEffect(() => {
    const map = mapRef.current;
    const maplibregl = mlRef.current;
    if (!map || !mapReady || !maplibregl) return;
    if (meMarker.current) meMarker.current.remove();
    const el = document.createElement("div");
    el.style.width = "16px";
    el.style.height = "16px";
    el.style.borderRadius = "9999px";
    el.style.background = C.warm;
    el.style.border = "3px solid #fff";
    el.style.boxShadow = "0 0 0 7px rgba(255,106,61,0.22)";
    meMarker.current = new maplibregl.Marker({ element: el })
      .setLngLat([center.lng, center.lat])
      .addTo(map);
  }, [mapReady, center.lat, center.lng]);

  // Обновляем данные зон при изменении выборки
  const sig = visible
    .map((u) => u.id + ":" + u.fuzzedLat + ":" + u.fuzzedLng)
    .join("|");
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const built = buildGeo(visible, zoneR);
    const zs = map.getSource("zones");
    const ps = map.getSource("people");
    if (zs) zs.setData(built.polys);
    if (ps) ps.setData(built.pts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, mapReady, zoneR]);

  // Обновляем presence-слой при изменении набора ячеек.
  const presSig = (presence.cells || [])
    .map((c) => c.cell + ":" + c.count)
    .join("|");
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const src = map.getSource("presence");
    if (src) src.setData(buildPresence(presence.cells));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presSig, mapReady]);

  // Лёгкая пульсация presence-точек (как у Zenly: «живые» точки онлайн рядом).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    let raf;
    const t0 =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    const tick = (t) => {
      if (!mapRef.current) return;
      const phase = (Math.sin((t - t0) / 600) + 1) / 2; // 0..1
      try {
        if (map.getLayer("presence-pulse")) {
          map.setPaintProperty(
            "presence-pulse",
            "circle-opacity",
            0.12 + phase * 0.18,
          );
          map.setPaintProperty(
            "presence-pulse",
            "circle-stroke-opacity",
            0.3 + phase * 0.4,
          );
        }
      } catch {
        /* слой ещё не готов */
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mapReady]);

  // Смена темы → меняем подложку (overlay re-added в style.load)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    map.setStyle(rasterStyle(theme, projectionRef.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);

  const recenter = () => {
    const map = mapRef.current;
    if (map) {
      projectionRef.current = "mercator";
      setMapMode("city");
      map.setProjection({ type: "mercator" });
      map.flyTo({ center: [center.lng, center.lat], zoom: 13, speed: 1.4 });
    }
  };

  const toggleProjection = () => {
    const map = mapRef.current;
    if (!map) return;
    const nextMode = isGlobe ? "city" : "world";
    const projectionType = nextMode === "world" ? "globe" : "mercator";
    projectionRef.current = projectionType;
    setMapMode(nextMode);
    map.setProjection({ type: projectionType });
    map.flyTo({
      center: [center.lng, center.lat],
      zoom: nextMode === "world" ? 2.15 : 13,
      pitch: nextMode === "world" ? 12 : 0,
      bearing: 0,
      duration: 1250,
      essential: true,
    });
  };

  // Стили (const, чтобы не плодить inline-объекты в JSX)
  const panelStyle = {
    backgroundColor: C.surface,
    border: "1px solid " + C.hairline,
  };
  const cardStyle = {
    backgroundColor: C.card,
    border: "1px solid " + C.hairline,
  };
  const titleStyle = { color: C.text };
  const subStyle = { color: C.text2 };
  const mutedStyle = { color: C.muted };
  const fabStyle = {
    backgroundColor: C.surface,
    border: "1px solid " + C.hairline,
    color: C.text,
  };
  const ghostBannerStyle = {
    backgroundColor: "rgba(107,113,128,0.16)",
    border: "1px solid " + C.hairline,
  };

  const topics = [{ id: "all", label: "Все", color: C.cool }, ...TOPICS];

  return (
    <div className="relative flex-1 overflow-hidden">
      <div ref={mapEl} className="absolute inset-0" />

      {mapError && (
        <div className="absolute inset-0 flex items-center justify-center px-8 text-center">
          <p className="font-manrope text-[13px]" style={subStyle}>
            Карта подгрузится на боевом домене (нужен доступ к тайлам). Ниже —
            список зон рядом.
          </p>
        </div>
      )}

      {/* Верхняя панель: темы + фильтры */}
      <div className="absolute top-0 left-0 right-0 px-3 pt-3 pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="flex-1 flex gap-2 overflow-x-auto no-scrollbar py-1">
            {topics.map((t) => {
              const on = topic === t.id;
              const pillStyle = on
                ? {
                    backgroundColor: t.color,
                    color: "#0A0C12",
                    border: "1px solid " + t.color,
                  }
                : {
                    backgroundColor: C.surface,
                    color: C.text2,
                    border: "1px solid " + C.hairline,
                  };
              return (
                <button
                  key={t.id}
                  onClick={() => setTopic(t.id)}
                  aria-pressed={on}
                  className="shrink-0 px-3.5 h-9 rounded-full font-manrope text-[13px] font-semibold active:scale-95 transition-transform"
                  style={pillStyle}
                >
                  {t.label || t.name}
                </button>
              );
            })}
          </div>
          <button
            onClick={() => setShowFilters((v) => !v)}
            className="shrink-0 w-9 h-9 rounded-full flex items-center justify-center"
            style={fabStyle}
            aria-label="Фильтры"
          >
            <SlidersHorizontal size={18} />
          </button>
        </div>

        {showFilters && (
          <div
            className="mt-2 p-4 rounded-[18px] pointer-events-auto"
            style={panelStyle}
          >
            <div className="flex items-center justify-between mb-3">
              <p
                className="font-manrope font-semibold text-[14px]"
                style={titleStyle}
              >
                Фильтры
              </p>
              <button onClick={() => setShowFilters(false)} style={mutedStyle}>
                <X size={18} />
              </button>
            </div>

            <label className="font-manrope text-[12px]" style={subStyle}>
              Возраст: {f.ageMin}–{f.ageMax}
            </label>
            <div className="flex items-center gap-2 mt-1 mb-3">
              <input
                type="range"
                min={18}
                max={80}
                value={f.ageMin}
                onChange={(e) =>
                  setFilters({
                    ageMin: Math.min(Number(e.target.value), f.ageMax),
                  })
                }
                className="flex-1"
              />
              <input
                type="range"
                min={18}
                max={80}
                value={f.ageMax}
                onChange={(e) =>
                  setFilters({
                    ageMax: Math.max(Number(e.target.value), f.ageMin),
                  })
                }
                className="flex-1"
              />
            </div>

            <label className="font-manrope text-[12px]" style={subStyle}>
              Радиус: {formatZone(f.radius)}
            </label>
            <input
              type="range"
              min={300}
              max={15000}
              step={100}
              value={f.radius}
              onChange={(e) => setFilters({ radius: Number(e.target.value) })}
              className="w-full mt-1"
            />
          </div>
        )}
      </div>

      {/* Кнопка рецентра */}
      <button
        onClick={recenter}
        className="absolute right-3 bottom-[170px] w-11 h-11 rounded-full flex items-center justify-center shadow-lg"
        style={fabStyle}
        aria-label="Я в центре"
      >
        <Crosshair size={20} />
      </button>

      <button
        onClick={() => setTab("search")}
        className="absolute right-3 bottom-[224px] h-11 px-3 rounded-full flex items-center gap-2 shadow-lg font-manrope text-[13px] font-semibold active:scale-95 transition-transform"
        style={{ backgroundColor: C.cool, color: "#06231D" }}
      >
        <Radar size={18} />
        Позвать рядом
      </button>

      <button
        onClick={toggleProjection}
        aria-label={isGlobe ? "Карта города" : "3D мир"}
        aria-pressed={isGlobe}
        className="absolute left-3 bottom-[224px] h-11 px-3 rounded-full flex items-center gap-2 shadow-lg font-manrope text-[13px] font-semibold active:scale-95 transition-transform"
        style={{
          backgroundColor: isGlobe ? C.warning : C.surface,
          border: "1px solid " + (isGlobe ? C.warning : C.hairline),
          color: isGlobe ? "#201505" : C.text,
        }}
      >
        {isGlobe ? <MapIcon size={18} /> : <Globe2 size={18} />}
        {isGlobe ? "Карта города" : "3D мир"}
      </button>

      {/* Нижняя сводка + горизонтальный список зон */}
      <div className="absolute left-0 right-0 bottom-0 p-3 pointer-events-none">
        {geo.ghostMode && (
          <div
            className="mb-2 px-3 py-2 rounded-xl flex items-center gap-2 pointer-events-auto"
            style={ghostBannerStyle}
          >
            <EyeOff size={14} color={C.text2} />
            <p className="font-manrope text-[12px]" style={subStyle}>
              Режим-призрак включён — тебя не видно на карте.
            </p>
          </div>
        )}

        <div
          className="mb-2 px-3 py-2 rounded-xl flex items-center gap-2 pointer-events-auto"
          style={cardStyle}
        >
          <Users size={14} color={C.cool} />
          <p className="font-manrope text-[12px]" style={subStyle}>
            {loading
              ? "Ищу людей рядом…"
              : error
                ? error
                : `${visible.length} рядом · онлайн ${data.presence?.online ?? 0}` +
                  (presence.onlineNearby > 0
                    ? ` · сейчас ${presence.onlineNearby}`
                    : "") +
                  (hiddenByK > 0 ? ` · скрыто k-анон: ${hiddenByK}` : "")}
          </p>
        </div>

        {!loading && !error && visible.length === 0 && (
          <div
            className="px-3 py-3 rounded-xl flex items-center gap-2 pointer-events-auto"
            style={cardStyle}
          >
            <MapPinOff size={16} color={C.muted} />
            <p className="font-manrope text-[13px]" style={subStyle}>
              Пока никого по этим фильтрам. Расширь радиус или возраст.
            </p>
          </div>
        )}

        {visible.length > 0 && (
          <div className="flex gap-2 overflow-x-auto no-scrollbar pointer-events-auto pb-1">
            {visible.map((u) => {
              const dot = { backgroundColor: topicColor(u.topic) };
              return (
                <button
                  key={u.id}
                  onClick={() => openCandidate(u)}
                  className="shrink-0 w-[150px] text-left p-3 rounded-[16px] active:scale-[.98] transition-transform"
                  style={cardStyle}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-2.5 h-2.5 rounded-full" style={dot} />
                    <p
                      className="font-manrope font-semibold text-[14px] truncate"
                      style={titleStyle}
                    >
                      {u.name}, {u.age}
                    </p>
                  </div>
                  <p
                    className="font-manrope text-[12px] truncate"
                    style={subStyle}
                  >
                    {u.status || "рядом"}
                  </p>
                  <p
                    className="font-manrope text-[11px] mt-1"
                    style={mutedStyle}
                  >
                    {formatZone(u.distance)} · {u.online ? "онлайн" : "недавно"}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
