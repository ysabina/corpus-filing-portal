"use client";

import { useEffect, useState } from "react";

type Mode = "light" | "dark" | "system";
const KEY = "corpus.theme";

function apply(mode: Mode) {
  const dark = mode === "dark" || (mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

export default function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [mode, setMode] = useState<Mode | null>(null);
  useEffect(() => { setMode((new URLSearchParams(location.search).get("theme") as Mode) || (localStorage.getItem(KEY) as Mode) || "system"); }, []);
  useEffect(() => {
    if (!mode) return;
    apply(mode);
    if (mode !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const on = () => apply("system");
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [mode]);
  const pick = (m: Mode) => { setMode(m); localStorage.setItem(KEY, m); };
  const opts: { m: Mode; label: string; icon: React.ReactNode }[] = [
    { m: "light", label: "Light", icon: <><circle cx="10" cy="10" r="3.5" /><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4" /></> },
    { m: "system", label: "System", icon: <><rect x="3" y="4" width="14" height="10" rx="1.5" /><path d="M7 17h6" /></> },
    { m: "dark", label: "Dark", icon: <path d="M15.5 12.5A6.5 6.5 0 0 1 7.5 4.5a6.5 6.5 0 1 0 8 8z" /> },
  ];
  if (compact) {
    // one button in the narrow menu: always flips to the opposite of what is on screen
    const dark = typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";
    const target: Mode = dark ? "light" : "dark";
    const icon = opts.find((o) => o.m === (dark ? "dark" : "light"))!.icon;
    return (
      <button onClick={() => pick(target)} title={`Switch to ${target} theme`} aria-label={`Switch to ${target} theme`}
        className="flex h-9 w-full items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)]">
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icon}</svg>
      </button>
    );
  }
  return (
    <div role="radiogroup" aria-label="Colour theme" className="flex border-b border-[var(--line)]">
      {opts.map((o) => (
        <button key={o.m} role="radio" aria-checked={mode === o.m} title={o.label} onClick={() => pick(o.m)}
          className={`flex flex-1 items-center justify-center py-2 ${mode === o.m ? "text-[var(--accent)] sel-line" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>
          <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{o.icon}</svg>
        </button>
      ))}
    </div>
  );
}
