// Account sync for personal settings. Each field is stored locally with the time it last changed;
// a sync sends every field with its time, and the server keeps the newer value (or the higher
// score, for score maps). The merged result is written back here.
import { request } from "./http";

type Field = { key: string; json: boolean };
const FIELDS: Record<string, Field> = {
  name: { key: "corpus.me.name", json: false },
  career: { key: "corpus.me.career", json: false },
  todos: { key: "corpus.me.todos", json: true },
  custom: { key: "corpus.custom.v1", json: true },
  sims: { key: "corpus.sims.v1", json: true },
  interviews: { key: "corpus.interviews.v1", json: true },
  xp: { key: "corpus.me.xp", json: true },
  episodes: { key: "corpus.episodes.v1", json: true },
  drills: { key: "corpus.drills.v1", json: true },
};
const AT = "corpus.me.at";
export const SYNC_EVENT = "corpus:me";

const ats = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(AT) ?? "{}"); } catch { return {}; } };
export function stamp(field: string) {
  const a = ats(); a[field] = new Date().toISOString(); localStorage.setItem(AT, JSON.stringify(a));
  window.dispatchEvent(new Event(SYNC_EVENT));
}

function read(f: Field): unknown {
  const raw = localStorage.getItem(f.key);
  if (raw === null) return undefined;
  if (!f.json) return raw;
  try { return JSON.parse(raw); } catch { return undefined; }
}

export type SyncStatus = { at: string | null; ok: boolean };
let last: SyncStatus = { at: null, ok: true };
export const syncStatus = () => last;

export async function syncState(): Promise<boolean> {
  const a = ats();
  const fields: Record<string, { v: unknown; at: string }> = {};
  for (const [name, f] of Object.entries(FIELDS)) {
    const v = read(f);
    if (v !== undefined && a[name]) fields[name] = { v, at: a[name] };
  }
  try {
    const r = await request<{ fields: Record<string, { v: unknown; at: string }> }>("/v1/me/state", { method: "POST", body: JSON.stringify({ fields }) });
    const next = { ...a };
    let changed = false;
    for (const [name, item] of Object.entries(r.fields)) {
      const f = FIELDS[name]; if (!f) continue;
      const cur = localStorage.getItem(f.key);
      const val = f.json ? JSON.stringify(item.v) : String(item.v ?? "");
      if (cur !== val) { localStorage.setItem(f.key, val); changed = true; }
      next[name] = item.at;
    }
    localStorage.setItem(AT, JSON.stringify(next));
    last = { at: new Date().toISOString(), ok: true };
    if (changed) window.dispatchEvent(new Event("corpus:synced"));
    return true;
  } catch {
    last = { at: last.at, ok: false };
    return false;
  }
}
