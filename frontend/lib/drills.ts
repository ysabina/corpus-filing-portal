// Skill drills: market sense, process, mental maths, ethics and writing. Best scores are kept in this
// browser and synced with the account (field "drills"). Grading always happens on the server.
import { cachedGet, request } from "./http";
import { stamp } from "./sync";

export type Drill = { id: string; skill: string; skill_label: string; kind: "choice" | "order" | "number" | "write"; title: string;
  prompt: string; unit: string; limit: number; options?: string[]; fictional: boolean };
export type DrillSet = { career: string; skills: Record<string, string>; drills: Drill[]; model_scoring: boolean; notice: string };
export type Checked = { score: number; correct: boolean; answer: string | number | string[]; explain: string; in_place?: number };
export type Written = { score: number; covered: string[]; missing: string[]; feedback: string; summary: string; next_steps: string[];
  words: number; over_limit: boolean; scorer: "model" | "rubric"; note: string | null };

export const dapi = {
  list: (career: string) => cachedGet<DrillSet>(`/v1/careers/${career}/drills`, 30 * 60_000),
  check: (id: string, value: string | string[]) => request<Checked>(`/v1/drills/${id}/check`, { method: "POST", body: JSON.stringify({ value }) }),
  write: (id: string, text: string) => request<Written>(`/v1/drills/${id}/write`, { method: "POST", body: JSON.stringify({ text }) }),
};

const KEY = "corpus.drills.v1";
export const loadDrills = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { return {}; } };
export function saveBest(id: string, score: number) {
  const all = loadDrills();
  if ((all[id] ?? -1) >= score) return;
  all[id] = score;
  localStorage.setItem(KEY, JSON.stringify(all));
  stamp("drills");
}
