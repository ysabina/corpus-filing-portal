"use client";

import { ResizeBar, usePanelSize } from "@/components/Resize";
import { useEffect, useMemo, useRef, useState } from "react";
import Avatar from "@/components/Avatar";
import Season from "@/components/Episodes";
import CaseWorkspace from "@/components/CaseWorkspace";
import { MarketWatch, Objectives, Theory } from "@/components/TraderTabs";
import { SIDE_LABEL, TIER_LABEL, type Side, type Tier } from "@/lib/desk";
import Drills from "@/components/Drills";
import { sapi } from "@/lib/studies";
import Interview from "@/components/Interview";
import ProblemWorkspace from "@/components/ProblemWorkspace";
import Roadmap, { stopsFor } from "@/components/Roadmap";
import Simulation from "@/components/Simulation";
import { getCareer, getName, setCareer } from "@/lib/me";
import { capi, caseKey, loadInterviews, loadSims, readiness, readinessWord, type CareerMeta, type CareerSpec, type CaseSpec } from "@/lib/careers";
import { loadProgress, papi, type ProblemMeta } from "@/lib/problems";
import { careerRank } from "@/lib/rank";

const DEPTS = ["Markets", "Investment Banking", "Advisory", "Research", "Buy-side", "Corporate", "Risk"];

type Tab = "episodes" | "studies" | "tasks" | "theory" | "watch" | "drills" | "map" | "job" | "cases" | "interview";

