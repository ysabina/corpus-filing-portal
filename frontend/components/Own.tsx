"use client";

import { useEffect, useMemo, useState } from "react";
import ProblemWorkspace, { type WorkspaceSource } from "@/components/ProblemWorkspace";
import { Evaluator } from "@/lib/formula";
import { request } from "@/lib/http";
import { getCustom, setCustom, type CustomProblem } from "@/lib/me";
import type { GradeRes, ProblemSpec } from "@/lib/problems";

const FIELDS: [string, string][] = [
  ["revenue", "Revenue"], ["cogs", "Cost of revenue"], ["op_income", "Operating income"], ["interest", "Interest expense"],
  ["net_income", "Net income"], ["cfo", "Cash from operations"], ["capex", "Capital expenditure"], ["cur_assets", "Current assets"],
  ["cur_liab", "Current liabilities"], ["total_assets", "Total assets"], ["debt", "Total debt"], ["equity", "Total equity"],
];
type OwnRes = Omit<ProblemSpec, "id" | "company" | "as_of" | "difficulty" | "track" | "pattern" | "fictional" | "unlocks" | "data_coverage" | "notice"> & { grade?: GradeRes };
const ownApi = (inputs: Record<string, number | null>, values?: Record<string, number | null>, reveal = false) =>
  request<OwnRes>("/v1/own/statement", { method: "POST", body: JSON.stringify({ inputs, values: values ?? {}, reveal }) });

// Evaluate a formula against givens in B1..Bn with the same engine the sheets use.
function evalFormula(formula: string, givens: number[]): number | string {
  const f = formula.trim().startsWith("=") ? formula.trim() : `=${formula.trim()}`;
  const ev = new Evaluator({ raw: (_s, a) => (a === "Z99" ? f : undefined), base: (_s, a) => { const m = /^B(\d+)$/.exec(a); return m ? givens[Number(m[1]) - 1] : undefined; } });
  const v = ev.value(null, "Z99");
  return typeof v === "number" && Number.isFinite(v) ? v : typeof v === "object" && v && "err" in v ? String((v as { err: string }).err) : "#VALUE!";
}

export default function Own() {
  const [tab, setTab] = useState<"statement" | "create">("statement");
  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto max-w-5xl px-6 pb-12 pt-7 md:px-8">
        <h1 className="text-[24px] font-bold tracking-[-0.015em]">Your own</h1>
        <p className="mt-1 text-[14px] text-[var(--ink-2)]">Bring your own numbers or write a problem for yourself. Nothing here is sent anywhere except to be graded.</p>
        <div role="tablist" className="mt-5 flex gap-5 border-b border-[var(--line)]">
          {(["statement", "create"] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`-mb-px border-b-2 pb-2 text-[13.5px] ${tab === t ? "border-[var(--accent)] font-semibold" : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]"}`}>
              {t === "statement" ? "Analyse your statement" : "Create a problem"}
            </button>
          ))}
        </div>
        <div className="pt-6">{tab === "statement" ? <Statement /> : <Create />}</div>
      </div>
    </div>
  );
}

