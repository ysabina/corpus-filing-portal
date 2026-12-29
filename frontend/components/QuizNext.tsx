"use client";

// After a solve: a short thematic quiz on the idea behind the task, then a suggested next step.
import { useEffect, useMemo, useState } from "react";
import { capi, caseKey, type CareerMeta } from "@/lib/careers";
import { loadProgress, papi, type ProblemMeta } from "@/lib/problems";
import { rapi, saveQuiz, type Checked, type QuizQ } from "@/lib/reasoning";
import { sapi } from "@/lib/studies";

type Next = { kind: string; title: string; href: string; why: string };

export default function QuizNext({ pid, onClose }: { pid: string; onClose: () => void }) {
  const [qs, setQs] = useState<QuizQ[] | null>(null);
  const [cid, setCid] = useState("");
  const [area, setArea] = useState("");
  const [ans, setAns] = useState<Record<string, { i: number; r: Checked }>>({});
  const [next, setNext] = useState<Next[]>([]);
  const seed = useMemo(() => Math.floor(Math.random() * 1e6), []);
  useEffect(() => { rapi.quiz(pid, seed).then((r) => { setQs(r.questions); setCid(r.concept); setArea(r.area_label); }).catch(() => setQs([])); }, [pid, seed]);
  const done = qs && qs.length > 0 && qs.every((q) => ans[q.id]);
  const score = qs ? qs.filter((q) => ans[q.id]?.r.correct).length : 0;
  useEffect(() => { if (done && qs) saveQuiz(pid, score / qs.length); }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!done) return;
    (async () => {
      const [pl, cl] = await Promise.all([papi.list().catch(() => null), capi.list().catch(() => null)]);
      const prog = loadProgress();
      const solved = (id: string) => !!prog[id]?.solved;
      const out: Next[] = [];
      const probs: ProblemMeta[] = pl?.problems ?? [];
      const me = probs.find((p) => p.id === pid);
      const same = probs.filter((p) => p.id !== pid && !solved(p.id) && p.concept === me?.concept);
      const near = probs.filter((p) => p.id !== pid && !solved(p.id) && p.area === me?.area && p.concept !== me?.concept);
      const t = same[0] ?? near[0];
      if (t) out.push({ kind: "Next task", title: t.title, href: `/?problem=${t.id}`, why: same[0] ? "Same idea, a different circumstance" : "Same area, a new idea" });
      const careers: CareerMeta[] = (cl?.careers ?? []).filter((c) => c.skills.includes(pid) || (c.levels ?? []).some((l) => l.skills.includes(pid)));
      const pool: Next[] = [];
      for (const c of careers) {
        for (const k of c.cases) if (!solved(caseKey(k.id))) pool.push({ kind: "Simulation", title: k.title, href: `/?view=careers&career=${c.id}&sim=${k.id}`, why: `${c.title}: uses this skill` });
        try { for (const s of (await sapi.list(c.id)).studies) pool.push({ kind: "Case study", title: s.title.replace(/^FICTIONAL\. /, ""), href: `/?view=careers&career=${c.id}&study=${s.id}`, why: `${c.title}: end to end on the desk` }); } catch { /* none */ }
      }
      if (pool.length) out.push(pool[Math.floor(Math.random() * pool.length)]);
      setNext(out);
    })();
  }, [done, pid]);

  return (
    <div className="space-y-4 p-5">
      <div>
        <p className="text-[12px] text-[var(--muted)]">Thematic quiz · {area}</p>
        <h2 className="display text-[24px]">Do you understand why it works?</h2>
      </div>
      {!qs && <p className="text-[13px] text-[var(--muted)]">Loading questions.</p>}
      {qs?.map((q, n) => {
        const a = ans[q.id];
        return (
          <fieldset key={q.id} className="rounded-md border border-[var(--line)] p-3">
            <legend className="px-1 text-[13px] font-semibold"><span className="num mr-1.5 text-[var(--muted)]">{n + 1}</span>{q.text}</legend>
            <div className="mt-1 space-y-1">
              {q.options.map((o, i) => (
                <button key={o} disabled={!!a} onClick={async () => { const r = await rapi.check(cid, q.id, i); setAns((s) => ({ ...s, [q.id]: { i, r } })); }}
                  className={`block w-full rounded-md border px-2.5 py-1.5 text-left text-[12.5px] ${a && a.r.answer === i && a.i !== i ? "border-[var(--good)] bg-[var(--good-soft)]" : a?.i === i ? (a.r.correct ? "border-[var(--good)] bg-[var(--good-soft)]" : "border-[var(--bad-line)] bg-[var(--bad-soft)]") : "border-[var(--line)] hover:border-[var(--line-strong)] disabled:opacity-60"}`}>{o}</button>
              ))}
            </div>
            {a && <p className={`fade-in mt-1.5 text-[12px] ${a.r.correct ? "text-[var(--good)]" : "text-[var(--bad)]"}`}>{a.r.correct ? a.r.why : `Not this one. The answer is highlighted: ${a.r.why}`}</p>}
          </fieldset>
        );
      })}
      {done && (
        <div className="fade-in space-y-3 border-t border-[var(--line)] pt-3">
          <p className="text-[14px]"><span className="display num text-[26px]">{score}/{qs!.length}</span> {score === qs!.length ? "Clear understanding." : score >= qs!.length - 1 ? "Nearly there." : "Revisit the reasoning before moving on."}</p>
          {next.length > 0 && <div><p className="text-[12px] font-semibold text-[var(--muted)]">Suggested next</p>
            <ul className="mt-1 space-y-1.5">{next.map((x) => (
              <li key={x.href}><a href={x.href} className="flex items-center gap-3 rounded-md border border-[var(--line)] px-3 py-2 hover:border-[var(--accent)]">
                <span className="w-24 shrink-0 text-[11.5px] font-semibold text-[var(--accent-ink)]">{x.kind}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium">{x.title}</span><span className="block text-[11.5px] text-[var(--muted)]">{x.why}</span></span><span aria-hidden="true">→</span></a></li>))}</ul></div>}
        </div>
      )}
      <div className="flex justify-end"><button onClick={onClose} className="h-8 rounded-md px-3 text-[13px] text-[var(--muted)] hover:text-[var(--ink)]">Close</button></div>
    </div>
  );
}
