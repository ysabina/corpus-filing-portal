# 0007 Company catalogue, market quotes and the analysis tree

## Context
The pilot covered five companies. Learners want to run every level of analysis on any large company, with a current price.

## Choice
- Catalogue: every SEC filer from `company_tickers_exchange.json` (about 7,900). S&P 500 membership and GICS sector come from the Wikipedia constituents table, used for membership only. Filings for S&P 500 members are preloaded (`corpus preload`, resumable); any other filer loads on demand from the UI.
- Prices: yfinance (Yahoo Finance, unofficial). Its own page says the Yahoo API is "intended for personal use only", so this is a personal study feature. Each quote is stored raw as a `source_record` with fetch time, cached for 15 minutes, and never written as a `fact`. Graded problems reuse the stored quote by id, so the answer key cannot move between load and submit.
- Analysis tree: problems grouped into five branches (profitability, cash, credit, valuation, projects) with prerequisite edges in our own DiGraph. Each node is built against the company; if data is missing the node says which line is missing.
- Implied projects: a past capex program is rebuilt from filings (capex above the base year), forecast from the pre-program trend, and backtested against reported CFO. This credits all CFO growth to the program, so it is an upper bound, and the problem says so.
- The guided ladder stays on the five pilot companies, so its levels do not shift as the catalogue grows.

## Alternatives
Paid price APIs (licensed, but cost a key); EDGAR-only with no price (no market checks); a fixed Fortune 500 list (not published as open data).
