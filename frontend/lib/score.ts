// Analysis score across companies.
//   score = sum over solved (problem, company) pairs of the problem's level (L1 = 1 ... L4 = 4)
// Only problems solved on that company count. Completions carried over from another company
// open the tree but do not add to the score, so the score always reflects work you did.
import { LEVEL, type Progress } from "@/lib/problems";

export type TreeSpec = { branches: { id: string; title: string; question: string }[]; nodes: { id: string; title: string; branch: string; difficulty: "Easy" | "Medium" | "Hard" | "Expert" }[] };
export type CompanyScore = { key: string; cik: string | null; label: string; solved: number; score: number; max: number; branches: Record<string, number> };
export type Summary = { companies: CompanyScore[]; solved: number; score: number; maxPerCompany: number; branches: { id: string; title: string; solved: number; possible: number }[] };

export const splitKey = (k: string) => { const [id, cik] = k.split("@"); return { id, cik: cik ?? null }; };

export function summarise(prog: Record<string, Progress>, spec: TreeSpec): Summary {
  const node = new Map(spec.nodes.map((n) => [n.id, n]));
  const maxPerCompany = spec.nodes.reduce((a, n) => a + LEVEL[n.difficulty], 0);
  const by = new Map<string, CompanyScore>();
  for (const [k, p] of Object.entries(prog)) {
    if (!p?.solved) continue;
    const { id, cik } = splitKey(k);
    const n = node.get(id);
    if (!n) continue; // guided-only problems outside the tree
    // guided problems carry no cik, so group them by the company they ran on
    const key = cik ?? `guided:${p.ticker ?? p.company ?? "?"}`;
    const c = by.get(key) ?? { key, cik, label: p.ticker ?? p.company ?? "Guided", solved: 0, score: 0, max: maxPerCompany, branches: {} };
    c.solved += 1; c.score += LEVEL[n.difficulty]; c.branches[n.branch] = (c.branches[n.branch] ?? 0) + 1;
    if (p.ticker) c.label = p.ticker;
    by.set(key, c);
  }
  const companies = [...by.values()].sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
  const branches = spec.branches.map((b) => {
    const size = spec.nodes.filter((n) => n.branch === b.id).length;
    return { id: b.id, title: b.title, solved: companies.reduce((a, c) => a + (c.branches[b.id] ?? 0), 0), possible: size * companies.length };
  });
  return { companies, solved: companies.reduce((a, c) => a + c.solved, 0), score: companies.reduce((a, c) => a + c.score, 0), maxPerCompany, branches };
}

// where else a problem was solved, for carrying completions into another company's tree
export function solvedElsewhere(prog: Record<string, Progress>, id: string, cik: string): string | null {
  for (const [k, p] of Object.entries(prog)) {
    if (!p?.solved) continue;
    const s = splitKey(k);
    if (s.id === id && s.cik !== cik) return p.ticker ?? p.company ?? "another company";
  }
  return null;
}
