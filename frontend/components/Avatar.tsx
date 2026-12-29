"use client";

// One character per career. The outfit grows with rank: lanyard as an intern, shirt and collar as an
// analyst, a blazer as associate, a suit from VP, lapel pin as director and a gold pin as MD.

import type { Character } from "@/lib/careers";
import { RANKS } from "@/lib/rank";

const SKIN = ["#f6d7c3", "#e9bb98", "#c98e66", "#9a6644", "#6e4630"];
const HAIR = ["#2b211c", "#4a3226", "#7a4f2c", "#1d1d24", "#a8743f"];
const KIND: Record<string, { bg: string; suit: string }> = {
  trader: { bg: "#d8ecea", suit: "#2f5d73" }, banker: { bg: "#dbe6f2", suit: "#22385a" }, analyst: { bg: "#e2f0e8", suit: "#3c6b62" },
  advisor: { bg: "#e6e8f3", suit: "#45507a" }, investor: { bg: "#e9eee4", suit: "#3d4e3a" }, engineer: { bg: "#f1ead9", suit: "#5a6b4a" },
  corporate: { bg: "#e3eef1", suit: "#3f6a7a" },
};
const SHIRT = ["#9fd1c9", "#ffffff", "#eef4f8", "#ffffff", "#f4f7fb", "#ffffff"];

export default function Avatar({ ch, rank, size = 64, locked = false, title }: { ch: Character; rank: number; size?: number; locked?: boolean; title?: string }) {
  const k = KIND[ch.kind] ?? KIND.analyst;
  const skin = SKIN[ch.skin % SKIN.length], hair = HAIR[(ch.skin + ch.hair.length) % HAIR.length];
  const r = Math.max(0, Math.min(5, rank));
  const suit = r >= 3 ? k.suit : r === 2 ? "#6f8f9a" : null;
  return (
    <svg viewBox="0 0 64 72" width={size} height={size * 1.125} role="img" aria-label={title ?? `${RANKS[r][1]} character`}
      style={{ filter: locked ? "grayscale(1) opacity(.45)" : undefined }} className="shrink-0">
      <circle cx="32" cy="34" r="31" fill={k.bg} />
      {/* body */}
      <path d="M8 72 C8 52 18 46 32 46 C46 46 56 52 56 72 Z" fill={SHIRT[r]} stroke="#1f2d33" strokeWidth="1.2" />
      {suit && <>
        <path d="M8 72 C8 53 17 47 26 46 L32 60 L32 72 Z" fill={suit} stroke="#1f2d33" strokeWidth="1.2" />
        <path d="M56 72 C56 53 47 47 38 46 L32 60 L32 72 Z" fill={suit} stroke="#1f2d33" strokeWidth="1.2" />
      </>}
      {r >= 1 && <path d="M26 46 L32 53 L38 46" fill="none" stroke="#1f2d33" strokeWidth="1.2" />}
      {(ch.accent === "tie" || r >= 3) && r >= 1 && <path d="M32 52 L29.5 55 L32 66 L34.5 55 Z" fill={r >= 5 ? "#b3412d" : "#2f7f88"} />}
      {r === 0 && <><path d="M24 46 L32 60 L40 46" fill="none" stroke="#2f7f88" strokeWidth="1.6" /><rect x="28.5" y="59" width="7" height="9" rx="1.2" fill="#fff" stroke="#1f2d33" strokeWidth="1" /><path d="M30 62 h4" stroke="#2f7f88" strokeWidth="1" /></>}
      {r >= 3 && <path d="M43 56 l4 -1 l0 3 z" fill="#ffffff" />}
      {r >= 4 && <circle cx="22" cy="57" r="1.6" fill={r >= 5 ? "#d8a531" : "#c7d3d8"} />}
      {r >= 5 && <circle cx="22" cy="57" r="2.6" fill="none" stroke="#d8a531" strokeWidth=".8" />}
      {ch.accent === "vest" && r < 3 && <path d="M20 50 L32 64 L44 50 L44 72 L20 72 Z" fill="#7d8f73" opacity=".9" />}
      {ch.accent === "lanyard" && r > 0 && <path d="M26 47 L32 58 L38 47" fill="none" stroke="#d8a531" strokeWidth="1.4" />}
      {ch.accent === "folder" && <rect x="40" y="58" width="12" height="9" rx="1" fill="#d8a531" stroke="#1f2d33" strokeWidth="1" transform="rotate(-8 46 62)" />}
      {/* neck and head */}
      <rect x="28" y="38" width="8" height="9" rx="3" fill={skin} />
      <ellipse cx="32" cy="28" rx="11" ry="12.5" fill={skin} stroke="#1f2d33" strokeWidth="1.2" />
      <Hair style={ch.hair} c={hair} />
      <circle cx="28" cy="29" r="1.2" fill="#1f2d33" /><circle cx="36" cy="29" r="1.2" fill="#1f2d33" />
      <path d={r >= 2 ? "M28.5 34 Q32 36.5 35.5 34" : "M29 34 Q32 35.6 35 34"} fill="none" stroke="#1f2d33" strokeWidth="1.1" strokeLinecap="round" />
      <circle cx="25.5" cy="32" r="1.6" fill="#e48b7a" opacity=".35" /><circle cx="38.5" cy="32" r="1.6" fill="#e48b7a" opacity=".35" />
      {ch.accent === "glasses" && <g fill="none" stroke="#1f2d33" strokeWidth="1"><circle cx="28" cy="29" r="3" /><circle cx="36" cy="29" r="3" /><path d="M31 29 h2" /></g>}
      {ch.accent === "headset" && <g fill="none" stroke="#1f2d33" strokeWidth="1.6"><path d="M20 28 C20 12 44 12 44 28" /><rect x="18" y="25" width="4" height="7" rx="1.5" fill="#2f5d73" /><path d="M21 31 Q23 37 29 36" strokeWidth="1" /></g>}
      {ch.accent === "hardhat" && <path d="M19 22 C19 10 45 10 45 22 L47 23 L17 23 Z" fill="#e4b23c" stroke="#1f2d33" strokeWidth="1.1" />}
    </svg>
  );
}

