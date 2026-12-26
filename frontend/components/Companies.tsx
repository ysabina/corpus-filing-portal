"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Logo from "@/components/Logo";
import ProblemWorkspace from "@/components/ProblemWorkspace";
import { request } from "@/lib/http";
import { LEVEL, loadProgress, progressKey } from "@/lib/problems";
import { solvedElsewhere, summarise, type Summary, type TreeSpec } from "@/lib/score";

type Row = { cik: string; ticker: string; name: string; exchange: string | null; in_sp500: boolean; sector: string | null; industry: string | null; status: string; detail: string | null; domain: string | null };
type Mover = { ticker: string; name: string; price: number | null; change_pct: number | null; market_cap: number | null; cik: string | null; status: string; in_sp500: boolean; domain: string | null };
type Quote = { quote_id: number; ticker: string; price: number; previous_close: number | null; change_pct: number | null; currency: string | null; market_cap: number | null; market_time: string | null; source: string; profile: Record<string, string> };
type TNode = { id: string; title: string; branch: string; difficulty: "Easy" | "Medium" | "Hard" | "Expert"; available: boolean; reason: string | null; requires: string[] };
type Profile = {
  company: Row; quote: Quote | null; history: { date: string; close: number }[];
  snapshot: { years: string[]; rows: { key: string; label: string; values: (number | null)[] }[] } | null;
  tree: { branches: { id: string; title: string; question: string }[]; nodes: TNode[]; edges: { from: string; to: string }[]; years: string[] } | null;
};

const call = request;

const bn = (v: number | null | undefined) => (v === null || v === undefined ? "–" : Math.abs(v) >= 1e9 ? `${(v / 1e9).toFixed(1)}B` : `${(v / 1e6).toFixed(0)}M`);
const pct = (v: number | null | undefined) => (v === null || v === undefined ? "–" : `${v >= 0 ? "+" : ""}${(v * 100).toFixed(2)}%`);
const hostOf = (w: string) => { try { return new URL(w.includes("://") ? w : `https://${w}`).hostname.replace(/^www\./, ""); } catch { return null; } };
type Tab = "sp500" | "all" | "loaded" | "movers";

