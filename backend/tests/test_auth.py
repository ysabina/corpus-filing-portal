from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from corpus.api.main import make_app
from corpus.auth import service as auth
from corpus.db import AppUser
from tests.conftest import TEST_DB

PW = "correct horse battery"


def app_client():
    return TestClient(make_app(TEST_DB), headers={"X-Corpus": "1"})


def mk(session, email="a@b.co", role="learner"):
    u = auth.create_user(session, email, PW, role)
    session.commit()
    return u


def test_password_is_hashed_not_stored(session):
    u = mk(session)
    assert PW not in u.password_hash and u.password_hash.startswith("$argon2")


def test_reading_is_open_but_account_routes_are_not(session):
    c = app_client()
    for path in ["/v1/companies", "/v1/problems", "/v1/catalog"]:
        assert c.get(path).status_code == 200, path
    for path in ["/v1/auth/me", "/v1/progress"]:
        assert c.get(path).status_code == 401, path
    assert c.post("/v1/progress", json={"items": {}}).status_code == 401
    assert c.post("/v1/catalog/0000320193/load").status_code == 401
    assert c.get("/healthz").status_code == 200


def test_stale_token_does_not_block_reading(session):
    c = app_client()
    c.cookies.set("corpus_at", "garbage")
    assert c.get("/v1/problems").status_code == 200
    assert c.get("/v1/auth/me").json()["error"]["code"] == "bad_token"


def test_progress_saves_and_merges(session):
    mk(session)
    c = app_client()
    c.post("/v1/auth/login", json={"email": "a@b.co", "password": PW})
    r = c.post("/v1/progress", json={"items": {"gross-margin": {"solved": True, "attempts": 2, "company": "Apple", "evil": "x"},
                                                 "dcf@0000002488": {"attempts": 1}}}).json()["items"]
    assert r["gross-margin"] == {"solved": True, "revealed": False, "attempts": 2, "company": "Apple"}
    # an older device cannot unsolve it or lower attempts
    r = c.post("/v1/progress", json={"items": {"gross-margin": {"solved": False, "attempts": 1}}}).json()["items"]
    assert r["gross-margin"]["solved"] and r["gross-margin"]["attempts"] == 2
    assert c.get("/v1/progress").json()["items"]["dcf@0000002488"]["attempts"] == 1
    bad = c.post("/v1/progress", json={"items": {"../etc": {}}})
    assert bad.status_code == 422
    other = app_client()
    mk(session, "z@b.co")
    other.post("/v1/auth/login", json={"email": "z@b.co", "password": PW})
    assert other.get("/v1/progress").json()["items"] == {}  # scoped to the signed-in user


def test_domain_of():
    from corpus.catalog.universe import domain_of
    assert domain_of("https://www.apple.com/") == "apple.com"
    assert domain_of("investor.amd.com") == "investor.amd.com"
    for bad in [None, "", "javascript:alert(1)", "http://local host", "https://a/b", "ftp://-x-.com"]:
        assert domain_of(bad) is None, bad


def test_login_me_logout(session):
    mk(session)
    c = app_client()
    assert c.post("/v1/auth/login", json={"email": "A@B.co ", "password": PW}).status_code == 200
    assert c.get("/v1/auth/me").json()["user"]["email"] == "a@b.co"
    assert c.get("/v1/companies").status_code == 200
    c.post("/v1/auth/logout")
    c.cookies.clear()
    assert c.get("/v1/auth/me").status_code == 401


def test_wrong_password_and_lockout(session):
    mk(session)
    c = app_client()
    for _ in range(5):
        assert c.post("/v1/auth/login", json={"email": "a@b.co", "password": "nope-nope-nope"}).status_code == 401
    r = c.post("/v1/auth/login", json={"email": "a@b.co", "password": PW})
    assert r.status_code == 429  # locked even with the right password
    unknown = c.post("/v1/auth/login", json={"email": "ghost@b.co", "password": PW})
    assert unknown.json()["error"]["code"] == "bad_credentials"  # same message as a wrong password


def test_expired_and_forged_tokens(session):
    u = mk(session)
    s = "test-secret-" + "x" * 40
    old = auth.access_token(u, s, now=datetime.now(UTC) - timedelta(minutes=16))
    c = app_client()
    assert c.get("/v1/auth/me", headers={"Authorization": f"Bearer {old}"}).json()["error"]["code"] == "token_expired"
    forged = auth.access_token(u, "another-secret-" + "y" * 40)
    assert c.get("/v1/auth/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_refresh_rotates_and_reuse_revokes(session):
    mk(session)
    c = app_client()
    c.post("/v1/auth/login", json={"email": "a@b.co", "password": PW})
    first = c.cookies.get("corpus_rt")
    assert c.post("/v1/auth/refresh").status_code == 200
    assert c.cookies.get("corpus_rt") != first
    thief = app_client()
    thief.cookies.set("corpus_rt", first)
    assert thief.post("/v1/auth/refresh").json()["error"]["code"] == "token_reused"
    assert c.post("/v1/auth/refresh").status_code == 401  # the whole family is revoked


def test_admin_only_load_and_csrf(session):
    mk(session)
    mk(session, "boss@b.co", "admin")
    c = app_client()
    c.post("/v1/auth/login", json={"email": "a@b.co", "password": PW})
    assert c.post("/v1/catalog/0000320193/load").status_code == 403
    bare = TestClient(make_app(TEST_DB))
    assert bare.post("/v1/auth/login", json={"email": "a@b.co", "password": PW}).json()["error"]["code"] == "csrf"


def test_signup_needs_invite(session):
    c = app_client()
    bad = c.post("/v1/auth/register", json={"email": "n@b.co", "password": PW, "code": "guess"})
    assert bad.status_code == 403
    ok = c.post("/v1/auth/register", json={"email": "n@b.co", "password": PW, "code": "invite-123"})
    assert ok.status_code == 200 and ok.json()["user"]["role"] == "learner"
    short = c.post("/v1/auth/register", json={"email": "m@b.co", "password": "short", "code": "invite-123"})
    assert short.json()["error"]["code"] == "weak_password"
    assert session.query(AppUser).count() == 1
