"use client";

import { ResizeBar, usePanelSize } from "@/components/Resize";
import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import Careers from "@/components/Careers";
import Companies from "@/components/Companies";
import Dashboard from "@/components/Dashboard";
import Landing from "@/components/Landing";
import Own from "@/components/Own";
import MarketStrip from "@/components/MarketStrip";
import Picture from "@/components/Picture";
import ProblemList from "@/components/ProblemList";
import ProblemWorkspace from "@/components/ProblemWorkspace";
import SignIn from "@/components/SignIn";
import ThemeToggle from "@/components/ThemeToggle";
import Toolkit from "@/components/Toolkit";
import WorkbookView from "@/components/WorkbookView";
import { api, type Company } from "@/lib/api";
import { syncState, SYNC_EVENT } from "@/lib/sync";
import { authApi, SIGNED_OUT, type User } from "@/lib/http";
import { getName, setName } from "@/lib/me";
import { loadProgress, mergeProgress, PROGRESS_SAVED, replaceProgress, type Progress } from "@/lib/problems";

type View = "dashboard" | "careers" | "own" | "problems" | "companies" | "workbook" | "picture" | "toolkit";

const NAV: { id: View; label: string; icon: React.ReactNode }[] = [
  { id: "dashboard", label: "Dashboard", icon: <><rect x="3" y="3" width="6" height="6" rx="1" /><rect x="11" y="3" width="6" height="6" rx="1" /><rect x="3" y="11" width="6" height="6" rx="1" /><rect x="11" y="11" width="6" height="6" rx="1" /></> },
  { id: "problems", label: "Problems", icon: <path d="M4 5h12M4 10h12M4 15h7" /> },
  { id: "companies", label: "Companies", icon: <><path d="M3 17h14M5 17V7l5-3 5 3v10" /><path d="M8 10h1M11 10h1M8 13h1M11 13h1" /></> },
  { id: "workbook", label: "Workbook", icon: <><rect x="3" y="3" width="14" height="14" rx="2" /><path d="M3 8h14M8 3v14" /></> },
  { id: "picture", label: "Company picture", icon: <path d="M3 16l4-5 3 3 4-6 3 4" /> },
  { id: "careers", label: "Episodes", icon: <><rect x="3" y="6" width="14" height="10" rx="1.5" /><path d="M7.5 6V4.5h5V6M3 10.5h14" /></> },
  { id: "own", label: "Your own", icon: <><path d="M4 16V4h8l4 4v8z" /><path d="M8 11h4M10 9v4" /></> },
  { id: "toolkit", label: "Toolkit", icon: <><circle cx="10" cy="10" r="6.5" /><path d="M10 6.5v7M6.5 10h7" /></> },
];

const ORDER: View[] = ["dashboard", "problems", "companies", "workbook", "picture", "careers", "own", "toolkit"];

export default function App() {
  // signing in is optional; undefined while checking, null when browsing without an account
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [signIn, setSignIn] = useState<string | null | false>(false);
  const [tick, setTick] = useState(0);
  // the landing page shows on a bare visit, once per browser session; links with ?view= go straight in
  const [landing, setLanding] = useState<boolean | null>(null);
  useEffect(() => { setLanding(!window.location.search && sessionStorage.getItem("corpus.entered") !== "1"); }, []);
  const enter = () => { sessionStorage.setItem("corpus.entered", "1"); setLanding(false); };

  // pull the account's progress, merge it with this browser's, and push the union back
  const sync = useCallback(async () => {
    try {
      const remote = (await authApi.progress()).items as Record<string, Progress>;
      const local = loadProgress();
      const all: Record<string, Progress> = {};
      for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) all[k] = mergeProgress(local[k], remote[k]);
      replaceProgress(all);
      if (Object.keys(all).length) await authApi.saveProgress(all);
      setTick((t) => t + 1);
    } catch { /* offline: local progress still works */ }
  }, []);

  useEffect(() => {
    authApi.me().then((r) => setUser(r.user))
      .catch(() => authApi.refresh().then((r) => setUser(r.user)).catch(() => setUser(null)));
    const out = () => { setUser(null); setSignIn("Your session ended. Sign in again to keep saving."); };
    window.addEventListener(SIGNED_OUT, out);
    return () => window.removeEventListener(SIGNED_OUT, out);
  }, []);

  // the account name is the name used everywhere (dashboard, MD messages)
  useEffect(() => { if (user?.name && user.name !== getName()) setName(user.name); }, [user]);

  // personal settings (name, to-dos, career, scores) sync a moment after each change
  useEffect(() => {
    if (!user) return;
    void syncState().then(() => setTick((t) => t + 1));
    let t: ReturnType<typeof setTimeout> | undefined;
    const on = () => { clearTimeout(t); t = setTimeout(() => void syncState(), 1500); };
    const synced = () => setTick((x) => x + 1);
    window.addEventListener(SYNC_EVENT, on);
    window.addEventListener("corpus:synced", synced);
    return () => { clearTimeout(t); window.removeEventListener(SYNC_EVENT, on); window.removeEventListener("corpus:synced", synced); };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void sync();
    const save = (e: Event) => { const { key, data } = (e as CustomEvent).detail; authApi.saveProgress({ [key]: data }).catch(() => undefined); };
    window.addEventListener(PROGRESS_SAVED, save);
    // keep the 15-minute access token fresh while the tab is open
    const t = setInterval(() => { authApi.refresh().catch(() => undefined); }, 10 * 60 * 1000);
    return () => { window.removeEventListener(PROGRESS_SAVED, save); clearInterval(t); };
  }, [user, sync]);

  if (landing === null) return null;
  if (landing) return <Landing onEnter={enter} />;
  return (
    <>
      <Shell user={user ?? null} onAccount={setUser} tick={tick} setTick={setTick} onSignIn={() => setSignIn(null)}
        onSignOut={async () => { await authApi.logout().catch(() => undefined); setUser(null); }} />
      {signIn !== false && <SignIn notice={signIn} onClose={() => setSignIn(false)} onIn={(u) => { setSignIn(false); setUser(u); }} />}
    </>
  );
}

