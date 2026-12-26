"use client";

import { useEffect, useMemo, useState } from "react";
import { api2, ApiError, type Tool, type ToolResult } from "@/lib/api";

const PCT = new Set(["rate", "growth", "nominal", "coupon_rate", "ytm", "risk_free", "market_premium", "cost_equity", "cost_debt", "tax_rate", "terminal_growth"]);
const LABEL: Record<string, string> = {
  fv: "Future value", pv: "Present value", rate: "Rate per period", n: "Number of periods", cash_flows: "Cash flows (t = 0, 1, 2, ...)",
  payment: "Payment per period", due: "Payments at start of period", principal: "Loan principal", cash_flow_next: "Next period cash flow (CF1)",
  growth: "Growth rate", nominal: "Nominal annual rate (APR)", periods_per_year: "Compounding periods per year", face: "Face value",
  coupon_rate: "Annual coupon rate", ytm: "Yield to maturity", years: "Years to maturity", freq: "Coupons per year", price: "Price",
  risk_free: "Risk-free rate", beta: "Beta", market_premium: "Market risk premium", equity_value: "Equity value (E)", debt_value: "Debt value (D)",
  cost_equity: "Cost of equity", cost_debt: "Pre-tax cost of debt", tax_rate: "Tax rate", free_cash_flows: "Free cash flows, years 1 to N",
  terminal_growth: "Terminal growth", net_debt: "Net debt", shares: "Shares outstanding (optional)", beta_levered: "Observed (levered) beta",
  de_current: "Current D/E", de_target: "Target D/E", fixed_costs: "Fixed costs", variable_cost: "Variable cost per unit",
};
const EXAMPLES: Record<string, Record<string, string>> = {
  pv: { fv: "1000", rate: "8", n: "5" }, fv: { pv: "1000", rate: "8", n: "5" },
  npv: { rate: "10", cash_flows: "-1000, 300, 400, 500" }, irr: { cash_flows: "-1000, 300, 400, 500" },
  annuity_pv: { payment: "100", rate: "8", n: "10" }, loan_payment: { principal: "250000", rate: "0.5", n: "360" },
  perpetuity_pv: { cash_flow_next: "5", rate: "10", growth: "3" }, effective_annual_rate: { nominal: "12", periods_per_year: "12" },
  bond_price: { face: "1000", coupon_rate: "5", ytm: "6", years: "10", freq: "2" }, bond_ytm: { price: "950", face: "1000", coupon_rate: "5", years: "10", freq: "2" },
  capm: { risk_free: "4", beta: "1.2", market_premium: "5" }, wacc: { equity_value: "600", debt_value: "400", cost_equity: "10", cost_debt: "5", tax_rate: "25" },
  hamada_relever: { beta_levered: "1.1", de_current: "0.3", de_target: "0.8", tax_rate: "25" }, break_even: { fixed_costs: "2000000", price: "50", variable_cost: "30" },
  dcf: { free_cash_flows: "100, 108, 116, 124, 132", rate: "8", terminal_growth: "2.5", net_debt: "200" },
};

