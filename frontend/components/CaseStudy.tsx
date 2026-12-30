"use client";
import Plot from "@/components/Plot";
import CaseTheory from "@/components/CaseTheory";

// Case study: analyze the data, document a plan, construct the model, work the graphs, present a memo.
// Every number and answer key comes from the server; this screen only records what the learner does.
import { useEffect, useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { emptyState, loadStudy, sapi, saveStudy, type ChartTask, type SQ, type Stage, type StudySpec, type StudyState, type WriteRes, saveStudyProg } from "@/lib/studies";

const COLORS = ["var(--accent)", "var(--term-amber)", "var(--input-blue)", "var(--good)"];
const axis = { stroke: "var(--muted)", tick: { fontSize: 11, fill: "var(--muted)" } } as const;
const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
const fmt = (v: number) => (Math.abs(v) >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 0 }) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));

export default function CaseStudy({ id, signedIn, solved, titles, onOpenProblem, onSignIn, onBack }: {
  id: string; signedIn: boolean; solved: Set<string>; titles: Map<string, string>; onOpenProblem: (pid: string) => void; onSignIn: () => void; onBack: () => void;
}) {
  const [spec, setSpec] = useState<StudySpec | null>(null);
  const [err, setErr] = useState("");
  const [st, setSt] = useState<StudyState>(emptyState());
  const [cur, setCur] = useState(0);
  useEffect(() => { setSt(loadStudy(id)); sapi.get(id).then(setSpec).catch((e) => setErr(e.message)); }, [id]);
  const update = (f: (s: StudyState) => StudyState) => setSt((s) => { const n = f(s); saveStudy(id, n); return n; });

  const stages = spec?.stages ?? [];
  const passed = (i: number) => {
    const s = stages[i];
    if (!s) return false;
    if (s.key === "construct") return s.problems.every((p) => solved.has(p));
    if (s.key === "present") return !!st.passed.present && !!st.results[s.decision.id]?.correct;
    return !!st.passed[s.key];
  };
  useEffect(() => { if (stages.length) saveStudyProg(id, stages.filter((_, i) => passed(i)).length, stages.length); }); // stage count for the roadmap
  const unlocked = (i: number) => stages.slice(0, i).every((_, j) => passed(j));
  useEffect(() => { const first = stages.findIndex((_, i) => !passed(i)); if (first > 0) setCur(first); }, [spec]); // eslint-disable-line react-hooks/exhaustive-deps

  if (err) return <p className="text-[14px] text-[var(--neg)]">Could not load the case study: {err}</p>;
  if (!spec) return <p className="text-[14px] text-[var(--muted)]">Loading the case study.</p>;
  const stage = stages[cur];
  const doneAll = stages.every((_, i) => passed(i));

  return (
    <div className="grid gap-6 lg:grid-cols-[13rem_1fr]">
      <nav aria-label="Case study stages" className="lg:sticky lg:top-0 lg:self-start">
        <button onClick={onBack} className="mb-3 text-[12.5px] text-[var(--muted)] hover:text-[var(--ink)]">← All case studies</button>
        <ol className="space-y-1">
          {stages.map((s, i) => (
            <li key={s.key}>
              <button disabled={!unlocked(i)} onClick={() => setCur(i)} aria-current={cur === i ? "step" : undefined}
                className={`flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-[13.5px] transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 ${cur === i ? "bg-[var(--accent-soft)] font-semibold" : "hover:bg-[var(--hover)]"}`}>
                <span className={`num flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11.5px] ${passed(i) ? "border-[var(--good)] bg-[var(--good)] text-[var(--surface)]" : cur === i ? "border-[var(--accent)] text-[var(--accent-ink)]" : "border-[var(--line-strong)] text-[var(--muted)]"}`}>{passed(i) ? "✓" : i + 1}</span>
                {s.title}
              </button>
            </li>
          ))}
        </ol>
        {doneAll && <p className="mt-4 rounded-md border border-[var(--good-line)] bg-[var(--good-soft)] px-3 py-2 text-[12.5px]">Case complete. Export your memo from the Present stage.</p>}
      </nav>

      <div className="min-w-0">
        <p className="text-[12px] text-[var(--muted)]">{spec.fictional ? <span className="font-semibold text-[var(--watch)]">FICTIONAL </span> : <span className="font-semibold text-[var(--good)]">Official data </span>}
          {spec.sources.filter((s) => s.url).map((s) => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{s.name}</a>)}</p>
        <h2 className="display mt-1 text-[30px]">{spec.title}</h2>
        {cur === 0 && <p className="mt-2 max-w-3xl text-[14.5px] leading-relaxed text-[var(--ink-2)]">{spec.situation}</p>}
        <div key={stage.key} className="fade-in mt-5">
          <StageView stage={stage} spec={spec} st={st} update={update} signedIn={signedIn} solved={solved} titles={titles} onOpenProblem={onOpenProblem} onSignIn={onSignIn} />
        </div>
        <div className="mt-6 flex items-center justify-between border-t border-[var(--line)] pt-4">
          <button disabled={cur === 0} onClick={() => setCur(cur - 1)} className="h-8 rounded-md px-3 text-[13px] text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-40">Back</button>
          {cur < stages.length - 1 && (
            <button disabled={!passed(cur)} onClick={() => setCur(cur + 1)} className="h-9 rounded-md bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--surface)] disabled:opacity-40">
              {passed(cur) ? `Next: ${stages[cur + 1].title}` : "Finish this stage to continue"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export type Props = { stage: Stage; spec: StudySpec; st: StudyState; update: (f: (s: StudyState) => StudyState) => void; signedIn: boolean; solved: Set<string>; titles: Map<string, string>; onOpenProblem: (pid: string) => void; onSignIn: () => void };

export function StageView(p: Props) {
  const s = p.stage;
  if (s.key === "analyze") return <Analyze {...p} stage={s} />;
  if (s.key === "document") return <Writing {...p} stage={s} intro={s.prompt} minWords={40} />;
  if (s.key === "construct") return <Construct {...p} stage={s} />;
  if (s.key === "graph") return <Graph {...p} stage={s} />;
  return <Present {...p} stage={s} />;
}

function Questions({ qs, stageKey, spec, st, update }: { qs: SQ[]; stageKey: string; spec: StudySpec; st: StudyState; update: Props["update"] }) {
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      const r = await sapi.check(spec.id, stageKey, Object.fromEntries(qs.map((q) => [q.id, st.answers[q.id] ?? ""])));
      update((x) => ({ ...x, passed: { ...x.passed, [stageKey]: r.passed }, results: { ...x.results, ...Object.fromEntries(r.results.map((y) => [y.id, { correct: y.correct, why: y.why }])) } }));
    } finally { setBusy(false); }
  };
  return (
    <div className="space-y-4">
      {qs.map((q, i) => {
        const res = p_res(st, q.id);
        return (
          <fieldset key={q.id} className="rounded-md border border-[var(--line)] bg-[var(--surface)] p-4">
            <legend className="px-1 text-[13.5px] font-semibold"><span className="num mr-2 text-[var(--muted)]">{i + 1}</span>{q.text}</legend>
            {q.kind === "choice" ? (
              <div className="mt-1 flex flex-wrap gap-2">
                {q.options.map((o, k) => (
                  <button key={o} onClick={() => update((x) => ({ ...x, answers: { ...x.answers, [q.id]: String(k) } }))} aria-pressed={st.answers[q.id] === String(k)}
                    className={`rounded-md border px-3 py-1.5 text-[13px] transition-colors duration-150 ${st.answers[q.id] === String(k) ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--line)] hover:border-[var(--line-strong)]"}`}>{o}</button>
                ))}
              </div>
            ) : (
              <label className="mt-1 flex items-center gap-2 text-[13px]">
                <input inputMode="decimal" value={st.answers[q.id] ?? ""} onChange={(e) => update((x) => ({ ...x, answers: { ...x.answers, [q.id]: e.target.value } }))}
                  className="num h-8 w-32 rounded-md border border-[var(--line-strong)] bg-[var(--bg)] px-2" aria-label={q.text} />
                <span className="text-[var(--muted)]">{q.unit}</span>
              </label>
            )}
            {res && <p className={`fade-in mt-2 text-[12.5px] ${res.correct ? "text-[var(--good)]" : "text-[var(--bad)]"}`}>{res.correct ? `Right. ${res.why ?? ""}` : "Not yet. Look at the data again."}</p>}
          </fieldset>
        );
      })}
      <button onClick={submit} disabled={busy} className="h-9 rounded-md bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--surface)] disabled:opacity-50">{busy ? "Checking" : "Check answers"}</button>
    </div>
  );
}
const p_res = (st: StudyState, id: string) => st.results[id];

function DataChart({ x, series, yLabel }: { x: string[]; series: { name: string; values: number[] }[]; yLabel: string }) {
  return <Plot xLabels={x} yName={yLabel} xName="date" height={280}
    series={series.map((s) => ({ name: s.name, pts: s.values.map((v, i) => [i, v] as [number, number]).filter(([, v]) => typeof v === "number" && isFinite(v)) }))} />;
}

function Analyze(p: Props & { stage: Extract<Stage, { key: "analyze" }> }) {
  const s = p.stage;
  return (
    <div className="space-y-5">
      <p className="text-[14px] text-[var(--ink-2)]">Read the data before you touch a model. What moved, by how much, and what does it say about the market?</p>
      {s.chart && <DataChart x={s.chart.x} series={s.chart.series} yLabel={s.chart.y_label} />}
      <details className="rounded-md border border-[var(--line)]">
        <summary className="cursor-pointer px-3 py-2 text-[13px] font-semibold">Data table <span className="font-normal text-[var(--muted)]">{s.data.note}</span></summary>
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-[12.5px]">
            <thead className="sticky top-0 bg-[var(--header-bg)]"><tr>{s.data.columns.map((c) => <th key={c} className="px-3 py-1.5 text-left font-semibold">{c}</th>)}</tr></thead>
            <tbody>{s.data.rows.map((r, i) => <tr key={i} className="border-t border-[var(--line)]">{r.map((v, j) => <td key={j} className={`px-3 py-1 ${typeof v === "number" ? "num text-[var(--input-blue)]" : ""}`}>{String(v)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </details>
      <Questions qs={s.questions} stageKey="analyze" spec={p.spec} st={p.st} update={p.update} />
    </div>
  );
}

function Brief({ spec, st, rubric }: { spec: StudySpec; st: StudyState; rubric: string[] }) {
  const an = spec.stages.find((x) => x.key === "analyze") as Extract<Stage, { key: "analyze" }> | undefined;
  const con = spec.stages.find((x) => x.key === "construct") as Extract<Stage, { key: "construct" }> | undefined;
  const found = (an?.questions ?? []).map((q) => ({ q, r: st.results[q.id] })).filter((x) => x.r?.correct && x.r.why);
  const box = "group rounded-md border border-[var(--line)] px-3 py-2";
  const sum = (t: string) => <summary className="cursor-pointer list-none text-[13px] font-semibold"><span className="mr-1.5 inline-block text-[var(--muted)] transition-transform group-open:rotate-90">›</span>{t}</summary>;
  return (
    <div className="space-y-2">
      <details open className={box}>{sum("The case")}
        <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ink-2)]">{spec.fictional && <b>FICTIONAL. </b>}{spec.situation}</p>
        {spec.sources.length > 0 && <p className="mt-1 text-[12px] text-[var(--muted)]">Data: {spec.sources.map((x, i) => <span key={x.url}>{i ? ", " : ""}<a href={x.url} target="_blank" rel="noreferrer" className="underline">{x.name}</a></span>)}</p>}
      </details>
      <details open className={box}>{sum("What you found in Analyze")}
        {found.length ? <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[13px] leading-relaxed text-[var(--ink-2)]">{found.map(({ q, r }) => <li key={q.id}><span className="text-[var(--muted)]">{q.text}</span> {r!.why}</li>)}</ul>
          : <p className="mt-1.5 text-[13px] text-[var(--muted)]">Answer the Analyze questions first; your findings will appear here to build the plan on.</p>}
      </details>
      {an && (
        <details className={box}>{sum("Data table")}
          <div className="mt-1.5 max-h-60 overflow-auto"><table className="w-full text-[12.5px]"><thead><tr>{an.data.columns.map((c) => <th key={c} className="px-2 py-1 text-left font-semibold">{c}</th>)}</tr></thead>
            <tbody>{an.data.rows.map((r, i) => <tr key={i} className="border-t border-[var(--line)]">{r.map((v, j) => <td key={j} className="num px-2 py-0.5">{String(v)}</td>)}</tr>)}</tbody></table></div>
          <p className="mt-1 text-[11.5px] text-[var(--muted)]">{an.data.note}</p>
        </details>
      )}
      <details className={box}>{sum("Questions your write-up must answer")}
        <ol className="mt-1.5 space-y-1 text-[13px] leading-relaxed text-[var(--ink-2)]">{rubric.map((x, i) => <li key={i} className="flex gap-2"><span className="num text-[var(--muted)]">{i + 1}</span><span>Does it cover {x}?</span></li>)}</ol>
      </details>
      {con && <CaseTheory steps={con.problems} />}
    </div>
  );
}

function Writing(p: Props & { stage: Extract<Stage, { key: "document" | "present" }>; intro: string; minWords: number; extra?: React.ReactNode }) {
  const s = p.stage;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const total = s.fields.reduce((n, f) => n + words(p.st.fields[`${s.key}.${f.id}`] ?? ""), 0);
  const review: WriteRes | undefined = p.st.reviews[s.key];
  const submit = async () => {
    setMsg("");
    if (!p.signedIn) {
      p.update((x) => ({ ...x, passed: { ...x.passed, [s.key]: total >= p.minWords } }));
      setMsg("Saved on this device. Sign in to have it reviewed against the rubric.");
      return;
    }
    setBusy(true);
    try {
      const r = await sapi.write(p.spec.id, s.key, Object.fromEntries(s.fields.map((f) => [f.label, p.st.fields[`${s.key}.${f.id}`] ?? ""])));
      p.update((x) => ({ ...x, reviews: { ...x.reviews, [s.key]: r }, passed: { ...x.passed, [s.key]: r.score >= 3 } }));
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-4">
      <p className="text-[14px] text-[var(--ink-2)]">{p.intro}</p>
      <Brief spec={p.spec} st={p.st} rubric={s.rubric} />
      <div className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-[12.5px]"><span className="font-semibold">Scored on: </span>{s.rubric.join("; ")}.</div>
      {s.fields.map((f) => (
        <label key={f.id} className="block">
          <span className="text-[13.5px] font-semibold">{f.label}</span> <span className="text-[12px] text-[var(--muted)]">{f.hint}</span>
          <textarea value={p.st.fields[`${s.key}.${f.id}`] ?? ""} onChange={(e) => p.update((x) => ({ ...x, fields: { ...x.fields, [`${s.key}.${f.id}`]: e.target.value } }))}
            rows={3} maxLength={1500} className="mt-1 w-full resize-y rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 text-[13.5px] leading-relaxed" />
        </label>
      ))}
      {p.extra}
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={submit} disabled={busy || total < p.minWords} className="h-9 rounded-md bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--surface)] disabled:opacity-40">
          {busy ? "Reviewing" : p.signedIn ? "Submit for review" : "Save and continue"}
        </button>
        <span className="num text-[12px] text-[var(--muted)]">{total} words{total < p.minWords ? `, at least ${p.minWords}` : ""}</span>
        {!p.signedIn && <button onClick={p.onSignIn} className="text-[12.5px] text-[var(--accent-ink)] underline">Sign in for a review</button>}
      </div>
      {msg && <p className="text-[12.5px] text-[var(--muted)]">{msg}</p>}
      {review && (
        <div className="fade-in rounded-md border border-[var(--line)] bg-[var(--surface)] p-4 text-[13px]">
          <p><span className="num text-[18px] font-semibold">{review.score}/5</span> <span className="text-[var(--muted)]">{review.scorer === "study" ? "reviewed by Claude" : "keyword rubric"}</span>{review.score < 3 && <span className="text-[var(--bad)]"> · 3 or more to continue</span>}</p>
          <p className="mt-1 leading-relaxed">{review.feedback}</p>
          {review.missing.length > 0 && <p className="mt-1 text-[12.5px] text-[var(--muted)]">Missing: {review.missing.join("; ")}</p>}
        </div>
      )}
    </div>
  );
}

function Construct(p: Props & { stage: Extract<Stage, { key: "construct" }> }) {
  return (
    <div className="space-y-3">
      <p className="text-[14px] text-[var(--ink-2)]">Build the numbers your plan depends on. Each model opens in the sheet; solve it, then come back. Your later stages use these results.</p>
      <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
        {p.stage.problems.map((pid, i) => (
          <li key={pid} className="flex items-center gap-3 py-2.5">
            <span className="num w-5 text-[var(--muted)]">{i + 1}</span>
            <span className={`w-16 text-[12px] ${p.solved.has(pid) ? "text-[var(--good)]" : "text-[var(--muted)]"}`}>{p.solved.has(pid) ? "Solved" : "To build"}</span>
            <span className="flex-1 text-[14px]">{p.titles.get(pid) ?? pid}</span>
            <button onClick={() => p.onOpenProblem(pid)} className="h-8 rounded-md border border-[var(--line-strong)] px-3 text-[12.5px] hover:border-[var(--accent)]">Open the model</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SliderChart({ t, value, onChange }: { t: ChartTask; value: number; onChange: (i: number) => void }) {
  const xs = t.x as number[];
  const rows = xs.map((x, i) => Object.fromEntries([["x", x], ...t.series.map((s) => [s.name, s.values[i]])]));
  const y0 = t.series[0].values[value];
  return (
    <div>
      <div className="h-64 w-full">
        <ResponsiveContainer>
          <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 4, left: 4 }}>
            <CartesianGrid stroke="var(--grid-line)" />
            <XAxis dataKey="x" type="number" domain={["dataMin", "dataMax"]} {...axis} label={{ value: t.x_label, position: "insideBottom", offset: -2, fontSize: 11, fill: "var(--muted)" }} />
            <YAxis {...axis} width={70} tickFormatter={fmt} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {t.ref_y !== null && <ReferenceLine y={t.ref_y} stroke="var(--bad)" strokeDasharray="5 4" label={{ value: `Limit ${fmt(t.ref_y)}`, fontSize: 11, fill: "var(--bad)", position: "insideTopRight" }} />}
            <ReferenceLine x={xs[value]} stroke="var(--ink)" strokeOpacity={0.4} />
            {t.series.map((s, i) => <Line key={s.name} dataKey={s.name} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot={false} isAnimationActive={false} />)}
            <ReferenceDot x={xs[value]} y={y0} r={5} fill="var(--accent)" stroke="var(--surface)" />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex items-center gap-3">
        <input type="range" min={0} max={xs.length - 1} value={value} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 accent-[var(--accent)]" aria-label={t.x_label} />
        <span className="num w-56 text-right text-[12.5px]">{t.x_label.split(" (")[0]} <b>{fmt(xs[value])}</b> · {t.series[0].name.split(" (")[0]} <b>{fmt(y0)}</b></span>
      </div>
    </div>
  );
}

function PickChart({ t, picked, onPick }: { t: ChartTask; picked: number | null; onPick: (i: number) => void }) {
  const rows = t.x.map((x, i) => Object.fromEntries([["x", x], ...t.series.map((s) => [s.name, s.values[i]])]));
  return (
    <div className="h-72 w-full cursor-crosshair">
      <ResponsiveContainer>
        <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 4, left: 4 }}
          onClick={(e) => { const i = (e as { activeTooltipIndex?: number } | null)?.activeTooltipIndex; if (typeof i === "number") onPick(i); }}>
          <CartesianGrid stroke="var(--grid-line)" />
          <XAxis dataKey="x" {...axis} interval="preserveStartEnd" minTickGap={18} />
          <YAxis {...axis} width={56} domain={["auto", "auto"]} tickFormatter={fmt} />
          <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", fontSize: 12 }} formatter={(v: number) => fmt(v)} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {picked !== null && <ReferenceLine x={t.x[picked] as string} stroke="var(--accent)" strokeWidth={2} />}
          {t.series.map((s, i) => <Line key={s.name} dataKey={s.name} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot={false} isAnimationActive={false} />)}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function Graph(p: Props & { stage: Extract<Stage, { key: "graph" }> }) {
  const tasks = p.stage.tasks;
  const [pos, setPos] = useState<Record<string, number>>(() => Object.fromEntries(tasks.map((t) => [t.id, Number(p.st.answers[`${t.id}.i`] ?? Math.floor(t.x.length / 2))])));
  const [busy, setBusy] = useState(false);
  const value = (t: ChartTask, i: number) => (t.kind === "slider" ? Number(t.x[i]) : t.unit === "y" ? parseFloat(String(t.x[i])) : i);
  const submit = async () => {
    setBusy(true);
    try {
      const r = await sapi.check(p.spec.id, "graph", Object.fromEntries(tasks.map((t) => [t.id, value(t, pos[t.id])])));
      p.update((x) => ({ ...x, passed: { ...x.passed, graph: r.passed }, answers: { ...x.answers, ...Object.fromEntries(tasks.map((t) => [`${t.id}.i`, String(pos[t.id])])) },
        results: { ...x.results, ...Object.fromEntries(r.results.map((y) => [y.id, { correct: y.correct, why: y.why }])) } }));
    } finally { setBusy(false); }
  };
  return (
    <div className="space-y-6">
      <p className="text-[14px] text-[var(--ink-2)]">Work the risk visually. Click a chart to pick a point, or drag the slider to move through scenarios. The numbers come from your model&apos;s inputs.</p>
      {tasks.map((t, i) => {
        const res = p.st.results[t.id];
        return (
          <section key={t.id} className="rounded-md border border-[var(--line)] bg-[var(--surface)] p-4">
            <h3 className="text-[13.5px] font-semibold"><span className="num mr-2 text-[var(--muted)]">{i + 1}</span>{t.text}</h3>
            <div className="mt-3">
              {t.kind === "slider"
                ? <SliderChart t={t} value={pos[t.id]} onChange={(v) => setPos((o) => ({ ...o, [t.id]: v }))} />
                : <PickChart t={t} picked={pos[t.id] ?? null} onPick={(v) => setPos((o) => ({ ...o, [t.id]: v }))} />}
            </div>
            {t.kind === "pick" && <p className="mt-1 text-[12.5px] text-[var(--muted)]">Picked: <b className="text-[var(--ink)]">{String(t.x[pos[t.id]])}</b></p>}
            {res && <p className={`fade-in mt-2 text-[12.5px] ${res.correct ? "text-[var(--good)]" : "text-[var(--bad)]"}`}>{res.correct ? `Right. ${res.why ?? ""}` : "Not yet. Move it and check again."}</p>}
          </section>
        );
      })}
      <button onClick={submit} disabled={busy} className="h-9 rounded-md bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--surface)] disabled:opacity-50">{busy ? "Checking" : "Check graphs"}</button>
    </div>
  );
}

function Present(p: Props & { stage: Extract<Stage, { key: "present" }> }) {
  const s = p.stage;
  const q = s.decision;
  const [busy, setBusy] = useState(false);
  const res = p.st.results[q.id];
  const decide = async () => {
    setBusy(true);
    try {
      const r = await sapi.check(p.spec.id, "present", { [q.id]: p.st.answers[q.id] ?? "" });
      p.update((x) => ({ ...x, results: { ...x.results, [q.id]: { correct: r.results[0].correct, why: r.results[0].why } } }));
    } finally { setBusy(false); }
  };
  const memo = useMemo(() => [`# ${p.spec.title}`, p.spec.fictional ? "FICTIONAL scenario." : `Official data: ${p.spec.sources.map((x) => `${x.name} (${x.url})`).join("; ")}`, "",
    ...s.fields.flatMap((f) => [`## ${f.label}`, p.st.fields[`present.${f.id}`] ?? "", ""]), "Educational only, not investment advice."].join("\n"), [p.spec, p.st.fields, s.fields]);
  const download = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([memo], { type: "text/markdown" })); a.download = `${p.spec.id}-memo.md`; a.click(); };
  const decisionBlock = (
    <fieldset className="rounded-md border border-[var(--line)] bg-[var(--surface)] p-4">
      <legend className="px-1 text-[13.5px] font-semibold">The call: {q.text}</legend>
      <div className="mt-1 flex flex-wrap gap-2">
        {q.options.map((o, k) => (
          <button key={o} onClick={() => p.update((x) => ({ ...x, answers: { ...x.answers, [q.id]: String(k) } }))} aria-pressed={p.st.answers[q.id] === String(k)}
            className={`rounded-md border px-3 py-1.5 text-[13px] ${p.st.answers[q.id] === String(k) ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--line)] hover:border-[var(--line-strong)]"}`}>{o}</button>
        ))}
        <button onClick={decide} disabled={busy || p.st.answers[q.id] === undefined} className="h-8 rounded-md border border-[var(--accent)] px-3 text-[12.5px] text-[var(--accent-ink)] disabled:opacity-40">Lock it in</button>
      </div>
      {res && <p className={`fade-in mt-2 text-[12.5px] ${res.correct ? "text-[var(--good)]" : "text-[var(--bad)]"}`}>{res.correct ? `Right. ${res.why ?? ""}` : "Not the call the numbers support. Look back at your graphs."}</p>}
    </fieldset>
  );
  return (
    <div className="space-y-4">
      <Writing {...p} stage={s} minWords={80}
        intro="Write the one-page note your desk head reads before the morning meeting. Use the four sections every trade pitch uses, and quote your numbers." extra={decisionBlock} />
      <div className="flex gap-3 border-t border-[var(--line)] pt-3">
        <button onClick={download} className="h-8 rounded-md border border-[var(--line-strong)] px-3 text-[12.5px]">Export memo (.md)</button>
        {!res?.correct && <span className="self-center text-[12px] text-[var(--muted)]">The stage passes when the memo is reviewed and the call is right.</span>}
      </div>
    </div>
  );
}
