"use client";

import { useState } from "react";

// Logos come from the company's own site icons via Icon Horse (no key). A letter tile stands in
// when there is no known website or no icon, so a missing logo never shows a broken image.
export default function Logo({ domain, ticker, size = 20 }: { domain?: string | null; ticker: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const box = { width: size, height: size };
  if (!domain || failed) {
    return (
      <span aria-hidden="true" style={{ ...box, fontSize: Math.round(size * 0.45) }}
        className="num grid shrink-0 place-items-center rounded-[4px] border border-[var(--line)] bg-[var(--bg)] font-semibold text-[var(--muted)]">
        {ticker.slice(0, 1)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`https://icon.horse/icon/${encodeURIComponent(domain)}?fallback=404`} alt="" aria-hidden="true" loading="lazy" decoding="async"
      referrerPolicy="no-referrer" onError={() => setFailed(true)} style={box}
      className="shrink-0 rounded-[4px] border border-[var(--line)] bg-white object-contain p-[2px]" />
  );
}
