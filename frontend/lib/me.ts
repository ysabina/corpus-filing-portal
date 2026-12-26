// What the learner tells us about themselves, kept in this browser only.
export type Todo = { id: string; text: string; done: boolean; auto?: boolean; career?: string; target?: string; kind?: string };
const NAME = "corpus.me.name", TODO = "corpus.me.todos", CAREER = "corpus.me.career";
export const ME_CHANGED = "corpus:me";
const stampAt = (f: string) => { try { const a = JSON.parse(localStorage.getItem("corpus.me.at") ?? "{}"); a[f] = new Date().toISOString(); localStorage.setItem("corpus.me.at", JSON.stringify(a)); } catch { /* ignore */ } };
const emit = (f?: string) => { if (f) stampAt(f); window.dispatchEvent(new Event(ME_CHANGED)); };

export const getName = () => (typeof window === "undefined" ? "" : localStorage.getItem(NAME) ?? "");
export const setName = (n: string) => { localStorage.setItem(NAME, n.trim().slice(0, 40)); emit("name"); };
export const getCareer = () => (typeof window === "undefined" ? null : localStorage.getItem(CAREER));
export const setCareer = (id: string) => { localStorage.setItem(CAREER, id); emit("career"); };
export const getTodos = (): Todo[] => { try { return JSON.parse(localStorage.getItem(TODO) ?? "[]"); } catch { return []; } };
export const setTodos = (t: Todo[]) => { localStorage.setItem(TODO, JSON.stringify(t.slice(0, 50))); emit("todos"); };

// Custom problems: givens, one answer formula, and the answer the sheet engine computed from it.
export type CustomProblem = { id: string; title: string; givens: { label: string; value: number }[]; answerLabel: string; formula: string; expected: number; createdAt: string };
const CUSTOM = "corpus.custom.v1";
export const getCustom = (): CustomProblem[] => { try { return JSON.parse(localStorage.getItem(CUSTOM) ?? "[]"); } catch { return []; } };
export const setCustom = (c: CustomProblem[]) => { localStorage.setItem(CUSTOM, JSON.stringify(c.slice(0, 100))); emit("custom"); };

export const greeting = (d = new Date()) => { const h = d.getHours(); return h < 5 ? "Working late" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; };

// Daily XP, for the score history chart. Keeps the highest value seen each day.
const XP = "corpus.me.xp";
export const getXpLog = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(XP) ?? "{}"); } catch { return {}; } };
export const logXp = (xp: number, day = new Date().toISOString().slice(0, 10)) => {
  const a = getXpLog(); if ((a[day] ?? -1) >= xp) return;
  a[day] = xp; localStorage.setItem(XP, JSON.stringify(a)); stampAt("xp");
};
