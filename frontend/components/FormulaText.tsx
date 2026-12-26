import { REF_COLORS } from "@/components/Grid";
import { findRefs } from "@/lib/pointref";

// A formula with each reference in the colour of its outline on the grid, as in Excel.
export default function FormulaText({ text }: { text: string }) {
  const refs = findRefs(text);
  if (!refs.length) return <>{text}</>;
  const out: React.ReactNode[] = [];
  let i = 0;
  refs.forEach((r, k) => {
    if (r.at > i) out.push(text.slice(i, r.at));
    out.push(<span key={k} style={{ color: REF_COLORS[r.color] }} className="font-semibold">{text.slice(r.at, r.at + r.len)}</span>);
    i = r.at + r.len;
  });
  out.push(text.slice(i));
  return <>{out}</>;
}
