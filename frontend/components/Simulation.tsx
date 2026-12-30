"use client";

import { ResizeBar, usePanelSize } from "@/components/Resize";
import { useEffect, useMemo, useRef, useState } from "react";
import ProblemWorkspace from "@/components/ProblemWorkspace";
import VoiceDebrief from "@/components/VoiceDebrief";
import CaseTheory from "@/components/CaseTheory";
import ChatText from "@/components/ChatText";
import type { Sheet } from "@/lib/sheets";
import { capi, caseKey, saveSim, simScore, type CaseSpec, type Character, type Decision } from "@/lib/careers";
import { hush, speak } from "@/lib/voice";
import { getName } from "@/lib/me";
import { credit, creditUrl } from "@/lib/photos";
import { loadProgress, saveProgress, type ProblemMeta } from "@/lib/problems";

type Phase = "brief" | "work" | "done";
type Mail = { text: string; from: string; you?: boolean };

const mmss = (s: number) => `${s < 0 ? "-" : ""}${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, "0")}`;

export default function Simulation({ k, career, problems, signedIn, onSignIn, onExit, onSolved, ch }: {
  ch: Character; k: CaseSpec; career: string; problems: Map<string, ProblemMeta>; signedIn: boolean; onSignIn: () => void; onExit: () => void; onSolved: () => void;
}) {
  const name = getName() || "there";
  const fill = (t: string) => t.replaceAll("{name}", name);
  const total = k.sim.minutes * 60;
  const [phase, setPhase] = useState<Phase>("brief");
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const taskW = usePanelSize("sim-tasks", 320, 220, 560);
  const [left, setLeft] = useState(total);
  const [tab, setTab] = useState<string>(k.steps[0]);
  const [tick, setTick] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [res, setRes] = useState<Decision | null>(null);
  const [final, setFinal] = useState<{ score: number; solved: number; used: number } | null>(null);
  const [extra, setExtra] = useState<Mail[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const inbox = useRef<HTMLOListElement>(null);
  const [voice, setVoice] = useState(false);
  const spoken = useRef(0);

  useEffect(() => {
    if (phase !== "work") return;
    const t = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const prog = useMemo(() => loadProgress(), [tick]);
  const solved = k.steps.filter((s) => Object.entries(prog).some(([key, p]) => p?.solved && key.split("@")[0] === s));
  const elapsed = total - left;
  const mails: Mail[] = [
    ...k.sim.messages.filter((m) => m.at * 60 <= elapsed).map((m) => ({ text: fill(m.text), from: k.sim.md })),
    ...(left <= 0 ? [{ text: fill("Time's up, {name}. Send me what you have."), from: k.sim.md }] : []),
    ...extra,
  ];
  useEffect(() => { inbox.current?.lastElementChild?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [mails.length]);
  // read new MD messages aloud when voice is on
  const mdMails = mails.filter((m) => m.from === k.sim.md);
  useEffect(() => {
    if (phase !== "work") return;
    if (voice && mdMails.length > spoken.current) speak(mdMails[mdMails.length - 1].text, k.sim.md);
    spoken.current = mdMails.length;
  }, [mdMails.length, voice, phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => hush(), []);

  async function ask() {
    if (!q.trim()) return;
    const text = q.trim(); setQ(""); setBusy(true);
    setExtra((m) => [...m, { text, from: "You", you: true }]);
    try {
      const r = await capi.coach(k.id, text, getName());
      setExtra((m) => [...m, { text: r.answer, from: r.provider === "offline" ? "Desk guide" : "Assistant (Claude)" }]);
    } catch (e) { setExtra((m) => [...m, { text: e instanceof Error ? e.message : "The assistant is unavailable.", from: "Assistant" }]); }
    finally { setBusy(false); }
  }

  async function decide() {
    if (choice == null) return;
    const d = await capi.decide(k.id, choice);
    const score = simScore(d.correct, solved.length / k.steps.length, left / total);
    setRes(d); setFinal({ score, solved: solved.length, used: elapsed }); setPhase("done");
    saveSim(k.id, score);
    if (d.correct) { saveProgress(caseKey(k.id), { solved: true, solvedAt: new Date().toISOString() }); onSolved(); }
  }

  const restart = () => { setPhase("brief"); setLeft(total); setRes(null); setFinal(null); setChoice(null); setExtra([]); };

  if (phase === "brief") return (
    <div className="h-full overflow-auto">
      <div className="rise mx-auto max-w-5xl px-6 pb-12 pt-6 md:px-8">
        <button onClick={onExit} className="text-[13px] text-[var(--muted)] hover:text-[var(--ink)]">Back to cases</button>
        <p className="mt-4 text-[13px] text-[var(--term-cyan)]">A {k.sim.minutes}-minute simulation, reporting to {k.sim.md}</p>
        <h1 className="display mt-1 text-[34px]">{k.title}</h1>
        <div className="mt-5 grid gap-8 md:grid-cols-[1.2fr_1fr]">
          <div>
            {k.image && (
              <figure className="relative m-0 aspect-[16/9] overflow-hidden rounded-md bg-[var(--hover)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={k.image} alt="" className="h-full w-full object-cover" />
                {credit(k.image) && <figcaption className="absolute bottom-2 left-2 rounded-sm bg-black/55 px-1.5 py-px text-[11px] text-white"><a href={creditUrl(k.image)} target="_blank" rel="noreferrer noopener">{credit(k.image)}</a></figcaption>}
              </figure>
            )}
            <p className="mt-4 text-[14.5px] leading-relaxed text-[var(--ink-2)]">
              <span className="mr-1.5 rounded-sm bg-[var(--term-amber)] px-1 py-px text-[10.5px] font-bold text-black">FICTIONAL</span>
              {k.situation.replace(/^FICTIONAL\.\s*/, "")}
            </p>
          </div>
          <div>
            <div className="sim-mail">
              <p className="text-[12px] text-[var(--muted)]">From {k.sim.md}</p>
              <p className="mt-1 text-[14.5px] leading-relaxed">{fill(k.sim.messages[0]?.text ?? "")}</p>
            </div>
            <h2 className="mt-6 text-[14px] font-semibold">You are responsible for</h2>
            <ol className="mt-2 space-y-1.5 text-[14px] text-[var(--ink-2)]">
              {k.sim.owns.map((o, i) => <li key={o} className="flex gap-3"><span className="num w-4 shrink-0 text-[var(--muted)]">{i + 1}</span>{o}</li>)}
            </ol>
            <p className="mt-5 text-[13px] text-[var(--muted)]">Score = 50 for the right call + 30 × share of sheets solved + 20 × share of time left. The clock starts when you do.</p>
            <label className="mt-4 flex items-center gap-2 text-[13px] text-[var(--ink-2)]"><input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} className="accent-[var(--accent)]" /> Hear {k.sim.md.split(" ")[0]}&apos;s messages out loud</label>
            <button onClick={() => setPhase("work")} className="lp-cta mt-4 h-10 rounded-md bg-[var(--accent)] px-5 text-[14px] font-semibold text-[var(--surface)]">Start the clock</button>
          </div>
        </div>
      </div>
    </div>
  );

  if (phase === "done" && res && final) return (
    <div className="h-full overflow-auto">
      <div className="rise mx-auto max-w-3xl px-6 pb-12 pt-8 md:px-8">
        <p className="text-[13px] text-[var(--term-cyan)]">Debrief: {k.title}</p>
        <p className="mt-2"><span className={`num text-[56px] font-bold leading-none ${final.score >= 70 ? "text-[var(--pos)]" : final.score >= 50 ? "text-[var(--term-amber)]" : "text-[var(--neg)]"}`}>{final.score}</span> <span className="text-[14px] text-[var(--muted)]">out of 100</span></p>
        <dl className="mt-5 grid grid-cols-3 gap-6 border-y border-[var(--line)] py-4 text-[13px]">
          <div><dt className="text-[var(--muted)]">The call</dt><dd className="num mt-0.5 text-[18px] font-semibold">{res.correct ? 50 : 0}/50</dd></div>
          <div><dt className="text-[var(--muted)]">Sheets solved</dt><dd className="num mt-0.5 text-[18px] font-semibold">{final.solved}/{k.steps.length}</dd></div>
          <div><dt className="text-[var(--muted)]">Time used</dt><dd className="num mt-0.5 text-[18px] font-semibold">{mmss(final.used)} of {k.sim.minutes}:00</dd></div>
        </dl>
        <div className="sim-mail mt-6">
          <p className="text-[12px] text-[var(--muted)]">From {k.sim.md}</p>
          <p className="mt-1 text-[14.5px] leading-relaxed">{res.correct ? `Thanks ${name}, that's the right call. ` : `${name}, that's not right. `}{res.explanation}</p>
        </div>
        <VoiceDebrief k={k} name={name} ch={ch} signedIn={signedIn} onSignIn={onSignIn} />
        <div className="mt-6 flex gap-3">
          <button onClick={onExit} className="h-9 rounded-md bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--surface)]">Back to cases</button>
          <button onClick={restart} className="h-9 rounded-md border border-[var(--line)] px-4 text-[13.5px] hover:bg-[var(--hover)]">Run it again</button>
        </div>
      </div>
    </div>
  );

  const urgent = left <= 60;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-[var(--line)] px-4 py-2">
        <button onClick={onExit} className="text-[13px] text-[var(--muted)] hover:text-[var(--ink)]">Leave</button>
        <span className="text-[13.5px] font-semibold">{k.title}</span>
        <span className="text-[12.5px] text-[var(--muted)]">{career}</span>
        <button onClick={() => { setVoice((v) => !v); hush(); }} aria-pressed={voice} className="text-[12.5px] text-[var(--muted)] hover:text-[var(--ink)]">{voice ? "Voice on" : "Voice off"}</button>
        <span role="timer" aria-label="Time left" className={`num ml-auto text-[20px] font-bold ${left <= 0 ? "text-[var(--neg)]" : urgent ? "sim-urgent text-[var(--term-amber)]" : ""}`}>{mmss(left)}</span>
        <span className="h-1 w-32 overflow-hidden rounded bg-[var(--line)]" aria-hidden="true"><i className="block h-full bg-[var(--accent)]" style={{ transform: `scaleX(${Math.max(0, left / total)})`, transformOrigin: "left", transition: "transform 1s linear" }} /></span>
      </div>
      <div className="flex min-h-0 flex-1">
        <aside style={{ width: taskW.size }} className="hidden shrink-0 flex-col border-r border-[var(--line)] lg:flex">
          <div className="border-b border-[var(--line)] p-4">
            <h2 className="text-[13px] font-semibold">Your tasks</h2>
            <ol className="mt-2 space-y-1 text-[13px]">
              {k.sim.owns.map((o, i) => {
                const ok = i < k.steps.length ? solved.includes(k.steps[i]) : false;
                return <li key={o} className={`flex gap-2 ${ok ? "text-[var(--pos)]" : "text-[var(--ink-2)]"}`}><span className="w-11 shrink-0 text-[11.5px]">{ok ? "Done" : "Open"}</span>{o}</li>;
              })}
            </ol>
          </div>
          <ol ref={inbox} className="flex-1 space-y-3 overflow-auto bg-[var(--bg)] p-3" aria-label="Messages" aria-live="polite">
            {mails.map((m, i) => (
              <li key={i} className={`flex gap-2 ${m.you ? "justify-end" : ""}`}>
                {!m.you && <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--accent-soft)] text-[11px] font-semibold">{m.from.split(/[\s,]+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}</span>}
                <div className={`min-w-0 rounded-md px-2.5 py-1.5 ${m.you ? "ml-6 bg-[var(--accent-soft)]" : "bg-[var(--surface)] shadow-[0_1px_2px_rgba(0,0,0,.06)]"}`}>
                  <p className="text-[11.5px]"><b className="font-semibold">{m.you ? "You" : m.from.split(",")[0]}</b>{!m.you && m.from.includes(",") && <span className="text-[var(--muted)]"> {m.from.split(",").slice(1).join(",").trim()}</span>}</p>
                  <div className="mt-0.5 text-[13px]">{m.you ? <p className="whitespace-pre-line leading-relaxed">{m.text}</p> : <ChatText text={m.text} sheet={sheet} />}</div>
                </div>
              </li>
            ))}
          </ol>
          <form onSubmit={(e) => { e.preventDefault(); void ask(); }} className="border-t border-[var(--line)] p-3">
            {signedIn ? (<>
              <label className="sr-only" htmlFor="coach">Ask the assistant</label>
              <input id="coach" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask the assistant how to approach it" maxLength={600}
                className="h-9 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-[13px] outline-none focus:border-[var(--accent)]" />
              <p className="mt-1 text-[11.5px] text-[var(--muted)]">{busy ? "Thinking…" : "It explains method, never the answer."}</p>
            </>) : <button type="button" onClick={onSignIn} className="text-[13px] underline-offset-2 hover:underline">Sign in to use the assistant</button>}
          </form>
        </aside>
        <div className="hidden lg:flex"><ResizeBar panel={taskW} side="left" label="Resize task list" /></div>
        <main className="flex min-w-0 flex-1 flex-col">
          <div role="tablist" className="flex gap-4 overflow-x-auto border-b border-[var(--line)] px-4">
            {[...k.steps, "decision"].map((s) => (
              <button key={s} role="tab" aria-selected={tab === s} onClick={() => setTab(s)}
                className={`-mb-px shrink-0 border-b-2 py-2 text-[13px] ${tab === s ? "border-[var(--accent)] font-semibold" : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]"}`}>
                {s === "decision" ? "Your call" : <>{solved.includes(s) && <span className="text-[var(--pos)]">Done · </span>}{problems.get(s)?.title ?? s}</>}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1">
            {tab === "decision" ? (
              <div className="rise mx-auto max-w-2xl p-6">
                <div className="mb-5"><CaseTheory steps={k.steps} /></div>
                <p className="text-[13px] text-[var(--muted)]">Reply to {k.sim.md}</p>
                <fieldset className="mt-2">
                  <legend className="text-[17px] font-semibold">{k.question}</legend>
                  <div className="mt-3 space-y-2">
                    {k.options.map((o, i) => (
                      <label key={o} className={`flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2.5 text-[14px] ${choice === i ? "border-[var(--accent)]" : "border-[var(--line)] hover:bg-[var(--hover)]"}`}>
                        <input type="radio" name="call" checked={choice === i} onChange={() => setChoice(i)} /> {o}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <button onClick={decide} disabled={choice == null} className="mt-4 h-10 rounded-md bg-[var(--accent)] px-5 text-[14px] font-semibold text-[var(--surface)] disabled:opacity-40">Send to {k.sim.md.split(",")[0]}</button>
                {solved.length < k.steps.length && <p className="mt-2 text-[12.5px] text-[var(--muted)]">{k.steps.length - solved.length} sheet{k.steps.length - solved.length > 1 ? "s" : ""} still open. Unsolved sheets cost points.</p>}
              </div>
            ) : <ProblemWorkspace key={tab} id={tab} onSheet={setSheet} onBack={() => setTab("decision")} backLabel="Your call" onSolved={() => setTick((t) => t + 1)} />}
          </div>
        </main>
      </div>
    </div>
  );
}