function Statement() {
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [ws, setWs] = useState<WorkspaceSource | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const nums = () => Object.fromEntries(Object.entries(inputs).filter(([, v]) => v.trim() !== "").map(([k, v]) => [k, Number(v.replace(/,/g, ""))]));
  async function build() {
    const n = nums();
    if (Object.values(n).some((v) => !Number.isFinite(v))) { setErr("Every value must be a number."); return; }
    try {
      const r = await ownApi(n);
      const spec = { ...r, id: "own-statement", company: { cik: "own", name: "Your statement", ticker: "Yours", is_synthetic: false }, as_of: new Date().toISOString().slice(0, 10),
        difficulty: "Easy", track: "Your own", pattern: "Ratio analysis", fictional: false, unlocks: "", data_coverage: null, notice: "Built from your inputs. Not a filed statement." } as ProblemSpec;
      setErr(null);
      setWs({ get: async () => spec, submit: async (values, reveal) => (await ownApi(n, values, reveal)).grade! });
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not build the sheet."); }
  }
  if (ws) return <div className="h-[78vh] overflow-hidden rounded-md border border-[var(--line)]"><ProblemWorkspace id="own-statement" source={ws} onBack={() => setWs(null)} backLabel="Edit numbers" onSolved={() => undefined} /></div>;
  return (
    <div className="rise">
      <p className="max-w-2xl text-[14px] text-[var(--ink-2)]">Type lines from any income statement, balance sheet or cash flow statement, in one unit (for example USD millions). Leave a line empty if you do not have it; the sheet only asks for ratios your numbers support.</p>
      <div className="mt-5 grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        {FIELDS.map(([k, l]) => (
          <label key={k} className="block">
            <span className="text-[12.5px] text-[var(--muted)]">{l}</span>
            <input inputMode="decimal" value={inputs[k] ?? ""} onChange={(e) => setInputs((s) => ({ ...s, [k]: e.target.value }))}
              className="num mt-1 h-9 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-right text-[14px] outline-none focus:border-[var(--accent)]" />
          </label>
        ))}
      </div>
      {err && <p role="alert" className="mt-3 text-[13px] text-[var(--neg)]">{err}</p>}
      <div className="mt-5 flex gap-3">
        <button onClick={build} className="h-9 rounded-md bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--surface)] hover:bg-[var(--accent-ink)]">Build my analysis sheet</button>
        <button onClick={() => setInputs({ revenue: "500", cogs: "300", op_income: "80", interest: "10", net_income: "55", cfo: "90", capex: "30", cur_assets: "200", cur_liab: "120", total_assets: "600", debt: "150", equity: "250" })}
          className="h-9 rounded-md border border-[var(--line)] px-4 text-[13.5px] hover:bg-[var(--hover)]">Fill a sample</button>
      </div>
    </div>
  );
}

