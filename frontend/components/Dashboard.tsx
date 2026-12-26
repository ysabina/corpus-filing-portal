"use client";

import { useEffect, useMemo, useState } from "react";
import { capi, caseKey, loadInterviews, readiness, readinessWord, type CareerMeta } from "@/lib/careers";
import { LEVEL, loadProgress, papi, type ProblemMeta } from "@/lib/problems";

type Go = (v: "problems" | "companies" | "workbook" | "picture" | "toolkit" | "careers", arg?: string) => void;

const FEATURES: { id: Parameters<Go>[0]; title: string; text: string }[] = [
  { id: "problems", title: "Problems", text: "Five levels, from margins on real filings to professional desk and deal problems. Every answer is checked in code." },
  { id: "companies", title: "Companies", text: "Every SEC filer. Open one, read its description and work its analysis tree; levels you solve carry over." },
  { id: "workbook", title: "Workbook", text: "A spreadsheet on real statements. Click cells to build formulas, like Excel." },
  { id: "picture", title: "Company picture", text: "Charts that unlock as you solve each problem for a company." },
  { id: "toolkit", title: "Toolkit", text: "Calculators for NPV, IRR, WACC and more, each showing its formula." },
  { id: "careers", title: "Careers", text: "Eight finance roles: what the job is, simulation cases and a spoken mock interview." },
];

export default function Dashboard({ go, tick, signedIn }: { go: Go; tick: number; signedIn: boolean }) {
  const [problems, setProblems] = useState<ProblemMeta[]>([]);
  const [careers, setCareers] = useState<CareerMeta[]>([]);
  const [err, setErr] = useState(false);
  useEffect(() => {
    papi.list().then((r) => setProblems(r.problems)).catch(() => setErr(true));
    capi.list().then((r) => setCareers(r.careers)).catch(() => setErr(true));
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const prog = useMemo(() => loadProgress(), [tick]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ivs = useMemo(() => loadInterviews(), [tick]);

  const solvedIds = new Set(Object.entries(prog).filter(([, p]) => p?.solved).map(([k]) => k.split("@")[0]));
  const solved = problems.filter((p) => solvedIds.has(p.id));
  const companies = new Set(Object.entries(prog).filter(([k, p]) => p?.solved && k.includes("@")).map(([k]) => k.split("@")[1])).size;
  const cases = careers.flatMap((c) => c.cases).filter((k) => solvedIds.has(caseKey(k.id))).length;
  const casesTotal = careers.reduce((a, c) => a + c.cases.length, 0);
  const interviews = Object.keys(ivs).length;
  const byLevel = [1, 2, 3, 4, 5].map((l) => ({ l, n: problems.filter((p) => LEVEL[p.difficulty] === l).length, s: solved.filter((p) => LEVEL[p.difficulty] === l).length }));
  const ranked = careers.map((c) => ({ c, r: readiness(c, prog, ivs[c.id]?.best) })).sort((a, b) => b.r.score - a.r.score);
  const next = problems.find((p) => !solvedIds.has(p.id));
  const top = ranked[0];

  const kpis = [
    { label: "Problems solved", value: `${solved.length}`, of: `of ${problems.length}` },
    { label: "Companies analysed", value: `${companies}`, of: "in the catalogue" },
    { label: "Cases solved", value: `${cases}`, of: `of ${casesTotal}` },
    { label: "Interviews taken", value: `${interviews}`, of: `of ${careers.length} roles` },
  ];

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto max-w-6xl px-6 pb-12 pt-7 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div>
            <h1 className="text-[24px] font-bold tracking-[-0.015em]">Dashboard</h1>
            <p className="mt-1 text-[14px] text-[var(--ink-2)]">
              {err ? "Some data did not load because the API is not answering." : next ? <>Next up: {next.title}.</> : "Every problem is solved."}
              {!signedIn && " Progress is kept in this browser until you sign in."}
            </p>
          </div>
          {next && <button onClick={() => go("problems", next.id)} className="h-9 rounded-md bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--surface)] hover:bg-[var(--accent-ink)]">Open next problem</button>}
        </div>

        <dl className="grid grid-cols-2 gap-x-8 gap-y-5 border-b border-[var(--line)] py-6 md:grid-cols-4">
          {kpis.map((k) => (
            <div key={k.label}>
              <dt className="text-[12.5px] text-[var(--muted)]">{k.label}</dt>
              <dd className="mt-0.5"><span key={k.value} className="num tick inline-block text-[30px] font-bold leading-none">{k.value}</span> <span className="text-[12.5px] text-[var(--muted)]">{k.of}</span></dd>
            </div>
          ))}
        </dl>

        <div className="grid gap-10 py-6 lg:grid-cols-[1fr_1fr]">
          <section aria-labelledby="lv">
            <h2 id="lv" className="text-[15px] font-semibold">Progress by level</h2>
            <ul className="mt-3 space-y-2.5">
              {byLevel.map(({ l, n, s }) => (
                <li key={l} className="grid grid-cols-[2.5rem_1fr_3.5rem] items-center gap-3 text-[13px]">
                  <span className="num text-[var(--muted)]">L{l}</span>
                  <span className="meter"><i style={{ width: `${n ? Math.max((s / n) * 100, 1) : 0}%` }} /></span>
                  <span className="num text-right">{s}/{n}</span>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="cr">
            <div className="flex items-baseline justify-between">
              <h2 id="cr" className="text-[15px] font-semibold">Career readiness</h2>
              <button onClick={() => go("careers")} className="text-[12.5px] text-[var(--muted)] underline-offset-2 hover:text-[var(--ink)] hover:underline">All careers</button>
            </div>
            <ul className="mt-3 divide-y divide-[var(--line)] border-y border-[var(--line)]">
              {ranked.map(({ c, r }) => (
                <li key={c.id}>
                  <button onClick={() => go("careers", c.id)} className="grid w-full grid-cols-[1fr_5rem_3rem] items-center gap-3 py-2 text-left text-[13.5px] hover:bg-[var(--hover)]">
                    <span>{c.title}</span>
                    <span className="meter"><i style={{ width: `${Math.max(r.score * 100, 1)}%` }} /></span>
                    <span className="num text-right">{Math.round(r.score * 100)}%</span>
                  </button>
                </li>
              ))}
            </ul>
            {top && <p className="mt-2 text-[12.5px] text-[var(--muted)]">Closest: {top.c.title}, {readinessWord(top.r.score).toLowerCase()}. Readiness = 50% skills + 25% cases + 25% interview.</p>}
          </section>
        </div>

        <section aria-labelledby="can" className="border-t border-[var(--line)] pt-6">
          <h2 id="can" className="text-[15px] font-semibold">What you can do here</h2>
          <ul className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <li key={f.id}>
                <button onClick={() => go(f.id)} className="group text-left">
                  <span className="text-[14px] font-semibold group-hover:text-[var(--accent)]">{f.title}</span>
                  <span className="mt-0.5 block text-[13px] leading-relaxed text-[var(--ink-2)]">{f.text}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <p className="mt-8 text-[12px] text-[var(--muted)]">Educational only. Forecasts and cases are not investment advice. Cases use fictional data.</p>
      </div>
    </div>
  );
}
