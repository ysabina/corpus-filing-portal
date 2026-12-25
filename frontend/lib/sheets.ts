import { filingUrl, type Check, type Company, type Ratio, type Ratios, type Statement } from "./api";

export type CellKind =
  | "label" | "section" | "header" | "subheader" | "reported" | "derived" | "ratio"
  | "missing" | "withheld" | "pass" | "fail" | "skip" | "empty";

export type Inspect = {
  title: string;
  lines: [string, string][];
  link?: { href: string; label: string };
  detail?: string;
};

export type GridCell = {
  display: string;
  value?: number;      // underlying number (USD for statements, ratio for ratios)
  unitValue?: number;  // number as displayed (USD millions, %, x) for status bar sums
  formula: string;
  kind: CellKind;
  bold?: boolean;
  restated?: boolean;
  inspect?: Inspect;
};

export type Sheet = { id: string; name: string; rows: GridCell[][]; colWidths: number[]; note?: string };

export const SHEET_NAMES = {
  income: "Income Statement",
  balance: "Balance Sheet",
  cashflow: "Cash Flow",
  ratios: "Ratios",
  checks: "Integrity Checks",
} as const;

export function colLetter(i: number): string {
  let s = "";
  let n = i;
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}

export const addr = (r: number, c: number) => `${colLetter(c)}${r + 1}`;
const ref = (sheet: string, r: number, c: number) => `'${sheet}'!${addr(r, c)}`;

export function fmtMillions(v: number): string {
  const m = v / 1e6;
  const abs = Math.abs(m);
  const s = abs.toLocaleString("en-US", { maximumFractionDigits: abs < 10 && abs !== 0 ? 1 : 0, minimumFractionDigits: 0 });
  return m < 0 ? `(${s})` : s;
}

export function fmtRatio(v: number, fmt: "pct" | "x"): string {
  if (fmt === "pct") {
    const p = (v * 100).toFixed(1);
    return v < 0 ? `(${p.slice(1)}%)` : `${p}%`;
  }
  return `${v.toFixed(2)}x`;
}

function fyLabel(end: string): string {
  return `FY${end.slice(0, 4)}`;
}

const DATA_ROW0 = 2; // rows 1-2 are headers (FY label, period end)

type AddrMap = Map<string, { sheet: string; row: number }>;

function header(periods: { end: string; published: boolean }[], first: string): GridCell[][] {
  return [
    [{ display: first, formula: first, kind: "header" },
      ...periods.map((p) => ({
        display: p.published ? fyLabel(p.end) : `${fyLabel(p.end)} *`,
        formula: fyLabel(p.end), kind: "header" as CellKind,
        inspect: p.published ? undefined : {
          title: `${fyLabel(p.end)} withheld`,
          lines: [] as [string, string][],
          detail: "At least one integrity check failed for this period, so the statement is not published. Turn on 'Show withheld periods' to view the values, or see the Integrity Checks sheet.",
        },
      }))],
    [{ display: "Period end", formula: "Period end", kind: "subheader" },
      ...periods.map((p) => ({ display: p.end, formula: p.end, kind: "subheader" as CellKind }))],
  ];
}

