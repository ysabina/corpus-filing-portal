"use client";

// Interactive graph canvas in the spirit of GeoGebra: drag to pan, scroll or pinch buttons to zoom,
// hover for a crosshair readout, click a curve to place a point you can drag along it, with its
// tangent and slope. Sliders change parameters live. Every number is computed here, never by a model.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Env } from "@/lib/mathexpr";

export type Series = { name: string; pts: [number, number][]; kind?: "line" | "bar" | "dots" };
export type Curve = { label: string; f: (x: number, p: Env) => number };
export type Param = { name: string; min: number; max: number; step: number; value: number };
type View = { x0: number; x1: number; y0: number; y1: number };

const COLORS = ["var(--accent)", "var(--term-amber)", "var(--input-blue)", "var(--good)", "var(--bad)", "var(--accent-2)"];
const fmt = (v: number) => {
  if (!isFinite(v)) return "n/a";
  const a = Math.abs(v);
  if (a !== 0 && (a < 1e-3 || a >= 1e7)) return v.toExponential(2);
  return v.toLocaleString("en-US", { maximumFractionDigits: a < 1 ? 4 : a < 100 ? 3 : 1 });
};
function ticks(a: number, b: number, n = 6) {
  const span = b - a; if (!(span > 0)) return [];
  const raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let t = Math.ceil(a / step) * step; t <= b + 1e-9 * span; t += step) out.push(Math.abs(t) < step * 1e-9 ? 0 : t);
  return out;
}

export function fitView(series: Series[], curves: Curve[], p: Env, hint?: Partial<View>): View {
  let xs: number[] = [], ys: number[] = [];
  series.forEach((s) => s.pts.forEach(([x, y]) => { if (isFinite(x) && isFinite(y)) { xs.push(x); ys.push(y); } }));
  let x0 = hint?.x0 ?? (xs.length ? Math.min(...xs) : -5), x1 = hint?.x1 ?? (xs.length ? Math.max(...xs) : 5);
  if (x1 <= x0) { x0 -= 1; x1 += 1; }
  if (curves.length) for (let i = 0; i <= 120; i++) { const x = x0 + (x1 - x0) * i / 120; curves.forEach((c) => { const y = c.f(x, p); if (isFinite(y)) ys.push(y); }); }
  if (series.some((s) => s.kind === "bar")) ys.push(0);
  ys = ys.sort((a, b) => a - b);
  const lo = ys.length ? ys[Math.floor(ys.length * 0.01)] : -5, hi = ys.length ? ys[Math.ceil(ys.length * 0.99) - 1] : 5;
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.1;
  xs = []; const xp = series.some((s) => s.kind === "bar") ? 0.7 : (x1 - x0) * 0.04;
  return { x0: x0 - xp, x1: x1 + xp, y0: hint?.y0 ?? lo - pad, y1: hint?.y1 ?? hi + pad };
}

