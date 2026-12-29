import json

import pytest

from corpus.careers import studies as m
from corpus.challenges.problems import BY_ID


@pytest.fixture(scope="module")
def all_s():
    return m.all_studies()


def test_one_study_per_trader_career(all_s):
    assert {s.career for s in all_s.values()} == {"rates-trader", "fx-trader", "commodities-trader", "equity-trader"}


def test_keys_pass_and_wrong_answers_fail(all_s):
    for s in all_s.values():
        assert m.check(s, "analyze", {q.id: q.answer for q in s.analyze})["passed"]
        assert m.check(s, "graph", {c.id: c.answer for c in s.graph})["passed"]
        assert m.check(s, "present", {s.decision.id: s.decision.answer})["passed"]
        assert not m.check(s, "analyze", {})["passed"]
        assert not m.check(s, "graph", {c.id: c.answer + 10 * c.tol + 5 for c in s.graph})["passed"]


def test_public_spec_hides_answers_and_constructs_real_problems(all_s):
    for s in all_s.values():
        p = m.public(s)
        assert [st["key"] for st in p["stages"]] == ["analyze", "document", "construct", "graph", "present"]
        blob = json.dumps(p)
        assert '"answer"' not in blob and '"why"' not in blob
        assert all(pid in BY_ID for pid in s.construct)
        assert s.fictional == s.title.startswith("FICTIONAL")


def test_bootstrap_reprices_par_bonds():
    _, rows = m.rr.load()
    par = rows["12/24/2026"]
    grid, pars, spots, _ = m.bootstrap(par)
    for n in (1, 4, 20, 60):
        c, dfs = pars[n - 1], [(1 + spots[i] / 2) ** (-2 * grid[i]) for i in range(n)]
        assert c / 2 * sum(dfs) + dfs[-1] == pytest.approx(1.0, abs=1e-10)


def test_slider_answers_match_their_curves(all_s):
    for s in all_s.values():
        for c in s.graph:
            if c.kind == "slider" and c.ref_y is not None:
                y = c.series[0]["values"]
                i = min(range(len(c.x)), key=lambda k: abs(c.x[k] - c.answer))
                step = abs(y[1] - y[0])
                assert abs(y[i] - c.ref_y) <= step


def test_every_slider_can_reach_its_answer(all_s):
    for s in all_s.values():
        for c in s.graph:
            if c.kind == "slider":
                assert any(abs(x - c.answer) <= c.tol for x in c.x), (s.id, c.id)
            elif c.unit == "y":
                assert any(abs(float(str(x).rstrip("y")) - c.answer) <= c.tol for x in c.x)
