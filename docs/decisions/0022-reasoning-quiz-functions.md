# 0022 Analyse-first reasoning, thematic quiz and function guide

Context: tasks read as formula copying, grouped by level rather than by what they test, and learners may not know the spreadsheet function names they need.

Choice:
- Each problem maps to one of about 40 concepts (`learning/reasoning.py`), grouped into 10 knowledge areas and 5 skills (measure, value, size, diagnose, decide).
- Before the sheet unlocks, the learner frames the problem (multiple choice), reveals the derivation step by step, and chooses the method with a justification. Formulas stay hidden until the method is chosen.
- After a solve, a 4-question thematic quiz (3 on the concept, 1 from a sibling concept in the same area). Quiz answers are one attempt and reveal the right option with its reason; framing and method checks only nudge.
- The quiz ends with a suggested next task (same concept, else same area) and a random simulation or case study from a career that uses the skill.
- The problem list groups by knowledge area by default, with a skill filter.
- The guided sidebar has a searchable guide to the 21 supported spreadsheet functions, with syntax, meaning, an example and an Insert button that starts the formula in the selected gold cell.

Reason: the learner reasons about the problem before computing, and answer keys stay server-side and are checked in code.

Alternatives: free-text explanations graded by the model (costly, harder to check); an Excel-style autocomplete only (helps recall, not understanding).

## Addendum, 29 Dec: roadmap

The roadmap adds a Case studies stage, and each task stop shows whether it was analysed and the best quiz score. Done still means solved, so XP and ranks are unchanged.

## Addendum, 29 Dec: dashboard market watch

Context: news and its interpretation lived only in the career's Market watch tab.
Choice: once a career is chosen, the dashboard shows that career's panel under the roadmap: sell and buy-side lens, three events with why they matter, how to digest them, what to compute and an official calendar link, plus tagged headlines. It folds like the other sections and has no tickers or motion. All 15 careers now have a playbook.
Reason: the first screen should tell the learner what moved today and how their desk reads it.
Alternatives: a site-wide news feed (not career specific); a ticker (rejected: distracting in focused views).

## Addendum, 29 Dec: symbol notes

Each reference formula carries a short "where" line naming every symbol (`challenges/tex.py`, `WHERE`), shown under the formula in the sidebar, the pop-out and the full view. A test requires a note for every formula. The forward-rate formula is now shown in its annualised form, raised to 1/(n - m); the task only uses one-year forwards, so its answers are unchanged.

The study guide (career Theory tab) uses the same notes. The rates pricing card adds the bootstrap (spot from par) and annualised forward formulas, and a test requires a note on every theory formula.

## Addendum, 30 Dec: news replaces the episode card and score chart

Context: the dashboard's episode card and XP line took prime space without helping the learner act; XP stays in the stats row, episodes in Careers.
Choice: in their place, "Market news for your desk" lists only headlines that match the career's watch events, ranked by match strength (whole-word tags, title hits count double). Each opens to why it matters, how to read it and what to compute, with the official calendar. The separate uninterpreted career news list is removed; filing news (8-Ks) stays. "Full playbook" opens the career's Market watch tab (`?tab=watch`).
Reason: news is useful only with a reading guide attached; the guide is editorial and labelled as ours, not the publisher's.

## Addendum, 30 Dec: chat formatting

Chat replies render through a safe markdown subset (ChatText: paragraphs, bold, inline code, lists, formula lines in monospace) built as React nodes, never raw HTML. The tutor prompt names the allowed format: no headings, tables, LaTeX or HTML.
