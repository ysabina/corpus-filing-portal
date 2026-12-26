"""Settings loaded from environment variables only. No secrets in code."""

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    database_url: str
    sec_user_agent: str
    raw_dir: Path
    max_requests_per_second: float
    cors_origin: str
    jwt_secret: str = ""
    cookie_secure: bool = True
    signup_code: str = ""


def _db_url(url: str) -> str:
    # hosted providers (Neon, Vercel) hand out postgres:// URLs; SQLAlchemy needs the psycopg driver named
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


def get_settings() -> Settings:
    return Settings(
        database_url=_db_url(os.environ.get(
            "DATABASE_URL", "postgresql+psycopg://localhost/corpus_pilot"
        )),
        sec_user_agent=os.environ.get("SEC_USER_AGENT", ""),
        raw_dir=Path(os.environ.get("RAW_DIR", "../data/raw")),
        max_requests_per_second=float(os.environ.get("SEC_MAX_RPS", "8")),
        cors_origin=os.environ.get("CORS_ORIGIN", "http://localhost:3000"),
        jwt_secret=os.environ.get("JWT_SECRET", ""),
        cookie_secure=os.environ.get("COOKIE_SECURE", "1") != "0",
        signup_code=os.environ.get("SIGNUP_CODE", ""),
    )
