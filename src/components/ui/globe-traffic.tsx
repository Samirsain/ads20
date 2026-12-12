"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { LAND } from "./globe-land";

/* Globe Traffic, adapted from 21st.dev (https://21st.dev/@aashirzayd/components/globe-traffic).
   Canvas-rendered orthographic dotted globe, no WebGL. Clicks from cities fly as comets to their
   country hub and land with a pulse. Drag to spin, tap a country to fly there.
   Ads2Pub version: light emerald palette, no frame, simulated data only (labelled as such). */

export type GlobeCountry = { id: string; name: string; code: string; lat: number; lon: number };

export const GLOBE_COUNTRIES: GlobeCountry[] = [
  { id: "in", name: "India", code: "IN", lat: 22.0, lon: 78.9 },
  { id: "id", name: "Indonesia", code: "ID", lat: -6.2, lon: 106.8 },
  { id: "bd", name: "Bangladesh", code: "BD", lat: 23.8, lon: 90.4 },
  { id: "pk", name: "Pakistan", code: "PK", lat: 30.4, lon: 69.3 },
  { id: "ph", name: "Philippines", code: "PH", lat: 14.6, lon: 121.0 },
  { id: "ae", name: "UAE", code: "AE", lat: 24.5, lon: 54.4 },
  { id: "ng", name: "Nigeria", code: "NG", lat: 9.1, lon: 7.5 },
  { id: "br", name: "Brazil", code: "BR", lat: -15.8, lon: -47.9 },
  { id: "us", name: "United States", code: "US", lat: 39.0, lon: -98.0 },
  { id: "gb", name: "United Kingdom", code: "GB", lat: 52.4, lon: -1.5 },
];

// [lat, lon, weight]: where simulated clicks start
const CITIES: [number, number, number][] = [
  [19.08, 72.88, 9], [28.61, 77.21, 9], [12.97, 77.59, 8], [13.08, 80.27, 5], [22.57, 88.36, 5], [17.39, 78.49, 5], [26.91, 75.79, 4],
  [-6.21, 106.85, 6], [-7.25, 112.75, 3], [23.81, 90.41, 5], [22.36, 91.78, 2], [24.86, 67.0, 4], [31.52, 74.36, 4],
  [14.6, 120.98, 4], [10.31, 123.89, 2], [25.2, 55.27, 4], [24.45, 54.38, 2], [6.52, 3.38, 4], [9.08, 7.4, 2],
  [-23.55, -46.63, 4], [-22.91, -43.17, 3], [40.71, -74.0, 3], [34.05, -118.24, 2], [41.88, -87.63, 2], [51.51, -0.13, 3], [53.48, -2.24, 2],
];

const RAD = Math.PI / 180;
const ACCENT = "0,107,79"; // --color-accent #006B4F
const MINT = "43,182,115";
type V3 = [number, number, number];
const toV = (lat: number, lon: number): V3 => {
  const la = lat * RAD, lo = lon * RAD;
  return [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)];
};
function rot(v: V3, yaw: number, pitch: number): V3 {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const x1 = v[0] * cy - v[2] * sy;
  const z1 = v[0] * sy + v[2] * cy;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  return [x1, v[1] * cp - z1 * sp, v[1] * sp + z1 * cp];
}
function slerp(a: V3, b: V3, t: number): V3 {
  const om = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
  if (om < 1e-4) return a;
  const s = Math.sin(om);
  const k1 = Math.sin((1 - t) * om) / s, k2 = Math.sin(t * om) / s;
  return [a[0] * k1 + b[0] * k2, a[1] * k1 + b[1] * k2, a[2] * k1 + b[2] * k2];
}
function decodeLand(): V3[] {
  if (typeof atob === "undefined") return [];
  const bin = atob(LAND);
  const out: V3[] = [];
  for (let i = 0; i + 2 < bin.length; i += 3) {
    const v = (bin.charCodeAt(i) << 16) | (bin.charCodeAt(i + 1) << 8) | bin.charCodeAt(i + 2);
    out.push(toV((v >> 12) / 4 - 90, (v & 4095) / 4 - 180));
  }
  return out;
}

type Arc = { a: V3; b: V3; t0: number; dur: number; country: string; h: number; landed?: boolean };
type Pulse = { v: V3; t0: number };
type Stats = { total: number; cps: number; by: Record<string, number>; spark: number[] };

