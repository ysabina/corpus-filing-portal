"use client";

// Chart any rows of the sheet you are working in. Values are the sheet's own computed cells.
import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Bar, BarChart } from "recharts";
import type { Sheet } from "@/lib/sheets";

const COLORS = ["var(--accent)", "var(--term-amber)", "var(--input-blue)", "var(--good)", "var(--bad)"];
const axis = { stroke: "var(--muted)", tick: { fontSize: 11, fill: "var(--muted)" } } as const;

export default function ChartBuilder({ sheet, hint }: { sheet: Sheet | null; hint?: string }) {
  const rows = useMemo(() => {
    if (!sheet) return [];
    const out: { r: number; label: string; vals: (number | null)[]; head: string[] }[] = [];
    let head: string[] = [];
    sheet.rows.forEach((line, r) => {
      if (line.some((c) => c.kind === "header")) { head = line.slice(1).map((c) => c.display); return; }
      const vals = line.slice(1).map((c) => (typeof c.value === "number" && isFinite(c.value) ? c.value : null));
      if (vals.filter((v) => v !== null).length >= 2 && line[0]?.display) out.push({ r, label: line[0].display, vals, head });
    });
    return out;
  }, [sheet]);
  const [pick, setPick] = useState<number[]>([]);
  const [kind, setKind] = useState<"line" | "bar">("line");
  const chosen = rows.filter((x) => pick.includes(x.r));
  const n = Math.max(0, ...chosen.map((x) => x.vals.length));
  const data = Array.from({ length: n }, (_, i) => Object.fromEntries([["x", chosen[0]?.head[i] || `Col ${i + 2}`], ...chosen.map((x) => [x.label, x.vals[i]])]))
    .filter((d) => chosen.some((x) => d[x.label] !== null && d[x.label] !== undefined));
  const scales = chosen.map((x) => Math.max(...x.vals.filter((v): v is number => v !== null).map(Math.abs)));
  const mixed = scales.length > 1 && Math.max(...scales) / Math.max(1e-12, Math.min(...scales)) > 50;

  return (
    <div className="flex h-full flex-col p-3">
      <p className="text-[12.5px] text-[var(--muted)]">{hint ?? "Tick rows from the sheet to chart them. Rows you solve appear as you fill them in."}</p>
      <div className="mt-2 flex items-center gap-1 text-[12px]">
        {(["line", "bar"] as const).map((k) => <button key={k} onClick={() => setKind(k)} aria-pressed={kind === k}
          className={`h-7 rounded-md border px-2 ${kind === k ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--line)]"}`}>{k === "line" ? "Line" : "Bars"}</button>)}
        {pick.length > 0 && <button onClick={() => setPick([])} className="ml-auto text-[var(--muted)] hover:text-[var(--ink)]">Clear</button>}
      </div>
      <div className="mt-2 h-56 w-full shrink-0 rounded-md border border-[var(--line)] bg-[var(--bg)]">
        {chosen.length === 0 ? <p className="p-4 text-[12.5px] text-[var(--muted)]">Nothing selected yet.</p> : (
          <ResponsiveContainer>
            {kind === "line" ? (
              <LineChart data={data} margin={{ top: 10, right: 12, bottom: 4, left: 4 }}>
                <CartesianGrid stroke="var(--grid-line)" /><XAxis dataKey="x" {...axis} interval="preserveStartEnd" minTickGap={14} />
                <YAxis yAxisId="a" {...axis} width={58} domain={["auto", "auto"]} />
                {mixed && <YAxis yAxisId="b" orientation="right" {...axis} width={58} domain={["auto", "auto"]} />}
                <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", fontSize: 12 }} /><Legend wrapperStyle={{ fontSize: 11 }} />
                {chosen.map((x, i) => <Line key={x.r} yAxisId={mixed && i > 0 && scales[i] / scales[0] > 50 || mixed && i > 0 && scales[0] / scales[i] > 50 ? "b" : "a"} dataKey={x.label} stroke={COLORS[i % COLORS.length]} dot={false} strokeWidth={2} connectNulls isAnimationActive={false} />)}
              </LineChart>
            ) : (
              <BarChart data={data} margin={{ top: 10, right: 12, bottom: 4, left: 4 }}>
                <CartesianGrid stroke="var(--grid-line)" /><XAxis dataKey="x" {...axis} /><YAxis {...axis} width={58} />
                <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", fontSize: 12 }} /><Legend wrapperStyle={{ fontSize: 11 }} />
                {chosen.map((x, i) => <Bar key={x.r} dataKey={x.label} fill={COLORS[i % COLORS.length]} isAnimationActive={false} />)}
              </BarChart>
            )}
          </ResponsiveContainer>
        )}
      </div>
      {mixed && <p className="mt-1 text-[11.5px] text-[var(--muted)]">Scales differ a lot, so a second axis is on the right.</p>}
      <ul className="mt-3 min-h-0 flex-1 space-y-0.5 overflow-auto text-[12.5px]">
        {rows.length === 0 && <li className="text-[var(--muted)]">No numeric rows yet.</li>}
        {rows.map((x) => (
          <li key={x.r}><label className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 hover:bg-[var(--hover)]">
            <input type="checkbox" checked={pick.includes(x.r)} onChange={(e) => setPick((p) => e.target.checked ? [...p, x.r] : p.filter((y) => y !== x.r))} />
            <span className="num w-8 text-[var(--muted)]">{x.r + 1}</span><span className="truncate">{x.label}</span>
            <span className="num ml-auto text-[11px] text-[var(--muted)]">{x.vals.filter((v) => v !== null).length} pts</span></label></li>
        ))}
      </ul>
    </div>
  );
}