function Shell({ user, onAccount, tick, setTick, onSignIn, onSignOut }: { user: User | null; onAccount: (u: User) => void; tick: number; setTick: React.Dispatch<React.SetStateAction<number>>; onSignIn: () => void; onSignOut: () => void }) {
  const [view, setView] = useState<View>("dashboard");
  const [careerSel, setCareerSel] = useState<string | null>(null);
  const [careerOpen, setCareerOpen] = useState<{ study: string | null; sim: string | null; tab?: string | null }>({ study: null, sim: null, tab: null });
  const [problem, setProblem] = useState<string | null>(null);
  // a company opened from the market strip
  const [openCik, setOpenCik] = useState<{ cik: string; n: number } | null>(null);
  // a problem opened from the company picture, on that picture's company
  const [picProblem, setPicProblem] = useState<{ id: string; cik: string } | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  // null until read from storage, so the rail does not animate from the wrong width on load
  const [collapsed, setCollapsed] = useState<boolean | null>(null);
  const navW = usePanelSize("nav", 208, 176, 320);
  // direction of the last move, so the page slides the way you went
  const [dir, setDir] = useState<"fwd" | "back" | "up">("up");
  // a problem sheet in full mode hides the menu
  const [focus, setFocus] = useState(false);
  useEffect(() => { const on = (e: Event) => setFocus(!!(e as CustomEvent).detail); window.addEventListener("corpus:focus", on); return () => window.removeEventListener("corpus:focus", on); }, []);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const v = q.get("view") as View | null;
    if (v && NAV.some((n) => n.id === v)) setView(v);
    const p = q.get("problem");
    if (p) { setView("problems"); setProblem(p); }
    if (q.get("cik") || q.get("sheet")) setView("workbook");
    if (q.get("career")) { setView("careers"); setCareerSel(q.get("career")); setCareerOpen({ study: q.get("study"), sim: q.get("sim"), tab: q.get("tab") }); }
    const saved = localStorage.getItem("corpus.rail.collapsed");
    setCollapsed(saved === null ? window.innerWidth < 1100 : saved === "1");
    api.companies().then((r) => setCompanies(r.companies)).catch(() => undefined);
  }, []);

  const toggleRail = useCallback(() => {
    const flip = () => flushSync(() => setCollapsed((c) => { const n = !c; localStorage.setItem("corpus.rail.collapsed", n ? "1" : "0"); return n; }));
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (doc.startViewTransition && !reduce) doc.startViewTransition(flip); else flip();
  }, []);
  useEffect(() => {
    // "[" toggles the menu, like most work apps; ignored while typing in a field or a cell
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== "[" || e.metaKey || e.ctrlKey || e.altKey || t?.closest?.("input, textarea, select, [contenteditable=true]")) return;
      e.preventDefault(); toggleRail();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleRail]);

  const go = (v: View) => {
    setDir(ORDER.indexOf(v) >= ORDER.indexOf(view) ? "fwd" : "back");
    setView(v);
    if (v === "problems") setProblem(null);
    if (v === "picture") setPicProblem(null);
  };
  const openProblem = (id: string) => { setDir("fwd"); setProblem(id); };
  const closeProblem = () => { setDir("back"); setProblem(null); };

  const onCompanies = useCallback((c: Company[]) => setCompanies(c), []);
  const isCollapsed = collapsed === true;
  const pageKey = view === "problems" && problem ? `p:${problem}` : view === "picture" && picProblem ? `pp:${picProblem.id}` : view;

  return (
    <div className="fixed inset-0 flex">
      <nav aria-label="Main" data-collapsed={isCollapsed} hidden={focus}
        style={isCollapsed ? undefined : { width: navW.size }}
        className={`rail flex shrink-0 flex-col overflow-hidden border-r border-[var(--line)] bg-[var(--rail)] py-4 ${isCollapsed ? "w-14 px-2" : "px-3"}`}>
        <div className="mb-7 flex h-9 items-center gap-2.5 px-1.5">
          <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-[var(--accent)]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M3 5.5h18M12 5.5V20" /><path d="M5.5 10h4M5.5 13.5h3M14.5 10h4M14.5 13.5h4M14.5 17h2.5" strokeWidth="1.2" />
          </svg>
          <div className="rail-label min-w-0"><div className="text-[16px] font-bold leading-none tracking-[-0.01em]">Corpus</div><div className="mt-0.5 whitespace-nowrap text-[11.5px] text-[var(--muted)]">Real data. Real desks.</div></div>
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
          {user ? (
            <div className="rail-label mt-3 flex items-center gap-2 px-2 text-[11.5px]">
              <span className="min-w-0 flex-1 truncate text-[var(--ink-2)]" title={`${user.email}. Progress is saved to your account.`}>{user.email}{user.role === "admin" && <span className="text-[var(--muted)]"> · admin</span>}</span>
              <button onClick={onSignOut} className="shrink-0 text-[var(--muted)] hover:text-[var(--ink)]">Sign out</button>
            </div>
          ) : (
            <button onClick={onSignIn} aria-label={isCollapsed ? "Sign in to save progress" : undefined} title={isCollapsed ? "Sign in to save progress" : undefined}
              className="mt-3 flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[12.5px] text-[var(--ink-2)] hover:bg-[var(--hover)] hover:text-[var(--ink)]">
              <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><circle cx="10" cy="7" r="3" /><path d="M4 17c1-3 3.4-4.5 6-4.5s5 1.5 6 4.5" /></svg>
              <span className="rail-label whitespace-nowrap">Sign in to save progress</span>
            </button>
          )}
          <div className="rail-label mt-3 space-y-2 px-2 text-[11px] leading-relaxed text-[var(--muted)]">
            <p>Every number comes from SEC filings or official Treasury, Fed and EIA data. Fictional data is labelled.</p>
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
      {!isCollapsed && !focus && <ResizeBar panel={navW} side="left" label="Resize menu" />}
      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <div key={pageKey} className={`page-enter page-${dir} min-h-0 flex-1`}>
          {view === "problems" && (problem
            ? <ProblemWorkspace key={problem} id={problem} onBack={closeProblem} onSolved={() => setTick((t) => t + 1)} />
            : <ProblemList onOpen={openProblem} tick={tick} />)}
          {view === "companies" && <Companies openCik={openCik} tick={tick} canLoad={user?.role === "admin"} onSolved={() => setTick((t) => t + 1)} />}
          {view === "workbook" && <WorkbookView onCompanies={onCompanies} />}
          {view === "picture" && (picProblem
            ? <ProblemWorkspace key={`${picProblem.id}@${picProblem.cik}`} id={picProblem.id} cik={picProblem.cik} backLabel="Company picture"
                onBack={() => { setDir("back"); setPicProblem(null); }} onSolved={() => setTick((t) => t + 1)} />
            : <Picture companies={companies} tick={tick} onOpen={(id, cik) => { setDir("fwd"); setPicProblem({ id, cik }); }} />)}
          {view === "dashboard" && <Dashboard tick={tick} signedIn={!!user} account={user} onAccount={onAccount} go={(v, arg) => { go(v); if (v === "problems" && arg) setProblem(arg); if (v === "careers") setCareerSel(arg ?? null); }} />}
          {view === "careers" && <Careers tick={tick} setTick={setTick} signedIn={!!user} onSignIn={onSignIn} initial={careerSel} openStudy={careerOpen.study} openSim={careerOpen.sim} openTab={careerOpen.tab} />}
          {view === "own" && <Own />}
          {view === "toolkit" && <div className="h-full bg-[var(--surface)]"><Toolkit companyFcf={null} /></div>}
        </div>
        {view === "dashboard" && <MarketStrip onOpen={(cik) => { setDir("fwd"); setOpenCik({ cik, n: Date.now() }); setView("companies"); }} />}
      </main>
    </div>
  );
}
