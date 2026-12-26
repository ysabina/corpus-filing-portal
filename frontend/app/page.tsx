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
      <nav className="flex w-52 shrink-0 flex-col border-r border-[var(--line)] bg-[var(--rail)] px-3 py-4" aria-label="Main">
        <div className="mb-7 flex items-center gap-2.5 px-2">
          {/* mark: a T-account, the ledger shape every problem is built on */}
          <svg viewBox="0 0 24 24" className="h-6 w-6 text-[var(--accent)]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M3 5.5h18M12 5.5V20" /><path d="M5.5 10h4M5.5 13.5h3M14.5 10h4M14.5 13.5h4M14.5 17h2.5" strokeWidth="1.2" />
          </svg>
          <div><div className="text-[16px] font-bold leading-none tracking-[-0.01em]">Corpus</div><div className="mt-0.5 text-[11.5px] text-[var(--muted)]">Finance on real filings</div></div>
        </div>
        {NAV.map((n) => (
          <button key={n.id} onClick={() => { setView(n.id); if (n.id === "problems") setProblem(null); }}
            aria-current={view === n.id ? "page" : undefined}
            className={`group flex h-9 items-center gap-2.5 rounded-md px-2 text-left text-[13.5px] ${view === n.id ? "font-semibold text-[var(--ink)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>
            <svg viewBox="0 0 20 20" className={`h-4 w-4 ${view === n.id ? "text-[var(--accent)]" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{n.icon}</svg>
            <span className={`py-1 ${view === n.id ? "sel-line" : ""}`}>{n.label}</span>
          </button>
        ))}
        <div className="mt-auto space-y-2 px-2">
          <ThemeToggle />
        </div>
        <div className="mt-3 space-y-2 px-2 text-[11px] leading-relaxed text-[var(--muted)]">
          <p>Every number comes from a 10-K on SEC EDGAR. Fictional companies are labelled.</p>
          <p className="border-t border-[var(--line)] pt-2 text-[var(--ink-2)]">For learning only. Not investment advice.</p>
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