export default function Plot({ series = [], curves = [], params = [], xLabels, xName = "x", yName = "y", height = 320, view: initView }: {
  series?: Series[]; curves?: Curve[]; params?: Param[]; xLabels?: string[]; xName?: string; yName?: string; height?: number; view?: Partial<View>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, e.contentRect.width)));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  const [pv, setPv] = useState<Env>(() => Object.fromEntries(params.map((p) => [p.name, p.value])));
  const paramKey = params.map((p) => `${p.name}:${p.value}`).join("|");
  useEffect(() => { setPv(Object.fromEntries(params.map((p) => [p.name, p.value]))); }, [paramKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const dataKey = JSON.stringify(series.map((s) => s.pts.length + s.name)) + curves.map((c) => c.label).join("|") + JSON.stringify(initView ?? {});
  const [view, setView] = useState<View>(() => fitView(series, curves, pv, initView));
  useEffect(() => { setView(fitView(series, curves, pv, initView)); }, [dataKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [pins, setPins] = useState<{ c: number; x: number }[]>([]);
  const [deriv, setDeriv] = useState(false);
  const [hidden, setHidden] = useState<string[]>([]);
  const drag = useRef<{ mode: "pan" | "pin"; px: number; py: number; v: View; pin?: number } | null>(null);

  const H = height, L = 56, R = 12, T = 10, B = 28;
  const iw = w - L - R, ih = H - T - B;
  const sx = useCallback((x: number) => L + (x - view.x0) / (view.x1 - view.x0) * iw, [view, iw]);
  const sy = useCallback((y: number) => T + (view.y1 - y) / (view.y1 - view.y0) * ih, [view, ih]);
  const ix = (px: number) => view.x0 + (px - L) / iw * (view.x1 - view.x0);
  const iy = (py: number) => view.y1 - (py - T) / ih * (view.y1 - view.y0);

  const slope = (c: Curve, x: number) => { const h = (view.x1 - view.x0) * 1e-4; return (c.f(x + h, pv) - c.f(x - h, pv)) / (2 * h); };
  const path = (fy: (x: number) => number) => {
    let d = "", pen = false;
    for (let i = 0; i <= iw; i += 2) {
      const x = ix(L + i), y = fy(x);
      if (!isFinite(y) || Math.abs(sy(y)) > 1e5) { pen = false; continue; }
      d += `${pen ? "L" : "M"}${(L + i).toFixed(1)},${sy(y).toFixed(1)}`; pen = true;
    }
    return d;
  };
  const shownCurves = curves.map((c, i) => ({ c, i })).filter(({ c }) => !hidden.includes(c.label));
  const shownSeries = series.map((s, i) => ({ s, i: i + curves.length })).filter(({ s }) => !hidden.includes(s.name));
  const bars = shownSeries.filter(({ s }) => s.kind === "bar");

  const zoom = (k: number, cx?: number, cy?: number) => setView((v) => {
    const fx = cx ?? (v.x0 + v.x1) / 2, fy = cy ?? (v.y0 + v.y1) / 2;
    return { x0: fx - (fx - v.x0) * k, x1: fx + (v.x1 - fx) * k, y0: fy - (fy - v.y0) * k, y1: fy + (v.y1 - fy) * k };
  });
  const onWheel = (e: React.WheelEvent) => { const r = (e.currentTarget as SVGElement).getBoundingClientRect(); zoom(e.deltaY > 0 ? 1.12 : 1 / 1.12, ix(e.clientX - r.left), iy(e.clientY - r.top)); };
  useEffect(() => { // stop the page scrolling while zooming the graph
    const el = box.current; if (!el) return;
    const stop = (e: WheelEvent) => { if ((e.target as Element).closest("svg[data-plot]")) e.preventDefault(); };
    el.addEventListener("wheel", stop, { passive: false }); return () => el.removeEventListener("wheel", stop);
  }, []);
  const local = (e: React.PointerEvent) => { const r = (e.currentTarget as SVGElement).getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const onDown = (e: React.PointerEvent) => {
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const [px, py] = local(e);
    const hit = pins.findIndex((p) => { const c = curves[p.c]; const y = c?.f(p.x, pv); return c && Math.hypot(sx(p.x) - px, sy(y) - py) < 10; });
    drag.current = { mode: hit >= 0 ? "pin" : "pan", px, py, v: view, pin: hit };
  };
  const onMove = (e: React.PointerEvent) => {
    const [px, py] = local(e);
    setHover({ x: px, y: py });
    const d = drag.current; if (!d) return;
    if (d.mode === "pin" && d.pin !== undefined) { const x = ix(px); setPins((ps) => ps.map((p, i) => (i === d.pin ? { ...p, x } : p))); return; }
    const dx = (px - d.px) / iw * (d.v.x1 - d.v.x0), dy = (py - d.py) / ih * (d.v.y1 - d.v.y0);
    setView({ x0: d.v.x0 - dx, x1: d.v.x1 - dx, y0: d.v.y0 + dy, y1: d.v.y1 + dy });
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null;
    const [px, py] = local(e);
    if (!d || d.mode !== "pan" || Math.hypot(px - d.px, py - d.py) > 4) return;
    // a click (not a drag): pin the nearest curve under the pointer
    const x = ix(px);
    let best = -1, dist = 14;
    shownCurves.forEach(({ c, i }) => { const y = c.f(x, pv); const dd = Math.abs(sy(y) - py); if (isFinite(y) && dd < dist) { dist = dd; best = i; } });
    if (best >= 0) setPins((ps) => [...ps.slice(-3), { c: best, x }]);
  };

  // nearest data point to the pointer for the readout
  const readout = useMemo(() => {
    if (!hover || hover.x < L || hover.x > L + iw) return null;
    const x = ix(hover.x);
    const rows: { name: string; color: string; x: number; y: number }[] = [];
    shownCurves.forEach(({ c, i }) => rows.push({ name: c.label, color: COLORS[i % COLORS.length], x, y: c.f(x, pv) }));
    shownSeries.forEach(({ s, i }) => {
      let bp: [number, number] | null = null;
      s.pts.forEach((p) => { if (!bp || Math.abs(p[0] - x) < Math.abs(bp[0] - x)) bp = p; });
      if (bp) rows.push({ name: s.name, color: COLORS[i % COLORS.length], x: (bp as [number, number])[0], y: (bp as [number, number])[1] });
    });
    return { x, rows };
  }, [hover, view, pv, series, curves, hidden]); // eslint-disable-line react-hooks/exhaustive-deps

  const xt = ticks(view.x0, view.x1, Math.max(3, Math.round(iw / 90))), yt = ticks(view.y0, view.y1, Math.max(3, Math.round(ih / 50)));
  const short = (l: string) => (l.length > 16 ? l.slice(0, 15) + "…" : l);
  const xLab = (t: number) => (xLabels ? (Number.isInteger(t) && xLabels[t] !== undefined ? short(xLabels[t]) : "") : fmt(t));
  const legend = [...curves.map((c) => c.label), ...series.map((s) => s.name)];
  const btn = "h-7 rounded-md border border-[var(--line)] px-2 text-[12px] hover:border-[var(--line-strong)] hover:text-[var(--ink)]";

  return (
    <div ref={box} className="w-full select-none">
      <div className="mb-1.5 flex flex-wrap items-center gap-1 text-[12px] text-[var(--muted)]">
        <button className={btn} onClick={() => zoom(1 / 1.4)} aria-label="Zoom in">+</button>
        <button className={btn} onClick={() => zoom(1.4)} aria-label="Zoom out">−</button>
        <button className={btn} onClick={() => setView(fitView(series, curves, pv, initView))}>Fit</button>
        {curves.length > 0 && <button className={`${btn} ${deriv ? "border-[var(--accent)] bg-[var(--accent-soft)]" : ""}`} aria-pressed={deriv} onClick={() => setDeriv((d) => !d)} title="Plot the slope of each curve">Slope curve</button>}
        {pins.length > 0 && <button className={btn} onClick={() => setPins([])}>Clear points</button>}
        <span className="ml-auto hidden sm:inline">Drag to pan, scroll to zoom{curves.length ? ", click a curve to place a point" : ""}</span>
      </div>
      <svg data-plot width={w} height={H} className="block touch-none rounded-md border border-[var(--line)] bg-[var(--bg)]" style={{ cursor: drag.current?.mode === "pan" ? "grabbing" : "crosshair" }}
        onWheel={onWheel} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={() => { setHover(null); drag.current = null; }}
        role="img" aria-label={`Graph of ${legend.join(", ")}`}>
        <defs><clipPath id="plotclip"><rect x={L} y={T} width={iw} height={ih} /></clipPath></defs>
        {xt.map((t) => <line key={`gx${t}`} x1={sx(t)} x2={sx(t)} y1={T} y2={T + ih} stroke="var(--grid-line)" />)}
        {yt.map((t) => <line key={`gy${t}`} x1={L} x2={L + iw} y1={sy(t)} y2={sy(t)} stroke="var(--grid-line)" />)}
        {view.y0 < 0 && view.y1 > 0 && <line x1={L} x2={L + iw} y1={sy(0)} y2={sy(0)} stroke="var(--line-strong)" />}
        {!xLabels && view.x0 < 0 && view.x1 > 0 && <line x1={sx(0)} x2={sx(0)} y1={T} y2={T + ih} stroke="var(--line-strong)" />}
        {xt.map((t) => <text key={`tx${t}`} x={sx(t)} y={H - 9} textAnchor="middle" fontSize={11} fill="var(--muted)">{xLab(t)}</text>)}
        {yt.map((t) => <text key={`ty${t}`} x={L - 6} y={sy(t) + 4} textAnchor="end" fontSize={11} fill="var(--muted)">{fmt(t)}</text>)}
        <g clipPath="url(#plotclip)">
          {bars.map(({ s, i }, bi) => {
            const bw = Math.max(2, (sx(1) - sx(0)) * 0.7 / bars.length);
            return s.pts.map(([x, y], k) => <rect key={`${s.name}${k}`} x={sx(x) - bw * bars.length / 2 + bi * bw} width={bw} y={Math.min(sy(y), sy(0))} height={Math.abs(sy(y) - sy(0))} fill={COLORS[i % COLORS.length]} opacity={0.75} />);
          })}
          {shownSeries.filter(({ s }) => s.kind !== "bar").map(({ s, i }) => (
            <g key={s.name}>
              {s.kind !== "dots" && <polyline fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth={2} points={s.pts.filter(([, y]) => isFinite(y)).map(([x, y]) => `${sx(x)},${sy(y)}`).join(" ")} />}
              {s.pts.map(([x, y], k) => isFinite(y) && <circle key={k} cx={sx(x)} cy={sy(y)} r={s.kind === "dots" ? 3.5 : 2.5} fill={COLORS[i % COLORS.length]} />)}
            </g>
          ))}
          {shownCurves.map(({ c, i }) => <path key={c.label} d={path((x) => c.f(x, pv))} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth={2.2} />)}
          {deriv && shownCurves.map(({ c, i }) => <path key={`d${c.label}`} d={path((x) => slope(c, x))} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth={1.4} strokeDasharray="5 4" />)}
          {pins.map((p, k) => {
            const c = curves[p.c]; if (!c) return null;
            const y = c.f(p.x, pv), m = slope(c, p.x), col = COLORS[p.c % COLORS.length];
            const dx = (view.x1 - view.x0) * 0.18;
            return <g key={k}>
              <line x1={sx(p.x - dx)} y1={sy(y - m * dx)} x2={sx(p.x + dx)} y2={sy(y + m * dx)} stroke={col} strokeDasharray="3 3" />
              <line x1={sx(p.x)} x2={sx(p.x)} y1={sy(y)} y2={T + ih} stroke={col} strokeOpacity={0.35} />
              <circle cx={sx(p.x)} cy={sy(y)} r={6} fill="var(--surface)" stroke={col} strokeWidth={2.5} style={{ cursor: "grab" }} />
              <text x={sx(p.x) + 9} y={sy(y) - 9} fontSize={11.5} fill="var(--ink)">({fmt(p.x)}, {fmt(y)}) slope {fmt(m)}</text>
            </g>;
          })}
          {hover && readout && !drag.current && <line x1={hover.x} x2={hover.x} y1={T} y2={T + ih} stroke="var(--muted)" strokeOpacity={0.4} />}
        </g>
        <text x={L + iw} y={T + ih - 4} textAnchor="end" fontSize={11} fill="var(--muted)">{xName}</text>
        <text x={L + 4} y={T + 12} fontSize={11} fill="var(--muted)">{yName}</text>
      </svg>
      <div className="mt-1.5 flex min-h-[22px] flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
        {legend.map((n, i) => (
          <button key={n} onClick={() => setHidden((h) => (h.includes(n) ? h.filter((x) => x !== n) : [...h, n]))} aria-pressed={!hidden.includes(n)}
            className={`flex items-center gap-1.5 ${hidden.includes(n) ? "text-[var(--muted)] line-through" : ""}`} title="Show or hide">
            <span className="inline-block h-2 w-3 rounded-sm" style={{ background: COLORS[i % COLORS.length] }} />{n}
          </button>
        ))}
        {readout && <span className="num ml-auto text-[var(--muted)]">{xName} {xLabels ? xLabels[Math.round(readout.x)] ?? "" : fmt(readout.x)}: {readout.rows.map((r) => `${r.name} ${fmt(r.y)}`).join(" · ")}</span>}
      </div>
      {params.length > 0 && (
        <div className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
          {params.map((p) => (
            <label key={p.name} className="flex items-center gap-2 text-[12.5px]">
              <span className="w-10 shrink-0 font-mono">{p.name}</span>
              <input type="range" min={p.min} max={p.max} step={p.step} value={pv[p.name] ?? p.value} onChange={(e) => setPv((v) => ({ ...v, [p.name]: +e.target.value }))} className="min-w-0 flex-1 accent-[var(--accent)]" />
              <input type="number" step={p.step} value={pv[p.name] ?? p.value} onChange={(e) => setPv((v) => ({ ...v, [p.name]: +e.target.value }))} className="num h-6 w-20 rounded border border-[var(--line)] bg-[var(--surface)] px-1 text-right" />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