export default function Companies({ tick, onSolved, canLoad = false, openCik }: { tick: number; onSolved: () => void; canLoad?: boolean; openCik?: { cik: string; n: number } | null }) {
  const [tab, setTab] = useState<Tab>("sp500");
  const [q, setQ] = useState("");
  const [sector, setSector] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [sectors, setSectors] = useState<string[]>([]);
  const [counts, setCounts] = useState<{ all: number; sp500: number; loaded: number } | null>(null);
  const [movers, setMovers] = useState<Mover[]>([]);
  const [moverKind, setMoverKind] = useState<"gainers" | "losers" | "active">("gainers");
  const [note, setNote] = useState<string | null>(null);
  const [cik, setCik] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const refresh = useCallback(() => {
    if (tab === "movers") {
      setNote(null);
      call<{ movers: Mover[]; note: string | null }>(`/v1/catalog/movers?kind=${moverKind}`).then((r) => { setMovers(r.movers); setNote(r.note); }).catch((e) => setNote(e.message));
      return;
    }
    const p = new URLSearchParams({ q, limit: "100" });
    if (tab === "sp500") p.set("sp500", "true");
    if (tab === "loaded") p.set("loaded", "true");
    if (sector) p.set("sector", sector);
    call<{ total: number; companies: Row[]; sectors: string[]; counts: { all: number; sp500: number; loaded: number } }>(`/v1/catalog?${p}`)
      .then((r) => { setRows(r.companies); setTotal(r.total); setSectors(r.sectors); setCounts(r.counts); }).catch((e) => setNote(e.message));
  }, [tab, q, sector, moverKind]);
  useEffect(() => { const t = setTimeout(refresh, 180); return () => clearTimeout(t); }, [refresh]);
  useEffect(() => { if (openCik) { setProblem(null); setCik(openCik.cik); } }, [openCik]);
  useEffect(() => { const c = new URLSearchParams(window.location.search).get("company"); if (c && /^\d{10}$/.test(c)) setCik(c); }, []);

  if (cik && problem) {
    return <ProblemWorkspace key={`${problem}@${cik}`} id={problem} cik={cik} backLabel="Company" onBack={() => setProblem(null)} onSolved={onSolved} />;
  }

  return (
    <div className="flex h-full min-h-0">
      <aside className="flex w-[340px] shrink-0 flex-col border-r border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] p-3">
          <div className="flex items-baseline justify-between">
            <h1 className="text-[15px] font-semibold">Companies</h1>
            {cik && <button onClick={() => setCik(null)} className="text-[12px] text-[var(--muted)] hover:text-[var(--ink)]">Your analysis</button>}
          </div>
          <p className="mt-0.5 text-[12px] text-[var(--muted)]">
            {counts ? <><span className="num">{counts.all.toLocaleString()}</span> SEC filers, <span className="num">{counts.loaded}</span> with filings loaded</> : "Loading the catalogue"}
          </p>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or ticker" aria-label="Search companies"
            className="mt-3 h-8 w-full rounded-md border border-[var(--line)] bg-[var(--bg)] px-2.5 text-[13px] outline-none focus:border-[var(--accent)]" />
          <div role="tablist" className="mt-2 flex gap-3 text-[12.5px]">
            {([["sp500", "S&P 500"], ["all", "All"], ["loaded", "Loaded"], ["movers", "Movers"]] as [Tab, string][]).map(([id, l]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                className={`py-1 ${tab === id ? "sel-line font-semibold text-[var(--ink)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>{l}</button>
            ))}
          </div>
          {tab === "movers" ? (
            <div className="mt-2 flex gap-2 text-[12px]">
              {(["gainers", "losers", "active"] as const).map((k) => (
                <button key={k} onClick={() => setMoverKind(k)} className={`rounded border px-2 py-0.5 ${moverKind === k ? "border-[var(--accent)] text-[var(--ink)]" : "border-[var(--line)] text-[var(--muted)]"}`}>
                  {k === "active" ? "Most active" : k[0].toUpperCase() + k.slice(1)}</button>
              ))}
            </div>
          ) : (
            <select value={sector} onChange={(e) => setSector(e.target.value)} aria-label="Sector"
              className="mt-2 h-7 w-full rounded-md border border-[var(--line)] bg-[var(--bg)] px-1.5 text-[12.5px]">
              <option value="">All sectors</option>
              {sectors.map((s) => <option key={s}>{s}</option>)}
            </select>
          )}
        </div>
        <ul key={`${tab}${moverKind}`} className="stagger min-h-0 flex-1 overflow-y-auto">
          {tab === "movers"
            ? movers.map((m) => (
              <li key={m.ticker}>
                <button disabled={!m.cik} onClick={() => m.cik && setCik(m.cik)} title={m.cik ? undefined : "No SEC filings for this ticker"}
                  className={`flex w-full items-center gap-2 border-b border-[var(--line)] px-3 py-2 text-left text-[12.5px] ${m.cik === cik ? "bg-[var(--hover)]" : "hover:bg-[var(--hover)]"} disabled:opacity-50`}>
                  <Logo domain={m.domain} ticker={m.ticker} />
                  <span className="num w-14 shrink-0 font-semibold text-[var(--term-amber)]">{m.ticker}</span>
                  <span className="min-w-0 flex-1 truncate text-[var(--ink-2)]">{m.name}</span>
                  <span className={`num shrink-0 ${(m.change_pct ?? 0) >= 0 ? "text-[var(--pos)]" : "text-[var(--neg)]"}`}>{pct(m.change_pct)}</span>
                </button>
              </li>))
            : rows.map((r) => (
              <li key={r.cik}>
                <button onClick={() => setCik(r.cik)}
                  className={`flex w-full items-center gap-2 border-b border-[var(--line)] px-3 py-2 text-left text-[12.5px] ${r.cik === cik ? "bg-[var(--hover)]" : "hover:bg-[var(--hover)]"}`}>
                  <Logo domain={r.domain} ticker={r.ticker} />
                  <span className="num w-14 shrink-0 font-semibold text-[var(--term-amber)]">{r.ticker}</span>
                  <span className="min-w-0 flex-1 truncate text-[var(--ink-2)]">{r.name}</span>
                  <LoadMark status={r.status} detail={r.detail} />
                </button>
              </li>))}
          {note && <li className="p-3 text-[12.5px] text-[var(--muted)]">{note}</li>}
          {tab !== "movers" && total > rows.length && <li className="p-3 text-[12px] text-[var(--muted)]">Showing {rows.length} of <span className="num">{total.toLocaleString()}</span>. Search to narrow.</li>}
        </ul>
      </aside>
      <section className="min-w-0 flex-1 overflow-y-auto">
        {cik ? <Workspace key={cik} cik={cik} canLoad={canLoad} tick={tick} onOpen={setProblem} onLoaded={refresh} />
          : <Overview tick={tick} onPick={setCik} />}
      </section>
    </div>
  );
}

function Workspace({ cik, canLoad, tick, onOpen, onLoaded }: { cik: string; canLoad: boolean; tick: number; onOpen: (id: string) => void; onLoaded: () => void }) {
  const [p, setP] = useState<Profile | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(() => call<Profile>(`/v1/catalog/${cik}/profile`).then(setP).catch((e) => setErr(e.message)), [cik]);
  useEffect(() => { void load(); }, [load]);

  const fetchFilings = async () => {
    setLoading(true); setErr(null);
    try {
      const r = await call<{ status: string; detail?: string | null }>(`/v1/catalog/${cik}/load`, { method: "POST" });
      if (r.status !== "loaded") setErr(r.detail ?? "Could not load filings");
      await load(); onLoaded();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not load filings"); }
    setLoading(false);
  };

  if (!p) return <div className="p-6 text-[13px] text-[var(--muted)]">{err ?? "Loading company"}</div>;
  const c = p.company, qt = p.quote;
  // the year's line is green when it ended higher than it began, red when lower
  const yearUp = p.history.length < 2 || p.history[p.history.length - 1].close >= p.history[0].close;
  return (
    <div className="page-enter page-up mx-auto max-w-[1100px] p-6">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Logo domain={c.domain ?? (qt?.profile?.website ? hostOf(qt.profile.website) : null)} ticker={c.ticker} size={44} />
        <div className="min-w-0 flex-1">
          <p className="text-[12px] text-[var(--muted)]">{[c.exchange, c.sector, c.industry].filter(Boolean).join(" · ")}{c.in_sp500 && " · S&P 500"}</p>
          <h2 className="text-[22px] font-semibold tracking-[-0.01em]"><span className="num text-[var(--term-amber)]">{c.ticker}</span> <span className="text-[var(--ink-2)]">{c.name}</span></h2>
        </div>
        {qt ? (
          <div className="ml-auto text-right">
            <p className="num text-[24px] font-semibold leading-none">{qt.price.toFixed(2)} <span className="text-[13px] text-[var(--muted)]">{qt.currency}</span></p>
            <p className="mt-1 text-[12px]"><span className={`num ${(qt.change_pct ?? 0) >= 0 ? "text-[var(--pos)]" : "text-[var(--neg)]"}`}>{pct(qt.change_pct)}</span>
              <span className="text-[var(--muted)]"> · Yahoo Finance, delayed{qt.market_time && `, ${new Date(qt.market_time).toLocaleString()}`}</span></p>
          </div>
        ) : <p className="ml-auto text-[12.5px] text-[var(--muted)]">No price from Yahoo Finance right now</p>}
      </header>

      {qt?.profile?.longBusinessSummary && <About text={String(qt.profile.longBusinessSummary)} site={qt.profile.website ? String(qt.profile.website) : null} />}

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-md border border-[var(--line)] bg-[var(--surface)] p-3">
          <p className="mb-1 text-[12px] text-[var(--muted)]">{p.history.length > 1 && <span className={`num mr-1 ${yearUp ? "text-[var(--pos)]" : "text-[var(--neg)]"}`}>{yearUp ? "+" : ""}{((p.history[p.history.length - 1].close / p.history[0].close - 1) * 100).toFixed(1)}%</span>}One-year close{qt?.market_cap ? <> · market cap <span className="num">{bn(qt.market_cap)}</span></> : null}</p>
          <div className="h-[180px]">
            {p.history.length > 1 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={p.history} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                  <XAxis dataKey="date" tick={{ fontSize: 10.5 }} minTickGap={48} stroke="var(--muted)" />
                  <YAxis domain={["auto", "auto"]} tick={{ fontSize: 10.5 }} width={44} stroke="var(--muted)" />
                  <Tooltip contentStyle={{ background: "var(--surface)", border: "1px solid var(--line)", fontSize: 12 }} />
                  <Area type="monotone" dataKey="close" stroke={yearUp ? "var(--pos)" : "var(--neg)"} fill={yearUp ? "var(--pos)" : "var(--neg)"} fillOpacity={0.12} strokeWidth={1.5} isAnimationActive animationDuration={700} />
                </AreaChart>
              </ResponsiveContainer>
            ) : <p className="pt-16 text-center text-[12.5px] text-[var(--muted)]">No price history available</p>}
          </div>
        </div>
        <div className="rounded-md border border-[var(--line)] bg-[var(--surface)] p-3">
          <p className="mb-2 text-[12px] text-[var(--muted)]">From 10-K filings, USD</p>
          {p.snapshot ? (
            <table className="w-full text-[12px]">
              <thead><tr className="text-[var(--term-amber)]"><th className="text-left font-normal" />{p.snapshot.years.slice(-3).map((y) => <th key={y} className="num whitespace-nowrap pl-3 text-right font-normal">{y}</th>)}</tr></thead>
              <tbody>{p.snapshot.rows.map((r) => (
                <tr key={r.key} className="border-t border-[var(--line)]"><td className="py-1 pr-2">{r.label}</td>
                  {r.values.slice(-3).map((v, i) => <td key={i} className={`num whitespace-nowrap pl-3 text-right ${v !== null && v < 0 ? "text-[var(--neg)]" : ""}`}>{bn(v)}</td>)}</tr>))}</tbody>
            </table>
          ) : (
            <div className="text-[12.5px]">
              <p className="text-[var(--ink-2)]">Filings for this company are not in Corpus yet.</p>
              {!canLoad ? <p className="mt-2 text-[var(--muted)]">An admin can load them.</p> :
              <button onClick={fetchFilings} disabled={loading} className="mt-3 h-8 rounded-md bg-[var(--accent)] px-3 text-[12.5px] font-semibold text-[var(--bg)] disabled:opacity-60">
                {loading ? "Fetching from SEC EDGAR" : "Load filings from SEC"}</button>}
            </div>
          )}
          {err && <p className="mt-2 text-[12px] text-[var(--bad)]">{err}</p>}
        </div>
      </div>

      {p.tree && <Tree tree={p.tree} cik={cik} tick={tick} onOpen={onOpen} />}
      <p className="mt-6 text-[11.5px] text-[var(--muted)]">Prices are delayed quotes from Yahoo Finance for personal study. They are stored with their fetch time and never treated as filed facts. For learning only. Not investment advice.</p>
    </div>
  );
}

const NW = 224, NH = 54, GX = 40, GY = 14;

function Tree({ tree, cik, tick, onOpen }: { tree: NonNullable<Profile["tree"]>; cik: string; tick: number; onOpen: (id: string) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const prog = useMemo(() => { void tick; return loadProgress(); }, [tick]);
  const solved = (id: string) => !!prog[progressKey(id, cik)]?.solved;
  const seen = useRef<Set<string> | null>(null);

  const layout = useMemo(() => {
    const depth: Record<string, number> = {};
    const req = (id: string) => tree.edges.filter((e) => e.to === id).map((e) => e.from);
    const d = (id: string): number => (depth[id] ??= Math.max(-1, ...req(id).map(d)) + 1);
    tree.nodes.forEach((n) => d(n.id));
    const pos: Record<string, { x: number; y: number }> = {};
    let y = 0;
    const bands = tree.branches.map((b) => {
      const ns = tree.nodes.filter((n) => n.branch === b.id);
      const slots: Record<number, number> = {};
      ns.forEach((n) => { const s = (slots[depth[n.id]] = (slots[depth[n.id]] ?? -1) + 1); pos[n.id] = { x: depth[n.id] * (NW + GX), y: y + 26 + s * (NH + GY) }; });
      const rowsN = Math.max(1, ...Object.values(slots).map((v) => v + 1));
      const band = { ...b, y, h: 26 + rowsN * (NH + GY) + 10 };
      y += band.h;
      return band;
    });
    const maxD = Math.max(...Object.values(depth));
    return { pos, bands, w: (maxD + 1) * (NW + GX) - GX, h: y };
  }, [tree]);

  // a problem solved on another company counts as done here too: it opens the next steps
  const carried = (id: string) => (solved(id) ? null : solvedElsewhere(prog, id, cik));
  const done = (id: string) => solved(id) || carried(id) !== null;
  const state = (n: TNode) => (!n.available ? "missing" : solved(n.id) ? "solved" : carried(n.id) ? "carried" : n.requires.every(done) ? "open" : "locked");
  // nodes that just opened get a short unlock pulse, but not on first paint
  const fresh = useMemo(() => {
    const open = new Set(tree.nodes.filter((n) => state(n) === "open").map((n) => n.id));
    const prev = seen.current; seen.current = open;
    return prev ? new Set([...open].filter((x) => !prev.has(x))) : new Set<string>();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree, prog]);
  const here = tree.nodes.filter((n) => state(n) === "solved").length;
  const moved = tree.nodes.filter((n) => state(n) === "carried").length;
  const avail = tree.nodes.filter((n) => n.available).length;

  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-baseline gap-3">
        <h3 className="text-[15px] font-semibold">Analysis tree</h3>
        <p className="text-[12.5px] text-[var(--muted)]"><span className="num">{here + moved}</span> of <span className="num">{avail}</span> done{moved > 0 && <>, <span className="num">{moved}</span> carried from other companies</>} · fiscal years {tree.years[0]} to {tree.years.at(-1)}. Solve a step to open the next.</p>
      </div>
      <div className="mt-3 overflow-x-auto rounded-md border border-[var(--line)] bg-[var(--surface)] p-4">
        <div className="relative" style={{ width: layout.w + 150, height: layout.h }}>
          {layout.bands.map((b, i) => (
            <div key={b.id} className={`absolute inset-x-0 ${i ? "border-t border-[var(--line)]" : ""}`} style={{ top: b.y, height: b.h }}>
              <p className="pt-1 text-[11.5px]"><span className="font-semibold">{b.title}</span> <span className="text-[var(--muted)]">{b.question}</span></p>
            </div>
          ))}
          <svg className="pointer-events-none absolute left-[150px] top-0" width={layout.w} height={layout.h} aria-hidden="true">
            {tree.edges.map((e) => {
              const a = layout.pos[e.from], b = layout.pos[e.to];
              if (!a || !b) return null;
              const x1 = a.x + NW, y1 = a.y + NH / 2, x2 = b.x, y2 = b.y + NH / 2, mx = (x1 + x2) / 2;
              const lit = done(e.from);
              const hot = hover === e.from || hover === e.to;
              return <path key={`${e.from}-${e.to}`} d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`} fill="none"
                stroke={lit || hot ? "var(--accent)" : "var(--line)"} strokeWidth={hot ? 1.8 : 1.2} strokeDasharray={lit ? undefined : "3 4"} className="transition-[stroke] duration-300" />;
            })}
          </svg>
          {tree.nodes.map((n) => {
            const s = state(n), at = layout.pos[n.id];
            const click = s === "open" || s === "solved" || s === "carried";
            return (
              <button key={n.id} onClick={() => click && onOpen(n.id)} onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)}
                aria-disabled={!click} title={s === "missing" ? n.reason ?? "" : s === "locked" ? `Solve first: ${n.requires.join(", ")}` : undefined}
                className={`absolute rounded-md border px-2.5 py-1.5 text-left transition-[border-color,opacity] duration-200 ${fresh.has(n.id) ? "tick" : ""}
                  ${s === "solved" ? "border-[var(--accent)] bg-[var(--bg)]" : s === "carried" ? "border-[var(--accent)] border-dashed bg-[var(--bg)]" : s === "open" ? "border-[var(--ink-2)] bg-[var(--bg)] hover:border-[var(--accent)]" : "border-dashed border-[var(--line)] opacity-60"}
                  ${click ? "cursor-pointer" : "cursor-not-allowed"}`}
                style={{ left: at.x + 150, top: at.y, width: NW, height: NH }}>
                <span className="block truncate text-[12.5px] font-semibold">{n.title}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--muted)]">
                  <span className="num">L{LEVEL[n.difficulty]}</span>
                  <span className="truncate">{s === "solved" ? "Solved" : s === "carried" ? `Done on ${carried(n.id)}` : s === "open" ? "Open" : s === "locked" ? "Locked" : n.reason ?? "Data missing"}</span>
                  {(s === "solved" || s === "carried") && <svg viewBox="0 0 12 12" className="ml-auto h-3 w-3 text-[var(--accent)]" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M2.5 6.5l2.2 2.2 4.8-5" /></svg>}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function About({ text, site }: { text: string; site: string | null }) {
  const [open, setOpen] = useState(false);
  const host = site ? hostOf(site) : null;
  return (
    <section className="mt-4 max-w-[820px]">
      <p className={`text-[13.5px] leading-relaxed text-[var(--ink-2)] ${open ? "" : "line-clamp-2"}`}>{text}</p>
      <p className="mt-1 text-[11.5px] text-[var(--muted)]">
        <button onClick={() => setOpen(!open)} className="text-[var(--ink-2)] hover:text-[var(--ink)]">{open ? "Show less" : "Read more"}</button>
        {" · "}Description from Yahoo Finance{host && <> · <a href={`https://${host}`} target="_blank" rel="noopener noreferrer" className="hover:text-[var(--ink)]">{host}</a></>}
      </p>
    </section>
  );
}

function Overview({ tick, onPick }: { tick: number; onPick: (cik: string) => void }) {
  const [spec, setSpec] = useState<TreeSpec | null>(null);
  useEffect(() => { call<TreeSpec>("/v1/catalog/tree-spec").then(setSpec).catch(() => undefined); }, []);
  const sum: Summary | null = useMemo(() => { void tick; return spec ? summarise(loadProgress(), spec) : null; }, [spec, tick]);
  if (!sum) return <div className="p-6 text-[13px] text-[var(--muted)]">Loading your progress</div>;
  const n = sum.companies.length;
  const avg = n ? sum.score / n : 0;
  return (
    <div className="page-enter page-up mx-auto max-w-[900px] p-8">
      <h2 className="text-[20px] font-semibold tracking-[-0.01em]">Your analysis</h2>
      <p className="mt-1 text-[13px] text-[var(--muted)]">Pick a company on the left to open its tree. Score = sum of levels solved, L1 = 1 point to L4 = 4, out of <span className="num">{sum.maxPerCompany}</span> per company.</p>
      <dl className="stagger mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--line)] bg-[var(--line)] sm:grid-cols-4">
        {[["Companies analyzed", n], ["Problems solved", sum.solved], ["Score", sum.score], ["Average depth", n ? `${Math.round((avg / sum.maxPerCompany) * 100)}%` : "–"]].map(([k, v], i) => (
          <div key={String(k)} style={{ "--i": i } as React.CSSProperties} className="bg-[var(--surface)] px-4 py-3">
            <dt className="text-[12px] text-[var(--muted)]">{k}</dt>
            <dd key={String(v)} className="num tick mt-1 text-[24px] font-semibold leading-none">{v}</dd>
          </div>
        ))}
      </dl>
      {n === 0 ? (
        <p className="mt-6 text-[13.5px] text-[var(--ink-2)]">Nothing solved on a company yet. Open one and start with Gross margin or Free cash flow; each solve also opens the same step on every other company.</p>
      ) : (
        <>
          <h3 className="mt-8 text-[13px] font-semibold">By branch</h3>
          <ul className="stagger mt-2 space-y-2">
            {sum.branches.map((b, i) => (
              <li key={b.id} style={{ "--i": i } as React.CSSProperties} className="grid grid-cols-[160px_1fr_70px] items-center gap-3 text-[12.5px]">
                <span>{b.title}</span>
                <span className="h-[4px] bg-[var(--line)]"><span className="grow-x block h-[4px] bg-[var(--accent)]" style={{ width: `${b.possible ? (b.solved / b.possible) * 100 : 0}%`, "--i": i } as React.CSSProperties} /></span>
                <span className="num text-right text-[var(--muted)]">{b.solved}/{b.possible}</span>
              </li>
            ))}
          </ul>
          <h3 className="mt-8 text-[13px] font-semibold">By company</h3>
          <table className="mt-2 w-full text-[12.5px]">
            <thead><tr className="text-left text-[var(--muted)]"><th className="py-1.5 font-normal">Company</th><th className="font-normal">Solved</th><th className="font-normal">Score</th><th className="w-1/3 font-normal">Depth</th></tr></thead>
            <tbody className="stagger">
              {sum.companies.map((c, i) => (
                <tr key={c.key} style={{ "--i": i } as React.CSSProperties} className="border-t border-[var(--line)] hover:bg-[var(--hover)]">
                  <td className="py-2">{c.cik
                    ? <button onClick={() => onPick(c.cik!)} className="num font-semibold text-[var(--term-amber)] hover:underline">{c.label}</button>
                    : <><span className="num font-semibold text-[var(--term-amber)]">{c.label}</span><span className="text-[var(--muted)]"> · guided problems</span></>}</td>
                  <td className="num">{c.solved}</td>
                  <td className="num">{c.score}</td>
                  <td><span className="block h-[4px] bg-[var(--line)]"><span className="block h-[4px] bg-[var(--accent)]" style={{ width: `${(c.score / c.max) * 100}%` }} /></span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

// load state in words, shown only for the exceptions; most rows are loaded and carry no mark
function LoadMark({ status, detail }: { status: string; detail: string | null }) {
  if (status === "loaded") return <span className="sr-only">Filings loaded</span>;
  if (status === "failed") return <span className="num shrink-0 text-[11px] font-semibold text-[var(--bad)]" title={detail ?? "Load failed"}>! <span className="sr-only">Load failed</span></span>;
  return <span className="shrink-0 text-[11px] text-[var(--muted)]">not loaded</span>;
}
