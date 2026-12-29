# 0021 Trading desk, objectives with KPIs, and market watch

Date: 29 Dec 2026

## Context

Case studies ran on their own page, apart from the sheet. Learners could solve a skill once and move on. Trader careers did not separate sell-side and buy-side work, and nothing told a learner which news mattered for which desk.

## Choice

- **Case studies run in the sheet workspace.** `CaseWorkspace` wraps `ProblemWorkspace`: the sheet holds the model being built, a stage stepper sits on top, and a resizable desk dock holds Case, Terminal, Chart, Call and Assistant tabs.
- **Mock terminal.** `/v1/terminal/screens` serves GC (Treasury curve), FXC (cross matrix), CRK (oil board and 3:2:1 crack) and CLC (WTI curve) from the stored, hash-checked snapshots. `POST /v1/terminal/ticket` prices DV01, FX delta and VaR, or barrel exposure, on the server. The terminal is labelled as a mock, not Bloomberg.
- **Trade stage.** Each study has a hedge to book. `POST /v1/studies/{id}/trade` nets the blotter and accepts it within a tolerance of the size computed in code (2% for rates and FX, 3% for oil, 5% for equities). A wrong side or wrong size is rejected.
- **Counterparty chat.** `POST /v1/studies/{id}/chat` has Claude play a PM, risk manager or client CFO. It returns `{reply, resolved}` through a forced tool call and is given only the computed facts. It has daily per-user and global caps (InterviewRun scorers `chat` and `chat-script`), fails closed, and falls back to a scripted counterparty that checks for key concepts and the key number.
- **Tiers.** Template (the equity study; the call is optional), guided (FX and oil), advanced (the rates study: no hints, no "Show solution").
- **Objectives and KPIs.** `corpus/careers/objectives.py` defines 11 objectives across the four trader careers. A case passes when all cells are correct, the solution was never revealed, at most one hint was used, and it was solved within the objective's target minutes. An objective is mastered after 3 passes in distinct cases.
- **Variants.** 18 new cases (`corpus/challenges/variants.py`), so every objective has 3 or 4 structurally different circumstances. The FX variants use other crosses and windows of H.10; the oil variants use the 2:1:1 and 5:3:2 cracks, reversed and cross-product hedges, and other curve dates; the equity variants are new FICTIONAL market paths, including a sell order and a high-beta book.
- **Sides.** Each career carries a side tag (sell, buy, both or corporate), with a filter on the careers list. Each objective and study is also tagged, with a filter on the tasks tab.
- **Separation.** Trader careers have separate tabs for Calculation tasks (objectives), Theory (concepts, LaTeX formulas, common mistakes, sourced reading), Case studies, and Market watch.
- **Market watch.** A per-career playbook covers what to watch, why it matters, three digest steps and the metric to compute. Live headlines are tagged by keyword. Event dates are never stored; each item links the official calendar.

## Reason

Mastery needs repetition under changed circumstances, and graded hedging needs real risk numbers computed in code. A chat is how traders actually meet their problems, but the model must never produce a number, so it only judges resolution against facts computed in code.

## Alternatives

- A separate trading page outside the sheet. Rejected, because the user asked for one integrated workspace.
- Letting Claude grade trades. Rejected, because the model never does arithmetic.
- Copying FOMC and CPI dates into the app. Rejected, because the dates go stale; the official calendars are linked instead.

## Not yet verified

The live Claude counterparty and the written stages need a signed-in session. The browser pilot covered sign-out behaviour, and the scripted fallback is covered by unit tests.
