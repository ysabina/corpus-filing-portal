"use client";

import { useEffect, useState } from "react";
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Plot from "@/components/Plot";
import type { Company } from "@/lib/api";
import { HEALTH_STYLE, loadProgress, papi, type Picture as Pic, type PicRow, type Progress } from "@/lib/problems";

const C = { t: "var(--accent)", t2: "var(--accent-2)", a: "var(--amber)", r: "var(--bad)", ink: "var(--ink)", g: "var(--good)" };
const pct = (v: unknown) => (typeof v === "number" ? `${(v * 100).toFixed(1)}%` : "");
const m = (v: unknown) => (typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 0 }) : "");

type ChartDef = { key: string; problem: string; title: string; caption: string; render: (rows: PicRow[], p: Pic) => React.ReactElement | null };

const axis = { tick: { fontSize: 11, fill: "var(--muted)" }, stroke: "var(--line)" };
const CHARTS: ChartDef[] = [
  { key: "margins", problem: "Gross margin and its trend", title: "Margins", caption: "Gross and operating margin by year",
    render: (rows) => <LineChart data={rows}><CartesianGrid stroke="var(--grid-line)" /><XAxis dataKey="year" {...axis} /><YAxis tickFormatter={pct} {...axis} width={48} /><Tooltip formatter={pct} /><Legend /><Line dataKey="gross_margin" name="Gross" stroke={C.t} strokeWidth={2.5} /><Line dataKey="operating_margin" name="Operating" stroke={C.a} strokeWidth={2.5} /></LineChart> },
  { key: "fcf", problem: "Free cash flow and conversion", title: "Cash generation", caption: "Operating cash flow, capex and free cash flow (USD m)",
    render: (rows) => <ComposedChart data={rows}><CartesianGrid stroke="var(--grid-line)" /><XAxis dataKey="year" {...axis} /><YAxis tickFormatter={m} {...axis} width={60} /><Tooltip formatter={m} /><Legend /><Bar dataKey="cfo" name="CFO" fill={C.t2} radius={[4, 4, 0, 0]} /><Bar dataKey="capex" name="Capex" fill={C.a} radius={[0, 0, 4, 4]} /><Line dataKey="fcf" name="FCF" stroke={C.ink} strokeWidth={2.5} /></ComposedChart> },
  { key: "cash", problem: "Roll cash forward", title: "Cash balance", caption: "Year-end cash including restricted (USD m)",
    render: (rows) => <ComposedChart data={rows}><CartesianGrid stroke="var(--grid-line)" /><XAxis dataKey="year" {...axis} /><YAxis tickFormatter={m} {...axis} width={60} /><Tooltip formatter={m} /><Area dataKey="cash" name="Cash" stroke={C.t} fill={C.t2} fillOpacity={0.35} /></ComposedChart> },
  { key: "cycle", problem: "Cash conversion cycle", title: "Working capital cycle", caption: "DSO and DIO add days, DPO removes them",
    render: (rows) => <ComposedChart data={rows.map((r) => ({ ...r, neg_dpo: typeof r.dpo === "number" ? -r.dpo : null }))}><CartesianGrid stroke="var(--grid-line)" /><XAxis dataKey="year" {...axis} /><YAxis {...axis} width={40} /><Tooltip /><Legend /><ReferenceLine y={0} stroke="var(--muted)" /><Bar dataKey="dso" stackId="a" name="DSO" fill={C.t2} /><Bar dataKey="dio" stackId="a" name="DIO" fill={C.t} /><Bar dataKey="neg_dpo" name="DPO" fill={C.a} /><Line dataKey="ccc" name="Cycle" stroke={C.ink} strokeWidth={2.5} /></ComposedChart> },
  { key: "dupont", problem: "DuPont decomposition", title: "What drives ROE", caption: "ROE with its three components",
    render: (rows) => <ComposedChart data={rows.slice(1)}><CartesianGrid stroke="var(--grid-line)" /><XAxis dataKey="year" {...axis} /><YAxis yAxisId="l" tickFormatter={pct} {...axis} width={48} /><YAxis yAxisId="r" orientation="right" {...axis} width={36} /><Tooltip /><Legend /><Bar yAxisId="l" dataKey="roe" name="ROE" fill={C.t2} radius={[4, 4, 0, 0]} /><Line yAxisId="r" dataKey="equity_multiplier" name="Equity multiplier" stroke={C.a} strokeWidth={2} /><Line yAxisId="r" dataKey="asset_turnover" name="Asset turnover" stroke={C.t} strokeWidth={2} /></ComposedChart> },
  { key: "quality", problem: "Earnings quality screen", title: "Earnings quality", caption: "Accrual ratio: below zero means cash exceeds profit",
    render: (rows) => <BarChart data={rows.slice(1)}><CartesianGrid stroke="var(--grid-line)" /><XAxis dataKey="year" {...axis} /><YAxis tickFormatter={pct} {...axis} width={48} /><Tooltip formatter={pct} /><ReferenceLine y={0.05} stroke={C.r} strokeDasharray="4 3" /><ReferenceLine y={0} stroke="var(--muted)" /><Bar dataKey="accruals" name="Accrual ratio" fill={C.t} radius={[4, 4, 4, 4]} /></BarChart> },
  { key: "credit", problem: "Credit memo: leverage and coverage", title: "Credit profile", caption: "Net leverage (left) and interest coverage (right)",
    render: (rows) => <ComposedChart data={rows}><CartesianGrid stroke="var(--grid-line)" /><XAxis dataKey="year" {...axis} /><YAxis yAxisId="l" {...axis} width={36} /><YAxis yAxisId="r" orientation="right" {...axis} width={36} /><Tooltip /><Legend /><ReferenceLine yAxisId="l" y={3} stroke={C.r} strokeDasharray="4 3" /><Bar yAxisId="l" dataKey="net_leverage" name="Net debt / EBITDA" fill={C.a} radius={[4, 4, 0, 0]} /><Line yAxisId="r" dataKey="coverage" name="EBITDA / interest" stroke={C.t} strokeWidth={2.5} /></ComposedChart> },
  { key: "forecast", problem: "Forecast, then test it", title: "Revenue outlook", caption: "History and a low, base and high forecast (USD m)",
    render: (rows, p) => {
      if (!p.forecast) return null;
      const f = p.forecast;
      const data = [...rows.map((r) => ({ year: r.year, actual: r.revenue })), ...f.years.map((y, i) => ({ year: y, band: [f.low[i], f.high[i]], base: f.base[i] }))];
      return <ComposedChart data={data}><CartesianGrid stroke="var(--grid-line)" /><XAxis dataKey="year" {...axis} /><YAxis tickFormatter={m} {...axis} width={64} /><Tooltip /><Legend /><Area dataKey="band" name="Range" stroke="none" fill={C.t2} fillOpacity={0.35} /><Line dataKey="actual" name="Reported" stroke={C.ink} strokeWidth={2.5} /><Line dataKey="base" name="Base case" stroke={C.t} strokeDasharray="5 4" strokeWidth={2.5} /></ComposedChart>;
    } },
  { key: "dcf", problem: "Build a two-stage DCF", title: "Where the value sits", caption: "DCF bridge from cash flows to equity (USD m)",
    render: (_rows, p) => {
      if (!p.forecast) return null;
      const v = p.forecast.valuation;
      const data = [{ n: "PV of FCF", v: v.pv_fcf }, { n: "PV of terminal", v: v.pv_terminal }, { n: "Enterprise value", v: v.enterprise_value }, { n: "Equity value", v: v.equity_value }];
      return <BarChart data={data}><CartesianGrid stroke="var(--grid-line)" /><XAxis dataKey="n" {...axis} /><YAxis tickFormatter={m} {...axis} width={70} /><Tooltip formatter={m} /><Bar dataKey="v" name="USD m" fill={C.t} radius={[6, 6, 0, 0]} /></BarChart>;
    } },
];

