"use client";

import { useEffect, useRef, useState } from "react";

// Interaction thesis: the page behaves like the product. The hero sheet types a real formula,
// points at its cells and grades itself; numbers count once when they scroll in; sections rise
// 12px with ease-out. Nothing loops except the sheet, and reduced motion shows the end state.

const STEPS: { t: string; ref?: string }[] = [
  { t: "=" }, { t: "=B3", ref: "B3" }, { t: "=B3/" }, { t: "=B3/B2", ref: "B2" },
];

function HeroSheet() {
  const [i, setI] = useState(-1);
  const [graded, setGraded] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setI(STEPS.length - 1); setGraded(true); return; }
    let k = -1; let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      k += 1;
      if (k < STEPS.length) { setI(k); setGraded(false); t = setTimeout(tick, k === 0 ? 500 : 750); }
      else if (k === STEPS.length) { setGraded(true); t = setTimeout(tick, 2600); }
      else { k = -1; setI(-1); setGraded(false); t = setTimeout(tick, 700); }
    };
    t = setTimeout(tick, 900);
    return () => clearTimeout(t);
  }, []);
  const text = i >= 0 ? STEPS[i].t : "";
  const refs = new Set(STEPS.slice(0, i + 1).map((s) => s.ref).filter(Boolean) as string[]);
  const rows: [string, string, string][] = [["USD m", "Apple FY2026", ""], ["Revenue", "478,834", "B2"], ["Gross profit", "233,602", "B3"]];
  return (
    <div className="lp-sheet" aria-label="A spreadsheet cell being filled with a formula and graded" role="img">
      <div className="lp-fx"><span className="text-[var(--muted)]">fx</span><span className="num">{text || " "}<span className="lp-caret" aria-hidden="true" /></span></div>
      <div className="lp-grid">
        {rows.map(([a, b, addr], r) => (
          <div key={r} className="contents">
            <div className={`lp-c ${r === 0 ? "lp-h" : ""}`}>{a}</div>
            <div className={`lp-c num text-right ${r === 0 ? "lp-h" : ""} ${refs.has(addr) ? (addr === "B3" ? "lp-ref0" : "lp-ref1") : ""}`}>{b}</div>
          </div>
        ))}
        <div className="lp-c font-semibold">Gross margin</div>
        <div className={`lp-c num text-right lp-target ${graded ? "lp-ok" : ""}`}>{graded ? "48.79%" : text}</div>
      </div>
      <p className={`lp-verdict ${graded ? "on" : ""}`} aria-live="off">Correct. Checked in code against 10-K 0000320193-26-000026.</p>
    </div>
  );
}

function Count({ to, suffix = "" }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [v, setV] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setV(to); return; }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return; io.disconnect();
      const t0 = performance.now(), d = 900;
      const step = (t: number) => { const p = Math.min((t - t0) / d, 1); setV(Math.round(to * (1 - (1 - p) ** 3))); if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }, { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, [to]);
  return <span ref={ref} className="num">{v.toLocaleString("en-US")}{suffix}</span>;
}

const FEATURES: { k: string; title: string; text: string; tone: string }[] = [
  { k: "01", title: "Real filings, checked", text: "Statements are rebuilt from SEC 10-K XBRL. Each number links to its filing, and a statement that fails an accounting identity is held back.", tone: "var(--term-cyan)" },
  { k: "02", title: "A sheet that grades you", text: "Problems are spreadsheets. Click cells to build formulas like in Excel. Code computes the answer key, and solving a problem unlocks its interpretation.", tone: "var(--term-amber)" },
  { k: "03", title: "Five levels, 34 problems", text: "From gross margin on a real company up to professional desk and deal problems: bonds, swaps, FX forwards, accretion, debt sculpting.", tone: "var(--pos)" },
  { k: "04", title: "Every filer, its own tree", text: "Open any SEC filer, read what it does and work through its analysis tree. A level solved on one company carries over to the rest.", tone: "var(--term-cyan)" },
  { k: "05", title: "Careers and cases", text: "Eight valuation-heavy roles, with the job, the skills it tests and fictional simulation cases whose decisions are graded from the numbers.", tone: "var(--term-amber)" },
  { k: "06", title: "A spoken mock interview", text: "Answer out loud and your speech becomes a transcript. Claude scores each answer against a rubric, and you get a readiness score with next steps.", tone: "var(--pos)" },
];

