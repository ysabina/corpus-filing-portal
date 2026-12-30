"use client";

// Episodes: each career is a season of short office stories, played as a team chat. Choices move your standing with the boss and four traits. Every episode
// ends with a graded task, and the next episode unlocks once that task is solved.

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CareerSpec, Character } from "@/lib/careers";
import { careerEp, eapi, finishWatch, standing, status, type Cast, type Episode, type Season as SeasonT } from "@/lib/episodes";
import { hush } from "@/lib/voice";
import { credit, creditUrl } from "@/lib/photos";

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
                    {(e.cover || e.image) && <img src={e.image || e.cover} alt="" loading="lazy" className={`h-full w-full object-cover ${s.locked ? "grayscale" : ""}`} />}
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

type Mode = "intro" | "chat" | "end";

// initials and a stable pastel tint per person, like a Teams avatar
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const TINTS = ["#cfe8e4", "#d6e4f5", "#e3dcf2", "#f5e1d3", "#dbeed3", "#f2d9e2"];
const tint = (id: string) => TINTS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
function Initials({ name, id, size = 32 }: { name: string; id: string; size?: number }) {
  return <span aria-hidden className="grid shrink-0 place-items-center rounded-full text-[12px] font-semibold text-[#1f3a40]" style={{ width: size, height: size, background: tint(id) }}>{initials(name)}</span>;
}
const clock = (k: number) => { const m = 8 * 60 + 41 + k * 2; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };

