"use client";

// A case study run inside the regular sheet workspace. The sheet holds the model you construct; the desk dock beside it
// carries the case stages, the mock terminal for booking the hedge, a chart builder and the counterparty on the line.
import { useEffect, useMemo, useState } from "react";
import ChartBuilder from "@/components/ChartBuilder";
import Counterparty from "@/components/Counterparty";
import { StageView } from "@/components/CaseStudy";
import ProblemWorkspace from "@/components/ProblemWorkspace";
import Terminal from "@/components/Terminal";
import { dapi, SIDE_LABEL, TIER_LABEL } from "@/lib/desk";
import { loadProgress } from "@/lib/problems";
import { emptyState, loadStudy, sapi, saveStudy, type Stage, type StudySpec, type StudyState } from "@/lib/studies";

type Flow = { key: string; title: string; stage?: Stage; optional?: boolean };
const FIRST_SCREEN: Record<string, "GC" | "FXC" | "CRK" | "TKT"> = { "rates-trader": "GC", "fx-trader": "FXC", "commodities-trader": "CRK", "equity-trader": "TKT" };

export default function CaseWorkspace({ id, signedIn, onSignIn, onBack, titles }: {
  id: string; signedIn: boolean; onSignIn: () => void; onBack: () => void; titles: Map<string, string>;
}) {
  const [spec, setSpec] = useState<StudySpec | null>(null);
  const [err, setErr] = useState("");
  const [st, setSt] = useState<StudyState>(emptyState());
  const [cur, setCur] = useState(0);
  const [pid, setPid] = useState<string | null>(null);
  const [tab, setTab] = useState("case");
  const [tick, setTick] = useState(0);
  useEffect(() => { setSt(loadStudy(id)); sapi.get(id).then(setSpec).catch((e) => setErr(e.message)); }, [id]);
  const update = (f: (s: StudyState) => StudyState) => setSt((s) => { const n = f(s); saveStudy(id, n); return n; });
  const solved = useMemo(() => new Set(Object.entries(loadProgress()).filter(([, v]) => v.solved).map(([k]) => k)), [tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const desk = spec?.desk;
  const flow: Flow[] = useMemo(() => {
    if (!spec) return [];
    const out: Flow[] = [];
    for (const s of spec.stages) {
      if (s.key === "present") out.push({ key: "call", title: "Take the call", optional: desk?.tier === "template" });
      out.push({ key: s.key, title: s.title, stage: s });
      if (s.key === "construct") out.push({ key: "trade", title: "Book the hedge" });
    }
    return out;
  }, [spec, desk]);
  const construct = spec?.stages.find((s) => s.key === "construct") as Extract<Stage, { key: "construct" }> | undefined;
  useEffect(() => { if (construct && !pid) setPid(construct.problems.find((p) => !solved.has(p)) ?? construct.problems[0]); }, [construct, pid, solved]);

  const passed = (i: number): boolean => {
    const f = flow[i];
    if (!f) return false;
    if (f.key === "trade") return !!st.passed.trade;
    if (f.key === "call") return !!st.passed.call || !!f.optional;
    const s = f.stage!;
    if (s.key === "construct") return s.problems.every((p) => solved.has(p));
    if (s.key === "present") return !!st.passed.present && !!st.results[s.decision.id]?.correct;
    return !!st.passed[s.key];
  };
  const unlocked = (i: number) => flow.slice(0, i).every((_, j) => passed(j));
  useEffect(() => { const first = flow.findIndex((_, i) => !passed(i)); if (first > 0) setCur(first); }, [flow.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (err) return <p className="p-6 text-[14px] text-[var(--neg)]">Could not load the case study: {err}</p>;
  if (!spec || !pid) return <p className="p-6 text-[14px] text-[var(--muted)]">Loading the case study.</p>;
  const f = flow[cur];
  const done = flow.every((_, i) => passed(i));
  const go = (i: number) => { setCur(i); setTab(flow[i].key === "trade" ? "terminal" : flow[i].key === "call" ? "call" : "case"); };

  const top = (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--line)] bg-[var(--surface)] px-4 py-2">
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-[11.5px]">
          {spec.fictional ? <span className="font-semibold text-[var(--watch)]">FICTIONAL</span> : <span className="font-semibold text-[var(--good)]">Official data</span>}
          {desk && <><Chip>{SIDE_LABEL[desk.side]}</Chip><Chip>{TIER_LABEL[desk.tier]}</Chip>{!desk.hints && <Chip>No hints</Chip>}</>}
        </div>
        <div className="display truncate text-[20px] leading-tight">{spec.title}</div>
      </div>
      <ol aria-label="Case stages" className="ml-auto flex flex-wrap items-center gap-1">
        {flow.map((s, i) => (
          <li key={s.key} className="flex items-center">
            <button disabled={!unlocked(i)} onClick={() => go(i)} aria-current={cur === i ? "step" : undefined} title={s.optional ? "Optional at template level" : undefined}
              className={`flex h-7 items-center gap-1.5 rounded-full px-2 text-[12px] transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${cur === i ? "bg-[var(--accent-soft)] font-semibold" : "hover:bg-[var(--hover)]"}`}>
              <span className={`num flex h-4.5 w-4.5 min-w-[18px] items-center justify-center rounded-full border text-[10.5px] ${passed(i) && !(s.optional && !st.passed.call) ? "border-[var(--good)] bg-[var(--good)] text-[var(--surface)]" : "border-[var(--line-strong)] text-[var(--muted)]"}`}>
                {passed(i) && !(s.optional && !st.passed.call) ? "✓" : i + 1}</span>{s.title}{s.optional ? " (optional)" : ""}
            </button>
            {i < flow.length - 1 && <span aria-hidden="true" className="mx-0.5 h-px w-2 bg-[var(--line-strong)]" />}
          </li>
        ))}
      </ol>
    </div>
  );

  const caseTab = (
    <div className="p-4">
      <p className="text-[11.5px] uppercase tracking-wide text-[var(--muted)]">Stage {cur + 1} of {flow.length}</p>
      <h2 className="display mt-0.5 text-[24px]">{f.title}</h2>
      {cur === 0 && <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--ink-2)]">{spec.situation}</p>}
      <div key={f.key} className="fade-in mt-4">
        {f.key === "trade" ? (
          <div className="space-y-3 text-[13.5px]">
            <p>{desk?.trade.task}</p>
            <p className="text-[var(--muted)]">Use the terminal: <span className="font-mono">TKT</span> to price and book, <span className="font-mono">BLTR</span> to check net risk and send it to the desk head. The size must come from your sheet.</p>
            <button onClick={() => setTab("terminal")} className="h-8 rounded-md bg-[var(--accent)] px-3 text-[13px] font-semibold text-[var(--surface)]">Open the terminal</button>
            {st.passed.trade && <p className="text-[var(--good)]">Hedge accepted.</p>}
          </div>
        ) : f.key === "call" ? (
          <div className="space-y-3 text-[13.5px]">
            <p>{desk?.persona.name}, {desk?.persona.role}, is on the line. Resolve the issue with the numbers from your sheet and terminal.</p>
            <button onClick={() => setTab("call")} className="h-8 rounded-md bg-[var(--accent)] px-3 text-[13px] font-semibold text-[var(--surface)]">Pick up the call</button>
            {st.passed.call && <p className="text-[var(--good)]">Resolved.</p>}
          </div>
        ) : f.stage?.key === "construct" ? (
          <div className="space-y-2 text-[13.5px]">
            <p className="text-[var(--ink-2)]">Build each model in the sheet on the left. Switch models here; your cells are saved per model.</p>
            {f.stage.problems.map((p, i) => (
              <button key={p} onClick={() => setPid(p)} aria-pressed={pid === p}
                className={`flex w-full items-center gap-2 rounded-md border px-3 py-2 text-left ${pid === p ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--line)] hover:border-[var(--line-strong)]"}`}>
                <span className="num text-[var(--muted)]">{i + 1}</span><span className="flex-1">{titles.get(p) ?? p}</span>
                <span className={`text-[12px] ${solved.has(p) ? "text-[var(--good)]" : "text-[var(--muted)]"}`}>{solved.has(p) ? "Solved" : pid === p ? "In the sheet" : "To build"}</span>
              </button>
            ))}
          </div>
        ) : f.stage ? (
          <StageView stage={f.stage} spec={spec} st={st} update={update} signedIn={signedIn} solved={solved} titles={titles} onOpenProblem={setPid} onSignIn={onSignIn} />
        ) : null}
      </div>
      <div className="mt-5 flex items-center justify-between border-t border-[var(--line)] pt-3">
        <button disabled={cur === 0} onClick={() => go(cur - 1)} className="h-8 rounded-md px-2 text-[13px] text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-40">Back</button>
        {cur < flow.length - 1 ? (
          <button disabled={!passed(cur)} onClick={() => go(cur + 1)} className="h-8 rounded-md bg-[var(--accent)] px-3 text-[13px] font-semibold text-[var(--surface)] disabled:opacity-40">
            {passed(cur) ? `Next: ${flow[cur + 1].title}` : "Finish this stage"}</button>
        ) : done ? <span className="text-[13px] font-semibold text-[var(--good)]">Case complete</span> : null}
      </div>
    </div>
  );

  return (
    <ProblemWorkspace key={pid} id={pid} backLabel="Case studies" onBack={onBack} onSolved={() => setTick((t) => t + 1)} top={top}
      noHints={desk ? !desk.hints : false} dockTab={tab} onDockTab={setTab}
      dock={[
        { key: "case", label: "Case", render: () => caseTab },
        { key: "terminal", label: "Terminal", render: () => (
          <Terminal blotterKey={id} task={desk?.trade.task} defaultSymbol={desk?.trade.symbol} initial={FIRST_SCREEN[spec.career] ?? "GC"}
            onSubmit={async (t) => { const r = await dapi.trade(id, t.map((x) => ({ symbol: x.symbol, side: x.side, qty: x.qty }))); if (r.correct) update((s) => ({ ...s, passed: { ...s.passed, trade: true } })); return r; }} />) },
        { key: "chart", label: "Chart", render: (sheet) => <ChartBuilder sheet={sheet} /> },
        ...(desk?.persona.name ? [{ key: "call", label: "Call", render: () => (
          <Counterparty sid={id} persona={desk.persona} signedIn={signedIn} onSignIn={onSignIn} resolved={!!st.passed.call}
            onResolved={() => update((s) => ({ ...s, passed: { ...s.passed, call: true } }))} />) }] : []),
      ]} />
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full border border-[var(--line-strong)] px-1.5 py-px text-[11px] text-[var(--ink-2)]">{children}</span>;
}
