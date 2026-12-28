import React, { useMemo } from "react";
import "./festive.css";

// Night sky for the fireworks hero: the same hill shapes as the regular dawn
// hero, recoloured as moonlit snow. `children`
// render between the sky and the hills (e.g. the fireworks canvas, so rockets
// rise from behind the hills).
const NIGHT = {
  sky: "linear-gradient(180deg, #0D1221 0%, #171C31 40%, #2F263A 74%, #5A3D36 100%)",
  back: ["#8E99B3", "#5E6984"],
  front: ["#CBD3E3", "#9AA5BD"],
  ridge: "rgba(255, 255, 255, 0.35)",
};

const BACK_HILL = "M0,224 C240,160 480,272 720,240 C960,208 1200,128 1440,192 L1440,320 L0,320 Z";
const FRONT_HILL = "M0,272 C220,224 460,304 720,272 C980,240 1220,288 1440,256 L1440,320 L0,320 Z";

// Deterministic pseudo-random so stars don't jump around between renders.
function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function Stars() {
  const stars = useMemo(() => {
    const rand = mulberry32(2027);
    return Array.from({ length: 70 }, () => ({
      left: `${rand() * 100}%`,
      top: `${rand() * 58}%`,
      size: rand() < 0.15 ? 2.5 : rand() < 0.5 ? 1.6 : 1.1,
      dur: `${2 + rand() * 3}s`,
      delay: `${-rand() * 5}s`,
    }));
  }, []);
  return stars.map((s, i) => (
    <span
      key={i}
      className="festive-star"
      style={{ left: s.left, top: s.top, width: s.size, height: s.size, "--dur": s.dur, "--delay": s.delay }}
    />
  ));
}

function Hill({ d, colors, ridge, id, className, height }) {
  return (
    <svg
      className={`absolute bottom-0 left-0 w-full ${className}`}
      viewBox="0 0 1440 320"
      preserveAspectRatio="none"
      style={{ height }}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={colors[0]} />
          <stop offset="100%" stopColor={colors[1]} />
        </linearGradient>
      </defs>
      <path fill={`url(#${id})`} d={d} />
      {/* soft highlight along the ridge */}
      <path fill="none" stroke={ridge} strokeWidth="3" vectorEffect="non-scaling-stroke" d={d.split(" L")[0]} />
    </svg>
  );
}

export default function WinterBackdrop({ children }) {
  const t = NIGHT;
  return (
    <div className="absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0" style={{ background: t.sky }} />

      <Stars />
      <div className="festive-moon absolute top-[13%] right-[5%] md:top-[11%] md:right-[11%] w-10 h-10 md:w-20 md:h-20 rounded-full"
        style={{ background: "radial-gradient(circle at 38% 36%, #FFF8EA 0%, #F3E6CC 55%, #E3D2B2 100%)" }}
      />

      {children}

      <Hill d={BACK_HILL} colors={t.back} ridge={t.ridge} id="hill-back" className="animate-float-hill" height="38%" />
      <Hill d={FRONT_HILL} colors={t.front} ridge={t.ridge} id="hill-front" className="animate-float-hill2" height="28%" />
    </div>
  );
}
