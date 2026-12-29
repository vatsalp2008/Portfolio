import React, { useEffect, useState } from "react";
import SantaHatArt from "../SantaHatArt";
import "../festive.css";

// A big Santa hat worn by the "V" of the hero name. It waits for the name's
// slide-in to finish, drops onto the V with a bounce, then sways; hovering or
// tapping the V (or the hat) makes it wiggle. Its brim spans the V's ink, and
// it's mirrored so the tip flops left, away from the line of text beside it.
const IDENTITY = new Set(["none", "matrix(1, 0, 0, 1, 0, 0)"]);

// Ink box of the first letter of the first hero-name line, relative to the section.
function measureV(section) {
  const line = section.querySelector('[data-snow-surface="text"]');
  if (!line) return null;
  const node = document.createTreeWalker(line, NodeFilter.SHOW_TEXT).nextNode();
  if (!node || !node.textContent.trim()) return null;
  for (let el = node.parentElement; el && el !== line; el = el.parentElement) {
    if (!IDENTITY.has(getComputedStyle(el).transform)) return null; // still sliding in
  }
  const range = document.createRange();
  range.setStart(node, 0);
  range.setEnd(node, 1);
  const r = range.getBoundingClientRect();
  if (r.width < 4) return null;
  const cs = getComputedStyle(node.parentElement);
  const ctx = document.createElement("canvas").getContext("2d");
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const m = ctx.measureText(node.textContent[0]);
  const s = section.getBoundingClientRect();
  const left = r.left - m.actualBoundingBoxLeft;
  const right = r.left + m.actualBoundingBoxRight;
  const top = r.top + m.fontBoundingBoxAscent - m.actualBoundingBoxAscent;
  return { x: left - s.left, y: top - s.top, w: right - left, h: m.actualBoundingBoxAscent };
}

export default function HeroHat({ sectionRef, reducedMotion }) {
  const [v, setV] = useState(null);
  const [wiggle, setWiggle] = useState(0);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    let timer = 0;
    let tries = 0;
    const update = () => {
      const box = measureV(section);
      if (box) setV(box);
      else if (tries++ < 60) timer = setTimeout(update, 250); // wait for the slide-in
    };
    update();
    document.fonts?.ready.then(update).catch(() => {});
    const ro = new ResizeObserver(() => { tries = 0; clearTimeout(timer); timer = setTimeout(update, 120); });
    ro.observe(section);
    return () => {
      clearTimeout(timer);
      ro.disconnect();
    };
  }, [sectionRef]);

  // Hover or tap the V itself also wiggles the hat.
  useEffect(() => {
    const section = sectionRef.current;
    if (!section || !v || reducedMotion) return;
    const line = section.querySelector('[data-snow-surface="text"]');
    const vEl = line && document.createTreeWalker(line, NodeFilter.SHOW_TEXT).nextNode()?.parentElement;
    if (!vEl) return;
    const go = () => setWiggle((w) => w + 1);
    vEl.addEventListener("pointerenter", go);
    vEl.addEventListener("pointerdown", go);
    return () => {
      vEl.removeEventListener("pointerenter", go);
      vEl.removeEventListener("pointerdown", go);
    };
  }, [sectionRef, v, reducedMotion]);

  if (!v) return null;

  // Brim (viewBox x 1.5–54.5, centre y 45) spans the V's ink, a little wider.
  const W = (v.w * 1.12 * 64) / 53;
  const H = W * 0.875;
  const brimCenterX = v.x + v.w / 2;
  const brimCenterY = v.y + v.h * 0.09;
  const left = brimCenterX - W * ((64 - 28) / 64); // mirrored: brim centre at x 36/64
  const top = brimCenterY - H * (45 / 56);

  return (
    <div
      className={`hero-hat absolute z-[45] pointer-events-none ${reducedMotion ? "" : "hero-hat-drop"}`}
      data-hero-hat
      style={{ left, top, width: W, height: H }}
    >
      <svg
        viewBox="0 0 64 56"
        width={W}
        height={H}
        aria-hidden="true"
        onPointerEnter={() => !reducedMotion && setWiggle((w) => w + 1)}
        onPointerDown={() => !reducedMotion && setWiggle((w) => w + 1)}
        style={{
          overflow: "visible",
          pointerEvents: "visiblePainted",
          transform: "rotate(-9deg)",
          transformOrigin: "56% 80%",
          filter: "drop-shadow(0 4px 6px rgba(10,6,20,0.35))",
        }}
      >
        <SantaHatArt wiggle={wiggle} reducedMotion={reducedMotion} mirror />
      </svg>
    </div>
  );
}
