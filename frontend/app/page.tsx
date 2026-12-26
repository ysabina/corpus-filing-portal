"use client";

import { useCallback, useEffect, useState } from "react";
import Companies from "@/components/Companies";
import Picture from "@/components/Picture";
import ProblemList from "@/components/ProblemList";
import ProblemWorkspace from "@/components/ProblemWorkspace";
import SignIn from "@/components/SignIn";
import ThemeToggle from "@/components/ThemeToggle";
import Toolkit from "@/components/Toolkit";
import WorkbookView from "@/components/WorkbookView";
import { api, type Company } from "@/lib/api";
import { authApi, SIGNED_OUT, type User } from "@/lib/http";

type View = "problems" | "companies" | "workbook" | "picture" | "toolkit";

const NAV: { id: View; label: string; icon: React.ReactNode }[] = [
  { id: "problems", label: "Problems", icon: <path d="M4 5h12M4 10h12M4 15h7" /> },
  { id: "companies", label: "Companies", icon: <><path d="M3 17h14M5 17V7l5-3 5 3v10" /><path d="M8 10h1M11 10h1M8 13h1M11 13h1" /></> },
  { id: "workbook", label: "Workbook", icon: <><rect x="3" y="3" width="14" height="14" rx="2" /><path d="M3 8h14M8 3v14" /></> },
  { id: "picture", label: "Company picture", icon: <path d="M3 16l4-5 3 3 4-6 3 4" /> },
  { id: "toolkit", label: "Toolkit", icon: <><circle cx="10" cy="10" r="6.5" /><path d="M10 6.5v7M6.5 10h7" /></> },
];

const ORDER: View[] = ["problems", "companies", "workbook", "picture", "toolkit"];

export default function App() {
  // undefined while checking the session, null when signed out
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    authApi.me().then((r) => setUser(r.user)).catch(() => setUser(null));
    const out = () => { setUser(null); setNotice("Your session ended. Sign in again."); };
    window.addEventListener(SIGNED_OUT, out);
    return () => window.removeEventListener(SIGNED_OUT, out);
  }, []);
  if (user === undefined) return <div className="fixed inset-0 bg-[var(--bg)]" />;
  if (user === null) return <SignIn notice={notice} onIn={(u) => { setNotice(null); setUser(u); }} />;
  return <Shell user={user} onSignOut={async () => { await authApi.logout().catch(() => undefined); setNotice(null); setUser(null); }} />;
}

