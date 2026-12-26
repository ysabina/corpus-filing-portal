"""Sync of personal settings across devices.

Each field travels as {"v": value, "at": ISO time}. Plain fields keep the newer write. Score maps
(simulation bests, interview bests, daily XP) merge by taking the larger number per key, so no
device can lower a score. The whole blob is capped in size and every field is validated.
"""

from __future__ import annotations

import json
from datetime import UTC, datetime

from sqlalchemy.orm import Session

from corpus.db import UserState

LWW = {"name", "todos", "career", "custom", "episodes", "drills"}
MAX_MAPS = {"sims", "xp"}
INTERVIEWS = "interviews"
MAX_BYTES = 64_000


def _valid(field: str, v) -> bool:
    if field == "name":
        return isinstance(v, str) and len(v) <= 40
    if field == "career":
        return v is None or (isinstance(v, str) and len(v) <= 40)
    if field in ("todos", "custom"):
        return isinstance(v, list) and len(v) <= 100 and all(isinstance(x, dict) for x in v)
    if field in MAX_MAPS:
        return isinstance(v, dict) and len(v) <= 400 and all(isinstance(k, str) and len(k) <= 40 and isinstance(x, int | float) for k, x in v.items())
    if field == INTERVIEWS:
        return isinstance(v, dict) and len(v) <= 40 and all(isinstance(x, dict) and isinstance(x.get("best"), int | float) for x in v.values())
    return False


def merge(old: dict, new: dict) -> dict:
    out = dict(old)
    for f, item in new.items():
        if not isinstance(item, dict) or "v" not in item or not _valid(f, item["v"]):
            continue
        at = str(item.get("at") or "")[:40]
        cur = out.get(f)
        if f in MAX_MAPS:
            m = dict((cur or {}).get("v") or {})
            for k, x in item["v"].items():
                m[k] = max(float(x), float(m.get(k, x)))
            out[f] = {"v": m, "at": max(at, (cur or {}).get("at", ""))}
        elif f == INTERVIEWS:
            m = dict((cur or {}).get("v") or {})
            for k, x in item["v"].items():
                prev = m.get(k)
                m[k] = x if not prev or (x.get("at", "") > prev.get("at", "")) else prev
                m[k] = {**m[k], "best": max(float(x["best"]), float((prev or {}).get("best", 0)))}
            out[f] = {"v": m, "at": max(at, (cur or {}).get("at", ""))}
        elif f in LWW and (not cur or at >= cur.get("at", "")):
            out[f] = {"v": item["v"], "at": at}
    if len(json.dumps(out)) > MAX_BYTES:
        raise ValueError("Saved settings are too large")
    return out


def load(s: Session, user_id: int) -> dict:
    row = s.get(UserState, user_id)
    return row.data if row else {}


def save(s: Session, user_id: int, new: dict) -> dict:
    row = s.get(UserState, user_id)
    data = merge(row.data if row else {}, new)
    if row:
        row.data, row.updated_at = data, datetime.now(UTC)
    else:
        s.add(UserState(user_id=user_id, data=data, updated_at=datetime.now(UTC)))
    s.commit()
    return data
