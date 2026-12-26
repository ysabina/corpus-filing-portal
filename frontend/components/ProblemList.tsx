"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { HEALTH_STYLE, LEVEL, loadProgress, papi, type ProblemMeta, type Progress } from "@/lib/problems";

const DIFFS = ["Easy", "Medium", "Hard", "Expert"] as const;
const LEVEL_NOTE: Record<string, string> = {
  Easy: "the company with the lowest coverage that can still support them",
  Medium: "companies in the middle of the ladder",
  Hard: "the company with the highest coverage",
  Expert: "fictional scenarios with full statements",
};

export default function ProblemList({ onOpen, tick }: { onOpen: (id: string) => void; tick: number }) {
  const [items, setItems] = useState<ProblemMeta[]>([]);
  const [ranking, setRanking] = useState<{ ticker: string; name: string; coverage: number }[]>([]);
  const [prog, setProg] = useState<Record<string, Progress>>({});
  const [diff, setDiff] = useState<string | null>(null);
  const [track, setTrack] = useState<string>("All");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    papi.list()
      .then((r) => { setItems(r.problems); setRanking(r.data_ranking); })
      .catch(() => setErr("The problem list did not load because the API on port 8000 is not answering. Start it with ./dev.sh, then reload."))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => setProg(loadProgress()), [tick]);

  const tracks = useMemo(() => ["All", ...new Set(items.map((i) => i.track))], [items]);
  const shown = items.filter((i) => (!diff || i.difficulty === diff) && (track === "All" || i.track === track));
  const solved = items.filter((i) => prog[i.id]?.solved).length;
  const next = items.find((i) => !prog[i.id]?.solved);

  // one accent line that slides to whichever level tab is active
  const tabsRef = useRef<HTMLDivElement>(null);
  const [ink, setInk] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const el = tabsRef.current?.querySelector<HTMLElement>('[role="tab"][data-active="true"]');
      if (el) setInk({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [diff, items.length, solved]);

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto max-w-6xl px-8 pb-10 pt-7">
        {/* title row: the answer first, then the one action */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <h1 className="text-[24px] font-bold tracking-[-0.015em]">Problems</h1>
            <p className="mt-1 text-[14px] text-[var(--ink-2)]">
              {loading ? "Loading problems…" : err ? "No problems loaded." : (
                <><span key={solved} className="num tick inline-block">{solved}</span> of <span className="num">{items.length}</span> solved.{next && <> Next up: {next.title}{next.company?.ticker ? ` on ${next.company.ticker}` : ""}.</>}</>
              )}
            </p>
          </div>
          {next && <button onClick={() => onOpen(next.id)} className="h-9 rounded-md bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--surface)] hover:bg-[var(--accent-ink)]">Open next problem</button>}
        </div>

        {/* signature: the coverage ladder that decides each level */}
        {ranking.length > 0 && (
          <section aria-labelledby="ladder" className="mt-5">
            <h2 id="ladder" className="text-[13px] font-semibold">Levels follow how much each company reports</h2>
            <p className="mt-0.5 text-[12.5px] text-[var(--muted)]">Share of our mapped line items each company reported in its last five fiscal years. Easy problems use the lowest, Hard the highest.</p>
            <ol className="stagger mt-3 grid grid-cols-5 gap-px overflow-hidden rounded-md border border-[var(--line)] bg-[var(--line)]">
              {ranking.map((r, i) => (
                <li key={r.ticker} style={{ "--i": i } as React.CSSProperties} className="bg-[var(--surface)] px-3 py-2.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[13px] font-semibold">{r.ticker}</span>
                    <span className="num text-[13px]">{Math.round(r.coverage * 100)}%</span>
                  </div>
                  <div className="mt-2 h-[3px] bg-[var(--line)]"><div className="grow-x h-[3px] bg-[var(--accent)]" style={{ width: `${r.coverage * 100}%`, "--i": i } as React.CSSProperties} /></div>
                  <div className="mt-1.5 truncate text-[11.5px] text-[var(--muted)]">{r.name}</div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* filters: text tabs, the active one marked by the accent line */}
        <div ref={tabsRef} className="relative mt-7 flex flex-wrap items-end gap-x-6 gap-y-2 border-b border-[var(--line)]" role="tablist" aria-label="Level">
          {ink && <span aria-hidden="true" className="tab-ink" style={{ left: ink.left, width: ink.width }} />}
          <Tab active={!diff} onClick={() => setDiff(null)}>All levels <span className="num text-[var(--muted)]">{solved}/{items.length}</span></Tab>
          {DIFFS.map((d) => {
            const all = items.filter((i) => i.difficulty === d);
            const s = all.filter((i) => prog[i.id]?.solved).length;
            return <Tab key={d} active={diff === d} onClick={() => setDiff(diff === d ? null : d)}><span className="num text-[var(--muted)]">L{LEVEL[d]}</span> {d} <span className="num text-[var(--muted)]">{s}/{all.length}</span></Tab>;
          })}
          <label className="mb-1.5 ml-auto flex items-center gap-2 text-[12.5px] text-[var(--muted)]">
            Track
            <select value={track} onChange={(e) => setTrack(e.target.value)} className="h-8 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 text-[13px] text-[var(--ink)]">
              {tracks.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
        </div>
        {diff && <p className="mt-2 text-[12.5px] text-[var(--muted)]">{diff} problems use {LEVEL_NOTE[diff]}.</p>}

        {err && <div role="alert" className="mt-4 rounded-md border border-[var(--bad-line)] bg-[var(--bad-soft)] px-3 py-2 text-[13px] text-[var(--bad)]">{err}</div>}

        <table className="mt-2 w-full text-[13.5px]">
          <thead>
            <tr className="text-left text-[12px] text-[var(--muted)]">
              <th className="w-24 py-2.5 font-medium">Status</th><th className="py-2.5 font-medium">Problem</th><th className="w-28 py-2.5 font-medium">Level</th>
              <th className="py-2.5 font-medium">Track</th><th className="w-32 py-2.5 font-medium">Company</th><th className="w-44 py-2.5 font-medium">Result</th>
            </tr>
          </thead>
          <tbody key={`${diff}-${track}`} className="stagger">
            {loading && <tr><td colSpan={6} className="border-t border-[var(--line)] py-6 text-[var(--muted)]">Loading problems…</td></tr>}
            {!loading && !err && shown.length === 0 && <tr><td colSpan={6} className="border-t border-[var(--line)] py-6 text-[var(--muted)]">No problems match this level and track. Choose All levels to see every problem.</td></tr>}
            {shown.map((p, idx) => {
              const pr = prog[p.id];
              return (
                <tr key={p.id} style={{ "--i": idx } as React.CSSProperties} onClick={() => onOpen(p.id)} className="cursor-pointer border-t border-[var(--line)] hover:bg-[var(--hover)]">
                  <td className="h-11 text-[13px]">{pr?.solved ? <span className="text-[var(--good)]">Solved</span> : pr?.attempts ? <span className="text-[var(--watch)]">Tried <span className="num">{pr.attempts}</span>×</span> : <span className="text-[var(--muted)]">Not started</span>}</td>
                  <td><button onClick={(e) => { e.stopPropagation(); onOpen(p.id); }} className="text-left font-semibold hover:underline">{p.title}</button><div className="text-[12px] text-[var(--muted)]">{p.pattern}</div></td>
                  <td className="text-[var(--ink-2)]"><span className="num text-[var(--muted)]">L{LEVEL[p.difficulty]}</span> {p.difficulty}</td>
                  <td className="text-[var(--muted)]">{p.track}</td>
                  <td>{p.company ? (p.company.is_synthetic ? <span className="font-semibold text-[var(--watch)]">FICTIONAL</span> : <span><span className="font-semibold">{p.company.ticker}</span> <span className="num text-[var(--muted)]">{Math.round((p.data_coverage ?? 0) * 100)}%</span></span>) : <span className="text-[var(--muted)]">–</span>}</td>
                  <td>{pr?.interpretation ? <span className={`inline-block rounded px-1.5 py-0.5 text-[12px] font-medium ${HEALTH_STYLE[pr.interpretation.health.level]}`}>{pr.interpretation.health.label}</span> : <span className="text-[var(--muted)]">–</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Tab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button role="tab" aria-selected={active} onClick={onClick}
      data-active={active} className={`-mb-px pb-2 text-[13.5px] transition-colors ${active ? "font-semibold text-[var(--ink)]" : "text-[var(--ink-2)] hover:text-[var(--ink)]"}`}>
      {children}
    </button>
  );
}