export default function Careers({ tick, setTick, signedIn, onSignIn, initial, openStudy, openSim, openTab }: { tick: number; setTick: (f: (t: number) => number) => void; signedIn: boolean; onSignIn: () => void; initial?: string | null; openStudy?: string | null; openSim?: string | null; openTab?: string | null }) {
  const [list, setList] = useState<CareerMeta[]>([]);
  const [sel, setSel] = useState<string | null>(initial ?? null);
  const [spec, setSpec] = useState<CareerSpec | null>(null);
  const [tab, setTab] = useState<Tab>("episodes");
  const [sim, setSim] = useState<CaseSpec | null>(null);
  const [mine, setMine] = useState<string | null>(null);
  useEffect(() => setMine(getCareer()), []);
  const [problems, setProblems] = useState<Map<string, ProblemMeta>>(new Map());
  const [open, setOpen] = useState<string | null>(null);
  const [openMin, setOpenMin] = useState(30);
  const [mkt, setMkt] = useState<"all" | "sell" | "buy">("all");
  const [studies, setStudies] = useState<{ id: string; title: string; fictional: boolean; side?: Side; tier?: Tier }[]>([]);
  const [study, setStudy] = useState<string | null>(null);
  useEffect(() => { setStudy(null); setStudies([]); if (sel) sapi.list(sel).then((r) => setStudies(r.studies)).catch(() => setStudies([])); }, [sel]);
  const [err, setErr] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [side, setSide] = useState(true);
  const listW = usePanelSize("careers", 288, 220, 480);

  useEffect(() => {
    capi.list().then((r) => { setList(r.careers); setSel((s) => s ?? r.careers[0]?.id ?? null); })
      .catch(() => setErr("Careers did not load because the API is not answering."));
    papi.list().then((r) => setProblems(new Map(r.problems.map((p) => [p.id, p])))).catch(() => undefined);
  }, []);
  useEffect(() => { if (sel) { setSpec(null); capi.get(sel).then(setSpec).catch(() => setErr("This career did not load.")); } }, [sel]);
  useEffect(() => { if (initial) setSel(initial); }, [initial]);
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !spec || spec.id !== initial) return;
    if (openTab && ["episodes", "studies", "tasks", "theory", "watch", "drills", "map", "job", "cases", "interview"].includes(openTab)) { opened.current = true; setTab(openTab as Tab); }
    if (openSim) { const k = spec.cases.find((c) => c.id === openSim); if (k) { opened.current = true; setSim(k); } }
    if (openStudy && studies.some((x) => x.id === openStudy)) { opened.current = true; setStudy(openStudy); }
  }, [spec, studies, initial, openSim, openStudy, openTab]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const prog = useMemo(() => loadProgress(), [tick, open]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ivs = useMemo(() => loadInterviews(), [tick]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sims = useMemo(() => loadSims(), [tick]);
  const solvedIds = useMemo(() => new Set(Object.entries(prog).filter(([, p]) => p?.solved).map(([k]) => k.split("@")[0])), [prog]);

  if (sim && spec) return <Simulation k={sim} career={spec.title} problems={problems} signedIn={signedIn} onSignIn={onSignIn} onExit={() => { setSim(null); setTick((t) => t + 1); }} ch={spec.character} onSolved={() => setTick((t) => t + 1)} />;
  if (open) return <ProblemWorkspace key={open} id={open} kpiMinutes={openMin} onBack={() => { setOpen(null); setOpenMin(30); }} onSolved={() => setTick((t) => t + 1)} backLabel={spec?.title ?? "Careers"} />;
  if (study) return <CaseWorkspace key={study} id={study} signedIn={signedIn} onSignIn={onSignIn} onBack={() => { setStudy(null); setTick((t) => t + 1); }} titles={new Map([...problems].map(([k, v]) => [k, v.title]))} />;

  const rankFor = (c: CareerMeta) => careerRank(c, [...problems.values()], prog, sims).i;
  const rank = spec ? rankFor(spec as unknown as CareerMeta) : 0;
  const shown = (mine && !more ? list.filter((c) => c.id === mine) : list).filter((c) => mkt === "all" || c.market_side === mkt || c.market_side === "both");
  const groups = DEPTS.map((d) => [d, shown.filter((c) => c.department === d)] as const).filter(([, cs]) => cs.length);
  const r = spec ? readiness(spec, prog, ivs[spec.id]?.best) : null;
  return (
    <div className="flex h-full min-h-0">
      {!side && <button onClick={() => setSide(true)} aria-label="Show careers list" title="Show careers list" className="hidden w-9 shrink-0 border-r border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)] md:block">»</button>}
      <aside aria-label="Careers" hidden={!side} style={{ width: listW.size }} className="panel-left hidden shrink-0 overflow-auto border-r border-[var(--line)] md:block">
        <div className="flex items-center justify-between px-5 pb-2 pt-6">
          <h1 className="display text-[26px]">Episodes</h1>
          <button onClick={() => setSide(false)} aria-label="Hide careers list" title="Hide careers list" className="text-[var(--muted)] hover:text-[var(--ink)]">«</button>
        </div>
        <p className="px-5 pb-3 text-[12.5px] text-[var(--muted)]">A finance career simulation. Pick a role and play its season.</p>
        <div role="radiogroup" aria-label="Side of the street" className="mx-5 mb-2 flex h-7 items-center rounded-md border border-[var(--line)] p-0.5 text-[12px]">
          {([["all", "All"], ["sell", "Sell side"], ["buy", "Buy side"]] as const).map(([k, l]) => (
            <button key={k} role="radio" aria-checked={mkt === k} onClick={() => setMkt(k)} title={k === "sell" ? "Banks and dealers: quote clients, make markets, hedge inventory" : k === "buy" ? "Funds: invest, execute through brokers, answer to a PM" : undefined}
              className={`h-full flex-1 rounded transition-colors duration-150 ${mkt === k ? "bg-[var(--accent)] font-semibold text-[var(--surface)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>{l}</button>
          ))}
        </div>
        {groups.map(([d, cs]) => (
          <section key={d} aria-label={d}>
            {(!mine || more) && <h2 className="px-5 pb-1 pt-3 text-[11.5px] font-semibold text-[var(--muted)]">{d}</h2>}
            <ul>
              {cs.map((c) => {
                const rr = readiness(c, prog, ivs[c.id]?.best);
                return (
                  <li key={c.id}>
                    <button onClick={() => { setSel(c.id); setTab("episodes"); }} aria-current={sel === c.id ? "true" : undefined}
                      className={`flex w-full items-center gap-3 border-l-2 px-4 py-2 text-left ${sel === c.id ? "border-[var(--accent)] bg-[var(--hover)]" : "border-transparent hover:bg-[var(--hover)]"}`}>
                      <Avatar ch={c.character} rank={rankFor(c)} size={30} title={c.title} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13.5px] font-medium leading-snug">{c.title}{c.id === mine && <span className="ml-1.5 text-[11px] text-[var(--pos)]">Yours</span>}</span>
                        <span className="mt-1 flex items-center gap-2">
                          <span className="meter w-16"><i style={{ width: `${Math.max(rr.score * 100, 2)}%` }} /></span>
                          <span className="num text-[11.5px] text-[var(--muted)]">{Math.round(rr.score * 100)}%</span>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {mine && (
          <button onClick={() => setMore((m) => !m)} aria-expanded={more}
            className="mx-4 mt-3 h-8 w-[calc(100%-2rem)] rounded-md border border-[var(--line)] bg-[var(--hover)] text-[13px] text-[var(--muted)] hover:text-[var(--ink)]">
            {more ? "Show only my career" : `More careers (${list.length - 1})`}
          </button>
        )}
      </aside>
      {side && <div className="hidden md:flex"><ResizeBar panel={listW} side="left" label="Resize careers list" /></div>}
      <main className="min-w-0 flex-1 overflow-auto">
        <div className="mx-auto max-w-4xl px-6 pb-12 pt-6 md:px-8">
          <label className="mb-4 block md:hidden">
            <span className="text-[12px] text-[var(--muted)]">Career</span>
            <select value={sel ?? ""} onChange={(e) => setSel(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 text-[14px]">
              {DEPTS.map((d) => <optgroup key={d} label={d}>{list.filter((c) => c.department === d).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</optgroup>)}
            </select>
          </label>
          {err && <p role="alert" className="text-[14px] text-[var(--neg)]">{err}</p>}
          {!spec ? <p className="text-[14px] text-[var(--muted)]">Loading…</p> : (
            <div key={spec.id} className="rise">
              <div className="flex items-center gap-4">
                <span className={mine === spec.id ? "av-now" : ""}><Avatar ch={spec.character} rank={rank} size={60} title={`${spec.title} character`} /></span>
                <div>
                  <p className="text-[13px] font-medium text-[var(--term-cyan)]">{spec.department ? `${spec.department}, ` : ""}{spec.where}</p>
                  <h2 className="display mt-1 text-[31px]">{spec.title}</h2>
                  {spec.offices.length > 0 && <p className="mt-0.5 text-[12.5px] text-[var(--muted)]">Offices: {spec.offices.join(", ")}</p>}
                </div>
              </div>
              {r && (
                <p className="mt-2 text-[14px] text-[var(--ink-2)]">
                  <span className="display num text-[29px] text-[var(--ink)]">{Math.round(r.score * 100)}%</span> ready, {readinessWord(r.score).toLowerCase()}.
                  {" "}<span className="num">{r.skills}/{r.skillsTotal}</span> skills, <span className="num">{r.cases}/{r.casesTotal}</span> cases, interview {r.interview == null ? "not taken" : <span className="num">{r.interview.toFixed(0)}</span>}.
                </p>
              )}
              <div role="tablist" className="mt-5 flex gap-5 overflow-x-auto border-b border-[var(--line)] [scrollbar-width:thin]">
                {((["episodes", ...(studies.length ? ["studies"] : []), ...(spec.has_objectives ? ["tasks", "theory", "watch"] : []), "drills", "map", "job", "cases", "interview"]) as Tab[]).map((t) => (
                  <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                    className={`-mb-px shrink-0 whitespace-nowrap border-b-2 pb-2 text-[13.5px] ${tab === t ? "border-[var(--accent)] font-semibold" : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]"}`}>
                    {t === "episodes" ? "Episodes" : t === "studies" ? `Case studies (${studies.length})` : t === "tasks" ? "Calculation tasks" : t === "theory" ? "Theory" : t === "watch" ? "Market watch" : t === "drills" ? "Skill drills" : t === "map" ? "Roadmap" : t === "job" ? "The job" : t === "cases" ? `Simulation cases (${spec.cases.length})` : "Mock interview"}
                  </button>
                ))}
              </div>
              <div className="pt-5">
                {tab === "episodes" && (
                  <Season career={spec} name={getName()} rank={rank} solved={solvedIds}
                    onTask={(t) => { if (t.kind === "case") setSim(spec.cases.find((c) => c.id === t.id) ?? null); else setOpen(t.id); }} />
                )}
                {tab === "map" && r && (
                  <div className="rise">
                    <div className="mb-3 flex flex-wrap items-center gap-3">
                      {mine === spec.id
                        ? <span className="text-[13px] text-[var(--pos)]">This is your chosen career. It shows on your dashboard.</span>
                        : <button onClick={() => { setCareer(spec.id); setMine(spec.id); setMore(false); }} className="h-8 rounded-md bg-[var(--accent)] px-3 text-[13px] font-semibold text-[var(--surface)] hover:bg-[var(--accent-ink)]">Make this my career</button>}
                    </div>
                    <Roadmap name={getName()} ch={spec.character} rank={rank} stops={stopsFor(spec, prog, problems, ivs[spec.id]?.best, studies)}
                      onOpen={(st) => st.kind === "skill" ? setOpen(st.target) : st.kind === "case" ? setSim(spec.cases.find((c) => c.id === st.target) ?? null) : st.kind === "study" ? setStudy(st.target) : setTab("interview")} />
                  </div>
                )}
                {tab === "job" && r && <Job spec={spec} problems={problems} solved={solvedIds} missing={r.missing} onOpen={setOpen} onCases={() => setTab("cases")} />}
                {tab === "cases" && <ul className="grid gap-4 md:grid-cols-2">{spec.cases.map((k) => <CaseTile key={k.id} k={k} best={sims[k.id]} done={!!prog[caseKey(k.id)]?.solved} onStart={() => setSim(k)} />)}</ul>}
                {tab === "tasks" && <Objectives cid={spec.id} prog={prog} onOpen={(pid, m) => { setOpenMin(m); setOpen(pid); }} onStudy={setStudy} />}
                {tab === "theory" && <Theory cid={spec.id} />}
                {tab === "watch" && <MarketWatch cid={spec.id} />}
                {tab === "studies" && (
                  <ul className="grid gap-4 md:grid-cols-2">{studies.map((x) => (
                      <li key={x.id} className="rounded-md border border-[var(--line)] bg-[var(--surface)] p-4">
                        <p className="text-[12px] text-[var(--muted)]">{x.fictional ? "FICTIONAL" : "Official data"}{x.side ? ` · ${SIDE_LABEL[x.side]} · ${TIER_LABEL[x.tier!]}` : ""}</p>
                        <p className="mt-0.5 text-[12px] text-[var(--muted)]">Analyze, document, build in the sheet, book the hedge, graph, take the call, present</p>
                        <h3 className="display mt-1 text-[22px]">{x.title.replace(/^FICTIONAL\. /, "")}</h3>
                        <button onClick={() => setStudy(x.id)} className="mt-3 h-8 rounded-md bg-[var(--accent)] px-3 text-[13px] font-semibold text-[var(--surface)]">Open the case study</button>
                      </li>))}</ul>)}
                {tab === "drills" && <Drills career={spec.id} signedIn={signedIn} onSignIn={onSignIn} />}
                {tab === "interview" && <Interview career={spec} signedIn={signedIn} onSignIn={onSignIn} onDone={() => setTick((t) => t + 1)} />}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Job({ spec, problems, solved, missing, onOpen, onCases }: { spec: CareerSpec; problems: Map<string, ProblemMeta>; solved: Set<string>; missing: string[]; onOpen: (id: string) => void; onCases: () => void }) {
  const next = missing.slice(0, 3);
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_17rem]">
      <div>
        <p className="max-w-2xl text-[15px] leading-relaxed">{spec.nature}</p>
        <h3 className="mt-6 text-[13.5px] font-semibold">A typical day</h3>
        <ol className="mt-2 space-y-1.5 text-[14px] text-[var(--ink-2)]">
          {spec.day.map((d, i) => <li key={d} className="flex gap-3"><span className="num w-4 shrink-0 text-[var(--muted)]">{i + 1}</span>{d}</li>)}
        </ol>
        <h3 className="mt-6 text-[13.5px] font-semibold">Skills this role tests</h3>
        {(spec.levels?.length ? spec.levels : [{ name: "", skills: spec.skills }]).map((lv, li, all) => {
          const locked = li > 0 && !all[li - 1].skills.every((id) => solved.has(id));
          const done = lv.skills.filter((id) => solved.has(id)).length;
          return (
            <section key={lv.name || "all"} className="mt-3">
              {lv.name && (
                <p className="flex items-baseline justify-between text-[12.5px] font-semibold text-[var(--ink-2)]">
                  <span>{lv.name}</span>
                  <span className="num font-normal text-[var(--muted)]">{locked ? `Finish ${all[li - 1].name.split(":")[0]} first` : `${done} of ${lv.skills.length}`}</span>
                </p>
              )}
              <ul className={`mt-1 divide-y divide-[var(--line)] border-y border-[var(--line)] ${locked ? "opacity-50" : ""}`}>
                {lv.skills.map((id) => {
                  const p = problems.get(id);
                  const ok = solved.has(id);
                  return (
                    <li key={id}>
                      <button disabled={locked} onClick={() => onOpen(id)} className="flex w-full items-center gap-3 py-2 text-left enabled:hover:bg-[var(--hover)] disabled:cursor-not-allowed">
                        <span className={`w-14 shrink-0 text-[12px] ${ok ? "text-[var(--pos)]" : "text-[var(--muted)]"}`}>{ok ? "Solved" : locked ? "Locked" : "To do"}</span>
                        <span className="flex-1 text-[14px]">{p?.title ?? id}</span>
                        {p && <span className="num text-[12px] text-[var(--muted)]">{p.fictional ? "FICTIONAL · " : ""}{p.track}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      <aside className="space-y-6 text-[13.5px]">
        <div>
          <h3 className="font-semibold">Next steps</h3>
          <ul className="mt-2 space-y-1.5 text-[var(--ink-2)]">
            {next.map((id) => <li key={id}><button onClick={() => onOpen(id)} className="text-left underline-offset-2 hover:underline">Solve {problems.get(id)?.title ?? id}</button></li>)}
            <li><button onClick={onCases} className="text-left underline-offset-2 hover:underline">Work a simulation case</button></li>
            <li>Take the mock interview</li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold">What you produce</h3>
          <ul className="mt-2 space-y-1 text-[var(--ink-2)]">{spec.deliverables.map((d) => <li key={d}>{d}</li>)}</ul>
        </div>
        <div>
          <h3 className="font-semibold">Read next</h3>
          <ul className="mt-2 space-y-1 text-[var(--ink-2)]">{spec.next_reading.map((d) => <li key={d}>{d}</li>)}</ul>
        </div>
        <p className="text-[12px] text-[var(--muted)]">Readiness = 50% skills solved + 25% cases solved + 25% best interview score.</p>
      </aside>
    </div>
  );
}

function CaseTile({ k, best, done, onStart }: { k: CaseSpec; best?: number; done: boolean; onStart: () => void }) {
  return (
    <li className="case-tile flex flex-col overflow-hidden rounded-md border border-[var(--line)]">
      {k.image && (
        <figure className="relative m-0 aspect-[16/9] overflow-hidden bg-[var(--hover)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={k.image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
          <figcaption className="absolute bottom-1.5 left-2 rounded-sm bg-black/55 px-1.5 py-px text-[10.5px] text-white">Illustration</figcaption>
        </figure>
      )}
      <div className="flex flex-1 flex-col p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] font-semibold">{k.title}</h3>
        {best != null && <span className={`num text-[13px] ${best >= 70 ? "text-[var(--pos)]" : "text-[var(--term-amber)]"}`}>Best {best}</span>}
      </div>
      <p className="mt-1 text-[12.5px] text-[var(--term-cyan)]">{k.sim.minutes} minutes with {k.sim.md}</p>
      <p className="mt-2 line-clamp-3 flex-1 text-[13.5px] leading-relaxed text-[var(--ink-2)]">{k.situation.replace(/^FICTIONAL\.\s*/, "")}</p>
      <div className="mt-3 flex items-center gap-3">
        <button onClick={onStart} className="h-8 rounded-md bg-[var(--accent)] px-3 text-[13px] font-semibold text-[var(--surface)] hover:bg-[var(--accent-ink)]">{done ? "Run again" : "Start simulation"}</button>
        {done && <span className="text-[12px] text-[var(--pos)]">Solved</span>}
        <span className="ml-auto text-[11px] font-bold text-[var(--term-amber)]">FICTIONAL</span>
      </div>
      </div>
    </li>
  );
}
