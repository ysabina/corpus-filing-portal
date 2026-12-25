from fastapi.testclient import TestClient

from corpus.api.main import make_app
from tests.conftest import TEST_DB


def client(session):
    return TestClient(make_app(TEST_DB))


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
