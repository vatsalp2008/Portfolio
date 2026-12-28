import React, { useEffect, useRef } from "react";

// Page-wide snowfall that piles up on elements marked `data-snow-surface`
// ("box" for cards/pills, "text" for glyph tops like the hero name).
//
// How it behaves:
// - Four depth layers: big soft bokeh and tiny far flakes just drift by; the
//   mid and near layers can land.
// - A landing flake adds a small bell-shaped bump to the pile under it; piles
//   then relax (diffuse) every frame into smooth mounds, capped at MAX_DEPTH
//   and thinner towards rounded corners and steep glyph edges.
// - Moving the pointer sweeps a brush along its path: snow it touches is
//   kicked up as real flakes in the direction of the movement, which then fall
//   and can settle again. The pointer also stirs the air around it.
// Everything is drawn on one fixed canvas that ignores pointer events.

const COL = 2; // pile column width, px
const MAX_DEPTH = 8; // px
const STICK = 0.55; // chance a landing flake sticks
const ACCUM = 1.35; // pile growth per landed flake (relative)
const BRUSH = 14; // brush radius, px
const CELL = 48; // wind grid cell, px
const EXTRA = 420; // room for kicked-up flakes

const LAYERS = [
  { share: 0.05, r: [6, 11], alpha: 0.12, speed: [12, 20], sway: 10, wind: 0.3, lands: false, bokeh: true },
  { share: 0.5, r: [0.6, 1.0], alpha: 0.5, speed: [20, 30], sway: 5, wind: 0.5, lands: false },
  { share: 0.32, r: [1.1, 1.7], alpha: 0.78, speed: [36, 50], sway: 7, wind: 0.75, lands: true },
  { share: 0.13, r: [2.1, 3.0], alpha: 0.85, speed: [52, 72], sway: 9, wind: 1, lands: true },
];
const rand = (a, b) => a + Math.random() * (b - a);

