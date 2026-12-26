"""Outbound HTTP with a host allow-list, a rate limiter and retry with backoff."""

import random
import threading
import time
from urllib.parse import urlparse

import httpx

# en.wikipedia.org serves the public S&P 500 constituents table (CC BY-SA), used only for membership and sector.
ALLOWED_HOSTS = frozenset({"www.sec.gov", "data.sec.gov", "en.wikipedia.org"})
HARD_MAX_RPS = 10.0
RETRY_STATUS = {429, 500, 502, 503, 504}


class DisallowedHostError(ValueError):
    pass


class RateLimiter:
    """Spaces requests at least 1/rps seconds apart. Thread-safe within one process.

    Pilot note: the production design shares this limiter in Redis across workers.
    """

    def __init__(self, rps: float, clock=time.monotonic, sleep=time.sleep) -> None:
        if rps <= 0 or rps > HARD_MAX_RPS:
            raise ValueError(f"rps must be in (0, {HARD_MAX_RPS}]")
        self.interval = 1.0 / rps
        self._clock, self._sleep = clock, sleep
        self._next = 0.0
        self._lock = threading.Lock()

    def acquire(self) -> None:
        with self._lock:
            now = self._clock()
            wait = self._next - now
            if wait > 0:
                self._sleep(wait)
                now += wait
            self._next = now + self.interval


def check_url(url: str) -> None:
    parsed = urlparse(url)
    if parsed.scheme != "https" or parsed.hostname not in ALLOWED_HOSTS:
        raise DisallowedHostError(f"host not allowed: {parsed.hostname}")


class Fetcher:
    def __init__(self, user_agent: str, limiter: RateLimiter, client: httpx.Client | None = None,
                 max_retries: int = 4, sleep=time.sleep) -> None:
        if "@" not in user_agent:
            raise ValueError("SEC_USER_AGENT must include a contact email")
        self.limiter = limiter
        self.max_retries = max_retries
        self._sleep = sleep
        # Redirects are followed manually so each hop is checked against the allow-list.
        self.client = client or httpx.Client(timeout=30, follow_redirects=False)
        self.headers = {"User-Agent": user_agent, "Accept-Encoding": "gzip, deflate"}

    def get(self, url: str) -> bytes:
        for attempt in range(self.max_retries + 1):
            hops = 0
            current = url
            try:
                while True:
                    check_url(current)
                    self.limiter.acquire()
                    resp = self.client.get(current, headers=self.headers)
                    if resp.is_redirect and hops < 3:
                        current = str(resp.next_request.url) if resp.next_request else ""
                        hops += 1
                        continue
                    break
            except httpx.TransportError:
                if attempt == self.max_retries:
                    raise
                self._backoff(attempt)
                continue
            if resp.status_code in RETRY_STATUS and attempt < self.max_retries:
                self._backoff(attempt)
                continue
            resp.raise_for_status()
            return resp.content
        raise RuntimeError("unreachable")

    def _backoff(self, attempt: int) -> None:
        self._sleep(min(30.0, 0.5 * 2**attempt) * (0.5 + random.random()))
