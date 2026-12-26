"use client";

// Skill drills tab: the parts of the job that are not spreadsheets. Each kind works differently:
// pick a response, put steps in order, do quick maths, or write a short message that is scored.
import { useEffect, useState } from "react";
import { dapi, loadDrills, saveBest, type Checked, type Drill, type DrillSet, type Written } from "@/lib/drills";

const KIND: Record<Drill["kind"], string> = { choice: "Pick a response", order: "Put in order", number: "Quick maths", write: "Write it" };

export default function Drills({ career, signedIn, onSignIn }: { career: string; signedIn: boolean; onSignIn: () => void }) {
  const [set, setSet] = useState<DrillSet | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [best, setBest] = useState<Record<string, number>>({});
  useEffect(() => { setBest(loadDrills()); dapi.list(career).then(setSet).catch((e) => setErr(e.message)); }, [career]);
  if (err) return <p className="text-[14px] text-[var(--neg)]">Could not load drills: {err}</p>;
  if (!set) return <p className="text-[14px] text-[var(--muted)]">Loading drills.</p>;
  const groups = Object.entries(set.skills).map(([k, label]) => ({ k, label, items: set.drills.filter((d) => d.skill === k) })).filter((g) => g.items.length);
  const done = set.drills.filter((d) => (best[d.id] ?? 0) >= 80).length;
  return (
    <div>
      <p className="text-[14px] text-[var(--muted)]">Spreadsheets are one part of the job. These drills train the rest: reading the market, knowing how work flows, quick maths, judgement and writing. <span className="num">{done}/{set.drills.length}</span> passed.</p>
      <p className="mt-1 text-[12px] text-[var(--muted)]"><span className="mr-1 rounded-sm bg-[var(--term-amber)] px-1 py-px text-[10.5px] font-bold text-black">FICTIONAL</span>{set.notice}</p>
      <div className="mt-5 space-y-6">
        {groups.map((g) => (
          <section key={g.k} aria-label={g.label}>
            <h3 className="text-[15px] font-semibold">{g.label}</h3>
            <ul className="mt-2 grid gap-2">
              {g.items.map((d) => (
                <li key={d.id} className="rounded-md border border-[var(--line)] bg-[var(--surface)]">
                  <button onClick={() => setOpen(open === d.id ? null : d.id)} aria-expanded={open === d.id} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[var(--hover)]">
                    <span className="flex-1"><span className="block text-[14.5px] font-semibold">{d.title}</span><span className="block text-[12.5px] text-[var(--muted)]">{KIND[d.kind]}</span></span>
                    {best[d.id] !== undefined && <span className={`num text-[13px] font-semibold ${best[d.id] >= 80 ? "text-[var(--pos)]" : "text-[var(--muted)]"}`}>{best[d.id]}%</span>}
                  </button>
                  {open === d.id && (
                    <div className="ep-fade border-t border-[var(--line)] px-4 py-4">
                      <Runner d={d} signedIn={signedIn} onSignIn={onSignIn} modelScoring={set.model_scoring}
                        onScore={(s) => { saveBest(d.id, s); setBest(loadDrills()); }} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function Runner({ d, signedIn, onSignIn, modelScoring, onScore }: { d: Drill; signedIn: boolean; onSignIn: () => void; modelScoring: boolean; onScore: (s: number) => void }) {
  const [pick, setPick] = useState<string | null>(null);
  const [order, setOrder] = useState<string[]>(d.options ?? []);
  const [num, setNum] = useState("");
  const [text, setText] = useState("");
  const [res, setRes] = useState<Checked | null>(null);
  const [wres, setWres] = useState<Written | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  const submit = async () => {
    setBusy(true); setErr("");
    try {
      if (d.kind === "write") { const w = await dapi.write(d.id, text); setWres(w); onScore(w.score); }
      else { const r = await dapi.check(d.id, d.kind === "choice" ? pick ?? "" : d.kind === "order" ? order : num); setRes(r); onScore(r.score); }
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const move = (k: number, dir: -1 | 1) => setOrder((o) => { const n = [...o]; const j = k + dir; if (j < 0 || j >= n.length) return o; [n[k], n[j]] = [n[j], n[k]]; return n; });
  const reset = () => { setRes(null); setWres(null); setPick(null); setNum(""); setOrder(d.options ?? []); };
  const locked = !!res || !!wres;

  return (
    <div>
      <p className="text-[14.5px] leading-relaxed">{d.prompt}</p>

      {d.kind === "choice" && (
        <div className="mt-3 grid gap-2" role="radiogroup" aria-label="Your answer">
          {d.options!.map((o) => {
            const right = res && o === res.answer, wrong = res && pick === o && !res.correct;
            return (
              <button key={o} role="radio" aria-checked={pick === o} disabled={locked} onClick={() => setPick(o)}
                className={`rounded-md border px-3 py-2 text-left text-[14px] ${right ? "border-[var(--pos)] bg-[var(--pos)]/10" : wrong ? "border-[var(--neg)] bg-[var(--neg)]/10" : pick === o ? "border-[var(--accent)] bg-[var(--hover)]" : "border-[var(--line)] hover:bg-[var(--hover)]"}`}>{o}</button>
            );
          })}
        </div>
      )}

      {d.kind === "order" && (
        <ol className="mt-3 space-y-1.5">
          {order.map((o, k) => {
            const ok = res && Array.isArray(res.answer) && res.answer[k] === o;
            return (
              <li key={o} className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-[14px] ${res ? (ok ? "border-[var(--pos)]" : "border-[var(--neg)]") : "border-[var(--line)]"}`}>
                <span className="num w-5 text-[var(--muted)]">{k + 1}</span><span className="flex-1">{o}</span>
                {!locked && <>
                  <button onClick={() => move(k, -1)} disabled={k === 0} aria-label={`Move "${o}" up`} className="rounded px-2 py-0.5 text-[var(--muted)] hover:bg-[var(--hover)] disabled:opacity-30">&#8593;</button>
                  <button onClick={() => move(k, 1)} disabled={k === order.length - 1} aria-label={`Move "${o}" down`} className="rounded px-2 py-0.5 text-[var(--muted)] hover:bg-[var(--hover)] disabled:opacity-30">&#8595;</button>
                </>}
              </li>
            );
          })}
        </ol>
      )}

      {d.kind === "number" && (
        <label className="mt-3 flex items-center gap-2 text-[14px]">
          <span className="text-[var(--muted)]">Your answer</span>
          <input value={num} onChange={(e) => setNum(e.target.value)} disabled={locked} inputMode="decimal" onKeyDown={(e) => { if (e.key === "Enter" && num) submit(); }}
            className="num h-9 w-40 rounded-md border border-[var(--line)] bg-transparent px-2" aria-label="Your answer" />
          <span className="text-[var(--muted)]">{d.unit}</span>
        </label>
      )}

      {d.kind === "write" && (
        !signedIn ? <p className="mt-3 text-[14px]"><button onClick={onSignIn} className="underline underline-offset-2">Sign in</button> to have your writing scored.</p> : (
          <div className="mt-3">
            <textarea value={text} onChange={(e) => setText(e.target.value)} disabled={locked} rows={6} maxLength={3000} aria-label="Your message"
              className="w-full rounded-md border border-[var(--line)] bg-transparent p-3 text-[14px] leading-relaxed" placeholder="Write it as you would send it." />
            <p className={`text-right text-[12px] ${words > d.limit ? "text-[var(--neg)]" : "text-[var(--muted)]"}`}><span className="num">{words}</span> of <span className="num">{d.limit}</span> words</p>
            {!modelScoring && <p className="text-[12px] text-[var(--muted)]">Scored against a checklist of key points.</p>}
          </div>
        )
      )}

      {err && <p className="mt-2 text-[13px] text-[var(--neg)]">{err}</p>}
      {!locked && !(d.kind === "write" && !signedIn) && (
        <button onClick={submit} disabled={busy || (d.kind === "choice" && !pick) || (d.kind === "number" && !num.trim()) || (d.kind === "write" && !text.trim())}
          className="mt-3 h-9 rounded-md bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--accent-ink)] disabled:opacity-40">{busy ? "Checking" : "Check"}</button>
      )}

      {res && (
        <div className="ep-fade mt-3 rounded-md bg-[var(--hover)] p-3 text-[14px] leading-relaxed">
          <p className={`font-semibold ${res.correct ? "text-[var(--pos)]" : "text-[var(--neg)]"}`}>{res.correct ? "Right." : d.kind === "order" ? `${res.in_place} of ${order.length} in the right place.` : "Not quite."}
            {d.kind === "number" && !res.correct && <> The answer is <span className="num">{Number(res.answer).toLocaleString("en-US")}</span> {d.unit}.</>}</p>
          <p className="mt-1">{res.explain}</p>
          {d.kind === "order" && !res.correct && Array.isArray(res.answer) && <ol className="mt-2 list-decimal pl-5 text-[13.5px]">{res.answer.map((a) => <li key={a}>{a}</li>)}</ol>}
          <button onClick={reset} className="mt-2 text-[13px] underline underline-offset-2">Try again</button>
        </div>
      )}
      {wres && (
        <div className="ep-fade mt-3 rounded-md bg-[var(--hover)] p-3 text-[14px] leading-relaxed">
          <p className="font-semibold"><span className="num">{wres.score}%</span>{wres.over_limit && <span className="ml-2 font-normal text-[var(--neg)]">Over the word limit</span>}</p>
          {wres.feedback && <p className="mt-1">{wres.feedback}</p>}
          {wres.covered.length > 0 && <p className="mt-2 text-[13.5px]"><b>Covered:</b> {wres.covered.join("; ")}</p>}
          {wres.missing.length > 0 && <p className="mt-1 text-[13.5px]"><b>Missing:</b> {wres.missing.join("; ")}</p>}
          {wres.next_steps.length > 0 && <ul className="mt-1 list-disc pl-5 text-[13.5px]">{wres.next_steps.map((s) => <li key={s}>{s}</li>)}</ul>}
          {wres.note && <p className="mt-2 text-[12px] text-[var(--muted)]">{wres.note}</p>}
          <button onClick={reset} className="mt-2 text-[13px] underline underline-offset-2">Rewrite</button>
        </div>
      )}
    </div>
  );
}
