import { request } from "./http";

export type MCQ = { text: string; options: string[] };
export type Reasoning = { concept: string; area: string; area_label: string; skill: string; skill_label: string; tests: string; frame: MCQ; derive: string[]; choose: MCQ; theory?: Theory | null };
export type Theory = { idea: string[]; build: string[]; example: { setup: string; steps: { label: string; value: string }[]; close: string }; pitfalls: string[]; recall: MCQ[] };
export type QuizQ = MCQ & { id: string };
export type Checked = { correct: boolean; why: string; answer?: number };

export const rapi = {
  get: (pid: string) => request<Reasoning>(`/v1/problems/${pid}/reasoning`),
  quiz: (pid: string, seed: number) => request<{ concept: string; area_label: string; questions: QuizQ[] }>(`/v1/problems/${pid}/quiz?seed=${seed}`),
  check: (cid: string, part: string, choice: number) => request<Checked>(`/v1/reasoning/${cid}/check`, { method: "POST", body: JSON.stringify({ part, choice }) }),
};

const AKEY = "corpus.analysis.v1";
export const analysed = (pid: string): boolean => { try { return !!JSON.parse(localStorage.getItem(AKEY) || "{}")[pid]; } catch { return false; } };
export const markAnalysed = (pid: string) => { try { const a = JSON.parse(localStorage.getItem(AKEY) || "{}"); a[pid] = new Date().toISOString().slice(0, 10); localStorage.setItem(AKEY, JSON.stringify(a)); } catch { /* full */ } };
const QKEY = "corpus.quiz.v1";
export const quizBest = (pid: string): number | undefined => { try { return JSON.parse(localStorage.getItem(QKEY) || "{}")[pid]; } catch { return undefined; } };
export const saveQuiz = (pid: string, score: number) => { try { const a = JSON.parse(localStorage.getItem(QKEY) || "{}"); a[pid] = Math.max(a[pid] ?? 0, score); localStorage.setItem(QKEY, JSON.stringify(a)); } catch { /* full */ } };
