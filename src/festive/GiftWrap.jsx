import React, { useEffect, useMemo, useRef } from "react";
import { motion } from "framer-motion";
import "./festive.css";

// Kraft-paper gift wrap over a project card. Click anywhere (or pull the bow
// down) to unwrap: the ribbon slides off, the paper tears in two and falls
// away with a little confetti, then the card underneath is live.
const RADIUS = 16;
const KRAFT = {
  backgroundColor: "#C9A27E",
  backgroundImage:
    "repeating-linear-gradient(135deg, rgba(255,255,255,0.07) 0 6px, rgba(0,0,0,0.035) 6px 12px)," +
    "radial-gradient(rgba(90,60,30,0.14) 1px, transparent 1.4px)",
  backgroundSize: "auto, 7px 7px",
  boxShadow: "inset 0 0 0 1px rgba(90,60,30,0.12), inset 0 -18px 30px rgba(90,60,30,0.08)",
};
const RIBBON_V = "linear-gradient(90deg, #A85F2C, #C4763A 30%, #D98A4A 50%, #C4763A 70%, #A85F2C)";
const RIBBON_H = "linear-gradient(180deg, #A85F2C, #C4763A 30%, #D98A4A 50%, #C4763A 70%, #A85F2C)";
const CONFETTI = ["#C4763A", "#F4C590", "#D9604C", "#5E7B5A", "#FBF3E4"];

// Zig-zag tear line splitting the paper into two halves that tile exactly.
const TEETH = 12;
const TEAR = Array.from({ length: TEETH + 1 }, (_, i) => [i % 2 ? 53 : 47, (i / TEETH) * 100]);
const LEFT = `polygon(0% 0%, ${TEAR.map(([x, y]) => `${x}% ${y}%`).join(", ")}, 0% 100%)`;
const RIGHT = `polygon(${TEAR[0][0]}% 0%, 100% 0%, 100% 100%, ${[...TEAR].reverse().map(([x, y]) => `${x}% ${y}%`).join(", ")})`;

function Bow() {
  return (
    <svg width="74" height="46" viewBox="0 0 74 46" aria-hidden="true">
      <path d="M37 22 C24 4, 4 6, 8 20 C11 30, 28 28, 37 22 Z" fill="#C4763A" stroke="#A85F2C" strokeWidth="1.2" />
      <path d="M37 22 C50 4, 70 6, 66 20 C63 30, 46 28, 37 22 Z" fill="#C4763A" stroke="#A85F2C" strokeWidth="1.2" />
      <path d="M35 24 L26 44 L31 41 L34 45 L37 26 Z" fill="#B5652F" />
      <path d="M39 24 L48 44 L43 41 L40 45 L37 26 Z" fill="#B5652F" />
      <circle cx="37" cy="22" r="5.5" fill="#D98A4A" stroke="#A85F2C" strokeWidth="1.2" />
    </svg>
  );
}

