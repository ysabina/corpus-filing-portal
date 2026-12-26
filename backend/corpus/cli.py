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


def catalog_sync() -> None:
    """Load every SEC ticker and the S&P 500 membership, then mark companies already in the database."""
    from sqlalchemy import select

    from corpus.catalog.universe import sync_sp500, sync_tickers
    from corpus.db import CatalogCompany, Entity, Fact
    st = get_settings()
    create_all()
    fetcher = Fetcher(st.sec_user_agent, RateLimiter(st.max_requests_per_second))
    with session_factory()() as s:
        n = sync_tickers(s, fetcher, st.raw_dir)
        m = sync_sp500(s, fetcher, st.raw_dir)
        have = {e.cik for e in s.scalars(select(Entity).join(Fact, Fact.entity_id == Entity.id).distinct())}
        for c in s.scalars(select(CatalogCompany).where(CatalogCompany.cik.in_(have))):
            c.load_status = "loaded"
        s.commit()
        total = s.query(CatalogCompany).count()
    print(f"catalogue: {total} companies ({n} new), S&P 500 members: {m}, already loaded: {len(have)}")


def preload(limit: int | None, only_sp500: bool = True) -> None:
    """Fetch and normalise filings for S&P 500 members not loaded yet. Safe to stop and re-run."""
    from sqlalchemy import select

    from corpus.catalog.universe import load_company
    from corpus.db import CatalogCompany
    st = get_settings()
    fetcher = Fetcher(st.sec_user_agent, RateLimiter(st.max_requests_per_second))
    factory = session_factory()
    with factory() as s:
        q = select(CatalogCompany.cik).where(CatalogCompany.load_status != "loaded")
        if only_sp500:
            q = q.where(CatalogCompany.in_sp500)
        todo = list(s.scalars(q.order_by(CatalogCompany.ticker)))[: limit or None]
    ok = failed = 0
    t_all = time.perf_counter()
    for i, cik in enumerate(todo, 1):
        t0 = time.perf_counter()
        with factory() as s:
            r = load_company(s, fetcher, st.raw_dir, cik)
            s.commit()
        ok += r["status"] == "loaded"
        failed += r["status"] != "loaded"
        print(f"[{i}/{len(todo)}] {r['ticker']:6} {r['status']:7} facts {r['facts']:5}  {time.perf_counter() - t0:4.1f}s {r.get('detail') or ''}", flush=True)
    print(f"done: {ok} loaded, {failed} failed in {time.perf_counter() - t_all:.0f}s")


def create_user_cmd(email: str, role: str) -> None:
    """Create an account. The password is read from the terminal, never from arguments."""
    import getpass

    from corpus.auth.service import AuthError, create_user
    create_all()
    pw = getpass.getpass("Password (10+ characters): ")
    if pw != getpass.getpass("Repeat password: "):
        raise SystemExit("Passwords do not match")
    with session_factory()() as s:
        try:
            u = create_user(s, email, pw, role)
        except AuthError as e:
            raise SystemExit(e.message) from None
        s.commit()
        print(f"created {u.role} {u.email}")


def backfill_domains(limit: int | None) -> None:
    """Fill company websites (for logos) from Yahoo profiles, S&P 500 first. Resumable; about 2 per second."""
    from sqlalchemy import select

    from corpus.db import CatalogCompany
    from corpus.market.quotes import get_quote
    st = get_settings()
    create_all()
    factory = session_factory()
    with factory() as s:
        todo = list(s.scalars(select(CatalogCompany.cik).where(CatalogCompany.website.is_(None))
                              .order_by(CatalogCompany.in_sp500.desc(), (CatalogCompany.load_status == "loaded").desc(), CatalogCompany.ticker)))[: limit or 600]
    found = 0
    for i, cik in enumerate(todo, 1):
        with factory() as s:
            c = s.get(CatalogCompany, cik)
            q = get_quote(s, st.raw_dir, c.ticker)
            site = (q.profile or {}).get("website") if q else None
            if site:
                c.website = str(site)[:255]
                found += 1
            s.commit()
        print(f"[{i}/{len(todo)}] {c.ticker:6} {site or '-'}", flush=True)
        time.sleep(0.4)
    print(f"done: {found} websites")


def main() -> None:
    ap = argparse.ArgumentParser(prog="corpus")
    ap.add_argument("command", choices=["ingest", "catalog-sync", "preload", "create-user", "backfill-domains"])
    ap.add_argument("--limit", type=int, default=None)
    ap.add_argument("--email")
    ap.add_argument("--role", default="learner", choices=["learner", "admin"])
    args = ap.parse_args()
    if args.command == "ingest":
        ingest()
    elif args.command == "catalog-sync":
        catalog_sync()
    elif args.command == "preload":
        preload(args.limit)
    elif args.command == "backfill-domains":
        backfill_domains(args.limit)
    elif args.command == "create-user":
        if not args.email:
            raise SystemExit("--email is required")
        create_user_cmd(args.email, args.role)


if __name__ == "__main__":
    main()
