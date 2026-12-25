"""Public interface of the statements module."""

from dataclasses import dataclass
from datetime import date

from sqlalchemy.orm import Session

from corpus.statements.integrity import CheckResult, failed_periods, run_checks
from corpus.statements.layouts import LAYOUTS
from corpus.statements.ratios import RatioValue, compute_ratios
from corpus.statements.selection import Cell, fiscal_year_ends, load_facts


@dataclass
class StatementView:
    periods: list[date]
    unpublished: set[date]
    rows: list[dict]
    checks: list[CheckResult]


def _cell_json(cell: Cell | None) -> dict | None:
    if cell is None:
        return None
    return {"value": cell.value, "fact_id": cell.fact_id, "raw_tag": cell.raw_tag,
            "accession": cell.accession, "filed_at": cell.filed_at.isoformat(),
            "form": cell.form, "source": cell.source, "restated": cell.restated}


def build_statement(session: Session, entity_id: int, kind: str, as_of: date,
                    include_unpublished: bool = False) -> StatementView:
    facts = load_facts(session, entity_id, as_of)
    periods = fiscal_year_ends(facts)
    checks = run_checks(facts, periods)
    bad = failed_periods(checks)
    rows = []
    for r in LAYOUTS[kind]:
        cells = []
        for d in periods:
            hidden = d in bad and not include_unpublished
            if r.kind == "header":
                cells.append(None)
            elif r.kind == "derived":
                parts = [facts.get((c, d)) for _, c in r.formula]
                if hidden or any(p is None for p in parts):
                    cells.append(None)
                else:
                    cells.append({"value": sum(s * p.value for (s, _), p in zip(r.formula, parts, strict=True)),
                                  "derived": True,
                                  "inputs": [p.fact_id for p in parts if p]})
            else:
                cells.append(None if hidden else _cell_json(facts.get((r.key, d))))
        rows.append({"key": r.key, "label": r.label, "kind": r.kind, "bold": r.bold,
                     "formula": [[s, c] for s, c in r.formula], "cells": cells})
    return StatementView(periods, bad, rows, checks)


def build_ratios(session: Session, entity_id: int, as_of: date) -> tuple[list[date], dict[date, list[RatioValue]]]:
    facts = load_facts(session, entity_id, as_of)
    periods = fiscal_year_ends(facts)
    return periods, compute_ratios(facts, periods)
