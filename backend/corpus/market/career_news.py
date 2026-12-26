"""Career news from Yahoo Finance via yfinance, for personal study.

Each career has a few tickers. Headlines are cached for 30 minutes, links and thumbnails are kept
only when they are https on Yahoo hosts, and text is returned as plain data, never as HTML.
"""

from __future__ import annotations

import html
import re
import time
from urllib.parse import urlparse

TTL = 30 * 60
IMG_HOSTS = {"s.yimg.com", "media.zenfs.com"}
_cache: dict[str, tuple[float, list[dict]]] = {}


def _safe(url: str | None, hosts: set[str] | None = None) -> str:
    if not url:
        return ""
    u = urlparse(url)
    if u.scheme != "https" or not u.hostname:
        return ""
    if hosts is not None and u.hostname not in hosts:
        return ""
    return url


def _item(raw: dict, ticker: str) -> dict | None:
    c = raw.get("content") or raw
    title = (c.get("title") or "").strip()
    link = _safe((c.get("canonicalUrl") or {}).get("url") or (c.get("clickThroughUrl") or {}).get("url"))
    if not title or not link:
        return None
    thumb = ""
    res = (c.get("thumbnail") or {}).get("resolutions") or []
    for r in sorted(res, key=lambda r: r.get("width", 0)):
        if r.get("width", 0) >= 170:
            thumb = _safe(r.get("url"), IMG_HOSTS)
            break
    return {"title": title[:200], "summary": html.unescape(re.sub(r"<[^>]+>", " ", c.get("summary") or "")).strip()[:300], "date": c.get("pubDate") or "",
            "provider": ((c.get("provider") or {}).get("displayName") or "Yahoo Finance")[:60],
            "url": link, "image": thumb, "ticker": ticker}


def for_tickers(key: str, tickers: list[str], loader=None) -> list[dict]:
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < TTL:
        return hit[1]
    if loader is None:
        import yfinance as yf

        def loader(t: str) -> list[dict]:
            return yf.Ticker(t).news or []
    out, seen = [], set()
    for t in tickers:
        try:
            raws = loader(t)
        except Exception:  # noqa: BLE001 - one bad ticker should not sink the feed
            continue
        for r in raws[:6]:
            it = _item(r, t)
            if it and it["title"] not in seen:
                seen.add(it["title"])
                out.append(it)
    out.sort(key=lambda i: i["date"], reverse=True)
    out = out[:12]
    if out:
        _cache[key] = (time.time(), out)
    return out
