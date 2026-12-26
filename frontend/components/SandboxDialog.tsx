"use client";

import { useState } from "react";
import { api, ApiError, type Company } from "@/lib/api";

const FIELDS: { key: string; label: string; def: number; step: number; pct?: boolean }[] = [
  { key: "seed", label: "Seed", def: 42, step: 1 },
  { key: "revenue_growth", label: "Revenue growth", def: 6, step: 0.5, pct: true },
  { key: "gross_margin", label: "Gross margin", def: 40, step: 1, pct: true },
  { key: "opex_pct", label: "Operating expenses / revenue", def: 25, step: 1, pct: true },
  { key: "dso", label: "Receivable days (DSO)", def: 35, step: 1 },
  { key: "dio", label: "Inventory days (DIO)", def: 60, step: 1 },
  { key: "dpo", label: "Payable days (DPO)", def: 45, step: 1 },
  { key: "capex_pct", label: "Capex / revenue", def: 5, step: 0.5, pct: true },
  { key: "debt_to_revenue", label: "Debt / revenue", def: 30, step: 5, pct: true },
  { key: "tax_rate", label: "Tax rate", def: 21, step: 1, pct: true },
  { key: "payout_ratio", label: "Dividend payout", def: 30, step: 5, pct: true },
];

export default function SandboxDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (c: Company) => void }) {
  const [vals, setVals] = useState<Record<string, number>>(Object.fromEntries(FIELDS.map((f) => [f.key, f.def])));
  const [industry, setIndustry] = useState("retail");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const params: Record<string, number | string> = { industry };
      FIELDS.forEach((f) => { params[f.key] = f.pct ? vals[f.key] / 100 : vals[f.key]; });
      onCreated(await api.createSandbox(params));
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/25" onMouseDown={onClose}>
      <div className="w-[440px] rounded-md border border-[var(--line-strong)] bg-[var(--surface)] shadow-xl" onMouseDown={(e) => e.stopPropagation()}
        role="dialog" aria-label="New fictional company">
        <div className="border-b border-[var(--line)] px-4 py-2.5 font-semibold">New fictional company</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 p-4">
          <label className="col-span-2 flex flex-col gap-0.5 text-[12px] text-[var(--muted)]">Industry
            <input value={industry} maxLength={40} onChange={(e) => setIndustry(e.target.value)}
              className="h-7 rounded-sm border border-[var(--line-strong)] px-2 text-[13px] text-black" />
          </label>
          {FIELDS.map((f) => (
            <label key={f.key} className="flex flex-col gap-0.5 text-[12px] text-[var(--muted)]">{f.label}{f.pct ? " (%)" : ""}
              <input type="number" step={f.step} value={vals[f.key]}
                onChange={(e) => setVals((v) => ({ ...v, [f.key]: Number(e.target.value) }))}
                className="h-7 rounded-sm border border-[var(--line-strong)] px-2 text-right text-[13px] text-black tabular" />
            </label>
          ))}
        </div>
        <p className="px-4 text-[12px] text-[var(--muted)]">The same seed and inputs always produce the same company. Statements are built so every integrity check passes.</p>
        {err && <p className="px-4 pt-2 text-[12px] text-[var(--bad)]">{err}</p>}
        <div className="flex justify-end gap-2 border-t border-[var(--line)] px-4 py-2.5 mt-3">
          <button onClick={onClose} className="h-7 rounded-sm border border-[var(--line-strong)] px-3">Cancel</button>
          <button onClick={submit} disabled={busy} className="h-7 rounded-sm bg-[var(--accent)] px-3 text-white disabled:opacity-60">
            {busy ? "Creating" : "Create"}</button>
        </div>
      </div>
    </div>
  );
}
