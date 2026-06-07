import { C } from "../lib/theme";

const CSS = `
@keyframes rd-brand-scan {
  0% { transform: rotate(0deg); opacity: .22; }
  42% { opacity: .78; }
  100% { transform: rotate(360deg); opacity: .22; }
}
@keyframes rd-brand-pin-float {
  0%, 100% { transform: translateY(0) scale(1); }
  50% { transform: translateY(-4px) scale(1.035); }
}
@keyframes rd-brand-person-breathe {
  0%, 100% { transform: translateY(0); filter: brightness(1); }
  50% { transform: translateY(-2px); filter: brightness(1.08); }
}
@keyframes rd-brand-aura {
  0%, 100% { opacity: .6; transform: scale(.94); }
  50% { opacity: .95; transform: scale(1.03); }
}
@media (prefers-reduced-motion: reduce) {
  .rd-brand-scan,
  .rd-brand-pin-float,
  .rd-brand-person-inner,
  .rd-brand-aura { animation: none !important; }
}
`;

function Person({ x, y, color, size, delay }) {
  const head = Math.max(4, size * 0.34);
  const bodyW = size * 0.68;
  const bodyH = size * 0.78;

  return (
    <span
      className="absolute"
      aria-hidden="true"
      style={{
        left: `calc(50% + ${x}px)`,
        top: `calc(50% + ${y}px)`,
        width: size,
        height: size * 1.18,
        transform: "translate(-50%, -50%)",
      }}
    >
      <span
        className="rd-brand-person-inner absolute inset-0"
        style={{
          animation: `rd-brand-person-breathe 3.2s ${delay}ms ease-in-out infinite`,
        }}
      >
        <span
          className="absolute rounded-full"
          style={{
            width: head,
            height: head,
            left: "50%",
            top: 0,
            transform: "translateX(-50%)",
            background:
              "radial-gradient(circle at 36% 26%, rgba(255,255,255,.7), rgba(255,255,255,.12) 35%, transparent 36%), currentColor",
            color,
            boxShadow: "0 4px 10px rgba(0,0,0,.16)",
          }}
        />
        <span
          className="absolute"
          style={{
            width: bodyW,
            height: bodyH,
            left: "50%",
            bottom: 0,
            transform: "translateX(-50%)",
            borderRadius: "48% 48% 40% 40% / 58% 58% 46% 46%",
            background:
              "linear-gradient(150deg, rgba(255,255,255,.34), rgba(255,255,255,.08) 28%, currentColor 72%)",
            color,
            boxShadow:
              "inset 0 1px 0 rgba(255,255,255,.34), 0 6px 12px rgba(0,0,0,.16)",
          }}
        />
      </span>
    </span>
  );
}

export default function BrandMark({ size = 104, compact = false }) {
  const peopleCount = compact ? 6 : 10;
  const orbitRadius = size * (compact ? 0.27 : 0.315);
  const personSize = size * (compact ? 0.092 : 0.105);
  const people = Array.from({ length: peopleCount }, (_, i) => {
    const angle = (i / peopleCount) * Math.PI * 2 - Math.PI / 2;
    return {
      x: Math.cos(angle) * orbitRadius,
      y: Math.sin(angle) * orbitRadius,
      color: i % 4 === 1 ? "var(--c-warning)" : i % 4 === 3 ? "rgba(255,255,255,.86)" : "var(--c-cool)",
      delay: i * 120,
    };
  });

  const wrapStyle = {
    width: size,
    height: size,
    borderRadius: Math.round(size * 0.295),
    background:
      "radial-gradient(92% 78% at 43% 13%, rgba(227,255,251,.98) 0 12%, rgba(140,248,236,.8) 34%, rgba(38,204,188,.72) 56%, rgba(5,55,69,.98) 100%)",
    boxShadow:
      "0 22px 64px rgba(52,226,192,.28), inset 0 1px 0 rgba(255,255,255,.68), inset 0 -22px 42px rgba(2,17,29,.34)",
  };
  const glassStyle = {
    width: size * 0.78,
    height: size * 0.78,
    borderRadius: "999px",
    background:
      "radial-gradient(circle at 34% 18%, rgba(255,255,255,.92), rgba(255,255,255,.28) 24%, rgba(116,246,233,.18) 55%, rgba(4,32,45,.22) 100%)",
    border: "1px solid rgba(255,255,255,.46)",
    boxShadow:
      "inset 0 12px 28px rgba(255,255,255,.38), inset 0 -18px 38px rgba(1,27,39,.24), 0 18px 42px rgba(1,20,30,.18)",
  };
  const ringStyle = {
    border: "1.8px solid rgba(191,255,249,.7)",
    boxShadow: "0 0 18px rgba(52,226,192,.32)",
  };
  const pinOuterStyle = {
    animation: "rd-brand-pin-float 2.6s ease-in-out infinite",
    filter: "drop-shadow(0 12px 18px rgba(255,180,84,.42))",
  };
  const pinStyle = {
    width: size * 0.2,
    height: size * 0.28,
    transform: "rotate(45deg)",
    borderRadius: "50% 50% 56% 56% / 48% 48% 72% 72%",
    background:
      "radial-gradient(circle at 36% 24%, rgba(255,255,255,.55), transparent 30%), linear-gradient(160deg, var(--c-warning), var(--c-warm))",
    boxShadow: "inset 0 1px 0 rgba(255,255,255,.45)",
  };

  return (
    <div
      className="relative flex items-center justify-center overflow-hidden"
      style={wrapStyle}
      role="img"
      aria-label="Рядом"
    >
      <style>{CSS}</style>
      <span
        className="rd-brand-aura absolute rounded-full"
        aria-hidden="true"
        style={{
          width: size * 0.58,
          height: size * 0.58,
          background: "radial-gradient(circle, rgba(255,180,84,.34), transparent 64%)",
          animation: "rd-brand-aura 3.8s ease-in-out infinite",
        }}
      />
      <div className="absolute flex items-center justify-center" style={glassStyle}>
        {[0.28, 0.47, 0.66].map((scale) => (
          <span
            key={scale}
            className="absolute rounded-full"
            aria-hidden="true"
            style={{
              width: size * scale,
              height: size * scale,
              ...ringStyle,
            }}
          />
        ))}
        <span
          className="rd-brand-scan absolute inset-[8%] rounded-full origin-center"
          aria-hidden="true"
          style={{
            background:
              "conic-gradient(from 0deg, transparent 0 78deg, rgba(255,180,84,.92) 86deg, rgba(255,180,84,.12) 112deg, transparent 128deg 360deg)",
            animation: "rd-brand-scan 5.2s linear infinite",
          }}
        />
        <span
          className="absolute rounded-full"
          aria-hidden="true"
          style={{
            width: size * 0.065,
            height: size * 0.065,
            background: C.cool,
            boxShadow: "0 0 14px rgba(52,226,192,.75)",
          }}
        />
        {people.map((p, i) => (
          <Person key={i} {...p} size={personSize} />
        ))}
        <span className="rd-brand-pin-float absolute" aria-hidden="true" style={pinOuterStyle}>
          <span className="block relative" style={pinStyle}>
            <span
              className="absolute rounded-full"
              style={{
                width: size * 0.075,
                height: size * 0.075,
                left: "50%",
                top: "35%",
                transform: "translate(-50%, -50%)",
                backgroundColor: "rgba(255,255,255,.82)",
                boxShadow: "inset 0 1px 2px rgba(0,0,0,.1)",
              }}
            />
          </span>
        </span>
      </div>
    </div>
  );
}
