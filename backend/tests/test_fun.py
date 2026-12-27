from corpus.careers import catalog, coach
from corpus.challenges import own
from corpus.challenges.framework import check
from corpus.market import news
from tests.test_auth import PW, app_client, mk

FEED = b"""<?xml version="1.0" encoding="ISO-8859-1" ?>
<feed xmlns="http://www.w3.org/2005/Atom">
<entry><title>8-K - IONIS PHARMACEUTICALS INC (0000874015) (Filer)</title>
<link rel="alternate" type="text/html" href="https://www.sec.gov/Archives/edgar/data/874015/x-index.htm"/>
<summary type="html"> &lt;b&gt;Filed:&lt;/b&gt; 2026-12-23 &lt;b&gt;AccNo:&lt;/b&gt; 0001140361-26-049478 &lt;b&gt;Size:&lt;/b&gt; 152 KB
&lt;br&gt;Item 1.01: Entry into a Material Definitive Agreement
&lt;br&gt;Item 9.01: Financial Statements and Exhibits</summary></entry>
<entry><title>8-K - IONIS PHARMACEUTICALS INC (0000874015) (Subject)</title>
<link href="https://www.sec.gov/a"/><summary>x</summary></entry>
<entry><title>8-K - Evil Corp (0000000001) (Filer)</title><link href="https://evil.example/x"/>
<summary type="html">&lt;b&gt;AccNo:&lt;/b&gt; 1-2-3</summary></entry>
</feed>"""


def test_news_parse_keeps_filers_on_sec_only():
    items = news.parse(FEED)
    assert len(items) == 1
    it = items[0]
    assert it["company"] == "Ionis Pharmaceuticals Inc" and it["filed"] == "2026-12-23"
    assert it["items"] == [{"code": "1.01", "label": "Entry into a Material Definitive Agreement"}]


def test_news_is_cached():
    calls = []

    class F:
        def get(self, url):
            calls.append(url)
            return FEED
    news._cache.clear()
    news.latest(F(), now=1000.0)
    news.latest(F(), now=1500.0)
    assert len(calls) == 1
    news.latest(F(), now=1000.0 + news.TTL + 1)
    assert len(calls) == 2


def test_own_statement_builds_only_what_it_can():
    b = own.build({"revenue": 500, "net_income": 55})
    assert [t.label for t in b.targets] == ["Net margin"]
    assert check(b.targets[0], 0.11)
    for bad in ({}, {"revenue": 0, "net_income": 1}, {"revenue": 100}):
        try:
            own.build(bad)
            raise AssertionError(bad)
        except own.OwnError:
            pass


def test_own_statement_endpoint_grades():
    c = app_client()
    body = {"inputs": {"revenue": 500, "cogs": 300, "equity": 0, "net_income": 50}}
    r = c.post("/v1/own/statement", json=body).json()
    labels = [t["label"] for t in r["targets"]]
    assert "Return on equity" not in labels  # zero equity: no division
    gm = next(t for t in r["targets"] if t["label"] == "Gross margin")
    g = c.post("/v1/own/statement", json=body | {"values": {gm["addr"]: 0.4}}).json()["grade"]
    assert g["correct"] == 1
    assert c.post("/v1/own/statement", json={"inputs": {"revenue": 1e20}}).status_code == 422


def test_every_case_has_a_simulation():
    for _cid, (_c, k) in catalog.CASES.items():
        s = catalog.sim_for(k.id)
        assert s["minutes"] > 0 and s["owns"] and s["messages"][0]["at"] == 0 and "{name}" in s["messages"][0]["text"]


