"use client";

// The spoken debrief: the MD asks what you did and why, you answer out loud (or type), and the reply
// is scored 0 to 5 against the case's responsibilities and the code-graded call.
import { useEffect, useRef, useState } from "react";
import Avatar from "@/components/Avatar";
import { capi, type CaseSpec, type Character, type DebriefGuide, type DebriefResult } from "@/lib/careers";
import { getRec, hush, speak, type Rec } from "@/lib/voice";

function Fold({ title, open, children }: { title: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group rounded-md border border-[var(--line)] px-3 py-2">
      <summary className="cursor-pointer list-none text-[13.5px] font-semibold"><span className="mr-1.5 inline-block text-[var(--muted)] transition-transform group-open:rotate-90">›</span>{title}</summary>
      <div className="mt-2 text-[13.5px] leading-relaxed text-[var(--ink-2)]">{children}</div>
    </details>
  );
}

function Prepare({ g }: { g: DebriefGuide }) {
  return (
    <div className="mt-4 space-y-2" aria-label="Prepare your explanation">
      <Fold title="Leading questions" open>
        <p className="text-[var(--muted)]">{g.context}</p>
        <ol className="mt-2 space-y-1">{g.questions.map((q, i) => <li key={i} className="flex gap-2"><span className="num text-[var(--muted)]">{i + 1}</span><span>{q}</span></li>)}</ol>
      </Fold>
      <Fold title="Worksheet numbers and conclusions">
        {g.sheets.map((sh) => (
          <div key={sh.title} className="mb-2">
            <p className="font-semibold text-[var(--ink)]">{sh.title}</p>
            <table className="mt-1 w-full text-[13px]"><tbody>{sh.rows.map((r) => <tr key={r.label} className="border-t border-[var(--line)]"><td className="py-0.5 pr-3">{r.label}</td><td className="num py-0.5 text-right">{r.value}</td></tr>)}</tbody></table>
          </div>
        ))}
        <ul className="list-disc space-y-1 pl-4">{g.conclusion.map((c, i) => <li key={i}>{c}</li>)}</ul>
      </Fold>
      <Fold title="Model answer (try your own first)">
        <p>{g.model_answer}</p>
        <p className="mt-1.5 text-[12px] text-[var(--muted)]">{g.note}</p>
      </Fold>
    </div>
  );
}

