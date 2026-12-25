import httpx
import pytest

from corpus.ingest.fetcher import DisallowedHostError, Fetcher, RateLimiter, check_url

UA = "Test test@example.com"


class FakeClock:
    def __init__(self):
        self.t = 0.0

    def now(self):
        return self.t

    def sleep(self, s):
        self.t += s


def test_rate_limiter_never_exceeds_ten_per_second():
    clk = FakeClock()
    rl = RateLimiter(10, clock=clk.now, sleep=clk.sleep)
    stamps = []
    for _ in range(100):
        rl.acquire()
        stamps.append(clk.t)
    for i in range(len(stamps) - 10):
        assert stamps[i + 10] - stamps[i] >= 1.0 - 1e-9


def test_rate_limiter_rejects_above_hard_cap():
    with pytest.raises(ValueError):
        RateLimiter(11)


@pytest.mark.parametrize("url", ["https://evil.com/x", "http://data.sec.gov/x",
                                 "https://data.sec.gov.evil.com/x", "file:///etc/passwd"])
def test_allow_list_rejects(url):
    with pytest.raises(DisallowedHostError):
        check_url(url)


def test_user_agent_requires_email():
    with pytest.raises(ValueError):
        Fetcher("no email", RateLimiter(5))


def _fetcher(handler):
    client = httpx.Client(transport=httpx.MockTransport(handler), follow_redirects=False)
    return Fetcher(UA, RateLimiter(10, sleep=lambda s: None), client, sleep=lambda s: None)


def test_redirect_to_other_host_rejected():
    def handler(req):
        return httpx.Response(302, headers={"Location": "https://evil.com/steal"})
    with pytest.raises(DisallowedHostError):
        _fetcher(handler).get("https://data.sec.gov/a")


def test_retries_transient_then_succeeds_and_sends_user_agent():
    calls = []

    def handler(req):
        calls.append(req.headers["User-Agent"])
        return httpx.Response(429) if len(calls) < 3 else httpx.Response(200, content=b"ok")
    assert _fetcher(handler).get("https://data.sec.gov/a") == b"ok"
    assert calls == [UA] * 3


def test_no_retry_on_client_error():
    calls = []

    def handler(req):
        calls.append(1)
        return httpx.Response(404)
    with pytest.raises(httpx.HTTPStatusError):
        _fetcher(handler).get("https://data.sec.gov/a")
    assert len(calls) == 1
