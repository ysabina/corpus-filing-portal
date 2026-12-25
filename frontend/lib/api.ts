export type Company = { cik: string; name: string; ticker: string | null; sic: string | null; is_synthetic: boolean };

export type FactCell = {
  value: number; fact_id?: number; raw_tag?: string; accession?: string; filed_at?: string;
  form?: string; source?: string; restated?: boolean; derived?: boolean; inputs?: number[];
};

export type StatementRow = {
  key: string; label: string; kind: "reported" | "derived" | "header"; bold: boolean;
  formula: [number, string][]; cells: (FactCell | null)[];
};

export type Check = { name: string; period_end: string; status: "passed" | "failed" | "skipped"; detail: string; concepts: string[] };

export type Statement = {
  company: Company; type: string; as_of: string;
  periods: { end: string; published: boolean }[];
  rows: StatementRow[]; checks: Check[]; notice: string;
};

export type Ratio = { key: string; label: string; formula: string; value: number | null; inputs: Record<string, number>; note: string; fmt: "pct" | "x" };
export type Ratios = { periods: string[]; ratios: Record<string, Ratio[]>; notice: string };

export class ApiError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, { ...init, headers: { "Content-Type": "application/json" } });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(body?.error?.code ?? "network", body?.error?.message ?? `HTTP ${res.status}`);
  return body as T;
}

export const api = {
  companies: () => call<{ companies: Company[]; notice: string }>("/v1/companies"),
  statement: (cik: string, type: string, asOf: string, unpublished: boolean) =>
    call<Statement>(`/v1/companies/${encodeURIComponent(cik)}/statements?type=${type}&as_of=${asOf}&include_unpublished=${unpublished}`),
  ratios: (cik: string, asOf: string) =>
    call<Ratios>(`/v1/companies/${encodeURIComponent(cik)}/ratios?as_of=${asOf}`),
  createSandbox: (params: Record<string, number | string>) =>
    call<Company>("/v1/sandbox/companies", { method: "POST", body: JSON.stringify(params) }),
};

export function filingUrl(cik: string, accession: string): string | null {
  if (!/^\d{10}$/.test(cik) || !/^[\d-]+$/.test(accession)) return null;
  return `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accession.replace(/-/g, "")}/`;
}

export type Driver = { key: string; label: string; value: number; basis: string; spread: number; support: string; overridden: boolean; history: [string, number][] };
export type ForecastOut = {
  base_year: string; years: string[]; drivers: Driver[];
  rows: Record<"low" | "base" | "high", Record<string, number[]>>;
  valuation: Record<"low" | "base" | "high", { pv_fcf: number; pv_terminal: number; enterprise_value: number; equity_value: number; terminal_share: number; steps: string[] }>;
  assumptions: { wacc: number; terminal_growth: number; net_debt: number; wacc_support: string };
  history: Record<string, [string, number | null][]>;
  notes: string[];
};
export type ForecastRes = { id: number; hypothetical: boolean; forecast: ForecastOut; notice: string };
export type BacktestRow = { cutoff: string; base_year: string; years: string[]; actual: number[] } & Record<"model" | "last_growth" | "naive", { forecast: number[]; smape: number }>;
export type Backtest = { horizon: number; rows: BacktestRow[]; summary: Record<"model" | "last_growth" | "naive", number | null>; verdict: string; baselines: Record<string, string>; notice: string };

export type ToolParam = { name: string; type: string; default: unknown; required: boolean };
export type Tool = { name: string; category: string; description: string; params: ToolParam[] };
export type ToolResult = { tool: string; value: number; formula: string; steps: string[]; extra: Record<string, number> };

export type LessonMeta = { id: string; title: string; level: number; prerequisites: string[]; unavailable: string | null };
export type LessonSection = { heading: string; text?: string; table?: { columns: string[]; rows: string[][] } };
export type LessonBody = {
  id: string; title: string; level: number; level_name: string; summary: string; formula_name: string; formula: string;
  sections: LessonSection[]; worked: string[]; assumptions: string[]; prerequisites: string[];
  questions: { id: string; prompt: string; options: string[] }[];
};
export type Graded = { score: number; results: { id: string; chosen: number | null; correct_index: number; correct: boolean; explanation: string }[] };

export const api2 = {
  forecast: (cik: string, asOf: string, overrides: Record<string, number>, wacc: number, tg: number) =>
    call<ForecastRes>("/v1/forecasts", { method: "POST", body: JSON.stringify({ cik, as_of: asOf, overrides, wacc, terminal_growth: tg }) }),
  backtest: (id: number) => call<Backtest>(`/v1/forecasts/${id}/backtest`),
  tools: () => call<{ tools: Tool[] }>("/v1/toolkit"),
  runTool: (name: string, args: Record<string, unknown>) => call<ToolResult>(`/v1/toolkit/${name}`, { method: "POST", body: JSON.stringify(args) }),
  lessons: (cik: string, asOf: string) => call<{ lessons: LessonMeta[]; levels: Record<string, string> }>(`/v1/lessons?cik=${encodeURIComponent(cik)}&as_of=${asOf}`),
  lesson: (id: string, cik: string, asOf: string) => call<{ lesson: LessonBody }>(`/v1/lessons/${id}?cik=${encodeURIComponent(cik)}&as_of=${asOf}`),
  attempt: (id: string, cik: string, asOf: string, answers: Record<string, number>) =>
    call<Graded>(`/v1/quizzes/${id}/attempts`, { method: "POST", body: JSON.stringify({ cik, as_of: asOf, answers }) }),
};
