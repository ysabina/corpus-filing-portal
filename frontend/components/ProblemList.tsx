"use client";

import { useEffect, useMemo, useState } from "react";
import { DIFF_STYLE, HEALTH_STYLE, loadProgress, papi, type ProblemMeta, type Progress } from "@/lib/problems";

const DIFFS = ["Easy", "Medium", "Hard", "Expert"] as const;

export default function ProblemList({ onOpen, tick }: { onOpen: (id: string) => void; tick: number }) {
  const [items, setItems] = useState<ProblemMeta[]>([]);
  const [ranking, setRanking] = useState<{ ticker: string; name: string; coverage: number }[]>([]);
  const [prog, setProg] = useState<Record<string, Progress>>({});
  const [diff, setDiff] = useState<string | null>(null);
  const [track, setTrack] = useState<string>("All");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { papi.list().then((r) => { setItems(r.problems); setRanking(r.data_ranking); }).catch(() => setErr("Cannot reach the API. Is the backend running?")); }, []);
  useEffect(() => setProg(loadProgress()), [tick]);

  const tracks = useMemo(() => ["All", ...new Set(items.map((i) => i.track))], [items]);
  const shown = items.filter((i) => (!diff || i.difficulty === diff) && (track === "All" || i.track === track));
  const solved = items.filter((i) => prog[i.id]?.solved).length;

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto max-w-6xl px-8 py-8">
        <h1 className="serif text-[28px] font-semibold">Practice corporate finance on real filings</h1>
        <p className="mt-1 max-w-3xl text-[14px] text-[var(--muted)]">Each problem is a spreadsheet. Blue cells come from SEC filings, yellow cells are yours. Answers are checked against values computed from the filings, and each solved problem adds to the company picture.</p>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-[1fr_360px]">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Stat label="Solved" value={`${solved}/${items.length}`} accent />
            {DIFFS.map((d) => {
              const all = items.filter((i) => i.difficulty === d);
              const s = all.filter((i) => prog[i.id]?.solved).length;
              return (
                <button key={d} onClick={() => setDiff(diff === d ? null : d)} className={`rounded-2xl border p-3 text-left transition ${diff === d ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--line)] bg-[var(--surface)] hover:border-[var(--accent)]"}`}>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${DIFF_STYLE[d]}`}>{d}</span>
                  <div className="mt-2 text-[18px] font-semibold tabular">{s}/{all.length}</div>
                  <div className="mt-1 h-1 rounded bg-[var(--line)]"><div className="h-1 rounded bg-[var(--accent)]" style={{ width: `${all.length ? (s / all.length) * 100 : 0}%` }} /></div>
                </button>
              );
            })}
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Levels follow data availability</div>
            <p className="mt-1 text-[12px] text-[var(--muted)]">Easy problems use the company with the least reported data. Hard ones use the most complete filer. Expert problems use fictional scenarios.</p>
            <div className="mt-2 space-y-1.5">
              {ranking.map((r, i) => (
                <div key={r.ticker} className="flex items-center gap-2 text-[12px]">
                  <span className="w-10 font-semibold">{r.ticker}</span>
                  <div className="h-2 flex-1 rounded bg-[var(--line)]"><div className="h-2 rounded" style={{ width: `${r.coverage * 100}%`, background: `color-mix(in srgb, var(--accent) ${40 + i * 15}%, var(--accent-line))` }} /></div>
                  <span className="w-10 text-right tabular text-[var(--muted)]">{Math.round(r.coverage * 100)}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          {tracks.map((t) => (
            <button key={t} onClick={() => setTrack(t)} className={`rounded-full border px-3 py-1 text-[12.5px] ${track === t ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-[var(--line)] bg-[var(--surface)] hover:border-[var(--accent)]"}`}>{t}</button>
          ))}
        </div>

        {err && <p className="mt-4 text-[var(--bad)]">{err}</p>}
        <div className="mt-3 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)]">
          <table className="w-full text-[13px]">
            <thead className="bg-[var(--header-bg)] text-left text-[11.5px] uppercase tracking-wider text-[var(--muted)]">
              <tr><th className="w-20 px-4 py-2.5">Status</th><th className="px-2">Problem</th><th className="px-2">Difficulty</th><th className="px-2">Track</th><th className="px-2">Pattern</th><th className="px-2">Company</th><th className="px-4">Result</th></tr>
            </thead>
            <tbody>
              {shown.map((p, i) => {
                const pr = prog[p.id];
                return (
                  <tr key={p.id} onClick={() => onOpen(p.id)} className={`cursor-pointer border-t border-[var(--line)] transition hover:bg-[var(--accent-soft)] ${i % 2 ? "bg-[var(--surface-2)]" : ""}`}>
                    <td className="px-4 py-2.5">{pr?.solved ? <span className="text-[var(--good)]">Solved</span> : pr?.attempts ? <span className="text-[var(--watch)]">Attempted</span> : <span className="text-[var(--muted)]">New</span>}</td>
                    <td className="px-2 font-medium">{p.title}</td>
                    <td className="px-2"><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${DIFF_STYLE[p.difficulty]}`}>{p.difficulty}</span></td>
                    <td className="px-2 text-[var(--muted)]">{p.track}</td>
                    <td className="px-2 text-[var(--muted)]">{p.pattern}</td>
                    <td className="px-2">{p.company ? (p.company.is_synthetic ? <span className="text-[var(--watch)]">Fictional</span> : <span>{p.company.ticker}<span className="text-[var(--muted)]"> · {Math.round((p.data_coverage ?? 0) * 100)}%</span></span>) : <span className="text-[var(--muted)]">No data</span>}</td>
                    <td className="px-4">{pr?.interpretation && <span className={`rounded-full border px-2 py-0.5 text-[11px] ${HEALTH_STYLE[pr.interpretation.health.level]}`}>{pr.interpretation.health.label}</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11.5px] text-[var(--muted)]">Educational use only, not investment advice.</p>
      </div>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`rounded-2xl border p-3 ${accent ? "border-transparent bg-[var(--accent)] text-white" : "border-[var(--line)] bg-[var(--surface)]"}`}>
      <div className={`text-[11px] font-semibold uppercase tracking-wider ${accent ? "text-white/80" : "text-[var(--muted)]"}`}>{label}</div>
      <div className="mt-2 text-[22px] font-semibold tabular">{value}</div>
    </div>
  );
}
