"""Command line: `uv run python -m corpus.cli ingest` fetches and normalises the pilot companies."""

import argparse
import time

from corpus.config import get_settings
from corpus.db import create_all, session_factory
from corpus.ingest.edgar import PILOT_COMPANIES, fetch_company
from corpus.ingest.fetcher import Fetcher, RateLimiter
from corpus.normalize.normalizer import normalise
from corpus.synthetic.generator import SyntheticParams
from corpus.synthetic.store import create_synthetic


def ingest() -> None:
    st = get_settings()
    create_all()
    fetcher = Fetcher(st.sec_user_agent, RateLimiter(st.max_requests_per_second))
    factory = session_factory()
    for cik, ticker in PILOT_COMPANIES.items():
        t0 = time.perf_counter()
        with factory() as s:
            ent, rec = fetch_company(s, fetcher, st.raw_dir, cik, ticker)
            n = normalise(s, ent.id, rec)
            s.commit()
        print(f"{ticker:5} {ent.name:35} new facts: {n:6}  {time.perf_counter() - t0:.1f}s")
    with factory() as s:
        ent = create_synthetic(s, SyntheticParams())
        s.commit()
        print(f"SYN   {ent.name} ({ent.cik})")


def main() -> None:
    ap = argparse.ArgumentParser(prog="corpus")
    ap.add_argument("command", choices=["ingest"])
    args = ap.parse_args()
    if args.command == "ingest":
        ingest()


if __name__ == "__main__":
    main()
