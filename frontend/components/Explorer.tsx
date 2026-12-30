"use client";

// Visualise panel: chart any rows of the sheet, plot one row against another, or explore a
// formula with sliders. Data comes from the sheet's own computed cells; curves are computed here.
import { useMemo, useState } from "react";
import Plot, { type Param, type Series } from "@/components/Plot";
import { program } from "@/lib/mathexpr";
import type { Sheet } from "@/lib/sheets";

type Row = { r: number; label: string; vals: (number | null)[]; head: string[] };
export function sheetRows(sheet: Sheet | null): Row[] {
  if (!sheet) return [];
  const out: Row[] = [];
  let head: string[] = [];
  sheet.rows.forEach((line, r) => {
    if (line.some((c) => c.kind === "header")) { head = line.slice(1).map((c) => c.display); return; }
    const vals = line.slice(1).map((c) => (typeof c.value === "number" && isFinite(c.value) ? c.value : null));
    if (vals.some((v) => v !== null) && line[0]?.display) out.push({ r, label: line[0].display, vals, head });
  });
  return out;
}

export type Preset = { name: string; x: string; text: string; params: Param[]; view?: { x0: number; x1: number } };
export const PRESETS: Preset[] = [
  { name: "Call and put value vs spot (Black-Scholes)", x: "S", view: { x0: 50, x1: 150 },
    text: "d1 = (ln(S/K)+(r-q+v^2/2)*t)/(v*sqrt(t))\nd2 = d1 - v*sqrt(t)\ncall = S*exp(-q*t)*N(d1) - K*exp(-r*t)*N(d2)\nput = K*exp(-r*t)*N(-d2) - S*exp(-q*t)*N(-d1)\npayoff = max(S-K,0)",
    params: [{ name: "K", min: 50, max: 150, step: 1, value: 100 }, { name: "v", min: 0.05, max: 0.8, step: 0.01, value: 0.2 }, { name: "t", min: 0.02, max: 3, step: 0.01, value: 0.25 }, { name: "r", min: 0, max: 0.1, step: 0.0025, value: 0.04 }, { name: "q", min: 0, max: 0.06, step: 0.0025, value: 0 }] },
  { name: "Delta and gamma vs spot", x: "S", view: { x0: 50, x1: 150 },
    text: "d1 = (ln(S/K)+(r+v^2/2)*t)/(v*sqrt(t))\ndelta = N(d1)\ngamma100 = 100*n(d1)/(S*v*sqrt(t))",
    params: [{ name: "K", min: 50, max: 150, step: 1, value: 100 }, { name: "v", min: 0.05, max: 0.8, step: 0.01, value: 0.2 }, { name: "t", min: 0.02, max: 3, step: 0.01, value: 0.25 }, { name: "r", min: 0, max: 0.1, step: 0.0025, value: 0.04 }] },
  { name: "Bond price vs yield (convexity)", x: "y", view: { x0: 0, x1: 0.12 },
    text: "price = 100*c/y*(1-(1+y/2)^(-2*n)) + 100*(1+y/2)^(-2*n)\nduration_line = P0 - D*P0*(y-y0)",
    params: [{ name: "c", min: 0, max: 0.1, step: 0.0025, value: 0.04 }, { name: "n", min: 1, max: 30, step: 1, value: 10 }, { name: "y0", min: 0.005, max: 0.1, step: 0.0025, value: 0.04 }, { name: "P0", min: 50, max: 150, step: 0.1, value: 100 }, { name: "D", min: 0, max: 20, step: 0.1, value: 8.1 }] },
  { name: "NPV vs discount rate (find the IRR)", x: "r", view: { x0: 0, x1: 0.3 },
    text: "npv = -C0 + CF/(1+r) + CF/(1+r)^2 + CF/(1+r)^3 + (CF+TV)/(1+r)^4",
    params: [{ name: "C0", min: 0, max: 500, step: 5, value: 300 }, { name: "CF", min: 0, max: 200, step: 1, value: 80 }, { name: "TV", min: 0, max: 400, step: 5, value: 100 }] },
  { name: "Growth: simple vs compound", x: "t", view: { x0: 0, x1: 30 },
    text: "simple = P*(1+r*t)\ncompound = P*(1+r/m)^(m*t)\ncontinuous = P*exp(r*t)",
    params: [{ name: "P", min: 1, max: 1000, step: 1, value: 100 }, { name: "r", min: 0, max: 0.2, step: 0.005, value: 0.06 }, { name: "m", min: 1, max: 12, step: 1, value: 1 }] },
  { name: "Option payoff: call spread and straddle", x: "S", view: { x0: 50, x1: 160 },
    text: "call_spread = max(S-K1,0) - max(S-K2,0)\nstraddle = max(S-K1,0) + max(K1-S,0) - prem",
    params: [{ name: "K1", min: 50, max: 150, step: 1, value: 100 }, { name: "K2", min: 60, max: 160, step: 1, value: 130 }, { name: "prem", min: 0, max: 30, step: 0.5, value: 8 }] },
  { name: "Credit: survival and default probability", x: "t", view: { x0: 0, x1: 10 },
    text: "lam = s/(1-R)\nsurvival = exp(-lam*t)\ndefault = 1 - exp(-lam*t)",
    params: [{ name: "s", min: 0.001, max: 0.1, step: 0.0005, value: 0.018 }, { name: "R", min: 0, max: 0.9, step: 0.05, value: 0.4 }] },
];

