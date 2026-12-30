"use client";

// Three separate tabs for trader careers: calculation tasks (objectives with KPIs), theory, and market watch.
import { useEffect, useMemo, useState } from "react";
import Tex from "@/components/Tex";
import NewsPredict from "@/components/NewsPredict";
import { dapi, SIDE_LABEL, TIER_LABEL, type Objectives, type Side, type Watch } from "@/lib/desk";
import type { Progress } from "@/lib/problems";

const passedKpi = (p?: Progress) => !!(p?.solved && !p.revealed && p.kpi);
const mmss = (s?: number) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "");

function useObjectives(cid: string) {
  const [d, setD] = useState<Objectives | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { setD(null); dapi.objectives(cid).then(setD).catch((e) => setErr(e.message)); }, [cid]);
  return { d, err };
}

function SideFilter({ v, set }: { v: Side | "all"; set: (s: Side | "all") => void }) {
  return (
    <div role="radiogroup" aria-label="Side of the street" className="flex h-8 items-center rounded-md border border-[var(--line)] p-0.5 text-[12.5px]">
      {(["all", "sell", "buy"] as const).map((k) => (
        <button key={k} role="radio" aria-checked={v === k} onClick={() => set(k)}
          className={`h-full rounded px-2.5 transition-colors duration-150 ${v === k ? "bg-[var(--accent)] font-semibold text-[var(--surface)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>
          {k === "all" ? "All" : SIDE_LABEL[k]}</button>
      ))}
    </div>
  );
}
const Chip = ({ children, tone }: { children: React.ReactNode; tone?: string }) => (
  <span className="rounded-full border px-1.5 py-px text-[11px]" style={{ borderColor: tone ?? "var(--line-strong)", color: tone ?? "var(--ink-2)" }}>{children}</span>
);
const SIDE_TONE: Record<string, string> = { sell: "var(--input-blue)", buy: "var(--term-amber)", both: "var(--muted)", corp: "var(--muted)" };

export function Objectives({ cid, prog, onOpen, onStudy }: { cid: string; prog: Record<string, Progress>; onOpen: (pid: string, minutes: number) => void; onStudy: (sid: string) => void }) {
  const { d, err } = useObjectives(cid);
  const [side, setSide] = useState<Side | "all">("all");
  if (err) return <p className="text-[14px] text-[var(--neg)]">Objectives did not load: {err}</p>;
  if (!d) return <p className="text-[14px] text-[var(--muted)]">Loading objectives.</p>;
  const objs = d.objectives.filter((o) => side === "all" || o.side === side || o.side === "both");
  const mastered = d.objectives.filter((o) => o.cases.filter((c) => passedKpi(prog[c])).length >= d.mastery).length;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div>
          <p className="max-w-2xl text-[14px] leading-relaxed text-[var(--ink-2)]">Each objective is a skill. You master it by passing <b>{d.mastery} different cases</b> against the KPIs: another pair, another ratio, another window or another side of the trade. One lucky solve is not mastery.</p>
          <p className="mt-2 text-[13px] text-[var(--muted)]"><span className="num font-semibold text-[var(--ink)]">{mastered}</span> of {d.objectives.length} objectives mastered.</p>
          <div className="mt-3 flex flex-wrap gap-3 text-[12.5px] text-[var(--muted)]">
            <span><Chip tone={SIDE_TONE.sell}>Sell side</Chip> {d.sides.sell}</span>
          </div>
          <div className="mt-1 flex flex-wrap gap-3 text-[12.5px] text-[var(--muted)]"><span><Chip tone={SIDE_TONE.buy}>Buy side</Chip> {d.sides.buy}</span></div>
        </div>
        <div className="rounded-md border border-[var(--line)] bg-[var(--surface)] p-3 text-[12.5px]">
          <h3 className="font-semibold">Pass standard for a case</h3>
          <ul className="mt-1.5 space-y-1">{d.kpis.map((k) => <li key={k.id} className="flex gap-2"><span className="w-24 shrink-0 text-[var(--muted)]">{k.label}</span><span>{k.threshold}</span></li>)}</ul>
          <h3 className="mt-3 font-semibold">Case studies also need</h3>
          <ul className="mt-1.5 space-y-1">{d.study_kpis.map((k) => <li key={k.id} className="flex gap-2"><span className="w-24 shrink-0 text-[var(--muted)]">{k.label}</span><span>{k.threshold}</span></li>)}</ul>
        </div>
      </div>
      <div className="flex items-center justify-between"><h3 className="display text-[22px]">Calculation tasks by objective</h3><SideFilter v={side} set={setSide} /></div>
      <ul className="space-y-4">
        {objs.map((o) => {
          const n = o.cases.filter((c) => passedKpi(prog[c])).length;
          return (
            <li key={o.id} className="rounded-md border border-[var(--line)] bg-[var(--surface)]">
              <div className="flex flex-wrap items-start gap-3 border-b border-[var(--line)] px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5"><Chip tone={SIDE_TONE[o.side]}>{SIDE_LABEL[o.side]}</Chip><Chip>{TIER_LABEL[o.tier]}</Chip><Chip>{o.minutes} min a case</Chip></div>
                  <h4 className="mt-1 text-[15px] font-semibold">{o.title}</h4>
                  <p className="text-[13px] text-[var(--muted)]">{o.why}</p>
                </div>
                <div className="text-right">
                  <div className="flex justify-end gap-1" aria-label={`${n} of ${d.mastery} passes`}>{Array.from({ length: d.mastery }, (_, i) => <span key={i} className={`h-2.5 w-6 rounded-sm ${i < n ? "bg-[var(--good)]" : "bg-[var(--line)]"}`} />)}</div>
                  <p className={`mt-1 text-[12px] ${n >= d.mastery ? "font-semibold text-[var(--good)]" : "text-[var(--muted)]"}`}>{n >= d.mastery ? "Mastered" : `${n} of ${d.mastery} passes`}</p>
                </div>
              </div>
              <ul className="divide-y divide-[var(--line)]">
                {o.cases.map((c, i) => {
                  const p = prog[c]; const ok = passedKpi(p);
                  const why = p?.solved && !ok ? (p.revealed ? "solution revealed" : "solved outside the KPI (time or hints)") : "";
                  return (
                    <li key={c} className="flex items-center gap-3 px-4 py-2 text-[13.5px]">
                      <span className="num w-5 text-[var(--muted)]">{i + 1}</span>
                      <span className={`w-20 shrink-0 text-[12px] ${ok ? "font-semibold text-[var(--good)]" : p?.solved ? "text-[var(--watch)]" : "text-[var(--muted)]"}`}>{ok ? "Passed" : p?.solved ? "Retry" : "Not started"}</span>
                      <span className="min-w-0 flex-1 truncate" title={why || undefined}>{o.case_titles[c] ?? c}{why && <span className="text-[12px] text-[var(--muted)]"> · {why}</span>}</span>
                      {p?.bestSecs && <span className="num text-[12px] text-[var(--muted)]" title="Best time">{mmss(p.bestSecs)}</span>}
                      <button onClick={() => onOpen(c, o.minutes)} className="h-7 rounded-md border border-[var(--line-strong)] px-2.5 text-[12.5px] hover:border-[var(--accent)]">{ok ? "Repeat" : "Open"}</button>
                    </li>
                  );
                })}
              </ul>
              {o.study && <div className="flex items-center gap-3 border-t border-[var(--line)] bg-[var(--bg)] px-4 py-2 text-[13px]">
                <span className="text-[var(--muted)]">End-to-end case</span><span className="flex-1 truncate">{o.study_title}</span>
                <button onClick={() => onStudy(o.study!)} className="h-7 rounded-md bg-[var(--accent)] px-2.5 text-[12.5px] font-semibold text-[var(--surface)]">Run it on the desk</button></div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Theory({ cid }: { cid: string }) {
  const { d, err } = useObjectives(cid);
  if (err) return <p className="text-[14px] text-[var(--neg)]">Theory did not load: {err}</p>;
  if (!d) return <p className="text-[14px] text-[var(--muted)]">Loading theory.</p>;
  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-[14px] text-[var(--ink-2)]">The ideas behind each objective, kept apart from the calculation tasks. Read the module, then prove it in the cases.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        {d.objectives.filter((o) => o.theory).map((o) => (
          <article key={o.id} className="rounded-md border border-[var(--line)] bg-[var(--surface)] p-4">
            <div className="flex items-center gap-1.5"><Chip tone={SIDE_TONE[o.side]}>{SIDE_LABEL[o.side]}</Chip></div>
            <h3 className="mt-1 text-[15px] font-semibold">{o.title}</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[13.5px] leading-relaxed">{o.theory!.points.map((p) => <li key={p}>{p}</li>)}</ul>
            <div className="mt-3 space-y-2 rounded-md bg-[var(--bg)] p-3">{o.theory!.formulas.map((f) => (
              <div key={f.name}><div className="text-[11.5px] font-semibold text-[var(--muted)]">{f.name}</div><div className="overflow-x-auto text-[13px]"><Tex tex={f.tex} plain={f.tex} display /></div>{f.where && <p className="mt-0.5 text-[12px] leading-snug text-[var(--muted)]">{f.where}</p>}</div>))}</div>
            <p className="mt-3 text-[12px] font-semibold text-[var(--bad)]">Common mistakes</p>
            <ul className="mt-0.5 space-y-0.5 text-[13px] text-[var(--ink-2)]">{o.theory!.mistakes.map((m) => <li key={m}>{m}</li>)}</ul>
            {o.theory!.read.length > 0 && <p className="mt-3 text-[12.5px]">Read: {o.theory!.read.map((r, i) => <span key={r.url}>{i > 0 && ", "}<a href={r.url} target="_blank" rel="noopener noreferrer" className="text-[var(--accent-ink)] underline underline-offset-2">{r.name}</a></span>)}</p>}
          </article>
        ))}
      </div>
    </div>
  );
}

export function MarketWatch({ cid }: { cid: string }) {
  const [d, setD] = useState<Watch | null>(null);
  const [err, setErr] = useState("");
  const [only, setOnly] = useState<number | null>(null);
  useEffect(() => { setD(null); dapi.watch(cid).then(setD).catch((e) => setErr(e.message)); }, [cid]);
  const heads = useMemo(() => (d?.headlines ?? []).filter((h) => only === null || h.watch.includes(only)), [d, only]);
  if (err) return <p className="text-[14px] text-[var(--neg)]">Market watch did not load: {err}</p>;
  if (!d) return <p className="text-[14px] text-[var(--muted)]">Loading market watch.</p>;
  if (!d.playbook.length) return <p className="text-[14px] text-[var(--muted)]">No market watch for this career yet.</p>;
  type H = Watch["headlines"][number] & { summary?: string; date?: string; provider?: string };
  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
      <div className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-2">
          {(["sell", "buy"] as const).map((s) => <p key={s} className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-[13px]"><Chip tone={SIDE_TONE[s]}>{SIDE_LABEL[s]}</Chip> <span className="text-[var(--ink-2)]">{d.lens[s]}</span></p>)}
        </div>
        <h3 className="display text-[22px]">What to watch, and how to digest it</h3>
        {d.playbook.map((w, i) => (
          <article key={w.event} className={`rounded-md border bg-[var(--surface)] p-4 transition-colors duration-150 ${only === i ? "border-[var(--accent)]" : "border-[var(--line)]"}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2"><h4 className="text-[15px] font-semibold">{w.event}</h4>
              <a href={w.calendar.url} target="_blank" rel="noopener noreferrer" className="text-[12.5px] text-[var(--accent-ink)] underline underline-offset-2">{w.calendar.name}</a></div>
            <p className="mt-1 text-[13.5px] text-[var(--ink-2)]">{w.why}</p>
            <ol className="mt-2 space-y-1 text-[13.5px]">{w.digest.map((x, k) => <li key={x} className="flex gap-2"><span className="num w-4 text-[var(--muted)]">{k + 1}</span>{x}</li>)}</ol>
            <p className="mt-2 text-[12.5px]"><span className="text-[var(--muted)]">Compute: </span>{w.metric}</p>
          </article>
        ))}
        <p className="text-[12px] text-[var(--muted)]">Event dates are not copied here; each calendar links to the official source.</p>
      </div>
      <aside className="xl:sticky xl:top-0 xl:self-start">
        <div className="flex items-baseline justify-between"><h3 className="text-[14px] font-semibold">Today&apos;s headlines</h3>
          {only !== null && <button onClick={() => setOnly(null)} className="text-[12px] text-[var(--muted)] hover:text-[var(--ink)]">Show all</button>}</div>
        <div className="mt-2 flex flex-wrap gap-1">{d.playbook.map((w, i) => (
          <button key={w.event} onClick={() => setOnly(only === i ? null : i)} aria-pressed={only === i}
            className={`rounded-full border px-2 py-0.5 text-[11.5px] ${only === i ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--line)]"}`}>{w.event.split(" (")[0]} <span className="num text-[var(--muted)]">{d.headlines.filter((h) => h.watch.includes(i)).length}</span></button>))}</div>
        <ul className="mt-3 divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {heads.length === 0 && <li className="py-3 text-[13px] text-[var(--muted)]">No headlines match.</li>}
          {(heads as H[]).map((h) => (
            <li key={h.url ?? h.title} className="py-2.5">
              <a href={h.url} target="_blank" rel="noopener noreferrer" className="text-[13.5px] font-medium leading-snug hover:underline">{h.title}</a>
              <div className="mt-0.5 flex flex-wrap gap-x-2 text-[11.5px] text-[var(--muted)]">
                <span>{h.provider}</span>{h.date && <span className="num">{new Date(h.date).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>}
                {h.watch.map((k) => <span key={k} className="text-[var(--accent-ink)]">{d.playbook[k]?.event.split(" (")[0]}</span>)}
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11.5px] text-[var(--muted)]">{d.source}</p>
      </aside>
    </div>
  );
}

// Dashboard brief: only headlines that match one of the career's watch events, each with why it
// matters, how to read it and what to compute. The text is the editorial playbook; the headline
// itself links to its source.
export function NewsBrief({ cid, onPlaybook, limit = 6 }: { cid: string; onPlaybook: () => void; limit?: number }) {
  const [d, setD] = useState<Watch | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<number | null>(0);
  useEffect(() => { setD(null); setErr(""); dapi.watch(cid).then(setD).catch((e) => setErr(e.message)); }, [cid]);
  if (err) return <p className="text-[13px] text-[var(--neg)]">News did not load: {err}</p>;
  if (!d) return <p className="text-[13px] text-[var(--muted)]">Loading today&apos;s news.</p>;
  type H = Watch["headlines"][number] & { summary?: string; date?: string; provider?: string };
  const hits = (d.headlines as H[]).filter((h) => h.watch.length > 0).slice(0, limit);
  if (!hits.length) return <p className="text-[13px] text-[var(--muted)]">No headlines today touch the events this desk watches. <button onClick={onPlaybook} className="text-[var(--accent-ink)] underline underline-offset-2">See what to watch</button></p>;
  return (
    <div>
      <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
        {hits.map((h, i) => {
          const w = d.playbook[h.watch[0]];
          const on = open === i;
          return (
            <li key={h.url ?? h.title} className="py-3">
              <div className="flex items-start gap-3">
                <button onClick={() => setOpen(on ? null : i)} aria-expanded={on} className="min-w-0 flex-1 text-left">
                  <span className="block text-[12px] font-semibold text-[var(--accent-ink)]">{w.event}</span>
                  <span className="mt-0.5 block text-[14px] font-medium leading-snug">{h.title}</span>
                  <span className="mt-0.5 block text-[11.5px] text-[var(--muted)]">{h.provider}{h.date && <> · <span className="num">{new Date(h.date).toLocaleString("en-GB", { day: "numeric", month: "short" })}</span></>}</span>
                </button>
                {h.url && <a href={h.url} target="_blank" rel="noopener noreferrer" className="shrink-0 pt-4 text-[12px] text-[var(--accent-ink)] underline underline-offset-2">Read</a>}
              </div>
              {on && (
                <div className="fade-in mt-2 grid gap-3 rounded-md bg-[var(--bg)] p-3 text-[13px] sm:grid-cols-3">
                  <div><p className="text-[11.5px] font-semibold text-[var(--muted)]">Why it matters</p><p className="mt-0.5 leading-relaxed">{w.why}</p></div>
                  <div><p className="text-[11.5px] font-semibold text-[var(--muted)]">How to read it</p>
                    <ol className="mt-0.5 space-y-0.5 leading-relaxed">{w.digest.map((x, k) => <li key={x} className="flex gap-1.5"><span className="num text-[var(--muted)]">{k + 1}</span>{x}</li>)}</ol></div>
                  <div><p className="text-[11.5px] font-semibold text-[var(--muted)]">What to compute</p><p className="mt-0.5 leading-relaxed">{w.metric}</p>
                    <a href={w.calendar.url} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-block text-[12px] text-[var(--accent-ink)] underline underline-offset-2">{w.calendar.name}</a></div>
                </div>
              )}
              {on && <NewsPredict cid={cid} news={{ title: h.title, summary: h.summary, provider: h.provider, url: h.url }} event={w.event} />}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11.5px] text-[var(--muted)]">Headlines are matched to this desk&apos;s watch list by keyword; the reading guide is ours, not the publisher&apos;s. {d.source} <button onClick={onPlaybook} className="text-[var(--accent-ink)] underline underline-offset-2">Full playbook</button></p>
    </div>
  );
}
