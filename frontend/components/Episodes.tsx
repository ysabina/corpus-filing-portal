"use client";

// Episodes: each career is a season of short office stories. Watch it as a scene with characters,
// or read it as a script. Choices move your standing with the boss and four traits. Every episode
// ends with a graded task, and the next episode unlocks once that task is solved.

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Avatar from "@/components/Avatar";
import type { CareerSpec, Character } from "@/lib/careers";
import { careerEp, eapi, finishWatch, standing, status, type Beat, type Cast, type Episode, type Option, type Season as SeasonT } from "@/lib/episodes";
import { hush, speak } from "@/lib/voice";

const TRAIT_LABEL: Record<string, string> = { judgement: "Judgement", nerve: "Nerve", rapport: "Rapport", rigour: "Rigour" };

export default function Season({ career, name, rank, solved, onTask }: {
  career: CareerSpec; name: string; rank: number; solved: Set<string>; onTask: (t: Episode["task"]) => void;
}) {
  const [season, setSeason] = useState<SeasonT | null>(null);
  const [err, setErr] = useState(false);
  const [open, setOpen] = useState<Episode | null>(null);
  const [st, setSt] = useState(() => careerEp(career.id));
  useEffect(() => { setSeason(null); setErr(false); eapi.season(career.id).then(setSeason).catch(() => setErr(true)); setSt(careerEp(career.id)); }, [career.id]);
  const stats = useMemo(() => (season ? status(season.episodes, st, solved) : []), [season, st, solved]);

  if (err) return <p className="text-[14px] text-[var(--muted)]">Episodes did not load. Check that the API is running.</p>;
  if (!season) return <p className="text-[14px] text-[var(--muted)]">Loading the season…</p>;
  const done = stats.filter((s) => s.done).length;

  return (
    <div className="rise">
      <div className="grid gap-6 lg:grid-cols-[1fr_16rem]">
        <div>
          <p className="text-[13px] text-[var(--muted)]">Season 1 of your {career.title.split(" (")[0].toLowerCase()} career. <span className="num">{done}/{season.episodes.length}</span> episodes complete.</p>
          <ol className="mt-3 grid gap-4 sm:grid-cols-2">
            {season.episodes.map((e, i) => {
              const s = stats[i];
              return (
                <li key={e.id} className={`ep-card overflow-hidden rounded-md border border-[var(--line)] ${s.locked ? "opacity-60" : ""}`}>
                  <figure className="relative m-0 aspect-[16/8] overflow-hidden bg-[var(--hover)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {(e.cover || e.image) && <img src={e.cover || e.image} alt="" loading="lazy" className={`h-full w-full object-cover ${s.locked ? "grayscale" : ""}`} />}
                    <figcaption className="absolute left-2 top-2 rounded-sm bg-black/60 px-1.5 py-px text-[11px] font-semibold text-white">Episode {e.n}</figcaption>
                    {e.event && <span className="absolute right-2 top-2 rounded-sm bg-[var(--term-amber)] px-1.5 py-px text-[10.5px] font-bold text-black">Based on real events</span>}
                  </figure>
                  <div className="p-3.5">
                    <h3 className="text-[15.5px] font-semibold leading-snug">{e.title}</h3>
                    <p className="mt-1 text-[13px] leading-relaxed text-[var(--ink-2)]">{e.tagline}</p>
                    {e.event && <p className="mt-1 text-[12px] text-[var(--muted)]">{e.event.label}, {e.event.date}</p>}
                    <div className="mt-3 flex items-center gap-3">
                      {s.locked
                        ? <span className="text-[12.5px] text-[var(--muted)]">Locked. Finish episode {e.n - 1} and its task first.</span>
                        : <button onClick={() => setOpen(e)} className="h-8 rounded-md bg-[var(--accent)] px-3 text-[13px] font-semibold text-[var(--surface)] hover:bg-[var(--accent-ink)]">{s.watched ? "Play again" : "Play episode"}</button>}
                      {!s.locked && s.watched && !s.done && <button onClick={() => onTask(e.task)} className="text-[13px] text-[var(--accent-ink)] underline-offset-2 hover:underline">Do the task</button>}
                      {s.done && <span className="ml-auto text-[12px] font-semibold text-[var(--pos)]">Complete</span>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
        <Standing st={st} traits={season.traits} />
      </div>
      <p className="mt-6 text-[12px] text-[var(--muted)]">{season.notice} Educational only, not investment advice.</p>
      {open && typeof document !== "undefined" && createPortal(<Player ep={open} career={career} name={name} rank={rank}
        onClose={() => { hush(); setOpen(null); setSt(careerEp(career.id)); }}
        onFinish={(picks) => setSt(finishWatch(career.id, open, picks))}
        onTask={() => { hush(); const t = open.task; setOpen(null); onTask(t); }} />, document.body)}
    </div>
  );
}

function Standing({ st, traits }: { st: { boss: number; traits: Record<string, number> }; traits: string[] }) {
  const pct = Math.max(4, Math.min(100, 50 + st.boss * 5));
  return (
    <aside className="h-fit rounded-md border border-[var(--line)] p-4" aria-label="Your standing">
      <h3 className="text-[13.5px] font-semibold">Standing with the boss</h3>
      <p className="mt-1 flex items-baseline justify-between text-[13px]"><span>{standing(st.boss)}</span><span className="num text-[var(--muted)]">{st.boss >= 0 ? "+" : ""}{st.boss}</span></p>
      <span className="meter mt-1 block"><i style={{ width: `${pct}%` }} /></span>
      <h3 className="mt-4 text-[13.5px] font-semibold">Traits</h3>
      <ul className="mt-1.5 space-y-2">
        {traits.map((t) => {
          const v = st.traits[t] ?? 0;
          return (
            <li key={t}>
              <span className="flex justify-between text-[12.5px]"><span>{TRAIT_LABEL[t] ?? t}</span><span className="num text-[var(--muted)]">{v >= 0 ? "+" : ""}{v}</span></span>
              <span className="meter mt-0.5 block"><i style={{ width: `${Math.max(4, Math.min(100, 50 + v * 6))}%`, background: v < 0 ? "var(--term-amber)" : undefined }} /></span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[11.5px] leading-relaxed text-[var(--muted)]">Choices count the first time you play an episode.</p>
    </aside>
  );
}

type Mode = "intro" | "watch" | "read" | "end";

function Player({ ep, career, name, rank, onClose, onFinish, onTask }: {
  ep: Episode; career: CareerSpec; name: string; rank: number; onClose: () => void; onFinish: (picks: Record<number, number>) => void; onTask: () => void;
}) {
  const [mode, setMode] = useState<Mode>("intro");
  const [watch, setWatch] = useState(true);
  const [i, setI] = useState(0);
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [voice, setVoice] = useState(false);
  const [typed, setTyped] = useState(0);
  const fill = (t: string) => t.replaceAll("{name}", name || "there");
  const beat: Beat | undefined = ep.beats[i];
  const cast = (id: string) => ep.cast.find((c) => c.id === id);
  const me: Character = career.character;
  const isLine = !!beat && "who" in beat;
  const text = beat && "who" in beat ? fill(beat.text) : "";
  const picked = beat && "choice" in beat ? picks[i] : undefined;
  // first time someone speaks, introduce them with a profile card
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const speaker = beat && "who" in beat ? cast(beat.who) : undefined;
  const profile = mode === "watch" && speaker && !seen.has(speaker.id) ? speaker : null;

  // typewriter for spoken lines in watch mode
  useEffect(() => {
    if (mode !== "watch" || !isLine || profile) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setTyped(text.length); return; }
    setTyped(0);
    const t = setInterval(() => setTyped((n) => { if (n >= text.length) { clearInterval(t); return n; } return n + 2; }), 22);
    return () => clearInterval(t);
  }, [i, mode, isLine, text, profile]);
  useEffect(() => { if (voice && mode === "watch" && beat && "who" in beat) speak(text, cast(beat.who)?.name ?? ""); }, [i, voice, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const o = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { hush(); document.body.style.overflow = o; }; }, []);

  const next = () => {
    if (profile) { setSeen((x) => new Set(x).add(profile.id)); return; }
    if (mode === "watch" && isLine && typed < text.length) { setTyped(text.length); return; }
    if (beat && "choice" in beat && picked === undefined) return;
    if (i + 1 >= ep.beats.length) { onFinish(picks); setMode("end"); hush(); return; }
    setI(i + 1);
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if ((mode === "watch" || mode === "read") && (e.key === "Enter" || e.key === " ") && (profile || !(e.target as HTMLElement)?.closest?.("button"))) { e.preventDefault(); next(); }
    };
    window.addEventListener("keydown", on); return () => window.removeEventListener("keydown", on);
  });

  const choose = (oi: number) => { if (picked === undefined) setPicks((p) => ({ ...p, [i]: oi })); };
  const totals = useMemo(() => {
    let boss = 0; const tr: Record<string, number> = {};
    for (const [bi, oi] of Object.entries(picks)) { const b = ep.beats[Number(bi)]; if (b && "choice" in b) { const o = b.choice.options[oi]; boss += o.boss; for (const [k, v] of Object.entries(o.traits)) tr[k] = (tr[k] ?? 0) + v; } }
    return { boss, tr };
  }, [picks, ep.beats]);

  return (
    <div role="dialog" aria-modal="true" aria-label={`Episode ${ep.n}: ${ep.title}`} className="ep-player fixed inset-0 z-[100] flex flex-col bg-[#0d1b22] text-white">
      {/* top bar */}
      <div className="relative z-10 flex items-center gap-4 px-5 py-3 text-[13px]">
        <span className="text-white/60">Episode {ep.n}</span>
        <span className="font-semibold">{ep.title}</span>
        {(mode === "watch" || mode === "read") && <span className="num text-white/50">{Math.min(i + 1, ep.beats.length)}/{ep.beats.length}</span>}
        {mode === "watch" && <button onClick={() => { setVoice((v) => !v); hush(); }} aria-pressed={voice} className="ml-auto text-white/70 hover:text-white">{voice ? "Voice on" : "Voice off"}</button>}
        <button onClick={onClose} className={`${mode === "watch" ? "" : "ml-auto"} text-white/70 hover:text-white`}>Close</button>
      </div>

      {mode === "intro" && (ep.cover || ep.image) && (<>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={ep.cover || ep.image} alt="" className="scene-img pointer-events-none absolute inset-0 h-full w-full object-cover opacity-45" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0d1b22] via-[#0d1b22]/85 to-[#0d1b22]/30" />
      </>)}
      {mode === "intro" && (
        <div className="ep-fade relative mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center overflow-auto px-6 pb-10">
          <p className="text-[13px] text-[var(--term-cyan)]">{career.title}</p>
          <h2 className="mt-1 text-[34px] font-bold leading-tight tracking-[-0.02em]">{ep.title}</h2>
          <p className="mt-2 text-[16px] text-white/80">{ep.tagline}</p>
          {ep.event && (
            <section aria-label="The real event" className="mt-6 rounded-md border border-white/15 bg-white/5 p-4">
              <p className="text-[12px] font-bold text-[var(--term-amber)]">Based on real events: {ep.event.label}, {ep.event.date}</p>
              <ul className="mt-2 space-y-1.5 text-[14px] leading-relaxed text-white/90">{ep.event.facts.map((f) => <li key={f}>{f}</li>)}</ul>
              <p className="mt-3 text-[12px] text-white/60">Sources: {ep.event.sources.map((s, k) => <span key={s.url}>{k > 0 && "; "}<a href={s.url} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2 hover:text-white">{s.name}</a></span>)}</p>
            </section>
          )}
          <p className="mt-4 text-[12.5px] text-white/60"><span className="mr-1 rounded-sm bg-[var(--term-amber)] px-1 py-px text-[10.5px] font-bold text-black">FICTIONAL</span>The office, the people and every number in this episode are made up.</p>
          <fieldset className="mt-6">
            <legend className="text-[13px] text-white/70">How do you want to see it?</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {([[true, "Watch the episode", "Scenes, characters and animation"], [false, "Read the script", "Quicker, text only"]] as const).map(([w, l, d]) => (
                <label key={l} className={`cursor-pointer rounded-md border px-3 py-2 text-[13.5px] ${watch === w ? "border-[var(--term-cyan)] bg-white/10" : "border-white/20 hover:bg-white/5"}`}>
                  <input type="radio" name="mode" className="sr-only" checked={watch === w} onChange={() => setWatch(w)} />
                  <span className="block font-semibold">{l}</span><span className="block text-[12px] text-white/60">{d}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mt-6"><button onClick={() => setMode(watch ? "watch" : "read")} className="h-10 rounded-md bg-[var(--term-cyan)] px-5 text-[14px] font-semibold text-black">Start episode</button></div>
        </div>
      )}

      {mode === "watch" && beat && (
        <Stage ep={ep} beat={beat} i={i} name={name} me={me} rank={rank} text={text} typed={typed} picked={picked}
          profile={profile} onDismissProfile={() => { setSeen((x) => new Set(x).add(profile!.id)); }}
          onNext={next} onPick={choose} fill={fill} cast={cast} />
      )}

      {mode === "read" && (
        <div className="mx-auto w-full max-w-2xl flex-1 overflow-auto px-6 pb-10">
          <ol className="space-y-4">
            {ep.beats.slice(0, i + 1).map((b, k) => (
              <li key={k} className="ep-fade">
                {"who" in b
                  ? <p className="text-[15px] leading-relaxed"><span className="font-semibold text-[var(--term-cyan)]">{cast(b.who)?.name}: </span>{fill(b.text)}</p>
                  : <Choice prompt={fill(b.choice.prompt)} options={b.choice.options} picked={picks[k]} onPick={(oi) => { if (k === i) choose(oi); }} fill={fill} onNext={next} inline={k !== i} />}
              </li>
            ))}
          </ol>
          {beat && "who" in beat && <button onClick={next} className="mt-5 h-9 rounded-md bg-[var(--term-cyan)] px-4 text-[13.5px] font-semibold text-black">{i + 1 >= ep.beats.length ? "Finish" : "Continue"}</button>}
        </div>
      )}

      {mode === "end" && (
        <div className="ep-fade mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center overflow-auto px-6 pb-10">
          <p className="text-[13px] text-[var(--term-cyan)]">End of episode {ep.n}</p>
          <h2 className="mt-1 text-[28px] font-bold">{ep.title}</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            <Chip v={totals.boss} label="with the boss" />
            {Object.entries(totals.tr).map(([k, v]) => <Chip key={k} v={v} label={TRAIT_LABEL[k] ?? k} />)}
          </div>
          <section className="mt-6 rounded-md border border-white/15 bg-white/5 p-4" aria-label="Your task">
            <p className="text-[12px] font-bold text-[var(--term-amber)]">Your task to unlock the next episode</p>
            <p className="mt-1.5 text-[15px] leading-relaxed">{ep.task.brief}</p>
            <div className="mt-4 flex gap-3">
              <button onClick={onTask} className="h-10 rounded-md bg-[var(--term-cyan)] px-5 text-[14px] font-semibold text-black">Start the task</button>
              <button onClick={onClose} className="h-10 rounded-md border border-white/25 px-4 text-[14px] text-white/80 hover:bg-white/10">Later</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function Stage({ ep, beat, i, name, me, rank, text, typed, picked, profile, onDismissProfile, onNext, onPick, fill, cast }: {
  ep: Episode; beat: Beat; i: number; name: string; me: Character; rank: number; text: string; typed: number; picked?: number;
  profile: Cast | null; onDismissProfile: () => void; onNext: () => void; onPick: (k: number) => void; fill: (t: string) => string; cast: (id: string) => Cast | undefined;
}) {
  const line = "who" in beat;
  const who = line ? cast(beat.who) : undefined;
  // the boss stands on the right, everyone else on the left, you on the left during choices
  const right = !!who && (who.id === "boss" || (ep.cast.length > 2 && ep.cast.indexOf(who) % 2 === 1));
  const art = line ? who?.art : "you";
  const label = line ? who?.name ?? "" : name || "You";
  const sub = line ? who?.role ?? "" : "You";
  const opt = !line && picked !== undefined ? beat.choice.options[picked] : null;
  return (
    <div className="ep-stage relative min-h-0 flex-1 overflow-hidden" onClick={(e) => { if (!(e.target as HTMLElement).closest("button")) onNext(); }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {ep.image && <img src={ep.image} alt="" className="scene-img absolute inset-0 h-full w-full object-cover" />}
      <div className="absolute inset-0 bg-[#0d1b22]/25" />

      {/* the one person speaking, floating in */}
      {art ? (
        <div key={(line ? beat.who : "you") + (profile ? "-p" : "")} className={`fl-wrap ${right ? "is-right" : "is-left"} ${profile ? "is-dim" : ""}`}>
          <div className={`fl-float ${line && typed < text.length ? "is-talk" : ""}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/villagers/${art}.webp`} alt={label} draggable={false} className="fl-img" />
          </div>
        </div>
      ) : (
        <div className={`fl-wrap ${right ? "is-right" : "is-left"}`}><div className="fl-float"><Avatar ch={line ? who!.look : me} rank={rank} size={220} title={label} /></div></div>
      )}

      {/* speech bubble or choice */}
      {!profile && (
        <div key={i} className={`bub-wrap ${right ? "is-left" : "is-right"}`} onClick={(e) => e.stopPropagation()}>
          <p className={`bub-name ${right ? "ml-auto" : ""}`}><b>{label}</b><span>{sub}</span></p>
          {line ? (
            <button type="button" onClick={onNext} className={`bub ${right ? "tail-r" : "tail-l"} w-full text-left`} aria-live="polite">
              <span>{text.slice(0, typed)}</span><span className="sr-only">{text.slice(typed)}</span>
              <span className="mt-2 block text-right text-[11.5px] font-normal text-[#2c5d66]/60">{typed < text.length ? "Click to skip" : "Click, Space or Enter"}</span>
            </button>
          ) : (
            <div>
              <div className="bub tail-l thought">{fill(beat.choice.prompt)}</div>
              <div className="mt-3 grid gap-2">
                {beat.choice.options.map((op, k) => (
                  <button key={op.label} onClick={() => onPick(k)} disabled={picked !== undefined}
                    className={`pill ${picked === k ? "is-picked" : picked !== undefined ? "is-off" : ""}`}>
                    <span>{op.label}</span><span aria-hidden className="pill-arrow">&#9656;</span>
                  </button>
                ))}
              </div>
              {opt && (
                <div className="ep-fade mt-3 rounded-2xl bg-[#0d1b22]/85 p-3.5 text-white shadow-xl backdrop-blur">
                  <p className="text-[14.5px] leading-relaxed">{fill(opt.reply)}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5"><Chip v={opt.boss} label="with the boss" />{Object.entries(opt.traits).map(([k, v]) => <Chip key={k} v={v} label={TRAIT_LABEL[k] ?? k} />)}</div>
                  <button onClick={onNext} className="pill mt-3 !w-auto px-5">Continue<span aria-hidden className="pill-arrow">&#9656;</span></button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {profile && <Profile c={profile} right={right} onDone={onDismissProfile} />}
    </div>
  );
}

function Profile({ c, right, onDone }: { c: Cast; right: boolean; onDone: () => void }) {
  const rows: [string, string | undefined][] = [["About", c.bio?.about], ["Cares about", c.bio?.cares], ["Style", c.bio?.style], ["Known for", c.bio?.strength]];
  return (
    <section aria-label={`Meet ${c.name}`} onClick={(e) => e.stopPropagation()}
      className={`prof ep-fade absolute top-1/2 w-[min(25rem,calc(100%-2rem))] -translate-y-1/2 rounded-2xl bg-white p-5 text-[#173a40] shadow-2xl ${right ? "left-[6%]" : "right-[6%]"}`}>
      <p className="text-[11.5px] font-bold tracking-[0.08em] text-[#2f8a8f]">NEW CHARACTER</p>
      <h3 className="mt-1 text-[24px] font-bold leading-tight">{c.name}</h3>
      <p className="text-[14px] text-[#173a40]/70">{c.role}</p>
      <dl className="mt-3 space-y-2 text-[14px] leading-snug">
        {rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-[11.5px] font-semibold text-[#2f8a8f]">{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <p className="mt-3 text-[11px] text-[#173a40]/55"><span className="mr-1 rounded-sm bg-[var(--term-amber)] px-1 py-px text-[10px] font-bold text-black">FICTIONAL</span>A made-up person.</p>
      <button onClick={onDone} autoFocus className="pill mt-4 !w-auto px-5">Continue<span aria-hidden className="pill-arrow">&#9656;</span></button>
    </section>
  );
}

function Choice({ prompt, options, picked, onPick, fill, onNext, inline }: { prompt: string; options: Option[]; picked?: number; onPick: (i: number) => void; fill: (t: string) => string; onNext: () => void; inline?: boolean }) {
  const o = picked !== undefined ? options[picked] : null;
  return (
    <div onClick={(e) => e.stopPropagation()}>
      <p className="text-[15.5px] font-semibold">{prompt}</p>
      <div className="mt-3 grid gap-2">
        {options.map((op, k) => (
          <button key={op.label} onClick={() => onPick(k)} disabled={picked !== undefined}
            className={`rounded-md border px-3 py-2 text-left text-[14px] ${picked === k ? "border-[var(--term-cyan)] bg-white/10" : picked !== undefined ? "border-white/10 text-white/40" : "border-white/25 hover:border-[var(--term-cyan)] hover:bg-white/5"}`}>
            {op.label}
          </button>
        ))}
      </div>
      {o && (
        <div className="ep-fade mt-3">
          <p className="text-[14px] leading-relaxed text-white/90">{fill(o.reply)}</p>
          <div className="mt-2 flex flex-wrap gap-1.5"><Chip v={o.boss} label="with the boss" />{Object.entries(o.traits).map(([k, v]) => <Chip key={k} v={v} label={TRAIT_LABEL[k] ?? k} />)}</div>
          {!inline && <button onClick={onNext} className="mt-3 h-9 rounded-md bg-[var(--term-cyan)] px-4 text-[13.5px] font-semibold text-black">Continue</button>}
        </div>
      )}
    </div>
  );
}

function Chip({ v, label }: { v: number; label: string }) {
  if (!v) return null;
  return <span className={`ep-chip rounded px-2 py-0.5 text-[12px] font-semibold ${v > 0 ? "bg-[var(--pos)]/25 text-[#9be3c2]" : "bg-[var(--term-amber)]/25 text-[#ffd48a]"}`}><span className="num">{v > 0 ? "+" : ""}{v}</span> {label}</span>;
}