export function guessParam(name: string): Param {
  return { name, min: 0, max: 10, step: 0.01, value: 1 };
}

export function FunctionLab({ init }: { init?: Partial<Preset> }) {
  const [pi, setPi] = useState(init?.text ? -1 : 0);
  const base = useMemo(() => (pi >= 0 ? PRESETS[pi] : { name: "Custom", x: init?.x ?? "x", text: init?.text ?? "", params: init?.params ?? [], view: init?.view }), [pi, init]);
  const [text, setText] = useState(base.text);
  const [xVar, setXVar] = useState(base.x);
  const prog = useMemo(() => program(text, xVar), [text, xVar]);
  const params = useMemo(() => prog.params.map((n) => base.params.find((p) => p.name === n) ?? guessParam(n)), [prog.params, base]);
  const choose = (i: number) => { setPi(i); setText(PRESETS[i].text); setXVar(PRESETS[i].x); };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
        <select value={pi} onChange={(e) => choose(+e.target.value)} className="h-7 rounded-md border border-[var(--line)] bg-[var(--surface)] px-1">
          {pi < 0 && <option value={-1}>Custom</option>}
          {PRESETS.map((p, i) => <option key={p.name} value={i}>{p.name}</option>)}
        </select>
        <label className="flex items-center gap-1">Variable on the x axis <input value={xVar} onChange={(e) => setXVar(e.target.value.replace(/\W/g, "") || "x")} className="h-7 w-12 rounded border border-[var(--line)] bg-[var(--surface)] px-1 font-mono" /></label>
      </div>
      <textarea value={text} onChange={(e) => { setText(e.target.value); if (pi >= 0) setPi(-1); }} rows={Math.min(6, Math.max(2, text.split("\n").length))} spellCheck={false}
        className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] p-2 font-mono text-[12.5px] leading-relaxed" aria-label="Formulas, one per line" />
      <p className="text-[11.5px] text-[var(--muted)]">One formula per line. A line like <code>d1 = ...</code> defines a helper; other lines become curves. Any other letter gets a slider. Functions: exp, ln, sqrt, N (normal CDF), n (normal density), max, min, abs.</p>
      {prog.error ? <p className="text-[12.5px] text-[var(--bad)]">{prog.error}</p>
        : <Plot curves={prog.curves.filter((c) => !/^d\d$/.test(c.label))} params={params} xName={xVar} view={base.view} />}
    </div>
  );
}

