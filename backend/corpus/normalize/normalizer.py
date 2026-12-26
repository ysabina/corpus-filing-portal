"""Turn a raw companyfacts document into normalised fact rows (10-K annual only)."""

import json
from dataclasses import dataclass
from datetime import date

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from corpus.db import Fact, SourceRecord
from corpus.normalize.concept_map import ConceptMap, load_concept_map

ANNUAL_FORMS = {"10-K", "10-K/A"}


@dataclass(frozen=True)
class ParsedFact:
    concept: str
    raw_tag: str
    period_start: date | None
    period_end: date
    value: float
    unit: str
    form: str
    filed_at: date
    accession: str


def _is_annual(start: date, end: date) -> bool:
    return 350 <= (end - start).days <= 380


def parse_companyfacts(doc: dict, cmap: ConceptMap) -> list[ParsedFact]:
    by_tag = cmap.by_tag()
    out: list[ParsedFact] = []
    for tag, body in doc.get("facts", {}).get("us-gaap", {}).items():
        spec = by_tag.get(tag)
        if spec is None:
            continue
        units = body.get("units", {})
        usd = units.get("USD")
        if usd is None:
            continue
        for row in usd:
            if row.get("form") not in ANNUAL_FORMS:
                continue
            end = date.fromisoformat(row["end"])
            start = date.fromisoformat(row["start"]) if row.get("start") else None
            if spec.kind == "duration":
                if start is None or not _is_annual(start, end):
                    continue
            elif start is not None:
                continue
            out.append(ParsedFact(spec.name, tag, start, end, float(row["val"]) * spec.sign,
                                  "USD", row["form"], date.fromisoformat(row["filed"]),
                                  row["accn"]))
    return out


def normalise(session: Session, entity_id: int, rec: SourceRecord,
              cmap: ConceptMap | None = None) -> int:
    """Insert facts idempotently. Returns number of new rows."""
    cmap = cmap or load_concept_map()
    from corpus.ingest.rawstore import read_record
    doc = json.loads(read_record(rec.path, rec.sha256))
    parsed = parse_companyfacts(doc, cmap)
    if not parsed:
        return 0
    rows = [
        dict(entity_id=entity_id, concept=p.concept, raw_tag=p.raw_tag,
             period_start=p.period_start, period_end=p.period_end, value=p.value, unit=p.unit,
             source="edgar_companyfacts", form=p.form, filed_at=p.filed_at,
             accession=p.accession, source_record_id=rec.id,
             concept_map_version=cmap.version)
        for p in parsed
    ]
    inserted = 0
    for i in range(0, len(rows), 1000):
        stmt = insert(Fact).values(rows[i:i + 1000]).on_conflict_do_nothing(
            constraint="uq_fact_identity").returning(Fact.id)
        inserted += len(session.execute(stmt).all())
    link_restatements(session, entity_id)
    return inserted


def link_restatements(session: Session, entity_id: int) -> None:
    """Link a fact to the earlier-filed fact it supersedes, only when the value changed.

    Re-reporting the same number as a comparative column in a later 10-K is not a restatement.
    """
    facts = session.scalars(
        select(Fact).where(Fact.entity_id == entity_id).order_by(
            Fact.raw_tag, Fact.period_start, Fact.period_end, Fact.filed_at, Fact.id)
    ).all()
    prev: Fact | None = None
    for f in facts:
        same_key = prev is not None and (prev.raw_tag, prev.period_start, prev.period_end) == (
            f.raw_tag, f.period_start, f.period_end)
        if not same_key:
            prev = f
            continue
        assert prev is not None
        if f.value != prev.value:
            if f.restates_id is None:
                f.restates_id = prev.id
            prev = f
