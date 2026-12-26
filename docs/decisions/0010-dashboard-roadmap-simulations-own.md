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
