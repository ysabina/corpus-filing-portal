import type { Desk } from "./desk";
import { request } from "./http";

export type SQ = { id: string; text: string; options: string[]; unit: string; kind: "choice" | "number" };
export type Series = { name: string; values: number[] };
export type ChartTask = { id: string; kind: "pick" | "slider"; text: string; x: (string | number)[]; series: Series[]; x_label: string; y_label: string; ref_y: number | null; unit: string };
export type Field = { id: string; label: string; hint: string };
export type Stage =
  | { key: "analyze"; title: string; data: { columns: string[]; rows: (string | number)[][]; note: string }; chart: { x: string[]; series: Series[]; y_label: string } | null; questions: SQ[] }
  | { key: "document"; title: string; prompt: string; fields: Field[]; rubric: string[] }
  | { key: "construct"; title: string; problems: string[] }
  | { key: "graph"; title: string; tasks: ChartTask[] }
  | { key: "present"; title: string; fields: Field[]; rubric: string[]; decision: SQ };
export type StudySpec = { id: string; career: string; title: string; fictional: boolean; situation: string; sources: { name: string; url: string }[]; stages: Stage[]; desk?: Desk };
export type CheckRes = { results: { id: string; correct: boolean; why?: string; answer?: number }[]; passed: boolean };
export type WriteRes = { score: number; covered: string[]; missing: string[]; feedback: string; scorer: string };

export type StudyState = {
  passed: Record<string, boolean>;
  answers: Record<string, string>;
  results: Record<string, { correct: boolean; why?: string }>;
  fields: Record<string, string>;
  reviews: Record<string, WriteRes>;
};
const KEY = (id: string) => `corpus.study.${id}`;
export const emptyState = (): StudyState => ({ passed: {}, answers: {}, results: {}, fields: {}, reviews: {} });
export const loadStudy = (id: string): StudyState => {
  try { return { ...emptyState(), ...JSON.parse(localStorage.getItem(KEY(id)) || "{}") }; } catch { return emptyState(); }
};
export const saveStudy = (id: string, s: StudyState) => { try { localStorage.setItem(KEY(id), JSON.stringify(s)); } catch { /* storage full */ } };

export const sapi = {
  list: (career: string) => request<{ studies: { id: string; title: string; fictional: boolean; side?: import("./desk").Side; tier?: import("./desk").Tier }[] }>(`/v1/careers/${career}/studies`),
  get: (id: string) => request<StudySpec>(`/v1/studies/${id}`),
  check: (id: string, stage: string, answers: Record<string, string | number>) =>
    request<CheckRes>(`/v1/studies/${id}/check`, { method: "POST", body: JSON.stringify({ stage, answers }) }),
  write: (id: string, stage: string, fields: Record<string, string>) =>
    request<WriteRes>(`/v1/studies/${id}/write`, { method: "POST", body: JSON.stringify({ stage, fields }) }),
};

// Stage progress per study, written by the case-study view and read by the roadmap.
const PKEY = "corpus.studyprog.v1";
export const studyProg = (id: string): { n: number; total: number } | undefined => { try { return JSON.parse(localStorage.getItem(PKEY) || "{}")[id]; } catch { return undefined; } };
export const saveStudyProg = (id: string, n: number, total: number) => { try { const a = JSON.parse(localStorage.getItem(PKEY) || "{}"); a[id] = { n, total }; localStorage.setItem(PKEY, JSON.stringify(a)); } catch { /* full */ } };
