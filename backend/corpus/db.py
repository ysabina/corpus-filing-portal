"""Core tables (pilot subset): entity, source_record, fact, integrity_result."""

from datetime import date, datetime
from functools import lru_cache

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    create_engine,
)
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

from corpus.config import get_settings


class Base(DeclarativeBase):
    pass


class Entity(Base):
    __tablename__ = "entity"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    # Real CIKs are 10 digits. Synthetic ones start with "SYN-" so they can never collide.
    cik: Mapped[str] = mapped_column(String(20), unique=True)
    name: Mapped[str] = mapped_column(String(200))
    ticker: Mapped[str | None] = mapped_column(String(20))
    sic: Mapped[str | None] = mapped_column(String(10))
    is_synthetic: Mapped[bool] = mapped_column(Boolean, default=False)


class SourceRecord(Base):
    """Immutable raw provenance. Rows are only ever inserted."""

    __tablename__ = "source_record"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    source: Mapped[str] = mapped_column(String(40))
    url: Mapped[str] = mapped_column(Text)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    sha256: Mapped[str] = mapped_column(String(64), unique=True)
    accession: Mapped[str | None] = mapped_column(String(40))
    path: Mapped[str] = mapped_column(Text)


class Fact(Base):
    __tablename__ = "fact"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    entity_id: Mapped[int] = mapped_column(ForeignKey("entity.id"))
    concept: Mapped[str] = mapped_column(String(80))
    raw_tag: Mapped[str] = mapped_column(String(200))
    period_start: Mapped[date | None] = mapped_column(Date)
    period_end: Mapped[date] = mapped_column(Date)
    value: Mapped[float] = mapped_column(Numeric(24, 4))
    unit: Mapped[str] = mapped_column(String(20))
    source: Mapped[str] = mapped_column(String(40))
    form: Mapped[str] = mapped_column(String(20))
    filed_at: Mapped[date] = mapped_column(Date)
    accession: Mapped[str] = mapped_column(String(40))
    source_record_id: Mapped[int | None] = mapped_column(ForeignKey("source_record.id"))
    restates_id: Mapped[int | None] = mapped_column(ForeignKey("fact.id"))
    concept_map_version: Mapped[str] = mapped_column(String(20))

    __table_args__ = (
        UniqueConstraint(
            "entity_id", "raw_tag", "period_start", "period_end", "accession", "unit",
            name="uq_fact_identity", postgresql_nulls_not_distinct=True,
        ),
        Index("ix_fact_lookup", "entity_id", "concept", "period_end", "filed_at"),
    )


class IntegrityResult(Base):
    __tablename__ = "integrity_result"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    entity_id: Mapped[int] = mapped_column(ForeignKey("entity.id"))
    period_end: Mapped[date] = mapped_column(Date)
    as_of: Mapped[date] = mapped_column(Date)
    check_name: Mapped[str] = mapped_column(String(80))
    status: Mapped[str] = mapped_column(String(10))  # passed | failed | skipped
    detail: Mapped[str] = mapped_column(Text)


class ForecastRun(Base):
    """A stored forecast with the exact inputs it used."""

    __tablename__ = "forecast_run"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    entity_id: Mapped[int] = mapped_column(ForeignKey("entity.id"))
    as_of: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    inputs: Mapped[dict] = mapped_column(JSON)
    outputs: Mapped[dict] = mapped_column(JSON)


class AssistantCache(Base):
    """Cached assistant answers, keyed by problem, company, date, question and what is solved."""

    __tablename__ = "assistant_cache"
    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    problem_id: Mapped[str] = mapped_column(String(60))
    question: Mapped[str] = mapped_column(Text)
    answer: Mapped[dict] = mapped_column(JSON)
    provider: Mapped[str] = mapped_column(String(40))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class AgentRun(Base):
    """Trace of each assistant run: inputs, tool calls, tokens, cost, outcome."""

    __tablename__ = "agent_run"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    task: Mapped[str] = mapped_column(String(60))
    tool_calls: Mapped[dict] = mapped_column(JSON)
    tokens: Mapped[int] = mapped_column(Integer, default=0)
    cost: Mapped[float] = mapped_column(Numeric(12, 6), default=0)
    outcome: Mapped[str] = mapped_column(String(40))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


@lru_cache
def get_engine(url: str | None = None) -> Engine:
    return create_engine(url or get_settings().database_url, pool_pre_ping=True, pool_size=5)


