"use client";

// The fx bar. Shows the selected cell's formula; click into it to edit that cell, as in Excel.
// Enter commits and moves down, Tab commits, Escape cancels.
import { useRef, useState } from "react";
import FormulaText from "@/components/FormulaText";
import type { GridCtl } from "@/components/Grid";

export default function FormulaBar({ text, draft, ctl, canEdit }: { text: string; draft: string | null; ctl: React.RefObject<GridCtl | null>; canEdit: boolean }) {
  const [focus, setFocus] = useState(false);
  const el = useRef<HTMLInputElement>(null);
  const value = draft ?? text;
  if (!canEdit && !focus) return <div className="flex-1 truncate px-3 font-mono text-[12px]" aria-label="Formula bar"><FormulaText text={value} /></div>;
  return (
    <input ref={el} value={value} aria-label="Formula bar" spellCheck={false} autoComplete="off" readOnly={!canEdit}
      onFocus={() => { setFocus(true); if (canEdit) ctl.current?.begin(); }}
      onChange={(e) => { if (!ctl.current?.editing()) ctl.current?.begin(); ctl.current?.setText(e.target.value); }}
      onKeyDown={(e) => {
        if (e.key === "Enter") { e.preventDefault(); ctl.current?.commit(true); el.current?.blur(); }
        else if (e.key === "Tab") { e.preventDefault(); ctl.current?.commit(false); el.current?.blur(); }
        else if (e.key === "Escape") { e.preventDefault(); ctl.current?.cancel(); el.current?.blur(); }
      }}
      onBlur={(e) => { setFocus(false); if (ctl.current?.editing() && !ctl.current.owns(e.relatedTarget as Element | null)) ctl.current.commit(false); }}
      className="h-full flex-1 bg-transparent px-3 font-mono text-[12px] outline-none focus:bg-[var(--hover)]" />
  );
}
