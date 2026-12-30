"use client";

import { ResizeBar, usePanelSize } from "@/components/Resize";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Animation from "@/components/Animation";
import FormulaBar from "@/components/FormulaBar";
import type { GridCtl } from "@/components/Grid";
import Grid, { type Selection } from "@/components/Grid";
import LineScene from "@/components/LineScene";
import Tex from "@/components/Tex";
import ChatText from "@/components/ChatText";
import Explorer from "@/components/Explorer";
import Modal from "@/components/Modal";
import Analyze from "@/components/Analyze";
import FnHelp from "@/components/FnHelp";
import QuizNext from "@/components/QuizNext";
import { ApiError, filingUrl } from "@/lib/api";
import { display, Evaluator, isErr, parseAddr, toAddr, type Val } from "@/lib/formula";
import { useHistory, useUndoKeys } from "@/lib/undo";
import { fmtSpec, HEALTH_STYLE, LEVEL, loadCells, papi, progressKey, saveCells, saveProgress, type GradeRes, type ProblemSpec } from "@/lib/problems";
import type { GridCell, Sheet } from "@/lib/sheets";

type Msg = { role: "user" | "assistant"; text: string; provider?: string; cached?: boolean; notice?: string };

// A custom source lets other features (your own statement) reuse the workspace without the problem API.
export type WorkspaceSource = { get: () => Promise<ProblemSpec>; submit: (values: Record<string, number | null>, reveal: boolean) => Promise<GradeRes> };
export type DockTab = { key: string; label: string; render: (sheet: Sheet | null) => ReactNode };
export default function ProblemWorkspace({ id, onBack, onSolved, cik, backLabel = "Problems", source, dock, dockTab, onDockTab, top, kpiMinutes = 30, noHints = false, onGraded }:
  { id: string; onBack: () => void; onSolved: () => void; cik?: string; backLabel?: string; source?: WorkspaceSource;
    dock?: DockTab[]; dockTab?: string; onDockTab?: (k: string) => void; top?: ReactNode; kpiMinutes?: number; noHints?: boolean; onGraded?: (g: GradeRes) => void }) {
  const t0 = useRef(Date.now());
  const [unlocked, setUnlocked] = useState(true);
  const [quizOpen, setQuizOpen] = useState(false);
  useEffect(() => { if (!unlocked) setBriefOpen(true); }, [unlocked]);  
  const [fnOpen, setFnOpen] = useState(false);
  const [tabOwn, setTabOwn] = useState(dock?.length ? dock[0].key : "assistant");
  const tab = dockTab ?? tabOwn;
  const setTab = (k: string) => { setTabOwn(k); onDockTab?.(k); };
  const gridCtl = useRef<GridCtl | null>(null);
  const [vizOpen, setVizOpen] = useState(false);
  const briefW = usePanelSize("brief", 320, 220, 560);
  const askW = usePanelSize("assistant", 384, 280, 720);
  const [draft, setDraft] = useState<string | null>(null); // the formula being typed, mirrored in the fx bar
  const ctx = (s: ProblemSpec | null) => (cik ? { cik, quoteId: s?.quote?.quote_id ?? null } : undefined);
  const [spec, setSpec] = useState<ProblemSpec | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const hist = useHistory<Record<string, string>>({});
  const user = hist.value, setUser = hist.set;
  useUndoKeys(hist.undo, hist.redo);
  const [sel, setSel] = useState<Selection>({ r: 0, c: 1, r2: 0, c2: 1 });
  const [bgIdx, setBgIdx] = useState<number | null>(null);
  const [animTab, setAnimTab] = useState<"story" | "diagram">("story");
  const [grade, setGrade] = useState<GradeRes | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [refOpen, setRefOpen] = useState(true);
  const [refDock, setRefDockState] = useState(true);
  useEffect(() => { const v = localStorage.getItem("corpus.refdock"); if (v) setRefDockState(v === "1"); }, []);
  const setRefDock = (d: boolean) => { setRefDockState(d); localStorage.setItem("corpus.refdock", d ? "1" : "0"); };
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  // The Formulas box can be dragged anywhere inside the sheet area; null means the default top-right spot.
  const sheetArea = useRef<HTMLDivElement>(null);
  const refBox = useRef<HTMLDivElement>(null);
  const [refPos, setRefPos] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem("corpus.formulas.pos") ?? "null");
      if (v && Number.isFinite(v.x) && Number.isFinite(v.y)) setRefPos({ x: v.x, y: v.y });
    } catch { localStorage.removeItem("corpus.formulas.pos"); }
  }, []);
  const placeRef = useCallback((x: number, y: number, save = false) => {
    const area = sheetArea.current, box = refBox.current;
    if (!area || !box) return;
    const p = { x: Math.max(0, Math.min(x, area.clientWidth - box.offsetWidth)), y: Math.max(0, Math.min(y, area.clientHeight - 40)) };
    setRefPos(p);
    if (save) localStorage.setItem("corpus.formulas.pos", JSON.stringify(p));
  }, []);
  // Keep the box reachable when the sheet area shrinks (window resize, assistant panel opening, smaller screen than last time).
  useEffect(() => {
    const area = sheetArea.current;
    if (!area || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setRefPos((p) => {
      const box = refBox.current;
      if (!p || !box) return p;
      const x = Math.max(0, Math.min(p.x, area.clientWidth - box.offsetWidth)), y = Math.max(0, Math.min(p.y, area.clientHeight - 40));
      return x === p.x && y === p.y ? p : { x, y };
    }));
    ro.observe(area);
    return () => ro.disconnect();
  }, [spec]);
  const resetRef = () => { setRefPos(null); localStorage.removeItem("corpus.formulas.pos"); };
  const startDrag = (e: React.PointerEvent) => {
    const area = sheetArea.current, box = refBox.current;
    if (!area || !box || e.button !== 0) return;
    const a = area.getBoundingClientRect(), b = box.getBoundingClientRect();
    drag.current = { dx: e.clientX - b.left, dy: e.clientY - b.top };
    placeRef(b.left - a.left, b.top - a.top);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const moveDrag = (e: React.PointerEvent) => {
    const area = sheetArea.current;
    if (!drag.current || !area) return;
    const a = area.getBoundingClientRect();
    placeRef(e.clientX - a.left - drag.current.dx, e.clientY - a.top - drag.current.dy);
  };
  const endDrag = () => {
    if (drag.current) setRefPos((p) => { if (p) localStorage.setItem("corpus.formulas.pos", JSON.stringify(p)); return p; });
    drag.current = null;
  };
  const keyMove = (e: React.KeyboardEvent) => {
    const area = sheetArea.current, box = refBox.current;
    if (!area || !box) return;
    const step = e.shiftKey ? 64 : 16;
    const cur = refPos ?? { x: area.clientWidth - box.offsetWidth - 12, y: 12 };
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (d[e.key]) { e.preventDefault(); placeRef(cur.x + d[e.key][0], cur.y + d[e.key][1], true); }
    else if (e.key === "Home") { e.preventDefault(); resetRef(); }
  };
  const [briefOpen, setBriefOpen] = useState(true);
  // Full mode: opening a problem hides the app menu so the sheet takes the window. Saved per browser.
  const [full, setFull] = useState(true);
  const [barOpen, setBarOpen] = useState(true);
  useEffect(() => { const v = localStorage.getItem("corpus.sheet.full"); if (v === "0") setFull(false); }, []);
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("corpus:focus", { detail: full }));
    return () => { window.dispatchEvent(new CustomEvent("corpus:focus", { detail: false })); };
  }, [full]);
  const toggleFull = () => setFull((f) => { localStorage.setItem("corpus.sheet.full", f ? "0" : "1"); return !f; });
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t?.closest?.("input, textarea, select")) return;
      if (e.key === "\\" && !e.metaKey && !e.ctrlKey) { e.preventDefault(); toggleFull(); }
    };
    window.addEventListener("keydown", on); return () => window.removeEventListener("keydown", on);
  }, []);
  const [askOpen, setAskOpen] = useState(!!dock?.length);
  const [keysOpen, setKeysOpen] = useState(false);
  const keysRef = useRef<{ jump: (d: 1 | -1) => void; submit: () => void; hint: () => void; ask: () => void } | null>(null);
  useEffect(() => {
    // Fast-work shortcuts. Alt combinations never collide with typing into a cell.
    const on = (e: KeyboardEvent) => {
      const k = keysRef.current;
      if (!k) return;
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); k.submit(); return; }
      if (!e.altKey || e.metaKey || e.ctrlKey) return;
      const act = ({ KeyN: () => k.jump(e.shiftKey ? -1 : 1), KeyH: k.hint, KeyA: k.ask, Slash: () => setKeysOpen((o) => !o) } as Record<string, () => void>)[e.code];
      if (act) { e.preventDefault(); e.stopPropagation(); act(); }
    };
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  }, []);
  const layout = briefOpen && askOpen ? "coach" : briefOpen ? "guided" : !askOpen ? "focus" : "custom";
  const setLayout = useCallback((l: "guided" | "focus" | "coach") => { setBriefOpen(l !== "focus"); setAskOpen(l === "coach"); }, []);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!e.altKey || e.metaKey || e.ctrlKey) return;
      const l = ({ Digit1: "guided", Digit2: "focus", Digit3: "coach" } as const)[e.code as "Digit1"];
      if (l) { e.preventDefault(); setLayout(l); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [setLayout]);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [thinking, setThinking] = useState(false);
  const [q, setQ] = useState("");
  const [hl, setHl] = useState<Set<string>>(new Set());
  const [hints, setHints] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<string | null>(null);
  const chatEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (source ? source.get() : papi.get(id, cik ? { cik } : undefined)).then((s) => {
      setSpec(s);
      hist.reset(loadCells(id, s.company.cik));
      const seen = localStorage.getItem(`corpus.bg.${id}`);
      if (!seen) { setBgIdx(0); localStorage.setItem(`corpus.bg.${id}`, "1"); }
      const first = parseAddr(s.targets[0]?.addr ?? "B2");
      if (first) setSel({ r: first.row, c: first.col, r2: first.row, c2: first.col });
    }).catch((e) => setErr(e instanceof ApiError ? e.message : "Could not load the problem"));
  }, [id, cik]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (spec) saveCells(id, spec.company.cik, user); }, [user, spec, id]);
  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, thinking]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 1800); return () => clearTimeout(t); } }, [toast]);

  const targetSet = useMemo(() => new Set(spec?.targets.map((t) => t.addr) ?? []), [spec]);
  const evaluator = useMemo(() => {
    if (!spec) return null;
    return new Evaluator({
      raw: (_s, a) => (spec.cells[a]?.kind === "given" ? undefined : user[a]),
      base: (_s, a) => { const c = spec.cells[a]; if (!c) return undefined; return c.kind === "given" ? (c.v as number) : c.kind === "target" ? null : (c.v as Val); },
    });
  }, [spec, user]);

  const values = useMemo(() => {
    const out: Record<string, number | null> = {};
    if (!spec || !evaluator) return out;
    for (const t of spec.targets) { const v = evaluator.value(null, t.addr); out[t.addr] = typeof v === "number" && Number.isFinite(v) ? v : null; }
    return out;
  }, [spec, evaluator]);

  const status = useMemo(() => new Map(grade?.results.map((r) => [r.addr, r.correct]) ?? []), [grade]);

  const sheet: Sheet | null = useMemo(() => {
    if (!spec || !evaluator) return null;
    let maxR = 0, maxC = spec.col_widths.length - 1;
    const addrs = new Set([...Object.keys(spec.cells), ...Object.keys(user).filter((a) => user[a]?.trim())]);
    for (const a of addrs) { const p = parseAddr(a); if (p) { maxR = Math.max(maxR, p.row); maxC = Math.max(maxC, p.col); } }
    const rows: GridCell[][] = [];
    for (let r = 0; r <= maxR; r++) {
      const line: GridCell[] = [];
      for (let c = 0; c <= maxC; c++) {
        const a = toAddr(c, r);
        const cs = spec.cells[a];
        const raw = user[a];
        if (cs?.kind === "given") {
          const v = cs.v as number;
          const s = cs.source ?? {};
          const link = s.accession && /^\d{10}$/.test(spec.company.cik) ? filingUrl(spec.company.cik, String(s.accession)) : (typeof s.url === "string" && /^https:\/\/(home\.treasury\.gov|www\.federalreserve\.gov|www\.eia\.gov)\//.test(s.url) ? s.url : null);
          line.push({ display: fmtSpec(v, cs.fmt), value: v, unitValue: v, kind: "given", bold: cs.bold,
            formula: s.tag ? `=FACT("${s.tag}", "${s.accession}")` : String(v),
            inspect: { title: "Given input", lines: [["Value", fmtSpec(v, cs.fmt)], ...(s.tag ? [["XBRL tag", String(s.tag)], ["Accession", String(s.accession)], ["Filed", String(s.filed)], ["Period", String(s.period)]] as [string, string][] : []), ...(s.note ? [["Source", String(s.note)]] as [string, string][] : [])],
              link: link ? { href: link, label: s.url ? `Open source data (${String(s.url).includes("treasury") ? "U.S. Treasury" : String(s.url).includes("federalreserve") ? "Federal Reserve" : "EIA"})` : "Open filing on SEC EDGAR" } : undefined } });
          continue;
        }
        if (cs && cs.kind !== "target" && !(raw && raw.trim())) {
          line.push({ display: String(cs.v ?? ""), formula: String(cs.v ?? ""), kind: cs.kind === "label" ? "label" : cs.kind === "section" ? "section" : cs.kind === "header" ? "header" : "note", bold: cs.bold });
          continue;
        }
        const isT = cs?.kind === "target";
        if (!(raw && raw.trim())) { line.push({ display: "", formula: "", kind: isT ? "target" : "empty" }); continue; }
        const v = evaluator.value(null, a);
        const st = status.get(a);
        const kind = isErr(v) ? "error" : isT ? (st === true ? "target-ok" : st === false ? "target-bad" : "target") : typeof v === "string" ? "user-text" : "user";
        line.push({ display: typeof v === "number" ? fmtSpec(v, isT ? cs!.fmt : undefined) : display(v), value: typeof v === "number" ? v : undefined, unitValue: typeof v === "number" ? v : undefined, formula: raw, kind, bold: cs?.bold });
      }
      rows.push(line);
    }
    return { id: spec.id, name: spec.title, rows, colWidths: spec.col_widths };
  }, [spec, evaluator, user, status]);

  const editable = useCallback((r: number, c: number) => { if (!unlocked) return false; const k = spec?.cells[toAddr(c, r)]?.kind; return !k || k === "target"; }, [spec, unlocked]);
  const rawOf = useCallback((r: number, c: number) => user[toAddr(c, r)], [user]);
  const onEditAt = useCallback((r: number, c: number, text: string) => { setUser((u) => ({ ...u, [toAddr(c, r)]: text })); setGrade(null); }, [setUser]);
  // one undo step for a paste, fill or clear of many cells
  const onEditMany = useCallback((es: { r: number; c: number; text: string }[]) => { setUser((u) => ({ ...u, ...Object.fromEntries(es.map((e) => [toAddr(e.c, e.r), e.text])) })); setGrade(null); }, [setUser]);

  const submit = async (reveal = false) => {
    if (!spec) return;
    try {
      const g = source ? await source.submit(values, reveal) : await papi.submit(spec.id, spec.as_of, values, reveal, ctx(spec));
      if (source) { setGrade(g); setShowResult(true); if (g.solved) onSolved(); return; }
      const pk = progressKey(spec.id, cik);
      setGrade(g); setShowResult(true);
      const prev = (JSON.parse(localStorage.getItem("corpus.problems.v1") ?? "{}")[pk] ?? {}) as { revealed?: boolean };
      const secs = Math.round((Date.now() - t0.current) / 1000);
      // KPI: every cell, no reveal ever, at most one hint, inside the target time
      const kpi = g.solved && !reveal && !prev.revealed && hints.size <= 1 && secs <= kpiMinutes * 60;
      onGraded?.(g);
      const prog = saveProgress(pk, { ...(g.solved ? { bestSecs: secs, ...(kpi ? { kpi: true } : {}) } : {}), attempts: 1 + ((JSON.parse(localStorage.getItem("corpus.problems.v1") ?? "{}")[pk]?.attempts) ?? 0), ...(reveal ? { revealed: true } : {}),
        ...(g.solved ? { solved: true, interpretation: g.interpretation, company: spec.company.name, ticker: spec.company.ticker ?? undefined, solvedAt: new Date().toISOString().slice(0, 10) } : {}) });
      if (g.solved) onSolved();
      void prog;
    } catch (e) { setToast(e instanceof ApiError ? e.message : "Could not grade"); }
  };

  const ask = async (question: string) => {
    if (!spec || !question.trim()) return;
    const focus = targetSet.has(toAddr(sel.c, sel.r)) ? toAddr(sel.c, sel.r) : null;
    setMsgs((m) => [...m, { role: "user", text: question + (focus ? ` (about ${focus})` : "") }]);
    setQ(""); setThinking(true); setAskOpen(true); setTab("assistant");
    const started = Date.now();
    try {
      if (source) throw new ApiError("offline", "The assistant works on catalogue problems. Use the formulas box for this sheet.");
      const r = await papi.ask(spec.id, spec.as_of, question, focus, values, ctx(spec));
      await new Promise((res) => setTimeout(res, Math.max(0, 650 - (Date.now() - started))));
      setMsgs((m) => [...m, { role: "assistant", text: r.answer, provider: r.provider, cached: r.cached, notice: r.notice }]);
      const set = new Set<string>();
      for (const a of r.highlights) { const p = parseAddr(a); if (p) set.add(`${p.row}-${p.col}`); }
      setHl(set); setTimeout(() => setHl(new Set()), 3800);
    } catch (e) { setMsgs((m) => [...m, { role: "assistant", text: e instanceof ApiError ? e.message : "The assistant is unavailable." }]); }
    finally { setThinking(false); }
  };

  if (err) return <div className="p-8 text-[var(--bad)]">{err}</div>;
  if (!spec || !sheet) return <div className="p-8 text-[var(--muted)]">Loading problem</div>;

  const cell = sheet.rows[sel.r]?.[sel.c];
  const selAddr = toAddr(sel.c, sel.r);
  const filled = spec.targets.filter((t) => values[t.addr] !== null).length;
  const bg = bgIdx !== null ? spec.background[bgIdx] : null;
  const jump = (dir: 1 | -1) => {
    const ts = spec.targets;
    const at = ts.findIndex((t) => t.addr === selAddr);
    for (let k = 1; k <= ts.length; k++) {
      const t = ts[(at + dir * k + ts.length * 2) % ts.length];
      if (values[t.addr] === null || status.get(t.addr) === false) { const p = parseAddr(t.addr)!; setSel({ r: p.row, c: p.col, r2: p.row, c2: p.col }); return; }
    }
  };
  const insertFn = (n: string) => {
    if (!unlocked) { setToast("Analyse the problem first"); return; }
    const g = gridCtl.current;
    if (!g || !editable(sel.r, sel.c)) { setToast("Select a gold cell first"); return; }
    if (g.editing()) g.setText(`${draft ?? "="}${n}(`);
    else if (g.begin()) g.setText(`=${n}(`);
    // Put the caret at the end of the cell editor so typing continues the formula.
    setTimeout(() => { const el = document.querySelector<HTMLInputElement>('input[aria-label="Edit cell"]'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 30);
  };
  keysRef.current = { jump, submit: () => void submit(false), hint: () => { if (!noHints && spec.targets.some((t) => t.addr === selAddr)) setHints((h) => new Set(h).add(selAddr)); },
    ask: () => { setAskOpen(true); setTab("assistant"); setTimeout(() => document.getElementById("ask-q")?.focus(), 60); } };
  const correctN = spec.targets.filter((t) => status.get(t.addr) === true).length;
  const groups = (() => {
    const m = new Map<string, typeof spec.targets>();
    for (const t of spec.targets) { const k = t.label.replace(/ \([A-Z]{1,2}\)$/, ""); m.set(k, [...(m.get(k) ?? []), t]); }
    return [...m].map(([key, items]) => ({ key, items }));
  })();
  const interp = grade?.interpretation;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {top}
      {/* header */}
      {!barOpen ? (
        <div className="flex h-8 items-center gap-3 border-b border-[var(--line)] bg-[var(--bg)] px-3 text-[12.5px]">
          <button onClick={onBack} className="text-[var(--muted)] hover:text-[var(--ink)]">← {backLabel}</button>
          <span className="truncate font-semibold">{spec.title}</span>
          <span className="num text-[var(--muted)]">{filled}/{spec.targets.length}</span>
          <button onClick={() => setBarOpen(true)} aria-expanded={false} className="ml-auto text-[var(--muted)] hover:text-[var(--ink)]">Show toolbar</button>
        </div>
      ) : (
      <div className="bar-in flex flex-wrap items-center gap-3 border-b border-[var(--line)] bg-[var(--bg)] px-4 py-2">
        <button onClick={onBack} className="h-8 rounded-md px-2 text-[13px] text-[var(--muted)] hover:text-[var(--ink)]">← {backLabel}</button>
        <h1 className="text-[15px] font-semibold">{spec.title}</h1>
        <span className="text-[12.5px] text-[var(--muted)]"><span className="num">L{LEVEL[spec.difficulty]}</span> {spec.difficulty} · {spec.track}</span>
        <span className="text-[12.5px]">
          {spec.company.is_synthetic && <span className="font-semibold text-[var(--watch)]">FICTIONAL </span>}
          <span className="font-semibold">{spec.company.ticker ?? spec.company.name}</span>
          {spec.quote && <span className="num text-[var(--muted)]"> · price {spec.quote.price.toFixed(2)} {spec.quote.currency ?? ""}, Yahoo Finance, delayed</span>}
          {spec.data_coverage !== null && <span className="num text-[var(--muted)]"> {Math.round(spec.data_coverage * 100)}% coverage</span>}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <div role="radiogroup" aria-label="Layout" className="flex h-8 items-center rounded-md border border-[var(--line)] p-0.5 text-[12.5px]">
            {([["guided", "Guided", "Task panel and sheet (Alt+1)"], ["focus", "Focus", "Sheet only (Alt+2)"], ["coach", "Coach", "Task, sheet and assistant (Alt+3)"]] as const).map(([k, l, t]) => (
              <button key={k} role="radio" aria-checked={layout === k} title={t} onClick={() => setLayout(k)}
                className={`h-full rounded px-2.5 transition-colors duration-150 ${layout === k ? "bg-[var(--accent)] font-semibold text-[var(--surface)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>{l}</button>
            ))}
          </div>
          {!!dock?.length && <Pill onClick={() => setAskOpen((o) => !o)} active={askOpen} title="Terminal, chart, counterparty and assistant">Desk</Pill>}
          <Pill onClick={() => setVizOpen(true)} title="Graph sheet rows or explore a formula">Visualise</Pill>
          <Pill onClick={() => setKeysOpen(true)} title="Keyboard shortcuts (Alt /)">Keys</Pill>
          <Pill onClick={() => setBgIdx(0)}>Background</Pill>
          <Pill onClick={() => { hist.undo(); setGrade(null); }} disabled={!hist.canUndo} title="Undo (Cmd or Ctrl+Z)">Undo</Pill>
          <Pill onClick={() => { hist.redo(); setGrade(null); }} disabled={!hist.canRedo} title="Redo (Shift+Cmd or Ctrl+Z)">Redo</Pill>
          <Pill onClick={() => { setUser({}); setGrade(null); }}>Clear my cells</Pill>
          {!noHints && <Pill onClick={() => submit(true)}>Show solution</Pill>}
          <button onClick={() => submit(false)} className="h-8 rounded-md bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--surface)] hover:bg-[var(--accent-ink)]">
            Check <span className="num">{filled}/{spec.targets.length}</span> cells
          </button>
          <Pill onClick={toggleFull} active={full} title="Full mode hides the app menu. Shortcut: backslash">{full ? "Exit full mode" : "Full mode"}</Pill>
          <button onClick={() => setBarOpen(false)} aria-expanded={true} aria-label="Collapse toolbar" title="Collapse toolbar" className="h-8 px-1.5 text-[var(--muted)] hover:text-[var(--ink)]">⌃</button>
        </div>
      </div>
      )}

      <div className="h-[3px] w-full bg-[var(--line)]" role="progressbar" aria-label="Cells correct" aria-valuemin={0} aria-valuemax={spec.targets.length} aria-valuenow={correctN}>
        <div className="flex h-full">
          <div className="h-full bg-[var(--good)] transition-[width] duration-300 ease-out" style={{ width: `${(correctN / spec.targets.length) * 100}%` }} />
          <div className="h-full bg-[var(--accent)] opacity-50 transition-[width] duration-300 ease-out" style={{ width: `${(Math.max(0, filled - correctN) / spec.targets.length) * 100}%` }} />
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        {/* brief */}
        {briefOpen && (
          <aside style={{ width: briefW.size }} className="panel-left shrink-0 overflow-auto border-r border-[var(--line)] bg-[var(--bg)] p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-semibold">Task</h2>
              <button onClick={() => setBriefOpen(false)} className="text-[var(--muted)]" aria-label="Hide brief">«</button>
            </div>
            <p className="mt-2 leading-relaxed">{spec.brief}</p>
            {!source && <Analyze key={id} pid={id} onReady={(_r, done) => setUnlocked(done)} />}
            <h2 className="mt-5 text-[13px] font-semibold">Cells to fill <span className="num font-normal text-[var(--muted)]">{filled}/{spec.targets.length}</span></h2>
            <ul className="stagger mt-1.5 space-y-1">
              {groups.map((g, gi) => {
                const ps = g.items.map((t) => parseAddr(t.addr)!);
                const ok = g.items.filter((t) => status.get(t.addr) === true).length;
                const bad = g.items.some((t) => status.get(t.addr) === false && values[t.addr] !== null);
                const done = g.items.filter((t) => values[t.addr] !== null).length;
                const active = g.items.some((t) => t.addr === selAddr);
                const multi = g.items.length > 1;
                const open = openGroups.has(g.key);
                const pick = () => setSel({ r: ps[0].row, c: ps[0].col, r2: ps[ps.length - 1].row, c2: ps[ps.length - 1].col });
                const mark = (a: string) => { const st = status.get(a); return st === true ? "bg-[var(--good)]" : values[a] === null ? "bg-[var(--line-strong)]" : st === false ? "bg-[var(--bad)]" : "bg-[var(--accent)]"; };
                return (
                  <li key={g.key} style={{ "--i": gi } as React.CSSProperties}>
                    <div className={`rounded-md px-1.5 py-1 ${active ? "bg-[var(--hover)]" : "hover:bg-[var(--hover)]"}`}>
                      <div className="flex items-center gap-2">
                        <button onClick={pick} className="flex min-h-7 min-w-0 flex-1 items-center gap-2 text-left" title={multi ? "Select the whole row" : undefined}>
                          <span className={`num w-3 shrink-0 text-center text-[12px] ${ok === g.items.length ? "text-[var(--good)]" : bad ? "text-[var(--bad)]" : "text-[var(--muted)]"}`}>{ok === g.items.length ? "✓" : bad ? "×" : done ? "•" : "○"}</span>
                          <span className="num w-14 shrink-0 text-[12px] text-[var(--muted)]">{multi ? `${g.items[0].addr}:${g.items[g.items.length - 1].addr}` : g.items[0].addr}</span>
                          <span className="line-clamp-2 flex-1 leading-snug" title={g.key}>{g.key}</span>
                          {multi && <span className="num shrink-0 text-[11.5px] text-[var(--muted)]">{ok}/{g.items.length}</span>}
                        </button>
                        {!noHints && <button onClick={() => setHints((h) => new Set(h).add(g.items[0].addr))} className="text-[12px] text-[var(--accent-ink)] hover:underline">Hint</button>}
                      </div>
                      {multi && (
                        <div className="ml-5 mt-1 flex items-center gap-1.5">
                          <div className="flex flex-1 flex-wrap gap-[3px]" role="group" aria-label={`${g.key}: ${ok} of ${g.items.length} correct`}>
                            {g.items.map((t) => (
                              <button key={t.addr} onClick={() => { const p = parseAddr(t.addr)!; setSel({ r: p.row, c: p.col, r2: p.row, c2: p.col }); }}
                                title={t.addr} aria-label={t.addr} className={`h-2.5 w-2.5 rounded-[2px] transition-colors duration-200 ${mark(t.addr)} ${t.addr === selAddr ? "outline outline-1 outline-offset-1 outline-[var(--ink)]" : ""}`} />
                            ))}
                          </div>
                          <button onClick={() => setOpenGroups((o) => { const n = new Set(o); if (n.has(g.key)) n.delete(g.key); else n.add(g.key); return n; })}
                            aria-expanded={open} className="text-[11.5px] text-[var(--muted)] hover:text-[var(--ink)]">{open ? "Less" : "Cells"}</button>
                        </div>
                      )}
                      {multi && open && (
                        <div className="fade-in ml-5 mt-1 grid grid-cols-4 gap-x-2 gap-y-0.5">
                          {g.items.map((t) => { const p = parseAddr(t.addr)!; const st = status.get(t.addr); return (
                            <button key={t.addr} onClick={() => setSel({ r: p.row, c: p.col, r2: p.row, c2: p.col })} className={`num text-left text-[11.5px] ${st === true ? "text-[var(--good)]" : st === false ? "text-[var(--bad)]" : "text-[var(--muted)]"} hover:text-[var(--ink)]`}>{t.addr}{st === true ? " ✓" : st === false ? " ×" : ""}</button>
                          ); })}
                        </div>
                      )}
                    </div>
                    {hints.has(g.items[0].addr) && <div className="fade-in ml-7 mt-0.5 border-l border-[var(--target-line)] py-0.5 pl-2 text-[12.5px] text-[var(--ink-2)]">{g.items[0].hint}</div>}
                  </li>
                );
              })}
            </ul>
            {refDock && (
              <section className="mt-5 border-t border-[var(--line)] pt-3">
                <div className="flex items-center justify-between">
                  <button onClick={() => setRefOpen((o) => !o)} aria-expanded={refOpen} className="text-[13px] font-semibold">Formulas <span className="font-normal text-[var(--muted)]">{refOpen ? "−" : "+"}</span></button>
                  <button onClick={() => setRefDock(false)} className="text-[12px] text-[var(--muted)] hover:text-[var(--ink)]" title="Float the formulas over the sheet">Pop out</button>
                </div>
                {refOpen && !unlocked && <p className="mt-2 text-[12px] text-[var(--muted)]">Choose the method above first. The formulas follow from it.</p>}
                {refOpen && unlocked && <div className="fade-in mt-2 space-y-2">{spec.reference.map((r) => (
                  <div key={r.name}><div className="text-[11.5px] font-semibold">{r.name}</div><div className="mt-0.5 overflow-x-auto text-[12px]"><Tex tex={r.tex} plain={r.formula} /></div>{r.where && <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--muted)]">{r.where}</p>}</div>
                ))}</div>}
                {cell?.inspect && (
                  <div className="fade-in mt-3 rounded-md border border-[var(--line)] px-3 py-2 text-[12px]">
                    <div className="font-semibold">{cell.inspect.title}</div>
                    {cell.inspect.lines.map(([k, v]) => <div key={k} className="flex gap-2"><span className="w-20 shrink-0 text-[var(--muted)]">{k}</span><span className="break-all">{v}</span></div>)}
                    {cell.inspect.link && <a href={cell.inspect.link.href} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[var(--accent-ink)] underline">{cell.inspect.link.label}</a>}
                  </div>
                )}
              </section>
            )}
            <section className="mt-5 border-t border-[var(--line)] pt-3">
              <button onClick={() => setFnOpen((o) => !o)} aria-expanded={fnOpen} className="text-[13px] font-semibold">Spreadsheet functions <span className="font-normal text-[var(--muted)]">{fnOpen ? "−" : "+"}</span></button>
              {fnOpen && <div className="fade-in mt-2"><FnHelp onInsert={insertFn} /></div>}
            </section>
            <p className="mt-5 border-t border-[var(--line)] pt-3 text-[12.5px] leading-relaxed text-[var(--muted)]">
              <span className="text-[var(--input-blue)]">Blue</span> numbers come from filings or official data. <span className="text-[var(--watch)]">Gold</span> cells are yours: type a number, or type <span className="font-mono text-[var(--ink)]">=</span> and click the cells you need, as in Excel. Empty cells are scratch space.
            </p>
          </aside>
        )}

        {briefOpen && <ResizeBar panel={briefW} side="left" label="Resize task panel" />}
        {/* sheet */}
        <section className="relative flex min-w-0 flex-1 flex-col">
          <div className="flex h-9 items-center border-b border-[var(--line)] bg-[var(--surface)]">
            {!briefOpen && <button onClick={() => setBriefOpen(true)} className="h-full border-r border-[var(--line)] px-3 text-[var(--muted)]">» Task</button>}
            <div className="flex h-full w-20 items-center border-r border-[var(--line)] px-3 font-mono text-[12px]">{selAddr}</div>
            <div className="flex h-full w-9 items-center justify-center border-r border-[var(--line)] serif italic text-[var(--muted)]">fx</div>
            <FormulaBar ctl={gridCtl} draft={draft} text={rawOf(sel.r, sel.c) ?? cell?.formula ?? user[selAddr] ?? ""} canEdit={editable(sel.r, sel.c)} />
          </div>
          <div ref={sheetArea} className="relative min-h-0 flex-1">
            <Grid ctl={gridCtl} sheet={sheet} sel={sel} onSelect={setSel} onCopy={setToast} editable={editable} rawOf={rawOf} onEditAt={onEditAt} onEditMany={onEditMany} highlights={hl} onDraft={setDraft} />
            {/* reference box */}
            {!refDock && <div ref={refBox} className="absolute z-40" style={refPos ? { left: refPos.x, top: refPos.y } : { right: 12, top: 12 }}>
              <div className="refbox-size rounded-md border border-[var(--line-strong)] bg-[var(--surface)] shadow-[0_4px_16px_var(--shadow)]">
                <div className="flex h-9 items-center">
                  <button onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onKeyDown={keyMove} onDoubleClick={resetRef}
                    aria-label="Move the Formulas box. Arrow keys move it, Home puts it back." title="Drag to move. Double-click to put it back."
                    className="flex h-full flex-1 cursor-grab touch-none items-center gap-2 pl-2 pr-1 text-left active:cursor-grabbing">
                    <svg viewBox="0 0 10 16" className="h-3.5 w-2 shrink-0 text-[var(--muted)]" fill="currentColor" aria-hidden="true">{[3, 8, 13].flatMap((y) => [<circle key={`a${y}`} cx="2.5" cy={y} r="1.1" />, <circle key={`b${y}`} cx="7.5" cy={y} r="1.1" />])}</svg>
                    <span className="text-[13px] font-semibold">Formulas</span>
                  </button>
                  <button onClick={() => { setRefDock(true); setBriefOpen(true); }} title="Dock in the task panel" className="h-full px-2 text-[12px] text-[var(--muted)] hover:text-[var(--ink)]">Dock</button>
                  <button onClick={() => setRefOpen((o) => !o)} aria-expanded={refOpen} aria-label={refOpen ? "Collapse formulas" : "Expand formulas"} className="h-full px-3 text-[var(--muted)] hover:text-[var(--ink)]">{refOpen ? "−" : "+"}</button>
                </div>
                {refOpen && !unlocked && <p className="border-t border-[var(--line)] px-3 py-2.5 text-[12px] text-[var(--muted)]">Analyse the problem in the task panel first.</p>}
                {refOpen && unlocked && (
                  <div className="fade-in space-y-2 border-t border-[var(--line)] px-3 py-2.5">
                    {spec.reference.map((r) => (
                      <div key={r.name}><div className="text-[11.5px] font-semibold">{r.name}</div><div className="mt-0.5 overflow-x-auto text-[12px] text-[var(--ink)]"><Tex tex={r.tex} plain={r.formula} /></div>{r.where && <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--muted)]">{r.where}</p>}</div>
                    ))}
                    <div className="border-t border-[var(--line)] pt-2 text-[11px] text-[var(--muted)]">Type to edit, F2 to change a formula, Delete to clear. While typing a formula, click or arrow to a cell to insert it; shift-click or drag for a range. $B$4 fixes a reference. Functions: SUM, AVERAGE, MIN, MAX, NPV, IRR, PMT, EXP, ABS, IF.</div>
                  </div>
                )}
              </div>
              {cell?.inspect && (
                <div className="fade-in mt-2 rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2.5 text-[12px]">
                  <div className="font-semibold">{cell.inspect.title}</div>
                  {cell.inspect.lines.map(([k, v]) => <div key={k} className="flex gap-2"><span className="w-20 shrink-0 text-[var(--muted)]">{k}</span><span className="break-all">{v}</span></div>)}
                  {cell.inspect.link && <a href={cell.inspect.link.href} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[var(--accent-ink)] underline">{cell.inspect.link.label}</a>}
                </div>
              )}
            </div>}
            {!unlocked && <div className="fade-in absolute bottom-10 left-1/2 z-30 -translate-x-1/2 rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-1.5 text-[12.5px] shadow-sm">Analyse the problem in the task panel first. The sheet unlocks once you choose the method.</div>}
            {toast && <div className="fade-in absolute bottom-3 left-1/2 z-40 -translate-x-1/2 rounded-md bg-[var(--ink)] px-3 py-1 text-[12px] text-[var(--surface)]">{toast}</div>}
          </div>
        </section>

        {/* assistant */}
        {askOpen && <ResizeBar panel={askW} side="right" label="Resize assistant panel" />}
        {askOpen && (
          <aside style={{ width: askW.size }} className="slide-in flex shrink-0 flex-col border-l border-[var(--line)] bg-[var(--surface)]">
            {!!dock?.length && (
              <div role="tablist" aria-label="Desk tools" className="flex h-9 shrink-0 items-stretch border-b border-[var(--line)] text-[12.5px]">
                {[...dock.map((d) => [d.key, d.label] as const), ["assistant", "Assistant"] as const].map(([k, l]) => (
                  <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                    className={`px-3 transition-colors duration-150 ${tab === k ? "border-b-2 border-[var(--accent)] font-semibold text-[var(--ink)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>{l}</button>
                ))}
                <button onClick={() => setAskOpen(false)} className="ml-auto px-3 text-[16px] leading-none text-[var(--muted)] hover:text-[var(--ink)]" aria-label="Close desk tools">×</button>
              </div>
            )}
            {dock?.length && tab !== "assistant" ? (
              <div className="min-h-0 flex-1 overflow-auto">{dock.find((d) => d.key === tab)?.render(sheet)}</div>
            ) : (<>
            <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] px-4 py-2.5">
              <div className="min-w-0"><h2 className="text-[13.5px] font-semibold">Assistant</h2><p className="text-[12px] text-[var(--muted)]">Sees the given numbers and the cells you have solved, never the answers you have not.</p></div>
              <button onClick={() => setAskOpen(false)} className="shrink-0 px-1 text-[16px] leading-none text-[var(--muted)] hover:text-[var(--ink)]" aria-label="Close assistant">×</button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-auto p-4">
              {msgs.length === 0 && <p className="text-[12.5px] text-[var(--muted)]">Select a gold cell, then ask about it or pick a question below.</p>}
              {msgs.map((m, i) => (
                <div key={i} className={`pop-in ${m.role === "user" ? "ml-10 rounded-md bg-[var(--hover)] px-3 py-2" : "mr-4 border-l border-[var(--accent)] pl-3"}`}>
                  {m.role === "assistant" && <div className="mb-1 text-[12px] text-[var(--muted)]">{m.provider === "anthropic" ? "Claude" : "Built-in guide"}{m.cached ? " · saved earlier" : ""}</div>}
                  {m.notice && <div className="mb-1 text-[12px] font-medium text-[var(--watch)]">{m.notice}</div>}
                  {m.role === "assistant" ? <ChatText text={m.text} sheet={sheet} /> : <p className="whitespace-pre-line leading-relaxed">{m.text}</p>}
                </div>
              ))}
              {thinking && <p className="text-[12.5px] text-[var(--muted)]" role="status">Reading the sheet…</p>}
              <div ref={chatEnd} />
            </div>
            <div className="border-t border-[var(--line)] p-3">
              <div className="mb-2 flex flex-wrap gap-1.5">
                {["Give me a hint", "Why is it this value?", "What is this used for?", "What is the decision?"].map((p) => (
                  <button key={p} onClick={() => ask(p)} className="h-7 rounded-md border border-[var(--line)] px-2 text-[12px] hover:border-[var(--line-strong)] hover:text-[var(--ink)]">{p}</button>
                ))}
              </div>
              <form onSubmit={(e) => { e.preventDefault(); void ask(q); }} className="flex items-center gap-2 rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-2 py-1">
                <label htmlFor="ask-q" className="sr-only">Question about cell {selAddr}</label>
                <input id="ask-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Ask about ${selAddr}`} className="h-7 flex-1 rounded bg-transparent px-1 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)]" maxLength={500} />
                <button className="h-7 rounded-md bg-[var(--accent)] px-3 text-[12.5px] font-semibold text-[var(--surface)]">Ask</button>
              </form>
            </div>
            </>)}
          </aside>
        )}
      </div>

      {quizOpen && (
        <Modal onClose={() => setQuizOpen(false)} width={620} label="Thematic quiz">
          <QuizNext pid={id} onClose={() => setQuizOpen(false)} />
        </Modal>
      )}
      {keysOpen && (
        <Modal onClose={() => setKeysOpen(false)} width={460} label="Keyboard shortcuts">
          <div className="px-6 py-5">
            <h2 className="display text-[26px]">Shortcuts</h2>
            <dl className="mt-3 grid grid-cols-[9rem_1fr] gap-y-1.5 text-[13px]">
              {[["Alt N / Alt Shift N", "Next or previous cell to fill"], ["Ctrl or Cmd Enter", "Check your cells"], ["Alt H", "Hint for the selected cell"],
                ["Alt A", "Ask the assistant"], ["Alt 1, 2, 3", "Guided, Focus, Coach layout"], ["Ctrl or Cmd + / − / 0", "Zoom the sheet only"],
                ["Pinch or Ctrl scroll", "Zoom the sheet only"], ["\\", "Full mode"], ["F2", "Edit the formula in a cell"], ["F4", "Toggle $ in a reference"],
                ["Ctrl or Cmd Z", "Undo"], ["Alt /", "Show or hide this list"]].map(([a, b]) => (
                <div key={a} className="contents"><dt className="num text-[12px] text-[var(--muted)]">{a}</dt><dd>{b}</dd></div>
              ))}
            </dl>
          </div>
        </Modal>
      )}
      {/* background popup */}
      {bg && (
        <Modal onClose={() => setBgIdx(null)} width={600} label="Background">
          <div className="border-b border-[var(--line)] bg-[var(--bg)] px-6 pt-3 pb-3">
            <div className="mb-2 flex justify-end">
              <div role="tablist" aria-label="Illustration" className="flex gap-4 text-[12.5px]">
                {(["story", "diagram"] as const).map((k) => (
                  <button key={k} role="tab" aria-selected={animTab === k} onClick={() => setAnimTab(k)}
                    className={`pb-1 capitalize ${animTab === k ? "font-semibold text-[var(--ink)] sel-line" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>{k}</button>
                ))}
              </div>
            </div>
            {animTab === "story" ? <LineScene key={bg.animation + bgIdx} name={bg.animation} /> : <Animation name={bg.animation} />}
          </div>
          <div className="px-6 pb-5 pt-4">
            <p className="text-[12.5px] text-[var(--muted)]">Background <span className="num">{bgIdx! + 1}/{spec.background.length}</span></p>
            <h2 className="display mt-0.5 text-[26px]">{bg.title}</h2>
            <Points text={bg.text} />
            <div className="mt-3 rounded-md border border-[var(--line)] px-3 py-2">
              {spec.reference.map((r) => <div key={r.name} className="overflow-x-auto py-1 text-[14px]">{r.tex ? <Tex tex={r.tex} plain={r.formula} display /> : <div className="font-mono text-[12px]"><span className="text-[var(--muted)]">{r.name}: </span>{r.formula}</div>}{r.where && <p className="mt-0.5 text-[12.5px] text-[var(--muted)]">{r.where}</p>}</div>)}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              {bgIdx! > 0 && <Pill onClick={() => setBgIdx(bgIdx! - 1)}>Back</Pill>}
              {bgIdx! < spec.background.length - 1
                ? <button onClick={() => setBgIdx(bgIdx! + 1)} className="h-8 rounded-md bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--surface)]">Next</button>
                : <button onClick={() => setBgIdx(null)} className="h-8 rounded-md bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--surface)]">Open the sheet</button>}
            </div>
          </div>
        </Modal>
      )}

      {/* results popup */}
      {showResult && grade && (
        <Modal onClose={() => setShowResult(false)} width={620} label="Result">
          <div className="px-6 py-5">
            <div className="flex items-center gap-3">
              <div className={`num text-[28px] font-semibold leading-none ${grade.solved ? "unlock text-[var(--good)]" : "text-[var(--bad)]"}`}>{grade.correct}/{grade.total}</div>
              <div>
                <h2 className="display text-[26px]">{grade.solved ? "Accepted" : grade.results.some((r) => r.expected !== undefined && !r.correct) ? "Solution revealed" : "Not yet"}</h2>
                <p className="text-[12.5px] text-[var(--muted)]">{grade.solved ? "Every cell matches the answer computed from the filings." : `${grade.total - grade.correct} of ${grade.total} cells do not match yet. Open the formula in each cell marked Check, or ask for a hint.`}</p>
              </div>
            </div>
            <div className="mt-4 max-h-48 overflow-auto border-y border-[var(--line)]">
              <table className="w-full text-[12px]">
                <tbody>{grade.results.map((r) => (
                  <tr key={r.addr} className="border-b border-[var(--line)] last:border-0">
                    <td className="px-3 py-1 font-mono text-[var(--muted)]">{r.addr}</td><td className="px-2 py-1">{r.label}</td>
                    <td className={`px-2 py-1 text-right font-medium ${r.correct ? "text-[var(--good)]" : "text-[var(--bad)]"}`}>{r.correct ? "Correct" : "Check"}</td>
                    <td className="px-3 py-1 font-mono text-[11px] text-[var(--muted)]">{r.solution ?? ""}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            {interp && (
              <div className="mt-4 space-y-3">
                <div className={`inline-block rounded px-2 py-1 text-[13px] font-semibold ${HEALTH_STYLE[interp.health.level]}`}>{interp.health.label}</div>
                <Block title="What it shows">{interp.shows}</Block>
                <Block title="Why it is this way"><ul className="list-disc space-y-0.5 pl-4">{interp.why.map((w, i) => <li key={i}>{w}</li>)}</ul></Block>
                <Block title="Decision">{interp.decision}</Block>
                <Block title="Where this is used">{interp.used_for}</Block>
                {grade.solved && <p className="unlock border-t border-[var(--line)] pt-3 text-[13px]">Added to the company picture: <b>{spec.unlocks}</b>.</p>}
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2">
              {!grade.solved && <Pill onClick={() => { setShowResult(false); setAskOpen(true); }}>Ask for a hint</Pill>}
              {grade.solved && !source && <Pill onClick={() => { setShowResult(false); setQuizOpen(true); }}>Take the thematic quiz</Pill>}
              <button onClick={() => setShowResult(false)} className="h-8 rounded-md bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--surface)]">{grade.solved ? "Done" : "Back to the sheet"}</button>
            </div>
            <p className="mt-3 text-[11px] text-[var(--muted)]">{spec.notice}</p>
          </div>
        </Modal>
      )}
      {vizOpen && <Explorer sheet={sheet} onClose={() => setVizOpen(false)} />}
    </div>
  );
}

function Pill({ children, onClick, active, disabled, title }: { children: React.ReactNode; onClick: () => void; active?: boolean; disabled?: boolean; title?: string }) {
  return <button onClick={onClick} aria-pressed={active} disabled={disabled} title={title} className={`h-8 px-2 text-[13px] disabled:opacity-35 ${active ? "font-semibold text-[var(--ink)] sel-line" : "text-[var(--ink-2)] hover:text-[var(--ink)]"}`}>{children}</button>;
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return <div><h3 className="text-[13px] font-semibold">{title}</h3><div className="mt-0.5 leading-relaxed text-[var(--ink-2)]">{children}</div></div>;
}

/** Background text reads as one idea per line: each sentence becomes a bullet. */
function Points({ text }: { text: string }) {
  const parts = text.split(/(?<=[.!?])\s+(?=[A-Z(])/).map((t) => t.trim()).filter(Boolean);
  if (parts.length < 2) return <p className="mt-2 text-[14px] leading-relaxed">{text}</p>;
  return (
    <ul className="stagger mt-3 space-y-2 text-[14px] leading-relaxed">
      {parts.map((t, i) => (
        <li key={i} style={{ "--i": i * 3 } as React.CSSProperties} className="flex gap-2.5">
          <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 bg-[var(--accent)]" />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}