export default function GiftWrap({ title, tag, opening, delay = 0, reducedMotion, onUnwrap, onDone }) {
  // Keep the latest callback without restarting the timer on every parent render.
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (!opening) return;
    const id = setTimeout(() => doneRef.current(), reducedMotion ? 220 : 950 + delay * 1000);
    return () => clearTimeout(id);
  }, [opening, delay, reducedMotion]);

  const confetti = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        x: (Math.random() - 0.5) * 240,
        y: -40 - Math.random() * 90,
        r: (Math.random() - 0.5) * 540,
        color: CONFETTI[i % CONFETTI.length],
      })),
    []
  );

  if (reducedMotion) {
    return (
      <motion.button
        type="button"
        aria-label={`Unwrap ${title}`}
        onClick={onUnwrap}
        animate={{ opacity: opening ? 0 : 1 }}
        transition={{ duration: 0.2 }}
        className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1"
        style={{ ...KRAFT, borderRadius: RADIUS }}
      >
        <span className="font-display text-[15px] font-bold text-[#3d2a1a]">Unwrap me</span>
        <span className="text-[10px] uppercase tracking-[0.12em] text-[#5a3f28]">{tag}</span>
      </motion.button>
    );
  }

  const t = (extra = 0) => ({ delay: delay + extra });

  return (
    <div className="absolute inset-0 z-10" data-gift={opening ? "opening" : "wrapped"}>
      <button
        type="button"
        aria-label={`Unwrap ${title}`}
        onClick={onUnwrap}
        disabled={opening}
        className="group absolute inset-0 w-full h-full overflow-hidden cursor-pointer"
        style={{ borderRadius: RADIUS }}
      >
        {/* Paper, in two halves along the tear line */}
        <motion.span
          className="absolute inset-0"
          style={{ ...KRAFT, clipPath: LEFT }}
          animate={opening ? { x: -60, y: 70, rotate: -9, opacity: 0 } : { x: 0, y: 0, rotate: 0, opacity: 1 }}
          transition={{ ...t(0.28), duration: 0.6, ease: [0.4, 0, 1, 1] }}
        />
        <motion.span
          className="absolute inset-0"
          style={{ ...KRAFT, clipPath: RIGHT }}
          animate={opening ? { x: 60, y: 70, rotate: 9, opacity: 0 } : { x: 0, y: 0, rotate: 0, opacity: 1 }}
          transition={{ ...t(0.28), duration: 0.6, ease: [0.4, 0, 1, 1] }}
        />

        {/* Ribbon */}
        <motion.span
          className="absolute top-0 bottom-0 left-1/2 -ml-[11px] w-[22px]"
          style={{ background: RIBBON_V }}
          animate={opening ? { y: "110%", opacity: 0 } : { y: 0, opacity: 1 }}
          transition={{ ...t(), duration: 0.32, ease: "easeIn" }}
        />
        <motion.span
          className="absolute left-0 right-0 top-[38%] h-[22px]"
          style={{ background: RIBBON_H }}
          animate={opening ? { x: "110%", opacity: 0 } : { x: 0, opacity: 1 }}
          transition={{ ...t(0.05), duration: 0.32, ease: "easeIn" }}
        />

        {/* Bow and tag: pull the bow down to unwrap */}
        <span className="absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-[45%]">
          <span className="block scale-[1.25]">
          <motion.span
            className="relative block"
            drag={opening ? false : "y"}
            dragConstraints={{ top: 0, bottom: 50 }}
            dragElastic={0.25}
            dragSnapToOrigin
            onDragEnd={(_, info) => info.offset.y > 28 && onUnwrap()}
            whileHover={opening ? undefined : { rotate: [0, -6, 6, 0], transition: { duration: 0.5 } }}
            animate={opening ? { y: 120, opacity: 0, rotate: 20 } : { y: 0, opacity: 1, rotate: 0 }}
            transition={{ ...t(), duration: 0.35 }}
          >
            <Bow />
            <span
              className="absolute left-[50px] top-[30px] rotate-[8deg] bg-[#FBF7F0] border border-[#e3d6c4] rounded-[4px] px-[9px] py-[5px] shadow-[0_2px_6px_rgba(0,0,0,0.12)] text-left whitespace-nowrap"
            >
              <span className="block font-display text-[12px] font-bold text-[#111111] leading-tight">Unwrap me</span>
              <span className="block text-[9px] uppercase tracking-[0.1em] text-terra">{tag}</span>
            </span>
          </motion.span>
          </span>
        </span>
      </button>

      {/* Confetti */}
      {opening && (
        <span className="pointer-events-none absolute left-1/2 top-[38%]">
          {confetti.map((c, i) => (
            <motion.span
              key={i}
              className="absolute w-[6px] h-[10px] rounded-[1px]"
              style={{ background: c.color }}
              initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
              animate={{ x: c.x, y: [0, c.y, c.y + 140], rotate: c.r, opacity: [1, 1, 0] }}
              transition={{ ...t(0.1), duration: 0.95, ease: "easeOut" }}
            />
          ))}
        </span>
      )}
    </div>
  );
}
