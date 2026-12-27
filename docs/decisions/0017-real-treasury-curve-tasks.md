# 0017 Real rates tasks from stored Treasury curve snapshots

Context: The rigour plan (docs/plans/rigour-plan.md) found that every rates problem used invented curves.

Choice: Rates tasks read a stored snapshot of the official U.S. Treasury daily par yield curve CSV. A JSON file beside it records the URL, fetch time and SHA-256 hash, and loading fails if the hash differs. Tasks built this way use `market_only` specs, which are never labelled FICTIONAL, and every yield cell links to Treasury. The only invented input is the position size, and the brief says so. The first task, ust-flattener-dec26, sizes a DV01-neutral 2-year hedge for a 10-year bought on 15 Dec 2026 and marks it on 24 Dec 2026.

Reason: Real data gives real gold answers, and a stored snapshot keeps answers stable and replayable. The live fetcher's host allow-list stays unchanged for now.

Alternatives: Fetching live on each request (answers would drift, and home.treasury.gov would join the allow-list); FRED series (an extra key, and the same data at one remove).

Update 27 Dec 2026: the second task, ust-10s30s-dec26, uses the same snapshot (3 to 15 Dec 2026). It measures DV01 by bumping yields and marks the trade by full revaluation, so the learner sees the convexity a DV01-neutral steepener is short.

Update 27 Dec 2026: the third task, ust-2s5s-dec26, runs a DV01-neutral 2s5s steepener day by day from 3 to 24 Dec 2026 against a stop-loss, using IF and OR flags, to show a stop gapping past its limit.
