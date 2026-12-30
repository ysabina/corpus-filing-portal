# Corpus: filing-to-lesson portal

Corpus lets you explore what finance careers involve day to day by doing the work: desk chats, timed cases, graded spreadsheet tasks and mock interviews for 15 roles. Every number comes from SEC filings or official market data and traces back to its source. It is for education only, and nothing in it is investment advice.

Live: [corpus-lemon-delta.vercel.app](https://corpus-lemon-delta.vercel.app) (API: [corpus-api-tan.vercel.app](https://corpus-api-tan.vercel.app/healthz)).


## Screenshots

| | |
| --- | --- |
| ![Company workspace](docs/screenshot-companies.png) Company workspace: price, filings and the analysis tree | ![Company workspace, dark](docs/screenshot-companies-dark.png) The same page in dark mode |
| ![Problem list](docs/screenshot-problems.png) Problems ranked by data coverage | ![Problem workspace](docs/screenshot-workspace.png) Solving a problem in the sheet |
| ![Story](docs/screenshot-story.png) Line-art story behind a formula | ![Company picture](docs/screenshot-picture.png) Company picture |
| ![Workbook](docs/screenshot-workbook.png) Workbook with traced figures | ![Collapsed menu](docs/screenshot-collapsed.png) Collapsed menu |
| ![Your analysis](docs/screenshot-analysis.png) Companies analyzed, score and breakdown | ![Sign in](docs/screenshot-signin.png) Sign-in |

## Main features

### Explore what finance jobs are really like

This is the core of Corpus: you pick a career and learn the job by doing its work.

- 15 roles: rates, FX, energy commodities and equity execution trading, credit analysis, M&A, equity research, private equity, FP&A, project finance, valuation advisory, leveraged finance, restructuring, market risk and portfolio analysis.
- Each role explains the job, a typical day, what you deliver and the skills it tests, and lays out a roadmap of objectives, problems, simulation cases and case studies.
- Episodes play out as a team chat with your desk. Your replies move your standing with the boss and four traits, and each episode ends with a real task to solve.
- Timed simulations hand you the sheets a junior would build and ask you to make the call. They are graded in code, with a debrief from your manager.
- Skill drills, theory pages, spoken mock interviews and a dashboard of market news for your role, with why each item matters and how to read it.
- Scenes use real stock photographs (CC0 or CC BY / BY-SA), credited on each one.

### Real data, traced to source
- SEC EDGAR 10-K data goes through an allow-listed, rate-limited fetcher. Raw responses are stored unchanged with SHA-256 hashes, and re-running ingestion adds no duplicates.
- XBRL tags map to canonical concepts through a versioned YAML file (`backend/corpus/normalize/concept_map.yaml`). Every restated version is kept, and every query runs `as_of` a date.
- Integrity checks run on every period, and a period that fails is withheld.
- Market tasks use official snapshots: US Treasury yield curves, Federal Reserve H.10 exchange rates and FRED series (S&P 500, VIX, SOFR, 3-month bill). Each file is kept with its URL, fetch time and hash.
- Seeded fictional companies and scenarios pass every check by construction and are always labelled FICTIONAL.

### Workbook
- Income Statement, Balance Sheet, Cash Flow, Ratios, Integrity Checks, Forecast and Backtest sheets. Click any number to see its XBRL tag, accession number, filing date and a link to the filing.
- The sheet takes formulas: SUM, NPV, IRR, PMT, LN, SQRT, NORM.S.DIST, NORM.S.INV and more, with cross-sheet references.
- On the Forecast sheet, change a driver to run a hypothetical scenario next to the original.

### Problems
- 69 graded spreadsheet problems from Easy to Expert across fixed income, FX, commodities, equities, banking, valuation, credit, FP&A, project finance and real options.
- Each problem starts with an analysis step: what is being asked, which method fits, and why. The sheet unlocks once you choose the method.
- The task sidebar has the formulas with notes on what each letter means, a guide to spreadsheet functions, hints, and a result card that explains what the answer means.
- Problems are grouped by knowledge area, and each one ends with a short thematic quiz and a suggestion for what to try next.

### Interactive graphs
- A Visualise button on every task plots sheet rows, one row against another, or any formula you type.
- Drag to pan and scroll to zoom. Hover for a readout, and click a curve to place a point that shows its slope and tangent. Every free letter in a formula gets a slider.
- The formula lab has presets for Black-Scholes values and Greeks, bond convexity, NPV and IRR, compounding, option payoffs and credit survival.
- Case study charts and the company picture use the same graphs.

### Assistant
- Explains the sheet using only given or solved numbers, and treats filing text as untrusted data.
- Ask for a graph and the reply includes one. The model only names rows or writes a formula, and the browser computes every plotted value.
- Works offline. Set `ANTHROPIC_API_KEY` (and optionally `ANTHROPIC_MODEL`) for model answers.

### Lessons and toolkit
- 15 lessons from time value of money to DCF and backtesting, built on the selected company's numbers and ending with quizzes graded in code.
- Toolkit calculators (PV, NPV, IRR, bond price and YTM, CAPM, WACC, DCF and more) show the formula and each step.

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

## Mock interviews

Interview scoring uses Claude (Anthropic API) when `ANTHROPIC_API_KEY` is set (see decision 0009), and falls back to a labelled rubric scorer otherwise. Scoring needs sign-in and is capped per user and per day.

## Tests

```bash
cd backend && uv run pytest -q && uv run ruff check corpus tests
```

```bash
cd frontend && npx tsc --noEmit && npx eslint components lib app
node scripts/verify-solutions.ts   # every solution formula, run in the sheet engine, must match the Python answer key
```

## Design decisions

Each decision has a short note in `docs/decisions/` covering the context, the choice, the reason and the alternatives.