function Player({ ep, career, name, onClose, onFinish, onTask }: {
  ep: Episode; career: CareerSpec; name: string; rank: number; onClose: () => void; onFinish: (picks: Record<number, number>) => void; onTask: () => void;
}) {
  const [mode, setMode] = useState<Mode>("intro");
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [person, setPerson] = useState<Cast | null>(null);
  const fill = (t: string) => (name ? t.replaceAll("{name}", name) : t.replace(/^\{name\},?\s*(.)/, (_m, c: string) => c.toUpperCase()).replaceAll("{name}", "you"));
  const cast = (id: string) => ep.cast.find((c) => c.id === id);
  const me = name || "You";
  // show every message up to and including the next open choice
  const upTo = useMemo(() => {
    for (let k = 0; k < ep.beats.length; k++) { const b = ep.beats[k]; if ("choice" in b && picks[k] === undefined) return k; }
    return ep.beats.length - 1;
  }, [picks, ep.beats]);
  const open = ep.beats[upTo];
  const waiting = open && "choice" in open && picks[upTo] === undefined;
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [upTo, picks, mode]);
  useEffect(() => { const o = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { hush(); document.body.style.overflow = o; }; }, []);
  useEffect(() => { const on = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", on); return () => window.removeEventListener("keydown", on); });
  const boss = ep.cast.find((c) => c.id === "boss") ?? ep.cast[0];
  const finish = () => { onFinish(picks); setMode("end"); };
  const totals = useMemo(() => {
    let b = 0; const tr: Record<string, number> = {};
    for (const [bi, oi] of Object.entries(picks)) { const x = ep.beats[Number(bi)]; if (x && "choice" in x) { const o = x.choice.options[oi]; b += o.boss; for (const [k, v] of Object.entries(o.traits)) tr[k] = (tr[k] ?? 0) + v; } }
    return { boss: b, tr };
  }, [picks, ep.beats]);
  const channel = career.title.split(" (")[0];

  const msgs: React.ReactNode[] = [];
  let t = 0;
  for (let k = 0; k <= upTo; k++) {
    const b = ep.beats[k];
    if ("who" in b) {
      const c = cast(b.who);
      const prev = k > 0 ? ep.beats[k - 1] : null;
      const cont = prev && "who" in prev && prev.who === b.who;
      msgs.push(
        <li key={k} className={`flex gap-3 ${cont ? "-mt-2" : ""}`}>
          {cont ? <span className="w-8 shrink-0" /> : <button onClick={() => c && setPerson(c)} title={`About ${c?.name}`}><Initials name={c?.name ?? "?"} id={b.who} /></button>}
          <div className="min-w-0 max-w-[44rem] rounded-md bg-[var(--surface)] px-3 py-2 shadow-[0_1px_2px_rgba(0,0,0,.06)]">
            {!cont && <p className="text-[12px]"><b className="font-semibold">{c?.name}</b> <span className="text-[var(--muted)]">{c?.role} · {clock(t)}</span></p>}
            <p className="text-[14px] leading-relaxed">{fill(b.text)}</p>
          </div>
        </li>);
      t++;
    } else if (picks[k] !== undefined) {
      const o = b.choice.options[picks[k]];
      msgs.push(
        <li key={`${k}me`} className="flex justify-end">
          <div className="max-w-[40rem] rounded-md bg-[var(--accent-soft)] px-3 py-2">
            <p className="text-right text-[12px] text-[var(--muted)]">{clock(t)}</p>
            <p className="text-[14px] leading-relaxed">{o.label}</p>
          </div>
        </li>);
      t++;
      msgs.push(
        <li key={`${k}re`} className="flex gap-3">
          <Initials name={boss?.name ?? "?"} id={boss?.id ?? "boss"} />
          <div className="min-w-0 max-w-[44rem] rounded-md bg-[var(--surface)] px-3 py-2 shadow-[0_1px_2px_rgba(0,0,0,.06)]">
            <p className="text-[12px]"><b className="font-semibold">{boss?.name}</b> <span className="text-[var(--muted)]">{boss?.role} · {clock(t)}</span></p>
            <p className="text-[14px] leading-relaxed">{fill(o.reply)}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5"><Chip v={o.boss} label="with the boss" />{Object.entries(o.traits).map(([kk, v]) => <Chip key={kk} v={v} label={TRAIT_LABEL[kk] ?? kk} />)}</div>
          </div>
        </li>);
      t++;
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={`Episode ${ep.n}: ${ep.title}`} className="fixed inset-0 z-[100] flex flex-col bg-[var(--bg)] text-[var(--ink)]">
      <div className="flex items-center gap-3 border-b border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 text-[13px]">
        <span className="grid h-7 w-7 place-items-center rounded bg-[var(--accent)] text-[12px] font-bold text-[var(--surface)]">{initials(channel)}</span>
        <div className="min-w-0"><p className="truncate font-semibold">{channel} desk · {ep.title}</p><p className="text-[11.5px] text-[var(--muted)]">Episode {ep.n} · {ep.cast.length + 1} people · <span className="font-semibold text-[var(--watch)]">FICTIONAL</span></p></div>
        <button onClick={onClose} className="ml-auto h-8 rounded-md border border-[var(--line)] px-3 hover:bg-[var(--hover)]">Close</button>
      </div>

      {mode === "intro" && (
        <div className="mx-auto w-full max-w-2xl flex-1 overflow-auto px-6 py-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {ep.image && <figure className="m-0"><img src={ep.image} alt="" className="aspect-[16/7] w-full rounded-md object-cover" />{credit(ep.image) && <figcaption className="mt-1 text-[11px] text-[var(--muted)]"><a href={creditUrl(ep.image)} target="_blank" rel="noreferrer noopener" className="hover:underline">{credit(ep.image)}</a></figcaption>}</figure>}
          <p className="mt-5 text-[13px] text-[var(--muted)]">{career.title}</p>
          <h2 className="mt-0.5 text-[26px] font-semibold leading-tight">{ep.title}</h2>
          <p className="mt-1 text-[15px] text-[var(--ink-2)]">{ep.tagline}</p>
          {ep.event && (
            <section aria-label="The real event" className="mt-5 rounded-md border border-[var(--line)] bg-[var(--surface)] p-4">
              <p className="text-[12px] font-semibold text-[var(--watch)]">Based on real events: {ep.event.label}, {ep.event.date}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px] leading-relaxed">{ep.event.facts.map((f) => <li key={f}>{f}</li>)}</ul>
              <p className="mt-3 text-[12px] text-[var(--muted)]">Sources: {ep.event.sources.map((s, k) => <span key={s.url}>{k > 0 && "; "}<a href={s.url} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2">{s.name}</a></span>)}</p>
            </section>
          )}
          <p className="mt-4 text-[12.5px] text-[var(--muted)]">The office, the people and every number in this chat are made up. Your replies move your standing with the boss and four traits.</p>
          <button onClick={() => setMode("chat")} className="mt-5 h-10 rounded-md bg-[var(--accent)] px-5 text-[14px] font-semibold text-[var(--surface)]">Open the chat</button>
        </div>
      )}

      {mode !== "intro" && (
        <div className="flex min-h-0 flex-1">
          <aside className="hidden w-60 shrink-0 overflow-auto border-r border-[var(--line)] bg-[var(--surface)] p-3 md:block" aria-label="People in this chat">
            <p className="text-[11.5px] font-semibold text-[var(--muted)]">People</p>
            <ul className="mt-2 space-y-1">
              {ep.cast.map((c) => <li key={c.id}><button onClick={() => setPerson(person?.id === c.id ? null : c)} className={`flex w-full items-center gap-2 rounded px-1.5 py-1 text-left hover:bg-[var(--hover)] ${person?.id === c.id ? "bg-[var(--hover)]" : ""}`}><Initials name={c.name} id={c.id} size={28} /><span className="min-w-0"><span className="block truncate text-[13px] font-semibold">{c.name}</span><span className="block truncate text-[11.5px] text-[var(--muted)]">{c.role}</span></span></button></li>)}
              <li className="flex items-center gap-2 px-1.5 py-1"><Initials name={me} id="you" size={28} /><span className="text-[13px]">{me} <span className="text-[var(--muted)]">(you)</span></span></li>
            </ul>
            {person && <dl className="mt-3 space-y-2 border-t border-[var(--line)] pt-3 text-[12.5px] leading-snug">
              {([["About", person.bio?.about], ["Cares about", person.bio?.cares], ["Style", person.bio?.style], ["Known for", person.bio?.strength]] as const).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-[11px] font-semibold text-[var(--muted)]">{k}</dt><dd>{v}</dd></div>)}
            </dl>}
          </aside>
          <div className="flex min-w-0 flex-1 flex-col">
            <ol className="min-h-0 flex-1 space-y-4 overflow-auto px-4 py-5 md:px-8" aria-live="polite">
              {msgs}
              {mode === "end" && (
                <li className="mx-auto max-w-xl rounded-md border border-[var(--line)] bg-[var(--surface)] p-4">
                  <p className="text-[13px] font-semibold">End of episode {ep.n}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5"><Chip v={totals.boss} label="with the boss" />{Object.entries(totals.tr).map(([k, v]) => <Chip key={k} v={v} label={TRAIT_LABEL[k] ?? k} />)}</div>
                  <p className="mt-3 text-[12px] font-semibold text-[var(--watch)]">Your task to unlock the next episode</p>
                  <p className="mt-1 text-[14px] leading-relaxed">{ep.task.brief}</p>
                  <div className="mt-3 flex gap-2"><button onClick={onTask} className="h-9 rounded-md bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--surface)]">Start the task</button><button onClick={onClose} className="h-9 rounded-md border border-[var(--line)] px-4 text-[13.5px] hover:bg-[var(--hover)]">Later</button></div>
                </li>
              )}
              <div ref={end} />
            </ol>
            {mode === "chat" && (
              <div className="border-t border-[var(--line)] bg-[var(--surface)] px-4 py-3 md:px-8">
                {waiting && "choice" in open ? (<>
                  <p className="text-[12.5px] text-[var(--muted)]">{fill(open.choice.prompt)}</p>
                  <div className="mt-2 grid gap-1.5">
                    {open.choice.options.map((o, k) => <button key={o.label} onClick={() => setPicks((p) => ({ ...p, [upTo]: k }))} className="rounded-md border border-[var(--line)] px-3 py-2 text-left text-[13.5px] hover:border-[var(--accent)] hover:bg-[var(--hover)]">{o.label}</button>)}
                  </div>
                </>) : <div className="flex items-center gap-3"><p className="text-[12.5px] text-[var(--muted)]">That is the end of the thread.</p><button onClick={finish} className="ml-auto h-9 rounded-md bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--surface)]">Finish</button></div>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Chip({ v, label }: { v: number; label: string }) {
  if (!v) return null;
  return <span className={`rounded px-1.5 py-0.5 text-[11.5px] font-semibold ${v > 0 ? "bg-[var(--good)]/15 text-[var(--good)]" : "bg-[var(--watch)]/15 text-[var(--watch)]"}`}><span className="num">{v > 0 ? "+" : ""}{v}</span> {label}</span>;
}