export default function Landing({ onEnter }: { onEnter: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const els = root.current?.querySelectorAll(".lp-rise") ?? [];
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.15 });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  const enter = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return onEnter();
    setLeaving(true); setTimeout(onEnter, 200);
  };
  return (
    <div ref={root} className={`lp fixed inset-0 overflow-auto bg-[var(--bg)] ${leaving ? "lp-leave" : ""}`}>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 pt-6 md:px-10">
        <span className="text-[15px] font-bold tracking-[-0.01em]">Corpus <span className="ml-1 rounded-sm border border-[var(--term-amber)] px-1 text-[11px] font-semibold text-[var(--term-amber)]">Pilot</span></span>
        <button onClick={enter} className="text-[13.5px] text-[var(--ink-2)] underline-offset-4 hover:text-[var(--ink)] hover:underline">Go to the dashboard</button>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-16 md:px-10 lg:grid-cols-[1.05fr_1fr] lg:pt-24">
        <div>
          <h1 className="lp-in text-[40px] font-bold leading-[1.05] tracking-[-0.03em] md:text-[56px]">Learn corporate finance on real company filings.</h1>
          <p className="lp-in mt-5 max-w-xl text-[17px] leading-relaxed text-[var(--ink-2)]" style={{ animationDelay: "80ms" }}>
            Corpus turns SEC 10-Ks into spreadsheet problems that grade themselves, then takes you from a first margin to a mock interview for the role you want.
          </p>
          <div className="lp-in mt-8 flex flex-wrap items-center gap-4" style={{ animationDelay: "160ms" }}>
            <button onClick={enter} className="lp-cta h-11 rounded-md bg-[var(--accent)] px-5 text-[15px] font-semibold text-[var(--surface)]">Open the dashboard</button>
            <span className="text-[13px] text-[var(--muted)]">Free in the pilot. Signing in is optional.</span>
          </div>
        </div>
        <div className="lp-in" style={{ animationDelay: "240ms" }}><HeroSheet /></div>
      </section>

      <section aria-label="The pilot in numbers" className="border-y border-[var(--line)]">
        <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-y-8 px-6 py-10 md:grid-cols-4 md:px-10">
          {[
            { n: 7936, l: "SEC filers in the catalogue" },
            { n: 34, l: "graded problems on five levels" },
            { n: 8, l: "careers with simulation cases" },
            { n: 48, l: "interview questions with rubrics" },
          ].map((s) => (
            <div key={s.l} className="lp-rise">
              <dd className="text-[34px] font-bold leading-none tracking-[-0.02em]"><Count to={s.n} /></dd>
              <dt className="mt-2 text-[13px] text-[var(--muted)]">{s.l}</dt>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="f-h" className="mx-auto max-w-6xl px-6 py-20 md:px-10">
        <h2 id="f-h" className="lp-rise max-w-2xl text-[28px] font-bold tracking-[-0.02em]">What the pilot does</h2>
        <ol className="mt-10 grid gap-x-12 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <li key={f.k} className="lp-rise lp-feat" style={{ transitionDelay: `${(i % 3) * 70}ms`, ["--tone" as string]: f.tone }}>
              <span className="num text-[13px]" style={{ color: f.tone }}>{f.k}</span>
              <h3 className="mt-2 text-[17px] font-semibold">{f.title}</h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-[var(--ink-2)]">{f.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="p-h" className="border-t border-[var(--line)]">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-16 md:px-10 lg:grid-cols-[1fr_1.3fr]">
          <h2 id="p-h" className="lp-rise text-[22px] font-bold tracking-[-0.015em]">What a pilot means</h2>
          <ul className="lp-rise space-y-3 text-[14.5px] leading-relaxed text-[var(--ink-2)]">
            <li>The guided ladder runs on five pilot companies; any other filer can be loaded on request.</li>
            <li>Cases and professional problems use fictional data, and every one is labelled FICTIONAL.</li>
            <li>US 10-K filings only for now. Other markets come later.</li>
            <li>Educational only. Forecasts and cases are not investment advice.</li>
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-24 pt-4 md:px-10">
        <div className="lp-rise flex flex-wrap items-center justify-between gap-6 border-t border-[var(--line)] pt-10">
          <p className="text-[22px] font-bold tracking-[-0.015em]">Start with one margin.</p>
          <button onClick={enter} className="lp-cta h-11 rounded-md bg-[var(--accent)] px-5 text-[15px] font-semibold text-[var(--surface)]">Open the dashboard</button>
        </div>
      </section>
    </div>
  );
}
