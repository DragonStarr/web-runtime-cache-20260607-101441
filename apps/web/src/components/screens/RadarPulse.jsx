// RadarPulse v2 — taxi-style broadcast animation (inDrive/Curb).
// Concentric pulsing rings + live blips (random SVG dots) + viewer counter.
// REFERENCE (June 2026):
//   StackOverflow «CSS3 radar pulsate» keyframes (scale+opacity compositor only)
//   Tailwind animate-ping pattern
//   wissile/react-native-pulse-anim (Tinder-like rings)
//   Codepen «Radar Blips» (random SVG circle positions)
// prefers-reduced-motion: rings/blips disabled, icon static.
import { useEffect, useRef, useState } from "react";
import { Radar } from "lucide-react";
import { C } from "../../lib/theme";

const KF =
  "@keyframes ryadomRing{" +
  "0%{transform:scale(0.3);opacity:0.55}" +
  "65%{opacity:0.12}" +
  "100%{transform:scale(1);opacity:0}}" +
  "@keyframes ryadomCore{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}" +
  "@keyframes ryadomBlip{0%{r:2;opacity:0.9}60%{opacity:0.3}100%{r:8;opacity:0}}" +
  "@keyframes ryadomCountIn{0%{transform:translateY(4px);opacity:0}100%{transform:translateY(0);opacity:1}}" +
  "@media(prefers-reduced-motion:reduce){" +
  ".rr-ring,.rr-blip{animation:none!important;opacity:.1!important}" +
  ".rr-core{animation:none!important}" +
  "}";

function mkBlip(size) {
  var minR = size * 0.15;
  var maxR = size * 0.38;
  var r = minR + Math.random() * (maxR - minR);
  var a = Math.random() * 2 * Math.PI;
  return { cx: size / 2 + r * Math.cos(a), cy: size / 2 + r * Math.sin(a) };
}

export default function RadarPulse(props) {
  var label = props.label !== undefined ? props.label : "Предлагаем тебя людям рядом\u2026";
  var sub = props.sub;
  var size = props.size !== undefined ? props.size : 220;
  var viewerCount = props.viewerCount !== undefined ? props.viewerCount : null;

  var blipState = useState([]);
  var blips = blipState[0];
  var setBlips = blipState[1];

  var countState = useState(viewerCount);
  var displayCount = countState[0];
  var setDisplayCount = countState[1];

  var keyState = useState(0);
  var countKey = keyState[0];
  var setCountKey = keyState[1];

  var idRef = useRef(0);

  useEffect(function () {
    function spawn() {
      var id = ++idRef.current;
      var pos = mkBlip(size);
      setBlips(function (prev) { return prev.slice(-4).concat([Object.assign({ id: id }, pos)]); });
      setTimeout(function () {
        setBlips(function (prev) { return prev.filter(function (b) { return b.id !== id; }); });
      }, 1400);
    }
    spawn();
    var iv = setInterval(spawn, 1900);
    return function () { clearInterval(iv); };
  }, [size]);

  useEffect(function () {
    if (viewerCount !== displayCount) {
      setDisplayCount(viewerCount);
      setCountKey(function (k) { return k + 1; });
    }
  }, [viewerCount]); // eslint-disable-line

  var half = size / 2;

  var wrapSt = { width: size, height: size, position: "relative" };
  var svgSt = { position: "absolute", top: 0, left: 0, pointerEvents: "none" };
  var ringBase = {
    position: "absolute",
    width: size, height: size, top: 0, left: 0,
    borderRadius: "50%",
    border: "2px solid " + C.cool,
    animationName: "ryadomRing",
    animationDuration: "2.6s",
    animationTimingFunction: "cubic-bezier(0.2,0.6,0.35,1)",
    animationIterationCount: "infinite",
  };
  var coreSt = {
    position: "absolute",
    top: half - 44, left: half - 44,
    width: 88, height: 88,
    borderRadius: "50%",
    display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column",
    backgroundColor: "color-mix(in srgb, var(--c-cool) 18%, transparent)",
    color: C.cool,
    animationName: "ryadomCore",
    animationDuration: "2.6s",
    animationIterationCount: "infinite",
  };
  var blipSt = {
    animationName: "ryadomBlip",
    animationDuration: "1.4s",
    animationTimingFunction: "ease-out",
    animationFillMode: "both",
  };
  var labelSt = { color: C.text };
  var subSt = { color: C.muted };
  var cntSt = {
    color: C.cool, fontSize: 11, fontWeight: 700, marginTop: 2,
    animationName: "ryadomCountIn", animationDuration: "0.35s", animationFillMode: "both",
  };

  return (
    <div className="flex flex-col items-center justify-center py-4" role="status" aria-live="polite">
      <style>{KF}</style>
      <div style={wrapSt}>
        {[0, 0.85, 1.7].map(function (delay, i) {
          return (
            <span key={i} className="rr-ring" style={Object.assign({}, ringBase, { animationDelay: delay + "s" })} />
          );
        })}
        <svg width={size} height={size} style={svgSt} aria-hidden="true">
          {blips.map(function (b) {
            return (
              <circle key={b.id} className="rr-blip" cx={b.cx} cy={b.cy} r={2} fill={C.warm} style={blipSt} />
            );
          })}
        </svg>
        <div className="rr-core" style={coreSt}>
          <Radar size={30} />
          {displayCount !== null && (
            <span key={countKey} style={cntSt}>{displayCount}</span>
          )}
        </div>
      </div>
      <p className="font-manrope font-semibold text-[15px] mt-3 text-center" style={labelSt}>{label}</p>
      {sub ? <p className="font-manrope text-[12.5px] mt-1 text-center" style={subSt}>{sub}</p> : null}
    </div>
  );
}