class CatalogCompany(Base):
    """Every SEC ticker, with S&P 500 membership. Loading its filings creates an Entity."""
    __tablename__ = "catalog_company"
    cik: Mapped[str] = mapped_column(String(10), primary_key=True)
    ticker: Mapped[str] = mapped_column(String(20))
    name: Mapped[str] = mapped_column(String(200))
    exchange: Mapped[str | None] = mapped_column(String(20))
    in_sp500: Mapped[bool] = mapped_column(Boolean, default=False)
    sector: Mapped[str | None] = mapped_column(String(80))
    industry: Mapped[str | None] = mapped_column(String(120))
    load_status: Mapped[str] = mapped_column(String(20), default="not_loaded")  # not_loaded | loaded | failed
    load_detail: Mapped[str | None] = mapped_column(Text)
    loaded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    website: Mapped[str | None] = mapped_column(String(255))
    source_record_id: Mapped[int | None] = mapped_column(ForeignKey("source_record.id"))
    __table_args__ = (Index("ix_catalog_ticker", "ticker"), Index("ix_catalog_sp500", "in_sp500"))


class MarketQuote(Base):
    """A delayed quote from Yahoo Finance via yfinance. Personal-use data; never stored as a fact."""
    __tablename__ = "market_quote"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    ticker: Mapped[str] = mapped_column(String(20))
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    market_time: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    price: Mapped[float | None] = mapped_column(Numeric(20, 6))
    previous_close: Mapped[float | None] = mapped_column(Numeric(20, 6))
    currency: Mapped[str | None] = mapped_column(String(10))
    market_cap: Mapped[float | None] = mapped_column(Numeric(24, 2))
    shares: Mapped[float | None] = mapped_column(Numeric(24, 2))
    beta: Mapped[float | None] = mapped_column(Numeric(10, 4))
    profile: Mapped[dict] = mapped_column(JSON, default=dict)
    source_record_id: Mapped[int] = mapped_column(ForeignKey("source_record.id"))
    __table_args__ = (Index("ix_quote_ticker_time", "ticker", "fetched_at"),)


class UserProgress(Base):
    """A signed-in user's progress on one problem (or problem@cik). Mirrors the browser's local copy."""
    __tablename__ = "user_progress"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("app_user.id", ondelete="CASCADE"))
    key: Mapped[str] = mapped_column(String(120))
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    __table_args__ = (UniqueConstraint("user_id", "key", name="uq_progress_user_key"),)


class AppUser(Base):
    """A login. Passwords are stored only as argon2 hashes."""
    __tablename__ = "app_user"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(String(10), default="learner")  # learner | admin
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    disabled: Mapped[bool] = mapped_column(Boolean, default=False)
    display_name: Mapped[str | None] = mapped_column(String(40), nullable=True)


class RefreshToken(Base):
    """Refresh tokens are random, stored hashed, single use and rotated on every refresh."""
    __tablename__ = "refresh_token"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("app_user.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)


class LoginAttempt(Base):
    """Failed logins per email, for rate limiting that works across serverless instances."""
    __tablename__ = "login_attempt"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(254), index=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


def session_factory(url: str | None = None) -> sessionmaker:
    return sessionmaker(bind=get_engine(url), expire_on_commit=False)


# Additive column changes for tables that already exist. Never drops or rewrites data.
_ADDITIVE = ["ALTER TABLE catalog_company ADD COLUMN IF NOT EXISTS website VARCHAR(255)",
             "ALTER TABLE app_user ADD COLUMN IF NOT EXISTS display_name VARCHAR(40)"]


def create_all(url: str | None = None) -> None:
    from sqlalchemy import text
    eng = get_engine(url)
    Base.metadata.create_all(eng)
    with eng.begin() as c:
        for stmt in _ADDITIVE:
            c.execute(text(stmt))


class InterviewRun(Base):
    """One evaluated mock interview. Stores scores and model cost so daily caps can be enforced.
    Transcripts are not stored."""
    __tablename__ = "interview_run"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("app_user.id", ondelete="CASCADE"), index=True)
    career: Mapped[str] = mapped_column(String(40))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    scorer: Mapped[str] = mapped_column(String(20))  # model | rubric
    overall: Mapped[float] = mapped_column(Numeric(5, 2))
    result: Mapped[dict] = mapped_column(JSON, default=dict)
    cost_usd: Mapped[float] = mapped_column(Numeric(10, 5), default=0)


class UserState(Base):
    """A signed-in user's personal settings (name, to-dos, career, custom problems, scores), one row each."""
    __tablename__ = "user_state"
    user_id: Mapped[int] = mapped_column(ForeignKey("app_user.id", ondelete="CASCADE"), primary_key=True)
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