def test_case_assistant_needs_sign_in_and_caps(session, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setattr(coach, "USER_DAILY", 1)
    c = app_client()
    assert c.post("/v1/cases/rt-hedge/assistant", json={"question": "how?"}).status_code == 401
    mk(session)
    c.post("/v1/auth/login", json={"email": "a@b.co", "password": PW})
    r = c.post("/v1/cases/rt-hedge/assistant", json={"question": "how?", "name": "Sabina"})
    assert r.status_code == 200 and r.json()["provider"] == "offline" and "DV01" in r.json()["answer"]
    assert c.post("/v1/cases/rt-hedge/assistant", json={"question": "again"}).status_code == 429


def test_cache_headers_public_vs_private(session):
    c = app_client()
    assert "s-maxage=3600" in c.get("/v1/careers").headers["cache-control"]
    assert c.get("/v1/progress").headers["cache-control"] == "no-store"
    assert c.post("/v1/cases/rt-hedge/decide", json={"choice": 2}).headers["cache-control"] == "no-store"


def test_state_sync_merges_safely(session):
    from corpus.auth import state
    a = state.merge({}, {"name": {"v": "Sabina", "at": "2026-12-26T10:00"}, "sims": {"v": {"rt-hedge": 80}, "at": "x"}})
    b = state.merge(a, {"name": {"v": "Old", "at": "2026-12-25T10:00"}, "sims": {"v": {"rt-hedge": 40, "cr-bond": 60}, "at": "y"},
                        "evil": {"v": 1, "at": "z"}, "todos": {"v": "notalist", "at": "z"}})
    assert b["name"]["v"] == "Sabina" and b["sims"]["v"] == {"rt-hedge": 80, "cr-bond": 60}
    assert "evil" not in b and "todos" not in b
    mk(session)
    c = app_client()
    assert c.get("/v1/me/state").status_code == 401
    c.post("/v1/auth/login", json={"email": "a@b.co", "password": PW})
    c.post("/v1/me/state", json={"fields": {"career": {"v": "credit-analyst", "at": "2026-12-26"}}})
    assert c.get("/v1/me/state").json()["fields"]["career"]["v"] == "credit-analyst"
    big = {"todos": {"v": [{"text": "x" * 1000}] * 100, "at": "2026-12-27"}}
    assert c.post("/v1/me/state", json={"fields": big}).status_code == 413


def test_new_careers_meta_and_images():
    from corpus.careers.catalog import CAREERS, IMAGES, SIM
    from corpus.challenges.problems import BY_ID
    assert len(CAREERS) == 15
    for c in CAREERS:
        assert c.department and c.offices and c.side_effects and c.tickers and c.character
        assert all(p in BY_ID for p in c.skills)
        for k in c.cases:
            assert k.id in SIM and k.id in IMAGES and "{name}" in SIM[k.id]["messages"][0][1]
            right, why = k.decide()
            assert 0 <= right < len(k.options) and why


def test_debrief_rubric_fallback():
    from corpus.careers.debrief import _fallback
    weak = _fallback("rt-fra", "I did it", "Sabina")
    strong = _fallback("rt-fra", "I bootstrapped the one and two year spots from the par yields, found the fair FRA rate "
                       "near five percent, valued the dealer quote and decided to receive the dealer's 5.60% because the numbers "
                       "show the quote is above fair, using the forward rate and discounting", "Sabina")
    assert weak["score"] <= 1 < strong["score"] and "Sabina" in strong["reply"]


def test_career_news_filters_hosts():
    from corpus.market.career_news import for_tickers
    raw = [{"content": {"title": "Rates rally", "pubDate": "2026-12-20T10:00:00Z", "canonicalUrl": {"url": "https://finance.yahoo.com/a"},
                        "thumbnail": {"resolutions": [{"width": 170, "url": "https://evil.example/x.jpg"}]}, "provider": {"displayName": "Reuters"}}},
           {"content": {"title": "Bad link", "canonicalUrl": {"url": "javascript:alert(1)"}}}]
    out = for_tickers("t-test", ["TLT"], loader=lambda t: raw)
    assert [i["title"] for i in out] == ["Rates rally"] and out[0]["image"] == ""


def test_episodes_are_well_formed():
    from corpus.careers.catalog import CAREERS, CASES
    from corpus.careers.episodes import TRAITS, season
    from corpus.challenges.problems import BY_ID as PROBLEMS
    for c in CAREERS:
        eps = season(c.id)
        assert eps and [e["n"] for e in eps] == list(range(1, len(eps) + 1))
        for e in eps:
            t = e["task"]
            assert (t["kind"] == "case" and t["id"] in CASES) or (t["kind"] == "problem" and t["id"] in PROBLEMS)
            cast = {m["id"] for m in e["cast"]}
            assert e["title"] and e["beats"] and any("choice" in b for b in e["beats"])
            for b in e["beats"]:
                if "who" in b:
                    assert b["who"] in cast
                else:
                    opts = b["choice"]["options"]
                    assert 2 <= len(opts) <= 3
                    for o in opts:
                        assert -3 <= o["boss"] <= 3 and set(o["traits"]) <= set(TRAITS)
                        assert all(-3 <= v <= 3 for v in o["traits"].values())
            if e["event"]:
                assert e["event"]["facts"] and all(s["url"].startswith("https://") for s in e["event"]["sources"])


def test_display_name_is_cleaned():
    from corpus.auth.service import clean_name
    assert clean_name("  Sabina   Y <b> ") == "Sabina Y b"
    assert clean_name("") is None and clean_name("<>") is None
    assert len(clean_name("x" * 90)) == 40
