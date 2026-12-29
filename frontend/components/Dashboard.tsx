"use client";

import { useEffect, useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Avatar, { RankStrip } from "@/components/Avatar";
import Logo from "@/components/Logo";
import Roadmap, { stopsFor } from "@/components/Roadmap";
import { careerRank, markRank, RANKS, seenRank, xpOf } from "@/lib/rank";
import { careerEp, eapi, status as epStatus, type Season as SeasonT } from "@/lib/episodes";
import { capi, caseKey, loadInterviews, loadSims, readiness, readinessWord, type CareerMeta, type CareerNews } from "@/lib/careers";
import { authApi, cachedGet, type User } from "@/lib/http";
import { getCareer, getTodos, getXpLog, greeting, logXp, ME_CHANGED, setName, setTodos, type Todo } from "@/lib/me";
import { syncStatus } from "@/lib/sync";
import { LEVEL, loadProgress, papi, type ProblemMeta, type Progress } from "@/lib/problems";

type Go = (v: "problems" | "companies" | "workbook" | "picture" | "toolkit" | "careers" | "own", arg?: string) => void;
type News = { items: { company: string; cik: string; accession: string; filed: string | null; items: { code: string; label: string }[]; url: string; domain?: string | null }[]; source: string };

function streak(prog: Record<string, Progress>) {
  const days = new Set(Object.values(prog).map((p) => p?.solvedAt?.slice(0, 10)).filter(Boolean) as string[]);
  let n = 0; const d = new Date();
  if (!days.has(d.toISOString().slice(0, 10))) d.setDate(d.getDate() - 1);
  while (days.has(d.toISOString().slice(0, 10))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

const FEATURES: { id: Parameters<Go>[0]; title: string; text: string }[] = [
  { id: "problems", title: "Problems", text: "34 graded sheets on five levels, from margins to swaps." },
  { id: "companies", title: "Companies", text: "Any SEC filer, with an analysis tree that carries your levels." },
  { id: "careers", title: "Careers", text: "Roadmaps, timed simulations with an MD, and a spoken interview." },
  { id: "own", title: "Your own", text: "Analyse your own statement or write a problem for yourself." },
  { id: "workbook", title: "Workbook", text: "An Excel-like sheet on real statements." },
  { id: "toolkit", title: "Toolkit", text: "NPV, IRR, WACC and more, each with its formula." },
];

// Daily XP: problems and cases are placed on the day they were solved; the stored daily log
// (which also includes simulation scores) wins when higher. Last 30 days, carried forward.
function xpHistory(prog: Record<string, Progress>, pmap: Map<string, ProblemMeta>, careers: CareerMeta[], log: Record<string, number>) {
  const caseIds = new Set(careers.flatMap((c) => c.cases.map((k) => caseKey(k.id))));
  const byDay = new Map<string, number>();
  const seen = new Set<string>();
  for (const [k, p] of Object.entries(prog)) {
    if (!p?.solved || !p.solvedAt) continue;
    const id = k.split("@")[0];
    let pts = 0;
    if (caseIds.has(id)) pts = 25;
    else if (pmap.has(id) && !seen.has(id)) { pts = 10 * LEVEL[pmap.get(id)!.difficulty]; seen.add(id); }
    if (pts) byDay.set(p.solvedAt.slice(0, 10), (byDay.get(p.solvedAt.slice(0, 10)) ?? 0) + pts);
  }
  const days = [...byDay.keys(), ...Object.keys(log)].sort();
  if (!days.length) return [];
  const start = new Date(Math.max(new Date(days[0]).getTime(), Date.now() - 29 * 864e5));
  const out: { day: string; xp: number }[] = [];
  let run = [...byDay.entries()].filter(([d]) => d < start.toISOString().slice(0, 10)).reduce((a, [, v]) => a + v, 0), best = 0;
  for (const d = new Date(start); d.getTime() <= Date.now(); d.setDate(d.getDate() + 1)) {
    const key = d.toISOString().slice(0, 10);
    run += byDay.get(key) ?? 0;
    best = Math.max(best, run, log[key] ?? 0);
    out.push({ day: key.slice(5), xp: best });
  }
  return out;
}

export default function Dashboard({ go, tick, signedIn, account, onAccount }: { go: Go; tick: number; signedIn: boolean; account?: User | null; onAccount?: (u: User) => void }) {
  const [problems, setProblems] = useState<ProblemMeta[]>([]);
  const [careers, setCareers] = useState<CareerMeta[]>([]);
  const [news, setNews] = useState<News | null>(null);
  const [newsErr, setNewsErr] = useState(false);
  const [name, setNameS] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [todos, setTodosS] = useState<Todo[]>([]);
  const [todoText, setTodoText] = useState("");
  const [mine, setMine] = useState<string | null>(null);
  const [meTick, setMeTick] = useState(0);
  const [desk, setDesk] = useState<CareerNews[] | null>(null);
  const [lvl, setLvl] = useState<number | null>(null);
  const [season, setSeason] = useState<SeasonT | null>(null);
  const [fxOpen, setFxOpen] = useState(true);
  // every section folds from its title; the choice is kept in this browser
  const [folded, setFolded] = useState<Set<string>>(new Set());
  useEffect(() => { try { setFolded(new Set(JSON.parse(localStorage.getItem("corpus.dash.folded") ?? "[]"))); } catch { /* ignore */ } }, []);
  const fold = (id: string) => setFolded((f) => { const n = new Set(f); if (n.has(id)) n.delete(id); else n.add(id); localStorage.setItem("corpus.dash.folded", JSON.stringify([...n])); return n; });
  useEffect(() => {
    papi.list().then((r) => setProblems(r.problems)).catch(() => undefined);
    capi.list().then((r) => setCareers(r.careers)).catch(() => undefined);
    cachedGet<News>("/v1/news", 10 * 60_000).then(setNews).catch(() => setNewsErr(true));
    const on = () => setMeTick((t) => t + 1);
    window.addEventListener(ME_CHANGED, on); window.addEventListener("corpus:synced", on);
    return () => { window.removeEventListener(ME_CHANGED, on); window.removeEventListener("corpus:synced", on); };
  }, []);
  // the greeting uses the account name; signed out it is just "Welcome"
  useEffect(() => { setTodosS(getTodos()); setMine(getCareer()); }, [meTick]);
  useEffect(() => { setNameS(account?.name ?? ""); setEditing(!!account && !account.name); }, [account]);
  const saveName = async (n: string) => {
    try { const r = await authApi.setName(n); onAccount?.(r.user); setName(n); setEditing(false); } catch { /* keep the form open */ }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const prog = useMemo(() => loadProgress(), [tick]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ivs = useMemo(() => loadInterviews(), [tick]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sims = useMemo(() => loadSims(), [tick]);
  const pmap = useMemo(() => new Map(problems.map((p) => [p.id, p])), [problems]);
  const solvedIds = new Set(Object.entries(prog).filter(([, p]) => p?.solved).map(([k]) => k.split("@")[0]));
  const solved = problems.filter((p) => solvedIds.has(p.id));
  const companies = new Set(Object.entries(prog).filter(([k, p]) => p?.solved && k.includes("@")).map(([k]) => k.split("@")[1])).size;
  const cases = careers.flatMap((c) => c.cases).filter((k) => solvedIds.has(caseKey(k.id))).length;
  const xp = xpOf(problems, careers, prog, sims);
  useEffect(() => { if (problems.length && careers.length) logXp(xp); }, [xp, problems.length, careers.length]);
  const history = useMemo(() => xpHistory(prog, pmap, careers, getXpLog()), [prog, pmap, careers, xp]); // eslint-disable-line react-hooks/exhaustive-deps
  const st = streak(prog);
  const career = careers.find((c) => c.id === mine) ?? null;
  const rank = career ? careerRank(career, problems, prog, sims) : { i: 0, name: RANKS[0][1], xp: 0, max: 0, at: [0], next: undefined };
  const r = career ? readiness(career, prog, ivs[career.id]?.best) : null;
  const stops = career ? stopsFor(career, prog, pmap, ivs[career.id]?.best) : [];
  const next = career ? stops.find((s) => !s.done) : problems.find((p) => !solvedIds.has(p.id));
  useEffect(() => { setSeason(null); if (mine) eapi.season(mine).then(setSeason).catch(() => undefined); }, [mine]);
  const epNow = (() => {
    if (!season) return null;
    const st = epStatus(season.episodes, careerEp(season.career), solvedIds);
    const k = st.findIndex((x) => !x.done && !x.locked);
    return k < 0 ? null : { ep: season.episodes[k], watched: st[k].watched, done: st.filter((x) => x.done).length };
  })();
  useEffect(() => { setDesk(null); if (mine) capi.news(mine).then((r) => setDesk(r.items)).catch(() => setDesk([])); }, [mine]);

  // level-up: celebrate once when the rank rises past the highest one shown before
  useEffect(() => {
    if (!problems.length || !careers.length) return;
    if (!career) return;
    const seen = seenRank(career.id);
    if (seen >= 0 && rank.i > seen) setLvl(rank.i);
    if (rank.i > seen) markRank(career.id, rank.i);
  }, [rank.i, problems.length, careers.length, career]);
  useEffect(() => { if (lvl == null) return; const t = setTimeout(() => setLvl(null), 6000); return () => clearTimeout(t); }, [lvl]);

  // to-dos follow the chosen career: its next three roadmap stops are written into the list,
  // ticked when solved, and other careers' automatic items are dropped
  const stopSig = stops.map((s) => `${s.key}:${s.done ? 1 : 0}`).join(",");
  useEffect(() => {
    if (!career || !stops.length) return;
    const cur = getTodos();
    const mineAuto = cur.filter((t) => t.auto && t.career === career.id);
    const doneKeys = new Set(stops.filter((s) => s.done).map((s) => s.key));
    let out = cur.filter((t) => !t.auto || t.career === career.id).map((t) => (t.auto && t.target && doneKeys.has(t.target) && !t.done ? { ...t, done: true } : t));
    const want = stops.filter((s) => !s.done).slice(0, 3);
    for (const s of want) {
      if (mineAuto.some((t) => t.target === s.key)) continue;
      out.push({ id: `auto-${career.id}-${s.key}`, text: s.kind === "skill" ? `Solve ${s.label}` : s.kind === "case" ? `Run the ${s.label} simulation` : "Take the mock interview, aim for 70", done: false, auto: true, career: career.id, target: s.key, kind: s.kind });
    }
    // keep at most five finished automatic items
    const doneAuto = out.filter((t) => t.auto && t.done);
    if (doneAuto.length > 5) { const drop = new Set(doneAuto.slice(0, doneAuto.length - 5).map((t) => t.id)); out = out.filter((t) => !drop.has(t.id)); }
    if (JSON.stringify(out) !== JSON.stringify(cur)) setTodos(out);
  }, [career?.id, stopSig]); // eslint-disable-line react-hooks/exhaustive-deps

  // suggested to-dos come from the roadmap; your own sit on top
  const suggested: Todo[] = career
    ? []
    : problems.filter((p) => !solvedIds.has(p.id)).slice(0, 3).map((p) => ({ id: `auto-${p.id}`, text: `Solve ${p.title}`, done: false, auto: true }));
  const openAuto = (t: Todo) => {
    const key = t.target ?? t.id.slice(5);
    const s = stops.find((x) => x.key === key);
    if (s?.kind === "case" || s?.kind === "interview") go("careers", career!.id); else go("problems", key);
  };
  const addTodo = () => { if (!todoText.trim()) return; setTodos([{ id: `t${Date.now()}`, text: todoText.trim().slice(0, 120), done: false }, ...todos]); setTodoText(""); };

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto max-w-6xl px-6 pb-12 pt-7 md:px-8">
        {/* welcome */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-5">
          <div className="flex min-w-0 items-center gap-4">
          {career && <span className="av-now"><Avatar ch={career.character} rank={rank.i} size={64} title={`You, ${rank.name}`} /></span>}
          <div className="min-w-0">
            {editing ? (
              <form onSubmit={(e) => { e.preventDefault(); if (draft.trim()) void saveName(draft.trim()); }} className="flex flex-wrap items-center gap-2">
                <label htmlFor="nm" className="display text-[29px]">What should we call you?</label>
                <input id="nm" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={40} placeholder="Your name"
                  className="h-9 w-48 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-[15px] outline-none focus:border-[var(--accent)]" />
                <button className="h-9 rounded-md bg-[var(--accent)] px-3 text-[13.5px] font-semibold text-[var(--surface)]">Save</button>
              </form>
            ) : (
              <h1 className="display wave-in text-[36px]">
                {account && name ? <>{greeting()}, {name}.</> : "Welcome."}
                {account && <button onClick={() => { setDraft(name); setEditing(true); }} className="ml-2 align-middle text-[12px] font-normal text-[var(--muted)] hover:text-[var(--ink)]">Change name</button>}
              </h1>
            )}
            <p className="mt-1 text-[14px] text-[var(--ink-2)]">
              {next ? <>Next stop: {"label" in next ? next.label : next.title}.</> : "Everything here is done. Take on another career."}
              {!signedIn && " Progress stays in this browser until you sign in."}
            </p>
          </div>
          </div>
          <div className="flex items-center gap-6">
            <div className="text-right">
              <p className="text-[12px] text-[var(--muted)]">Total XP</p>
              <p className="text-[17px] font-bold"><span key={xp} className="num tick inline-block">{xp}</span></p>
            </div>
            {career ? (<>
            <div className="text-right">
              <p className="text-[12px] text-[var(--muted)]">{career.title.split(" (")[0]} rank</p>
              <p className="text-[17px] font-bold text-[var(--term-amber)]">{rank.name}</p>
            </div>
            <div className="w-40">
              <p className="flex justify-between text-[12px] text-[var(--muted)]"><span><span className="num text-[var(--ink)]">{rank.xp}</span> career XP</span>{rank.next && <span className="num">{rank.next[0]}</span>}</p>
              <span className="meter mt-1 block"><i style={{ width: `${rank.next ? Math.max(2, ((rank.xp - rank.at[rank.i]) / Math.max(1, rank.next[0] - rank.at[rank.i])) * 100) : 100}%` }} /></span>
              <p className="mt-1 text-[11.5px] text-[var(--muted)]">{rank.next ? `${rank.next[0] - rank.xp} XP to ${rank.next[1]}` : "Top rank"}</p>
            </div></>) : (
            <div className="text-right"><p className="text-[12px] text-[var(--muted)]">Rank</p><p className="text-[13px] text-[var(--muted)]">Pick a career to rank</p></div>)}
            <div className="text-right">
              <p className="text-[12px] text-[var(--muted)]">Streak</p>
              <p className="text-[17px] font-bold"><span className="num">{st}</span> day{st === 1 ? "" : "s"}</p>
            </div>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-8 gap-y-4 border-b border-[var(--line)] py-5 md:grid-cols-4">
          {[["Problems solved", solved.length, `of ${problems.length}`], ["Companies analysed", companies, "in the catalogue"], ["Cases solved", cases, `of ${careers.reduce((a, c) => a + c.cases.length, 0)}`], ["Interviews taken", Object.keys(ivs).length, `of ${careers.length} roles`]].map(([l, v, of]) => (
            <div key={l as string}><dt className="text-[12.5px] text-[var(--muted)]">{l}</dt><dd className="mt-0.5"><span key={String(v)} className="display num tick inline-block text-[36px] leading-none">{v}</span> <span className="text-[12.5px] text-[var(--muted)]">{of}</span></dd></div>
          ))}
        </dl>

        {career && (
          <section aria-labelledby="looks" data-folded={folded.has("looks") || undefined} className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] py-5">
            <div>
              <h2 id="looks" role="button" tabIndex={0} aria-expanded={!folded.has("looks")} onClick={() => fold("looks")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fold("looks"); } }} className="fold-h text-[15px] font-semibold">Your {career.title.split(" (")[0].toLowerCase()} career</h2>
              <p className="mt-1 max-w-sm text-[13px] text-[var(--ink-2)]">Each rank unlocks a new look. {rank.next ? `${rank.next[0] - rank.xp} XP to ${rank.next[1]}.` : "You have every look."}</p>
            </div>
            <RankStrip ch={career.character} rank={rank.i} at={rank.at} />
            {epNow && (
              <button onClick={() => go("careers", career.id)} className="ep-card flex w-full items-center gap-4 overflow-hidden rounded-md border border-[var(--line)] text-left">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {(epNow.ep.cover || epNow.ep.image) && <img src={epNow.ep.cover || epNow.ep.image} alt="" className="h-20 w-36 shrink-0 object-cover" />}
                <span className="min-w-0 flex-1 py-2">
                  <span className="block text-[12px] text-[var(--term-cyan)]">{epNow.watched ? "Finish the task to unlock the next episode" : "Next episode"}, {epNow.done}/{season!.episodes.length} complete</span>
                  <span className="block text-[15px] font-semibold">Episode {epNow.ep.n}: {epNow.ep.title}</span>
                  <span className="block truncate text-[12.5px] text-[var(--ink-2)]">{epNow.ep.tagline}</span>
                </span>
                <span className="mr-4 shrink-0 rounded-md bg-[var(--accent)] px-3 py-1.5 text-[13px] font-semibold text-[var(--surface)]">{epNow.watched ? "Do the task" : "Play"}</span>
              </button>
            )}
          </section>
        )}

        <section aria-labelledby="hist" data-folded={folded.has("hist") || undefined} className="border-b border-[var(--line)] py-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="hist" role="button" tabIndex={0} aria-expanded={!folded.has("hist")} onClick={() => fold("hist")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fold("hist"); } }} className="fold-h text-[15px] font-semibold">Score history</h2>
            <span className="text-[12.5px] text-[var(--muted)]">{signedIn ? (syncStatus().ok ? "Synced to your account" : "Saved here; account sync will retry") : "Saved in this browser"}</span>
          </div>
          {history.length < 2
            ? <p className="mt-3 text-[13px] text-[var(--muted)]">Solve a problem and your XP line starts here.</p>
            : <div className="mt-3 h-44 w-full" role="img" aria-label={`XP over the last ${history.length} days, now ${xp}`}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={history} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                    <defs><linearGradient id="xpg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} /><stop offset="100%" stopColor="var(--accent)" stopOpacity={0} /></linearGradient></defs>
                    <CartesianGrid stroke="var(--line)" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: "var(--muted)" }} tickLine={false} axisLine={false} minTickGap={24} />
                    <YAxis tick={{ fontSize: 11, fill: "var(--muted)" }} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 6, fontSize: 12 }} labelStyle={{ color: "var(--muted)" }} formatter={(v: number) => [`${v} XP`, "Score"]} />
                    <Area type="linear" dataKey="xp" stroke="var(--accent)" strokeWidth={2} fill="url(#xpg)" isAnimationActive />
                  </AreaChart>
                </ResponsiveContainer>
              </div>}
        </section>

        {/* career map */}
        <section aria-labelledby="road" data-folded={folded.has("road") || undefined} className="border-b border-[var(--line)] py-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="road" role="button" tabIndex={0} aria-expanded={!folded.has("road")} onClick={() => fold("road")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fold("road"); } }} className="fold-h text-[15px] font-semibold">{career ? <>Your road to {career.title}</> : "Pick a career to get your roadmap"}</h2>
            {career && r && <span className="text-[13px] text-[var(--ink-2)]"><span className="num font-bold text-[var(--ink)]">{Math.round(r.score * 100)}%</span> ready, {readinessWord(r.score).toLowerCase()}</span>}
          </div>
          {career
            ? <div className="mt-3"><Roadmap name={name} ch={career.character} rank={rank.i} stops={stops} onOpen={(s) => (s.kind === "skill" ? go("problems", s.target) : go("careers", career.id))} /></div>
            : <ul className="mt-3 flex flex-wrap gap-2">{careers.map((c) => <li key={c.id}><button onClick={() => go("careers", c.id)} className="h-8 rounded-md border border-[var(--line)] px-3 text-[13px] hover:border-[var(--accent)] hover:bg-[var(--hover)]">{c.title}</button></li>)}</ul>}
        </section>

        <div className="grid gap-10 py-6 lg:grid-cols-[1fr_1.2fr]">
          {/* to-dos */}
          <section aria-labelledby="todo" data-folded={folded.has("todo") || undefined}>
            <h2 id="todo" role="button" tabIndex={0} aria-expanded={!folded.has("todo")} onClick={() => fold("todo")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fold("todo"); } }} className="fold-h text-[15px] font-semibold">To do</h2>
            <form onSubmit={(e) => { e.preventDefault(); addTodo(); }} className="mt-3 flex gap-2">
              <label htmlFor="td" className="sr-only">New to-do</label>
              <input id="td" value={todoText} onChange={(e) => setTodoText(e.target.value)} maxLength={120} placeholder="Add your own, like 'Read Apple's 10-K'"
                className="h-9 flex-1 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 text-[13.5px] outline-none focus:border-[var(--accent)]" />
              <button className="h-9 rounded-md border border-[var(--line)] px-3 text-[13.5px] hover:bg-[var(--hover)]">Add</button>
            </form>
            <ul className="mt-3 divide-y divide-[var(--line)] border-y border-[var(--line)]">
              {todos.map((t) => (
                <li key={t.id} className="todo flex items-center gap-3 py-2">
                  <input type="checkbox" aria-label={t.text} checked={t.done} onChange={() => setTodos(todos.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))} className="h-4 w-4 accent-[var(--accent)]" />
                  {t.auto && career ? (<>
                    <Avatar ch={career.character} rank={rank.i} size={18} title={career.title} />
                    <button onClick={() => openAuto(t)} className={`flex-1 text-left text-[13.5px] hover:underline ${t.done ? "text-[var(--muted)] line-through" : ""}`}>{t.text}</button>
                    <span className="text-[11px] text-[var(--term-cyan)]">{career.title.split(" (")[0]}</span>
                  </>) : <span className={`flex-1 text-[13.5px] ${t.done ? "text-[var(--muted)] line-through" : ""}`}>{t.text}</span>}
                  <button aria-label={`Remove ${t.text}`} onClick={() => setTodos(todos.filter((x) => x.id !== t.id))} className="text-[12px] text-[var(--muted)] hover:text-[var(--neg)]">Remove</button>
                </li>
              ))}
              {suggested.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2">
                  <span className="w-4 text-center text-[var(--term-cyan)]" aria-hidden="true">›</span>
                  <button onClick={() => openAuto(t)} className="flex-1 text-left text-[13.5px] hover:underline">{t.text}</button>
                  <span className="text-[11.5px] text-[var(--muted)]">Suggested</span>
                </li>
              ))}
            </ul>
          </section>

          {/* news */}
          <div className="space-y-8">
          {career && (
            <section aria-labelledby="desk" data-folded={folded.has("desk") || undefined}>
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="desk" role="button" tabIndex={0} aria-expanded={!folded.has("desk")} onClick={() => fold("desk")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fold("desk"); } }} className="fold-h text-[15px] font-semibold">{career.department} news</h2>
                <span className="text-[12px] text-[var(--muted)]">Yahoo Finance, for personal study</span>
              </div>
              {desk == null ? <p className="mt-3 text-[13px] text-[var(--muted)]">Loading…</p> : !desk.length ? <p className="mt-3 text-[13px] text-[var(--muted)]">No headlines came back from Yahoo Finance right now.</p> : (
                <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                  {desk.slice(0, 4).map((n) => (
                    <li key={n.url} className="rise">
                      <a href={n.url} target="_blank" rel="noreferrer noopener" className="group flex gap-3">
                        {n.image
                          // eslint-disable-next-line @next/next/no-img-element
                          ? <img src={n.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-16 w-[85px] shrink-0 rounded-[4px] border border-[var(--line)] object-cover" />
                          : <span aria-hidden="true" className="num grid h-16 w-[85px] shrink-0 place-items-center rounded-[4px] border border-[var(--line)] bg-[var(--hover)] text-[12px] text-[var(--muted)]">{n.ticker}</span>}
                        <span className="min-w-0">
                          <span className="line-clamp-2 text-[13.5px] font-medium leading-snug group-hover:underline">{n.title}</span>
                          <span className="mt-1 block text-[11.5px] text-[var(--muted)]">{n.provider}, <span className="num">{n.date.slice(0, 10)}</span></span>
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          <section aria-labelledby="news" data-folded={folded.has("news") || undefined}>
            <div className="flex items-baseline justify-between">
              <h2 id="news" role="button" tabIndex={0} aria-expanded={!folded.has("news")} onClick={() => fold("news")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fold("news"); } }} className="fold-h text-[15px] font-semibold">Filing news</h2>
              <span className="text-[12px] text-[var(--muted)]">Latest 8-K reports, SEC EDGAR</span>
            </div>
            {newsErr ? <p className="mt-3 text-[13px] text-[var(--muted)]">Filing news is unavailable right now.</p> : !news ? <p className="mt-3 text-[13px] text-[var(--muted)]">Loading…</p> : (
              <ul className="mt-3 divide-y divide-[var(--line)] border-y border-[var(--line)]">
                {news.items.slice(0, 7).map((n) => (
                  <li key={n.accession} className="py-2">
                    <a href={n.url} target="_blank" rel="noreferrer noopener" className="group block">
                      <span className="flex items-center gap-2">
                        <Logo domain={n.domain} ticker={n.company} size={20} />
                        <span className="text-[13.5px] font-medium group-hover:underline">{n.company}</span>
                        <span className="num ml-auto shrink-0 text-[11.5px] text-[var(--muted)]">{n.filed}</span>
                      </span>
                      <span className="mt-0.5 block pl-7 text-[12.5px] text-[var(--ink-2)]">{n.items.map((i) => i.label).join(" · ") || "Current report"}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
          </div>
        </div>

        <section aria-labelledby="can" data-folded={folded.has("can") || undefined} className="border-t border-[var(--line)] pt-6">
          <h2 id="can" role="button" tabIndex={0} aria-expanded={!folded.has("can")} onClick={() => fold("can")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fold("can"); } }} className="fold-h text-[15px] font-semibold">What you can do here</h2>
          <ul className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <li key={f.id}><button onClick={() => go(f.id)} className="group text-left">
                <span className="text-[14px] font-semibold group-hover:text-[var(--accent)]">{f.title}</span>
                <span className="mt-0.5 block text-[13px] leading-relaxed text-[var(--ink-2)]">{f.text}</span>
              </button></li>
            ))}
          </ul>
        </section>
        {lvl != null && career && (
          <div role="status" className="lvl-toast fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-4 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-5 py-3 shadow-lg">
            <Avatar ch={career.character} rank={lvl} size={52} />
            <div><p className="text-[12px] text-[var(--term-cyan)]">Promoted</p><p className="text-[16px] font-bold">You are now {RANKS[lvl][1] === "Intern" ? "an" : "a"} {RANKS[lvl][1].toLowerCase()}</p><p className="text-[12px] text-[var(--muted)]">New look unlocked.</p></div>
            <button onClick={() => setLvl(null)} aria-label="Close" className="ml-2 text-[var(--muted)] hover:text-[var(--ink)]">×</button>
          </div>
        )}
        {career && career.side_effects.length > 0 && (
          <aside aria-label="Side effects of this career" className="fixed bottom-14 right-4 z-30 w-60 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3 shadow-md">
            <button onClick={() => setFxOpen((o) => !o)} aria-expanded={fxOpen} className="flex w-full items-center justify-between text-[12.5px] font-semibold">
              <span>Side effects, {rank.name.toLowerCase()}</span><span className="text-[var(--muted)]">{fxOpen ? "Hide" : "Show"}</span>
            </button>
            {fxOpen && (
              <ul className="mt-2 space-y-1.5">
                {career.side_effects.map((f, i) => {
                  const level = f.up ? Math.min(5, 1 + rank.i) : Math.min(5, 2 + Math.floor(rank.i * 0.6));
                  return (
                    <li key={f.label} className="fx-chip" style={{ animationDelay: `${i * 80}ms` }}>
                      <span className="flex items-center justify-between text-[12.5px]"><span>{f.label}</span><span className={`text-[11px] ${f.up ? "text-[var(--pos)]" : "text-[var(--term-amber)]"}`}>{f.up ? "Upside" : "Cost"}</span></span>
                      <span className="meter mt-0.5 block"><i style={{ width: `${level * 20}%`, background: f.up ? "var(--pos)" : "var(--term-amber)" }} /></span>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>
        )}
        <p className="mt-8 text-[12px] text-[var(--muted)]">Side effects are playful and grow with rank. XP = 10 × level per solved problem + 25 per case + best simulation scores ÷ 4. Educational only, not investment advice. Cases use fictional data.</p>
      </div>
    </div>
  );
}