export default function Toolkit({ companyFcf }: { companyFcf: number[] | null }) {
  const [tools, setTools] = useState<Tool[]>([]);
  const [name, setName] = useState("npv");
  const [vals, setVals] = useState<Record<string, string>>(EXAMPLES.npv);
  const [res, setRes] = useState<ToolResult | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { api2.tools().then((r) => setTools(r.tools)).catch(() => setErr("Cannot load the toolkit")); }, []);
  const tool = tools.find((t) => t.name === name);
  const cats = useMemo(() => [...new Set(tools.map((t) => t.category))], [tools]);

  const pick = (n: string) => { setName(n); setVals(EXAMPLES[n] ?? {}); setRes(null); setErr(null); };

  const run = async () => {
    if (!tool) return;
    const args: Record<string, unknown> = {};
    for (const p of tool.params) {
      const raw = (vals[p.name] ?? "").trim();
      if (raw === "") continue;
      if (p.type === "boolean") { args[p.name] = raw === "true"; continue; }
      if (p.type === "array") {
        const xs = raw.split(/[,\s]+/).filter(Boolean).map(Number);
        if (xs.some(Number.isNaN)) { setErr(`${LABEL[p.name] ?? p.name}: enter numbers separated by commas`); return; }
        args[p.name] = xs;
        continue;
      }
      const x = Number(raw.replace(/[%,$]/g, ""));
      if (Number.isNaN(x)) { setErr(`${LABEL[p.name] ?? p.name}: not a number`); return; }
      args[p.name] = PCT.has(p.name) ? x / 100 : x;
    }
    try { setRes(await api2.runTool(name, args)); setErr(null); }
    catch (e) { setRes(null); setErr(e instanceof ApiError ? e.message : "Request failed"); }
  };

  const fmtVal = (v: number) => {
    if (["irr", "capm", "wacc", "effective_annual_rate", "bond_ytm"].includes(name)) return `${(v * 100).toFixed(4)}%`;
    if (name === "hamada_relever") return v.toFixed(4);
    return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
  };

  return (
    <div className="flex h-full min-h-0">
      <aside className="w-64 shrink-0 overflow-auto border-r border-[var(--line-strong)] bg-[var(--surface-2)] py-2">
        {cats.map((c) => (
          <div key={c} className="mb-2">
            <div className="px-3 py-1 text-[11px] uppercase tracking-wide text-[var(--muted)]">{c}</div>
            {tools.filter((t) => t.category === c).map((t) => (
              <button key={t.name} onClick={() => pick(t.name)}
                className={`block w-full px-3 py-1 text-left ${t.name === name ? "bg-[var(--header-active)] font-semibold text-[var(--accent-ink)]" : "hover:bg-[var(--line)]"}`}>
                <span className="font-mono text-[12px]">{t.name.toUpperCase()}</span>
                <span className="block text-[11.5px] text-[var(--muted)]">{t.description}</span>
              </button>
            ))}
          </div>
        ))}
      </aside>
      <section className="min-w-0 flex-1 overflow-auto p-5">
        {tool && (
          <div className="max-w-3xl">
            <h2 className="text-[16px] font-semibold">{tool.description}</h2>
            <p className="mt-1 text-[12px] text-[var(--muted)]">Rates are entered in percent. Every result is computed in code and shows its formula and steps.</p>
            <div className="mt-4 grid grid-cols-[220px_1fr] items-center gap-x-3 gap-y-2">
              {tool.params.map((p) => (
                <label key={p.name} className="contents">
                  <span className="text-[12.5px] text-[var(--ink-2)]">{LABEL[p.name] ?? p.name}{PCT.has(p.name) ? " (%)" : ""}{p.required ? "" : " "}</span>
                  {p.type === "boolean" ? (
                    <select value={vals[p.name] ?? "false"} onChange={(e) => setVals({ ...vals, [p.name]: e.target.value })} className="h-7 w-40 rounded-sm border border-[var(--line-strong)] px-2">
                      <option value="false">No</option><option value="true">Yes</option>
                    </select>
                  ) : (
                    <input value={vals[p.name] ?? ""} onChange={(e) => setVals({ ...vals, [p.name]: e.target.value })}
                      onKeyDown={(e) => e.key === "Enter" && run()}
                      className={`h-7 rounded-sm border border-[var(--line-strong)] px-2 tabular text-[var(--input-blue)] bg-[var(--watch-soft)] ${p.type === "array" ? "w-full font-mono text-[12px]" : "w-48 text-right"}`} />
                  )}
                </label>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <button onClick={run} className="h-8 rounded-sm bg-[var(--accent)] px-4 text-white">Calculate</button>
              {name === "dcf" && companyFcf && (
                <button onClick={() => setVals({ ...vals, free_cash_flows: companyFcf.map((x) => (x / 1e6).toFixed(0)).join(", ") })}
                  className="h-8 rounded-sm border border-[var(--line-strong)] px-3 hover:border-[var(--accent)]">Use this company&apos;s forecast FCF (USD m)</button>
              )}
            </div>
            {err && <p className="mt-3 text-[var(--bad)]">{err}</p>}
            {res && (
              <div className="mt-5 rounded-sm border border-[var(--line-strong)]">
                <div className="flex items-baseline justify-between border-b border-[var(--line)] bg-[var(--accent-soft)] px-3 py-2">
                  <span className="font-mono text-[12px] text-[var(--accent-ink)]">{res.formula}</span>
                  <span className="text-[18px] font-semibold tabular">{fmtVal(res.value)}</span>
                </div>
                <ol className="list-decimal space-y-0.5 py-2 pl-9 pr-3 font-mono text-[12px] text-[var(--ink-2)]">
                  {res.steps.map((s, i) => <li key={i}>{s}</li>)}
                </ol>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
