"use client";

import { useEffect, useState } from "react";
import { request } from "@/lib/http";

type Mover = { ticker: string; price: number | null; change_pct: number | null; cik: string | null };

// The day's most active names from Yahoo Finance (delayed), as a slow strip along the bottom.
// Hover or focus pauses it; with reduced motion it sits still. Clicking a name opens the company.
export default function MarketStrip({ onOpen }: { onOpen: (cik: string) => void }) {
  const [rows, setRows] = useState<Mover[] | null>(null);
  useEffect(() => {
    const load = () => request<{ movers: Mover[] }>("/v1/catalog/movers?kind=active").then((r) => setRows(r.movers.filter((m) => m.price !== null))).catch(() => setRows([]));
    load();
    const t = setInterval(load, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, []);
  if (rows === null) return <div className="h-7 border-t border-[var(--line)] bg-[var(--surface)]" />;
  if (!rows.length) return (
    <div className="flex h-7 items-center border-t border-[var(--line)] bg-[var(--surface)] px-3 text-[11.5px] text-[var(--muted)]">Market data is not available right now.</div>
  );
  const item = (m: Mover, k: string) => {
    const up = (m.change_pct ?? 0) >= 0;
    return (
      <button key={k} disabled={!m.cik} onClick={() => m.cik && onOpen(m.cik)} tabIndex={k.startsWith("b") ? -1 : 0}
        className="num flex shrink-0 items-baseline gap-1.5 px-3 text-[11.5px] hover:bg-[var(--hover)] disabled:cursor-default">
        <span className="font-semibold text-[var(--term-amber)]">{m.ticker}</span>
        <span className="text-[var(--ink-2)]">{m.price!.toFixed(2)}</span>
        <span className={up ? "text-[var(--pos)]" : "text-[var(--neg)]"}>{up ? "▲" : "▼"}{Math.abs((m.change_pct ?? 0) * 100).toFixed(2)}%</span>
      </button>
    );
  };
  return (
    <div className="flex h-7 shrink-0 items-stretch border-t border-[var(--line)] bg-[var(--surface)]" aria-label="Most active stocks, Yahoo Finance, delayed">
      <span className="flex shrink-0 items-center border-r border-[var(--line)] px-3 text-[11.5px] font-semibold text-[var(--ink-2)]">Most active</span>
      <div className="relative min-w-0 flex-1 overflow-hidden">
        <div className="tape flex h-full w-max items-center">
          {rows.map((m, i) => item(m, `a${i}`))}
          <span aria-hidden="true" className="contents">{rows.map((m, i) => item(m, `b${i}`))}</span>
        </div>
      </div>
      <span className="flex shrink-0 items-center border-l border-[var(--line)] px-3 text-[11px] text-[var(--muted)]">Yahoo Finance, delayed</span>
    </div>
  );
}