function Create() {
  const [list, setList] = useState<CustomProblem[]>([]);
  const [play, setPlay] = useState<CustomProblem | null>(null);
  const [title, setTitle] = useState("");
  const [givens, setGivens] = useState<{ label: string; value: string }[]>([{ label: "Revenue", value: "" }, { label: "Net income", value: "" }]);
  const [answerLabel, setAnswerLabel] = useState("Net margin");
  const [formula, setFormula] = useState("=B2/B1");
  useEffect(() => setList(getCustom()), []);
  const vals = givens.map((g) => Number(g.value.replace(/,/g, "")));
  const preview = useMemo(() => (givens.every((g) => g.value.trim() !== "") && vals.every(Number.isFinite) && formula.trim() ? evalFormula(formula, vals) : null), [givens, formula]); // eslint-disable-line react-hooks/exhaustive-deps
  const ok = typeof preview === "number" && title.trim() && answerLabel.trim();
  function save() {
    if (!ok) return;
    const p: CustomProblem = { id: `c${Date.now().toString(36)}`, title: title.trim(), givens: givens.map((g, i) => ({ label: g.label.trim() || `Input ${i + 1}`, value: vals[i] })), answerLabel: answerLabel.trim(), formula: formula.trim(), expected: preview as number, createdAt: new Date().toISOString() };
    const next = [p, ...list]; setList(next); setCustom(next); setTitle("");
  }
  if (play) return <Play p={play} onBack={() => setPlay(null)} />;
  return (
    <div className="rise grid gap-10 lg:grid-cols-[1.2fr_1fr]">
      <div>
        <label className="block"><span className="text-[12.5px] text-[var(--muted)]">Problem title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="My first margin problem" className="mt-1 h-9 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-[14px] outline-none focus:border-[var(--accent)]" /></label>
        <h3 className="mt-5 text-[13.5px] font-semibold">Givens</h3>
        <ul className="mt-2 space-y-2">
          {givens.map((g, i) => (
            <li key={i} className="grid grid-cols-[2.2rem_1fr_8rem_1.5rem] items-center gap-2">
              <span className="num text-[12.5px] text-[var(--term-cyan)]">B{i + 1}</span>
              <input aria-label={`Label for B${i + 1}`} value={g.label} onChange={(e) => setGivens((s) => s.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} className="h-9 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-[14px] outline-none focus:border-[var(--accent)]" />
              <input aria-label={`Value for B${i + 1}`} inputMode="decimal" value={g.value} onChange={(e) => setGivens((s) => s.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} className="num h-9 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-right text-[14px] outline-none focus:border-[var(--accent)]" />
              {givens.length > 1 && <button aria-label={`Remove B${i + 1}`} onClick={() => setGivens((s) => s.filter((_, j) => j !== i))} className="text-[var(--muted)] hover:text-[var(--neg)]">×</button>}
            </li>
          ))}
        </ul>
        {givens.length < 12 && <button onClick={() => setGivens((s) => [...s, { label: "", value: "" }])} className="mt-2 text-[13px] text-[var(--accent)] hover:underline">Add a given</button>}
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="text-[12.5px] text-[var(--muted)]">What to find</span>
            <input value={answerLabel} onChange={(e) => setAnswerLabel(e.target.value)} maxLength={60} className="mt-1 h-9 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-[14px] outline-none focus:border-[var(--accent)]" /></label>
          <label className="block"><span className="text-[12.5px] text-[var(--muted)]">Answer formula (uses B1, B2…)</span>
            <input value={formula} onChange={(e) => setFormula(e.target.value)} maxLength={200} className="num mt-1 h-9 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-[14px] outline-none focus:border-[var(--accent)]" /></label>
        </div>
        <p className="mt-2 text-[13px]" aria-live="polite">{preview == null ? <span className="text-[var(--muted)]">Fill every given to check the answer.</span> : typeof preview === "number" ? <>Answer key, computed by the sheet engine: <span className="num font-semibold text-[var(--pos)]">{preview.toLocaleString("en-US", { maximumFractionDigits: 6 })}</span></> : <span className="text-[var(--neg)]">The formula gives {preview}.</span>}</p>
        <button onClick={save} disabled={!ok} className="mt-4 h-9 rounded-md bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--surface)] disabled:opacity-40">Save problem</button>
      </div>
      <div>
        <h3 className="text-[13.5px] font-semibold">Your problems</h3>
        {list.length === 0 ? <p className="mt-2 text-[13px] text-[var(--muted)]">None yet. Saved problems stay in this browser.</p> : (
          <ul className="mt-2 divide-y divide-[var(--line)] border-y border-[var(--line)]">
            {list.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <button onClick={() => setPlay(p)} className="flex-1 text-left text-[14px] hover:underline">{p.title}</button>
                <button onClick={() => { const n = list.filter((x) => x.id !== p.id); setList(n); setCustom(n); }} className="text-[12px] text-[var(--muted)] hover:text-[var(--neg)]">Delete</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Play({ p, onBack }: { p: CustomProblem; onBack: () => void }) {
  const [a, setA] = useState("");
  const [res, setRes] = useState<{ ok: boolean; v: number | string } | null>(null);
  function check() {
    const v = /^[=a-z]/i.test(a.trim()) ? evalFormula(a, p.givens.map((g) => g.value)) : Number(a.replace(/,/g, ""));
    const ok = typeof v === "number" && Math.abs(v - p.expected) <= Math.max(1e-6, Math.abs(p.expected) * 0.005);
    setRes({ ok, v });
  }
  return (
    <div className="rise max-w-xl">
      <button onClick={onBack} className="text-[13px] text-[var(--muted)] hover:text-[var(--ink)]">Back</button>
      <h2 className="mt-3 text-[18px] font-semibold">{p.title}</h2>
      <table className="mt-4 w-full text-[14px]"><tbody>
        {p.givens.map((g, i) => <tr key={i} className="border-b border-[var(--line)]"><td className="num w-10 py-2 text-[var(--term-cyan)]">B{i + 1}</td><td className="py-2">{g.label}</td><td className="num py-2 text-right">{g.value.toLocaleString("en-US")}</td></tr>)}
      </tbody></table>
      <label className="mt-4 block"><span className="text-[13px] font-medium">{p.answerLabel}</span>
        <input value={a} onChange={(e) => { setA(e.target.value); setRes(null); }} onKeyDown={(e) => e.key === "Enter" && check()} placeholder="A number, or a formula like =B2/B1"
          className="num mt-1 h-9 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-[14px] outline-none focus:border-[var(--accent)]" /></label>
      <button onClick={check} className="mt-3 h-9 rounded-md bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--surface)]">Check</button>
      {res && <p role="status" className={`rise mt-3 text-[14px] ${res.ok ? "text-[var(--pos)]" : "text-[var(--neg)]"}`}>{res.ok ? "Correct." : `Not yet${typeof res.v === "number" ? `: you got ${res.v.toLocaleString("en-US", { maximumFractionDigits: 6 })}` : `: ${res.v}`}.`}{res.ok && <span className="text-[var(--ink-2)]"> The key formula was {p.formula}.</span>}</p>}
    </div>
  );
}
