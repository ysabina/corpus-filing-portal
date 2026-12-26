# 0010 Personal dashboard, roadmaps, timed simulations and your own problems

## Context
The dashboard and cases felt like lists. Learners asked for a personal welcome, news, to-dos, a visible path to a chosen career, cases that feel like real work, and a way to use their own numbers.

## Choice
- Dashboard: a welcome using a name the learner types (never inferred from the email), rank and XP, a streak, the chosen career's roadmap, to-dos (own plus suggested from the roadmap) and filing news.
- XP = 10 x level per solved problem + 25 per case + best simulation scores / 4. Ranks from Intern to Managing director.
- News: the latest 8-K current reports from EDGAR's public feed, fetched through the allow-listed fetcher, cached 15 minutes, filers only, links kept on sec.gov.
- Roadmap: a switchback trail of skills (by level), cases and the interview. The line-art walker from the background stories walks to the next stop.
- Simulations: a briefing scene, responsibilities, a countdown, MD messages that arrive on schedule and use the learner's name, embedded sheets, and a case assistant. Score = 50 for the right call + 30 x share of sheets solved + 20 x share of time left, computed in code.
- Case assistant: Claude explains method and formulas but never the answer. Needs sign-in; 40 a day per user and 600 site-wide, fail closed; questions wrapped as untrusted data. Offline guide when no key.
- Your own: analyse your own statement (ratios are built only where your inputs allow; answer key from code; inputs are not stored) and create a problem whose answer key the sheet engine computes.

## Alternatives
A news API (licensing, a new host and a key); a free-text simulation answer graded by the model (less reliable than a code-graded call).

## Amendment: score history, account sync, caching and undo
- Score history: daily XP for the last 30 days. Problems and cases count on the day they were solved; a stored daily log (which also holds simulation scores) wins when higher.
- Account sync: `user_state` holds name, to-dos, career, custom problems, simulation and interview bests and the XP log. Each field carries a change time; the server keeps the newer value, and score maps keep the higher number per key, so no device can lower a score. Fields are validated and the blob is capped at 64 KB.
- Caching: public reference responses (careers, problem list, news, tree spec) send `s-maxage` with `stale-while-revalidate` so Vercel's edge serves repeats; anything personal, any write and any error is `no-store`. The browser keeps the same data in memory and session storage and falls back to the last copy if the network fails.
- Undo: each edit to a sheet's cells is recorded; Undo and Redo buttons plus Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z walk the history, up to 200 steps. No-op edits leave no step.
