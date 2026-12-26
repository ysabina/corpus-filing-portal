"use client";

import { useEffect, useMemo, useState } from "react";
import Interview from "@/components/Interview";
import ProblemWorkspace from "@/components/ProblemWorkspace";
import { capi, caseKey, loadInterviews, readiness, readinessWord, type CareerMeta, type CareerSpec, type CaseSpec, type Decision } from "@/lib/careers";
import { LEVEL, loadProgress, papi, saveProgress, type ProblemMeta } from "@/lib/problems";

type Tab = "job" | "cases" | "interview";

export default function Careers({ tick, setTick, signedIn, onSignIn, initial }: { tick: number; setTick: (f: (t: number) => number) => void; signedIn: boolean; onSignIn: () => void; initial?: string | null }) {
  const [list, setList] = useState<CareerMeta[]>([]);
  const [sel, setSel] = useState<string | null>(initial ?? null);
  const [spec, setSpec] = useState<CareerSpec | null>(null);
  const [tab, setTab] = useState<Tab>("job");
  const [problems, setProblems] = useState<Map<string, ProblemMeta>>(new Map());
  const [open, setOpen] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    capi.list().then((r) => { setList(r.careers); setSel((s) => s ?? r.careers[0]?.id ?? null); })
      .catch(() => setErr("Careers did not load because the API is not answering."));
    papi.list().then((r) => setProblems(new Map(r.problems.map((p) => [p.id, p])))).catch(() => undefined);
  }, []);
  useEffect(() => { if (sel) { setSpec(null); capi.get(sel).then(setSpec).catch(() => setErr("This career did not load.")); } }, [sel]);
  useEffect(() => { if (initial) setSel(initial); }, [initial]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const prog = useMemo(() => loadProgress(), [tick, open]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ivs = useMemo(() => loadInterviews(), [tick]);
  const solvedIds = useMemo(() => new Set(Object.entries(prog).filter(([, p]) => p?.solved).map(([k]) => k.split("@")[0])), [prog]);

  if (open) return <ProblemWorkspace key={open} id={open} onBack={() => setOpen(null)} onSolved={() => setTick((t) => t + 1)} backLabel={spec?.title ?? "Careers"} />;

  const r = spec ? readiness(spec, prog, ivs[spec.id]?.best) : null;
  return (
    <div className="flex h-full min-h-0">
      <aside aria-label="Careers" className="hidden w-72 shrink-0 overflow-auto border-r border-[var(--line)] md:block">
        <h1 className="px-5 pb-2 pt-6 text-[20px] font-bold tracking-[-0.015em]">Careers</h1>
        <p className="px-5 pb-3 text-[12.5px] text-[var(--muted)]">Roles that value things for a living.</p>
        <ul>
          {list.map((c) => {
            const rr = readiness(c, prog, ivs[c.id]?.best);
            return (
              <li key={c.id}>
                <button onClick={() => { setSel(c.id); setTab("job"); }} aria-current={sel === c.id ? "true" : undefined}
                  className={`w-full border-l-2 px-5 py-2.5 text-left ${sel === c.id ? "border-[var(--accent)] bg-[var(--hover)]" : "border-transparent hover:bg-[var(--hover)]"}`}>
                  <span className="block text-[13.5px] font-medium leading-snug">{c.title}</span>
                  <span className="mt-1 flex items-center gap-2">
                    <span className="meter w-20"><i style={{ width: `${Math.max(rr.score * 100, 2)}%` }} /></span>
                    <span className="num text-[11.5px] text-[var(--muted)]">{Math.round(rr.score * 100)}%</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>
      <main className="min-w-0 flex-1 overflow-auto">
        <div className="mx-auto max-w-4xl px-6 pb-12 pt-6 md:px-8">
          <label className="mb-4 block md:hidden">
            <span className="text-[12px] text-[var(--muted)]">Career</span>
            <select value={sel ?? ""} onChange={(e) => setSel(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 text-[14px]">
              {list.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
          {err && <p role="alert" className="text-[14px] text-[var(--neg)]">{err}</p>}
          {!spec ? <p className="text-[14px] text-[var(--muted)]">Loading…</p> : (
            <div key={spec.id} className="rise">
              <p className="text-[13px] font-medium text-[var(--term-cyan)]">{spec.where}</p>
              <h2 className="mt-1 text-[24px] font-bold tracking-[-0.015em]">{spec.title}</h2>
              {r && (
                <p className="mt-2 text-[14px] text-[var(--ink-2)]">
                  <span className="num text-[22px] font-bold text-[var(--ink)]">{Math.round(r.score * 100)}%</span> ready, {readinessWord(r.score).toLowerCase()}.
                  {" "}<span className="num">{r.skills}/{r.skillsTotal}</span> skills, <span className="num">{r.cases}/{r.casesTotal}</span> cases, interview {r.interview == null ? "not taken" : <span className="num">{r.interview.toFixed(0)}</span>}.
                </p>
              )}
              <div role="tablist" className="mt-5 flex gap-5 border-b border-[var(--line)]">
                {(["job", "cases", "interview"] as Tab[]).map((t) => (
                  <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                    className={`-mb-px border-b-2 pb-2 text-[13.5px] ${tab === t ? "border-[var(--accent)] font-semibold" : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]"}`}>
                    {t === "job" ? "The job" : t === "cases" ? `Simulation cases (${spec.cases.length})` : "Mock interview"}
                  </button>
                ))}
              </div>
              <div className="pt-5">
                {tab === "job" && r && <Job spec={spec} problems={problems} solved={solvedIds} missing={r.missing} onOpen={setOpen} onCases={() => setTab("cases")} />}
                {tab === "cases" && <div className="space-y-8">{spec.cases.map((k) => <CaseCard key={k.id} k={k} problems={problems} solved={solvedIds} onOpen={setOpen} onSolved={() => setTick((t) => t + 1)} done={!!prog[caseKey(k.id)]?.solved} />)}</div>}
                {tab === "interview" && <Interview career={spec} signedIn={signedIn} onSignIn={onSignIn} onDone={() => setTick((t) => t + 1)} />}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Job({ spec, problems, solved, missing, onOpen, onCases }: { spec: CareerSpec; problems: Map<string, ProblemMeta>; solved: Set<string>; missing: string[]; onOpen: (id: string) => void; onCases: () => void }) {
  const next = missing.slice(0, 3);
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_17rem]">
      <div>
        <p className="max-w-2xl text-[15px] leading-relaxed">{spec.nature}</p>
        <h3 className="mt-6 text-[13.5px] font-semibold">A typical day</h3>
        <ol className="mt-2 space-y-1.5 text-[14px] text-[var(--ink-2)]">
          {spec.day.map((d, i) => <li key={d} className="flex gap-3"><span className="num w-4 shrink-0 text-[var(--muted)]">{i + 1}</span>{d}</li>)}
        </ol>
        <h3 className="mt-6 text-[13.5px] font-semibold">Skills this role tests</h3>
        <ul className="mt-2 divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {spec.skills.map((id) => {
            const p = problems.get(id);
            const ok = solved.has(id);
            return (
              <li key={id}>
                <button onClick={() => onOpen(id)} className="flex w-full items-center gap-3 py-2 text-left hover:bg-[var(--hover)]">
                  <span className={`w-14 shrink-0 text-[12px] ${ok ? "text-[var(--pos)]" : "text-[var(--muted)]"}`}>{ok ? "Solved" : "To do"}</span>
                  <span className="flex-1 text-[14px]">{p?.title ?? id}</span>
                  {p && <span className="num text-[12px] text-[var(--muted)]">L{LEVEL[p.difficulty]} {p.track}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <aside className="space-y-6 text-[13.5px]">
        <div>
          <h3 className="font-semibold">Next steps</h3>
          <ul className="mt-2 space-y-1.5 text-[var(--ink-2)]">
            {next.map((id) => <li key={id}><button onClick={() => onOpen(id)} className="text-left underline-offset-2 hover:underline">Solve {problems.get(id)?.title ?? id}</button></li>)}
            <li><button onClick={onCases} className="text-left underline-offset-2 hover:underline">Work a simulation case</button></li>
            <li>Take the mock interview</li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold">What you produce</h3>
          <ul className="mt-2 space-y-1 text-[var(--ink-2)]">{spec.deliverables.map((d) => <li key={d}>{d}</li>)}</ul>
        </div>
        <div>
          <h3 className="font-semibold">Read next</h3>
          <ul className="mt-2 space-y-1 text-[var(--ink-2)]">{spec.next_reading.map((d) => <li key={d}>{d}</li>)}</ul>
        </div>
        <p className="text-[12px] text-[var(--muted)]">Readiness = 50% skills solved + 25% cases solved + 25% best interview score.</p>
      </aside>
    </div>
  );
}

function CaseCard({ k, problems, solved, onOpen, onSolved, done }: { k: CaseSpec; problems: Map<string, ProblemMeta>; solved: Set<string>; onOpen: (id: string) => void; onSolved: () => void; done: boolean }) {
  const [choice, setChoice] = useState<number | null>(null);
  const [res, setRes] = useState<Decision | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = k.steps.every((s) => solved.has(s));
  async function decide() {
    if (choice == null) return;
    setBusy(true);
    try {
      const d = await capi.decide(k.id, choice); setRes(d);
      if (d.correct) { saveProgress(caseKey(k.id), { solved: true, solvedAt: new Date().toISOString() }); onSolved(); }
    } finally { setBusy(false); }
  }
  return (
    <article aria-labelledby={`c-${k.id}`}>
      <div className="flex flex-wrap items-baseline gap-3">
        <h3 id={`c-${k.id}`} className="text-[15px] font-semibold">{k.title}</h3>
        {done && <span className="text-[12px] font-medium text-[var(--pos)]">Solved</span>}
      </div>
      <p className="mt-1.5 max-w-3xl text-[14px] leading-relaxed text-[var(--ink-2)]">
        <span className="mr-1.5 rounded-sm bg-[var(--term-amber)] px-1 py-px text-[10.5px] font-bold text-black">FICTIONAL</span>
        {k.situation.replace(/^FICTIONAL\.\s*/, "")}
      </p>
      <p className="mt-3 text-[12.5px] text-[var(--muted)]">Work it in the sheet first:</p>
      <ul className="mt-1 flex flex-wrap gap-2">
        {k.steps.map((s) => (
          <li key={s}><button onClick={() => onOpen(s)} className="h-8 rounded-md border border-[var(--line)] px-3 text-[13px] hover:bg-[var(--hover)]">
            <span className={solved.has(s) ? "text-[var(--pos)]" : "text-[var(--muted)]"}>{solved.has(s) ? "Solved" : "Open"}</span> {problems.get(s)?.title ?? s}
          </button></li>
        ))}
      </ul>
      <fieldset className="mt-4">
        <legend className="text-[14px] font-medium">{k.question}</legend>
        <div className="mt-2 space-y-1.5">
          {k.options.map((o, i) => (
            <label key={o} className={`flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-[14px] ${res && i === res.answer ? "border-[var(--pos)]" : res && i === choice && !res.correct ? "border-[var(--neg)]" : "border-[var(--line)] hover:bg-[var(--hover)]"}`}>
              <input type="radio" name={k.id} checked={choice === i} onChange={() => { setChoice(i); setRes(null); }} /> {o}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button onClick={decide} disabled={choice == null || busy} className="h-9 rounded-md bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--surface)] hover:bg-[var(--accent-ink)] disabled:opacity-40">Submit decision</button>
        {!ready && <span className="text-[12.5px] text-[var(--muted)]">Solving the sheets first makes this a calculation, not a guess.</span>}
      </div>
      {res && <p role="status" className={`rise mt-3 max-w-3xl text-[14px] ${res.correct ? "text-[var(--pos)]" : "text-[var(--neg)]"}`}>{res.correct ? "Right. " : "Not quite. "}<span className="text-[var(--ink-2)]">{res.explanation}</span></p>}
    </article>
  );
}
