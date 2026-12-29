"use client";

// Analyse before you build: frame the question, follow the reasoning, then choose and justify the method.
// The sheet and the formula box unlock only after the method is chosen. Answers are checked on the server.
import { useEffect, useState } from "react";
import { analysed, markAnalysed, rapi, type MCQ, type Reasoning } from "@/lib/reasoning";

function Choice({ cid, part, q, onRight }: { cid: string; part: "frame" | "choose"; q: MCQ; onRight: () => void }) {
  const [res, setRes] = useState<Record<number, { correct: boolean; why: string }>>({});
  const right = Object.entries(res).find(([, r]) => r.correct);
  return (
    <div>
      <p className="text-[13px] font-semibold">{q.text}</p>
      <div className="mt-1.5 space-y-1.5">
        {q.options.map((o, i) => {
          const r = res[i];
          return (
            <button key={o} disabled={!!right} onClick={async () => { const x = await rapi.check(cid, part, i); setRes((s) => ({ ...s, [i]: x })); if (x.correct) onRight(); }}
              className={`block w-full rounded-md border px-2.5 py-1.5 text-left text-[12.5px] leading-snug transition-colors duration-150 ${r?.correct ? "border-[var(--good)] bg-[var(--good-soft)]" : r ? "border-[var(--bad-line)] bg-[var(--bad-soft)] opacity-70" : "border-[var(--line)] hover:border-[var(--line-strong)] disabled:opacity-50"}`}>{o}</button>
          );
        })}
      </div>
      {right && <p className="fade-in mt-1.5 text-[12px] leading-relaxed text-[var(--good)]">{right[1].why}</p>}
      {!right && Object.values(res).some((r) => !r.correct) && <p className="mt-1.5 text-[12px] text-[var(--bad)]">{Object.values(res).slice(-1)[0].why}</p>}
    </div>
  );
}

export default function Analyze({ pid, onReady }: { pid: string; onReady: (r: Reasoning | null, done: boolean) => void }) {
  const [r, setR] = useState<Reasoning | null>(null);
  const [step, setStep] = useState(0); // 0 frame, 1.. derive steps, then choose
  const [done, setDone] = useState(false);
  useEffect(() => {
    const was = analysed(pid);
    setDone(was);
    rapi.get(pid).then((x) => { setR(x); onReady(x, was); }).catch(() => onReady(null, true));
  }, [pid]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return null;
  const nD = r.derive.length;
  const finish = () => { markAnalysed(pid); setDone(true); onReady(r, true); };

  return (
    <section aria-label="Analyse the problem" className="mt-4 rounded-md border border-[var(--line)] bg-[var(--surface)] p-3">
      <div className="flex items-center justify-between">
        <h3 className="text-[13px] font-semibold">{done ? "Your analysis" : "Analyse first"}</h3>
        {done && <button onClick={() => { setDone(false); setStep(0); }} className="text-[11.5px] text-[var(--muted)] hover:text-[var(--ink)]">Redo</button>}
      </div>
      <p className="mt-0.5 text-[11.5px] text-[var(--muted)]">{r.area_label} · {r.skill_label.split(":")[0]}</p>
      <p className="mt-1 text-[12.5px] text-[var(--ink-2)]">Tests: {r.tests}</p>
      {done ? (
        <ol className="mt-2 space-y-1 text-[12.5px] leading-relaxed">{r.derive.map((d, i) => <li key={i} className="flex gap-2"><span className="num text-[var(--muted)]">{i + 1}</span><span>{d}</span></li>)}</ol>
      ) : (
        <div className="mt-3 space-y-3">
          <Choice cid={r.concept} part="frame" q={r.frame} onRight={() => setStep((s) => Math.max(s, 1))} />
          {step >= 1 && (
            <div className="fade-in">
              <p className="text-[13px] font-semibold">Reason it out</p>
              <ol className="mt-1 space-y-1.5 text-[12.5px] leading-relaxed">
                {r.derive.slice(0, Math.min(step, nD)).map((d, i) => <li key={i} className="fade-in flex gap-2"><span className="num text-[var(--muted)]">{i + 1}</span><span>{d}</span></li>)}
              </ol>
              {step <= nD - 1 && <button onClick={() => setStep(step + 1)} className="mt-1.5 text-[12.5px] font-semibold text-[var(--accent-ink)] hover:underline">Next step</button>}
            </div>
          )}
          {step >= nD && <div className="fade-in"><Choice cid={r.concept} part="choose" q={r.choose} onRight={() => setStep(nD + 1)} /></div>}
          {step > nD && <button onClick={finish} className="fade-in h-8 w-full rounded-md bg-[var(--accent)] text-[12.5px] font-semibold text-[var(--surface)]">Unlock the sheet</button>}
        </div>
      )}
    </section>
  );
}
