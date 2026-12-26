"use client";

// Line-art finance stories: people walking to banks, factories and shops while a
// chart on a hanging board explains the idea. Drawing primitives come from
// lib/lineart (JDhruv14/line-art-animation, MIT). Ink is currentColor and paper
// is var(--surface), so the scenes retint with the light and dark themes.
// The numbers on the boards are illustrative shapes, not company data.

import { useEffect, useRef } from "react";
import { el, pen, shape, blot, paint, limb, shoe, place, toScene, inkDefs, run, f, pt, PEN, PAPER, type Vec } from "@/lib/lineart/ink";
import { gait } from "@/lib/lineart/gait";
import { spring, pendulum, ease, clamp } from "@/lib/lineart/motion";

type Building = "bank" | "factory" | "shop";
type Chart = "grow" | "shrink" | "line" | "gauge" | "tree";
type Flow = "in" | "out" | "both";
export interface Story { building: Building; chart: Chart; flow: Flow; board: string; caption: string; banker?: boolean; values?: number[] }

export const STORIES: Record<string, Story> = {
  discount: { building: "bank", chart: "shrink", flow: "in", banker: true, board: "Worth today", values: [1, 0.93, 0.86, 0.79, 0.74], caption: "She deposits cash and the bank pays interest every year. Turn that around: money that arrives later is worth less today, by one discount factor per year." },
  margin: { building: "shop", chart: "grow", flow: "in", board: "Revenue vs profit", values: [1, 0.42], caption: "Every sale brings in revenue. What stays after paying for the goods sold is gross profit, and the margin is the share of each dollar you keep." },
  "cash-bridge": { building: "factory", chart: "line", flow: "both", board: "Cash over time", values: [0.3, 0.45, 0.35, 0.6, 0.55, 0.8], caption: "Cash comes in from customers and goes out on wages and machines. Free cash flow is what is left after the factory is maintained and grown." },
  cycle: { building: "shop", chart: "line", flow: "both", board: "Days cash is tied up", values: [0.7, 0.5, 0.6, 0.4, 0.45, 0.3], caption: "The shop pays suppliers, holds the stock, then waits for customers to pay. The cash conversion cycle counts the days cash is stuck in between." },
  dupont: { building: "factory", chart: "grow", flow: "out", board: "Margin x turnover x leverage", values: [0.45, 0.65, 0.9], caption: "An owner's return comes from three levers: profit per sale, sales per dollar of assets, and how much of the assets are funded with debt." },
  accrual: { building: "factory", chart: "line", flow: "out", board: "Profit vs cash", values: [0.4, 0.5, 0.55, 0.6, 0.7, 0.75], caption: "Profit is an accounting opinion and cash is a fact. When reported profit runs far ahead of cash, the investor looks more closely." },
  leverage: { building: "bank", chart: "gauge", flow: "out", banker: true, board: "Debt / EBITDA", values: [0.55], caption: "The banker checks how many years of earnings it would take to repay the loan, and whether interest is covered comfortably, before lending more." },
  capacity: { building: "bank", chart: "gauge", flow: "out", banker: true, board: "Room to borrow", values: [0.7], caption: "Debt capacity is the smaller of two limits: a maximum multiple of EBITDA, and a minimum interest coverage the bank will accept." },
  wacc: { building: "bank", chart: "grow", flow: "out", banker: true, board: "Cost of each source", values: [0.35, 0.8], caption: "The company raises money from lenders and from shareholders. Lenders take less risk and charge less; WACC blends both costs by their weights." },
  dcf: { building: "factory", chart: "grow", flow: "out", board: "Cash flows, then terminal", values: [0.25, 0.3, 0.34, 0.38, 1], caption: "The investor values the factory by the cash it will send back: a few forecast years, then a growing tail, all discounted to today." },
  forecast: { building: "shop", chart: "line", flow: "in", board: "Forecast vs actual", values: [0.3, 0.38, 0.45, 0.5, 0.58, 0.66], caption: "A forecast is a set of stated assumptions. The test is the backtest: forecast with old filings only, then compare with what was really reported." },
  lbo: { building: "bank", chart: "shrink", flow: "out", banker: true, board: "Debt paid down", values: [1, 0.82, 0.62, 0.44, 0.28], caption: "A buyout is funded mostly with bank debt. The company's cash pays the loan down each year, and the equity grows into what the debt leaves behind." },
  waterfall: { building: "bank", chart: "shrink", flow: "in", banker: true, board: "Loan balance", values: [1, 0.85, 0.68, 0.5, 0.3], caption: "In project finance, cash from the project pays operating costs first, then the bank's debt service, and only then the sponsors." },
  tree: { building: "factory", chart: "tree", flow: "out", board: "Expand or abandon", caption: "The owner does not have to decide everything today. Waiting to see if demand goes up or down, then expanding or selling, is an option with real value." },
};

