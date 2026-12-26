"use client";

import katex from "katex";
import { useMemo } from "react";

/** Renders a reference formula with KaTeX, falling back to the plain-text form. Input comes from our own API, never from users or filings. */
export default function Tex({ tex, plain, display = false, className = "" }: { tex?: string | null; plain: string; display?: boolean; className?: string }) {
  const html = useMemo(() => {
    if (!tex) return null;
    try { return katex.renderToString(tex, { displayMode: display, throwOnError: true, output: "html", trust: false, strict: "ignore" }); }
    catch { return null; }
  }, [tex, display]);
  if (!html) return <span className={`font-mono ${className}`}>{plain}</span>;
  return <span className={`tex ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
