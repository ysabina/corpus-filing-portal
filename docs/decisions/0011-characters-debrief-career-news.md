# 0011 Characters, voice debrief, more careers and career news

## Context
Learners asked for more context in cases, a spoken debrief after simulations, more careers grouped by
department, news per career and a sense of progress through ranks.

## Choice
- Twelve careers, each with a department, offices, a character, side effects and a few tickers.
- Six new Professional problems (FRA, repo P&L, breakeven inflation, EV bridge, exchange ratio,
  precedents) and six new cases. Every case decision is still graded in code.
- Case illustrations are static images in `frontend/public/scenes/`, labelled "Illustration".
- `/v1/careers/{id}/news` reads Yahoo Finance headlines through yfinance, caches them for 30 minutes, keeps
  only https links and Yahoo-hosted thumbnails, and strips HTML. It is labelled for personal study.
- `/v1/cases/{id}/debrief` scores a spoken explanation 0 to 5 against a rubric built in code from the
  case's responsibilities and the correct call. Claude scores with a forced tool call when a key is set;
  otherwise a keyword rubric. Sign-in is needed and daily caps (20 per user, 300 site-wide) fail closed.
- The debrief score is shown separately and does not change the 50/30/20 simulation score.
- Characters are inline SVG, so they need no new dependency. The outfit changes at each rank.
- The ticker banner shows only on the dashboard.

## Alternatives
Generated portraits per rank (heavier, harder to keep consistent); a paid news API (licensing); folding
the debrief into the simulation score (would change past scores).
