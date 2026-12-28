import React, { useEffect, useState } from "react";
import "./festive.css";

// A string of warm fairy lights draped under the nav pill. One bulb hangs under
// each nav item, smaller ones in between; the bulb under the current section
// glows steadily (replacing the active dot). On phones, a short garland hangs
// between the logo and the menu button.
const COLORS = ["#C4763A", "#F4C590", "#D9604C", "#5E7B5A", "#FBF3E4"];

function quad(p0, c, p1, t) {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * c.x + t * t * p1.x,
    y: u * u * p0.y + 2 * u * t * c.y + t * t * p1.y,
  };
}

function measure(navRef, listRef, logoRef, buttonRef) {
  const nav = navRef.current;
  if (!nav) return null;
  const n = nav.getBoundingClientRect();
  const list = listRef.current;
  const listRect = list?.getBoundingClientRect();

  // Desktop: the pill list is visible.
  if (list && listRect.width > 40) {
    const lis = [...list.children].map((li) => li.getBoundingClientRect());
    const y = lis[0].bottom - n.top + 2;
    const centers = lis.map((r) => r.left + r.width / 2 - n.left);
    const first = lis[0].left - n.left + 4;
    const last = lis[lis.length - 1].right - n.left - 4;
    const anchors = [first, ...centers, last].map((x) => ({ x, y }));
    return { mode: "desktop", width: n.width, height: y + 30, anchors, items: centers.length };
  }

  // Phone: hang a garland between the logo and the menu button.
  const logo = logoRef.current?.getBoundingClientRect();
  const button = buttonRef.current?.getBoundingClientRect();
  if (logo && button && button.width > 0) {
    const y = logo.top + logo.height * 0.35 - n.top;
    return {
      mode: "mobile",
      width: n.width,
      height: y + 40,
      anchors: [{ x: logo.right - n.left + 4, y }, { x: button.left - n.left - 4, y }],
    };
  }
  return null;
}

function Bulb({ x, y, color, r, lit, index, reducedMotion }) {
  const style = lit || reducedMotion
    ? undefined
    : { "--dur": `${2 + (index % 5) * 0.45}s`, "--delay": `${-(index * 0.37) % 3}s` };
  return (
    <g className={lit ? undefined : "festive-bulb"} style={style} data-bulb={lit ? "lit" : "on"}>
      <rect x={x - 1.6} y={y - 1.5} width={3.2} height={3} rx={0.8} fill="#5a4a3c" />
      <circle cx={x} cy={y + r + 0.8} r={lit ? r * 2.8 : r * 2} fill={color} opacity={lit ? 0.55 : 0.32} filter="url(#fairy-glow)" />
      <ellipse cx={x} cy={y + r + 0.8} rx={r * 0.85} ry={r * 1.15} fill={color} />
      <ellipse cx={x - r * 0.3} cy={y + r * 0.6} rx={r * 0.22} ry={r * 0.35} fill="#fff" opacity="0.55" />
    </g>
  );
}

export default function FairyLights({ navRef, listRef, logoRef, buttonRef, activeIndex, reducedMotion }) {
  const [layout, setLayout] = useState(null);

  useEffect(() => {
    const update = () => setLayout(measure(navRef, listRef, logoRef, buttonRef));
    update();
    // The nav slides open on load, so measure again once that settles.
    const t1 = setTimeout(update, 400);
    const t2 = setTimeout(update, 900);
    const ro = new ResizeObserver(update);
    if (listRef.current) ro.observe(listRef.current);
    if (navRef.current) ro.observe(navRef.current);
    window.addEventListener("resize", update);
    document.fonts?.ready.then(update).catch(() => {});
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [navRef, listRef, logoRef, buttonRef]);

  if (!layout) return null;

  const { anchors } = layout;
  let wire = `M${anchors[0].x},${anchors[0].y}`;
  const bulbs = [];
  let index = 0;

  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    const sag = Math.min(layout.mode === "mobile" ? 14 : 9, (b.x - a.x) * 0.14);
    const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + sag * 2 };
    wire += ` Q${c.x},${c.y} ${b.x},${b.y}`;

    if (layout.mode === "mobile") {
      for (let k = 1; k <= 7; k++) {
        const p = quad(a, c, b, k / 8);
        bulbs.push({ ...p, r: 3, color: COLORS[index % COLORS.length], index: index++ });
      }
    } else {
      // A small bulb midway along each span…
      const mid = quad(a, c, b, 0.5);
      bulbs.push({ ...mid, r: 2.6, color: COLORS[(index + 2) % COLORS.length], index: index++ });
      // …and a bigger one under each nav item (anchors 1..n are the items).
      if (i + 1 <= layout.items) {
        bulbs.push({
          x: b.x, y: b.y, r: 3.6, color: COLORS[(i + 1) % COLORS.length], index: index++,
          lit: i === activeIndex,
        });
      }
    }
  }

  return (
    <svg
      className="absolute left-0 top-0 pointer-events-none overflow-visible"
      width={layout.width}
      height={layout.height}
      aria-hidden="true"
      data-fairy-lights={layout.mode}
    >
      <defs>
        <filter id="fairy-glow" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
      </defs>
      <path d={wire} fill="none" stroke="#5a4a3c" strokeWidth="1" opacity="0.7" />
      {bulbs.map((b) => (
        <Bulb key={b.index} {...b} reducedMotion={reducedMotion} />
      ))}
    </svg>
  );
}
