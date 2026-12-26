"use client";

import { useEffect, useRef, useState } from "react";
import { capi, saveInterview, type CareerSpec, type InterviewResult } from "@/lib/careers";

// Browser speech: SpeechRecognition turns the answer into text, speechSynthesis reads the question.
// Both are built into Chrome, Edge and Safari; elsewhere the learner types instead.
type Rec = { continuous: boolean; interimResults: boolean; lang: string; start: () => void; stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
const getRec = (): (new () => Rec) | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

const LIMIT = 120; // seconds per answer, the usual video-interview length
const KIND: Record<string, string> = { technical: "Technical", market: "Markets", behavioural: "Behavioural" };

export default function Interview({ career, signedIn, onSignIn, onDone }: { career: CareerSpec; signedIn: boolean; onSignIn: () => void; onDone: (r: InterviewResult) => void }) {
  const qs = career.questions;
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [interim, setInterim] = useState("");
  const [listening, setListening] = useState(false);
  const [left, setLeft] = useState(LIMIT);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<InterviewResult | null>(null);
  const [voice, setVoice] = useState(true);
  const rec = useRef<Rec | null>(null);
  const supported = getRec() !== null;
  const q = qs[i];

  const speak = (text: string) => {
    if (!voice || typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.rate = 1; u.lang = "en-US";
    window.speechSynthesis.speak(u);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (q && !res) speak(q.text); }, [i, res]);
  useEffect(() => () => { rec.current?.stop(); window.speechSynthesis?.cancel(); }, []);

  useEffect(() => {
    if (!listening) return;
    const t = setInterval(() => setLeft((s) => { if (s <= 1) { stop(); return 0; } return s - 1; }), 1000);
    return () => clearInterval(t);
  }, [listening]);

  function start() {
    const R = getRec(); if (!R || !q) return;
    window.speechSynthesis?.cancel();
    const r = new R(); r.continuous = true; r.interimResults = true; r.lang = "en-US";
    const id = q.id;
    r.onresult = (e) => {
      let fin = "", mid = "";
      for (let k = e.resultIndex; k < e.results.length; k++) {
        const x = e.results[k];
        if (x.isFinal) fin += x[0].transcript + " "; else mid += x[0].transcript;
      }
      if (fin) setAnswers((a) => ({ ...a, [id]: ((a[id] ?? "") + " " + fin).replace(/\s+/g, " ").trimStart() }));
      setInterim(mid);
    };
    r.onerror = (e) => { if (e.error === "not-allowed") setErr("Microphone access was blocked. Allow it in the browser, or type your answer."); };
    r.onend = () => { setListening(false); setInterim(""); };
    rec.current = r; setErr(null); setLeft(LIMIT); setListening(true); r.start();
  }
  function stop() { rec.current?.stop(); setListening(false); }

  async function submit() {
    stop(); setBusy(true); setErr(null);
    const body = Object.fromEntries(Object.entries(answers).filter(([, v]) => v.trim()));
    try {
      const r = await capi.evaluate(career.id, body);
      saveInterview(career.id, r.overall); setRes(r); onDone(r);
    } catch (e) { setErr(e instanceof Error ? e.message : "The interview could not be scored."); }
    finally { setBusy(false); }
  }

  if (res) return <Report career={career} res={res} onAgain={() => { setRes(null); setAnswers({}); setI(0); }} />;

  const text = answers[q.id] ?? "";
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const answered = qs.filter((x) => answers[x.id]?.trim()).length;
  return (
    <section aria-labelledby="iv-h" className="rise">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="iv-h" className="text-[15px] font-semibold">Mock interview</h2>
        <label className="flex items-center gap-2 text-[12.5px] text-[var(--muted)]">
          <input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} /> Read questions aloud
        </label>
      </div>
      <ol className="mt-3 flex gap-1" aria-label="Questions">
        {qs.map((x, k) => (
          <li key={x.id}><button onClick={() => { stop(); setI(k); }} aria-current={k === i ? "step" : undefined}
            className={`num h-7 w-7 rounded-md text-[12px] ${k === i ? "bg-[var(--accent)] font-semibold text-[var(--surface)]" : answers[x.id]?.trim() ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]" : "border border-[var(--line)] text-[var(--muted)] hover:bg-[var(--hover)]"}`}>{k + 1}</button></li>
        ))}
      </ol>
      <div key={q.id} className="rise mt-4 border-l-2 border-[var(--term-cyan)] pl-4">
        <p className="text-[12.5px] font-medium text-[var(--term-cyan)]">{KIND[q.kind]}</p>
        <p className="mt-1 max-w-2xl text-[16px] leading-snug">{q.text}</p>
        <button onClick={() => speak(q.text)} className="mt-2 text-[12.5px] text-[var(--muted)] underline-offset-2 hover:text-[var(--ink)] hover:underline">Hear it again</button>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {supported ? (listening
          ? <button onClick={stop} className="h-9 rounded-md bg-[var(--neg)] px-4 text-[13.5px] font-semibold text-white">Stop answer</button>
          : <button onClick={start} className="h-9 rounded-md bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--surface)] hover:bg-[var(--accent-ink)]">{text ? "Keep talking" : "Answer out loud"}</button>)
          : <p className="text-[13px] text-[var(--muted)]">This browser has no speech recognition. Type your answer, or open the page in Chrome, Edge or Safari.</p>}
        {listening && <span className="num flex items-center gap-2 text-[13px] text-[var(--neg)]" aria-live="polite">Listening, {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} left</span>}
        <span className="num text-[12.5px] text-[var(--muted)]">{words} words{words > 0 && words < 120 ? ", aim for 200 to 280" : ""}</span>
      </div>
      <label className="mt-3 block">
        <span className="sr-only">Your answer</span>
        <textarea value={text + (interim ? (text ? " " : "") + interim : "")} onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))} readOnly={listening}
          rows={6} placeholder="Your words appear here as you speak. You can also type or correct them."
          className="w-full max-w-3xl rounded-md border border-[var(--line)] bg-[var(--surface)] p-3 text-[14px] leading-relaxed outline-none focus:border-[var(--accent)]" />
      </label>
      {err && <p role="alert" className="mt-2 text-[13px] text-[var(--neg)]">{err}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {i > 0 && <button onClick={() => { stop(); setI(i - 1); }} className="h-9 rounded-md border border-[var(--line)] px-3 text-[13.5px] hover:bg-[var(--hover)]">Previous</button>}
        {i < qs.length - 1 && <button onClick={() => { stop(); setI(i + 1); }} className="h-9 rounded-md border border-[var(--line)] px-3 text-[13.5px] hover:bg-[var(--hover)]">Next question</button>}
        {signedIn
          ? <button onClick={submit} disabled={busy || answered === 0} className="h-9 rounded-md bg-[var(--ink)] px-4 text-[13.5px] font-semibold text-[var(--surface)] disabled:opacity-40">{busy ? "Scoring…" : `Score ${answered} answer${answered === 1 ? "" : "s"}`}</button>
          : <button onClick={onSignIn} className="h-9 rounded-md bg-[var(--ink)] px-4 text-[13.5px] font-semibold text-[var(--surface)]">Sign in to get scored</button>}
      </div>
      <p className="mt-2 text-[12px] text-[var(--muted)]">Scoring sends your transcript to the scoring model and does not store it. Five scored interviews a day.</p>
    </section>
  );
}

