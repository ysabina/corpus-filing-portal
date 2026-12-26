import pytest

from corpus.careers import drills as dr


def test_every_drill_is_well_formed():
    for d in dr.ALL.values():
        assert d.skill in dr.SKILLS
        if d.kind == "choice":
            assert 0 <= d.answer < len(d.options) and d.explain
        if d.kind == "order":
            assert len(set(d.options)) == len(d.options) >= 3
            p = dr.public(d)["options"]
            assert sorted(p) == sorted(d.options) and p != d.options  # shuffled, nothing lost
        if d.kind == "write":
            assert d.points and d.limit > 0


def test_public_never_leaks_answers():
    for d in dr.ALL.values():
        p = dr.public(d)
        assert "answer" not in p and "explain" not in p and "points" not in p


def test_code_grades_choice_order_number():
    d = dr.ALL["rt-dv01"]
    assert d.answer == pytest.approx(8500)
    assert dr.check(d, "8,500")["correct"] and dr.check(d, "9000")["correct"] is False
    assert dr.check(dr.ALL["rt-carry"], "62500")["correct"]
    assert dr.check(dr.ALL["ib-premium"], "25%")["correct"]
    o = dr.ALL["rt-life"]
    assert dr.check(o, o.options)["score"] == 100
    assert dr.check(o, list(reversed(o.options)))["score"] < 100
    c = dr.ALL["g-mnpi"]
    assert dr.check(c, c.options[0])["correct"] and not dr.check(c, c.options[1])["correct"]


def test_bad_inputs_rejected():
    with pytest.raises(dr.DrillError):
        dr.check(dr.ALL["rt-dv01"], "lots")
    with pytest.raises(dr.DrillError):
        dr.check(dr.ALL["rt-life"], ["Execute the trade"])
    with pytest.raises(dr.DrillError):
        dr.check(dr.ALL["g-deadline"], "hi")


def test_every_career_gets_drills():
    from corpus.careers.catalog import BY_ID
    for cid in BY_ID:
        assert len(dr.for_career(cid)) >= 3


def test_drill_endpoints(session, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    from fastapi.testclient import TestClient

    from corpus.api.main import make_app
    from tests.conftest import TEST_DB
    from tests.test_api import client
    anon = TestClient(make_app(TEST_DB), headers={"X-Corpus": "1"})
    r = anon.get("/v1/careers/rates-trader/drills").json()
    assert {d["kind"] for d in r["drills"]} == {"choice", "order", "number", "write"}
    assert anon.post("/v1/drills/rt-dv01/check", json={"value": "8500"}).json()["correct"]
    assert anon.post("/v1/drills/g-deadline/write", json={"text": "late"}).status_code == 401
    c = client(session)
    w = c.post("/v1/drills/g-deadline/write", json={"text": "The model will be ready at 8pm, not 6pm, because the data "
               "source is down. By 6pm I can send the summary page. I am pulling the data from the backup feed now."}).json()
    assert w["scorer"] == "rubric" and 0 <= w["score"] <= 100 and w["note"]
    assert c.post("/v1/drills/nope/check", json={"value": "1"}).status_code == 404
