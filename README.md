# Corpus: filing-to-lesson portal (pilot)

Builds clean financial statements from SEC filings, traces every number to its source, and shows them in a spreadsheet interface. Educational use only, not investment advice.

Live: [corpus-lemon-delta.vercel.app](https://corpus-lemon-delta.vercel.app) (API: [corpus-api-tan.vercel.app](https://corpus-api-tan.vercel.app/healthz)).


## Screenshots

| | |
| --- | --- |
| ![Company workspace](docs/screenshot-companies.png) Company workspace: price, filings and the analysis tree | ![Company workspace, dark](docs/screenshot-companies-dark.png) The same page in dark mode |
| ![Problem list](docs/screenshot-problems.png) Problems ranked by data coverage | ![Problem workspace](docs/screenshot-workspace.png) Solving a problem in the sheet |
| ![Story](docs/screenshot-story.png) Line-art story behind a formula | ![Company picture](docs/screenshot-picture.png) Company picture |
| ![Workbook](docs/screenshot-workbook.png) Workbook with traced figures | ![Collapsed menu](docs/screenshot-collapsed.png) Collapsed menu |
| ![Your analysis](docs/screenshot-analysis.png) Companies analyzed, score and breakdown | ![Sign in](docs/screenshot-signin.png) Sign-in |

## What the pilot does
- Ingests 10-K data from SEC EDGAR (`submissions` and `companyfacts`) for AAPL, MSFT, KO, WMT and NKE through an allow-listed, rate-limited fetcher. Raw responses are stored unchanged with SHA-256 hashes, and re-running ingestion adds no duplicates.
- Normalises XBRL tags to canonical concepts with a versioned YAML map (`backend/corpus/normalize/concept_map.yaml`), keeps every restated version, and answers every query `as_of` a date.
- Runs integrity checks on every period and withholds any period that fails.
- Computes ratios in code, including a DuPont decomposition that must equal ROE.
- Generates seeded fictional companies whose statements pass every check by construction. They are always labelled FICTIONAL.
- Front end: a spreadsheet workbook with Income Statement, Balance Sheet, Cash Flow, Ratios and Integrity Checks sheets. Click any number to see its XBRL tag, accession number, filing date and a link to the filing.

## Views
- **Workbook**: Income Statement, Balance Sheet, Cash Flow, Ratios, Integrity Checks, Forecast and Backtest sheets. On the Forecast sheet, select a driver (yellow and blue cells) and type a new value to run a hypothetical scenario.
- **Lessons**: 15 lessons from foundations to prediction: time value of money, annuities and perpetuities, linking the statements, working capital, DuPont, earnings quality, leverage and payout, operating leverage and break-even, payout policy, CAPM and Hamada, WACC, APV, DCF with sensitivity, driver-based forecasting, and backtesting. Each uses the selected company's numbers and ends with a quiz graded in code.
- **Toolkit**: PV, FV, NPV, IRR, annuities, loans, perpetuities, EAR, bond price and YTM, CAPM, Hamada, WACC, break-even and DCF, each showing its formula and steps.

## Run it
Quick start (after the first-time setup below): `./dev.sh`

```bash
# backend (needs PostgreSQL 15+ and uv)
cd backend
cp .env.example .env          # set DATABASE_URL and SEC_USER_AGENT (with a real email)
createdb corpus_pilot && createdb corpus_test
set -a; . ./.env; set +a
uv sync
uv run python -m corpus.cli ingest
uv run uvicorn corpus.api.main:app --port 8000

# front end
cd ../frontend && npm install && npm run dev   # http://localhost:3000
```
Tests: `cd backend && uv run pytest -q`.

## API (v1)
- `GET /v1/companies`, `GET /v1/companies/{cik}`
- `GET /v1/companies/{cik}/statements?type=income|balance|cashflow&as_of=YYYY-MM-DD&include_unpublished=false`
- `GET /v1/companies/{cik}/ratios?as_of=`
- `POST /v1/sandbox/companies` (fictional company from parameters)
- `GET /v1/toolkit`, `POST /v1/toolkit/{name}`
- `GET /v1/lessons?cik=`, `GET /v1/lessons/{id}?cik=&as_of=`, `POST /v1/quizzes/{id}/attempts`
- `POST /v1/forecasts`, `GET /v1/forecasts/{id}/backtest`
- `GET /healthz`, `GET /readyz`

## Forecast backtest (revenue, 3-year horizon, average sMAPE, lower is better)
| Company | Driver model | Last year's growth | No change |
| --- | --- | --- | --- |
| AAPL | 22.0% | 26.0% | 22.2% |
| MSFT | 9.0% | 11.6% | 21.3% |
| KO | 13.5% | 22.7% | 14.8% |
| WMT | 3.5% | 4.0% | 6.3% |
| NKE | 7.9% | 10.0% | 13.0% |

The model beats both baselines for every company, but only narrowly for Apple (22.0% against 22.2% for no change).

## Current integrity results (as of 2026-12-25)
| Company | Passed | Failed | Skipped |
| --- | --- | --- | --- |
| AAPL | 30 | 0 | 12 |
| MSFT | 30 | 0 | 12 |
| KO | 24 | 0 | 18 |
| WMT | 16 | 2 | 24 |
| NKE | 24 | 0 | 18 |

Walmart's two failures are real (cash held for sale during the Asda disposal). See `docs/decisions/0003-integrity-tolerance.md`.

## Next steps
See `docs/PLAN.md`.

## Problems, assistant and company picture

- Problems: 16 graded spreadsheet problems (Easy, Medium, Hard, Expert). Levels are assigned by data availability; Expert problems are FICTIONAL project finance, LBO and real options scenarios.
- Each problem has background popups with animations, a Reference box in the top right, hints, and a result card with decision and health labels.
- Assistant: explains the sheet using only solved or given numbers. Works offline; set `ANTHROPIC_API_KEY` (and optionally `ANTHROPIC_MODEL`) for model answers.
- Company picture: solving problems unlocks charts for the company.
- The Workbook is writable: type values or formulas (SUM, NPV, IRR, PMT and more, cross-sheet references).

![Problems](docs/screenshot-problems.png)
![Workspace](docs/screenshot-workspace.png)

## Companies and the analysis tree

```
cd backend && uv run python -m corpus.cli catalog-sync   # SEC filers + S&P 500 membership
uv run python -m corpus.cli preload                     # S&P 500 filings, safe to re-run
```

Open Companies in the menu: search any SEC filer, filter the S&P 500 by sector, or browse today's movers. A company page shows a delayed Yahoo Finance price (personal use, never stored as a fact), a one-year chart, 10-K figures and a tree of analyses that unlock as you solve them. See `docs/decisions/0007-catalogue-market-data-tree.md`.

## Deploy (Vercel + Neon)

Two Vercel projects: `backend/` (FastAPI, served by `backend/index.py`) and `frontend/` (Next.js, `CORPUS_API_URL` points at the API). The database is Neon Postgres from the Vercel marketplace, filled with `pg_dump` from the local database.

```
cd backend && vercel link --project corpus-api && vercel integration add neon
vercel env add SEC_USER_AGENT production    # name and real email
vercel env add RAW_DIR production           # /tmp/raw
vercel deploy --prod
cd ../frontend && vercel link --project corpus
vercel env add CORPUS_API_URL production    # the API URL
vercel deploy --prod
```

Production also sets `JWT_SECRET` (random, 32+ characters) and `RAW_STORE=blob`, and links the private Blob store `corpus-raw` (`vercel blob create-store corpus-raw --access private --yes`). Raw files are then kept in Blob, named by hash.

## Accounts

Signing in is optional. Anyone can browse and solve; signing in saves progress to the account so it follows you to other devices. Create the first admin from your terminal (the password is prompted, never passed as an argument):

```
cd backend
uv run python -m corpus.cli create-user --email you@example.com --role admin        # local database
(set -a; . ./.env.local; set +a; uv run python -m corpus.cli create-user --email you@example.com --role admin)  # live Neon database
```

Learners can do everything except load new filings, which needs an admin. Solving a step on one company marks the same step done on every other company's tree (shown as "Done on AMD"), and the Your analysis page scores your work: score = sum of levels solved per company, L1 = 1 to L4 = 4, counting only problems solved on that company. Company logos come from each company's website icon (`uv run python -m corpus.cli backfill-domains` fills websites from Yahoo). To let others sign up, set `SIGNUP_CODE` and share the code. See `docs/decisions/0008-raw-storage-and-login.md`.

## Careers and mock interviews

The Dashboard shows progress across problems, companies, cases and interviews. Careers covers eight roles (rates and FX trading, credit, M&A, equity research, private equity, FP&A, project finance and valuation advisory), each with the job, the skills it tests, fictional simulation cases graded in code, and a spoken mock interview.

Interview scoring uses the Perplexity Agent API when `PERPLEXITY_API_KEY` is set (see decision 0009), and falls back to a labelled rubric scorer otherwise. Scoring needs sign-in and is capped per user and per day.
