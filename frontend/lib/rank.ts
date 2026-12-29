// Ranks by XP. XP = 10 x level per solved problem + 25 per case + best simulation scores / 4.
import { caseKey, type CareerMeta } from "./careers";
import { LEVEL, type ProblemMeta, type Progress } from "./problems";

export const RANKS: [number, string][] = [[0, "Intern"], [60, "Analyst"], [180, "Associate"], [360, "Vice president"], [600, "Director"], [900, "Managing director"]];
export const rankOf = (xp: number) => { let i = 0; RANKS.forEach(([t], k) => { if (xp >= t) i = k; }); return { i, name: RANKS[i][1], next: RANKS[i + 1] }; };

export function xpOf(problems: ProblemMeta[], careers: CareerMeta[], prog: Record<string, Progress>, sims: Record<string, number>) {
  const solved = new Set(Object.entries(prog).filter(([, p]) => p?.solved).map(([k]) => k.split("@")[0]));
  const cases = careers.flatMap((c) => c.cases).filter((k) => solved.has(caseKey(k.id))).length;
  return problems.filter((p) => solved.has(p.id)).reduce((a, p) => a + 10 * LEVEL[p.difficulty], 0) + 25 * cases
    + Math.round(Object.values(sims).reduce((a, b) => a + b, 0) / 4);
}

// Career ranks. Thresholds scale with what each career can award, so a short career and a long one
// both take the same share of their own work to reach each title.
const SHARE = [0, 0.1, 0.25, 0.45, 0.7, 0.9];
export type CareerRank = { i: number; name: string; xp: number; max: number; at: number[]; next?: [number, string] };
export function careerRank(c: CareerMeta, problems: ProblemMeta[], prog: Record<string, Progress>, sims: Record<string, number>): CareerRank {
  const ids = new Set([...c.skills, ...(c.levels ?? []).flatMap((l) => l.skills)]);
  const mine = problems.filter((p) => ids.has(p.id));
  const solved = new Set(Object.entries(prog).filter(([, p]) => p?.solved).map(([k]) => k.split("@")[0]));
  const xp = mine.filter((p) => solved.has(p.id)).reduce((a, p) => a + 10 * LEVEL[p.difficulty], 0)
    + c.cases.reduce((a, k) => a + (solved.has(caseKey(k.id)) ? 25 : 0) + Math.round((sims[k.id] ?? 0) / 4), 0);
  const max = mine.reduce((a, p) => a + 10 * LEVEL[p.difficulty], 0) + c.cases.length * (25 + 25);
  const at = SHARE.map((f) => Math.round(f * max));
  let i = 0; at.forEach((t, k) => { if (xp >= t) i = k; });
  return { i, name: RANKS[i][1], xp, max, at, next: i + 1 < at.length ? [at[i + 1], RANKS[i + 1][1]] : undefined };
}

// The highest rank this browser has shown, so a rise can be celebrated once.
const SEEN = (c: string) => `corpus.me.rankSeen.${c}`;
export const seenRank = (c: string) => { const v = localStorage.getItem(SEEN(c)); return v === null ? -1 : Number(v); };
export const markRank = (c: string, i: number) => localStorage.setItem(SEEN(c), String(i));
