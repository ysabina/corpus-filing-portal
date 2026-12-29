import { cachedGet, request } from "./http";

export type Coverage = number | null;
export type PCompany = { cik: string; name: string; ticker: string | null; is_synthetic: boolean };
export type ProblemMeta = { id: string; title: string; difficulty: "Easy" | "Medium" | "Hard" | "Expert" | "Professional"; track: string; pattern: string; fictional: boolean; unlocks: string; company: PCompany | null; data_coverage: Coverage; concept?: string; area?: string; area_label?: string; skill?: string; tests?: string };
export type CellSpec = { v: string | number | null; kind: "label" | "section" | "header" | "note" | "given" | "target"; fmt?: string; bold?: boolean; source?: Record<string, string | number> | null };
export type ProblemSpec = Omit<ProblemMeta, "company"> & {
  company: PCompany;
  as_of: string; brief: string; cells: Record<string, CellSpec>; col_widths: number[];
  targets: { addr: string; label: string; fmt: string; hint: string }[];
  background: { title: string; text: string; animation: string }[];
  reference: { name: string; formula: string; tex?: string | null; where?: string | null }[]; notice: string;
  quote?: { quote_id: number; price: number; currency: string | null; market_time: string | null; source: string } | null;
};
// company mode: a problem built on one catalogue company, graded against the same stored quote
export type PCtx = { cik?: string; quoteId?: number | null };
const qs = (c?: PCtx) => (c?.cik ? `?cik=${c.cik}${c.quoteId ? `&quote_id=${c.quoteId}` : ""}` : "");
const extra = (c?: PCtx) => (c?.cik ? { cik: c.cik, quote_id: c.quoteId ?? null } : {});
export const progressKey = (id: string, cik?: string) => (cik ? `${id}@${cik}` : id);
export type Interp = { shows: string; used_for: string; decision: string; health: { label: string; level: "good" | "watch" | "bad" | "info" }; why: string[] };
export type GradeRes = { solved: boolean; correct: number; total: number; results: { addr: string; label: string; correct: boolean; submitted: number | null; expected?: number; solution?: string }[]; interpretation?: Interp };
export type AssistantRes = { answer: string; highlights: string[]; kind: string; provider: string; cached: boolean; notice?: string };

const call = request;

export const papi = {
  list: () => cachedGet<{ problems: ProblemMeta[]; data_ranking: { ticker: string; name: string; coverage: number }[] }>("/v1/problems", 5 * 60_000),
  get: (id: string, c?: PCtx) => call<ProblemSpec>(`/v1/problems/${id}${qs(c)}`),
  submit: (id: string, asOf: string, values: Record<string, number | null>, reveal = false, c?: PCtx) =>
    call<GradeRes>(`/v1/problems/${id}/submit`, { method: "POST", body: JSON.stringify({ as_of: asOf, values, reveal, ...extra(c) }) }),
  ask: (id: string, asOf: string, question: string, focus: string | null, values: Record<string, number | null>, c?: PCtx) =>
    call<AssistantRes>(`/v1/problems/${id}/assistant`, { method: "POST", body: JSON.stringify({ as_of: asOf, question, focus, values, ...extra(c) }) }),
  picture: (cik: string) => call<Picture>(`/v1/companies/${encodeURIComponent(cik)}/picture`),
};

export type PicRow = Record<string, number | string | null> & { year: string };
export type Picture = { company: PCompany; rows: PicRow[]; forecast: { years: string[]; low: number[]; base: number[]; high: number[]; valuation: Record<string, number> } | null };

// ---------------------------------------------------------------- progress (browser storage, pilot)
export type Progress = { solved: boolean; revealed: boolean; attempts: number; kpi?: boolean; bestSecs?: number; interpretation?: Interp; company?: string; ticker?: string; solvedAt?: string };
const PKEY = "corpus.problems.v1";
export const loadProgress = (): Record<string, Progress> => {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(localStorage.getItem(PKEY) ?? "{}"); } catch { return {}; }
};
export const saveProgress = (id: string, p: Partial<Progress>) => {
  const all = loadProgress();
  const base: Progress = { solved: false, revealed: false, attempts: 0 };
  all[id] = Object.assign(base, all[id], p);
  localStorage.setItem(PKEY, JSON.stringify(all));
  window.dispatchEvent(new CustomEvent(PROGRESS_SAVED, { detail: { key: id, data: all[id] } }));
  return all;
};
export const PROGRESS_SAVED = "corpus:progress";
// same rules as the server: solved and revealed never flip back, attempts take the larger count
export function mergeProgress(a: Progress | undefined, b: Progress | undefined): Progress {
  const x = a ?? { solved: false, revealed: false, attempts: 0 }, y = b ?? { solved: false, revealed: false, attempts: 0 };
  const src = x.solved ? x : y.solved ? y : undefined;
  const best = [x.bestSecs, y.bestSecs].filter((v): v is number => typeof v === "number" && v > 0);
  return { solved: x.solved || y.solved, revealed: x.revealed || y.revealed, attempts: Math.max(x.attempts || 0, y.attempts || 0),
    kpi: !!(x.kpi || y.kpi), ...(best.length ? { bestSecs: Math.min(...best) } : {}),
    ...(src ? { interpretation: src.interpretation, company: src.company, ticker: src.ticker, solvedAt: src.solvedAt } : {}) };
}
export const replaceProgress = (all: Record<string, Progress>) => localStorage.setItem(PKEY, JSON.stringify(all));
export const loadCells = (id: string, cik: string): Record<string, string> => {
  try { return JSON.parse(localStorage.getItem(`corpus.cells.v1.${id}.${cik}`) ?? "{}"); } catch { return {}; }
};
export const saveCells = (id: string, cik: string, cells: Record<string, string>) => localStorage.setItem(`corpus.cells.v1.${id}.${cik}`, JSON.stringify(cells));

export function fmtSpec(v: number, fmt?: string): string {
  if (!Number.isFinite(v)) return "#NUM!";
  switch (fmt) {
    case "usd_m": { const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }); return v < 0 ? `(${s})` : s; }
    case "pct": return `${(v * 100).toFixed(2)}%`;
    case "x": return `${v.toFixed(2)}x`;
    case "days": return v.toFixed(1);
    case "num": return Number.isInteger(v) ? String(v) : v.toFixed(4);
    default: return Math.abs(v) >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : String(Math.round(v * 10000) / 10000);
  }
}

// Difficulty is a level, not a status, so it carries no colour; the level number does the work.
export const DIFF_STYLE: Record<string, string> = { Easy: "text-[var(--ink-2)]", Medium: "text-[var(--ink-2)]", Hard: "text-[var(--ink-2)]", Expert: "text-[var(--ink-2)]", Professional: "text-[var(--ink-2)]" };
export const LEVEL: Record<string, number> = { Easy: 1, Medium: 2, Hard: 3, Expert: 4, Professional: 5 };
export const HEALTH_STYLE: Record<string, string> = {
  good: "bg-[var(--good-soft)] text-[var(--good)]", watch: "bg-[var(--watch-soft)] text-[var(--watch)]",
  bad: "bg-[var(--bad-soft)] text-[var(--bad)]", info: "bg-[var(--accent-soft)] text-[var(--accent-ink)]",
};