export function storyFor(key: string): Story { return STORIES[key] ?? STORIES.dcf; }

const WALK = gait({ kind: "walk" });
export const GROUND = 168;
const W = 480, H = 200, SCALE = 1.0, STOP = 300;

function lerpP(a: Vec, b: Vec, t: number): Vec { t = clamp(t, 0, 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }

interface PersonOpts { coat: string; hair: "bowler" | "bun" | "cap"; bag: boolean; scarf?: string }
export function person(parent: Element, o: PersonOpts) {
  const g = el("g", {}, parent);
  const farArm = limb(g, 3.6);
  const legs = [limb(g, 4.2), limb(g, 4.2)];
  const shoes = [blot(g), blot(g)];
  const coat = paint(g, o.coat);
  const seam = pen(g, PEN * 0.6);
  const head = el("ellipse", { rx: 3.6, ry: 4.6, fill: PAPER, stroke: "currentColor", "stroke-width": PEN }, g);
  const hair = blot(g);
  const scarf = o.scarf ? paint(g, o.scarf, PEN * 0.8) : null;
  const nearArm = limb(g, 3.6);
  const caseG = el("g", {}, g);
  const briefcase = o.bag ? paint(caseG, "#6b4a32", PEN * 0.8) : null;
  const handle = o.bag ? pen(caseG, PEN * 0.7) : null;
  const walk = gait({ kind: "walk" });
  const arms = [spring(60, 9), spring(60, 9)];
  const swing = pendulum(14, 1.8);
  let phase = 0;
  let hand: Vec = [0, 0];

  function update(t: number, dt: number, x: number, dir: 1 | -1, go: number, wave: number) {
    phase += (dt / walk.period) * go;
    place(g, x, GROUND, dir, SCALE);
    const p = walk.pose(phase, go);
    const b = p.bob;
    p.feet.forEach((fo, i) => { legs[i].draw([p.hip, fo.knee, fo.ankle], [0.3, 0.8]); shoe(shoes[i], fo.ankle, fo.pitch); });
    g.insertBefore(legs[p.front].g, coat); g.insertBefore(shoes[p.front], coat);
    const kF = p.feet[p.front].knee, aF = p.feet[p.front].ankle;
    const sh: Vec = [41, 41 + b], hemY = 92;
    const fx = Math.max(kF[0] + 2.4, 46.4);
    coat.setAttribute("d", `M${f(sh[0] - 6)} ${f(sh[1] + 1)} Q${f(sh[0] - 1)} ${f(sh[1] - 2.4)} ${f(sh[0] + 5)} ${f(sh[1] + 1)} L${f(fx - 0.6)} ${f(70 + b)} Q${f(fx)} ${f(82 + b * 0.5)} ${f(Math.max(fx, aF[0] - 4))} ${hemY} L${f(30.6)} ${hemY + 1} L${f(33.2)} ${f(70 + b)}Z`);
    seam.setAttribute("d", `M${f(sh[0] + 2.6)} ${f(sh[1] + 4)} L${f(sh[0] + 3.8)} ${f(66 + b)}`);
    const hc: Vec = [42.6, 31.6 + b];
    head.setAttribute("cx", f(hc[0])); head.setAttribute("cy", f(hc[1]));
    if (o.hair === "bowler") hair.setAttribute("d", `M${f(hc[0] - 6.4)} ${f(hc[1] - 3.6)} L${f(hc[0] + 6.6)} ${f(hc[1] - 3.6)} Q${f(hc[0] + 4.4)} ${f(hc[1] - 5)} ${f(hc[0] + 4)} ${f(hc[1] - 8)} Q${f(hc[0])} ${f(hc[1] - 11)} ${f(hc[0] - 3.8)} ${f(hc[1] - 8)} Q${f(hc[0] - 4.2)} ${f(hc[1] - 5)} ${f(hc[0] - 6.4)} ${f(hc[1] - 3.6)}Z`);
    else if (o.hair === "bun") hair.setAttribute("d", `M${f(hc[0] - 3.8)} ${f(hc[1] + 0.5)} Q${f(hc[0] - 4.4)} ${f(hc[1] - 5.6)} ${f(hc[0] + 0.4)} ${f(hc[1] - 5)} Q${f(hc[0] + 3.6)} ${f(hc[1] - 4.6)} ${f(hc[0] + 3.4)} ${f(hc[1] - 2)} Q${f(hc[0] - 1)} ${f(hc[1] - 3)} ${f(hc[0] - 3.8)} ${f(hc[1] + 0.5)}Z M${f(hc[0] - 7.4)} ${f(hc[1] - 3)} a2.8 2.8 0 1 0 0.1 0Z`);
    else hair.setAttribute("d", `M${f(hc[0] - 4)} ${f(hc[1] - 1.6)} Q${f(hc[0] - 3.6)} ${f(hc[1] - 6.6)} ${f(hc[0] + 1)} ${f(hc[1] - 6)} Q${f(hc[0] + 4)} ${f(hc[1] - 5.4)} ${f(hc[0] + 4)} ${f(hc[1] - 2.4)} L${f(hc[0] + 8.4)} ${f(hc[1] - 1.8)} L${f(hc[0] + 3.8)} ${f(hc[1] - 1.2)}Z`);
    scarf?.setAttribute("d", `M${f(hc[0] - 4.6)} ${f(hc[1] + 4.6)} Q${f(hc[0])} ${f(hc[1] + 8.4)} ${f(hc[0] + 4)} ${f(hc[1] + 4.8)} L${f(hc[0] + 4.4)} ${f(hc[1] + 7.6)} Q${f(hc[0])} ${f(hc[1] + 11)} ${f(hc[0] - 4.8)} ${f(hc[1] + 7.4)}Z`);
    const legSwing = (p.feet[0].ankle[0] - 40) / (walk.stride / 2);
    const farA = (arms[0].step(-legSwing * 16 * go, dt) * Math.PI) / 180;
    const nearA = (arms[1].step(legSwing * 14 * go, dt) * Math.PI) / 180;
    const shF: Vec = [sh[0] - 1, sh[1] + 2], shN: Vec = [sh[0] + 1.6, sh[1] + 2.4];
    const elbF: Vec = [shF[0] + 17 * Math.sin(farA), shF[1] + 17 * Math.cos(farA)];
    farArm.draw([shF, elbF, [elbF[0] + 16 * Math.sin(farA + 0.25), elbF[1] + 16 * Math.cos(farA + 0.25)]], [0.2, 0.5]);
    const rest: Vec = [shN[0] + 17 * Math.sin(nearA) + 16 * Math.sin(nearA + 0.1), shN[1] + 17 * Math.cos(nearA) + 16 * Math.cos(nearA + 0.1)];
    if (wave > 0.01) {
      // reach forward and up, as if handing something over or greeting
      const reach: Vec = [hc[0] + 20, hc[1] + 6 + Math.sin(t * 7) * 1.5 * wave];
      hand = lerpP(rest, reach, wave);
      const elb: Vec = lerpP([shN[0] + 17 * Math.sin(nearA), shN[1] + 17], [shN[0] + 10, shN[1] + 12], wave);
      nearArm.draw([shN, elb, hand], [0.2, 0.4]);
    } else {
      hand = rest;
      nearArm.draw([shN, [shN[0] + 17 * Math.sin(nearA), shN[1] + 17 * Math.cos(nearA)], hand], [0.2, 0.4]);
    }
    if (briefcase && handle) {
      const accel = Math.cos(2 * Math.PI * phase * 2) * 1.6 * go;
      const ca = swing.step(-accel, dt);
      const ch: Vec = wave > 0.01 ? [shN[0] + 2, shN[1] + 34] : hand;
      caseG.setAttribute("transform", `rotate(${f(ca * 57.3)} ${pt(ch)})`);
      handle.setAttribute("d", `M${f(ch[0] - 2.4)} ${f(ch[1] + 2.4)} Q${pt(ch)} ${f(ch[0] + 2.4)} ${f(ch[1] + 2.4)}`);
      briefcase.setAttribute("d", `M${f(ch[0] - 8)} ${f(ch[1] + 2.4)} L${f(ch[0] + 8)} ${f(ch[1] + 2.4)} L${f(ch[0] + 8)} ${f(ch[1] + 13)} L${f(ch[0] - 8)} ${f(ch[1] + 13)}Z`);
    }
    return toScene(x, GROUND, dir, hand[0], hand[1], SCALE);
  }
  return { g, update };
}

function text(parent: Element, x: number, y: number, s: string, size = 7, anchor = "start", weight = 500) {
  const t = el("text", { x, y, "font-size": size, fill: "currentColor", "font-family": "Inter, system-ui, sans-serif", "text-anchor": anchor, "font-weight": weight, "letter-spacing": 0.3 }, parent);
  t.textContent = s;
  return t;
}

function drawBuilding(scene: Element, kind: Building, t0: { smoke: SVGPathElement[] }) {
  const x0 = 340, x1 = 460;
  if (kind === "bank") {
    shape(scene, 0.9).setAttribute("d", `M${x0 - 6} ${GROUND} L${x1 + 6} ${GROUND} L${x1 + 6} ${GROUND - 5} L${x0 - 6} ${GROUND - 5}Z`);
    shape(scene, 0.9).setAttribute("d", `M${x0 - 2} ${GROUND - 5} L${x1 + 2} ${GROUND - 5} L${x1 + 2} ${GROUND - 10} L${x0 - 2} ${GROUND - 10}Z`);
    shape(scene, 0.9).setAttribute("d", `M${x0 + 2} ${GROUND - 10} L${x1 - 2} ${GROUND - 10} L${x1 - 2} 76 L${x0 + 2} 76Z`);
    for (let i = 0; i < 5; i++) {
      const cx = x0 + 10 + i * 25;
      shape(scene, 0.8).setAttribute("d", `M${cx - 4} ${GROUND - 12} Q${cx - 4.6} 110 ${cx - 4} 82 L${cx + 4} 82 Q${cx + 4.6} 110 ${cx + 4} ${GROUND - 12}Z`);
      pen(scene, 0.4).setAttribute("d", `M${cx - 1.5} 84 L${cx - 1.5} ${GROUND - 14} M${cx + 1.5} 84 L${cx + 1.5} ${GROUND - 14}`);
      shape(scene, 0.7).setAttribute("d", `M${cx - 6} 82 L${cx + 6} 82 L${cx + 5} 79 L${cx - 5} 79Z`);
    }
    shape(scene, 0.9).setAttribute("d", `M${x0 + 47} ${GROUND - 10} L${x0 + 47} 128 Q${x0 + 60} 118 ${x0 + 73} 128 L${x0 + 73} ${GROUND - 10}Z`);
    pen(scene, 0.5).setAttribute("d", `M${x0 + 60} 123 L${x0 + 60} ${GROUND - 10}`);
    shape(scene, 0.9).setAttribute("d", `M${x0 - 4} 76 L${x1 + 4} 76 L${x1 + 4} 68 L${x0 - 4} 68Z`);
    shape(scene, 0.9).setAttribute("d", `M${x0 - 6} 68 Q${(x0 + x1) / 2} 38 ${x1 + 6} 68Z`);
    text(scene, (x0 + x1) / 2, 63, "B A N K", 7.5, "middle", 600);
  } else if (kind === "factory") {
    shape(scene, 0.9).setAttribute("d", `M${x1 - 26} 112 L${x1 - 24} 40 L${x1 - 14} 40 L${x1 - 12} 112Z`);
    pen(scene, 0.5).setAttribute("d", `M${x1 - 25} 52 L${x1 - 13} 52 M${x1 - 25} 56 L${x1 - 13} 56`);
    shape(scene, 0.9).setAttribute("d", `M${x0} ${GROUND} L${x0} 112 L${x0 + 24} 92 L${x0 + 24} 112 L${x0 + 48} 92 L${x0 + 48} 112 L${x0 + 72} 92 L${x0 + 72} 112 L${x1} 112 L${x1} ${GROUND}Z`);
    for (let i = 0; i < 3; i++) pen(scene, 0.45).setAttribute("d", `M${x0 + 4 + i * 24} 108 L${x0 + 20 + i * 24} 95`);
    for (let i = 0; i < 4; i++) {
      const wx = x0 + 10 + i * 26;
      paint(scene, "var(--amber)", 0.8).setAttribute("d", `M${wx} 122 L${wx + 14} 122 L${wx + 14} 136 L${wx} 136Z`);
      pen(scene, 0.45).setAttribute("d", `M${wx + 7} 122 L${wx + 7} 136 M${wx} 129 L${wx + 14} 129`);
    }
    shape(scene, 0.9).setAttribute("d", `M${x0 + 44} ${GROUND} L${x0 + 44} 146 L${x0 + 66} 146 L${x0 + 66} ${GROUND}Z`);
    pen(scene, 0.45).setAttribute("d", Array.from({ length: 5 }, (_, i) => `M${x0 + 44} ${150 + i * 4} L${x0 + 66} ${150 + i * 4}`).join(" "));
    for (let i = 0; i < 4; i++) t0.smoke.push(shape(scene, 0.7));
  } else {
    shape(scene, 0.9).setAttribute("d", `M${x0} ${GROUND} L${x0} 78 L${x1} 78 L${x1} ${GROUND}Z`);
    shape(scene, 0.9).setAttribute("d", `M${x0 - 4} 78 L${x1 + 4} 78 L${x1 + 4} 70 L${x0 - 4} 70Z`);
    shape(scene, 0.8).setAttribute("d", `M${x0 + 14} 82 L${x1 - 14} 82 L${x1 - 14} 96 L${x0 + 14} 96Z`);
    text(scene, (x0 + x1) / 2, 92, "MARKET", 7.5, "middle", 600);
    for (let i = 0; i < 6; i++) {
      const ax = x0 - 4 + i * 21.3;
      paint(scene, i % 2 ? "var(--surface)" : "var(--accent)", 0.8).setAttribute("d", `M${ax} 100 L${ax + 21.3} 100 L${ax + 21.3} 108 Q${ax + 10.6} 114 ${ax} 108Z`);
    }
    shape(scene, 0.8).setAttribute("d", `M${x0 + 8} 118 L${x0 + 56} 118 L${x0 + 56} 150 L${x0 + 8} 150Z`);
    for (let i = 0; i < 3; i++) paint(scene, "var(--amber)", 0.6).setAttribute("d", `M${x0 + 12 + i * 15} 150 L${x0 + 12 + i * 15} 142 Q${x0 + 18 + i * 15} 137 ${x0 + 24 + i * 15} 142 L${x0 + 24 + i * 15} 150Z`);
    shape(scene, 0.9).setAttribute("d", `M${x0 + 72} ${GROUND} L${x0 + 72} 120 L${x0 + 102} 120 L${x0 + 102} ${GROUND}Z`);
    blot(scene).setAttribute("d", `M${x0 + 96} 145 a1.4 1.4 0 1 0 0.1 0Z`);
  }
}

function mount(host: HTMLDivElement, story: Story): () => void {
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": story.caption, width: "100%" });
  svg.style.color = "var(--ink)";
  svg.style.display = "block";
  const { filter } = inkDefs(svg, `s${Math.random().toString(36).slice(2, 7)}`);
  host.appendChild(svg);
  const scene = el("g", { filter }, svg);

  pen(scene, 0.9).setAttribute("d", `M0 ${GROUND} L${W} ${GROUND} M0 ${GROUND + 8} L${W} ${GROUND + 8}`);
  pen(scene, 0.5).setAttribute("d", Array.from({ length: 16 }, (_, i) => `M${i * 32 + 10} ${GROUND} l0 8`).join(" "));
  const fx = { smoke: [] as SVGPathElement[] };
  drawBuilding(scene, story.building, fx);

  // hanging board with the chart
  const bx = 150, by = 18, bw = 160, bh = 82;
  pen(scene, 0.6).setAttribute("d", `M${bx + 20} 0 L${bx + 24} ${by} M${bx + bw - 20} 0 L${bx + bw - 24} ${by}`);
  const boardG = el("g", {}, scene);
  shape(boardG, 0.9).setAttribute("d", `M${bx} ${by} Q${bx + bw / 2} ${by - 1.5} ${bx + bw} ${by} L${bx + bw} ${by + bh} Q${bx + bw / 2} ${by + bh + 1.2} ${bx} ${by + bh}Z`);
  text(boardG, bx + 8, by + 12, story.board, 7.5, "start", 600);
  const base = by + bh - 10, top = by + 20, cw = bw - 16;
  pen(boardG, 0.6).setAttribute("d", `M${bx + 8} ${base} L${bx + bw - 8} ${base}`);
  const bars: SVGPathElement[] = [];
  const vals = story.values ?? [];
  let line: SVGPathElement | null = null, needle: SVGPathElement | null = null, lineLen = 0;
  const branches: SVGPathElement[] = [], nodes: SVGPathElement[] = [];
  const needleSpring = spring(30, 5);
  if (story.chart === "grow" || story.chart === "shrink") {
    vals.forEach((_, i) => bars.push(paint(boardG, i === vals.length - 1 && story.chart === "grow" ? "var(--accent)" : "var(--accent-2)", 0.7)));
  } else if (story.chart === "line") {
    line = pen(boardG, 1.2);
    line.setAttribute("stroke", "var(--accent)");
    line.setAttribute("d", "M" + vals.map((v, i) => pt([bx + 12 + (i * (cw - 8)) / (vals.length - 1), base - v * (base - top)])).join(" L"));
    lineLen = line.getTotalLength();
    line.setAttribute("stroke-dasharray", f(lineLen));
  } else if (story.chart === "gauge") {
    const cx = bx + bw / 2, cy = base - 2, r = 40;
    pen(boardG, 0.9).setAttribute("d", `M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}`);
    paint(boardG, "var(--good)", 0).setAttribute("d", `M${cx - r} ${cy} A${r} ${r} 0 0 1 ${f(cx - r * Math.cos(Math.PI * 0.45))} ${f(cy - r * Math.sin(Math.PI * 0.45))} L${cx} ${cy}Z`);
    boardG.lastElementChild?.setAttribute("opacity", "0.25");
    paint(boardG, "var(--bad)", 0).setAttribute("d", `M${f(cx + r * Math.cos(Math.PI * 0.25))} ${f(cy - r * Math.sin(Math.PI * 0.25))} A${r} ${r} 0 0 1 ${cx + r} ${cy} L${cx} ${cy}Z`);
    boardG.lastElementChild?.setAttribute("opacity", "0.25");
    text(boardG, cx - r, cy + 8, "safe", 6, "middle"); text(boardG, cx + r, cy + 8, "stretched", 6, "middle");
    needle = pen(boardG, 1.4);
    blot(boardG).setAttribute("d", `M${cx} ${cy - 2.4} a2.4 2.4 0 1 0 0.1 0Z`);
  } else {
    const ox = bx + 16, oy = (top + base) / 2;
    const pts: [Vec, Vec][] = [[[ox, oy], [ox + 45, oy - 18]], [[ox, oy], [ox + 45, oy + 18]], [[ox + 45, oy - 18], [ox + 95, oy - 28]], [[ox + 45, oy - 18], [ox + 95, oy - 6]], [[ox + 45, oy + 18], [ox + 95, oy + 6]], [[ox + 45, oy + 18], [ox + 95, oy + 28]]];
    pts.forEach(([a, b]) => { const p = pen(boardG, 0.9); p.setAttribute("d", `M${pt(a)} L${pt(b)}`); p.setAttribute("stroke-dasharray", "60"); branches.push(p); });
    [[ox, oy], [ox + 45, oy - 18], [ox + 45, oy + 18], [ox + 95, oy - 28], [ox + 95, oy - 6], [ox + 95, oy + 6], [ox + 95, oy + 28]].forEach(([x, y], i) => {
      const n = paint(boardG, i >= 3 ? (i === 3 ? "var(--good)" : i === 6 ? "var(--bad)" : "var(--accent-2)") : "var(--accent)", 0.6);
      n.setAttribute("d", `M${x} ${y - 3} a3 3 0 1 0 0.1 0Z`); nodes.push(n);
    });
    text(boardG, ox + 103, oy - 26, "expand", 6); text(boardG, ox + 103, oy + 30, "abandon", 6);
  }

  // coins
  const coins = Array.from({ length: 5 }, () => { const c = paint(scene, "var(--amber)", 0.7); return c; });

  const walker = person(scene, { coat: "#5f8f96", hair: story.building === "shop" ? "cap" : "bowler", bag: story.building !== "shop", scarf: "#b3412d" });
  const banker = story.banker ? person(scene, { coat: "#8a6d4b", hair: "bun", bag: false }) : null;

  let mode: "in" | "act" | "out" = "in", x = 90, actT = 0, prog = 0, show = 0;
  const door: Vec = [400, 140];

  return run((t, dt) => {
    let go = 1, wave = 0, dir: 1 | -1 = 1;
    if (mode === "in") {
      go = clamp((STOP - x) / 24, 0, 1) * 0.9 + 0.1;
      x += WALK.speed * SCALE * dt * go;
      show = Math.min(1, show + dt * 2);
      if (x >= STOP - 0.5) { mode = "act"; actT = 0; }
    } else if (mode === "act") {
      go = 0; actT += dt;
      wave = actT < 0.5 ? ease(actT / 0.5) : actT < 3 ? 1 : 1 - ease((actT - 3) / 0.5);
      prog = ease(clamp((actT - 0.6) / 2.4, 0, 1));
      if (actT > 4.2) mode = "out";
    } else {
      dir = -1; x -= WALK.speed * SCALE * dt;
      if (x < -40) { mode = "in"; x = -30; prog = 0; }
    }
    const hand = walker.update(t, dt, x, dir, go, wave);
    if (banker) banker.update(t, dt, 420, -1, 0, mode === "act" ? Math.min(1, actT * 2) * (actT < 3.6 ? 1 : Math.max(0, 1 - (actT - 3.6) * 2)) : 0);

    // coins along an arc between the hand and the door
    coins.forEach((c, i) => {
      const k = mode === "act" ? clamp((actT - 0.5 - i * 0.4) / 0.9, 0, 1) : 0;
      const outward = story.flow === "in" ? true : story.flow === "out" ? false : i % 2 === 0;
      const a = outward ? hand : door, b = outward ? door : hand;
      const p = lerpP(a, b, k);
      const lift = Math.sin(Math.PI * k) * 26;
      const vis = k > 0 && k < 1;
      c.setAttribute("opacity", vis ? "1" : "0");
      c.setAttribute("d", `M${f(p[0] - 3.4)} ${f(p[1] - lift)} a3.4 2.4 0 1 0 6.8 0 a3.4 2.4 0 1 0 -6.8 0Z`);
    });

    // smoke for the factory
    fx.smoke.forEach((s, i) => {
      const u = ((t * 0.25 + i / fx.smoke.length) % 1);
      const r = 3 + u * 7;
      s.setAttribute("d", `M${f(441 + u * 18 - r)} ${f(38 - u * 34)} a${f(r)} ${f(r * 0.8)} 0 1 0 ${f(2 * r)} 0 a${f(r)} ${f(r * 0.8)} 0 1 0 ${f(-2 * r)} 0Z`);
      s.setAttribute("opacity", f(1 - u));
    });

    // chart
    const k = prog;
    if (bars.length) {
      const n = bars.length, gap = 6, bwid = (cw - 8 - gap * (n - 1)) / n;
      bars.forEach((b, i) => {
        const delay = clamp(k * n - i, 0, 1);
        const v = story.chart === "shrink" ? vals[0] - (vals[0] - vals[i]) * delay : vals[i] * delay;
        const h = Math.max(0.5, v * (base - top - 4));
        const x0 = bx + 12 + i * (bwid + gap);
        b.setAttribute("d", `M${f(x0)} ${base} L${f(x0)} ${f(base - h)} L${f(x0 + bwid)} ${f(base - h)} L${f(x0 + bwid)} ${base}Z`);
      });
    }
    if (line) line.setAttribute("stroke-dashoffset", f(lineLen * (1 - k)));
    if (needle) {
      const target = (vals[0] ?? 0.5) * k;
      const a = Math.PI * (1 - needleSpring.step(target, dt));
      const cx = bx + bw / 2, cy = base - 2;
      needle.setAttribute("d", `M${cx} ${cy} L${f(cx + 34 * Math.cos(a))} ${f(cy - 34 * Math.sin(a))}`);
    }
    branches.forEach((b, i) => b.setAttribute("stroke-dashoffset", f(60 * (1 - clamp(k * 3 - (i < 2 ? 0 : 1), 0, 1)))));
    nodes.forEach((n, i) => n.setAttribute("opacity", f(i === 0 ? 1 : clamp(k * 3 - (i < 3 ? 0.6 : 1.6), 0, 1))));
    boardG.setAttribute("opacity", f(0.35 + 0.65 * show));
  });
}

export default function LineScene({ name }: { name: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const story = storyFor(name);
  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    const stop = mount(host, story);
    return () => { stop(); host.replaceChildren(); };
  }, [story]);
  return (
    <figure className="m-0">
      <div ref={ref} className="overflow-hidden rounded-md" />
      <figcaption className="mt-2 text-[12.5px] leading-relaxed text-[var(--muted)]">{story.caption}</figcaption>
    </figure>
  );
}
