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