function Report({ career, res, onAgain }: { career: CareerSpec; res: InterviewResult; onAgain: () => void }) {
  const qText = new Map(career.questions.map((q) => [q.id, q.text]));
  const tone = (s: number) => (s >= 4 ? "text-[var(--pos)]" : s >= 3 ? "text-[var(--term-amber)]" : "text-[var(--neg)]");
  return (
    <section aria-labelledby="rep-h" className="rise">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id="rep-h" className="text-[15px] font-semibold">Interview score</h2>
        <span className={`num text-[28px] font-bold ${tone(res.overall / 20)}`}>{res.overall.toFixed(0)}</span>
        <span className="text-[13px] text-[var(--muted)]">out of 100, mean of answer scores. Scored by {res.scorer === "model" ? "the model against each rubric" : "rubric keywords only"}.</span>
      </div>
      {res.note && <p className="mt-1 text-[13px] text-[var(--term-amber)]">{res.note}</p>}
      {res.summary && <p className="mt-3 max-w-3xl text-[14px] leading-relaxed">{res.summary}</p>}
      <ul className="mt-4 divide-y divide-[var(--line)] border-y border-[var(--line)]">
        {res.answers.map((a) => (
          <li key={a.id} className="grid gap-1 py-3 sm:grid-cols-[3rem_1fr]">
            <span className={`num text-[18px] font-bold ${tone(a.score)}`}>{a.score}/5</span>
            <div>
              <p className="text-[13.5px] font-medium">{qText.get(a.id)}</p>
              <p className="mt-1 text-[13px] text-[var(--ink-2)]">{a.feedback}</p>
              {a.missing.length > 0 && <p className="mt-1 text-[12.5px] text-[var(--muted)]">Missing: {a.missing.join("; ")}</p>}
            </div>
          </li>
        ))}
      </ul>
      {res.next_steps.length > 0 && (<>
        <h3 className="mt-4 text-[13.5px] font-semibold">What to work on</h3>
        <ul className="mt-1 list-disc pl-5 text-[13.5px] text-[var(--ink-2)]">{res.next_steps.map((s) => <li key={s}>{s}</li>)}</ul>
      </>)}
      <button onClick={onAgain} className="mt-4 h-9 rounded-md border border-[var(--line)] px-3 text-[13.5px] hover:bg-[var(--hover)]">Try again</button>
    </section>
  );
}
