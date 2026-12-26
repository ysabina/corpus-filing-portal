// Integrity test: every problem's solution formulas, evaluated by the sheet engine,
// must reproduce the answer key computed in Python.
import { Evaluator } from "../lib/formula.ts";

const API = process.env.CORPUS_API_URL ?? "http://127.0.0.1:8000";
const today = new Date().toISOString().slice(0, 10);
const list = await (await fetch(`${API}/v1/problems`)).json();
let bad = 0;
for (const p of list.problems) {
  const spec = await (await fetch(`${API}/v1/problems/${p.id}`)).json();
  const rev = await (await fetch(`${API}/v1/problems/${p.id}/submit`, { method: "POST", headers: { "Content-Type": "application/json", "X-Corpus": "1" }, body: JSON.stringify({ as_of: today, values: {}, reveal: true }) })).json();
  const raw: Record<string, string> = {};
  for (const r of rev.results) raw[r.addr] = r.solution;
  const ev = new Evaluator({ raw: (_s, a) => raw[a], base: (_s, a) => { const c = spec.cells[a]; return c && c.kind === "given" ? c.v : undefined; } });
  const values: Record<string, number> = {};
  for (const r of rev.results) {
    const v = ev.value(null, r.addr);
    const ok = typeof v === "number" && Math.abs(v - r.expected) <= Math.max(1e-6, Math.abs(r.expected) * 1e-6);
    if (!ok) { bad++; console.log("MISMATCH", p.id, r.addr, r.solution, JSON.stringify(v), r.expected); }
    if (typeof v === "number") values[r.addr] = v;
  }
  const graded = await (await fetch(`${API}/v1/problems/${p.id}/submit`, { method: "POST", headers: { "Content-Type": "application/json", "X-Corpus": "1" }, body: JSON.stringify({ as_of: today, values }) })).json();
  console.log(`${graded.solved ? "ok " : "FAIL"} ${p.id.padEnd(18)} ${graded.correct}/${graded.total}`);
  if (!graded.solved) bad++;
}
if (bad) { console.log(`${bad} problems`); process.exit(1); }
