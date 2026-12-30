// Episodes: a season per career. Progress, choices, boss standing and traits are kept per career in
// this browser and synced with the account (field "episodes").
import type { Character } from "./careers";
import { cachedGet } from "./http";
import { stamp } from "./sync";

export type Cast = { id: string; name: string; role: string; look: Character; art?: string; bio?: { about: string; cares: string; style: string; strength: string } };
export type Option = { label: string; boss: number; traits: Record<string, number>; reply: string };
export type Beat = { who: string; text: string } | { choice: { prompt: string; options: Option[] } };
export type RealEvent = { label: string; date: string; facts: string[]; sources: { name: string; url: string }[] };
export type Episode = { id: string; n: number; title: string; tagline: string; image: string; cover?: string; credit?: string; cast: Cast[]; event: RealEvent | null; beats: Beat[];
  task: { kind: "case" | "problem"; id: string; brief: string } };
export type Season = { career: string; episodes: Episode[]; traits: string[]; notice: string };

export const eapi = { season: (career: string) => cachedGet<Season>(`/v1/careers/${career}/episodes`, 30 * 60_000) };

export type EpState = { watched: Record<string, Record<number, number>>; boss: number; traits: Record<string, number> };
const KEY = "corpus.episodes.v1";
export const loadEp = (): Record<string, EpState> => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}"); } catch { return {}; } };
export const careerEp = (career: string): EpState => loadEp()[career] ?? { watched: {}, boss: 0, traits: {} };

// Saves the choices made in an episode. Points count once, on the first time through.
export function finishWatch(career: string, ep: Episode, picks: Record<number, number>) {
  const all = loadEp();
  const st = all[career] ?? { watched: {}, boss: 0, traits: {} };
  if (!st.watched[ep.id]) {
    for (const [bi, oi] of Object.entries(picks)) {
      const b = ep.beats[Number(bi)];
      if (!b || !("choice" in b)) continue;
      const o = b.choice.options[oi];
      if (!o) continue;
      st.boss += o.boss;
      for (const [t, v] of Object.entries(o.traits)) st.traits[t] = (st.traits[t] ?? 0) + v;
    }
  }
  st.watched[ep.id] = picks;
  all[career] = st;
  localStorage.setItem(KEY, JSON.stringify(all));
  stamp("episodes");
  return st;
}

// An episode is complete when it has been watched and its task is solved. The next one unlocks then.
export const taskDone = (ep: Episode, solved: Set<string>) => solved.has(ep.task.kind === "case" ? `case-${ep.task.id}` : ep.task.id);
export function status(eps: Episode[], st: EpState, solved: Set<string>) {
  return eps.map((e, i) => {
    const prevDone = i === 0 || (!!st.watched[eps[i - 1].id] && taskDone(eps[i - 1], solved));
    const watched = !!st.watched[e.id];
    const done = watched && taskDone(e, solved);
    return { locked: !prevDone, watched, done };
  });
}

export const standing = (boss: number) => (boss >= 8 ? "Trusted" : boss >= 4 ? "Rising" : boss >= 0 ? "Noticed" : "On thin ice");
