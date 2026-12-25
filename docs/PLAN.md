# Plan and assumptions

## Built in the pilot
Phase 0 (partial): repo, CI workflow, ruff, gitleaks pre-commit, decision notes, compose file.
Phase 1 (partial): source adapter for EDGAR JSON APIs, allow-list, rate limiter, retry with backoff, raw storage, five companies, idempotent re-ingestion.
Phase 2 (partial): concept map, point-in-time facts, restatement links, integrity checks, statements endpoint, synthetic generator.
Extra: ratios endpoint with DuPont, spreadsheet front end.

## Assumptions
- Fiscal year label is the calendar year of the period end (Walmart's year ending 31 Jan 2026 is FY2026, matching its own naming).
- Annual facts are 10-K or 10-K/A durations of 350 to 380 days.
- Total equity includes non-controlling interest when the filer reports that line.
- The newest filing on or before `as_of` wins; ties go to the higher-priority tag.

## Next, in order
1. Inline XBRL parser (source priority 1), which enables the net income IS vs CF check and custom tags.
2. Redis rate limiter, Celery ingestion jobs keyed by accession, MinIO raw store, Alembic migrations.
3. Docker compose with Nginx and three API replicas.
4. Phase 3: statement and ratio DAGs with incremental recomputation, then what-if mode in the spreadsheet.

## Open questions
- Should the five pilot companies stay, or would you prefer others (for example banks, which need a different statement layout)?
- For the cross-check provider (priority 4), do you have a preferred one?
