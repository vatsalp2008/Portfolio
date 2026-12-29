import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import WinterBackdrop from "../WinterBackdrop";
import HeroHat from "./HeroHat";
import { FESTIVE_UNTIL, NEW_YEAR, queryParam } from "../useFestive";
import "../festive.css";

// Night-sky hero: click or tap to launch fireworks, hold for a volley, and a
// countdown to 2027 that ends in a finale where sparks spell "2027".
const PALETTE = ["#C4763A", "#F4C590", "#FBF3E4", "#E0A36E", "#E9B872"];
const GOLD = "#F4C590";
const FINALE_SEEN_KEY = "festive-finale-seen";

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function pad(n) {
  return String(n).padStart(2, "0");
}

function countdownText(now) {
  const ms = NEW_YEAR.getTime() - now;
  if (ms <= 0) return null;
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${d}d ${pad(h)}h ${pad(m)}m ${pad(s % 60)}s`;
}

// Pixel positions covering `text`, used as targets for the finale sparks.
function textTargets(text, w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.floor(w));
  c.height = Math.max(1, Math.floor(h));
  const x = c.getContext("2d");
  const size = Math.min(w * 0.27, 240);
  x.font = `800 ${size}px Poppins, Archivo, system-ui, sans-serif`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillStyle = "#fff";
  x.fillText(text, c.width / 2, c.height * 0.46);
  const data = x.getImageData(0, 0, c.width, c.height).data;
  const step = Math.max(4, Math.round(size / 34));
  const pts = [];
  for (let py = 0; py < c.height; py += step) {
    for (let px = 0; px < c.width; px += step) {
      if (data[(py * c.width + px) * 4 + 3] > 128) pts.push([px, py]);
    }
  }
  for (let i = pts.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pts[i], pts[j]] = [pts[j], pts[i]];
  }
  return pts.slice(0, 1100);
}

function useClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export default function FireworksHero({ sectionRef, slotRef, reducedMotion }) {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const now = useClock();
  const remaining = countdownText(now);
  const crossedRef = useRef(remaining !== null);
  const [slot, setSlot] = useState(null);
  useEffect(() => setSlot(slotRef?.current ?? null), [slotRef]);

  // ── Particle engine ──
  useEffect(() => {
    const canvas = canvasRef.current;
    const section = sectionRef.current;
    if (!canvas || !section) return;
    const ctx = canvas.getContext("2d");
    let W = 0, H = 0, dpr = 1;
    const rockets = [];
    const sparks = [];
    const gather = [];
    const timers = new Set();
    let raf = 0;
    let last = performance.now();
    let visible = true;
    let lastUser = 0;
    let holdTimer = 0;
    let holdPoint = null;

    const later = (fn, ms) => {
      const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
      timers.add(id);
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const scale = () => (W < 640 ? 0.6 : 1);

    const burst = (x, y, color, type) => {
      const n = Math.round((type === "ring" ? 70 : type === "willow" ? 90 : 120) * scale());
      for (let i = 0; i < n; i++) {
        const a = type === "ring" ? (i / n) * Math.PI * 2 : rand(0, Math.PI * 2);
        const sp = type === "ring" ? 4.2 : rand(0.8, 5.2) * (type === "willow" ? 0.8 : 1);
        sparks.push({
          x, y, px: x, py: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 1,
          decay: type === "willow" ? rand(0.006, 0.01) : rand(0.012, 0.02),
          color: Math.random() < 0.25 ? GOLD : color,
          g: type === "willow" ? 0.05 : 0.035,
          drag: type === "willow" ? 0.975 : 0.982,
          w: rand(1.2, 2.2),
          glitter: Math.random() < 0.3,
        });
      }
      sparks.push({ flash: true, x, y, life: 1, decay: 0.08, color });
    };

    const launch = (tx, ty) => {
      const sx = tx + rand(-60, 60);
      rockets.push({
        sx, sy: H + 10, tx, ty, x: sx, y: H + 10, t: 0,
        dur: rand(0.75, 1.0),
        color: pick(PALETTE),
        type: pick(["peony", "peony", "ring", "willow"]),
      });
      start();
    };

    const finale = () => {
      section.classList.add("festive-finale");
      for (let i = 0; i < 10; i++) {
        later(() => launch(rand(W * 0.12, W * 0.88), rand(H * 0.12, H * 0.45)), i * 200);
      }
      later(() => {
        const pts = textTargets("2027", W, H);
        for (const [tx, ty] of pts) {
          const sx = W / 2 + rand(-W * 0.2, W * 0.2);
          const sy = H * 0.95;
          gather.push({ sx, sy, tx, ty, x: sx, y: sy, t: 0, dur: rand(1.0, 1.6), color: Math.random() < 0.7 ? GOLD : "#FBF3E4" });
        }
        start();
      }, 2200);
      // Release the digits: they fall as sparks and the hero text comes back.
      later(() => {
        for (const p of gather.splice(0)) {
          sparks.push({
            x: p.x, y: p.y, px: p.x, py: p.y, vx: rand(-0.6, 0.6), vy: rand(-0.8, 0.2),
            life: 1, decay: rand(0.008, 0.014), color: p.color, g: 0.03, drag: 0.985, w: 1.6, glitter: true,
          });
        }
        section.classList.remove("festive-finale");
      }, 6200);
    };
    engineRef.current = { finale, launch };

    const frame = (time) => {
      const dt = Math.min((time - last) / 1000, 0.05);
      last = time;
      const f = dt * 60;

      // Fade the previous frame instead of clearing, for light trails.
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = `rgba(0,0,0,${Math.min(0.28 * f, 1)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.t += dt;
        const k = Math.min(r.t / r.dur, 1);
        const e = 1 - Math.pow(1 - k, 3);
        const px = r.x, py = r.y;
        r.x = r.sx + (r.tx - r.sx) * e;
        r.y = r.sy + (r.ty - r.sy) * e;
        ctx.strokeStyle = GOLD;
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(r.x, r.y);
        ctx.stroke();
        if (k >= 1) {
          burst(r.x, r.y, r.color, r.type);
          rockets.splice(i, 1);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= s.decay * f;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        if (s.flash) {
          const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 46);
          g.addColorStop(0, s.color);
          g.addColorStop(1, "rgba(0,0,0,0)");
          ctx.globalAlpha = s.life * 0.35;
          ctx.fillStyle = g;
          ctx.fillRect(s.x - 46, s.y - 46, 92, 92);
          continue;
        }
        s.px = s.x;
        s.py = s.y;
        const drag = Math.pow(s.drag, f);
        s.vx *= drag;
        s.vy = s.vy * drag + s.g * f;
        s.x += s.vx * f;
        s.y += s.vy * f;
        ctx.globalAlpha = s.life * (s.glitter ? 0.5 + Math.random() * 0.5 : 1);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.w;
        ctx.beginPath();
        ctx.moveTo(s.px, s.py);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
      }

      for (const p of gather) {
        p.t += dt;
        const k = Math.min(p.t / p.dur, 1);
        const e = 1 - Math.pow(1 - k, 3);
        p.x = p.sx + (p.tx - p.sx) * e;
        p.y = p.sy + (p.ty - p.sy) * e;
        ctx.globalAlpha = k < 1 ? 0.9 : 0.65 + Math.random() * 0.35;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const busy = rockets.length || sparks.length || gather.length;
      raf = visible || busy ? requestAnimationFrame(frame) : 0;
    };

    function start() {
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    }

    // ── Input: click/tap to launch, hold for a volley ──
    const point = (e) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: Math.min(e.clientY - rect.top, H * 0.7) };
    };
    const onDown = (e) => {
      if (e.button > 0 || e.target.closest("a, button")) return;
      lastUser = Date.now();
      holdPoint = point(e);
      launch(holdPoint.x, holdPoint.y);
      clearInterval(holdTimer);
      holdTimer = setInterval(() => {
        if (holdPoint) launch(holdPoint.x + rand(-50, 50), holdPoint.y + rand(-30, 30));
      }, 230);
    };
    const onMove = (e) => {
      if (holdPoint) holdPoint = point(e);
    };
    const onUp = () => {
      holdPoint = null;
      clearInterval(holdTimer);
    };
    section.addEventListener("pointerdown", onDown);
    section.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    section.addEventListener("pointercancel", onUp);
    section.addEventListener("pointerleave", onUp);

    // ── Only animate while the hero is on screen ──
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
    });
    io.observe(section);

    // ── Ambient bursts keep the sky alive (not for reduced motion) ──
    let ambient = 0;
    if (!reducedMotion) {
      const schedule = () => {
        ambient = setTimeout(() => {
          if (visible && !document.hidden && Date.now() - lastUser > 3000) {
            launch(rand(W * 0.15, W * 0.85), rand(H * 0.12, H * 0.4));
          }
          schedule();
        }, rand(4500, 6500));
      };
      later(() => launch(W * 0.25, H * 0.22), 900);
      later(() => launch(W * 0.74, H * 0.28), 1500);
      schedule();
    }

    // ── Finale: ?finale=1, or once per session during New Year week ──
    let seen = false;
    try { seen = sessionStorage.getItem(FINALE_SEEN_KEY) === "1"; } catch { /* storage blocked */ }
    const t = Date.now();
    const newYearWeek = t >= NEW_YEAR.getTime() && t < FESTIVE_UNTIL.getTime();
    if (queryParam("finale") === "1" || (newYearWeek && !seen && !reducedMotion)) {
      try { sessionStorage.setItem(FINALE_SEEN_KEY, "1"); } catch { /* storage blocked */ }
      later(finale, 1200);
    }

    start();

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(ambient);
      clearInterval(holdTimer);
      timers.forEach(clearTimeout);
      ro.disconnect();
      io.disconnect();
      section.classList.remove("festive-finale");
      section.removeEventListener("pointerdown", onDown);
      section.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      section.removeEventListener("pointercancel", onUp);
      section.removeEventListener("pointerleave", onUp);
      engineRef.current = null;
    };
  }, [sectionRef, reducedMotion]);

  // Midnight while the page is open: play the finale.
  useEffect(() => {
    if (crossedRef.current && remaining === null) {
      crossedRef.current = false;
      engineRef.current?.finale();
    }
  }, [remaining]);

  return (
    <>
      <WinterBackdrop>
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      </WinterBackdrop>

      {/* A big Santa hat worn by the "V" of the name */}
      <HeroHat sectionRef={sectionRef} reducedMotion={reducedMotion} />

      {/* Countdown, in the hero column just above the badge */}
      {slot && createPortal(
      <div className="pointer-events-none text-center animate-rise-in">
        <p className="font-display text-[16px] md:text-[18px] font-medium tracking-[0.04em] text-[#F4C590] tabular-nums" aria-live="off">
          {remaining ? (
            <>
              {remaining} <span className="text-[#F7F4EF]/70 font-light">to 2027</span>
            </>
          ) : (
            "Happy 2027 ✦"
          )}
        </p>
        <p className="text-[10px] md:text-[11px] uppercase tracking-[0.24em] text-[#F7F4EF]/45 mt-1 whitespace-nowrap">
          Tap the sky for fireworks
        </p>
      </div>,
      slot)}
    </>
  );
}
