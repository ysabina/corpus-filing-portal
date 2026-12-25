from datetime import date

import pytest

from corpus.forecast.engine import project, smape
from corpus.learning.graph import CycleError, DiGraph
from corpus.learning.lessons import CURRICULUM, build_lesson, concept_graph, make_ctx
from corpus.learning.quiz import Question, QuizKeyError, money
from corpus.synthetic.generator import SyntheticParams
from corpus.synthetic.store import create_synthetic


def test_graph_rejects_cycles_and_orders_prereqs():
    g = DiGraph()
    g.add_edge("a", "b")
    g.add_edge("b", "c")
    with pytest.raises(CycleError):
        g.add_edge("c", "a")
    assert g.topo_order() == ["a", "b", "c"]
    assert g.unlocked(set()) == {"a"}
    assert g.unlocked({"a"}) == {"a", "b"}


def test_curriculum_order_respects_prerequisites():
    order = concept_graph().topo_order()
    for lid, (_, prereqs, _, _) in CURRICULUM.items():
        for p in prereqs:
            assert order.index(p) < order.index(lid)
    assert order.index("tvm") < order.index("wacc") < order.index("dcf") < order.index("forecasting")


def test_quiz_checker_rejects_wrong_key():
    q = Question("x", "?", lambda: 100.0, money, [200.0, 300.0, 400.0], "").build("salt")
    q.verify()
    q.answer_index = (q.answer_index + 1) % 4
    with pytest.raises(QuizKeyError):
        q.verify()


def test_every_lesson_builds_and_verifies_on_fictional_company(session):
    ent = create_synthetic(session, SyntheticParams(seed=11))
    session.commit()
    ctx = make_ctx(session, ent.id, ent.name, True, date.today())
    built = 0
    for lid in CURRICULUM:
        if lid == "backtesting":
            continue  # never on synthetic data
        L = build_lesson(ctx, lid)
        assert L.formula and L.formula_name, lid  # formula named first
        assert L.questions, lid
        for q in L.questions:
            assert q.options[q.answer_index] == q.fmt(q.compute())
        built += 1
    assert built == len(CURRICULUM) - 1


def test_projection_fcff_identity():
    d = {"revenue_growth": 0.1, "operating_margin": 0.2, "tax_rate": 0.25, "da_pct": 0.05, "capex_pct": 0.06, "nwc_pct": 0.1}
    rows = project(1000.0, 100.0, d, 3)
    assert rows["revenue"][0] == pytest.approx(1100)
    assert rows["fcff"][0] == pytest.approx(220 - 55 + 55 - 66 - 10)


def test_smape():
    assert smape([110], [100]) == pytest.approx(2 * 10 / 210)
    assert smape([100, 100], [100, 100]) == 0
