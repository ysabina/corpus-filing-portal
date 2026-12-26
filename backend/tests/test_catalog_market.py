from types import SimpleNamespace

import pytest

from corpus.catalog.universe import parse_sp500
from corpus.challenges.problems import BY_ID
from corpus.challenges.tree import EDGES, NODES, graph
from corpus.market.quotes import get_quote, quote_dict

HTML = """<table id="constituents"><tr><th>Symbol</th><th>Security</th><th>GICS Sector</th>
<th>GICS Sub-Industry</th><th>HQ</th><th>Added</th><th>CIK</th><th>Founded</th></tr>
<tr><td><a>MMM</a></td><td>3M</td><td>Industrials</td><td>Conglomerates</td><td>x</td><td>1957</td><td>0000066740</td><td>1902</td></tr>
<tr><td>BRK.B</td><td>Berkshire</td><td>Financials</td><td>Insurance</td><td>x</td><td>2010</td><td>0001067983</td><td>1839</td></tr>
</table><table><tr><td>noise</td></tr></table>"""


def test_parse_sp500_reads_only_constituents():
    rows = parse_sp500(HTML)
    assert [r["cik"] for r in rows] == ["0000066740", "0001067983"]
    assert rows[0]["sector"] == "Industrials"


def test_tree_is_acyclic_and_known():
    g = graph()
    order = g.topo_order()
    assert set(order) == set(NODES)
    for a, b in EDGES:
        assert a in BY_ID and b in BY_ID
        assert order.index(a) < order.index(b)


class FakeYF:
    calls = 0

    def Ticker(self, sym):  # noqa: N802
        FakeYF.calls += 1
        return SimpleNamespace(info={"currentPrice": 100.0, "regularMarketPreviousClose": 98.0,
                                     "marketCap": 1e9, "sharesOutstanding": 1e7, "currency": "USD"})


class BrokenYF:
    def Ticker(self, sym):  # noqa: N802
        raise RuntimeError("rate limited")


def test_quote_cached_and_recorded(session, tmp_path):
    q = get_quote(session, tmp_path, "BRK.B", _yf=FakeYF())
    assert q.ticker == "BRK-B" and q.source_record_id
    again = get_quote(session, tmp_path, "BRK.B", _yf=FakeYF())
    assert again.id == q.id and FakeYF.calls == 1
    d = quote_dict(q)
    assert d["price"] == 100.0 and d["quote_id"] == q.id


def test_quote_failure_returns_none_not_made_up(session, tmp_path):
    assert get_quote(session, tmp_path, "ZZZ", _yf=BrokenYF()) is None


def test_fetcher_rejects_yahoo_host():
    from corpus.ingest.fetcher import Fetcher, RateLimiter
    f = Fetcher("t a@b.c", RateLimiter(5))
    from corpus.ingest.fetcher import DisallowedHostError
    with pytest.raises(DisallowedHostError):
        f.get("https://query1.finance.yahoo.com/x")
