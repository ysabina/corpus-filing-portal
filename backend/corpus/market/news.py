"""Filing news: the latest 8-K current reports from EDGAR's public feed.

8-Ks are how US companies announce material events (deals, results, executive changes), so they are
first-hand news with an accession number. The feed is fetched through the allow-listed fetcher and
kept in memory for 15 minutes. Entries are parsed as data only; no text is rendered as HTML.
"""

from __future__ import annotations

import html
import re
import time
import xml.etree.ElementTree as ET

FEED = ("https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K&company=&dateb=&owner=include"
        "&start=0&count=40&output=atom")
NS = {"a": "http://www.w3.org/2005/Atom"}
TTL = 15 * 60
_cache: dict[str, tuple[float, list[dict]]] = {}

TITLE = re.compile(r"^(?P<form>[\w/-]+) - (?P<name>.+?) \((?P<cik>\d{10})\) \((?P<role>[^)]+)\)$")
ITEM = re.compile(r"Item (\d+\.\d+):\s*([^\n<]+)")
FILED = re.compile(r"Filed:</b>\s*(\d{4}-\d{2}-\d{2})")
ACC = re.compile(r"AccNo:</b>\s*([\d-]+)")


def parse(xml: bytes) -> list[dict]:
    root = ET.fromstring(xml)
    out, seen = [], set()
    for e in root.findall("a:entry", NS):
        m = TITLE.match((e.findtext("a:title", "", NS) or "").strip())
        if not m or m["role"] != "Filer":
            continue
        summ = html.unescape(e.findtext("a:summary", "", NS) or "")
        acc = ACC.search(summ)
        if not acc or acc[1] in seen:
            continue
        seen.add(acc[1])
        link = e.find("a:link", NS)
        href = link.get("href", "") if link is not None else ""
        if not href.startswith("https://www.sec.gov/"):
            continue
        filed = FILED.search(summ)
        out.append({"company": m["name"].title() if m["name"].isupper() else m["name"], "cik": m["cik"],
                    "form": m["form"], "accession": acc[1], "filed": filed[1] if filed else None,
                    "items": [{"code": c, "label": t.strip()} for c, t in ITEM.findall(summ) if c != "9.01"],
                    "url": href})
    return out


def latest(fetcher, now: float | None = None) -> dict:
    now = now or time.time()
    hit = _cache.get("8k")
    if hit and now - hit[0] < TTL:
        return {"items": hit[1], "fetched_at": hit[0], "source": "SEC EDGAR latest 8-K filings"}
    items = parse(fetcher.get(FEED))
    _cache["8k"] = (now, items)
    return {"items": items, "fetched_at": now, "source": "SEC EDGAR latest 8-K filings"}
