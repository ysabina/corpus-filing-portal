"use client";

import { useCallback, useEffect, useState } from "react";
import { api2, ApiError, type Company, type Graded, type LessonBody, type LessonMeta } from "@/lib/api";
import { isDue, isMastered, loadMastery, recordAttempt, type MasteryRec } from "@/lib/mastery";

export default function Lessons({ company, asOf, fictional, onUseFictional }: {
  company: Company; asOf: string; fictional: Company | undefined; onUseFictional: () => void;
}) {
  const [list, setList] = useState<LessonMeta[]>([]);
  const [levels, setLevels] = useState<Record<string, string>>({});
  const [active, setActive] = useState<string>("tvm");
  const [lesson, setLesson] = useState<LessonBody | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [graded, setGraded] = useState<Graded | null>(null);
  const [mastery, setMastery] = useState<Record<string, MasteryRec>>({});

  useEffect(() => setMastery(loadMastery()), []);
  useEffect(() => {
    api2.lessons(company.cik, asOf).then((r) => { setList(r.lessons); setLevels(r.levels); }).catch(() => setErr("Cannot load lessons"));
  }, [company.cik, asOf]);

  const open = useCallback((id: string) => {
    setActive(id); setLesson(null); setErr(null); setAnswers({}); setGraded(null);
    api2.lesson(id, company.cik, asOf).then((r) => setLesson(r.lesson))
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Cannot load lesson"));
  }, [company.cik, asOf]);
  useEffect(() => { open(active); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    if (!lesson) return;
    try {
      const g = await api2.attempt(lesson.id, company.cik, asOf, answers);
      setGraded(g);
      setMastery(recordAttempt(lesson.id, g.score));
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Could not grade"); }
  };

  const locked = (m: LessonMeta) => m.prerequisites.some((p) => !isMastered(mastery[p]));
  const title = (id: string) => list.find((l) => l.id === id)?.title ?? id;
  const done = list.filter((l) => isMastered(mastery[l.id])).length;

  return (
    <div className="flex h-full min-h-0">
      <aside className="w-72 shrink-0 overflow-auto border-r border-[#d6d6d6] bg-[#fafafa]">
        <div className="border-b border-[#e3e3e3] px-3 py-2">
          <div className="font-semibold">Learning path</div>
          <div className="mt-1 h-1.5 rounded bg-[#e3e3e3]"><div className="h-1.5 rounded bg-[var(--accent)]" style={{ width: `${list.length ? (done / list.length) * 100 : 0}%` }} /></div>
          <div className="mt-1 text-[11.5px] text-[#666]">{done} of {list.length} mastered. Pass a quiz with 2 of 3 or better to master a topic.</div>
        </div>
        {Object.entries(levels).map(([lv, name]) => (
          <div key={lv} className="py-1">
            <div className="px-3 pt-2 pb-1 text-[11px] uppercase tracking-wide text-[#777]">Level {lv} · {name}</div>
            {list.filter((l) => String(l.level) === lv).map((l) => {
              const m = mastery[l.id];
              const status = l.unavailable ? "No data" : isDue(m) ? "Review due" : isMastered(m) ? "Mastered" : locked(l) ? "Locked" : "Open";
              const color = status === "Mastered" ? "text-[#107c41]" : status === "Review due" ? "text-[#b35c00]" : status === "Locked" || status === "No data" ? "text-[#999]" : "text-[#0b3fa8]";
              return (
                <button key={l.id} onClick={() => open(l.id)}
                  className={`flex w-full items-center justify-between px-3 py-1.5 text-left ${l.id === active ? "bg-[var(--header-active)]" : "hover:bg-[#eee]"}`}>
                  <span className={`pr-2 ${l.id === active ? "font-semibold text-[#0f5132]" : ""}`}>{l.title}</span>
                  <span className={`shrink-0 text-[11px] ${color}`}>{status}</span>
                </button>
              );
            })}
          </div>
        ))}
      </aside>

      <article className="min-w-0 flex-1 overflow-auto px-8 py-6">
        {err && (
          <div className="max-w-3xl rounded-sm border border-[#f1bbbc] bg-[#fde7e9] px-3 py-2 text-[#a4262c]">
            {err}
            {fictional && !company.is_synthetic && (
              <button onClick={onUseFictional} className="ml-3 underline">Open with {fictional.name}</button>
            )}
          </div>
        )}
        {lesson && (
          <div className="max-w-3xl">
            <div className="text-[11.5px] uppercase tracking-wide text-[#777]">Level {lesson.level} · {lesson.level_name}{company.is_synthetic ? " · FICTIONAL company" : ""}</div>
            <h1 className="mt-1 text-[22px] font-semibold">{lesson.title}</h1>
            <p className="mt-1 text-[14px] text-[#444]">{lesson.summary}</p>
            {lesson.prerequisites.length > 0 && (
              <p className="mt-2 text-[12px] text-[#666]">Builds on: {lesson.prerequisites.map(title).join(", ")}
                {lesson.prerequisites.some((p) => !isMastered(mastery[p])) && <span className="text-[#b35c00]"> (not yet mastered)</span>}</p>
            )}

            <div className="mt-4 rounded-sm border-l-4 border-[var(--accent)] bg-[#f3f8f5] px-4 py-3">
              <div className="text-[11.5px] uppercase tracking-wide text-[#0f5132]">Governing formula: {lesson.formula_name}</div>
              <div className="mt-1 font-mono text-[13px]">{lesson.formula}</div>
            </div>

            {lesson.sections.map((s, i) => (
              <section key={i} className="mt-5">
                <h2 className="text-[15px] font-semibold">{s.heading}</h2>
                {s.text && <p className="mt-1 whitespace-pre-line leading-relaxed text-[#333]">{s.text}</p>}
                {s.table && (
                  <div className="mt-2 overflow-x-auto">
                    <table className="border-collapse text-[12.5px] tabular">
                      <thead><tr>{s.table.columns.map((c, j) => <th key={j} className="border border-[#d4d4d4] bg-[#f5f5f5] px-2 py-1 text-left font-semibold">{c}</th>)}</tr></thead>
                      <tbody>{s.table.rows.map((r, j) => (
                        <tr key={j}>{r.map((x, k) => <td key={k} className={`border border-[#e1e1e1] px-2 py-1 ${k === 0 ? "text-left" : "text-right text-[var(--input-blue)]"} ${x === "not reported" ? "text-[#999]" : ""}`}>{x}</td>)}</tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}

            {lesson.worked.length > 0 && (
              <section className="mt-5">
                <h2 className="text-[15px] font-semibold">Worked example</h2>
                <ol className="mt-1 list-decimal space-y-0.5 pl-6 font-mono text-[12.5px] text-[#333]">{lesson.worked.map((w, i) => <li key={i}>{w}</li>)}</ol>
              </section>
            )}
            {lesson.assumptions.length > 0 && (
              <ul className="mt-3 list-disc pl-5 text-[12px] text-[#666]">{lesson.assumptions.map((a, i) => <li key={i}>{a}</li>)}</ul>
            )}

            <section className="mt-6 rounded-sm border border-[#d6d6d6]">
              <div className="border-b border-[#e3e3e3] bg-[#fafafa] px-4 py-2 font-semibold">Check your understanding</div>
              <div className="space-y-4 p-4">
                {lesson.questions.map((q, qi) => {
                  const g = graded?.results.find((r) => r.id === q.id);
                  return (
                    <div key={q.id}>
                      <p className="font-medium">{qi + 1}. {q.prompt}</p>
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                        {q.options.map((o, oi) => {
                          const chosen = answers[q.id] === oi;
                          const style = g ? (oi === g.correct_index ? "border-[#107c41] bg-[#eef7f1]" : chosen ? "border-[#a4262c] bg-[#fbe9ea]" : "border-[#e1e1e1]")
                            : chosen ? "border-[var(--accent)] bg-[#f3f8f5]" : "border-[#e1e1e1] hover:border-[#bdbdbd]";
                          return (
                            <button key={oi} disabled={!!graded} onClick={() => setAnswers({ ...answers, [q.id]: oi })}
                              className={`rounded-sm border px-3 py-1.5 text-left tabular ${style}`}>{o}</button>
                          );
                        })}
                      </div>
                      {g && <p className={`mt-1.5 text-[12.5px] ${g.correct ? "text-[#107c41]" : "text-[#a4262c]"}`}>{g.correct ? "Correct. " : "Not quite. "}<span className="text-[#333]">{g.explanation}</span></p>}
                    </div>
                  );
                })}
                <div className="flex items-center gap-3">
                  {!graded ? (
                    <button onClick={submit} disabled={Object.keys(answers).length < lesson.questions.length}
                      className="h-8 rounded-sm bg-[var(--accent)] px-4 text-white disabled:opacity-50">Submit answers</button>
                  ) : (
                    <>
                      <span className="font-semibold">Score: {Math.round(graded.score * 100)}%</span>
                      <span className="text-[12px] text-[#666]">{graded.score >= 0.66 ? `Mastered. Next review on ${mastery[lesson.id]?.due}.` : "Review the worked example and try again."}</span>
                      <button onClick={() => { setAnswers({}); setGraded(null); }} className="h-8 rounded-sm border border-[#c8c8c8] px-3">Try again</button>
                    </>
                  )}
                </div>
                <p className="text-[11.5px] text-[#888]">Answer keys are computed in code from the filings and checked before each quiz is shown.</p>
              </div>
            </section>
          </div>
        )}
      </article>
    </div>
  );
}