function Shell({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [view, setView] = useState<View>("problems");
  const [problem, setProblem] = useState<string | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [tick, setTick] = useState(0);
  // null until read from storage, so the rail does not animate from the wrong width on load
  const [collapsed, setCollapsed] = useState<boolean | null>(null);
  // direction of the last move, so the page slides the way you went
  const [dir, setDir] = useState<"fwd" | "back" | "up">("up");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const v = q.get("view") as View | null;
    if (v && NAV.some((n) => n.id === v)) setView(v);
    const p = q.get("problem");
    if (p) { setView("problems"); setProblem(p); }
    if (q.get("cik") || q.get("sheet")) setView("workbook");
    const saved = localStorage.getItem("corpus.rail.collapsed");
    setCollapsed(saved === null ? window.innerWidth < 1100 : saved === "1");
    api.companies().then((r) => setCompanies(r.companies)).catch(() => undefined);
  }, []);

  const toggleRail = useCallback(() => setCollapsed((c) => { const n = !c; localStorage.setItem("corpus.rail.collapsed", n ? "1" : "0"); return n; }), []);
  useEffect(() => {
    // "[" toggles the menu, like most work apps; ignored while typing in a field or a cell
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== "[" || e.metaKey || e.ctrlKey || e.altKey || t.closest("input, textarea, select, [contenteditable=true]")) return;
      e.preventDefault(); toggleRail();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleRail]);

  const go = (v: View) => {
    setDir(ORDER.indexOf(v) >= ORDER.indexOf(view) ? "fwd" : "back");
    setView(v);
    if (v === "problems") setProblem(null);
  };
  const openProblem = (id: string) => { setDir("fwd"); setProblem(id); };
  const closeProblem = () => { setDir("back"); setProblem(null); };

  const onCompanies = useCallback((c: Company[]) => setCompanies(c), []);
  const isCollapsed = collapsed === true;
  const pageKey = view === "problems" && problem ? `p:${problem}` : view;

  return (
    <div className="fixed inset-0 flex">
      <nav aria-label="Main" data-collapsed={isCollapsed}
        className={`rail flex shrink-0 flex-col overflow-hidden border-r border-[var(--line)] bg-[var(--rail)] py-4 ${collapsed === null ? "" : "rail-anim"} ${isCollapsed ? "w-14 px-2" : "w-52 px-3"}`}>
        <div className="mb-7 flex h-9 items-center gap-2.5 px-1.5">
          <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-[var(--accent)]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M3 5.5h18M12 5.5V20" /><path d="M5.5 10h4M5.5 13.5h3M14.5 10h4M14.5 13.5h4M14.5 17h2.5" strokeWidth="1.2" />
          </svg>
          <div className="rail-label min-w-0"><div className="text-[16px] font-bold leading-none tracking-[-0.01em]">Corpus</div><div className="mt-0.5 whitespace-nowrap text-[11.5px] text-[var(--muted)]">Finance on real filings</div></div>
        </div>
        {NAV.map((n) => (
          <button key={n.id} onClick={() => go(n.id)} aria-current={view === n.id ? "page" : undefined}
            aria-label={isCollapsed ? n.label : undefined} title={isCollapsed ? n.label : undefined}
            className={`group relative flex h-9 shrink-0 items-center gap-2.5 rounded-md px-2.5 text-left text-[13.5px] ${view === n.id ? "font-semibold text-[var(--ink)]" : "text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)]"}`}>
            <svg viewBox="0 0 20 20" className={`h-4 w-4 shrink-0 transition-colors ${view === n.id ? "text-[var(--accent)]" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{n.icon}</svg>
            <span className={`rail-label whitespace-nowrap py-1 ${view === n.id ? "sel-line" : ""}`}>{n.label}</span>
            {isCollapsed && view === n.id && <span aria-hidden="true" className="absolute inset-y-2 left-0 w-px bg-[var(--accent)]" />}
          </button>
        ))}
        <div className="mt-auto">
          {isCollapsed ? <ThemeToggle compact /> : <div className="rail-label"><ThemeToggle /></div>}
          <div className="rail-label mt-3 flex items-center gap-2 px-2 text-[11.5px]">
            <span className="min-w-0 flex-1 truncate text-[var(--ink-2)]" title={user.email}>{user.email}{user.role === "admin" && <span className="text-[var(--muted)]"> · admin</span>}</span>
            <button onClick={onSignOut} className="shrink-0 text-[var(--muted)] hover:text-[var(--ink)]">Sign out</button>
          </div>
          <div className="rail-label mt-3 space-y-2 px-2 text-[11px] leading-relaxed text-[var(--muted)]">
            <p>Every number comes from a 10-K on SEC EDGAR. Fictional companies are labelled.</p>
            <p className="border-t border-[var(--line)] pt-2 text-[var(--ink-2)]">For learning only. Not investment advice.</p>
          </div>
          {isCollapsed && <p className="mb-2 text-center text-[10.5px] leading-tight text-[var(--ink-2)]" title="For learning only. Not investment advice.">Not advice</p>}
          <button onClick={toggleRail} aria-expanded={!isCollapsed} aria-label={isCollapsed ? "Expand menu" : "Collapse menu"} title={`${isCollapsed ? "Expand" : "Collapse"} menu  [`}
            className="mt-3 flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-[12.5px] text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)]">
            <svg viewBox="0 0 20 20" className={`h-4 w-4 shrink-0 transition-transform duration-300 ${isCollapsed ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12.5 5l-5 5 5 5M4 4v12" /></svg>
            <span className="rail-label whitespace-nowrap">Collapse menu <kbd className="num ml-1 rounded border border-[var(--line)] px-1 text-[11px]">[</kbd></span>
          </button>
        </div>
      </nav>
      <main className="relative min-w-0 flex-1 overflow-hidden">
        <div key={pageKey} className={`page-enter page-${dir} h-full`}>
          {view === "problems" && (problem
            ? <ProblemWorkspace key={problem} id={problem} onBack={closeProblem} onSolved={() => setTick((t) => t + 1)} />
            : <ProblemList onOpen={openProblem} tick={tick} />)}
          {view === "companies" && <Companies tick={tick} canLoad={user.role === "admin"} onSolved={() => setTick((t) => t + 1)} />}
          {view === "workbook" && <WorkbookView onCompanies={onCompanies} />}
          {view === "picture" && <Picture companies={companies} tick={tick} />}
          {view === "toolkit" && <div className="h-full bg-[var(--surface)]"><Toolkit companyFcf={null} /></div>}
        </div>
      </main>
    </div>
  );
}
