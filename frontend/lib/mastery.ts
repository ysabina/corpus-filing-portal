// Pilot: mastery is stored in this browser. With auth (phase 8) it moves to the server, scoped per user.
export type MasteryRec = { box: number; due: string; best: number; last: string };
const KEY = "corpus.mastery.v1";
const INTERVALS = [1, 3, 7, 14, 30, 60]; // days, a simple Leitner schedule

export function loadMastery(): Record<string, MasteryRec> {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { return {}; }
}

export function recordAttempt(id: string, score: number): Record<string, MasteryRec> {
  const all = loadMastery();
  const prev = all[id];
  const passed = score >= 0.66;
  const box = passed ? Math.min((prev?.box ?? -1) + 1, INTERVALS.length - 1) : 0;
  const due = new Date(Date.now() + (passed ? INTERVALS[box] : 0) * 86400000).toISOString().slice(0, 10);
  all[id] = { box: passed ? box : prev ? 0 : -1, due, best: Math.max(prev?.best ?? 0, score), last: new Date().toISOString().slice(0, 10) };
  localStorage.setItem(KEY, JSON.stringify(all));
  return all;
}

export const isMastered = (r?: MasteryRec) => !!r && r.box >= 0;
export const isDue = (r?: MasteryRec) => !!r && r.box >= 0 && r.due <= new Date().toISOString().slice(0, 10);
