"use client";

// A graph the assistant asked for. The model only names sheet rows or writes a formula;
// values are read from the sheet or computed here, so the model never supplies numbers to plot.
import { useState } from "react";
import Plot, { type Param, type Series } from "@/components/Plot";
import { FunctionLab, guessParam, sheetRows } from "@/components/Explorer";
import { program } from "@/lib/mathexpr";
import type { Sheet } from "@/lib/sheets";

type Spec = { title?: string; rows?: string[]; x?: string; y?: string; kind?: "line" | "bar"; fn?: string; var?: string; params?: Record<string, number | [number, number, number]>; range?: [number, number] };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export default function ChatChart({ spec, sheet }: { spec: string; sheet: Sheet | null }) {
  const [lab, setLab] = useState(false);
  let sp: Spec;
  try { sp = JSON.parse(spec); } catch { return <p className="text-[12px] text-[var(--muted)]">The assistant sent a graph I could not read.</p>; }
  const rows = sheetRows(sheet);
  const find = (label: string) => rows.find((r) => norm(r.label) === norm(label)) ?? rows.find((r) => norm(r.label).includes(norm(label)));
  const wrap = (body: React.ReactNode, note?: string) => (
    <figure className="my-1 rounded-md border border-[var(--line)] bg-[var(--surface)] p-2">
      {sp.title && <figcaption className="mb-1 text-[12.5px] font-semibold">{sp.title}</figcaption>}
      {body}
      {note && <p className="mt-1 text-[11px] text-[var(--muted)]">{note}</p>}
    </figure>
  );
  if (sp.fn) {
    const v = sp.var ?? "x";
    const prog = program(sp.fn.replace(/\\n/g, "\n"), v);
    if (prog.error) return wrap(<p className="text-[12px] text-[var(--bad)]">{prog.error}</p>);
    const params: Param[] = prog.params.map((n) => {
      const g = sp.params?.[n];
      if (Array.isArray(g)) return { name: n, min: g[0], max: g[1], step: (g[1] - g[0]) / 200, value: g[2] };
      if (typeof g === "number") return { name: n, min: g > 0 ? 0 : g * 2, max: g === 0 ? 1 : Math.abs(g) * 2, step: Math.abs(g || 1) / 100, value: g };
      return guessParam(n);
    });
    const view = sp.range ? { x0: sp.range[0], x1: sp.range[1] } : undefined;
    return wrap(lab ? <FunctionLab init={{ text: sp.fn.replace(/\\n/g, "\n"), x: v, params, view }} />
      : <><Plot curves={prog.curves} params={params} xName={v} height={230} view={view} /><button onClick={() => setLab(true)} className="mt-1 text-[12px] text-[var(--accent-ink)] underline">Edit the formula</button></>,
      "Curve computed in your browser from the formula shown.");
  }
  if (sp.x && sp.y) {
    const X = find(sp.x), Y = find(sp.y);
    if (!X || !Y) return wrap(<p className="text-[12px] text-[var(--muted)]">I could not find {!X ? sp.x : sp.y} in this sheet.</p>);
    const s: Series = { name: `${Y.label} vs ${X.label}`, kind: "dots", pts: X.vals.map((a, i) => [a ?? NaN, Y.vals[i] ?? NaN] as [number, number]).filter(([a, b]) => isFinite(a) && isFinite(b)).sort((a, b) => a[0] - b[0]) };
    return wrap(<Plot series={[s]} xName={X.label} yName={Y.label} height={230} />, "Values read from your sheet.");
  }
  const found = (sp.rows ?? []).map(find).filter((r): r is NonNullable<typeof r> => !!r);
  const missing = (sp.rows ?? []).filter((l) => !find(l));
  if (!found.length) return wrap(<p className="text-[12px] text-[var(--muted)]">{sheet ? `No rows named ${missing.join(", ")} in this sheet yet.` : "Open a sheet to draw this graph."}</p>);
  // rows with one value each (a single-column sheet): compare them as bars, one per row
  if (found.every((x) => x.vals.filter((v) => v !== null).length === 1)) {
    const bars: Series[] = [{ name: sp.title ?? "Value", kind: "bar", pts: found.map((x, i) => [i, x.vals.find((v) => v !== null) as number] as [number, number]) }];
    return wrap(<Plot series={bars} xLabels={found.map((x) => x.label)} xName="" height={230} />, `Values read from your sheet${missing.length ? `. Not found: ${missing.join(", ")}` : ""}.`);
  }
  const series: Series[] = found.map((x) => ({ name: x.label, kind: sp.kind ?? "line", pts: x.vals.map((v, i) => [i, v ?? NaN] as [number, number]).filter(([, v]) => isFinite(v)) }));
  return wrap(<Plot series={series} xLabels={found[0].head} xName="column" height={230} />, `Values read from your sheet${missing.length ? `. Not found: ${missing.join(", ")}` : ""}.`);
}