function statementSheet(st: Statement, company: Company, addrs: AddrMap, showWithheld: boolean): Sheet {
  const name = SHEET_NAMES[st.type as "income" | "balance" | "cashflow"];
  const rows = header(st.periods, "USD millions");
  st.rows.forEach((r, i) => {
    const rowIdx = DATA_ROW0 + i;
    if (!addrs.has(r.key)) addrs.set(r.key, { sheet: name, row: rowIdx });
  });
  st.rows.forEach((r) => {
    const line: GridCell[] = [{
      display: r.label, formula: r.label, kind: r.kind === "header" ? "section" : "label", bold: r.bold || r.kind === "header",
    }];
    r.cells.forEach((cell, j) => {
      const col = j + 1;
      const period = st.periods[j];
      if (r.kind === "header") {
        line.push({ display: "", formula: "", kind: "empty" });
        return;
      }
      if (!period.published && !showWithheld) {
        line.push({ display: "withheld", formula: "", kind: "withheld",
          inspect: { title: `${r.label}, ${fyLabel(period.end)}`, lines: [], detail: "Withheld: this period failed an integrity check." } });
        return;
      }
      if (!cell) {
        line.push({ display: "–", formula: "", kind: "missing",
          inspect: { title: `${r.label}, ${fyLabel(period.end)}`, lines: [["Status", "Not reported"]],
            detail: "The filing data does not report this line item for this period. It is left empty and flagged, never filled from a weaker source." } });
        return;
      }
      if (r.kind === "derived") {
        const terms = r.formula.map(([sign, concept], k) => {
          const a = addrs.get(concept);
          const target = a ? (a.sheet === name ? addr(a.row, col) : ref(a.sheet, a.row, col)) : concept;
          return `${k === 0 ? (sign < 0 ? "-" : "") : sign < 0 ? "-" : "+"}${target}`;
        });
        line.push({ display: fmtMillions(cell.value), value: cell.value, unitValue: cell.value / 1e6,
          formula: `=${terms.join("")}`, kind: "derived", bold: r.bold,
          inspect: { title: `${r.label}, ${fyLabel(period.end)}`,
            lines: [["Type", "Formula (computed in code)"], ["Value (USD)", cell.value.toLocaleString("en-US")],
              ["Input fact IDs", (cell.inputs ?? []).join(", ")]] } });
        return;
      }
      const link = cell.accession ? filingUrl(company.cik, cell.accession) : null;
      line.push({
        display: fmtMillions(cell.value), value: cell.value, unitValue: cell.value / 1e6,
        formula: cell.source === "synthetic"
          ? `=SYNTHETIC("${r.key}", "${period.end}")`
          : `=FACT("${cell.raw_tag}", "${cell.accession}")`,
        kind: "reported", bold: r.bold, restated: cell.restated,
        inspect: {
          title: `${r.label}, ${fyLabel(period.end)}`,
          lines: [
            ["Value (USD)", cell.value.toLocaleString("en-US")],
            ["XBRL tag", cell.raw_tag ?? ""],
            ["Source", cell.source ?? ""],
            ["Form", cell.form ?? ""],
            ["Accession", cell.accession ?? ""],
            ["Filed", cell.filed_at ?? ""],
            ["Fact ID", String(cell.fact_id ?? "")],
            ["Restated", cell.restated ? "Yes, an earlier filing reported a different value" : "No"],
          ],
          link: link ? { href: link, label: "Open filing on SEC EDGAR" } : undefined,
        },
      });
    });
    rows.push(line);
  });
  return { id: st.type, name, rows, colWidths: [300, ...st.periods.map(() => 118)] };
}

function ratioSheet(rt: Ratios, st: Statement, addrs: AddrMap): Sheet {
  const name = SHEET_NAMES.ratios;
  const periods = st.periods.filter((p) => rt.periods.includes(p.end));
  const rows = header(periods, "Ratio");
  const keys = (rt.ratios[rt.periods[0]] ?? []).map((r) => r.key);
  const ratioRow = new Map(keys.map((k, i) => [k, DATA_ROW0 + i]));
  const colOf = (end: string) => periods.findIndex((p) => p.end === end) + 1;

  const toFormula = (r: Ratio, col: number) =>
    "=" + r.formula.replace(/ x /g, "*").replace(/ \/ /g, "/")
      .replace(/avg ([a-z_]+)/g, (_, c: string) => {
        const a = addrs.get(c);
        return a && col > 1 ? `AVERAGE(${ref(a.sheet, a.row, col - 1)}:${addr(a.row, col)})` : `AVERAGE(${c})`;
      })
      .replace(/\b([a-z_]+)\b/g, (m: string) => {
        if (ratioRow.has(m)) return addr(ratioRow.get(m)!, col);
        const a = addrs.get(m);
        return a ? ref(a.sheet, a.row, col) : m;
      })
      ;

  keys.forEach((k) => {
    const first = rt.ratios[rt.periods[0]].find((r) => r.key === k)!;
    const line: GridCell[] = [{ display: first.label, formula: first.label, kind: "label",
      bold: k === "roe" || k === "dupont_roe" }];
    periods.forEach((p) => {
      const r = (rt.ratios[p.end] ?? []).find((x) => x.key === k);
      const col = colOf(p.end);
      if (!r || r.value === null) {
        line.push({ display: "–", formula: r ? toFormula(r, col) : "", kind: "missing",
          inspect: { title: `${first.label}, ${fyLabel(p.end)}`, lines: [["Formula", first.formula]], detail: r?.note || "Input not reported" } });
        return;
      }
      line.push({
        display: fmtRatio(r.value, r.fmt), value: r.value, unitValue: r.fmt === "pct" ? r.value * 100 : r.value,
        formula: toFormula(r, col), kind: "ratio", bold: k === "roe" || k === "dupont_roe",
        inspect: { title: `${r.label}, ${fyLabel(p.end)}`,
          lines: [["Definition", r.formula], ["Value", r.value.toPrecision(6)],
            ...Object.entries(r.inputs).map(([kk, id]) => {
              const [c, d] = kk.split("@");
              return [c.replace(/_/g, " "), `fact ${id} (${d})`] as [string, string];
            }),
            ...(r.note ? [["Note", r.note] as [string, string]] : [])] },
      });
    });
    rows.push(line);
  });
  return { id: "ratios", name, rows, colWidths: [300, ...periods.map(() => 118)],
    note: "Every ratio is computed in code from the facts on the statement sheets." };
}

