"use client";

import { useCallback, useEffect, useState } from "react";
import Picture from "@/components/Picture";
import ProblemList from "@/components/ProblemList";
import ProblemWorkspace from "@/components/ProblemWorkspace";
import ThemeToggle from "@/components/ThemeToggle";
import Toolkit from "@/components/Toolkit";
import WorkbookView from "@/components/WorkbookView";
import { api, type Company } from "@/lib/api";

type View = "problems" | "workbook" | "picture" | "toolkit";

const NAV: { id: View; label: string; icon: React.ReactNode }[] = [
  { id: "problems", label: "Problems", icon: <path d="M4 5h12M4 10h12M4 15h7" /> },
  { id: "workbook", label: "Workbook", icon: <><rect x="3" y="3" width="14" height="14" rx="2" /><path d="M3 8h14M8 3v14" /></> },
  { id: "picture", label: "Company picture", icon: <path d="M3 16l4-5 3 3 4-6 3 4" /> },
  { id: "toolkit", label: "Toolkit", icon: <><circle cx="10" cy="10" r="6.5" /><path d="M10 6.5v7M6.5 10h7" /></> },
];

export default function App() {
  const [view, setView] = useState<View>("problems");
  const [problem, setProblem] = useState<string | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const v = q.get("view") as View | null;
    if (v && NAV.some((n) => n.id === v)) setView(v);
    const p = q.get("problem");
    if (p) { setView("problems"); setProblem(p); }
    if (q.get("cik") || q.get("sheet")) setView("workbook");
    api.companies().then((r) => setCompanies(r.companies)).catch(() => undefined);
  }, []);

  const onCompanies = useCallback((c: Company[]) => setCompanies(c), []);

  return (
    <div className="fixed inset-0 flex">
      <nav className="flex w-56 shrink-0 flex-col border-r border-[var(--line)] bg-[var(--rail)] px-3 py-4" aria-label="Main">
        <div className="mb-6 flex items-center gap-2 px-2">
          <div className="grid h-8 w-8 place-items-center rounded-xl bg-[var(--accent)] text-white">
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 2v16M2 10h16M4.5 4.5l11 11M15.5 4.5l-11 11" /></svg>
          </div>
          <div><div className="serif text-[17px] font-semibold leading-none">Corpus</div><div className="text-[10.5px] text-[var(--muted)]">corporate finance practice</div></div>
        </div>
        {NAV.map((n) => (
          <button key={n.id} onClick={() => { setView(n.id); if (n.id === "problems") setProblem(null); }}
            className={`mb-0.5 flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13.5px] transition ${view === n.id ? "bg-[var(--surface)] font-semibold text-[var(--accent-ink)] shadow-[0_1px_2px_var(--shadow)]" : "text-[var(--ink)] hover:bg-[var(--hover)]"}`}>
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{n.icon}</svg>
            {n.label}
          </button>
        ))}
        <div className="mt-auto space-y-2 px-2">
          <ThemeToggle />
        </div>
        <div className="mt-3 space-y-2 px-2 text-[11px] leading-relaxed text-[var(--muted)]">
          <p>Numbers trace to SEC filings. Fictional scenarios are always labelled.</p>
          <p className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5">Educational use only, not investment advice.</p>
        </div>
      </nav>
      <main className="min-w-0 flex-1">
        {view === "problems" && (problem
          ? <ProblemWorkspace key={problem} id={problem} onBack={() => setProblem(null)} onSolved={() => setTick((t) => t + 1)} />
          : <ProblemList onOpen={setProblem} tick={tick} />)}
        {view === "workbook" && <WorkbookView onCompanies={onCompanies} />}
        {view === "picture" && <Picture companies={companies} tick={tick} />}
        {view === "toolkit" && <div className="h-full bg-[var(--surface)]"><Toolkit companyFcf={null} /></div>}
      </main>
    </div>
  );
}
