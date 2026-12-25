"""FastAPI app. All routes under /v1. Typed errors with stable codes, no stack traces."""

from collections.abc import Iterator
from datetime import date
from typing import Literal

from fastapi import Depends, FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from corpus.config import get_settings
from corpus.db import Entity, IntegrityResult, create_all, session_factory
from corpus.statements.service import build_ratios, build_statement
from corpus.synthetic.generator import SyntheticParams
from corpus.synthetic.store import create_synthetic

NOTICE = "Educational use only, not investment advice."


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str) -> None:
        self.status, self.code, self.message = status, code, message


def make_app(database_url: str | None = None) -> FastAPI:
    app = FastAPI(title="Corpus pilot", version="0.1.0")
    settings = get_settings()
    create_all(database_url)
    factory = session_factory(database_url)

    app.add_middleware(CORSMiddleware, allow_origins=[settings.cors_origin],
                       allow_methods=["GET", "POST"], allow_headers=["Content-Type"])

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        resp = await call_next(request)
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["Referrer-Policy"] = "no-referrer"
        resp.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
        return resp

    @app.exception_handler(ApiError)
    async def api_error(_: Request, exc: ApiError):
        return JSONResponse({"error": {"code": exc.code, "message": exc.message}}, exc.status)

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError):
        msgs = "; ".join(f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in exc.errors())
        return JSONResponse({"error": {"code": "invalid_request", "message": msgs}}, 422)

    @app.exception_handler(Exception)
    async def unhandled(_: Request, __: Exception):
        return JSONResponse({"error": {"code": "internal", "message": "Internal error"}}, 500)

    def db() -> Iterator[Session]:
        with factory() as s:
            yield s

    def entity(cik: str, s: Session) -> Entity:
        ent = s.scalar(select(Entity).where(Entity.cik == cik))
        if ent is None:
            raise ApiError(404, "company_not_found", f"No company with CIK {cik}")
        return ent

    def ent_json(e: Entity) -> dict:
        return {"cik": e.cik, "name": e.name, "ticker": e.ticker, "sic": e.sic,
                "is_synthetic": e.is_synthetic}

    @app.get("/healthz")
    def healthz():
        return {"status": "ok"}

    @app.get("/readyz")
    def readyz(s: Session = Depends(db)):
        s.execute(text("select 1"))
        return {"status": "ready"}

    @app.get("/v1/companies")
    def companies(s: Session = Depends(db)):
        rows = s.scalars(select(Entity).order_by(Entity.is_synthetic, Entity.ticker, Entity.name))
        return {"companies": [ent_json(e) for e in rows], "notice": NOTICE}

    @app.get("/v1/companies/{cik}")
    def company(cik: str, s: Session = Depends(db)):
        return ent_json(entity(cik, s))

    @app.get("/v1/companies/{cik}/statements")
    def statements(cik: str, type: Literal["income", "balance", "cashflow"] = "income",
                   as_of: date = Query(default_factory=date.today),
                   include_unpublished: bool = False, s: Session = Depends(db)):
        ent = entity(cik, s)
        view = build_statement(s, ent.id, type, as_of, include_unpublished)
        for c in view.checks:  # store every check result
            s.add(IntegrityResult(entity_id=ent.id, period_end=c.period_end, as_of=as_of,
                                  check_name=c.name, status=c.status, detail=c.detail))
        s.commit()
        return {
            "company": ent_json(ent), "type": type, "as_of": as_of.isoformat(),
            "periods": [{"end": d.isoformat(), "published": d not in view.unpublished}
                        for d in view.periods],
            "rows": view.rows,
            "checks": [{"name": c.name, "period_end": c.period_end.isoformat(),
                        "status": c.status, "detail": c.detail, "concepts": list(c.concepts)}
                       for c in view.checks],
            "notice": NOTICE,
        }

    @app.get("/v1/companies/{cik}/ratios")
    def ratios(cik: str, as_of: date = Query(default_factory=date.today),
               s: Session = Depends(db)):
        ent = entity(cik, s)
        periods, by_period = build_ratios(s, ent.id, as_of)
        return {
            "company": ent_json(ent), "as_of": as_of.isoformat(),
            "periods": [d.isoformat() for d in periods],
            "ratios": {d.isoformat(): [r.__dict__ for r in rs] for d, rs in by_period.items()},
            "notice": NOTICE,
        }

    @app.post("/v1/sandbox/companies")
    def sandbox(p: SyntheticParams, s: Session = Depends(db)):
        ent = create_synthetic(s, p)
        s.commit()
        return ent_json(ent)

    return app


app = make_app()
