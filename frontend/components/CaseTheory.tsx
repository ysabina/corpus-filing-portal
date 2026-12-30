"use client";

// Background theory for a case's final call: the theory of every concept the case's worksheets use,
// in collapsible sections. Read-only here; the recall gate lives in each worksheet's analysis panel.
import { useEffect, useState } from "react";
import { rapi, type Reasoning } from "@/lib/reasoning";

export default function CaseTheory({ steps }: { steps: string[] }) {
  const [items, setItems] = useState<Reasoning[]>([]);
  useEffect(() => {
    let live = true;
    Promise.all(steps.map((p) => rapi.get(p).catch(() => null))).then((rs) => {
      const seen = new Set<string>();
      const out = rs.filter((r): r is Reasoning => !!r?.theory && !seen.has(r.concept) && !!seen.add(r.concept));
      if (live) setItems(out);
    });
    return () => { live = false; };
  }, [steps.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!items.length) return null;
  return (
    <details className="group mb-5 rounded-md border border-[var(--line)] px-3 py-2">
      <summary className="cursor-pointer list-none text-[13.5px] font-semibold"><span className="mr-1.5 inline-block text-[var(--muted)] transition-transform group-open:rotate-90">›</span>Theory behind this call</summary>
      <div className="mt-2 space-y-2">
        {items.map((r) => { const t = r.theory!; return (
          <details key={r.concept} className="group/c rounded-md border border-[var(--line)] px-3 py-2">
            <summary className="cursor-pointer list-none text-[13px] font-semibold"><span className="mr-1.5 inline-block text-[var(--muted)] transition-transform group-open/c:rotate-90">›</span>{r.skill_label.split(":")[0]} · {r.tests}</summary>
            <div className="mt-2 space-y-2 text-[13px] leading-relaxed text-[var(--ink-2)]">
              {t.idea.map((x, i) => <p key={i}>{x}</p>)}
              <p className="font-semibold text-[var(--ink)]">Where the formula comes from</p>
              <ol className="space-y-1">{t.build.map((x, i) => <li key={i} className="flex gap-2"><span className="num text-[var(--muted)]">{i + 1}</span><span>{x}</span></li>)}</ol>
              <p className="font-semibold text-[var(--ink)]">Worked example</p>
              <p>{t.example.setup}</p>
              <table className="w-full text-[12.5px]"><tbody>{t.example.steps.map((s, i) => <tr key={i} className="border-t border-[var(--line)]"><td className="py-0.5 pr-2">{s.label}</td><td className="num py-0.5 text-right">{s.value}</td></tr>)}</tbody></table>
              <p>{t.example.close}</p>
              <p className="font-semibold text-[var(--ink)]">Common mistakes</p>
              <ul className="list-disc space-y-1 pl-4">{t.pitfalls.map((x, i) => <li key={i}>{x}</li>)}</ul>
            </div>
          </details>
        ); })}
      </div>
    </details>
  );
}
