"use client";

import { useEffect, useMemo, useState } from "react";
import { HEALTH_STYLE, LEVEL, loadProgress, papi, type ProblemMeta, type Progress } from "@/lib/problems";
import { splitKey } from "@/lib/score";

const DIFFS = ["Easy", "Medium", "Hard", "Expert", "Professional"] as const;
const LEVEL_NOTE: Record<string, string> = {
  Easy: "the lowest coverage that still works",
  Medium: "the middle of the ladder",
  Hard: "the highest coverage",
  Expert: "full statements by design",
  Professional: "fictional desk and deal problems",
};

export default function ProblemList({ onOpen, tick }: { onOpen: (id: string) => void; tick: number }) {
  const [items, setItems] = useState<ProblemMeta[]>([]);
  const [ranking, setRanking] = useState<{ ticker: string; name: string; coverage: number }[]>([]);
  const [prog, setProg] = useState<Record<string, Progress & { via?: string }>>({});
  const [track, setTrack] = useState<string>("All");
  const [by, setBy] = useState<"area" | "level">("area");
  const [skill, setSkill] = useState("all");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    papi.list()
      .then((r) => { setItems(r.problems); setRanking(r.data_ranking); })
      .catch(() => setErr("The problem list did not load because the API on port 8000 is not answering. Start it with ./dev.sh, then reload."))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    // a problem solved on any company counts here too, labelled with where it was done
    const all = loadProgress();
    const view: Record<string, Progress & { via?: string }> = {};
    for (const [k, p] of Object.entries(all)) {
      const { id, cik } = splitKey(k);
      if (!cik) view[id] = { ...view[id], ...p, via: undefined };
      else if (p.solved && !view[id]?.solved) view[id] = { ...p, via: p.ticker ?? p.company ?? "another company" };
    }
    setProg(view);
  }, [tick]);

  const tracks = useMemo(() => ["All", ...new Set(items.map((i) => i.track))], [items]);
  const SKILL: Record<string, string> = { measure: "Measure", value: "Value", size: "Size", diagnose: "Diagnose", decide: "Decide" };
  const shown = items.filter((i) => (track === "All" || i.track === track) && (skill === "all" || i.skill === skill));
  const areas = useMemo(() => [...new Map(items.filter((i) => i.area).map((i) => [i.area!, i.area_label!])).entries()], [items]);
  const solved = items.filter((i) => prog[i.id]?.solved).length;
  const next = items.find((i) => !prog[i.id]?.solved);

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto max-w-6xl px-8 pb-10 pt-7">
        {/* title row: the answer first, then the one action */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <h1 className="display text-[31px]">Problems</h1>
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

        {/* one list, grouped by level; each group says which company it runs on, once */}
        <div className="mt-7 flex items-center gap-3">
          <h2 className="text-[13px] font-semibold">All problems</h2>
          <div role="radiogroup" aria-label="Group by" className="ml-auto flex h-8 items-center rounded-md border border-[var(--line)] p-0.5 text-[12.5px]">
            {([["area", "By knowledge"], ["level", "By level"]] as const).map(([k, l]) => (
              <button key={k} role="radio" aria-checked={by === k} onClick={() => setBy(k)} className={`h-full rounded px-2.5 ${by === k ? "bg-[var(--accent)] font-semibold text-[var(--surface)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>{l}</button>))}
          </div>
          <label className="flex items-center gap-2 text-[12.5px] text-[var(--muted)]">
            Skill
            <select value={skill} onChange={(e) => setSkill(e.target.value)} className="h-8 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 text-[13px] text-[var(--ink)]">
              <option value="all">All</option>{Object.entries(SKILL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-[12.5px] text-[var(--muted)]">
            Track
            <select value={track} onChange={(e) => setTrack(e.target.value)} className="h-8 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 text-[13px] text-[var(--ink)]">
              {tracks.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
        </div>

        {err && <div role="alert" className="mt-4 rounded-md border border-[var(--bad-line)] bg-[var(--bad-soft)] px-3 py-2 text-[13px] text-[var(--bad)]">{err}</div>}
        {loading && <p className="mt-4 text-[13px] text-[var(--muted)]">Loading problems…</p>}
        {!loading && !err && shown.length === 0 && <p className="mt-4 text-[13px] text-[var(--muted)]">No problems in this track. Choose All to see every problem.</p>}

        {by === "area" && <div key={`a${track}${skill}`} className="stagger mt-2">
          {areas.map(([a, label], gi) => {
            const rows = shown.filter((p) => p.area === a).sort((x, y) => LEVEL[x.difficulty] - LEVEL[y.difficulty]);
            if (!rows.length) return null;
            const done = rows.filter((p) => prog[p.id]?.solved).length;
            return (
              <section key={a} style={{ "--i": gi } as React.CSSProperties} className="mt-5">
                <header className="flex items-baseline gap-2 border-b border-[var(--line)] pb-1.5">
                  <h3 className="text-[13.5px] font-semibold">{label}</h3>
                  <span className="num ml-auto text-[12px] text-[var(--muted)]">{done}/{rows.length}</span>
                </header>
                <ul>
                  {rows.map((p) => { const pr = prog[p.id]; return (
                    <li key={p.id}>
                      <button onClick={() => onOpen(p.id)} className="grid w-full grid-cols-[20px_1fr_auto] items-center gap-3 border-b border-[var(--line)] py-2.5 text-left hover:bg-[var(--hover)]">
                        <Status pr={pr} />
                        <span className="min-w-0">
                          <span className="block font-semibold">{p.title}</span>
                          <span className="block text-[12px] text-[var(--muted)]">Tests: {p.tests ?? p.pattern}</span>
                        </span>
                        <span className="flex items-center gap-1.5 text-[11.5px]">
                          {p.skill && <span className="rounded-full border border-[var(--line-strong)] px-1.5 py-px text-[var(--ink-2)]">{SKILL[p.skill]}</span>}
                          <span className="num text-[var(--muted)]">L{LEVEL[p.difficulty]}</span>
                        </span>
                      </button>
                    </li>); })}
                </ul>
              </section>
            );
          })}
        </div>}
        {by === "level" && <div key={track} className="stagger mt-2">
          {DIFFS.map((d, gi) => {
            const rows = shown.filter((p) => p.difficulty === d);
            if (!rows.length) return null;
            const done = rows.filter((p) => prog[p.id]?.solved).length;
            const mixed = new Set(rows.map((p) => p.track)).size > 1;
            const cos = [...new Set(rows.map((p) => (p.company?.is_synthetic ? "fictional companies" : p.company?.ticker)).filter(Boolean))];
            return (
              <section key={d} style={{ "--i": gi } as React.CSSProperties} className="mt-5">
                <header className="flex items-baseline gap-2 border-b border-[var(--line)] pb-1.5">
                  <h3 className="text-[13.5px] font-semibold"><span className="num text-[var(--muted)]">L{LEVEL[d]}</span> {d}</h3>
                  <span className="text-[12px] text-[var(--muted)]">{!mixed && track === "All" && <>{rows[0].track} · </>}on {cos.join(", ")}, {LEVEL_NOTE[d]}</span>
                  <span className="num ml-auto text-[12px] text-[var(--muted)]">{done}/{rows.length}</span>
                </header>
                <ul>
                  {rows.map((p) => {
                    const pr = prog[p.id];
                    return (
                      <li key={p.id}>
                        <button onClick={() => onOpen(p.id)} className="grid w-full grid-cols-[20px_1fr_auto] items-center gap-3 border-b border-[var(--line)] py-2.5 text-left hover:bg-[var(--hover)]">
                          <Status pr={pr} />
                          <span className="min-w-0">
                            <span className="block font-semibold">{p.title}</span>
                            <span className="block text-[12px] text-[var(--muted)]">{p.pattern}{track === "All" && mixed && <> · {p.track}</>}{pr?.via && <> · <span className="text-[var(--accent)]">done on {pr.via}</span></>}{cos.length > 1 && p.company && <> · <span className="font-medium text-[var(--ink-2)]">{p.company.is_synthetic ? "FICTIONAL" : p.company.ticker}</span></>}</span>
                          </span>
                          {pr?.interpretation
                            ? <span className={`rounded px-1.5 py-0.5 text-[12px] font-medium ${HEALTH_STYLE[pr.interpretation.health.level]}`}>{pr.interpretation.health.label}</span>
                            : pr?.attempts && !pr.solved ? <span className="text-[12px] text-[var(--watch)]">Tried <span className="num">{pr.attempts}</span>×</span> : <span />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>}
      </div>
    </div>
  );
}

function Status({ pr }: { pr?: Progress }) {
  // one mark instead of a status column: filled check when solved, ring when tried, faint ring when new
  const label = pr?.solved ? "Solved" : pr?.attempts ? "Tried" : "Not started";
  return (
    <svg viewBox="0 0 16 16" className={`h-4 w-4 ${pr?.solved ? "text-[var(--accent)]" : pr?.attempts ? "text-[var(--watch)]" : "text-[var(--line-strong)]"}`} role="img" aria-label={label}>
      <title>{label}</title>
      {pr?.solved ? <><circle cx="8" cy="8" r="7" fill="currentColor" /><path d="M4.8 8.3l2.1 2.1 4.4-4.6" fill="none" stroke="var(--surface)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></>
        : <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray={pr?.attempts ? "3 2.2" : undefined} />}
    </svg>
  );
}
