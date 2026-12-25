"""Point-in-time fact selection. Every query takes an as_of date."""

from dataclasses import dataclass
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from corpus.db import Fact
from corpus.normalize.concept_map import load_concept_map


@dataclass(frozen=True)
class Cell:
    value: float
    fact_id: int
    raw_tag: str
    accession: str
    filed_at: date
    form: str
    source: str
    restated: bool  # True if this value superseded an earlier filed value for the period


FactTable = dict[tuple[str, date], Cell]


def load_facts(session: Session, entity_id: int, as_of: date) -> FactTable:
    """For each (concept, period_end), choose the latest filing on or before as_of.

    Ties within one filing go to the higher-priority tag in the concept map.
    """
    cmap = load_concept_map()
    rows = session.scalars(
        select(Fact).where(Fact.entity_id == entity_id, Fact.filed_at <= as_of)
    ).all()
    best: dict[tuple[str, date], Fact] = {}
    history: dict[tuple[str, date], set[float]] = {}
    for f in rows:
        key = (f.concept, f.period_end)
        history.setdefault(key, set()).add(float(f.value))
        cur = best.get(key)
        if cur is None:
            best[key] = f
            continue
        rank_new = (f.filed_at, -_priority(cmap, f), f.id)
        rank_cur = (cur.filed_at, -_priority(cmap, cur), cur.id)
        if rank_new > rank_cur:
            best[key] = f
    return {
        k: Cell(float(f.value), f.id, f.raw_tag, f.accession, f.filed_at, f.form, f.source,
                len(history[k]) > 1)
        for k, f in best.items()
    }


def _priority(cmap, f: Fact) -> int:
    spec = cmap.concepts.get(f.concept)
    return spec.tags.index(f.raw_tag) if spec and f.raw_tag in spec.tags else 0


def fiscal_year_ends(facts: FactTable, limit: int = 6) -> list[date]:
    ends = sorted({d for (c, d) in facts if c in ("net_income", "revenue")})
    return ends[-limit:]