export function GlobeTraffic({
  countries = GLOBE_COUNTRIES,
  rate = 12,
  spin = 6,
  className,
}: {
  countries?: GlobeCountry[];
  /** Simulated clicks per second. */
  rate?: number;
  /** Auto-rotation in degrees per second. */
  spin?: number;
  className?: string;
}) {
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const tipRef = React.useRef<HTMLDivElement>(null);
  const screen = React.useRef<Record<string, { x: number; y: number; vis: boolean }>>({});

  const [focus, setFocus] = React.useState("");
  const [paused, setPaused] = React.useState(false);
  const [stats, setStats] = React.useState<Stats>({ total: 0, cps: 0, by: {}, spark: [] });

  const sim = React.useRef({
    yaw: -70 * RAD,
    pitch: 18 * RAD,
    vyaw: 0,
    vpitch: 0,
    target: null as null | { yaw: number; pitch: number },
    dragging: false,
    lastInput: -1e9,
    arcs: [] as Arc[],
    pulses: [] as Pulse[],
    log: [] as { t: number; country: string }[],
    total: 0,
    focus: "",
    paused: false,
    hover: "",
  });
  React.useEffect(() => {
    sim.current.focus = focus;
    sim.current.paused = paused;
  }, [focus, paused]);

  const land = React.useMemo(() => decodeLand(), []);
  const hubs = React.useMemo(() => Object.fromEntries(countries.map((c) => [c.id, toV(c.lat, c.lon)])) as Record<string, V3>, [countries]);

  // Simulation: weighted city -> nearest country hub (30% go to a random hub for longer arcs)
  React.useEffect(() => {
    if (!rate) return;
    const totalW = CITIES.reduce((s, c) => s + c[2], 0);
    const nearest = (v: V3) => {
      let best = countries[0].id, bd = -2;
      for (const c of countries) {
        const w = hubs[c.id];
        const d = v[0] * w[0] + v[1] * w[1] + v[2] * w[2];
        if (d > bd) [bd, best] = [d, c.id];
      }
      return best;
    };
    let raf = 0, last = performance.now(), acc = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = sim.current;
      if (!s.paused) {
        acc += dt * rate * (0.75 + 0.5 * Math.sin(now / 2400) * Math.sin(now / 900));
        while (acc >= 1) {
          acc -= 1;
          let pick = Math.random() * totalW;
          const c = CITIES.find((x) => (pick -= x[2]) <= 0) ?? CITIES[0];
          const a = toV(c[0] + (Math.random() - 0.5) * 3, c[1] + (Math.random() - 0.5) * 3);
          const to = Math.random() < 0.3 ? countries[Math.floor(Math.random() * countries.length)].id : nearest(a);
          const b = hubs[to];
          const dist = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
          s.arcs.push({ a, b, t0: now, dur: 700 + dist * 650, country: to, h: Math.min(0.32, 0.05 + dist * 0.15) });
          if (s.arcs.length > 220) s.arcs.splice(0, s.arcs.length - 220);
          s.total++;
          s.log.push({ t: now, country: to });
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [rate, countries, hubs]);

  // Stats at 4 Hz over a 5 s window
  React.useEffect(() => {
    const iv = setInterval(() => {
      const s = sim.current;
      const now = performance.now();
      s.log = s.log.filter((l) => now - l.t < 5000);
      const by: Record<string, number> = {};
      for (const l of s.log) by[l.country] = (by[l.country] ?? 0) + 0.2;
      const cps = s.log.length / 5;
      setStats((p) => ({ total: s.total, cps, by, spark: [...p.spark, cps].slice(-40) }));
    }, 250);
    return () => clearInterval(iv);
  }, []);

  // Fly to the focused country
  React.useEffect(() => {
    const c = countries.find((x) => x.id === focus);
    if (c) sim.current.target = { yaw: c.lon * RAD, pitch: Math.max(-0.6, Math.min(0.9, c.lat * RAD * 0.85)) };
  }, [focus, countries]);

  // Render loop (pauses off screen)
  React.useEffect(() => {
    const cv = canvasRef.current, wrap = wrapRef.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !wrap || !ctx) return;
    const s = sim.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, visible = true, size = 0, dpr = 1, last = performance.now();

    const resize = () => {
      const r = wrap.getBoundingClientRect();
      size = Math.max(10, Math.min(r.width, r.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(r.width * dpr);
      cv.height = Math.round(r.height * dpr);
      cv.style.width = r.width + "px";
      cv.style.height = r.height + "px";
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    });
    io.observe(cv);

    function frame(now: number) {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const c = ctx!;

      if (s.target) {
        const dy = Math.atan2(Math.sin(s.target.yaw - s.yaw), Math.cos(s.target.yaw - s.yaw));
        s.yaw += dy * Math.min(1, dt * 4);
        s.pitch += (s.target.pitch - s.pitch) * Math.min(1, dt * 4);
        if (Math.abs(dy) < 0.002 && Math.abs(s.target.pitch - s.pitch) < 0.002) s.target = null;
      } else if (!s.dragging) {
        s.yaw += s.vyaw * dt;
        s.pitch += s.vpitch * dt;
        s.vyaw *= Math.pow(0.04, dt);
        s.vpitch *= Math.pow(0.04, dt);
        if (!reduce && !s.focus && !s.paused && now - s.lastInput > 2200) s.yaw += spin * RAD * dt;
        if (now - s.lastInput > 4000) s.pitch += (0.3 - s.pitch) * dt * 0.15;
      }
      s.pitch = Math.max(-1.2, Math.min(1.2, s.pitch));

      const W = cv!.width, H = cv!.height;
      const cx = W / 2, cy = H / 2 + (W / dpr < 520 ? 40 * dpr : 0); // clear the stats overlay on phones
      const R = size * 0.39 * dpr; // atmosphere (1.25R) stays inside the canvas
      c.clearRect(0, 0, W, H);

      // Atmosphere and sphere
      const g0 = c.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.25);
      g0.addColorStop(0, `rgba(${MINT},0.2)`);
      g0.addColorStop(1, `rgba(${MINT},0)`);
      c.fillStyle = g0;
      c.beginPath();
      c.arc(cx, cy, R * 1.25, 0, Math.PI * 2);
      c.fill();
      const g1 = c.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
      g1.addColorStop(0, "rgba(234,244,238,1)");
      g1.addColorStop(1, "rgba(205,233,216,0.55)");
      c.fillStyle = g1;
      c.beginPath();
      c.arc(cx, cy, R, 0, Math.PI * 2);
      c.fill();

      // Land dots
      const ds = Math.max(0.9, R / 260) * dpr * 0.6;
      for (const p of land) {
        const v = rot(p, s.yaw, s.pitch);
        if (v[2] <= 0.02) continue;
        c.fillStyle = `rgba(${ACCENT},${0.15 + v[2] * 0.55})`;
        const r = ds * (0.55 + v[2] * 0.45);
        c.fillRect(cx + v[0] * R - r, cy - v[1] * R - r, r * 2, r * 2);
      }

      // Arcs
      const proj = (v: V3, alt: number) => {
        const k = 1 + alt;
        return { x: cx + v[0] * R * k, y: cy - v[1] * R * k, vis: v[2] > 0 || (v[0] * v[0] + v[1] * v[1]) * k * k > 1 };
      };
      c.lineCap = "round";
      s.arcs = s.arcs.filter((a) => now - a.t0 < a.dur + 900);
      for (const arc of s.arcs) {
        const u = (now - arc.t0) / arc.dur;
        const dim = s.focus && arc.country !== s.focus;
        const head = Math.min(1, u);
        const tail = Math.max(0, Math.min(1, u - 0.38 - Math.max(0, u - 1) * 0.6));
        if (tail >= 1) continue;
        const ra = rot(arc.a, s.yaw, s.pitch), rb = rot(arc.b, s.yaw, s.pitch);
        let prev: ReturnType<typeof proj> | null = null;
        for (let i = 0; i <= 20; i++) {
          const t = tail + ((head - tail) * i) / 20;
          const pt = proj(slerp(ra, rb, t), Math.sin(Math.PI * t) * arc.h);
          if (prev && pt.vis && prev.vis) {
            const al = (i / 20) * (dim ? 0.12 : 1);
            c.beginPath();
            c.moveTo(prev.x, prev.y);
            c.lineTo(pt.x, pt.y);
            if (!dim) {
              c.strokeStyle = `rgba(${MINT},${al * 0.25})`;
              c.lineWidth = (2 + (i / 20) * 4) * dpr;
              c.stroke();
            }
            c.strokeStyle = `rgba(${ACCENT},${al})`;
            c.lineWidth = (0.7 + (i / 20) * 1.5) * dpr;
            c.stroke();
          }
          prev = pt;
        }
        if (u < 1 && prev?.vis && !dim) {
          c.fillStyle = `rgb(${ACCENT})`;
          c.beginPath();
          c.arc(prev.x, prev.y, 1.8 * dpr, 0, Math.PI * 2);
          c.fill();
        }
        if (u >= 1 && !arc.landed) {
          arc.landed = true;
          s.pulses.push({ v: arc.b, t0: now });
        }
      }

      // Landing pulses
      s.pulses = s.pulses.filter((p) => now - p.t0 < 900).slice(-80);
      for (const p of s.pulses) {
        const v = rot(p.v, s.yaw, s.pitch);
        if (v[2] <= 0) continue;
        const u = (now - p.t0) / 900;
        c.strokeStyle = `rgba(${ACCENT},${(1 - u) * 0.7})`;
        c.lineWidth = 1.2 * dpr;
        c.beginPath();
        c.ellipse(cx + v[0] * R, cy - v[1] * R, (3 + u * 16) * dpr, (3 + u * 16) * dpr * Math.max(0.3, v[2]), 0, 0, Math.PI * 2);
        c.stroke();
      }

      // Country markers
      c.font = `600 ${11 * dpr}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      c.textBaseline = "middle";
      for (const k of countries) {
        const v = rot(hubs[k.id], s.yaw, s.pitch);
        screen.current[k.id] = { x: 0, y: 0, vis: false };
        if (v[2] <= 0.05) continue;
        const x = cx + v[0] * R, y = cy - v[1] * R;
        const hl = s.focus === k.id || s.hover === k.id;
        const gr = c.createRadialGradient(x, y, 0, x, y, (hl ? 18 : 11) * dpr);
        gr.addColorStop(0, `rgba(${MINT},${hl ? 0.6 : 0.4})`);
        gr.addColorStop(1, `rgba(${MINT},0)`);
        c.fillStyle = gr;
        c.beginPath();
        c.arc(x, y, (hl ? 18 : 11) * dpr, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = `rgb(${ACCENT})`;
        c.beginPath();
        c.arc(x, y, (hl ? 3.6 : 2.6) * dpr, 0, Math.PI * 2);
        c.fill();
        if (v[2] > 0.35 || hl) {
          c.globalAlpha = Math.min(1, (v[2] - 0.2) * 2.5) * (s.focus && !hl ? 0.35 : 1);
          c.fillStyle = "rgba(23,33,29,0.9)"; // --color-ink
          c.fillText(k.code, x + 8 * dpr, y - 1 * dpr);
          c.globalAlpha = 1;
        }
        screen.current[k.id] = { x: x / dpr, y: y / dpr, vis: true };
      }

      if (visible) raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => {
      ro.disconnect();
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [land, countries, hubs, spin]);

  const onDown = (e: React.PointerEvent) => {
    const s = sim.current;
    s.dragging = true;
    s.target = null;
    s.lastInput = performance.now();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    let lx = e.clientX, ly = e.clientY, lt = performance.now();
    const k = 0.006;
    const mv = (ev: PointerEvent) => {
      const t = performance.now();
      const dx = ev.clientX - lx, dy = ev.clientY - ly;
      s.yaw += dx * k;
      s.pitch += dy * k;
      const dtt = Math.max(1, t - lt) / 1000;
      s.vyaw = (dx * k) / dtt;
      s.vpitch = (dy * k) / dtt;
      [lx, ly, lt, s.lastInput] = [ev.clientX, ev.clientY, t, t];
    };
    const up = () => {
      s.dragging = false;
      s.lastInput = performance.now();
      el.removeEventListener("pointermove", mv);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
    el.addEventListener("pointermove", mv);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };

  const onMove = (e: React.PointerEvent) => {
    const cv = canvasRef.current, tip = tipRef.current;
    if (!cv || !tip || sim.current.dragging) return;
    const r = cv.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const hit = countries.find((g) => {
      const a = screen.current[g.id];
      return a?.vis && Math.hypot(a.x - x, a.y - y) < 14;
    });
    sim.current.hover = hit?.id ?? "";
    (e.currentTarget as HTMLElement).style.cursor = hit ? "pointer" : "";
    tip.style.opacity = hit ? "1" : "0";
    if (hit) {
      const sp = screen.current[hit.id];
      tip.style.transform = `translate(${sp.x + 14}px, ${sp.y - 14}px)`;
      tip.textContent = `${hit.name} · ${(stats.by[hit.id] ?? 0).toFixed(1)} clicks/s`;
    }
  };

  const sorted = countries.slice().sort((a, b) => (stats.by[b.id] ?? 0) - (stats.by[a.id] ?? 0));
  const maxC = Math.max(1, ...Object.values(stats.by));

  return (
    <div className={cn("relative flex h-[620px] w-full flex-col md:h-[560px] md:flex-row", className)}>
      {/* Globe */}
      <div className="relative min-h-0 min-w-0 flex-1">
        <div className="pointer-events-none absolute left-0 top-0 z-10">
          <p className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <span className="h-2 w-2 rounded-full bg-accent" aria-hidden />
            Simulated traffic
          </p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-figure font-semibold tracking-tight text-ink num">{stats.cps.toFixed(1)}</span>
            <span className="text-sm text-muted">clicks/s</span>
          </p>
          <Spark data={stats.spark} />
        </div>
        <div className="absolute bottom-0 right-0 z-10 flex gap-1.5">
          {focus && (
            <button type="button" onClick={() => setFocus("")} className="btn btn-secondary btn-sm rounded-full">
              All countries
            </button>
          )}
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Resume animation" : "Pause animation"}
            className="btn btn-secondary btn-sm w-9 rounded-full p-0"
          >
            <svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor" aria-hidden>
              {paused ? <path d="M3 1.5v9l7.5-4.5z" /> : <path d="M2.5 2h2.5v8H2.5zM7 2h2.5v8H7z" />}
            </svg>
          </button>
        </div>
        <div ref={wrapRef} className="absolute inset-0">
          <canvas
            ref={canvasRef}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerLeave={() => {
              sim.current.hover = "";
              if (tipRef.current) tipRef.current.style.opacity = "0";
            }}
            onClick={() => sim.current.hover && setFocus((f) => (f === sim.current.hover ? "" : sim.current.hover))}
            className="block cursor-grab touch-none select-none active:cursor-grabbing"
            role="img"
            aria-label={`Globe with simulated clicks arriving in ${countries.length} countries`}
          />
          <div
            ref={tipRef}
            className="pointer-events-none absolute left-0 top-0 z-20 whitespace-nowrap rounded-btn bg-paper px-2.5 py-1.5 text-xs font-medium text-ink opacity-0 shadow-pop transition-opacity"
          />
        </div>
      </div>

      {/* Countries */}
      <div className="relative z-10 flex max-h-[42%] w-full shrink-0 flex-col md:max-h-none md:w-[280px]">
        <div className="flex items-center justify-between px-2.5 pb-2 pt-4 md:pt-0">
          <span className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Countries</span>
          <span className="text-xs text-muted">clicks/s</span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {sorted.map((k) => {
            const v = stats.by[k.id] ?? 0;
            const on = focus === k.id;
            return (
              <button
                key={k.id}
                type="button"
                aria-pressed={on}
                onClick={() => setFocus(on ? "" : k.id)}
                onPointerEnter={() => (sim.current.hover = k.id)}
                onPointerLeave={() => (sim.current.hover = "")}
                className={cn(
                  "flex w-full items-center gap-3 rounded-btn px-2.5 py-2 text-left transition-[background-color,opacity] duration-200 hover:bg-paper-2",
                  on && "bg-accent-subtle",
                  focus && !on && "opacity-50",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
                    {k.name}
                    <span className="font-mono text-[10px] text-muted">{k.code}</span>
                  </span>
                  <span className="mt-1 block h-[3px] overflow-hidden rounded-full bg-paper-3">
                    <span className="block h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${(v / maxC) * 100}%` }} />
                  </span>
                </span>
                <span className="font-mono text-xs text-ink num">{v.toFixed(1)}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Spark({ data, w = 140, h = 28 }: { data: number[]; w?: number; h?: number }) {
  if (data.length < 2) return <div style={{ width: w, height: h }} />;
  const mx = Math.max(...data) * 1.15 || 1;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - (v / mx) * (h - 2)}`).join(" ");
  return (
    <svg width={w} height={h} className="mt-1 overflow-visible" aria-hidden>
      <polygon points={`0,${h} ${pts} ${w},${h}`} fill="var(--color-accent-subtle)" />
      <polyline points={pts} fill="none" strokeWidth="1.5" strokeLinejoin="round" stroke="var(--color-accent)" />
    </svg>
  );
}

export default GlobeTraffic;
