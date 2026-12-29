import { request } from "./http";

export type Side = "sell" | "buy" | "both" | "corp";
export type Tier = "template" | "guided" | "advanced";
export type Instrument = { name: string; kind: string; unit: string; mark: number; mark_unit: string; asof: string; source: string; years?: number; mult?: number };
export type Screens = {
  GC: { title: string; asof: [string, string]; tenors: string[]; a: number[]; z: number[]; source: { name: string; url: string } };
  FXC: { title: string; asof: string; prev: string; ccys: string[]; matrix: number[][]; chg: Record<string, number>; source: { name: string; url: string } };
  CRK: { title: string; rows: { day: string; wti: number; brent: number; gas: number; ulsd: number; crack: number }[]; source: { name: string; url: string } };
  CLC: { title: string; asof: string; contracts: string[]; values: number[]; note: string; source: { name: string; url: string } };
  instruments: Record<string, Instrument>; notice: string;
};
export type Priced = { symbol: string; side: "buy" | "sell"; qty: number; unit: string; mark: number; risk: Record<string, number>; note: string };
export type Desk = { side: Side; tier: Tier; hints: boolean; trade: { symbol?: string; side?: string; task?: string; unit?: string };
  persona: { role?: string; name?: string; org?: string; opening?: string } };
export type TradeRes = { correct: boolean; net: number; why?: string; answer?: number; hint?: string };
export type ChatMsg = { role: "user" | "assistant"; content: string };
export type ChatRes = { reply: string; resolved: boolean; scripted: boolean };

export type Theory = { points: string[]; formulas: { name: string; tex: string; where?: string | null }[]; mistakes: string[]; read: { name: string; url: string }[] };
export type Objective = { id: string; title: string; side: Side; tier: Tier; minutes: number; cases: string[]; study: string | null; why: string;
  case_titles: Record<string, string>; study_title?: string; theory?: Theory };
export type Objectives = { career: string; side: Side; mastery: number; kpis: { id: string; label: string; threshold: string }[];
  study_kpis: { id: string; label: string; threshold: string }[]; sides: Record<Side, string>; objectives: Objective[] };
export type WatchItem = { event: string; why: string; digest: string[]; metric: string; calendar: { name: string; url: string }; tags: string[] };
export type Watch = { playbook: WatchItem[]; lens: Record<"sell" | "buy", string>; side: Side; source: string;
  headlines: { title: string; url?: string; link?: string; publisher?: string; published?: string; time?: string; watch: number[] }[] };

const post = (body: unknown) => ({ method: "POST", body: JSON.stringify(body) });
let screensCache: Promise<Screens> | null = null;
export const dapi = {
  screens: () => (screensCache ??= request<Screens>("/v1/terminal/screens").catch((e) => { screensCache = null; throw e; })),
  price: (symbol: string, side: string, qty: number) => request<Priced>("/v1/terminal/ticket", post({ symbol, side, qty })),
  trade: (sid: string, tickets: { symbol: string; side: string; qty: number }[]) => request<TradeRes>(`/v1/studies/${sid}/trade`, post({ tickets })),
  chat: (sid: string, messages: ChatMsg[]) => request<ChatRes>(`/v1/studies/${sid}/chat`, post({ messages })),
  objectives: (cid: string) => request<Objectives>(`/v1/careers/${cid}/objectives`),
  watch: (cid: string) => request<Watch>(`/v1/careers/${cid}/watch`),
};

const BKEY = (k: string) => `corpus.blotter.${k}`;
export const loadBlotter = (k: string): Priced[] => { try { return JSON.parse(localStorage.getItem(BKEY(k)) || "[]"); } catch { return []; } };
export const saveBlotter = (k: string, b: Priced[]) => { try { localStorage.setItem(BKEY(k), JSON.stringify(b)); } catch { /* full */ } };

export const SIDE_LABEL: Record<Side, string> = { sell: "Sell side", buy: "Buy side", both: "Both sides", corp: "Corporate" };
export const TIER_LABEL: Record<Tier, string> = { template: "Template", guided: "Guided", advanced: "Advanced" };