function Hair({ style, c }: { style: string; c: string }) {
  switch (style) {
    case "bun": return <><circle cx="32" cy="13" r="5" fill={c} /><path d="M21 27 C20 15 44 15 43 27 C40 20 25 20 21 27 Z" fill={c} /></>;
    case "long": return <path d="M20 40 C17 22 22 14 32 14 C42 14 47 22 44 40 L41 40 C42 28 40 21 32 21 C24 21 22 28 23 40 Z" fill={c} />;
    case "curly": return <g fill={c}>{[22, 26, 30, 34, 38, 42].map((x, i) => <circle key={x} cx={x} cy={i % 2 ? 17 : 19} r="4.2" />)}</g>;
    case "side": return <path d="M21 26 C20 15 30 13 37 15 C42 16 44 21 43 26 C39 19 30 22 24 20 Z" fill={c} />;
    default: return <path d="M21 25 C21 15 43 15 43 25 C38 20 26 20 21 25 Z" fill={c} />;
  }
}

export function RankStrip({ ch, rank, at }: { ch: Character; rank: number; at?: number[] }) {
  return (
    <ol className="flex flex-wrap items-end gap-3" aria-label="Your character at each rank">
      {RANKS.map(([xp, label], i) => (
        <li key={label} className="flex flex-col items-center gap-1">
          <span className={i === rank ? "av-now" : ""}><Avatar ch={ch} rank={i} size={i === rank ? 52 : 40} locked={i > rank} title={`${label}${i > rank ? `, unlocks at ${at?.[i] ?? xp} career XP` : ""}`} /></span>
          <span className={`text-[11px] ${i === rank ? "font-semibold text-[var(--ink)]" : "text-[var(--muted)]"}`}>{label === "Managing director" ? "MD" : label === "Vice president" ? "VP" : label}</span>
        </li>
      ))}
    </ol>
  );
}
