"""Assign problems to companies by data availability, build them, and grade submissions."""
from dataclasses import asdict
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from corpus.challenges.framework import Built, check
from corpus.challenges.problems import BY_ID, CATALOGUE, Spec
from corpus.challenges.tex import with_tex
from corpus.db import Entity
from corpus.learning.lessons import Missing, make_ctx
from corpus.normalize.concept_map import load_concept_map
from corpus.statements.selection import fiscal_year_ends, load_facts

DIFF_ORDER = {"Easy": 0, "Medium": 1, "Hard": 2, "Expert": 3}


def data_scores(session: Session, as_of: date) -> list[tuple[Entity, int, int]]:
    """Share of mapped concepts reported over the last five fiscal years, per real company."""
    cmap = load_concept_map()
    out = []
    for e in session.scalars(select(Entity).where(Entity.is_synthetic.is_(False))):
        f = load_facts(session, e.id, as_of)
        ps = fiscal_year_ends(f, 5)
        n = sum(1 for c in cmap.concepts for d in ps if (c, d) in f)
        out.append((e, n, len(cmap.concepts) * max(len(ps), 1)))
    return sorted(out, key=lambda x: (x[1] / x[2], x[0].ticker or ""))


def _has(session: Session, e: Entity, spec: Spec, as_of: date) -> bool:
    f = load_facts(session, e.id, as_of)
    ps = fiscal_year_ends(f, 100)
    if len(ps) < 2:
        return False
    return all((c, ps[-1]) in f for c in spec.requires)


def assign(session: Session, spec: Spec, as_of: date) -> tuple[Entity | None, float | None]:
    """Easy uses the least data-rich company that can support the problem; Hard uses the richest."""
    if spec.fictional:
        ent = session.scalar(select(Entity).where(Entity.is_synthetic.is_(True)).order_by(Entity.id))
        return ent, None
    ranked = data_scores(session, as_of)
    k = DIFF_ORDER[spec.difficulty]
    if k == 0:
        order = ranked
    elif k == 2:
        order = list(reversed(ranked))
    else:  # medium: start from the middle
        mid = len(ranked) // 2
        order = sorted(ranked, key=lambda x: abs(ranked.index(x) - mid))
    for e, n, tot in order:
        if _has(session, e, spec, as_of):
            return e, n / tot
    return None, None


def build(session: Session, spec: Spec, ent: Entity, as_of: date) -> Built:
    ctx = make_ctx(session, ent.id, ent.name, ent.is_synthetic, as_of)
    return spec.builder(ctx)  # type: ignore[operator]


def public(spec: Spec, built: Built, ent: Entity, coverage: float | None, as_of: date) -> dict:
    return {
        "id": spec.id, "title": built.title, "difficulty": spec.difficulty, "track": spec.track, "pattern": spec.pattern,
        "fictional": spec.fictional, "unlocks": spec.unlocks, "as_of": as_of.isoformat(),
        "company": {"cik": ent.cik, "name": ent.name, "ticker": ent.ticker, "is_synthetic": ent.is_synthetic},
        "data_coverage": coverage, "brief": built.brief, "cells": built.cells, "col_widths": built.col_widths,
        "targets": [{"addr": t.addr, "label": t.label, "fmt": t.fmt, "hint": t.hint} for t in built.targets],
        "background": built.background, "reference": with_tex(built.reference),
    }


def grade(built: Built, values: dict[str, float | None], reveal: bool) -> dict:
    results = []
    for t in built.targets:
        v = values.get(t.addr)
        ok = check(t, v)
        r = {"addr": t.addr, "label": t.label, "correct": ok, "submitted": v}
        if reveal or ok:
            r |= {"expected": t.expected, "solution": t.solution}
        results.append(r)
    solved = all(r["correct"] for r in results)
    out = {"solved": solved, "correct": sum(r["correct"] for r in results), "total": len(results), "results": results}
    if solved or reveal:
        out["interpretation"] = asdict(built.interpret({t.addr: t.expected for t in built.targets}))
    return out


def catalogue_list(session: Session, as_of: date) -> list[dict]:
    out = []
    for spec in sorted(CATALOGUE, key=lambda s: DIFF_ORDER[s.difficulty]):
        ent, cov = assign(session, spec, as_of)
        out.append({"id": spec.id, "title": spec.title, "difficulty": spec.difficulty, "track": spec.track,
                    "pattern": spec.pattern, "fictional": spec.fictional, "unlocks": spec.unlocks,
                    "company": ({"cik": ent.cik, "name": ent.name, "ticker": ent.ticker, "is_synthetic": ent.is_synthetic} if ent else None),
                    "data_coverage": cov})
    return out


def get(session: Session, pid: str, as_of: date, cik: str | None = None) -> tuple[Spec, Built, Entity, float | None]:
    spec = BY_ID[pid]
    if cik:
        ent = session.scalar(select(Entity).where(Entity.cik == cik))
        cov = None
        if ent is None:
            raise Missing(f"no company {cik}")
    else:
        ent, cov = assign(session, spec, as_of)
        if ent is None:
            raise Missing("no company has the data this problem needs")
    return spec, build(session, spec, ent, as_of), ent, cov
