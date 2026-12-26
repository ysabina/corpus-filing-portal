"use client";

// A trail map for one career: skills, then cases, then the interview. The line-art character from
// the background stories walks from the last stop you finished to the next one, then waits there.

import { useEffect, useMemo, useRef } from "react";
import { GROUND, person } from "@/components/LineScene";
import { run } from "@/lib/lineart/ink";
import { caseKey, type CareerMeta } from "@/lib/careers";
import { LEVEL, type ProblemMeta, type Progress } from "@/lib/problems";

export type Stop = { key: string; label: string; kind: "skill" | "case" | "interview"; done: boolean; target: string; level?: number };

export function stopsFor(c: CareerMeta, prog: Record<string, Progress>, problems: Map<string, ProblemMeta>, interview: number | undefined): Stop[] {
  const solved = new Set(Object.entries(prog).filter(([, p]) => p?.solved).map(([k]) => k.split("@")[0]));
  const skills = [...c.skills].sort((a, b) => (LEVEL[problems.get(a)?.difficulty ?? "Easy"] ?? 1) - (LEVEL[problems.get(b)?.difficulty ?? "Easy"] ?? 1));
  return [
    ...skills.map((id) => ({ key: id, label: problems.get(id)?.title ?? id, kind: "skill" as const, done: solved.has(id), target: id, level: LEVEL[problems.get(id)?.difficulty ?? "Easy"] })),
    ...c.cases.map((k) => ({ key: k.id, label: k.title, kind: "case" as const, done: solved.has(caseKey(k.id)), target: k.id })),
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

export default function Roadmap({ stops, onOpen, name }: { stops: Stop[]; onOpen: (s: Stop) => void; name?: string }) {
  const pts = useMemo(() => layout(stops.length), [stops.length]);
  const H = 95 + Math.ceil(stops.length / PER) * ROWH - 40;
  const here = Math.max(0, stops.findIndex((s) => !s.done) === -1 ? stops.length - 1 : stops.findIndex((s) => !s.done));
  const segRefs = useRef<(SVGPathElement | null)[]>([]);
  const walkerRef = useRef<SVGGElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const done = stops.filter((s) => s.done).length;

  useEffect(() => {
    const host = walkerRef.current; if (!host) return;
    host.replaceChildren();
    const inner = document.createElementNS("http://www.w3.org/2000/svg", "g");
    host.appendChild(inner);
    const p = person(inner, { coat: "#5f8f96", hair: "bun", bag: true, scarf: "#b3412d" });
    const S = 0.72;
    const from = Math.max(0, here - 1), path = here > 0 ? segRefs.current[here - 1] : null;
    const len = path?.getTotalLength() ?? 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let walked = reduce || !path ? 1 : 0, last: [number, number] = pts[from];
    const placeAt = (x: number, y: number) => host.setAttribute("transform", `translate(${(x - 42 * S).toFixed(1)} ${(y + 2 - GROUND * S).toFixed(1)}) scale(${S})`);
    let dir: 1 | -1 = 1;
    const frame = (t: number, dt: number) => {
      let x: number, y: number, go = 0, wave = 0;
      if (walked < 1 && path) {
        walked = Math.min(1, walked + dt / 2.2);
        const q = path.getPointAtLength(len * (1 - (1 - walked) ** 2));
        x = q.x; y = q.y; go = 1;
        if (Math.abs(x - last[0]) > 0.3) dir = x > last[0] ? 1 : -1;
      } else { [x, y] = pts[here]; wave = (t % 6) > 4.8 ? 1 : 0; }
      last = [x, y];
      p.update(t, dt, 0, dir, go, wave);
      placeAt(x, y);
    };
    if (reduce) { frame(0, 1 / 60); return; }
    const stop = run(frame);
    return () => stop();
  }, [here, pts]);

  const tone = (s: Stop) => (s.kind === "case" ? "var(--term-amber)" : s.kind === "interview" ? "var(--term-cyan)" : "var(--accent)");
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
                  : s.kind === "case"
                    ? <rect x={x - 12} y={y - 12} width="24" height="24" rx="4" transform={`rotate(45 ${x} ${y})`} fill={s.done ? tone(s) : "var(--surface)"} stroke={tone(s)} strokeWidth="2.5" />
                    : <path d={`M${x} ${y + 14} L${x} ${y - 22} L${x + 20} ${y - 15} L${x} ${y - 8}`} fill={s.done ? tone(s) : "var(--surface)"} stroke={tone(s)} strokeWidth="2.5" strokeLinejoin="round" />}
                {s.done && s.kind !== "interview" && <path d={`M${x - 5} ${y} l3.5 3.5 l6.5 -7`} fill="none" stroke="var(--surface)" strokeWidth="2.4" strokeLinecap="round" />}
                {cur && <circle cx={x} cy={y} r="19" fill="none" stroke={tone(s)} strokeWidth="1.5" className="rm-pulse" />}
                <text x={x} y={y + 34} textAnchor="middle" fontSize="12" fill="currentColor" className="rm-label">{s.label.length > 26 ? s.label.slice(0, 25) + "…" : s.label}</text>
                {s.level && <text x={x} y={y + 48} textAnchor="middle" fontSize="10.5" fill="var(--muted)" className="num">L{s.level}</text>}
              </g>
            );
          })}
          <g ref={walkerRef} aria-hidden="true" style={{ pointerEvents: "none" }} />
        </svg>
      </div>
      <figcaption className="mt-2 text-[12.5px] text-[var(--muted)]">
        {name ? `${name}, you are` : "You are"} at stop {Math.min(here + 1, stops.length)} of {stops.length}. Circles are skills, diamonds are cases, the flag is the interview.
      </figcaption>
    </figure>
  );
}
