"use client";

// Chart any rows of the sheet you are working in. Values are the sheet's own computed cells.
import { useMemo, useState } from "react";
import Plot from "@/components/Plot";
import { sheetRows } from "@/components/Explorer";
import type { Sheet } from "@/lib/sheets";

export default function ChartBuilder({ sheet, hint }: { sheet: Sheet | null; hint?: string }) {
  const rows = useMemo(() => sheetRows(sheet).filter((x) => x.vals.filter((v) => v !== null).length >= 2), [sheet]);
  const [pick, setPick] = useState<number[]>([]);
  const [kind, setKind] = useState<"line" | "bar">("line");
  const chosen = rows.filter((x) => pick.includes(x.r));
  return (
    <div className="flex h-full flex-col p-3">
      <p className="text-[12.5px] text-[var(--muted)]">{hint ?? "Tick rows from the sheet to chart them. Rows you solve appear as you fill them in."}</p>
      <div className="mt-2 flex items-center gap-1 text-[12px]">
        {(["line", "bar"] as const).map((k) => <button key={k} onClick={() => setKind(k)} aria-pressed={kind === k}
          className={`h-7 rounded-md border px-2 ${kind === k ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--line)]"}`}>{k === "line" ? "Line" : "Bars"}</button>)}
        {pick.length > 0 && <button onClick={() => setPick([])} className="ml-auto text-[var(--muted)] hover:text-[var(--ink)]">Clear</button>}
      </div>
      <div className="mt-2 shrink-0">
        {chosen.length === 0 ? <p className="rounded-md border border-[var(--line)] p-4 text-[12.5px] text-[var(--muted)]">Nothing selected yet.</p>
          : <Plot height={230} xLabels={chosen[0].head} xName="column" series={chosen.map((x) => ({ name: x.label, kind, pts: x.vals.map((v, i) => [i, v ?? NaN] as [number, number]).filter(([, v]) => isFinite(v)) }))} />}
      </div>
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
