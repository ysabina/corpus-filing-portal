"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Animation from "@/components/Animation";
import Grid, { type Selection } from "@/components/Grid";
import LineScene from "@/components/LineScene";
import Tex from "@/components/Tex";
import Modal from "@/components/Modal";
import { ApiError, filingUrl } from "@/lib/api";
import { display, Evaluator, isErr, parseAddr, toAddr, type Val } from "@/lib/formula";
import { DIFF_STYLE, fmtSpec, HEALTH_STYLE, loadCells, papi, saveCells, saveProgress, type GradeRes, type ProblemSpec } from "@/lib/problems";
import type { GridCell, Sheet } from "@/lib/sheets";

type Msg = { role: "user" | "assistant"; text: string; provider?: string; cached?: boolean };

export default function ProblemWorkspace({ id, onBack, onSolved }: { id: string; onBack: () => void; onSolved: () => void }) {
  const [spec, setSpec] = useState<ProblemSpec | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [user, setUser] = useState<Record<string, string>>({});
  const [sel, setSel] = useState<Selection>({ r: 0, c: 1, r2: 0, c2: 1 });
  const [bgIdx, setBgIdx] = useState<number | null>(null);
  const [animTab, setAnimTab] = useState<"story" | "diagram">("story");
  const [grade, setGrade] = useState<GradeRes | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [refOpen, setRefOpen] = useState(true);
  const [briefOpen, setBriefOpen] = useState(true);
  const [askOpen, setAskOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [thinking, setThinking] = useState(false);
  const [q, setQ] = useState("");
  const [hl, setHl] = useState<Set<string>>(new Set());
  const [hints, setHints] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<string | null>(null);
  const chatEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    papi.get(id).then((s) => {
      setSpec(s);
      setUser(loadCells(id, s.company.cik));
      const seen = localStorage.getItem(`corpus.bg.${id}`);
      if (!seen) { setBgIdx(0); localStorage.setItem(`corpus.bg.${id}`, "1"); }
      const first = parseAddr(s.targets[0]?.addr ?? "B2");
      if (first) setSel({ r: first.row, c: first.col, r2: first.row, c2: first.col });
    }).catch((e) => setErr(e instanceof ApiError ? e.message : "Could not load the problem"));
  }, [id]);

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
          const link = s.accession && /^\d{10}$/.test(spec.company.cik) ? filingUrl(spec.company.cik, String(s.accession)) : null;
          line.push({ display: fmtSpec(v, cs.fmt), value: v, unitValue: v, kind: "given", bold: cs.bold,
            formula: s.tag ? `=FACT("${s.tag}", "${s.accession}")` : String(v),
            inspect: { title: "Given input", lines: [["Value", fmtSpec(v, cs.fmt)], ...(s.tag ? [["XBRL tag", String(s.tag)], ["Accession", String(s.accession)], ["Filed", String(s.filed)], ["Period", String(s.period)]] as [string, string][] : []), ...(s.note ? [["Source", String(s.note)]] as [string, string][] : [])],
              link: link ? { href: link, label: "Open filing on SEC EDGAR" } : undefined } });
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

  const editable = useCallback((r: number, c: number) => { const k = spec?.cells[toAddr(c, r)]?.kind; return !k || k === "target"; }, [spec]);
  const rawOf = useCallback((r: number, c: number) => user[toAddr(c, r)], [user]);
  const onEditAt = useCallback((r: number, c: number, text: string) => { setUser((u) => ({ ...u, [toAddr(c, r)]: text })); setGrade(null); }, []);

  const submit = async (reveal = false) => {
    if (!spec) return;
    try {
      const g = await papi.submit(spec.id, spec.as_of, values, reveal);
      setGrade(g); setShowResult(true);
      const prog = saveProgress(spec.id, { attempts: 1 + ((JSON.parse(localStorage.getItem("corpus.problems.v1") ?? "{}")[spec.id]?.attempts) ?? 0), ...(reveal ? { revealed: true } : {}),
        ...(g.solved ? { solved: true, interpretation: g.interpretation, company: spec.company.name, solvedAt: new Date().toISOString().slice(0, 10) } : {}) });
      if (g.solved) onSolved();
      void prog;
    } catch (e) { setToast(e instanceof ApiError ? e.message : "Could not grade"); }
  };

  const ask = async (question: string) => {
    if (!spec || !question.trim()) return;
    const focus = targetSet.has(toAddr(sel.c, sel.r)) ? toAddr(sel.c, sel.r) : null;
    setMsgs((m) => [...m, { role: "user", text: question + (focus ? ` (about ${focus})` : "") }]);
    setQ(""); setThinking(true); setAskOpen(true);
    const started = Date.now();
    try {
      const r = await papi.ask(spec.id, spec.as_of, question, focus, values);
      await new Promise((res) => setTimeout(res, Math.max(0, 650 - (Date.now() - started))));
      setMsgs((m) => [...m, { role: "assistant", text: r.answer, provider: r.provider, cached: r.cached }]);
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
  const interp = grade?.interpretation;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* header */}
      <div className="flex flex-wrap items-center gap-3 border-b border-[var(--line)] bg-[var(--surface)] px-4 py-2.5">
        <button onClick={onBack} className="rounded-lg px-2 py-1 text-[var(--muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]">← Problems</button>
        <h1 className="text-[15px] font-semibold">{spec.title}</h1>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${DIFF_STYLE[spec.difficulty]}`}>{spec.difficulty}</span>
        <span className="text-[12px] text-[var(--muted)]">{spec.track} · {spec.pattern}</span>
        <span className={`rounded-full border px-2 py-0.5 text-[11.5px] ${spec.company.is_synthetic ? "border-[var(--watch-line)] bg-[var(--watch-soft)] font-semibold text-[var(--watch)]" : "border-[var(--line)] text-[var(--ink)]"}`}>
          {spec.company.is_synthetic ? "FICTIONAL · " : ""}{spec.company.ticker ?? spec.company.name}
          {spec.data_coverage !== null && <span className="text-[var(--muted)]"> · data {Math.round(spec.data_coverage * 100)}%</span>}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <Pill onClick={() => setBgIdx(0)}>Background</Pill>
          <Pill onClick={() => setAskOpen((o) => !o)} active={askOpen}>Ask assistant</Pill>
          <Pill onClick={() => { setUser({}); setGrade(null); }}>Reset</Pill>
          <Pill onClick={() => submit(true)}>Show solution</Pill>
          <button onClick={() => submit(false)} className="rounded-lg bg-[var(--accent)] px-4 py-1.5 font-medium text-white shadow-sm hover:bg-[var(--accent-ink)]">
            Submit {filled}/{spec.targets.length}
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* brief */}
        {briefOpen && (
          <aside className="w-80 shrink-0 overflow-auto border-r border-[var(--line)] bg-[var(--surface)] p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Task</span>
              <button onClick={() => setBriefOpen(false)} className="text-[var(--muted)]" aria-label="Hide brief">«</button>
            </div>
            <p className="mt-2 leading-relaxed">{spec.brief}</p>
            <div className="mt-4 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">Cells to complete</div>
            <ul className="mt-1.5 space-y-1">
              {spec.targets.map((t) => {
                const p = parseAddr(t.addr)!;
                const st = status.get(t.addr);
                return (
                  <li key={t.addr}>
                    <div className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 hover:bg-[var(--accent-soft)] ${selAddr === t.addr ? "bg-[var(--accent-soft)]" : ""}`}
                      onClick={() => setSel({ r: p.row, c: p.col, r2: p.row, c2: p.col })}>
                      <span className={`h-2 w-2 shrink-0 rounded-full ${st === true ? "bg-[var(--good)]" : st === false ? "bg-[var(--bad)]" : values[t.addr] !== null ? "bg-[var(--accent)]" : "bg-[var(--line-strong)]"}`} />
                      <span className="font-mono text-[11.5px] text-[var(--muted)]">{t.addr}</span>
                      <span className="flex-1 truncate">{t.label}</span>
                      <button onClick={(e) => { e.stopPropagation(); setHints((h) => new Set(h).add(t.addr)); }} className="text-[11px] text-[var(--accent-ink)] hover:underline">hint</button>
                    </div>
                    {hints.has(t.addr) && <div className="fade-in ml-6 mt-0.5 rounded-md bg-[var(--watch-soft)] px-2 py-1 text-[12px] text-[var(--watch)]">{t.hint}</div>}
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 text-[12px] leading-relaxed text-[var(--muted)]">
              <b className="text-[var(--ink)]">Blue</b> cells come from filings. <b className="text-[var(--ink)]">Yellow</b> cells are yours: type a number or a formula starting with =, such as <span className="font-mono">=B3-B4</span>. Any empty cell works as scratch space.
            </div>
          </aside>
        )}

        {/* sheet */}
        <section className="relative flex min-w-0 flex-1 flex-col">
          <div className="flex h-9 items-center border-b border-[var(--line)] bg-[var(--surface)]">
            {!briefOpen && <button onClick={() => setBriefOpen(true)} className="h-full border-r border-[var(--line)] px-3 text-[var(--muted)]">» Task</button>}
            <div className="flex h-full w-20 items-center border-r border-[var(--line)] px-3 font-mono text-[12px]">{selAddr}</div>
            <div className="flex h-full w-9 items-center justify-center border-r border-[var(--line)] serif italic text-[var(--muted)]">fx</div>
            <div className="flex-1 truncate px-3 font-mono text-[12px]">{cell?.formula ?? user[selAddr] ?? ""}</div>
          </div>
          <div className="relative min-h-0 flex-1">
            <Grid sheet={sheet} sel={sel} onSelect={setSel} onCopy={setToast} editable={editable} rawOf={rawOf} onEditAt={onEditAt} highlights={hl} />
            {/* reference box */}
            <div className="absolute right-3 top-3 z-40 w-72">
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)]/95 shadow-[0_6px_24px_var(--shadow)] backdrop-blur">
                <button onClick={() => setRefOpen((o) => !o)} className="flex w-full items-center justify-between px-3 py-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-ink)]">Reference</span>
                  <span className="text-[var(--muted)]">{refOpen ? "−" : "+"}</span>
                </button>
                {refOpen && (
                  <div className="fade-in space-y-2 border-t border-[var(--line)] px-3 py-2.5">
                    {spec.reference.map((r) => (
                      <div key={r.name}><div className="text-[11.5px] font-semibold">{r.name}</div><div className="mt-0.5 overflow-x-auto text-[12px] text-[var(--ink)]"><Tex tex={r.tex} plain={r.formula} /></div></div>
                    ))}
                    <div className="border-t border-[var(--line)] pt-2 text-[11px] text-[var(--muted)]">Type to edit, F2 to change a formula, Delete to clear, $B$4 for absolute references. Functions: SUM AVERAGE MIN MAX NPV IRR PMT EXP ABS IF.</div>
                  </div>
                )}
              </div>
              {cell?.inspect && (
                <div className="fade-in mt-2 rounded-xl border border-[var(--line)] bg-[var(--surface)]/95 px-3 py-2.5 text-[12px] shadow-sm">
                  <div className="font-semibold">{cell.inspect.title}</div>
                  {cell.inspect.lines.map(([k, v]) => <div key={k} className="flex gap-2"><span className="w-20 shrink-0 text-[var(--muted)]">{k}</span><span className="break-all">{v}</span></div>)}
                  {cell.inspect.link && <a href={cell.inspect.link.href} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-[var(--accent-ink)] underline">{cell.inspect.link.label}</a>}
                </div>
              )}
            </div>
            {toast && <div className="fade-in absolute bottom-3 left-1/2 z-40 -translate-x-1/2 rounded-full bg-[var(--ink)] px-3 py-1 text-[12px] text-white">{toast}</div>}
          </div>
        </section>

        {/* assistant */}
        {askOpen && (
          <aside className="slide-in flex w-96 shrink-0 flex-col border-l border-[var(--line)] bg-[var(--surface)]">
            <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-2.5">
              <div><div className="font-semibold">Assistant</div><div className="text-[11px] text-[var(--muted)]">Knows this sheet&apos;s numbers. Never gives away unsolved answers.</div></div>
              <button onClick={() => setAskOpen(false)} className="text-[var(--muted)]" aria-label="Close assistant">×</button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-auto p-4">
              {msgs.length === 0 && <p className="text-[12.5px] text-[var(--muted)]">Select a yellow cell and ask about it, or pick a prompt below.</p>}
              {msgs.map((m, i) => (
                <div key={i} className={`pop-in ${m.role === "user" ? "ml-8 rounded-2xl rounded-br-sm bg-[var(--accent-soft)] px-3 py-2" : "mr-4"}`}>
                  {m.role === "assistant" && <div className="mb-1 flex items-center gap-1.5 text-[11px] text-[var(--muted)]"><span className="grid h-4 w-4 place-items-center rounded-full bg-[var(--accent)] text-[9px] font-bold text-white">C</span>{m.provider === "anthropic" ? "Model" : "Explainer"}{m.cached ? " · cached" : ""}</div>}
                  <p className="whitespace-pre-line leading-relaxed">{m.text}</p>
                </div>
              ))}
              {thinking && <div className="typing py-1"><span /><span /><span /></div>}
              <div ref={chatEnd} />
            </div>
            <div className="border-t border-[var(--line)] p-3">
              <div className="mb-2 flex flex-wrap gap-1.5">
                {["Give me a hint", "Why is it this value?", "What is this used for?", "What is the decision?"].map((p) => (
                  <button key={p} onClick={() => ask(p)} className="rounded-full border border-[var(--line)] px-2.5 py-1 text-[11.5px] hover:border-[var(--accent)] hover:text-[var(--accent-ink)]">{p}</button>
                ))}
              </div>
              <form onSubmit={(e) => { e.preventDefault(); void ask(q); }} className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 focus-within:border-[var(--accent)]">
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Ask about ${selAddr}...`} className="flex-1 bg-transparent outline-none" maxLength={500} />
                <button className="grid h-7 w-7 place-items-center rounded-full bg-[var(--accent)] text-white" aria-label="Send">↑</button>
              </form>
            </div>
          </aside>
        )}
      </div>

      {/* background popup */}
      {bg && (
        <Modal onClose={() => setBgIdx(null)} width={600} label="Background">
          <div className="bg-gradient-to-b from-[var(--accent-soft)] to-transparent px-6 pt-4">
            <div className="mb-2 flex justify-end">
              <div role="tablist" aria-label="Illustration" className="flex rounded-lg border border-[var(--line)] bg-[var(--surface)] p-0.5 text-[11.5px]">
                {(["story", "diagram"] as const).map((k) => (
                  <button key={k} role="tab" aria-selected={animTab === k} onClick={() => setAnimTab(k)}
                    className={`rounded-md px-2.5 py-0.5 capitalize ${animTab === k ? "bg-[var(--accent-soft)] font-semibold text-[var(--accent-ink)]" : "text-[var(--muted)]"}`}>{k}</button>
                ))}
              </div>
            </div>
            {animTab === "story" ? <LineScene key={bg.animation + bgIdx} name={bg.animation} /> : <Animation name={bg.animation} />}
          </div>
          <div className="px-6 pb-5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-ink)]">Background {bgIdx! + 1} of {spec.background.length}</div>
            <h2 className="serif mt-1 text-[20px] font-semibold">{bg.title}</h2>
            <p className="mt-2 leading-relaxed text-[13.5px]">{bg.text}</p>
            <div className="mt-3 rounded-xl bg-[var(--bg)] p-3">
              {spec.reference.map((r) => <div key={r.name} className="overflow-x-auto py-1 text-[14px]">{r.tex ? <Tex tex={r.tex} plain={r.formula} display /> : <div className="font-mono text-[12px]"><span className="text-[var(--muted)]">{r.name}: </span>{r.formula}</div>}</div>)}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              {bgIdx! > 0 && <Pill onClick={() => setBgIdx(bgIdx! - 1)}>Back</Pill>}
              {bgIdx! < spec.background.length - 1
                ? <button onClick={() => setBgIdx(bgIdx! + 1)} className="rounded-lg bg-[var(--accent)] px-4 py-1.5 text-white">Next</button>
                : <button onClick={() => setBgIdx(null)} className="rounded-lg bg-[var(--accent)] px-4 py-1.5 text-white">Start the sheet</button>}
            </div>
          </div>
        </Modal>
      )}

      {/* results popup */}
      {showResult && grade && (
        <Modal onClose={() => setShowResult(false)} width={620} label="Result">
          <div className="px-6 py-5">
            <div className="flex items-center gap-3">
              <div className={`grid h-12 w-12 place-items-center rounded-full text-[15px] font-bold ${grade.solved ? "unlock bg-[var(--good)] text-white" : "bg-[var(--bad-soft)] text-[var(--bad)]"}`}>{grade.correct}/{grade.total}</div>
              <div>
                <h2 className="serif text-[20px] font-semibold">{grade.solved ? "Accepted" : grade.results.some((r) => r.expected !== undefined && !r.correct) ? "Solution revealed" : "Not yet"}</h2>
                <p className="text-[12.5px] text-[var(--muted)]">{grade.solved ? "Every cell matches the answer computed from the filings." : "Cells marked red do not match. Check your formula or ask for a hint."}</p>
              </div>
            </div>
            <div className="mt-4 max-h-48 overflow-auto rounded-xl border border-[var(--line)]">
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
                <div className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[12.5px] font-semibold ${HEALTH_STYLE[interp.health.level]}`}>
                  <span className="h-2 w-2 rounded-full bg-current" />{interp.health.label}
                </div>
                <Block title="What it shows">{interp.shows}</Block>
                <Block title="Why it is this way"><ul className="list-disc space-y-0.5 pl-4">{interp.why.map((w, i) => <li key={i}>{w}</li>)}</ul></Block>
                <Block title="Decision">{interp.decision}</Block>
                <Block title="Where this is used">{interp.used_for}</Block>
                {grade.solved && <div className="unlock rounded-xl border border-[var(--accent-line)] bg-[var(--accent-soft)] px-3 py-2 text-[12.5px] text-[var(--accent-ink)]">Unlocked a new piece of the company picture: <b>{spec.unlocks}</b>.</div>}
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2">
              {!grade.solved && <Pill onClick={() => { setShowResult(false); setAskOpen(true); }}>Ask for a hint</Pill>}
              <button onClick={() => setShowResult(false)} className="rounded-lg bg-[var(--accent)] px-4 py-1.5 text-white">{grade.solved ? "Done" : "Back to the sheet"}</button>
            </div>
            <p className="mt-3 text-[11px] text-[var(--muted)]">{spec.notice}</p>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Pill({ children, onClick, active }: { children: React.ReactNode; onClick: () => void; active?: boolean }) {
  return <button onClick={onClick} className={`rounded-lg border px-3 py-1.5 ${active ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]" : "border-[var(--line)] hover:border-[var(--accent)] hover:text-[var(--accent-ink)]"}`}>{children}</button>;
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return <div><div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">{title}</div><div className="mt-0.5 leading-relaxed">{children}</div></div>;
}