export default function Picture({ companies, tick, onOpen }: { companies: Company[]; tick: number; onOpen: (problemId: string, cik: string) => void }) {
  const real = companies.filter((c) => !c.is_synthetic);
  const [cik, setCik] = useState<string>("");
  const [pic, setPic] = useState<Pic | null>(null);
  const [explore, setExplore] = useState<string | null>(null);
  const [prog, setProg] = useState<Record<string, Progress>>({});
  const [fresh, setFresh] = useState<Set<string>>(new Set());

  useEffect(() => { if (!cik && real[0]) setCik(real[0].cik); }, [real, cik]);
  useEffect(() => { if (cik) papi.picture(cik).then(setPic).catch(() => setPic(null)); }, [cik]);
  useEffect(() => {
    const p = loadProgress();
    const before = new Set(JSON.parse(sessionStorage.getItem("corpus.seenUnlocks") ?? "[]"));
    const now = new Set(Object.entries(p).filter(([, v]) => v.solved).map(([k]) => k));
    setFresh(new Set([...now].filter((k) => !before.has(k))));
    sessionStorage.setItem("corpus.seenUnlocks", JSON.stringify([...now]));
    setProg(p);
  }, [tick]);

  // a problem solved anywhere (guided or on any company) opens its chart
  const unlockedKeys = new Set(Object.entries(prog).filter(([, v]) => v.solved).map(([k]) => KEY_OF[k.split("@")[0]]).filter(Boolean));
  const problemFor = (chartKey: string) => Object.keys(KEY_OF).find((pid) => KEY_OF[pid] === chartKey);
  const done = CHARTS.filter((c) => unlockedKeys.has(c.key)).length;
  const log = Object.entries(prog).filter(([, v]) => v.solved && v.interpretation);

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto max-w-6xl px-8 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="display text-[31px]">Company picture</h1>
            <p className="mt-1 text-[14px] text-[var(--ink-2)]"><span className="num">{done}</span> of <span className="num">{CHARTS.length}</span> views unlocked. Each solved problem opens the chart it teaches.</p>
          </div>
          <select value={cik} onChange={(e) => setCik(e.target.value)} aria-label="Company" className="h-9 rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3">
            {real.map((c) => <option key={c.cik} value={c.cik}>{c.ticker} · {c.name}</option>)}
          </select>
        </div>
        <div className="mt-5 h-px bg-[var(--line)]"><div className="h-px origin-left bg-[var(--accent)] transition-transform duration-500" style={{ transform: `scaleX(${done / CHARTS.length})` }} /></div>

        <div className="stagger mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {CHARTS.map((c, ci) => {
            const open = unlockedKeys.has(c.key);
            const isNew = open && [...fresh].some((k) => KEY_OF[k.split("@")[0]] === c.key);
            const chart = pic ? c.render(pic.rows, pic) : null;
            const ex = explore === c.key && pic;
            const cols = pic ? [...new Set(pic.rows.flatMap((r) => Object.keys(r)))].filter((k) => k !== "year" && pic.rows.filter((r) => typeof r[k] === "number").length >= 2) : [];
            return (
              <div key={c.key} style={{ "--i": ci * 2 } as React.CSSProperties} className={`relative overflow-hidden rounded-md border border-[var(--line)] bg-[var(--surface)] p-4 ${isNew ? "unlock" : ""}`}>
                <div className="flex items-baseline justify-between"><h3 className="font-semibold">{c.title}</h3><span className="text-[12px] text-[var(--muted)]">{c.caption}{open && chart && cols.length > 0 && <button onClick={() => setExplore(ex ? null : c.key)} aria-pressed={!!ex} className="ml-2 rounded border border-[var(--line)] px-1.5 text-[var(--ink-2)] hover:border-[var(--accent)]">{ex ? "Back" : "Explore"}</button>}</span></div>
                {ex ? <div className="mt-3"><Plot height={240} xLabels={pic.rows.map((r) => String(r.year))} xName="year" series={cols.map((k) => ({ name: k.replace(/_/g, " "), pts: pic.rows.map((r, i) => [i, typeof r[k] === "number" ? (r[k] as number) : NaN] as [number, number]).filter(([, v]) => isFinite(v)) }))} /></div> : <div className={`mt-3 h-56 ${open ? "" : "pointer-events-none select-none blur-[6px] opacity-50"}`}>
                  {chart ? <ResponsiveContainer width="100%" height="100%">{chart}</ResponsiveContainer> : <div className="grid h-full place-items-center text-[var(--muted)]">No data for this view</div>}
                </div>}
                {!open && (
                  <div className="absolute inset-0 grid place-items-center">
                    {problemFor(c.key) && cik ? (
                      <button onClick={() => onOpen(problemFor(c.key)!, cik)}
                        className="group rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-4 py-2 text-center transition-[border-color] duration-200 hover:border-[var(--accent)]">
                        <div className="text-[13px] font-semibold">Locked</div>
                        <div className="text-[12.5px] text-[var(--ink-2)]">Solve <span className="text-[var(--accent)] underline decoration-[var(--accent)]/40 underline-offset-2 group-hover:decoration-[var(--accent)]">{c.problem}</span> to open it <span aria-hidden="true">→</span></div>
                      </button>
                    ) : (
                      <div className="rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-4 py-2 text-center">
                        <div className="text-[13px] font-semibold">Locked</div>
                        <div className="text-[12.5px] text-[var(--ink-2)]">Solve “{c.problem}” to open it</div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <h2 className="mt-10 text-[18px] font-bold tracking-[-0.01em]">Analysis log</h2>
        <p className="text-[12.5px] text-[var(--muted)]">Each solved problem records what it showed and the decision it supports.</p>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          {log.length === 0 && <p className="text-[var(--muted)]">No entries yet. Each solved problem adds what it showed and the decision it supports.</p>}
          {log.map(([id, v]) => (
            <div key={id} className="rounded-md border border-[var(--line)] bg-[var(--surface)] p-4">
              <div className="flex items-center justify-between gap-2"><span className="font-semibold">{id.replace(/-/g, " ")}</span><span className={`rounded px-1.5 py-0.5 text-[12px] font-medium ${HEALTH_STYLE[v.interpretation!.health.level]}`}>{v.interpretation!.health.label}</span></div>
              <div className="text-[11.5px] text-[var(--muted)]">{v.company} · {v.solvedAt}</div>
              <p className="mt-2 leading-relaxed">{v.interpretation!.shows}</p>
              <p className="mt-1 text-[12.5px] text-[var(--muted)]">{v.interpretation!.decision}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-[11.5px] text-[var(--muted)]">Educational use only, not investment advice.</p>
      </div>
    </div>
  );
}

const KEY_OF: Record<string, string> = {
  "gross-margin": "margins", "free-cash-flow": "fcf", "cash-rollforward": "cash", "cash-cycle": "cycle", dupont: "dupont",
  "earnings-quality": "quality", "credit-memo": "credit", backtest: "forecast", dcf: "dcf",
};
