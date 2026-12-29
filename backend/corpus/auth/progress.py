"""Saved progress for signed-in users.

Merging is monotone so no device can undo another's work: solved and revealed stay true once
true, attempts take the larger count, and the solve details come from whichever copy is solved.
"""

from __future__ import annotations

import re
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from corpus.db import UserProgress

KEY_RX = re.compile(r"^[a-z0-9-]{1,60}(@[0-9]{10})?$")
MAX_ITEMS = 500
SOLVED_FIELDS = ("interpretation", "company", "ticker", "solvedAt")


def clean(d: dict) -> dict:
    out = {"solved": bool(d.get("solved")), "revealed": bool(d.get("revealed")),
           "attempts": max(0, min(int(d.get("attempts") or 0), 100000)), "kpi": bool(d.get("kpi"))}
    secs = d.get("bestSecs")
    if isinstance(secs, int | float) and 0 < secs < 10**6:
        out["bestSecs"] = int(secs)
    if out["solved"]:
        for k in SOLVED_FIELDS:
            if d.get(k) is not None:
                out[k] = d[k]
    return out


def merge(a: dict | None, b: dict) -> dict:
    a, b = clean(a or {}), clean(b)
    m = {"solved": a["solved"] or b["solved"], "revealed": a["revealed"] or b["revealed"],
         "attempts": max(a["attempts"], b["attempts"]), "kpi": a["kpi"] or b["kpi"]}
    best = [x["bestSecs"] for x in (a, b) if "bestSecs" in x]
    if best:
        m["bestSecs"] = min(best)
    src = a if a["solved"] else b if b["solved"] else {}
    for k in SOLVED_FIELDS:
        if k in src:
            m[k] = src[k]
    return m


def load(s: Session, user_id: int) -> dict[str, dict]:
    return {r.key: r.data for r in s.scalars(select(UserProgress).where(UserProgress.user_id == user_id))}


def save(s: Session, user_id: int, items: dict[str, dict]) -> dict[str, dict]:
    bad = [k for k in items if not KEY_RX.match(k)]
    if bad:
        raise ValueError(f"bad progress keys: {bad[:3]}")
    if len(items) > MAX_ITEMS:
        raise ValueError(f"at most {MAX_ITEMS} items per request")
    rows = {r.key: r for r in s.scalars(select(UserProgress).where(UserProgress.user_id == user_id, UserProgress.key.in_(list(items))))}
    now = datetime.now(UTC)
    for k, v in items.items():
        if k in rows:
            rows[k].data, rows[k].updated_at = merge(rows[k].data, v), now
        else:
            s.add(UserProgress(user_id=user_id, key=k, data=merge(None, v), updated_at=now))
    s.flush()
    return load(s, user_id)
