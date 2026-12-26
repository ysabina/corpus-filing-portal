// What the learner tells us about themselves, kept in this browser only.
export type Todo = { id: string; text: string; done: boolean; auto?: boolean };
const NAME = "corpus.me.name", TODO = "corpus.me.todos", CAREER = "corpus.me.career";
export const ME_CHANGED = "corpus:me";
const emit = () => window.dispatchEvent(new Event(ME_CHANGED));

export const getName = () => (typeof window === "undefined" ? "" : localStorage.getItem(NAME) ?? "");
export const setName = (n: string) => { localStorage.setItem(NAME, n.trim().slice(0, 40)); emit(); };
export const getCareer = () => (typeof window === "undefined" ? null : localStorage.getItem(CAREER));
export const setCareer = (id: string) => { localStorage.setItem(CAREER, id); emit(); };
export const getTodos = (): Todo[] => { try { return JSON.parse(localStorage.getItem(TODO) ?? "[]"); } catch { return []; } };
export const setTodos = (t: Todo[]) => { localStorage.setItem(TODO, JSON.stringify(t.slice(0, 50))); emit(); };

// Custom problems: givens, one answer formula, and the answer the sheet engine computed from it.
export type CustomProblem = { id: string; title: string; givens: { label: string; value: number }[]; answerLabel: string; formula: string; expected: number; createdAt: string };
const CUSTOM = "corpus.custom.v1";
export const getCustom = (): CustomProblem[] => { try { return JSON.parse(localStorage.getItem(CUSTOM) ?? "[]"); } catch { return []; } };
export const setCustom = (c: CustomProblem[]) => localStorage.setItem(CUSTOM, JSON.stringify(c.slice(0, 100)));

export const greeting = (d = new Date()) => { const h = d.getHours(); return h < 5 ? "Working late" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; };
