"use client";

// Mock trading terminal for training. Screens come from stored official snapshots (or FICTIONAL data, labelled);
// ticket risk is priced on the server. Not Bloomberg: mnemonics only follow familiar habits.
import { useEffect, useMemo, useRef, useState } from "react";
import { dapi, loadBlotter, saveBlotter, type Priced, type Screens, type TradeRes } from "@/lib/desk";

const SCREENS = [["GC", "Treasury curve"], ["FXC", "FX cross matrix"], ["CRK", "Oil board and crack"], ["CLC", "WTI futures curve"],
  ["TKT", "Trade ticket"], ["BLTR", "Blotter and net risk"], ["HELP", "Commands"]] as const;
type Scr = (typeof SCREENS)[number][0];
const A = "#ffa028", C = "#5cc8ff", P = "#3ddc84", N = "#ff5f57", D = "#8b8b8b";
const f = (v: number, d = 2) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

export default function Terminal({ blotterKey, task, defaultSymbol, initial = "GC", onSubmit }: {
  blotterKey: string; task?: string; defaultSymbol?: string; initial?: Scr; onSubmit?: (t: Priced[]) => Promise<TradeRes>;
}) {
  const [data, setData] = useState<Screens | null>(null);
  const [err, setErr] = useState("");
  const [scr, setScr] = useState<Scr>(initial);
  const [cmd, setCmd] = useState("");
  const [msg, setMsg] = useState("");
  const [info, setInfo] = useState(false);
  const [blotter, setBlotter] = useState<Priced[]>([]);
  const [sym, setSym] = useState(defaultSymbol ?? "UST2Y");
  const [side, setSide] = useState<"buy" | "sell">("sell");
  const [qty, setQty] = useState("");
  const [quote, setQuote] = useState<Priced | null>(null);
  const [res, setRes] = useState<TradeRes | null>(null);
  const cmdRef = useRef<HTMLInputElement>(null);
  useEffect(() => { dapi.screens().then(setData).catch((e) => setErr(e.message)); setBlotter(loadBlotter(blotterKey)); }, [blotterKey]);
  const book = (b: Priced[]) => { setBlotter(b); saveBlotter(blotterKey, b); setRes(null); };

  const run = (raw: string) => {
    const parts = raw.trim().toUpperCase().replace(/<GO>|GO$/g, "").trim().split(/\s+/);
    const k = parts[0] as Scr;
    if (!k) return;
    if (SCREENS.some(([s]) => s === k)) {
      setScr(k); setMsg("");
      if (k === "TKT" && parts[1] && data?.instruments[parts[1]]) setSym(parts[1]);
      if (k === "TKT" && (parts[2] === "B" || parts[2] === "S")) setSide(parts[2] === "B" ? "buy" : "sell");
      if (k === "TKT" && parts[3] && !isNaN(+parts[3])) setQty(parts[3]);
    } else { setInfo(false); setMsg(`Unknown command ${k}. Type HELP.`); }
    setCmd("");
  };
  const price = async () => {
    const q = parseFloat(qty.replace(/,/g, ""));
    if (!(q > 0)) { setInfo(false); setMsg("Enter a positive quantity."); return; }
    try { setQuote(await dapi.price(sym, side, q)); setMsg(""); } catch (e) { setInfo(false); setMsg((e as Error).message); }
  };
  const net = useMemo(() => {
    const out: Record<string, number> = {};
    for (const b of blotter) for (const [k, v] of Object.entries(b.risk)) if (/DV01|Delta|Exposure|Notional/.test(k)) {
      const key = `${b.symbol} ${k}`; out[key] = (out[key] ?? 0) + v; // VaR is not additive, so it is left out
    }
    return out;
  }, [blotter]);

  return (
    <div className="flex h-full min-h-[420px] flex-col bg-[#0b0b0b] font-mono text-[12px] leading-[1.45] text-[#e6e6e6]" onClick={(e) => { if ((e.target as HTMLElement).tagName === "DIV") cmdRef.current?.focus(); }}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[#262626] px-3 py-1.5" style={{ color: A }}>
        <span className="font-bold">CORPUS DESK</span>
        <span style={{ color: D }}>mock terminal, not Bloomberg</span>
        <span className="ml-auto flex flex-wrap gap-1">
          {SCREENS.filter(([s]) => s !== "HELP").map(([s, l]) => (
            <button key={s} title={l} onClick={() => setScr(s)} className={`rounded px-1.5 ${scr === s ? "bg-[#ffa028] text-black" : "hover:bg-[#1d1d1d]"}`}>{s}</button>
          ))}
        </span>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); run(cmd); }} className="flex items-center gap-2 border-b border-[#262626] px-3 py-1">
        <span style={{ color: A }}>&gt;</span>
        <label htmlFor={`cmd-${blotterKey}`} className="sr-only">Terminal command</label>
        <input id={`cmd-${blotterKey}`} ref={cmdRef} value={cmd} onChange={(e) => setCmd(e.target.value)} placeholder="GC, FXC, CRK, CLC, TKT UST2Y S 41.6, BLTR, HELP"
          className="h-6 flex-1 bg-transparent uppercase text-[#ffd23f] placeholder:normal-case placeholder:text-[#5a5a5a] focus:outline-none" spellCheck={false} autoComplete="off" />
        <span style={{ color: D }}>Enter</span>
      </form>
      {msg && <div className="px-3 py-1" style={{ color: info ? P : N }}>{msg}</div>}
      {task && <div className="border-b border-[#262626] px-3 py-1.5" style={{ color: C }}>TASK  {task}</div>}
      <div className="min-h-0 flex-1 overflow-auto px-3 py-2">
        {err && <p style={{ color: N }}>Terminal data did not load: {err}</p>}
        {!data && !err && <p style={{ color: D }}>Loading screens.</p>}
        {data && scr === "GC" && (
          <Screen title={data.GC.title} src={data.GC.source}>
            <table className="w-full"><thead><tr style={{ color: A }}><th className="text-left">Tenor</th><th className="text-right">{data.GC.asof[0]}</th><th className="text-right">{data.GC.asof[1]}</th><th className="text-right">Chg bp</th></tr></thead>
              <tbody>{data.GC.tenors.map((t, i) => { const ch = Math.round((data.GC.z[i] - data.GC.a[i]) * 100); return (
                <tr key={t}><td>{t}</td><td className="text-right">{f(data.GC.a[i])}</td><td className="text-right">{f(data.GC.z[i])}</td><td className="text-right" style={{ color: ch > 0 ? N : ch < 0 ? P : D }}>{ch > 0 ? "+" : ""}{ch}</td></tr>); })}</tbody></table>
            <Spark xs={data.GC.tenors} ys={[data.GC.a, data.GC.z]} />
            <p className="mt-1" style={{ color: D }}>Yields rising is red: long bonds lose.</p>
          </Screen>
        )}
        {data && scr === "FXC" && (
          <Screen title={`${data.FXC.title}, ${data.FXC.asof}`} src={data.FXC.source}>
            <table className="w-full"><thead><tr style={{ color: A }}><th />{data.FXC.ccys.map((c) => <th key={c} className="text-right">{c}</th>)}</tr></thead>
              <tbody>{data.FXC.ccys.map((b, i) => (<tr key={b}><td style={{ color: A }}>{b}</td>{data.FXC.matrix[i].map((v, j) => <td key={j} className="text-right" style={{ color: i === j ? D : undefined }}>{i === j ? "-" : v >= 100 ? f(v, 2) : f(v, 4)}</td>)}</tr>))}</tbody></table>
            <p className="mt-2" style={{ color: A }}>Change since {data.FXC.prev}</p>
            <div className="grid grid-cols-2 gap-x-4">{Object.entries(data.FXC.chg).map(([p, v]) => <div key={p} className="flex justify-between"><span>{p}</span><span style={{ color: v > 0 ? P : v < 0 ? N : D }}>{v > 0 ? "+" : ""}{f(v)}%</span></div>)}</div>
          </Screen>
        )}
        {data && scr === "CRK" && (
          <Screen title={data.CRK.title} src={data.CRK.source}>
            <table className="w-full"><thead><tr style={{ color: A }}><th className="text-left">Date</th><th className="text-right">WTI</th><th className="text-right">Brent</th><th className="text-right">Gas</th><th className="text-right">ULSD</th><th className="text-right">3:2:1</th></tr></thead>
              <tbody>{data.CRK.rows.map((r) => <tr key={r.day}><td>{r.day.slice(5)}</td><td className="text-right">{f(r.wti)}</td><td className="text-right">{f(r.brent)}</td><td className="text-right">{f(r.gas)}</td><td className="text-right">{f(r.ulsd)}</td><td className="text-right" style={{ color: "#ffd23f" }}>{f(r.crack)}</td></tr>)}</tbody></table>
            <p className="mt-1" style={{ color: D }}>Products converted at 42 gallons a barrel.</p>
          </Screen>
        )}
        {data && scr === "CLC" && (
          <Screen title={`${data.CLC.title}, ${data.CLC.asof}`} src={data.CLC.source}>
            {data.CLC.contracts.map((c, i) => <div key={c} className="flex justify-between"><span>{c}</span><span>{f(data.CLC.values[i])}</span></div>)}
            <Spark xs={data.CLC.contracts} ys={[data.CLC.values]} />
            <p className="mt-1" style={{ color: D }}>{data.CLC.note}</p>
          </Screen>
        )}
        {data && scr === "TKT" && (
          <div>
            <p className="mb-2 font-bold" style={{ color: A }}>TRADE TICKET</p>
            <div className="grid grid-cols-[6rem_1fr] items-center gap-y-1.5">
              <label htmlFor={`sym-${blotterKey}`} style={{ color: D }}>Instrument</label>
              <select id={`sym-${blotterKey}`} value={sym} onChange={(e) => { setSym(e.target.value); setQuote(null); }} className="h-6 bg-[#161616] px-1 text-[#e6e6e6]">
                {Object.entries(data.instruments).map(([k, v]) => <option key={k} value={k}>{k}  {v.name}</option>)}
              </select>
              <span style={{ color: D }}>Mark</span><span>{f(data.instruments[sym]?.mark ?? 0)} {data.instruments[sym]?.mark_unit} <span style={{ color: D }}>{data.instruments[sym]?.source} {data.instruments[sym]?.asof}</span></span>
              <span style={{ color: D }}>Side</span>
              <span className="flex gap-1">{(["buy", "sell"] as const).map((s) => <button key={s} type="button" onClick={() => { setSide(s); setQuote(null); }} aria-pressed={side === s}
                className="rounded px-2" style={side === s ? { background: s === "buy" ? P : N, color: "#000" } : { border: "1px solid #333" }}>{s.toUpperCase()}</button>)}</span>
              <label htmlFor={`qty-${blotterKey}`} style={{ color: D }}>Quantity</label>
              <span className="flex items-center gap-2"><input id={`qty-${blotterKey}`} inputMode="decimal" value={qty} onChange={(e) => { setQty(e.target.value); setQuote(null); }} onKeyDown={(e) => { if (e.key === "Enter") void price(); }}
                className="h-6 w-32 bg-[#161616] px-1 text-right text-[#ffd23f] focus:outline focus:outline-1 focus:outline-[#ffa028]" /> <span style={{ color: D }}>{data.instruments[sym]?.unit}</span></span>
            </div>
            <div className="mt-2 flex gap-2">
              <button onClick={price} className="rounded border border-[#ffa028] px-2" style={{ color: A }}>PRICE RISK</button>
              <button disabled={!quote} onClick={() => { if (quote) { book([...blotter, quote]); setQuote(null); setQty(""); setInfo(true); setMsg(`Booked ${quote.side} ${f(quote.qty, 2)} ${quote.symbol}.`); } }}
                className="rounded px-2 text-black disabled:opacity-40" style={{ background: A }}>BOOK</button>
            </div>
            {quote && <div className="mt-2 border-t border-[#262626] pt-2">{Object.entries(quote.risk).map(([k, v]) => <div key={k} className="flex justify-between"><span style={{ color: D }}>{k}</span><span style={{ color: v < 0 ? N : P }}>{f(v, Math.abs(v) < 1 ? 4 : 0)}</span></div>)}<p style={{ color: D }}>{quote.note}</p></div>}
          </div>
        )}
        {data && scr === "BLTR" && (
          <div>
            <p className="mb-2 font-bold" style={{ color: A }}>BLOTTER</p>
            {blotter.length === 0 && <p style={{ color: D }}>No trades yet. Use TKT to book one.</p>}
            {blotter.map((b, i) => (
              <div key={i} className="flex items-center gap-2 border-b border-[#1d1d1d] py-0.5">
                <span className="w-9" style={{ color: b.side === "buy" ? P : N }}>{b.side === "buy" ? "BUY" : "SELL"}</span>
                <span className="w-16">{b.symbol}</span><span className="flex-1 text-right">{f(b.qty, 2)} {b.unit}</span>
                <button onClick={() => book(blotter.filter((_, j) => j !== i))} aria-label={`Cancel trade ${i + 1}`} style={{ color: D }} className="hover:text-[#ff5f57]">CXL</button>
              </div>
            ))}
            {blotter.length > 0 && <div className="mt-2"><p style={{ color: A }}>NET RISK</p>{Object.entries(net).map(([k, v]) => <div key={k} className="flex justify-between"><span style={{ color: D }}>{k}</span><span style={{ color: v < 0 ? N : P }}>{f(v, 0)}</span></div>)}</div>}
            {onSubmit && <button disabled={!blotter.length} onClick={async () => { try { setRes(await onSubmit(blotter)); } catch (e) { setMsg((e as Error).message); } }}
              className="mt-3 rounded px-2 text-black disabled:opacity-40" style={{ background: C }}>SEND TO DESK HEAD</button>}
            {res && <p className="mt-2" style={{ color: res.correct ? P : N }}>{res.correct ? `Accepted. ${res.why}` : `Rejected. Net ${f(res.net, 2)}. ${res.hint}`}</p>}
          </div>
        )}
        {scr === "HELP" && <div>{SCREENS.map(([s, l]) => <div key={s}><span style={{ color: A }} className="inline-block w-12">{s}</span>{l}</div>)}
          <p className="mt-2" style={{ color: D }}>TKT SYMBOL B|S QTY prefills a ticket, for example TKT UST2Y S 41.6.</p></div>}
      </div>
      {data && <div className="border-t border-[#262626] px-3 py-1" style={{ color: D }}>{data.notice}</div>}
    </div>
  );
}

function Screen({ title, src, children }: { title: string; src: { name: string; url: string }; children: React.ReactNode }) {
  return (<div><div className="mb-1 flex justify-between gap-2"><span className="font-bold" style={{ color: A }}>{title.toUpperCase()}</span>
    {src.url ? <a href={src.url} target="_blank" rel="noopener noreferrer" className="truncate underline" style={{ color: D }}>{src.name}</a> : <span style={{ color: D }}>{src.name}</span>}</div>{children}</div>);
}

function Spark({ xs, ys }: { xs: string[]; ys: number[][] }) {
  const all = ys.flat(), lo = Math.min(...all), hi = Math.max(...all), w = 300, h = 70;
  const pt = (v: number, i: number) => `${(i / Math.max(1, xs.length - 1)) * w},${h - ((v - lo) / (hi - lo || 1)) * (h - 6) - 3}`;
  return (<svg viewBox={`0 0 ${w} ${h}`} className="mt-2 h-[70px] w-full" aria-hidden="true">
    {ys.map((s, k) => <polyline key={k} fill="none" stroke={k === ys.length - 1 ? A : D} strokeWidth="1.5" points={s.map(pt).join(" ")} />)}</svg>);
}
