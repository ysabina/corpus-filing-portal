"use client";

import { ResizeBar, usePanelSize } from "@/components/Resize";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHistory, useUndoKeys } from "@/lib/undo";
import FormulaBar from "@/components/FormulaBar";
import type { GridCtl } from "@/components/Grid";
import Grid, { type Selection } from "@/components/Grid";
import SandboxDialog from "@/components/SandboxDialog";
import { display, Evaluator, isErr, parseAddr, toAddr, type Val } from "@/lib/formula";
import { api, api2, ApiError, type Backtest, type Company, type ForecastRes } from "@/lib/api";
import { addr, backtestSheet, buildWorkbook, forecastSheet, toCSV, type GridCell, type Sheet } from "@/lib/sheets";


const today = () => new Date().toISOString().slice(0, 10);
const START: Selection = { r: 2, c: 1, r2: 2, c2: 1 };

export default function WorkbookView({ onCompanies }: { onCompanies?: (c: Company[]) => void }) {
  const [companies, setCompanies] = useState<Company[]>([]);
  const gridCtl = useRef<GridCtl | null>(null);
  const inspW = usePanelSize("inspector", 320, 220, 640);
  const [draft, setDraft] = useState<string | null>(null); // the formula being typed, mirrored in the fx bar
  const [cik, setCik] = useState<string>("");
  const [asOf, setAsOf] = useState(today());
  const [showWithheld, setShowWithheld] = useState(false);
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [active, setActive] = useState(0);
  const [sel, setSel] = useState<Selection>(START);
  const [status, setStatus] = useState("Loading");
  const [error, setError] = useState<string | null>(null);
  const [sandboxOpen, setSandboxOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const view = "workbook" as string;
  const cellHist = useHistory<Record<string, Record<string, string>>>({});
  const userCells = cellHist.value, setUserCells = cellHist.set, resetCells = cellHist.reset;
  useUndoKeys(cellHist.undo, cellHist.redo);
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const [wacc, setWacc] = useState(0.08);
  const [tg, setTg] = useState(0.025);
  const [fc, setFc] = useState<ForecastRes | null>(null);
  const [fcErr, setFcErr] = useState<string | null>(null);
  const [bt, setBt] = useState<Backtest | null>(null);
  const [btMsg, setBtMsg] = useState<string | null>(null);
  const [base, setBase] = useState<Sheet[]>([]);

  const company = companies.find((c) => c.cik === cik);

  const loadCompanies = useCallback(async (select?: string) => {
    try {
      const res = await api.companies();
      setCompanies(res.companies);
      onCompanies?.(res.companies);
      setCik((cur) => select ?? (cur || res.companies[0]?.cik || ""));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Cannot reach the API. Is the backend running on port 8000?");
    }
  }, [onCompanies]);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = Number(q.get("sheet"));
    if (t >= 0 && t < 7) setActive(t);
    if (q.get("withheld") === "1") setShowWithheld(true);
    const d = q.get("as_of");
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) setAsOf(d);
    void loadCompanies(q.get("cik") ?? undefined);
  }, [loadCompanies]);

  useEffect(() => {
    if (!company || !/^\d{4}-\d{2}-\d{2}$/.test(asOf)) return;
    let cancelled = false;
    setStatus("Calculating");
    Promise.all([
      api.statement(company.cik, "income", asOf, showWithheld),
      api.statement(company.cik, "balance", asOf, showWithheld),
      api.statement(company.cik, "cashflow", asOf, showWithheld),
      api.ratios(company.cik, asOf),
    ]).then(([i, b, c, r]) => {
      if (cancelled) return;
      setBase(buildWorkbook(company, i, b, c, r, showWithheld));
      setError(null);
      setStatus("Ready");
    }).catch((e) => {
      if (cancelled) return;
      setError(e instanceof ApiError ? e.message : "Request failed");
      setStatus("Error");
    });
    return () => { cancelled = true; };
  }, [company, asOf, showWithheld]);

  useEffect(() => { setOverrides({}); setBt(null); }, [cik, asOf]);

  useEffect(() => {
    if (!company || !/^\d{4}-\d{2}-\d{2}$/.test(asOf)) return;
    let cancelled = false;
    api2.forecast(company.cik, asOf, overrides, wacc, tg).then((r) => {
      if (cancelled) return;
      setFc(r); setFcErr(null);
    }).catch((e) => { if (!cancelled) { setFc(null); setFcErr(e instanceof ApiError ? e.message : "Forecast failed"); } });
    return () => { cancelled = true; };
  }, [company, asOf, overrides, wacc, tg]);

  const fcId = fc?.id;
  const hasFc = !!fc;
  useEffect(() => {
    if (!company || !hasFc || bt) return;
    if (company.is_synthetic) { setBtMsg("Backtests run on real filings only, never on fictional data."); return; }
    api2.backtest(fcId!).then((r) => { setBt(r); setBtMsg(null); }).catch((e) => setBtMsg(e instanceof ApiError ? e.message : "Backtest failed"));
  }, [company, hasFc, fcId, bt]);

  useEffect(() => {
    if (base.length) setSheets([...base, forecastSheet(fc, fcErr), backtestSheet(bt, btMsg)]);
  }, [base, fc, fcErr, bt, btMsg]);

  const onEdit = (cell: GridCell, text: string) => {
    if (!cell.edit) return;
    const x = Number(text.replace(/[%\s,]/g, ""));
    if (!text.trim() || Number.isNaN(x)) { setToast("Enter a number, for example 12 or 12%"); return; }
    const v = x / 100;
    if (cell.edit.key === "wacc") { if (v <= tg) { setToast("WACC must exceed terminal growth"); return; } setWacc(v); }
    else if (cell.edit.key === "terminal_growth") { if (v >= wacc) { setToast("Terminal growth must be below WACC"); return; } setTg(v); }
    else setOverrides((o) => ({ ...o, [cell.edit!.key]: v }));
    setToast("Recalculated");
  };

  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 1800); return () => clearTimeout(t); } }, [toast]);

  useEffect(() => {
    if (!cik) return;
    try { resetCells(JSON.parse(localStorage.getItem(`corpus.wb.${cik}`) ?? "{}")); } catch { resetCells({}); }
  }, [cik, resetCells]);
  useEffect(() => { if (cik) localStorage.setItem(`corpus.wb.${cik}`, JSON.stringify(userCells)); }, [userCells, cik]);

  const merged = useMemo(() => {
    const byName = new Map(sheets.map((s) => [s.name, s]));
    const ev = new Evaluator({
      raw: (sh, a) => { const s = sh ? byName.get(sh) : sheets[active]; return s ? userCells[s.id]?.[a] : undefined; },
      base: (sh, a) => {
        const s = sh ? byName.get(sh) : sheets[active];
        const p = parseAddr(a);
        if (!s || !p) return sh ? { err: "#REF!" } : undefined;
        const c = s.rows[p.row]?.[p.col];
        if (!c) return null;
        return (c.unitValue ?? (c.kind === "label" || c.kind === "section" || c.kind === "header" ? c.display : null)) as Val;
      },
    });
    return sheets.map((s, i) => {
      if (i !== active) return s;
      const u = userCells[s.id] ?? {};
      const rows = s.rows.map((r) => [...r]);
      for (const [a, raw] of Object.entries(u)) {
        if (!raw?.trim()) continue;
        const p = parseAddr(a);
        if (!p) continue;
        while (rows.length <= p.row) rows.push([]);
        while (rows[p.row].length <= p.col) rows[p.row].push({ display: "", formula: "", kind: "empty" });
        const v = ev.value(null, a);
        rows[p.row][p.col] = { display: typeof v === "number" ? (Math.abs(v) >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : String(Math.round(v * 10000) / 10000)) : display(v),
          value: typeof v === "number" ? v : undefined, unitValue: typeof v === "number" ? v : undefined, formula: raw,
          kind: isErr(v) ? "error" : typeof v === "string" ? "user-text" : "user" };
      }
      return { ...s, rows };
    });
  }, [sheets, active, userCells]);

  const sheet = merged[active];
  const baseSheet = sheets[active];
  const wbEditable = (r: number, c: number) => {
    const b = baseSheet?.rows[r]?.[c];
    return !b || b.kind === "empty" || !!b.edit || !!userCells[baseSheet.id]?.[toAddr(c, r)];
  };
  const wbRaw = (r: number, c: number) => userCells[baseSheet?.id ?? ""]?.[toAddr(c, r)];
  const wbEditAt = (r: number, c: number, text: string) => {
    const b = baseSheet?.rows[r]?.[c];
    if (b?.edit) { onEdit(b, text); return; }
    if (!baseSheet) return;
    setUserCells((u) => ({ ...u, [baseSheet.id]: { ...(u[baseSheet.id] ?? {}), [toAddr(c, r)]: text } }));
  };
  const cell = sheet?.rows[sel.r]?.[sel.c];

  const stats = useMemo(() => {
    if (!sheet) return null;
    const nums: number[] = [];
    let count = 0;
    for (let r = Math.min(sel.r, sel.r2); r <= Math.max(sel.r, sel.r2); r++)
      for (let c = Math.min(sel.c, sel.c2); c <= Math.max(sel.c, sel.c2); c++) {
        const x = sheet.rows[r]?.[c];
        if (x && x.display) count++;
        if (x?.unitValue !== undefined) nums.push(x.unitValue);
      }
    if (count < 2) return null;
    const sum = nums.reduce((a, b) => a + b, 0);
    const f = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 });
    return nums.length ? { avg: f(sum / nums.length), count, sum: f(sum) } : { count };
  }, [sheet, sel]);

  const exportCsv = () => {
    if (!sheet || !company) return;
    const blob = new Blob([toCSV(sheet)], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${company.ticker ?? company.cik}_${sheet.id}_asof_${asOf}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const selLabel = sel.r === sel.r2 && sel.c === sel.c2 ? addr(sel.r, sel.c)
    : `${addr(Math.min(sel.r, sel.r2), Math.min(sel.c, sel.c2))}:${addr(Math.max(sel.r, sel.r2), Math.max(sel.c, sel.c2))}`;

  return (
    <div className="flex h-full flex-col">
      {/* Ribbon */}
      <div className="flex flex-wrap items-end gap-4 border-b border-[var(--line)] bg-[var(--surface)] px-3 py-2">
        <Group label="Company">
          <select value={cik} onChange={(e) => { setCik(e.target.value); setSel(START); }}
            className="h-7 min-w-64 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-2">
            <optgroup label="SEC filers (10-K)">
              {companies.filter((c) => !c.is_synthetic).map((c) => <option key={c.cik} value={c.cik}>{c.ticker} · {c.name}</option>)}
            </optgroup>
            <optgroup label="Fictional companies">
              {companies.filter((c) => c.is_synthetic).map((c) => <option key={c.cik} value={c.cik}>FICTIONAL · {c.name}</option>)}
            </optgroup>
          </select>
        </Group>
        <Group label="Point in time">
          <input type="date" value={asOf} max={today()} onChange={(e) => setAsOf(e.target.value)}
            className="h-7 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-2" aria-label="As-of date" />
        </Group>
        {view === "workbook" && <><Group label="Integrity">
          <label className="flex h-7 items-center gap-1.5">
            <input type="checkbox" checked={showWithheld} onChange={(e) => setShowWithheld(e.target.checked)} className="accent-[var(--accent)]" />
            Show withheld periods
          </label>
        </Group>
        <Group label="Data">
          <div className="flex gap-1.5">
            <Btn onClick={cellHist.undo} disabled={!cellHist.canUndo} title="Undo (Cmd or Ctrl+Z)">Undo</Btn>
            <Btn onClick={cellHist.redo} disabled={!cellHist.canRedo} title="Redo (Shift+Cmd or Ctrl+Z)">Redo</Btn>
            <Btn onClick={() => setSandboxOpen(true)}>New fictional company</Btn>
            <Btn onClick={exportCsv}>Export sheet (CSV)</Btn>
          </div>
        </Group>
        <Group label="Scenario">
          <div className="flex h-7 items-center gap-2">
            <Btn onClick={() => { setOverrides({}); setWacc(0.08); setTg(0.025); setToast("Drivers reset"); }}>Reset drivers</Btn>
            {(Object.keys(overrides).length > 0) && <span className="rounded-lg bg-[var(--watch-soft)] px-2 py-0.5 text-[12px] font-semibold text-[var(--watch)]">HYPOTHETICAL</span>}
          </div>
        </Group></>}

      </div>

      {company?.is_synthetic && (
        <div className="border-b border-[var(--watch-line)] bg-[var(--watch-soft)] px-3 py-1 text-[12px] font-semibold tracking-wide text-[var(--watch)]">
          FICTIONAL · This company and all of its numbers are generated. They are not from any filing.
        </div>
      )}

      {view === "workbook" && <>
      {/* Formula bar */}
      <div className="flex h-8 items-center border-b border-[var(--line)] bg-[var(--surface)]">
        <div className="flex h-full w-28 items-center border-r border-[var(--line)] px-2 text-[12px] font-medium" aria-label="Name box">{selLabel}</div>
        <div className="flex h-full w-10 items-center justify-center border-r border-[var(--line)] font-serif text-[14px] italic text-[var(--muted)]">fx</div>
        <FormulaBar ctl={gridCtl} draft={draft} text={wbRaw(sel.r, sel.c) ?? cell?.formula ?? ""} canEdit={wbEditable(sel.r, sel.c)} />
      </div>

      {/* Grid + inspector */}
      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          {error && <div className="absolute inset-x-0 top-0 z-40 border-b border-[var(--bad-line)] bg-[var(--bad-soft)] px-3 py-1.5 text-[var(--bad)]">{error}</div>}
          {sheet ? <Grid ctl={gridCtl} sheet={sheet} sel={sel} onSelect={setSel} onCopy={setToast} editable={wbEditable} rawOf={wbRaw} onEditAt={wbEditAt} onEditMany={(es) => { const drivers = es.filter((e) => baseSheet?.rows[e.r]?.[e.c]?.edit); drivers.forEach((e) => wbEditAt(e.r, e.c, e.text)); const rest = es.filter((e) => !baseSheet?.rows[e.r]?.[e.c]?.edit); if (rest.length && baseSheet) setUserCells((u) => ({ ...u, [baseSheet.id]: { ...(u[baseSheet.id] ?? {}), ...Object.fromEntries(rest.map((e) => [toAddr(e.c, e.r), e.text])) } })); }} status={false} onDraft={setDraft} />
            : <div className="p-6 text-[var(--muted)]">{error ? "" : "Loading workbook"}</div>}
        </div>
        {inspectorOpen && <ResizeBar panel={inspW} side="right" label="Resize cell inspector" />}
        {inspectorOpen && (
          <aside style={{ width: inspW.size }} className="shrink-0 overflow-auto border-l border-[var(--line)] bg-[var(--surface)]">
            <div className="flex items-center justify-between border-b border-[var(--line)] px-3 py-2">
              <span className="font-semibold">Cell inspector</span>
              <button onClick={() => setInspectorOpen(false)} className="text-[var(--muted)] hover:text-black" aria-label="Close inspector">×</button>
            </div>
            <div className="p-3">
              {cell?.inspect ? (
                <>
                  <div className="mb-2 font-semibold">{cell.inspect.title}</div>
                  <dl className="grid grid-cols-[96px_1fr] gap-x-2 gap-y-1 text-[12px]">
                    {cell.inspect.lines.map(([k, v]) => (
                      <div key={k} className="contents"><dt className="text-[var(--muted)]">{k}</dt><dd className="break-all">{v}</dd></div>
                    ))}
                  </dl>
                  {cell.inspect.detail && <p className="mt-3 whitespace-pre-line text-[12px] leading-relaxed text-[var(--ink-2)]">{cell.inspect.detail}</p>}
                  {cell.inspect.link && (
                    <a href={cell.inspect.link.href} target="_blank" rel="noopener noreferrer"
                      className="mt-3 inline-block text-[12px] text-[var(--accent)] underline">{cell.inspect.link.label}</a>
                  )}
                </>
              ) : <p className="text-[12px] text-[var(--muted)]">Select a number to see the filing, XBRL tag and accession it came from.</p>}
              {sheet?.note && <p className="mt-4 border-t border-[var(--line)] pt-3 text-[12px] text-[var(--muted)]">{sheet.note}</p>}
            </div>
          </aside>
        )}
      </div>

      {/* Sheet tabs */}
      <div className="flex h-8 items-stretch border-t border-[var(--line)] bg-[var(--header-bg)]">
        {!inspectorOpen && <button onClick={() => setInspectorOpen(true)} className="border-r border-[var(--line)] px-3 text-[12px] text-[var(--muted)] hover:bg-[var(--surface)]">Inspector</button>}
        {sheets.map((s, i) => (
          <button key={s.id} onClick={() => { setActive(i); setSel(START); }}
            className={`relative px-4 text-[12.5px] ${i === active ? "bg-[var(--surface)] font-semibold text-[var(--accent)]" : "text-[var(--ink-2)] hover:bg-[var(--line)]"}`}>
            {s.name}
            {i === active && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-t bg-[var(--accent)]" />}
          </button>
        ))}
      </div>

      </>}

      {/* Status bar */}
      <footer className="flex h-6 items-center gap-6 bg-[var(--header-bg)] px-3 text-[12px] text-[var(--ink-2)]">
        <span>{toast ?? status}</span>
        {company?.is_synthetic && <span className="font-semibold text-[var(--watch)]">FICTIONAL DATA</span>}
        <span className="flex items-center gap-3 text-[11.5px] text-[var(--muted)]">
          <span className="text-[var(--input-blue)]">Blue: reported fact</span>
          <span>Plain: formula</span>
          <span className="relative pr-2 cell-restated">Restated</span>
          <span className="cell-missing px-1">– Not reported</span>
          <span className="text-[var(--bad)]">FY *: withheld</span>
        </span>
        <span className="ml-auto flex gap-5">
          {stats && "avg" in stats && <span>Average: {stats.avg}</span>}
          {stats && <span>Count: {stats.count}</span>}
          {stats && "sum" in stats && <span>Sum: {stats.sum}</span>}
        </span>
      </footer>

      {sandboxOpen && (
        <SandboxDialog onClose={() => setSandboxOpen(false)}
          onCreated={(c) => { setSandboxOpen(false); void loadCompanies(c.cik); setSel(START); }} />
      )}
    </div>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px] text-[var(--muted)]">{label}</span>
      {children}
    </div>
  );
}

function Btn({ onClick, children, disabled, title }: { onClick: () => void; children: React.ReactNode; disabled?: boolean; title?: string }) {
  return (
    <button onClick={onClick} disabled={disabled} title={title} className="disabled:opacity-35 h-7 rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 hover:border-[var(--accent)] hover:text-[var(--accent)]">
      {children}
    </button>
  );
}
