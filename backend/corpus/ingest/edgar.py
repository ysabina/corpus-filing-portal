"""EDGAR companyfacts ingestion. Raw responses are stored unchanged with a SHA-256 hash."""

import hashlib
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from corpus.db import Entity, SourceRecord
from corpus.ingest.fetcher import Fetcher

PILOT_COMPANIES = {
    "0000320193": "AAPL",
    "0000789019": "MSFT",
    "0000021344": "KO",
    "0000104169": "WMT",
    "0000320187": "NKE",
}


def companyfacts_url(cik: str) -> str:
    return f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik}.json"


def submissions_url(cik: str) -> str:
    return f"https://data.sec.gov/submissions/CIK{cik}.json"


def store_raw(session: Session, raw_dir: Path, source: str, url: str, body: bytes) -> SourceRecord:
    """Insert a raw record, or return the existing one with the same hash (idempotent)."""
    digest = hashlib.sha256(body).hexdigest()
    existing = session.scalar(select(SourceRecord).where(SourceRecord.sha256 == digest))
    if existing:
        return existing
    raw_dir.mkdir(parents=True, exist_ok=True)
    path = raw_dir / f"{digest}.json"
    if not path.exists():
        path.write_bytes(body)
    rec = SourceRecord(source=source, url=url, fetched_at=datetime.now(UTC), sha256=digest,
                       accession=None, path=str(path))
    session.add(rec)
    session.flush()
    return rec


def upsert_entity(session: Session, cik: str, name: str, ticker: str | None,
                  sic: str | None, is_synthetic: bool = False) -> Entity:
    ent = session.scalar(select(Entity).where(Entity.cik == cik))
    if ent is None:
        ent = Entity(cik=cik, name=name, ticker=ticker, sic=sic, is_synthetic=is_synthetic)
        session.add(ent)
        session.flush()
    return ent


def fetch_company(session: Session, fetcher: Fetcher, raw_dir: Path, cik: str,
                  ticker: str) -> tuple[Entity, SourceRecord]:
    import json

    sub_body = fetcher.get(submissions_url(cik))
    store_raw(session, raw_dir, "edgar_submissions", submissions_url(cik), sub_body)
    sub = json.loads(sub_body)
    ent = upsert_entity(session, cik, sub.get("name", ticker), ticker, sub.get("sic"))
    facts_body = fetcher.get(companyfacts_url(cik))
    rec = store_raw(session, raw_dir, "edgar_companyfacts", companyfacts_url(cik), facts_body)
    return ent, rec
