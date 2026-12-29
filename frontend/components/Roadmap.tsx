"use client";

// A trail map for one career: skills, then cases, then the interview. The line-art character from
// the background stories walks from the last stop you finished to the next one, then waits there.

import { useEffect, useMemo, useRef } from "react";
import Avatar from "@/components/Avatar";
import { run } from "@/lib/lineart/ink";
import { caseKey, type CareerMeta, type Character } from "@/lib/careers";
import { LEVEL, type ProblemMeta, type Progress } from "@/lib/problems";
import { analysed, quizBest } from "@/lib/reasoning";
import { studyProg } from "@/lib/studies";

export type Stop = { key: string; label: string; kind: "skill" | "case" | "study" | "interview"; done: boolean; target: string; level?: number; sub?: string };
export type StudyMeta = { id: string; title: string };

// Checkpoints group the trail into stages; each is cleared when all its stops are done.
export const STAGES = ["Foundations", "Desk ready", "Live cases", "Case studies", "Final round"] as const;
export const stageOf = (s: Stop) => (s.kind === "interview" ? 4 : s.kind === "study" ? 3 : s.kind === "case" ? 2 : (s.level ?? 1) >= 4 ? 1 : 0);
export function stages(stops: Stop[]) {
  return STAGES.map((name, i) => { const in_ = stops.filter((s) => stageOf(s) === i); return { name, total: in_.length, done: in_.filter((s) => s.done).length }; }).filter((g) => g.total);
}

export function stopsFor(c: CareerMeta, prog: Record<string, Progress>, problems: Map<string, ProblemMeta>, interview: number | undefined, studies: StudyMeta[] = []): Stop[] {
  // analyse-first and quiz marks for each task; stage counts for each case study
  const skillSub = (id: string) => { const q = quizBest(id); return `${analysed(id) ? "Analysed" : "Not analysed"} · ${q === undefined ? "no quiz" : `quiz ${Math.round(q * 100)}%`}`; };
  const sp = (id: string) => studyProg(id);
  const solved = new Set(Object.entries(prog).filter(([, p]) => p?.solved).map(([k]) => k.split("@")[0]));
  const skills = [...c.skills].sort((a, b) => (LEVEL[problems.get(a)?.difficulty ?? "Easy"] ?? 1) - (LEVEL[problems.get(b)?.difficulty ?? "Easy"] ?? 1));
  return [
    ...skills.map((id) => ({ key: id, label: problems.get(id)?.title ?? id, kind: "skill" as const, done: solved.has(id), target: id, level: LEVEL[problems.get(id)?.difficulty ?? "Easy"], sub: skillSub(id) })),
    ...c.cases.map((k) => ({ key: k.id, label: k.title, kind: "case" as const, done: solved.has(caseKey(k.id)), target: k.id, sub: "Timed simulation" })),
    ...studies.map((x) => { const p = sp(x.id); return { key: `study-${x.id}`, label: x.title.replace(/^FICTIONAL\. /, ""), kind: "study" as const, done: !!p && p.total > 0 && p.n >= p.total, target: x.id, sub: p ? `Case study · ${p.n}/${p.total} stages` : "Case study · not started" }; }),
    { key: "interview", label: "Mock interview, 70 or more", kind: "interview" as const, done: (interview ?? 0) >= 70, target: "interview" },
  ];
}

const W = 1000, ROWH = 160, PER = 6, PAD = 105;

function layout(n: number) {
  // a switchback trail: left to right, down, right to left
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / PER), col = i % PER;
    const x = PAD + ((row % 2 === 0 ? col : PER - 1 - col) * (W - 2 * PAD)) / (PER - 1);
    pts.push([x, 95 + row * ROWH + (col % 2 ? 18 : -6)]);
  }
  return pts;
}

