"""Delayed market data from Yahoo Finance through yfinance.

Yahoo's API is for personal use only and is unofficial, so:
- every quote is saved unchanged as a source_record (source "yahoo_finance") before use;
- quotes are cached for 15 minutes and labelled delayed with their market time;
- a quote is never written to the fact table and never overrides a filing value;
- when Yahoo fails, callers get None and the app keeps working from filings alone.
"""

import json
import logging
from datetime import UTC, datetime, timedelta
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from corpus.db import MarketQuote
from corpus.ingest.edgar import store_raw

log = logging.getLogger(__name__)
TTL = timedelta(minutes=15)
PROFILE_KEYS = ("longName", "sector", "industry", "website", "fullTimeEmployees", "country", "exchange",
                "fiftyTwoWeekLow", "fiftyTwoWeekHigh", "trailingPE", "dividendYield", "longBusinessSummary")


def _num(x) -> float | None:
    try:
        f = float(x)
    except (TypeError, ValueError):
        return None
    return f if f == f and abs(f) != float("inf") else None  # drop NaN and inf


def yahoo_symbol(ticker: str) -> str:
    return ticker.replace(".", "-").upper()


def get_quote(session: Session, raw_dir: Path, ticker: str, force: bool = False, _yf=None) -> MarketQuote | None:
    sym = yahoo_symbol(ticker)
    cached = session.scalar(select(MarketQuote).where(MarketQuote.ticker == sym).order_by(MarketQuote.fetched_at.desc()).limit(1))
    now = datetime.now(UTC)
    if cached and not force and now - cached.fetched_at < TTL:
        return cached
    try:
        yf = _yf or __import__("yfinance")
        info = yf.Ticker(sym).info or {}
    except Exception as e:  # network, rate limit, schema change
        log.warning("yahoo quote failed for %s: %s", sym, e)
        return cached
    price = _num(info.get("currentPrice") or info.get("regularMarketPrice"))
    if price is None:
        return cached
    url = f"https://query1.finance.yahoo.com/v10/finance/quoteSummary/{sym}"
    rec = store_raw(session, raw_dir, "yahoo_finance", url, json.dumps(info, sort_keys=True, default=str).encode())
    t = info.get("regularMarketTime")
    q = MarketQuote(ticker=sym, fetched_at=now, market_time=datetime.fromtimestamp(t, UTC) if isinstance(t, (int, float)) else None,
                    price=price, previous_close=_num(info.get("regularMarketPreviousClose") or info.get("previousClose")),
                    currency=info.get("currency"), market_cap=_num(info.get("marketCap")),
                    shares=_num(info.get("sharesOutstanding")), beta=_num(info.get("beta")),
                    profile={k: info.get(k) for k in PROFILE_KEYS if info.get(k) is not None}, source_record_id=rec.id)
    session.add(q)
    session.flush()
    return q


def quote_dict(q: MarketQuote | None) -> dict | None:
    if q is None:
        return None
    p, pc = _num(q.price), _num(q.previous_close)
    return {"quote_id": q.id, "ticker": q.ticker, "price": p, "previous_close": pc, "change_pct": (p / pc - 1) if p and pc else None,
            "currency": q.currency, "market_cap": _num(q.market_cap), "shares": _num(q.shares), "beta": _num(q.beta),
            "market_time": q.market_time.isoformat() if q.market_time else None, "fetched_at": q.fetched_at.isoformat(),
            "source": "Yahoo Finance via yfinance, delayed, personal use", "source_record_id": q.source_record_id,
            "profile": q.profile or {}}


_hist_cache: dict[tuple[str, str], tuple[datetime, list]] = {}


def history(ticker: str, period: str = "1y", _yf=None) -> list[dict]:
    """Daily closes for a chart. Cached in memory for the TTL; display only, never graded."""
    sym = yahoo_symbol(ticker)
    key = (sym, period)
    hit = _hist_cache.get(key)
    if hit and datetime.now(UTC) - hit[0] < TTL:
        return hit[1]
    try:
        yf = _yf or __import__("yfinance")
        h = yf.Ticker(sym).history(period=period, interval="1d", auto_adjust=False)
        rows = [{"date": i.date().isoformat(), "close": round(float(c), 4)} for i, c in zip(h.index, h["Close"], strict=False) if c == c]
    except Exception as e:
        log.warning("yahoo history failed for %s: %s", sym, e)
        return hit[1] if hit else []
    _hist_cache[key] = (datetime.now(UTC), rows)
    return rows


_movers_cache: dict[str, tuple[datetime, list]] = {}
MOVER_LISTS = {"gainers": "day_gainers", "losers": "day_losers", "active": "most_actives"}


def movers(kind: str, count: int = 25, _yf=None) -> list[dict]:
    if kind not in MOVER_LISTS:
        raise ValueError(kind)
    hit = _movers_cache.get(kind)
    if hit and datetime.now(UTC) - hit[0] < TTL:
        return hit[1]
    try:
        yf = _yf or __import__("yfinance")
        res = yf.screen(MOVER_LISTS[kind], count=count)
        rows = [{"ticker": x.get("symbol"), "name": x.get("shortName") or x.get("longName"),
                 "price": _num(x.get("regularMarketPrice")), "change_pct": (_num(x.get("regularMarketChangePercent")) or 0) / 100,
                 "market_cap": _num(x.get("marketCap"))} for x in res.get("quotes", []) if x.get("symbol")]
    except Exception as e:
        log.warning("yahoo screen failed for %s: %s", kind, e)
        return hit[1] if hit else []
    _movers_cache[kind] = (datetime.now(UTC), rows)
    return rows
