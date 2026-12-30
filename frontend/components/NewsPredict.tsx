"use client";

// One headline: the article's summary, background on why it moves markets, and a prediction to quantify.
// The card comes from a server workflow (agent-written when signed in, playbook otherwise). Every
// statistic is computed from stored official data; the worksheet grades the learner's own formulas.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import ProblemWorkspace, { type WorkspaceSource } from "@/components/ProblemWorkspace";
import { request } from "@/lib/http";
import type { GradeRes, ProblemSpec } from "@/lib/problems";

type Stats = { id: string; label: string; unit: string; move_unit: string; last: number; last_date: string; observations: number;
  daily_sd: number; horizon_days: number; horizon_sd: number; largest_move: number; source: { name: string; url: string } };
export type Card = { summary: string; background: string[]; question: string; series: string; drivers: { label: string; direction: "up" | "down" }[];
  agent: string; stats: Stats; choices: string[]; tool_calls: number; notice: string; signed_in: boolean };
type News = { title: string; summary?: string; provider?: string; url?: string };

const post = (body: unknown) => ({ method: "POST", body: JSON.stringify(body) });
const cache = new Map<string, Promise<Card>>();
const getCard = (cid: string, n: News, event: string) => {
  const k = `${cid}|${n.url ?? n.title}`;
  if (!cache.has(k)) cache.set(k, request<Card>(`/v1/careers/${cid}/predict`, post({ title: n.title, summary: n.summary ?? "", provider: n.provider ?? "", url: n.url ?? "", event })));
  return cache.get(k)!;
};
const sheetApi = (b: { series: string; horizon: number; move: number; p_up: number; title: string }, values?: Record<string, number | null>, reveal = false) =>
  request<ProblemSpec & { grade?: GradeRes }>("/v1/predict/sheet", post({ ...b, values: values ?? {}, reveal }));
const fmt = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 4 });

export default function NewsPredict({ cid, news, event }: { cid: string; news: News; event: string }) {
  const [c, setC] = useState<Card | null>(null);
  const [err, setErr] = useState("");
  const [move, setMove] = useState("");
  const [pUp, setPUp] = useState("50");
  const [ws, setWs] = useState<WorkspaceSource | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setC(null); setErr(""); getCard(cid, news, event).then(setC).catch((e) => setErr(e.message)); }, [cid, news, event]);
  if (err) return <p className="text-[12.5px] text-[var(--neg)]">The prediction card did not load: {err}</p>;
  if (!c) return <p className="text-[12.5px] text-[var(--muted)]">Reading the article and the official data. The assistant takes about ten seconds.</p>;
  const st = c.stats;
  const m = Number(move), p = Number(pUp) / 100;
  const valid = move.trim() !== "" && Number.isFinite(m) && Number.isFinite(p) && p >= 0 && p <= 1;

  async function open() {
    if (!valid) return;
    setBusy(true);
    const body = { series: c!.series, horizon: st.horizon_days, move: m, p_up: p, title: news.title };
    try {
      const r = await sheetApi(body);
      const spec = { ...r, id: `predict-${c!.series}`, company: { cik: "news", name: st.label, ticker: st.id, is_synthetic: false }, as_of: st.last_date,
        difficulty: "Medium", track: "Prediction", pattern: "Size a view", fictional: false, unlocks: "", data_coverage: null,
        notice: "Official data plus your prediction. Educational only, not investment advice." } as unknown as ProblemSpec;
      setWs({ get: async () => spec, submit: async (values, reveal) => (await sheetApi(body, values, reveal)).grade! });
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not build the worksheet."); }
    setBusy(false);
  }

  return (
    <div className="mt-2 space-y-3 rounded-md bg-[var(--bg)] p-3 text-[13px]">
      <div className="grid gap-3 md:grid-cols-2">
        <section><p className="text-[11.5px] font-semibold text-[var(--muted)]">Summary</p><p className="mt-0.5 leading-relaxed">{c.summary || "The feed gave no summary for this article. Open it to read the full story."}</p>
          {news.provider && <p className="mt-1 text-[11.5px] text-[var(--muted)]">From {news.provider}{c.agent !== "offline" ? ", summarised by the assistant" : ""}</p>}</section>
        <section><p className="text-[11.5px] font-semibold text-[var(--muted)]">Background</p>
          <ul className="mt-0.5 list-disc space-y-0.5 pl-4 leading-relaxed">{c.background.filter(Boolean).map((b) => <li key={b}>{b}</li>)}</ul></section>
      </div>
      <section className="rounded-md border border-[var(--line)] bg-[var(--surface)] p-3">
        <p className="text-[11.5px] font-semibold text-[var(--accent-ink)]">Predict and quantify</p>
        <p className="mt-0.5 font-medium leading-snug">{c.question}</p>
        <p className="mt-1.5 text-[12px] text-[var(--muted)]">
          {st.label} was <span className="num">{fmt(st.last)}</span> {st.unit} on <span className="num">{st.last_date}</span>. Data:{" "}
          <a href={st.source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{st.source.name.split(",")[0]}</a>, {st.observations} observations.
          You will compute the typical move in the worksheet.
        </p>
        {c.drivers.length > 0 && <ul className="mt-2 flex flex-wrap gap-1.5 text-[12px]">{c.drivers.map((d) => <li key={d.label} className="rounded border border-[var(--line)] px-1.5 py-0.5"><span className={d.direction === "up" ? "text-[var(--good)]" : "text-[var(--bad)]"}>{d.direction === "up" ? "Up" : "Down"}</span> if {d.label.replace(/\.$/, "").replace(/^./, (x) => x.toLowerCase())}</li>)}</ul>}
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="text-[12px]">Your move over {st.horizon_days} days ({st.move_unit})
            <input value={move} onChange={(e) => setMove(e.target.value)} inputMode="decimal" placeholder={st.move_unit === "basis points" ? "e.g. -8" : "e.g. 0.5"}
              className="num mt-0.5 block h-8 w-36 rounded-md border border-[var(--line-strong)] bg-[var(--bg)] px-2" /></label>
          <label className="text-[12px]">Chance it rises (%)
            <input value={pUp} onChange={(e) => setPUp(e.target.value)} inputMode="decimal" className="num mt-0.5 block h-8 w-24 rounded-md border border-[var(--line-strong)] bg-[var(--bg)] px-2" /></label>
          <button onClick={open} disabled={!valid || busy} className="h-8 rounded-md bg-[var(--accent)] px-3 text-[13px] font-semibold text-[var(--surface)] disabled:opacity-40">{busy ? "Building" : "Open the worksheet"}</button>
        </div>
        <p className="mt-2 text-[11px] text-[var(--muted)]">{c.agent === "offline" ? (c.signed_in ? "Playbook card." : "Playbook card. Sign in for an article-specific card written by the assistant.") : `Written by the assistant after ${c.tool_calls} data lookup${c.tool_calls === 1 ? "" : "s"}; every number was checked against the article and official data.`} {c.notice}</p>
      </section>
      {ws && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[90] bg-[var(--bg)]"><ProblemWorkspace id={`predict-${c.series}`} source={ws} onBack={() => setWs(null)} backLabel="Dashboard" onSolved={() => undefined} /></div>, document.body)}
    </div>
  );
}