const seg = (a: [number, number], b: [number, number]) => {
  if (a[1] === b[1] || Math.abs(a[1] - b[1]) < 40) { const mx = (a[0] + b[0]) / 2; return `M${a[0]} ${a[1]} C${mx} ${a[1] - 30} ${mx} ${b[1] + 30} ${b[0]} ${b[1]}`; }
  const side = a[0] > W / 2 ? 1 : -1; // turn at the edge
  return `M${a[0]} ${a[1]} C${a[0] + side * 90} ${a[1]} ${b[0] + side * 90} ${b[1]} ${b[0]} ${b[1]}`;
};

export default function Roadmap({ stops, onOpen, name, ch, rank = 0 }: { stops: Stop[]; onOpen: (s: Stop) => void; name?: string; ch?: Character; rank?: number }) {
  const pts = useMemo(() => layout(stops.length), [stops.length]);
  const H = 95 + Math.ceil(stops.length / PER) * ROWH - 40;
  const here = Math.max(0, stops.findIndex((s) => !s.done) === -1 ? stops.length - 1 : stops.findIndex((s) => !s.done));
  const segRefs = useRef<(SVGPathElement | null)[]>([]);
  const walkerRef = useRef<SVGGElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const done = stops.filter((s) => s.done).length;

  useEffect(() => {
    const host = walkerRef.current; if (!host) return;
    const from = Math.max(0, here - 1), path = here > 0 ? segRefs.current[here - 1] : null;
    const len = path?.getTotalLength() ?? 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let walked = reduce || !path ? 1 : 0;
    const placeAt = (x: number, y: number, hop: number) => host.setAttribute("transform", `translate(${(x - 22).toFixed(1)} ${(y - 62 - hop).toFixed(1)})`);
    const frame = (t: number, dt: number) => {
      let x: number, y: number, hop = 0;
      if (walked < 1 && path) {
        walked = Math.min(1, walked + dt / 2.2);
        const q = path.getPointAtLength(len * (1 - (1 - walked) ** 2));
        x = q.x; y = q.y; hop = Math.abs(Math.sin(t * 9)) * 5;
      } else { [x, y] = pts[here] ?? pts[from]; hop = Math.max(0, Math.sin(t * 2.2)) * 2; }
      placeAt(x, y, hop);
    };
    if (reduce) { frame(0, 1 / 60); return; }
    const stop = run(frame);
    return () => stop();
  }, [here, pts]);

  const tone = (s: Stop) => (s.kind === "case" ? "var(--term-amber)" : s.kind === "study" ? "var(--pos)" : s.kind === "interview" ? "var(--term-cyan)" : "var(--accent)");
  return (
    <figure className="m-0">
      <div className="overflow-x-auto">
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="block min-w-[640px]" style={{ color: "var(--ink)" }} role="group" aria-label={`Roadmap: ${done} of ${stops.length} stops done`}>
          {/* terrain */}
          {Array.from({ length: Math.ceil(stops.length / PER) }, (_, r) => (
            <path key={r} d={`M0 ${125 + r * ROWH} Q${W / 4} ${113 + r * ROWH} ${W / 2} ${125 + r * ROWH} T${W} ${125 + r * ROWH}`} fill="none" stroke="var(--line)" strokeWidth="1" />
          ))}
          {pts.slice(1).map((b, i) => (
            <path key={i} ref={(n) => { segRefs.current[i] = n; }} d={seg(pts[i], b)} fill="none"
              stroke={stops[i + 1].done || i + 1 <= here ? "var(--accent)" : "var(--line-strong, var(--line))"} strokeWidth="2.5" strokeDasharray={i + 1 <= here ? "0" : "5 7"} strokeLinecap="round" />
          ))}
          {stops.map((s, i) => {
            const [x, y] = pts[i];
            const cur = i === here && !s.done;
            return (
              <g key={s.key} className="rm-stop" tabIndex={0} role="button" aria-label={`${s.label}${s.done ? ", done" : cur ? ", next" : ""}`}
                onClick={() => onOpen(s)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(s); } }}>
                {s.kind === "skill"
                  ? <circle cx={x} cy={y} r={cur ? 13 : 11} fill={s.done ? tone(s) : "var(--surface)"} stroke={tone(s)} strokeWidth="2.5" />
                  : s.kind === "study"
                    ? <rect x={x - 12} y={y - 12} width="24" height="24" rx="3" fill={s.done ? tone(s) : "var(--surface)"} stroke={tone(s)} strokeWidth="2.5" />
                  : s.kind === "case"
                    ? <rect x={x - 12} y={y - 12} width="24" height="24" rx="4" transform={`rotate(45 ${x} ${y})`} fill={s.done ? tone(s) : "var(--surface)"} stroke={tone(s)} strokeWidth="2.5" />
                    : <path d={`M${x} ${y + 14} L${x} ${y - 22} L${x + 20} ${y - 15} L${x} ${y - 8}`} fill={s.done ? tone(s) : "var(--surface)"} stroke={tone(s)} strokeWidth="2.5" strokeLinejoin="round" />}
                {s.done && s.kind !== "interview" && <path d={`M${x - 5} ${y} l3.5 3.5 l6.5 -7`} fill="none" stroke="var(--surface)" strokeWidth="2.4" strokeLinecap="round" />}
                {cur && <circle cx={x} cy={y} r="19" fill="none" stroke={tone(s)} strokeWidth="1.5" className="rm-pulse" />}
                <text x={x} y={y + 34} textAnchor="middle" fontSize="12" fill="currentColor" className="rm-label">{s.label.length > 26 ? s.label.slice(0, 25) + "…" : s.label}</text>
                <text x={x} y={y + 48} textAnchor="middle" fontSize="10.5" fill="var(--muted)">{s.level ? `L${s.level} · ` : ""}{s.sub ?? ""}</text>
                <title>{s.label}{s.sub ? `. ${s.sub}` : ""}</title>
              </g>
            );
          })}
          {stops.map((s, i) => {
            if (i === 0 || stageOf(s) === stageOf(stops[i - 1])) return null;
            const [x, y] = pts[i], [px, py] = pts[i - 1];
            const turn = Math.abs(y - py) > 40; // row change: put the flag on the bend, clear of the labels
            const cx = turn ? (x > W / 2 ? x + 62 : x - 62) : (x + px) / 2, cy = (y + py) / 2 + (turn ? 14 : -8);
            const cleared = stops.filter((t) => stageOf(t) === stageOf(stops[i - 1])).every((t) => t.done);
            return (
              <g key={`cp-${i}`} aria-label={`Checkpoint: ${STAGES[stageOf(stops[i - 1])]} ${cleared ? "cleared" : "not cleared"}`} role="img">
                <path d={`M${cx} ${cy + 10} L${cx} ${cy - 22}`} stroke="var(--ink)" strokeWidth="1.6" />
                <path d={`M${cx} ${cy - 22} L${cx + 16} ${cy - 17} L${cx} ${cy - 12} Z`} fill={cleared ? "var(--pos)" : "var(--surface)"} stroke="var(--ink)" strokeWidth="1.2" />
                <text x={turn ? (x > W / 2 ? cx + 20 : cx - 4) : cx} y={turn ? cy + 24 : cy - 28} textAnchor={turn ? "end" : "middle"} fontSize="10.5" fill="var(--muted)">{STAGES[stageOf(s)]}</text>
              </g>
            );
          })}
          <g ref={walkerRef} aria-hidden="true" style={{ pointerEvents: "none" }}>
            {ch && <Avatar ch={ch} rank={rank} size={44} />}
          </g>
        </svg>
      </div>
      <figcaption className="mt-2 text-[12.5px] text-[var(--muted)]">
        {name ? `${name}, you are` : "You are"} at stop {Math.min(here + 1, stops.length)} of {stops.length}. Circles are tasks (each marked analysed and quiz score), diamonds are timed simulations, squares are case studies, the flag is the interview. Checkpoints: {stages(stops).map((g) => `${g.name} ${g.done}/${g.total}`).join(", ")}.
      </figcaption>
    </figure>
  );
}
