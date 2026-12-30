import { cachedGet, request } from "./http";
import { stamp } from "./sync";
import type { Progress } from "./problems";

export type SimSpec = { md: string; minutes: number; scene: string; owns: string[]; messages: { at: number; text: string }[] };
export type CaseSpec = { id: string; title: string; situation: string; steps: string[]; question: string; options: string[]; sim: SimSpec; image: string };
export type Character = { kind: string; hair: string; skin: number; accent: string };
export type SideEffect = { label: string; up: boolean };
export type CareerNews = { title: string; summary: string; date: string; provider: string; url: string; image: string; ticker: string };
export type DebriefResult = { score: number; covered: string[]; missing: string[]; reply: string; why: string; scorer: string };
export type QuestionSpec = { id: string; kind: "technical" | "market" | "behavioural"; text: string };
export type CareerMeta = { id: string; title: string; where: string; nature: string; skills: string[]; levels?: { name: string; skills: string[] }[]; cases: { id: string; title: string; image: string }[]; department: string; offices: string[]; character: Character; side_effects: SideEffect[]; market_side?: "sell" | "buy" | "both" | "corp"; has_objectives?: boolean };
export type CareerSpec = Omit<CareerMeta, "cases"> & { day: string[]; deliverables: string[]; next_reading: string[]; cases: CaseSpec[]; questions: QuestionSpec[] };
export type Decision = { correct: boolean; answer: number; explanation: string };
export type AnswerEval = { id: string; score: number; covered: string[]; missing: string[]; feedback: string };
export type InterviewResult = { answers: AnswerEval[]; communication: number | null; summary: string; next_steps: string[]; scorer: "model" | "rubric"; overall: number; note: string | null; career: string };

// Older cached copies lack the newer fields; fill safe defaults so nothing crashes.
const DEFAULT_CH: Character = { kind: "analyst", hair: "short", skin: 1, accent: "" };
function fill<T extends CareerMeta>(c: T): T {
  return { ...c, department: c.department ?? "", offices: c.offices ?? [], character: c.character ?? DEFAULT_CH, side_effects: c.side_effects ?? [],
    cases: (c.cases ?? []).map((k) => ({ ...k, image: (k as { image?: string }).image ?? "" })) };
}

export const capi = {
  list: () => cachedGet<{ careers: CareerMeta[]; model_scoring: boolean }>("/v1/careers?v=2", 30 * 60_000).then((r) => ({ ...r, careers: r.careers.map(fill) })),
  get: (id: string) => cachedGet<CareerSpec>(`/v1/careers/${id}?v=2`, 30 * 60_000).then(fill),
  decide: (caseId: string, choice: number) => request<Decision>(`/v1/cases/${caseId}/decide`, { method: "POST", body: JSON.stringify({ choice }) }),
  coach: (caseId: string, question: string, name: string) =>
    request<{ answer: string; provider: string }>(`/v1/cases/${caseId}/assistant`, { method: "POST", body: JSON.stringify({ question, name }) }),
  news: (id: string) => cachedGet<{ items: CareerNews[]; source: string }>(`/v1/careers/${id}/news`, 30 * 60_000),
  guide: (caseId: string) => request<DebriefGuide>(`/v1/cases/${caseId}/guide`),
  debrief: (caseId: string, text: string, name: string) =>
    request<DebriefResult>(`/v1/cases/${caseId}/debrief`, { method: "POST", body: JSON.stringify({ text, name }) }),
  evaluate: (career: string, answers: Record<string, string>) =>
    request<InterviewResult>("/v1/interviews/evaluate", { method: "POST", body: JSON.stringify({ career, answers }) }),
};

// Cases are saved with the problem progress under "case-<id>" so they sync with an account.
export const caseKey = (id: string) => `case-${id}`;

// Best interview score per career, kept in this browser.
const IKEY = "corpus.interviews.v1";
export const loadInterviews = (): Record<string, { best: number; last: number; at: string }> => {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(localStorage.getItem(IKEY) ?? "{}"); } catch { return {}; }
};
export const saveInterview = (career: string, overall: number) => {
  const all = loadInterviews();
  all[career] = { best: Math.max(all[career]?.best ?? 0, overall), last: overall, at: new Date().toISOString() };
  localStorage.setItem(IKEY, JSON.stringify(all));
  stamp("interviews");
};

// Readiness = 50% x skills solved share + 25% x cases solved share + 25% x best interview score.
// A problem solved on any company counts for its skill.
export function readiness(c: CareerMeta, prog: Record<string, Progress>, interview: number | undefined) {
  const solvedIds = new Set(Object.entries(prog).filter(([, p]) => p?.solved).map(([k]) => k.split("@")[0]));
  const skills = c.skills.filter((s) => solvedIds.has(s)).length;
  const cases = c.cases.filter((k) => solvedIds.has(caseKey(k.id))).length;
  const iv = interview ?? 0;
  const score = 0.5 * (skills / c.skills.length) + 0.25 * (cases / Math.max(c.cases.length, 1)) + 0.25 * (iv / 100);
  return { score, skills, skillsTotal: c.skills.length, cases, casesTotal: c.cases.length, interview: interview ?? null,
    missing: c.skills.filter((s) => !solvedIds.has(s)) };
}

export const readinessWord = (s: number) => (s >= 0.8 ? "Interview ready" : s >= 0.55 ? "Nearly there" : s >= 0.25 ? "Building" : "Starting out");

// Simulation score = 50 for the right decision + 30 x share of sheets solved + 20 x share of time left.
export const simScore = (correct: boolean, solvedShare: number, timeLeftShare: number) =>
  Math.round(50 * (correct ? 1 : 0) + 30 * solvedShare + 20 * Math.max(0, timeLeftShare));
const SKEY = "corpus.sims.v1";
export const loadSims = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(SKEY) ?? "{}"); } catch { return {}; } };
export const saveSim = (id: string, score: number) => { const a = loadSims(); a[id] = Math.max(a[id] ?? 0, score); localStorage.setItem(SKEY, JSON.stringify(a)); stamp("sims"); };

export type DebriefGuide = { context: string; questions: string[]; sheets: { title: string; rows: { label: string; value: string }[] }[]; conclusion: string[]; model_answer: string; note: string };
