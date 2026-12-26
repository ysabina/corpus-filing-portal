"""A company's analysis tree: every problem as a node, prerequisites as edges, grouped in branches.

A node is open when its data is in the company's filings and every prerequisite is solved.
Solved state lives in the browser for now, so the server returns structure and data availability
and the client applies the unlock rule. The edge list is a DAG; tests check it has no cycle.
"""

from datetime import date

from sqlalchemy.orm import Session

from corpus.challenges.problems import BY_ID, CATALOGUE
from corpus.db import Entity
from corpus.learning.graph import DiGraph
from corpus.learning.lessons import Missing, make_ctx

BRANCHES = [
    {"id": "profitability", "title": "Profitability", "question": "How much of each sale does it keep?"},
    {"id": "cash", "title": "Cash and quality", "question": "Do profits turn into cash?"},
    {"id": "credit", "title": "Credit", "question": "Can it carry and repay its debt?"},
    {"id": "valuation", "title": "Valuation", "question": "What is it worth, and what does the market pay?"},
    {"id": "projects", "title": "Forecasts and projects", "question": "Did its forecasts and investments deliver?"},
]

NODES: dict[str, str] = {  # problem id -> branch
    "gross-margin": "profitability", "dupont": "profitability",
    "free-cash-flow": "cash", "cash-rollforward": "cash", "cash-cycle": "cash", "earnings-quality": "cash",
    "credit-memo": "credit", "debt-capacity": "credit",
    "discounting": "valuation", "wacc": "valuation", "dcf": "valuation", "market-check": "valuation",
    "backtest": "projects", "implied-project": "projects",
}

EDGES: list[tuple[str, str]] = [  # (prerequisite, unlocks)
    ("gross-margin", "dupont"),
    ("free-cash-flow", "earnings-quality"), ("cash-rollforward", "cash-cycle"),
    ("gross-margin", "credit-memo"), ("credit-memo", "debt-capacity"),
    ("free-cash-flow", "discounting"), ("discounting", "wacc"), ("wacc", "dcf"), ("free-cash-flow", "dcf"),
    ("credit-memo", "market-check"), ("dcf", "market-check"),
    ("gross-margin", "backtest"), ("backtest", "implied-project"), ("discounting", "implied-project"),
]


def graph() -> DiGraph:
    gph = DiGraph()
    for n in NODES:
        gph.add_node(n)
    for a, b in EDGES:
        gph.add_edge(a, b)
    return gph


def company_tree(session: Session, ent: Entity, as_of: date, has_quote: bool) -> dict:
    ctx = make_ctx(session, ent.id, ent.name, ent.is_synthetic, as_of)
    rank = {s.id: i for i, s in enumerate(CATALOGUE)}
    order = graph().topo_order(key=lambda n: rank[n])
    nodes = []
    for pid in order:
        spec = BY_ID[pid]
        missing = [c for c in spec.requires if not any((c, d) in ctx.facts for d in ctx.periods[-2:])]
        reason = None
        if missing:
            reason = "Not in this company's filings: " + ", ".join(m.replace("_", " ") for m in missing)
        elif spec.needs_market and not has_quote:
            reason = "Needs a delayed price, and Yahoo Finance did not return one."
        else:
            try:  # build once so a node only opens when the sheet can really be made
                if spec.needs_market:
                    ctx.market = {"price": 1.0, "shares": 1e6}  # placeholder to test the data, never shown or graded
                spec.builder(ctx)  # type: ignore[operator]
            except Missing as e:
                reason = str(e)[:1].upper() + str(e)[1:]
            except ZeroDivisionError:
                reason = "A required figure is zero in the latest filing."
            finally:
                ctx.market = None
        nodes.append({"id": pid, "title": spec.title, "branch": NODES[pid], "difficulty": spec.difficulty,
                      "track": spec.track, "unlocks": spec.unlocks, "available": reason is None, "reason": reason,
                      "requires": [a for a, b in EDGES if b == pid]})
    return {"branches": BRANCHES, "nodes": nodes, "edges": [{"from": a, "to": b} for a, b in EDGES],
            "years": [ctx.fy(d) for d in ctx.periods[-6:]]}


def tree_spec() -> dict:
    """The tree's shape without any company: used to score progress across companies."""
    return {"branches": BRANCHES, "nodes": [{"id": pid, "title": BY_ID[pid].title, "branch": b, "difficulty": BY_ID[pid].difficulty}
                                            for pid, b in NODES.items()]}


assert set(NODES) <= {s.id for s in CATALOGUE}
