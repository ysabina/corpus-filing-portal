
"""The company catalogue: every SEC ticker, S&P 500 membership, and on-demand loading of filings.

Sources, each stored unchanged as a source_record:
- SEC company_tickers_exchange.json: CIK, name, ticker and exchange for every filer.
- Wikipedia "List of S&P 500 companies": membership, GICS sector and sub-industry (CC BY-SA).
  Used only to group and label companies; no financial number comes from it.
"""

import json
import re
from datetime import UTC, datetime
from html.parser import HTMLParser
from pathlib import Path

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from corpus.db import CatalogCompany, Entity, Fact
from corpus.ingest.edgar import fetch_company, store_raw
from corpus.ingest.fetcher import Fetcher
from corpus.normalize.normalizer import normalise

TICKERS_URL = "https://www.sec.gov/files/company_tickers_exchange.json"
SP500_URL = "https://en.wikipedia.org/wiki/List_of_S%26P_500_companies"


def sync_tickers(session: Session, fetcher: Fetcher, raw_dir: Path) -> int:
    body = fetcher.get(TICKERS_URL)
    rec = store_raw(session, raw_dir, "sec_company_tickers", TICKERS_URL, body)
    data = json.loads(body)
    fields = data["fields"]
    existing = {c.cik: c for c in session.scalars(select(CatalogCompany))}
    seen: set[str] = set()
    n = 0
    for row in data["data"]:
        r = dict(zip(fields, row, strict=False))
        cik = str(r["cik"]).zfill(10)
        if cik in seen:  # one row per company: the first listed ticker is the primary share class
            continue
        seen.add(cik)
        c = existing.get(cik)
        if c is None:
            c = CatalogCompany(cik=cik, ticker=r["ticker"], name=r["name"], exchange=r.get("exchange"), source_record_id=rec.id)
            session.add(c)
            n += 1
        else:
            c.ticker, c.name, c.exchange = r["ticker"], r["name"], r.get("exchange")
    session.flush()
    return n


class _TableParser(HTMLParser):
    """Reads the first table with id="constituents" into rows of cell text."""

    def __init__(self) -> None:
        super().__init__()
        self.in_table = False
        self.depth = 0
        self.rows: list[list[str]] = []
        self.cell: list[str] | None = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "table" and a.get("id") == "constituents":
            self.in_table, self.depth = True, 1
        elif self.in_table and tag == "table":
            self.depth += 1
        elif self.in_table and tag == "tr":
            self.rows.append([])
        elif self.in_table and tag in ("td", "th"):
            self.cell = []

    def handle_endtag(self, tag):
        if self.in_table and tag == "table":
            self.depth -= 1
            if self.depth == 0:
                self.in_table = False
        elif self.in_table and tag in ("td", "th") and self.cell is not None:
            self.rows[-1].append(" ".join("".join(self.cell).split()))
            self.cell = None

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)


def parse_sp500(html: str) -> list[dict]:
    p = _TableParser()
    p.feed(html)
    head, *body = [r for r in p.rows if r]
    idx = {h: i for i, h in enumerate(head)}
    need = ["Symbol", "Security", "GICS Sector", "GICS Sub-Industry", "CIK"]
    if any(k not in idx for k in need):
        raise ValueError(f"S&P 500 table layout changed: {head}")
    return [{"ticker": r[idx["Symbol"]], "name": r[idx["Security"]], "sector": r[idx["GICS Sector"]],
             "industry": r[idx["GICS Sub-Industry"]], "cik": r[idx["CIK"]].zfill(10)} for r in body if len(r) >= len(head)]


def sync_sp500(session: Session, fetcher: Fetcher, raw_dir: Path) -> int:
    body = fetcher.get(SP500_URL)
    store_raw(session, raw_dir, "wikipedia_sp500", SP500_URL, body)
    rows = parse_sp500(body.decode("utf-8"))
    if len(rows) < 450:
        raise ValueError(f"expected about 500 constituents, parsed {len(rows)}")
    session.query(CatalogCompany).update({CatalogCompany.in_sp500: False})
    n = 0
    for r in rows:
        c = session.get(CatalogCompany, r["cik"])
        if c is None:  # listed on the index but missing from the SEC ticker file: add it from the index row
            c = CatalogCompany(cik=r["cik"], ticker=r["ticker"].replace(".", "-"), name=r["name"])
            session.add(c)
        c.in_sp500, c.sector, c.industry = True, r["sector"], r["industry"]
        n += 1
    session.flush()
    return n


def load_company(session: Session, fetcher: Fetcher, raw_dir: Path, cik: str) -> dict:
    """Fetch and normalise one company's filings. Idempotent: re-running adds no duplicate facts."""
    c = session.get(CatalogCompany, cik)
    if c is None:
        raise KeyError(cik)
    try:
        ent, rec = fetch_company(session, fetcher, raw_dir, cik, c.ticker)
        if ent.ticker is None:
            ent.ticker = c.ticker
        new = normalise(session, ent.id, rec)
        total = session.scalar(select(func.count()).select_from(Fact).where(Fact.entity_id == ent.id)) or 0
        c.load_status = "loaded" if total else "failed"
        c.load_detail = None if total else "No annual 10-K facts matched the concept map."
        c.loaded_at = datetime.now(UTC)
        session.flush()
        return {"cik": cik, "ticker": c.ticker, "new_facts": new, "facts": total, "status": c.load_status}
    except Exception as e:  # recorded on the row so the catalogue can say why
        c.load_status, c.load_detail = "failed", f"{type(e).__name__}: {e}"[:500]
        session.flush()
        return {"cik": cik, "ticker": c.ticker, "new_facts": 0, "facts": 0, "status": "failed", "detail": c.load_detail}


def search(session: Session, q: str = "", sp500: bool | None = None, sector: str | None = None,
           loaded: bool | None = None, limit: int = 50, offset: int = 0) -> tuple[int, list[CatalogCompany]]:
    stmt = select(CatalogCompany)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(CatalogCompany.ticker.ilike(q.strip()), CatalogCompany.ticker.ilike(like), CatalogCompany.name.ilike(like)))
    if sp500 is not None:
        stmt = stmt.where(CatalogCompany.in_sp500.is_(sp500))
    if sector:
        stmt = stmt.where(CatalogCompany.sector == sector)
    if loaded is not None:
        stmt = stmt.where((CatalogCompany.load_status == "loaded") if loaded else (CatalogCompany.load_status != "loaded"))
    total = session.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    exact = func.lower(CatalogCompany.ticker) == q.strip().lower() if q else None
    order = [exact.desc()] if exact is not None else []
    rows = list(session.scalars(stmt.order_by(*order, CatalogCompany.in_sp500.desc(), CatalogCompany.ticker).limit(limit).offset(offset)))
    return total, rows


def entity_for(session: Session, cik: str) -> Entity | None:
    return session.scalar(select(Entity).where(Entity.cik == cik))


_HOST = re.compile(r"^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$")


def domain_of(website: str | None) -> str | None:
    """Bare host of a company website, for logo lookups. Anything odd returns None."""
    if not website:
        return None
    from urllib.parse import urlparse
    w = website.strip().lower()
    host = urlparse(w if "://" in w else "https://" + w).hostname or ""
    host = host.removeprefix("www.")
    return host if _HOST.match(host) and len(host) <= 253 else None
