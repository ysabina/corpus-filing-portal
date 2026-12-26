from datetime import date

from fastapi.testclient import TestClient

from corpus.api.main import make_app
from tests.conftest import TEST_DB


def client(session, role: str = "learner"):
    from corpus.auth.service import create_user
    c = TestClient(make_app(TEST_DB), headers={"X-Corpus": "1"})
    email = f"{role}@test.dev"
    from corpus.db import AppUser
    if not session.query(AppUser).filter_by(email=email).first():
        create_user(session, email, "correct horse battery", role)
        session.commit()
    assert c.post("/v1/auth/login", json={"email": email, "password": "correct horse battery"}).status_code == 200
    return c


def test_health_and_headers(session):
    r = client(session).get("/healthz")
    assert r.status_code == 200 and r.headers["X-Content-Type-Options"] == "nosniff"
    assert client(session).get("/readyz").json() == {"status": "ready"}


def test_typed_errors(session):
    c = client(session)
    r = c.get("/v1/companies/0000000000")
    assert r.status_code == 404 and r.json()["error"]["code"] == "company_not_found"
    r = c.get("/v1/companies/x/statements?type=bogus")
    assert r.status_code == 422 and r.json()["error"]["code"] == "invalid_request"
    assert "Traceback" not in r.text


def test_sandbox_flow(session):
    c = client(session)
    ent = c.post("/v1/sandbox/companies", json={"seed": 3}).json()
    assert ent["is_synthetic"] and ent["cik"].startswith("SYN-")
    assert c.post("/v1/sandbox/companies", json={"seed": 3}).json()["cik"] == ent["cik"]
    st = c.get(f"/v1/companies/{ent['cik']}/statements?type=balance").json()
    assert all(p["published"] for p in st["periods"])
    assert "not investment advice" in st["notice"]
    assert not [x for x in st["checks"] if x["status"] == "failed"]
    r = c.get(f"/v1/companies/{ent['cik']}/ratios").json()
    assert r["periods"]
    bad = c.post("/v1/sandbox/companies", json={"gross_margin": 5})
    assert bad.status_code == 422


def test_toolkit_api(session):
    c = client(session)
    tools = {t["name"] for t in c.get("/v1/toolkit").json()["tools"]}
    assert {"pv", "npv", "irr", "dcf", "wacc", "hamada_relever"} <= tools
    r = c.post("/v1/toolkit/npv", json={"rate": 0.1, "cash_flows": [-100, 60, 60]}).json()
    assert abs(r["value"] - 4.1322) < 1e-3 and r["steps"]
    assert c.post("/v1/toolkit/perpetuity_pv", json={"cash_flow_next": 1, "rate": 0.02, "growth": 0.05}).json()["error"]["code"] == "toolkit_error"
    assert c.post("/v1/toolkit/nope", json={}).status_code == 404
    assert c.post("/v1/toolkit/pv", json={"fv": "x"}).status_code == 422


def test_lessons_quiz_and_forecast_api(session):
    c = client(session)
    ent = c.post("/v1/sandbox/companies", json={"seed": 5}).json()
    lst = c.get(f"/v1/lessons?cik={ent['cik']}").json()["lessons"]
    assert lst[0]["prerequisites"] == []
    L = c.get(f"/v1/lessons/dupont?cik={ent['cik']}").json()["lesson"]
    assert "correct_index" not in str(L["questions"]) and "answer_index" not in str(L["questions"])
    today = date.today().isoformat()
    graded = c.post("/v1/quizzes/dupont/attempts", json={"cik": ent["cik"], "as_of": today, "answers": {}}).json()
    key = {r["id"]: r["correct_index"] for r in graded["results"]}
    perfect = c.post("/v1/quizzes/dupont/attempts", json={"cik": ent["cik"], "as_of": today, "answers": key}).json()
    assert perfect["score"] == 1.0
    fc = c.post("/v1/forecasts", json={"cik": ent["cik"], "overrides": {"revenue_growth": 0.2}}).json()
    assert fc["hypothetical"] and fc["forecast"]["years"] and "not investment advice" in fc["notice"]
    assert c.get(f"/v1/forecasts/{fc['id']}/backtest").json()["error"]["code"] == "backtest_unavailable"
    assert c.post("/v1/forecasts", json={"cik": ent["cik"], "overrides": {"bogus": 1}}).status_code == 422


def test_problems_flow(session):
    from corpus.synthetic.generator import SyntheticParams
    from corpus.synthetic.store import create_synthetic
    create_synthetic(session, SyntheticParams())
    session.commit()
    c = client(session)
    lst = c.get("/v1/problems").json()["problems"]
    assert [p["difficulty"] for p in lst][-1] == "Professional"
    p = c.get("/v1/problems/lbo").json()
    assert p["company"]["is_synthetic"] and "expected" not in str(p["targets"]) and "solution" not in str(p)
    today = date.today().isoformat()
    wrong = c.post("/v1/problems/lbo/submit", json={"as_of": today, "values": {}}).json()
    assert not wrong["solved"] and "expected" not in wrong["results"][0] and "interpretation" not in wrong
    hint = c.post("/v1/problems/lbo/assistant", json={"as_of": today, "question": "why", "values": {}}).json()
    assert hint["provider"] == "offline" and "IRR of" not in hint["answer"]
    revealed = c.post("/v1/problems/lbo/submit", json={"as_of": today, "values": {}, "reveal": True}).json()
    vals = {r["addr"]: r["expected"] for r in revealed["results"]}
    ok = c.post("/v1/problems/lbo/submit", json={"as_of": today, "values": vals}).json()
    assert ok["solved"] and ok["interpretation"]["health"]["label"]
    why = c.post("/v1/problems/lbo/assistant", json={"as_of": today, "question": "why", "values": vals}).json()
    assert "IRR" in why["answer"] or "returns" in why["answer"].lower()
    again = c.post("/v1/problems/lbo/assistant", json={"as_of": today, "question": "why", "values": vals}).json()
    assert again["cached"]
    assert c.post("/v1/problems/lbo/assistant", json={"as_of": today, "question": "x", "focus": "DROP TABLE"}).status_code == 422