// Flake sprites. Over the night-sky hero flakes are white; over the cream
// page they're a soft cool blue-grey (white would vanish, and a white core
// with a darker halo reads as bubbles).
function sprite(rgb, coreAlpha, soft) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, `rgba(${rgb},${coreAlpha})`);
  g.addColorStop(soft ? 0.05 : 0.45, `rgba(${rgb},${coreAlpha * 0.9})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return c;
}
const NIGHT_RGB = "246,249,255";
const DAY_RGB = "150,168,202";

// ── Surface geometry ──────────────────────────────────────────────────────
// A surface is a list of columns: x offset and top offset (relative to the
// element's box), a per-column cap, current height h, drawn height hd, and
// left/right neighbour links (-1 where a run of snow ends).

function finishSurface(s, xs, tops, linkGap) {
  const n = xs.length;
  s.n = n;
  s.x = Float32Array.from(xs);
  s.top = Float32Array.from(tops);
  s.cap = new Float32Array(n);
  s.h = new Float32Array(n);
  s.hd = new Float32Array(n);
  s.tmp = new Float32Array(n);
  s.nbL = new Int32Array(n).fill(-1);
  s.nbR = new Int32Array(n).fill(-1);
  for (let i = 0; i + 1 < n; i++) {
    if (s.x[i + 1] - s.x[i] <= COL * 1.6 && Math.abs(s.top[i + 1] - s.top[i]) < linkGap) {
      s.nbR[i] = i + 1;
      s.nbL[i + 1] = i;
    }
  }
  // x → column lookup.
  const width = n ? Math.ceil(s.x[n - 1]) + COL + 1 : 1;
  s.colAt = new Int32Array(width).fill(-1);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, Math.floor(s.x[i] - COL / 2));
    for (let p = a; p < Math.min(width, a + COL); p++) s.colAt[p] = i;
  }
  // Caps: shorter runs hold less, ends taper, steep slopes shed snow, plus a
  // gentle wobble so ledges aren't perfectly even.
  const seed = Math.random() * 100;
  for (let i = 0; i < n; i++) {
    if (s.nbL[i] !== -1) continue;
    const run = [];
    for (let k = i; k !== -1; k = s.nbR[k]) run.push(k);
    const len = run.length * COL;
    run.forEach((k, j) => {
      const fromEnd = Math.min(j + 0.5, run.length - j - 0.5) * COL;
      const taper = Math.sqrt(Math.min(1, fromEnd / Math.min(14, Math.max(6, s.radius || 0))));
      const l = s.nbL[k] >= 0 ? s.nbL[k] : k;
      const r = s.nbR[k] >= 0 ? s.nbR[k] : k;
      const slope = Math.abs(s.top[r] - s.top[l]) / Math.max(COL, s.x[r] - s.x[l]);
      const shed = slope < 0.35 ? 1 : Math.max(0, (0.8 - slope) / 0.45);
      const wobble = 0.85 + 0.3 * (0.5 + 0.5 * Math.sin(k / 9 + seed) * Math.sin(k / 3.7 + 2 * seed));
      s.cap[k] = Math.min(MAX_DEPTH * s.depth, 0.3 * len) * taper * shed * wobble;
    });
  }
  s.calm = false;
  return s;
}

function buildBox(el, rect) {
  const style = getComputedStyle(el);
  const r = el.dataset.snowRadius != null
    ? Number(el.dataset.snowRadius)
    : Math.min(parseFloat(style.borderTopLeftRadius) || 0, rect.height / 2);
  const xs = [], tops = [];
  for (let x = COL / 2; x < rect.width; x += COL) {
    // Follow the rounded corners so snow sits on the curve.
    const e = Math.min(x, rect.width - x);
    const top = e < r ? r - Math.sqrt(Math.max(0, r * r - (r - e) * (r - e))) : 0;
    xs.push(x);
    tops.push(top);
  }
  return finishSurface({ el, kind: "box", radius: r, depth: 1, w: rect.width, hgt: rect.height }, xs, tops, 3);
}

// Glyph tops: render each character with its computed font and scan for the
// first opaque pixel in each column. A character's text box top plus the
// font's ascent is its baseline. Returns null while any letter is still
// moving (e.g. the name's slide-in), so the scan waits for the final layout.
const glyphCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
const IDENTITY = new Set(["none", "matrix(1, 0, 0, 1, 0, 0)"]);
function buildText(el, rect) {
  for (const node of el.querySelectorAll("*")) {
    if (!IDENTITY.has(getComputedStyle(node).transform)) return null;
  }
  const xs = [], tops = [];
  const g = glyphCanvas.getContext("2d", { willReadFrequently: true });
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent;
    const cs = getComputedStyle(node.parentElement);
    const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    for (let i = 0; i < text.length; i++) {
      if (!text[i].trim()) continue;
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const r = range.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const w = Math.ceil(r.width) + 2, h = Math.ceil(r.height) + 2;
      glyphCanvas.width = w;
      glyphCanvas.height = h;
      g.font = font;
      g.textBaseline = "alphabetic";
      const m = g.measureText(text[i]);
      g.fillText(text[i], 0, m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent);
      const data = g.getImageData(0, 0, w, h).data;
      for (let cx = 1; cx < w - 1; cx += COL) {
        for (let y = 0; y < h; y++) {
          if (data[(y * w + cx) * 4 + 3] > 120) {
            xs.push(r.left - rect.left + cx);
            tops.push(r.top - rect.top + y);
            break;
          }
        }
      }
    }
  }
  return finishSurface({ el, kind: "text", radius: 6, depth: 0.85, w: rect.width, hgt: rect.height }, xs, tops, 4);
}

export default function SnowLayer() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const sprites = {
      night: sprite(NIGHT_RGB, 1, false),
      day: sprite(DAY_RGB, 0.95, false),
      nightBokeh: sprite(NIGHT_RGB, 0.9, true),
      dayBokeh: sprite(DAY_RGB, 0.7, true),
    };
    let W = 0, H = 0, dpr = 1;
    let raf = 0, last = performance.now(), time = 0;
    let quality = 1; // drops to 0.6 / 0.4 if frames get slow
    let slowFrames = 0;

    // ── Flakes (structure of arrays) ──
    const MAXF = 1600 + EXTRA;
    const fx = new Float32Array(MAXF), fy = new Float32Array(MAXF);
    const fvx = new Float32Array(MAXF), fvy = new Float32Array(MAXF);
    const fr = new Float32Array(MAXF), fspd = new Float32Array(MAXF), fph = new Float32Array(MAXF);
    const flayer = new Uint8Array(MAXF), fkind = new Uint8Array(MAXF), factive = new Uint8Array(MAXF);
    const fage = new Float32Array(MAXF);
    let base = 0; // number of regular flakes
    let extraNext = 0;

    const spawn = (i, layer, anywhere) => {
      const L = LAYERS[layer];
      flayer[i] = layer;
      fr[i] = rand(L.r[0], L.r[1]);
      fspd[i] = rand(L.speed[0], L.speed[1]);
      fph[i] = rand(0, Math.PI * 2);
      fx[i] = rand(-20, W + 20);
      fy[i] = anywhere ? rand(-20, H) : rand(-30, -4);
      fvx[i] = fvy[i] = 0;
      fkind[i] = 0;
      factive[i] = 1;
    };
    const pickLayer = () => {
      let u = Math.random();
      for (let l = 0; l < LAYERS.length; l++) {
        if ((u -= LAYERS[l].share) <= 0) return l;
      }
      return 1;
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const density = W < 640 ? 8 : 10; // flakes per 10,000 px²
      const want = Math.min(W < 640 ? 500 : 1600, Math.round((density * W * H) / 1e4 * quality));
      for (let i = base; i < want; i++) spawn(i, pickLayer(), true);
      base = want;
      windCols = Math.ceil(W / CELL) + 1;
      windRows = Math.ceil(H / CELL) + 1;
      wx = new Float32Array(windCols * windRows);
      wy = new Float32Array(windCols * windRows);
    };

    // ── Wind field stirred by the pointer ──
    let windCols = 0, windRows = 0, wx = new Float32Array(0), wy = new Float32Array(0);

    // ── Surfaces ──
    const surfaces = new Map(); // el -> surface
    let lastQuery = -1e9;
    let textRebuildAt = 0;
    const query = (now) => {
      const els = document.querySelectorAll("[data-snow-surface]");
      const live = new Set(els);
      for (const el of surfaces.keys()) if (!live.has(el)) surfaces.delete(el);
      for (const el of els) {
        if (!surfaces.has(el)) surfaces.set(el, { el, kind: el.dataset.snowSurface === "text" ? "text" : "box", n: 0, pending: now });
      }
    };

    const visibleSurfaces = [];
    const refresh = (now) => {
      visibleSurfaces.length = 0;
      for (const s of surfaces.values()) {
        const rect = s.el.getBoundingClientRect();
        if (rect.width < 4 || rect.bottom < -40 || rect.top > H + 40) continue;
        if (s.el.closest(".festive-finale")) continue;
        // (Re)build geometry when new or resized; text waits for its intro animation.
        const resized = s.n && (Math.abs(rect.width - s.w) > 1 || Math.abs(rect.height - s.hgt) > 1);
        if (!s.n || resized || (s.kind === "text" && now > textRebuildAt && s.builtAt < textRebuildAt)) {
          if (s.kind === "text") {
            if (!s.seenAt) s.seenAt = now;
            if (now - s.seenAt < 600) continue;
            const built = buildText(s.el, rect);
            if (!built) continue; // letters still animating in
            Object.assign(s, built);
          } else {
            Object.assign(s, buildBox(s.el, rect));
          }
          s.builtAt = now;
          // A light dusting so ledges read straight away; flakes build it up.
          for (let i = 0; i < s.n; i++) s.h[i] = s.cap[i] * 0.22;
        }
        s.left = rect.left;
        s.tp = rect.top;
        visibleSurfaces.push(s);
      }
    };

    // Deposit a landed flake as a Gaussian bump along the pile.
    const deposit = (s, col, r) => {
      const sigma = Math.max(1.5, 2 * r);
      const vol = (1.2 * ACCUM * Math.PI * r * r) / (sigma * Math.sqrt(2 * Math.PI));
      const reach = Math.ceil((3 * sigma) / COL);
      const add = (k, d) => {
        const dd = d * COL;
        s.h[k] = Math.min(s.cap[k], s.h[k] + vol * Math.exp(-(dd * dd) / (2 * sigma * sigma)));
      };
      add(col, 0);
      for (let k = s.nbL[col], d = 1; k !== -1 && d <= reach; k = s.nbL[k], d++) add(k, d);
      for (let k = s.nbR[col], d = 1; k !== -1 && d <= reach; k = s.nbR[k], d++) add(k, d);
      s.calm = false;
    };

    const tryLand = (i, prevY) => {
      const x = fx[i], y = fy[i];
      for (const s of visibleSurfaces) {
        if (!s.n) continue;
        const px = Math.floor(x - s.left);
        if (px < 0 || px >= s.colAt.length) continue;
        const k = s.colAt[px];
        if (k < 0 || s.cap[k] < 0.3) continue;
        const line = s.tp + s.top[k] - s.h[k];
        if (prevY < line && y >= line) {
          if (Math.random() > STICK) return false;
          deposit(s, k, fr[i]);
          return true;
        }
      }
      return false;
    };

    // Piles relax towards smooth mounds.
    const relax = (dt) => {
      const t = Math.min(0.25, 3 * dt);
      for (const s of visibleSurfaces) {
        if (!s.n || s.calm) continue;
        const { h, tmp, cap, nbL, nbR, n } = s;
        for (let k = 0; k < n; k++) {
          const l = nbL[k] >= 0 ? h[nbL[k]] : h[k];
          const r = nbR[k] >= 0 ? h[nbR[k]] : h[k];
          tmp[k] = h[k] + t * (l + r - 2 * h[k]);
        }
        let moved = false;
        for (let k = 0; k < n; k++) {
          const v = Math.min(cap[k], Math.max(0, tmp[k]));
          if (Math.abs(v - h[k]) > 0.001) moved = true;
          h[k] = v;
        }
        if (!moved) s.calm = true;
      }
    };

    // ── Brush: the pointer sweeps snow off and kicks it up as flakes ──
    const pointer = { x: -1, y: -1, t: 0, vx: 0, vy: 0, inside: false };
    const kick = (x, y, vx, vy, amount) => {
      const speed = Math.hypot(vx, vy);
      let budget = amount;
      while (budget > 0) {
        const i = base + (extraNext++ % EXTRA);
        const layer = Math.random() < 0.6 ? 2 : 3;
        spawn(i, layer, false);
        fx[i] = x + rand(-4, 4);
        fy[i] = y - Math.random() * 3;
        const a = Math.atan2(-Math.abs(vy) - 200, vx) + (Math.random() - 0.5) * 0.9;
        const v = Math.min(260, 60 + 0.15 * speed) * (0.6 + 0.8 * Math.random());
        fvx[i] = Math.cos(a) * v;
        fvy[i] = Math.sin(a) * v;
        fkind[i] = 1;
        fage[i] = 0;
        budget -= 1.2 * Math.PI * fr[i] * fr[i] * 0.6;
      }
    };
    const brush = (ax, ay, bx, by, vx, vy) => {
      const minX = Math.min(ax, bx) - BRUSH, maxX = Math.max(ax, bx) + BRUSH;
      const minY = Math.min(ay, by) - BRUSH - MAX_DEPTH, maxY = Math.max(ay, by) + BRUSH;
      const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy || 1;
      for (const s of visibleSurfaces) {
        if (!s.n || s.left + s.w < minX || s.left > maxX || s.tp + s.hgt < minY || s.tp - MAX_DEPTH > maxY) continue;
        let removed = 0, sumX = 0, sumY = 0;
        for (let k = 0; k < s.n; k++) {
          if (s.h[k] < 0.2) continue;
          const px = s.left + s.x[k];
          if (px < minX || px > maxX) continue;
          const py = s.tp + s.top[k] - s.h[k] * 0.5;
          const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
          const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
          if (d > BRUSH + s.h[k] * 0.5) continue;
          const amt = s.h[k] * COL;
          removed += amt;
          sumX += px * amt;
          sumY += py * amt;
          s.h[k] = 0;
          s.hd[k] = Math.min(s.hd[k], 0.6);
        }
        if (removed > 0.5) {
          s.calm = false;
          // Kick the snow up from where it was, spread along the swept stretch.
          const cx = sumX / removed, cy = sumY / removed;
          const chunks = Math.max(1, Math.round(removed / 40));
          for (let c = 0; c < chunks; c++) kick(cx + rand(-BRUSH, BRUSH), cy, vx, vy, removed / chunks);
        }
      }
    };
    const stir = (x, y, vx, vy) => {
      const c0 = Math.max(0, Math.floor((x - 90) / CELL)), c1 = Math.min(windCols - 1, Math.floor((x + 90) / CELL));
      const r0 = Math.max(0, Math.floor((y - 90) / CELL)), r1 = Math.min(windRows - 1, Math.floor((y + 90) / CELL));
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const ddx = (c + 0.5) * CELL - x, ddy = (r + 0.5) * CELL - y;
          const w = 0.6 * Math.exp(-(ddx * ddx + ddy * ddy) / 3200);
          const k = r * windCols + c;
          wx[k] += (vx * 0.5 - wx[k]) * w;
          wy[k] += (vy * 0.5 - wy[k]) * w;
        }
      }
    };
    const move = (x, y, now) => {
      if (pointer.inside && now > pointer.t) {
        const dt = Math.max(1, now - pointer.t) / 1000;
        const vx = (x - pointer.x) / dt, vy = (y - pointer.y) / dt;
        pointer.vx = pointer.vx * 0.5 + vx * 0.5;
        pointer.vy = pointer.vy * 0.5 + vy * 0.5;
        stir(x, y, pointer.vx, pointer.vy);
        brush(pointer.x, pointer.y, x, y, pointer.vx, pointer.vy);
      }
      Object.assign(pointer, { x, y, t: now, inside: true });
    };
    // Mouse and pen use pointer events. Touch uses touch events instead: once
    // the browser starts scrolling it stops sending pointer moves, but touch
    // moves keep coming, so a finger can still sweep snow off.
    const onPointerMove = (e) => {
      if (e.pointerType !== "touch") move(e.clientX, e.clientY, e.timeStamp || performance.now());
    };
    // (Touch pointers "leave" when the browser takes over for scrolling; touch
    // events still track the finger, so only mouse/pen leaving counts.)
    const onPointerLeave = (e) => { if (e.pointerType !== "touch") pointer.inside = false; };
    const onTouchStart = (e) => {
      const t = e.touches[0];
      // A new touch starts fresh, so it doesn't sweep a line from the last one.
      if (t) Object.assign(pointer, { x: t.clientX, y: t.clientY, t: e.timeStamp || performance.now(), vx: 0, vy: 0, inside: true });
    };
    const onTouchMove = (e) => {
      const t = e.touches[0];
      if (t) move(t.clientX, t.clientY, e.timeStamp || performance.now());
    };

    // Phone shake: everything is shaken off, and a flurry falls.
    const onMotion = (e) => {
      const a = e.acceleration;
      const mag = a && a.x != null ? Math.hypot(a.x, a.y, a.z) : 0;
      if (mag < 14) return;
      for (const s of visibleSurfaces) {
        for (let k = 0; k < s.n; k++) {
          if (s.h[k] > 0.5 && k % 6 === 0) kick(s.left + s.x[k], s.tp + s.top[k] - s.h[k], rand(-150, 150), -100, s.h[k] * COL * 6);
          s.h[k] = 0;
        }
        s.calm = false;
      }
    };

    // ── Draw ──
    const drawPiles = () => {
      for (const s of visibleSurfaces) {
        if (!s.n) continue;
        // Ease drawn heights towards real ones so piles visibly settle and grow.
        let any = false;
        for (let k = 0; k < s.n; k++) {
          s.hd[k] += (s.h[k] - s.hd[k]) * 0.18;
          if (s.hd[k] > 0.25) any = true;
        }
        if (!any) continue;
        ctx.save();
        ctx.beginPath();
        for (let k = 0; k < s.n; k++) {
          if (s.nbL[k] !== -1) continue; // start of a run
          const run = [];
          for (let j = k; j !== -1; j = s.nbR[j]) run.push(j);
          if (run.every((j) => s.hd[j] < 0.25)) continue;
          const x0 = s.left + s.x[run[0]] - COL / 2;
          ctx.moveTo(x0, s.tp + s.top[run[0]]);
          for (const j of run) ctx.lineTo(s.left + s.x[j], s.tp + s.top[j] - s.hd[j]);
          const last = run[run.length - 1];
          ctx.lineTo(s.left + s.x[last] + COL / 2, s.tp + s.top[last]);
          for (let q = run.length - 1; q >= 0; q--) ctx.lineTo(s.left + s.x[run[q]], s.tp + s.top[run[q]] + 0.8);
          ctx.closePath();
        }
        ctx.translate(0, 1.2);
        ctx.fillStyle = "rgba(40, 32, 24, 0.22)";
        ctx.fill();
        ctx.translate(0, -1.2);
        ctx.fillStyle = "#D5E0EF";
        ctx.fill();
        ctx.restore();
        // Bright crust along the top.
        ctx.beginPath();
        for (let k = 0; k < s.n; k++) {
          const v = s.hd[k];
          if (v > 0.25) ctx.rect(s.left + s.x[k] - COL / 2 - 0.1, s.tp + s.top[k] - v, COL + 0.2, Math.min(v, 1.4));
        }
        ctx.fillStyle = "#FAFCFF";
        ctx.fill();
      }
    };

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      time += dt;
      const t0 = performance.now();

      if (now - lastQuery > 1000) {
        query(now);
        lastQuery = now;
      }
      refresh(now);

      const decay = Math.exp(-2.5 * dt);
      for (let k = 0; k < wx.length; k++) {
        wx[k] *= decay;
        wy[k] *= decay;
      }
      const breeze = 10 + 8 * Math.sin(time * 0.13);

      ctx.clearRect(0, 0, W, H);
      // Flakes above the hero's bottom edge are over the night sky.
      const heroBottom = document.getElementById("hero")?.getBoundingClientRect().bottom ?? -1;
      const top = base + EXTRA;
      for (let i = 0; i < top; i++) {
        if (!factive[i]) continue;
        const L = LAYERS[flayer[i]];
        const prevY = fy[i];
        const cell = Math.floor(fy[i] / CELL) * windCols + Math.floor(fx[i] / CELL);
        const cwx = cell >= 0 && cell < wx.length ? wx[cell] : 0;
        const cwy = cell >= 0 && cell < wy.length ? wy[cell] : 0;
        if (fkind[i] === 1) {
          // Kicked up: snow is light, so air drag (not gravity) brings the puff
          // back to an ordinary drifting fall within about a second.
          fage[i] += dt;
          fvx[i] += (breeze * L.wind - fvx[i]) * (1 - Math.exp(-2.2 * dt));
          fvy[i] += (fspd[i] - fvy[i]) * (1 - Math.exp(-1.6 * dt));
          fx[i] += (fvx[i] + cwx * L.wind) * dt;
          fy[i] += fvy[i] * dt;
        } else {
          fx[i] += (Math.sin(time * 1.1 + fph[i]) * L.sway + breeze * L.wind + cwx * L.wind) * dt;
          fy[i] += (fspd[i] + Math.max(-30, cwy * L.wind * 0.5)) * dt;
        }
        // Kicked-up snow just falls away (it never re-lands), so a swept ledge
        // stays clear and only refills from fresh snowfall.
        if (L.lands && fy[i] > prevY && i < base && fkind[i] === 0 && tryLand(i, prevY)) {
          if (i >= base) factive[i] = 0;
          else spawn(i, flayer[i], false);
          continue;
        }
        if (fy[i] > H + 12 || fx[i] < -40 || fx[i] > W + 40) {
          if (i >= base) factive[i] = 0;
          else spawn(i, flayer[i], false);
          continue;
        }
        const night = fy[i] < heroBottom;
        const size = L.bokeh ? fr[i] * 2 : fr[i] * 2.6;
        ctx.globalAlpha = night ? L.alpha : L.alpha * (L.bokeh ? 0.6 : 0.85);
        ctx.drawImage(
          L.bokeh ? (night ? sprites.nightBokeh : sprites.dayBokeh) : night ? sprites.night : sprites.day,
          fx[i] - size / 2, fy[i] - size / 2, size, size
        );
      }
      ctx.globalAlpha = 1;

      relax(dt);
      drawPiles();

      // Auto quality: shed far flakes if frames are consistently slow.
      const work = performance.now() - t0;
      slowFrames = work > 14 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames > 90 && quality > 0.4) {
        quality = quality > 0.6 ? 0.6 : 0.4;
        base = Math.round(base * (quality > 0.5 ? 0.6 : 0.66));
        slowFrames = 0;
      }
    };

    const onResize = () => {
      resize();
      textRebuildAt = performance.now() + 300; // re-scan glyph tops after layout settles
    };

    resize();
    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("devicemotion", onMotion);
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("devicemotion", onMotion);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="festive-snow fixed inset-0 w-full h-full pointer-events-none z-[40]"
      aria-hidden="true"
    />
  );
}
