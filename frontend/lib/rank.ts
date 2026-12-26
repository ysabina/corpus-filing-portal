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

// The highest rank this browser has shown, so a rise can be celebrated once.
const SEEN = "corpus.me.rankSeen";
export const seenRank = () => { const n = Number(localStorage.getItem(SEEN)); return Number.isFinite(n) ? n : -1; };
export const markRank = (i: number) => localStorage.setItem(SEEN, String(i));