const CHECK_LABELS: Record<string, string> = {
  assets_equal_liabilities_plus_equity_total: "Assets = Total liabilities and equity",
  total_assets_total: "Assets = Total liabilities and equity",
  assets_equal_liabilities_plus_equity: "Assets = Liabilities + Equity",
  gross_profit_subtotal: "Revenue - Cost of revenue = Gross profit",
  cash_flow_sections_sum: "CFO + CFI + CFF + FX = Change in cash",
  cash_change_matches_balance_sheet: "Cash flow change = Balance sheet change",
  net_income_is_equals_cf: "Net income (IS) = Net income (CF)",
  quarters_sum_to_annual: "Quarters sum to annual",
};

function checksSheet(st: Statement): Sheet {
  const rows = header(st.periods, "Check");
  const names: string[] = [];
  st.checks.forEach((c) => {
    const n = CHECK_LABELS[c.name] ?? c.name;
    if (!names.includes(n)) names.push(n);
  });
  names.forEach((n) => {
    const line: GridCell[] = [{ display: n, formula: n, kind: "label" }];
    st.periods.forEach((p) => {
      const c: Check | undefined = st.checks.find((x) => (CHECK_LABELS[x.name] ?? x.name) === n && x.period_end === p.end);
      if (!c) { line.push({ display: "", formula: "", kind: "empty" }); return; }
      const kind: CellKind = c.status === "passed" ? "pass" : c.status === "failed" ? "fail" : "skip";
      line.push({ display: c.status === "passed" ? "Pass" : c.status === "failed" ? "Fail" : "Skip",
        formula: `=CHECK("${c.name}", "${c.period_end}")`, kind,
        inspect: { title: `${n}, ${fyLabel(p.end)}`, lines: [["Status", c.status], ["Concepts", c.concepts.join(", ")]], detail: c.detail } });
    });
    rows.push(line);
  });
  const failed = st.checks.filter((c) => c.status === "failed").length;
  return { id: "checks", name: SHEET_NAMES.checks, rows, colWidths: [320, ...st.periods.map(() => 118)],
    note: `${st.checks.length} checks run, ${failed} failed. A period with a failed check is withheld from the statements.` };
}

export function buildWorkbook(company: Company, income: Statement, balance: Statement, cashflow: Statement, ratios: Ratios, showWithheld = false): Sheet[] {
  const addrs: AddrMap = new Map();
  const sheets = [income, balance, cashflow].map((s) => statementSheet(s, company, addrs, showWithheld));
  return [...sheets, ratioSheet(ratios, income, addrs), checksSheet(income)];
}

export function toTSV(sheet: Sheet, r1: number, c1: number, r2: number, c2: number): string {
  const out: string[] = [];
  for (let r = r1; r <= r2; r++) {
    const line: string[] = [];
    for (let c = c1; c <= c2; c++) {
      const cell = sheet.rows[r]?.[c];
      line.push(cell?.unitValue !== undefined ? String(cell.unitValue) : cell?.display ?? "");
    }
    out.push(line.join("\t"));
  }
  return out.join("\n");
}

export function toCSV(sheet: Sheet): string {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return sheet.rows.map((row) => row.map((c) => esc(c.unitValue !== undefined ? String(c.unitValue) : c.display)).join(",")).join("\n");
}
