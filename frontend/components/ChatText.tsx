"use client";

// Safe rendering of chat replies: a small markdown subset (paragraphs, **bold**, `code`,
// numbered and bulleted lists) built as React nodes. Never injects HTML.
import { Fragment, type ReactNode } from "react";
import ChatChart from "@/components/ChatChart";
import type { Sheet } from "@/lib/sheets";

// a line that is mostly a formula: has = or ^ and few ordinary words
const isFormula = (s: string) => /[=^]/.test(s) && (s.match(/[A-Za-z]{4,}/g) ?? []).filter((w) => !/^[A-Z]+\d*$/.test(w)).length <= 1;

function inline(s: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const t = m[0];
    out.push(t.startsWith("**")
      ? <strong key={`${key}b${k++}`} className="font-semibold">{t.slice(2, -2)}</strong>
      : <code key={`${key}c${k++}`} className="rounded bg-[var(--hover)] px-1 font-mono text-[0.92em]">{t.slice(1, -1)}</code>);
    last = m.index + t.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

const Formula = ({ s }: { s: string }) => <div className="my-1 overflow-x-auto rounded bg-[var(--hover)] px-2 py-1 font-mono text-[12.5px] leading-relaxed">{s.replace(/^`|`$/g, "")}</div>;

export default function ChatText({ text, sheet = null }: { text: string; sheet?: Sheet | null }) {
  const blocks: ReactNode[] = [];
  const lines = text.replace(/\r/g, "").split("\n");
  let list: { kind: "ol" | "ul"; items: string[][] } | null = null;
  let para: string[] = [];
  const flushPara = () => { if (para.length) { blocks.push(<p key={`p${blocks.length}`} className="leading-relaxed">{para.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l, `p${blocks.length}-${i}`)}</Fragment>)}</p>); para = []; } };
  const flushList = () => {
    if (!list) return;
    const L = list; const Tag = L.kind;
    blocks.push(<Tag key={`l${blocks.length}`} className={`${L.kind === "ol" ? "list-decimal" : "list-disc"} space-y-1 pl-5 leading-relaxed`}>
      {L.items.map((it, i) => <li key={i}>{it.map((l, j) => isFormula(l) || /^`.*`$/.test(l) ? <Formula key={j} s={l} /> : <Fragment key={j}>{j > 0 && !(isFormula(it[j - 1]) || /^`.*`$/.test(it[j - 1])) && <br />}{inline(l, `li${i}-${j}`)}</Fragment>)}</li>)}
    </Tag>);
    list = null;
  };
  let fence: string[] | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    // ```chart { json } ``` draws a graph from sheet rows or a formula; the numbers come from code
    if (fence) { if (line.startsWith("```")) { flushPara(); flushList(); blocks.push(<ChatChart key={`g${blocks.length}`} spec={fence.join("\n")} sheet={sheet} />); fence = null; } else fence.push(raw); continue; }
    if (/^```\s*(chart|graph|plot)\s*$/i.test(line)) { fence = []; continue; }
    if (/^```/.test(line)) continue;
    const ol = line.match(/^\d+[.)]\s+(.*)$/), ul = line.match(/^[-*•]\s+(.*)$/);
    if (!line) { flushPara(); flushList(); continue; }
    if (ol || ul) {
      flushPara();
      const kind = ol ? "ol" : "ul";
      if (list && list.kind !== kind) flushList();
      if (!list) list = { kind, items: [] };
      list.items.push([(ol ?? ul)![1]]);
      continue;
    }
    if (list) { list.items[list.items.length - 1].push(line); continue; } // continuation of the last step
    if (/^`[^`]+`$/.test(line) || isFormula(line)) { flushPara(); blocks.push(<Formula key={`f${blocks.length}`} s={line} />); continue; }
    para.push(line.replace(/^#+\s*/, ""));
  }
  // a reply cut off before the closing ``` still draws if its JSON is complete
  if (fence) { flushPara(); flushList(); const t = fence.join("\n"); let ok = true; try { JSON.parse(t); } catch { ok = false; } if (ok) blocks.push(<ChatChart key={`g${blocks.length}`} spec={t} sheet={sheet} />); }
  flushPara(); flushList();
  return <div className="space-y-2">{blocks}</div>;
}
