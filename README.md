# Corpus: filing-to-lesson portal (pilot)

Builds clean financial statements from SEC filings, traces every number to its source, and shows them in a spreadsheet interface. Educational use only, not investment advice.

## What the pilot does
- Ingests 10-K data from SEC EDGAR (`submissions` and `companyfacts`) for AAPL, MSFT, KO, WMT and NKE through an allow-listed, rate-limited fetcher. Raw responses are stored unchanged with SHA-256 hashes, and re-running ingestion adds no duplicates.
- Normalises XBRL tags to canonical concepts with a versioned YAML map (`backend/corpus/normalize/concept_map.yaml`), keeps every restated version, and answers every query `as_of` a date.
- Runs integrity checks on every period and withholds any period that fails.
- Computes ratios in code, including a DuPont decomposition that must equal ROE.
- Generates seeded fictional companies whose statements pass every check by construction. They are always labelled FICTIONAL.
- Front end: a spreadsheet workbook with Income Statement, Balance Sheet, Cash Flow, Ratios and Integrity Checks sheets. Click any number to see its XBRL tag, accession number, filing date and a link to the filing.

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
- `GET /healthz`, `GET /readyz`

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