export default function Explorer({ sheet, onClose }: { sheet: Sheet | null; onClose: () => void }) {
  const rows = useMemo(() => sheetRows(sheet), [sheet]);
  const [mode, setMode] = useState<"rows" | "xy" | "fn">("rows");
  const [pick, setPick] = useState<number[]>(() => rows.filter((x) => x.vals.filter((v) => v !== null).length >= 2).slice(0, 1).map((x) => x.r));
  const [kind, setKind] = useState<"line" | "bar">("line");
  const [xr, setXr] = useState<number | null>(null);
  const [yr, setYr] = useState<number | null>(null);
  const chosen = rows.filter((x) => pick.includes(x.r));
  const head = chosen[0]?.head ?? [];
  const series: Series[] = chosen.map((x) => ({ name: x.label, kind, pts: x.vals.map((v, i) => [i, v ?? NaN] as [number, number]).filter(([, v]) => isFinite(v)) }));
  const X = rows.find((x) => x.r === xr), Y = rows.find((x) => x.r === yr);
  const xy: Series[] = X && Y ? [{ name: `${Y.label} vs ${X.label}`, kind: "dots", pts: X.vals.map((v, i) => [v ?? NaN, Y.vals[i] ?? NaN] as [number, number]).filter(([a, b]) => isFinite(a) && isFinite(b)).sort((a, b) => a[0] - b[0]) }] : [];
  const tab = (k: typeof mode, l: string) => <button role="tab" aria-selected={mode === k} onClick={() => setMode(k)} className={`pb-1 ${mode === k ? "sel-line font-semibold text-[var(--ink)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>{l}</button>;
  const sel = "h-7 max-w-[220px] rounded-md border border-[var(--line)] bg-[var(--surface)] px-1";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <div role="dialog" aria-label="Visualise" className="fade-in flex max-h-[92vh] w-[min(980px,100%)] flex-col overflow-hidden rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] shadow-lg">
        <div className="flex items-center gap-5 border-b border-[var(--line)] px-4 pt-3 text-[13px]" role="tablist">
          <h2 className="pb-1 text-[14px] font-semibold">Visualise</h2>
          {tab("rows", "Sheet rows")}{tab("xy", "Row against row")}{tab("fn", "Formula lab")}
          <button onClick={onClose} className="ml-auto pb-1 text-[var(--muted)] hover:text-[var(--ink)]" aria-label="Close">Close</button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-4">
          {mode === "rows" && (
            <div className="grid gap-4 md:grid-cols-[1fr_230px]">
              <div>
                <div className="mb-2 flex gap-1 text-[12px]">{(["line", "bar"] as const).map((k) => <button key={k} onClick={() => setKind(k)} aria-pressed={kind === k} className={`h-7 rounded-md border px-2 ${kind === k ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--line)]"}`}>{k === "line" ? "Line" : "Bars"}</button>)}</div>
                {series.length ? <Plot series={series} xLabels={head} xName="column" yName="value" /> : <p className="text-[12.5px] text-[var(--muted)]">Tick rows on the right. Rows you solve appear as you fill them in.</p>}
              </div>
              <ul className="max-h-[420px] space-y-0.5 overflow-auto text-[12.5px]">
                {rows.length === 0 && <li className="text-[var(--muted)]">No numeric rows yet.</li>}
                {rows.map((x) => <li key={x.r}><label className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 hover:bg-[var(--hover)]">
                  <input type="checkbox" checked={pick.includes(x.r)} onChange={(e) => setPick((p) => (e.target.checked ? [...p, x.r] : p.filter((y) => y !== x.r)))} />
                  <span className="num w-6 text-[var(--muted)]">{x.r + 1}</span><span className="truncate">{x.label}</span></label></li>)}
              </ul>
            </div>
          )}
          {mode === "xy" && (
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2 text-[12.5px]">
                x <select className={sel} value={xr ?? ""} onChange={(e) => setXr(e.target.value === "" ? null : +e.target.value)}><option value="">Choose a row</option>{rows.map((x) => <option key={x.r} value={x.r}>{x.label}</option>)}</select>
                y <select className={sel} value={yr ?? ""} onChange={(e) => setYr(e.target.value === "" ? null : +e.target.value)}><option value="">Choose a row</option>{rows.map((x) => <option key={x.r} value={x.r}>{x.label}</option>)}</select>
              </div>
              {xy.length && xy[0].pts.length ? <Plot series={xy} xName={X!.label} yName={Y!.label} /> : <p className="text-[12.5px] text-[var(--muted)]">Pick two rows with values in the same columns, for example yield and price.</p>}
            </div>
          )}
          {mode === "fn" && <FunctionLab />}
        </div>
      </div>
    </div>
  );
}