export default function VoiceDebrief({ k, name, ch, signedIn, onSignIn }: { k: CaseSpec; name: string; ch: Character; signedIn: boolean; onSignIn: () => void }) {
  const md = k.sim.md.split(",")[0], first = md.split(" ")[0];
  const ask = `${name}, before you head off, talk me through it. What did you work out, and why did you make that call?`;
  const [text, setText] = useState("");
  const [mid, setMid] = useState("");
  const [on, setOn] = useState(false);
  const [talking, setTalking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<DebriefResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const rec = useRef<Rec | null>(null);
  const [g, setG] = useState<DebriefGuide | null>(null);
  useEffect(() => { capi.guide(k.id).then(setG).catch(() => setG(null)); }, [k.id]);
  const canHear = !!getRec();

  const say = (t: string) => { setTalking(true); speak(t, k.sim.md, () => setTalking(false)); };
  useEffect(() => () => { hush(); rec.current?.stop(); }, []);  

  function start() {
    const R = getRec(); if (!R) return;
    hush(); setTalking(false);
    const r = new R(); r.continuous = true; r.interimResults = true; r.lang = "en-US";
    r.onresult = (e) => {
      let fin = "", m = "";
      for (let i = e.resultIndex; i < e.results.length; i++) { const x = e.results[i]; if (x.isFinal) fin += x[0].transcript + " "; else m += x[0].transcript; }
      if (fin) setText((a) => (a + " " + fin).replace(/\s+/g, " ").trimStart());
      setMid(m);
    };
    r.onerror = (e) => { if (e.error === "not-allowed") setErr("Microphone access was blocked. Allow it, or type your answer."); };
    r.onend = () => { setOn(false); setMid(""); };
    rec.current = r; setErr(null); setOn(true); r.start();
  }
  const stop = () => { rec.current?.stop(); setOn(false); };

  async function send() {
    stop(); if (!text.trim()) return;
    setBusy(true); setErr(null);
    try { const r = await capi.debrief(k.id, text.trim(), name); setRes(r); }
    catch (e) { setErr(e instanceof Error ? e.message : "The debrief is unavailable right now."); }
    finally { setBusy(false); }
  }

  return (
    <section aria-labelledby="vd" className="mt-8 rounded-md border border-[var(--line)] p-5">
      <div className="flex items-start gap-4">
        <span className={talking ? "av-now" : ""}><Avatar ch={{ ...ch, hair: ch.hair === "bun" ? "short" : "side", skin: (ch.skin + 2) % 5 }} rank={5} size={56} title={md} /></span>
        <div className="min-w-0 flex-1">
          <h2 id="vd" className="text-[15px] font-semibold">Voice debrief with {md}</h2>
          <p className="mt-1 text-[14.5px] leading-relaxed">{ask}</p>
          <div className="mt-1 flex items-center gap-3 text-[12px] text-[var(--muted)]">
            {talking ? <span className="speaking" aria-label={`${first} is speaking`}><i /><i /><i /></span> : <button onClick={() => say(ask)} className="hover:text-[var(--ink)]">Play aloud</button>}
          </div>
        </div>
      </div>
      {g && <Prepare g={g} />}
      {!signedIn ? <button onClick={onSignIn} className="mt-4 text-[13.5px] underline-offset-2 hover:underline">Sign in to take the debrief</button> : !res ? (
        <div className="mt-4">
          <label htmlFor="vdt" className="sr-only">Your explanation</label>
          <textarea id="vdt" value={text + (mid ? (text ? " " : "") + mid : "")} onChange={(e) => setText(e.target.value)} readOnly={on} rows={4} maxLength={3000}
            placeholder={canHear ? "Press Answer out loud, or type here" : "Type your explanation"}
            className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] p-3 text-[14px] leading-relaxed outline-none focus:border-[var(--accent)]" />
          <div className="mt-2 flex flex-wrap items-center gap-3">
            {canHear && (on
              ? <button onClick={stop} className="h-9 rounded-md border border-[var(--neg)] px-4 text-[13.5px] text-[var(--neg)]">Stop</button>
              : <button onClick={start} className="h-9 rounded-md border border-[var(--line)] px-4 text-[13.5px] hover:bg-[var(--hover)]">Answer out loud</button>)}
            <button onClick={send} disabled={busy || !text.trim()} className="h-9 rounded-md bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--surface)] disabled:opacity-40">{busy ? "Listening back…" : `Send to ${first}`}</button>
            <span className="text-[12px] text-[var(--muted)]">Scored 0 to 5 on what you owned and why you made the call.</span>
          </div>
          {err && <p role="alert" className="mt-2 text-[13px] text-[var(--neg)]">{err}</p>}
        </div>
      ) : (
        <div className="rise mt-4">
          <p><span className={`num text-[32px] font-bold ${res.score >= 4 ? "text-[var(--pos)]" : res.score >= 2 ? "text-[var(--term-amber)]" : "text-[var(--neg)]"}`}>{res.score}</span><span className="text-[13px] text-[var(--muted)]"> / 5 explanation{res.scorer === "debrief" ? ", scored by Claude" : ", scored by the rubric"}</span></p>
          <div className="sim-mail mt-3"><p className="text-[12px] text-[var(--muted)]">{md}</p><p className="mt-1 text-[14.5px] leading-relaxed">{res.reply}</p></div>
          <div className="mt-3 grid gap-4 text-[13px] sm:grid-cols-2">
            <div><h3 className="font-semibold text-[var(--pos)]">You covered</h3><ul className="mt-1 space-y-0.5 text-[var(--ink-2)]">{res.covered.length ? res.covered.map((c) => <li key={c}>{c}</li>) : <li>Nothing yet</li>}</ul></div>
            <div><h3 className="font-semibold text-[var(--term-amber)]">Next time add</h3><ul className="mt-1 space-y-0.5 text-[var(--ink-2)]">{res.missing.length ? res.missing.map((c) => <li key={c}>{c}</li>) : <li>Nothing, well done</li>}</ul></div>
          </div>
          <button onClick={() => { setRes(null); setText(""); }} className="mt-3 text-[13px] text-[var(--muted)] hover:text-[var(--ink)]">Try the explanation again</button>
        </div>
      )}
    </section>
  );
}
