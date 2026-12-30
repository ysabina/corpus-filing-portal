"""FastAPI app. All routes under /v1. Typed errors with stable codes, no stack traces."""

import os
import re
from collections.abc import Iterator
from datetime import UTC, date, datetime
from typing import Literal

from fastapi import Depends, FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from corpus.assistant.assistant import ask as assistant_ask
from corpus.auth import service as auth
from corpus.challenges import service as ch
from corpus.challenges.picture import picture as company_picture
from corpus.challenges.problems import BY_ID
from corpus.config import get_settings
from corpus.db import Entity, ForecastRun, IntegrityResult, create_all, session_factory
from corpus.finance.registry import TOOLS, catalogue
from corpus.finance.toolkit import ToolkitError
from corpus.forecast.engine import DRIVER_KEYS, ForecastError, backtest, build_forecast
from corpus.learning.lessons import CURRICULUM, Missing, build_lesson, concept_graph, make_ctx
from corpus.statements.selection import fiscal_year_ends, load_facts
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

    if len(settings.jwt_secret) < 32:
        raise RuntimeError("JWT_SECRET must be set to at least 32 characters")  # fail closed, never run open

    # Signing in is optional: anyone can read and solve. These routes need a signed-in user,
    # and loading filings (which calls SEC) needs an admin.
    NEEDS_USER = re.compile(r"^/v1/(auth/me(/name)?|progress|me/state|interviews(/evaluate)?|cases/[^/]+/(assistant|debrief)|drills/[^/]+/write|studies/[^/]+/(write|chat))$")
    ADMIN = [("POST", re.compile(r"^/v1/catalog/[^/]+/load$"))]

    @app.middleware("http")
    async def sessions(request: Request, call_next):
        path = request.url.path
        request.state.user = None
        if path.startswith("/v1/") and request.method != "OPTIONS":
            # CSRF: browsers cannot add this header cross-site without a CORS preflight we do not allow
            if request.method == "POST" and request.headers.get("x-corpus") != "1":
                return JSONResponse({"error": {"code": "csrf", "message": "Missing X-Corpus header"}}, 403)
            tok = request.cookies.get("corpus_at") or request.headers.get("authorization", "").removeprefix("Bearer ").strip()
            err = None
            if tok:
                try:
                    request.state.user = auth.decode_access(tok, settings.jwt_secret)
                except auth.AuthError as e:
                    err = e  # a stale token only matters where a user is required
            needs_admin = any(m == request.method and rx.match(path) for m, rx in ADMIN)
            if (NEEDS_USER.match(path) or needs_admin) and request.state.user is None:
                e = err or auth.AuthError("not_signed_in", "Sign in first")
                return JSONResponse({"error": {"code": e.code, "message": e.message}}, 401)
            if needs_admin and request.state.user["role"] != "admin":
                return JSONResponse({"error": {"code": "forbidden", "message": "Admins only"}}, 403)
        return await call_next(request)

    app.add_middleware(CORSMiddleware, allow_origins=[settings.cors_origin], allow_credentials=True,
                       allow_methods=["GET", "POST"], allow_headers=["Content-Type", "X-Corpus"])

    # Shared caches may keep public reference data that is the same for everyone; anything personal,
    # any write and any error is never stored.
    PUBLIC_CACHE = [(re.compile(r"^/v1/(careers(/[a-z-]+)?|catalog/tree-spec|toolkit|lessons)$"), 3600),
                    (re.compile(r"^/v1/news$"), 900), (re.compile(r"^/v1/careers/[a-z-]+/news$"), 1800), (re.compile(r"^/v1/careers/[a-z-]+/watch$"), 1800), (re.compile(r"^/v1/careers/[a-z-]+/episodes$"), 1800), (re.compile(r"^/v1/(problems|catalog/movers)$"), 300)]

    def cache_policy(method: str, path: str, status: int) -> str:
        if method == "GET" and status == 200:
            for rx, ttl in PUBLIC_CACHE:
                if rx.match(path):
                    return f"public, max-age={min(ttl, 300)}, s-maxage={ttl}, stale-while-revalidate={ttl}"
        return "no-store"

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        resp = await call_next(request)
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["Referrer-Policy"] = "no-referrer"
        resp.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
        resp.headers["Cache-Control"] = cache_policy(request.method, request.url.path, resp.status_code)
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

    @app.get("/v1/model/status")
    def model_status_route():
        from corpus.assistant.assistant import model_status
        return model_status()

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

    # ------------------------------------------------------------ toolkit
    @app.get("/v1/toolkit")
    def toolkit_list():
        return {"tools": catalogue()}

    @app.post("/v1/toolkit/{name}")
    def toolkit_run(name: str, body: dict):
        if name not in TOOLS:
            raise ApiError(404, "tool_not_found", f"No tool named {name}")
        _, _, model, fn = TOOLS[name]
        try:
            args = model.model_validate(body)
        except ValidationError as e:
            msg = "; ".join(f"{'.'.join(map(str, x['loc']))}: {x['msg']}" for x in e.errors())
            raise ApiError(422, "invalid_request", msg) from None
        try:
            r = fn(args)
        except ToolkitError as e:
            raise ApiError(422, "toolkit_error", str(e)) from None
        return {"tool": name, "value": r.value, "formula": r.formula, "steps": r.steps, "extra": r.extra}

    # ------------------------------------------------------------ lessons
    graph = concept_graph()
    order = graph.topo_order(key=lambda n: (CURRICULUM[n][3], list(CURRICULUM).index(n)))

    def lesson_json(L, include_steps=True):
        return {"id": L.id, "title": L.title, "level": L.level, "level_name": L.level_name, "summary": L.summary,
                "formula_name": L.formula_name, "formula": L.formula, "sections": L.sections,
                "worked": L.worked if include_steps else [], "assumptions": L.assumptions,
                "questions": [q.public() for q in L.questions],
                "prerequisites": CURRICULUM[L.id][1]}

    @app.get("/v1/lessons")
    def lessons(cik: str | None = None, as_of: date = Query(default_factory=date.today),
                s: Session = Depends(db)):
        avail: dict[str, str | None] = {}
        if cik:
            ent = entity(cik, s)
            ctx = make_ctx(s, ent.id, ent.name, ent.is_synthetic, as_of)
            for lid in order:
                try:
                    build_lesson(ctx, lid)
                    avail[lid] = None
                except Missing as m:
                    avail[lid] = str(m)
        return {"lessons": [{"id": lid, "title": CURRICULUM[lid][2], "level": CURRICULUM[lid][3],
                             "prerequisites": CURRICULUM[lid][1], "unavailable": avail.get(lid)} for lid in order],
                "levels": {1: "Foundations", 2: "Statement analysis", 3: "Cost of capital", 4: "Valuation and prediction"}}

    @app.get("/v1/lessons/{lesson_id}")
    def lesson(lesson_id: str, cik: str, as_of: date = Query(default_factory=date.today),
               s: Session = Depends(db)):
        if lesson_id not in CURRICULUM:
            raise ApiError(404, "lesson_not_found", f"No lesson {lesson_id}")
        ent = entity(cik, s)
        try:
            L = build_lesson(make_ctx(s, ent.id, ent.name, ent.is_synthetic, as_of), lesson_id)
        except Missing as m:
            raise ApiError(409, "lesson_data_missing", f"{m}. Try this lesson with a fictional company.") from None
        return {"company": ent_json(ent), "as_of": as_of.isoformat(), "lesson": lesson_json(L), "notice": NOTICE}

    class Attempt(BaseModel):
        cik: str
        as_of: date
        answers: dict[str, int]

    @app.post("/v1/quizzes/{lesson_id}/attempts")
    def attempt(lesson_id: str, a: Attempt, s: Session = Depends(db)):
        if lesson_id not in CURRICULUM:
            raise ApiError(404, "lesson_not_found", f"No lesson {lesson_id}")
        ent = entity(a.cik, s)
        try:
            L = build_lesson(make_ctx(s, ent.id, ent.name, ent.is_synthetic, a.as_of), lesson_id)
        except Missing as m:
            raise ApiError(409, "lesson_data_missing", str(m)) from None
        results = []
        for q in L.questions:
            chosen = a.answers.get(q.id)
            results.append({"id": q.id, "chosen": chosen, "correct_index": q.answer_index,
                            "correct": chosen == q.answer_index, "explanation": q.explanation})
        score = sum(r["correct"] for r in results) / len(results) if results else 0.0
        return {"lesson_id": lesson_id, "score": score, "results": results}

    # ------------------------------------------------------------ forecasts
    class ForecastRequest(BaseModel):
        cik: str
        as_of: date = Field(default_factory=date.today)
        years: int = Field(5, ge=1, le=10)
        wacc: float = Field(0.08, gt=0, le=0.5)
        terminal_growth: float = Field(0.025, ge=-0.05, le=0.1)
        overrides: dict[str, float] = Field(default_factory=dict)

    def forecast_json(fc) -> dict:
        return {"base_year": fc.base_year, "years": fc.years,
                "drivers": [{"key": d.key, "label": d.label, "value": d.value, "basis": d.basis, "spread": d.spread,
                             "support": d.support, "overridden": d.overridden, "history": d.history}
                            for d in fc.drivers.values()],
                "rows": fc.rows, "valuation": fc.valuation, "assumptions": fc.assumptions,
                "history": fc.history, "notes": fc.notes}

    @app.post("/v1/forecasts")
    def forecast(req: ForecastRequest, s: Session = Depends(db)):
        bad = set(req.overrides) - set(DRIVER_KEYS)
        if bad:
            raise ApiError(422, "invalid_request", f"unknown drivers: {', '.join(sorted(bad))}")
        if req.wacc <= req.terminal_growth:
            raise ApiError(422, "invalid_request", "WACC must exceed terminal growth")
        ent = entity(req.cik, s)
        facts = load_facts(s, ent.id, req.as_of)
        try:
            fc = build_forecast(facts, fiscal_year_ends(facts, limit=100), req.years, req.wacc,
                                req.terminal_growth, req.overrides)
        except ForecastError as e:
            raise ApiError(409, "forecast_data_missing", str(e)) from None
        out = forecast_json(fc)
        run = ForecastRun(entity_id=ent.id, as_of=req.as_of, created_at=datetime.now(UTC),
                          inputs=req.model_dump(mode="json"), outputs=out)
        s.add(run)
        s.commit()
        return {"id": run.id, "company": ent_json(ent), "as_of": req.as_of.isoformat(),
                "hypothetical": bool(req.overrides), "forecast": out, "notice": NOTICE}

    @app.get("/v1/forecasts/{forecast_id}/backtest")
    def forecast_backtest(forecast_id: int, s: Session = Depends(db)):
        run = s.get(ForecastRun, forecast_id)
        if run is None:
            raise ApiError(404, "forecast_not_found", f"No forecast {forecast_id}")
        ent = s.get(Entity, run.entity_id)
        if ent is None or ent.is_synthetic:
            raise ApiError(409, "backtest_unavailable", "Backtests run on real filings only, never on fictional data")
        return backtest(s, ent.id, today=run.as_of)

    # ------------------------------------------------------------ problems
    @app.get("/v1/problems")
    def problems(as_of: date = Query(default_factory=date.today), s: Session = Depends(db)):
        ranked = ch.data_scores(s, as_of)
        from corpus.learning import reasoning as rz
        items = ch.catalogue_list(s, as_of)
        for it in items:
            cid = rz.concept_of(BY_ID[it["id"]].pattern) if it.get("id") in BY_ID else None
            if cid:
                c = rz.CONCEPTS[cid]
                it |= {"concept": cid, "area": c["area"], "area_label": rz.AREAS[c["area"]], "skill": c["skill"], "tests": c["tests"]}
        return {"problems": items, "areas": rz.AREAS, "skills": rz.SKILLS,
                "data_ranking": [{"ticker": e.ticker, "name": e.name, "coverage": n / t} for e, n, t in ranked],
                "notice": NOTICE}

    class ReasonCheck(BaseModel):
        part: str = Field(max_length=40, pattern=r"^(frame|choose|[a-z-]+:\d)$")
        choice: int = Field(ge=0, le=9)

    @app.get("/v1/problems/{pid}/reasoning")
    def problem_reasoning(pid: str):
        from corpus.learning import reasoning as rz
        cid = rz.concept_of(BY_ID[pid].pattern) if pid in BY_ID else None
        if not cid:
            raise ApiError(404, "no_reasoning", f"No reasoning for {pid}")
        return rz.public(cid)

    @app.get("/v1/problems/{pid}/quiz")
    def problem_quiz(pid: str, seed: int = 0):
        from corpus.learning import reasoning as rz
        cid = rz.concept_of(BY_ID[pid].pattern) if pid in BY_ID else None
        if not cid:
            raise ApiError(404, "no_reasoning", f"No quiz for {pid}")
        return {"concept": cid, "area_label": rz.AREAS[rz.CONCEPTS[cid]["area"]], "questions": rz.quiz(cid, seed)}

    @app.post("/v1/reasoning/{cid}/check")
    def reasoning_check(cid: str, body: ReasonCheck):
        from corpus.learning import reasoning as rz
        if cid not in rz.CONCEPTS:
            raise ApiError(404, "no_concept", f"No concept {cid}")
        try:
            return rz.check(cid, body.part, body.choice)
        except (KeyError, IndexError, ValueError):
            raise ApiError(400, "bad_part", "Unknown question") from None

    def load_problem(pid: str, as_of: date, cik: str | None, s: Session, quote_id: int | None = None):
        if pid not in BY_ID:
            raise ApiError(404, "problem_not_found", f"No problem {pid}")
        try:
            return ch.get(s, pid, as_of, cik, quote_id)
        except Missing as m:
            raise ApiError(409, "problem_data_missing", str(m)) from None

    @app.get("/v1/problems/{pid}")
    def problem(pid: str, as_of: date = Query(default_factory=date.today), cik: str | None = None,
                quote_id: int | None = None, s: Session = Depends(db)):
        spec, built, ent, cov = load_problem(pid, as_of, cik, s, quote_id)
        s.commit()  # keep a freshly fetched quote so grading can reuse it by id
        return ch.public(spec, built, ent, cov, as_of, getattr(built, "market", None)) | {"notice": NOTICE}

    class Submission(BaseModel):
        as_of: date
        cik: str | None = None
        values: dict[str, float | None]
        reveal: bool = False
        quote_id: int | None = None

    @app.post("/v1/problems/{pid}/submit")
    def submit(pid: str, sub: Submission, s: Session = Depends(db)):
        _, built, _, _ = load_problem(pid, sub.as_of, sub.cik, s, sub.quote_id)
        return ch.grade(built, sub.values, sub.reveal)

    class Question(BaseModel):
        as_of: date
        cik: str | None = None
        question: str = Field(min_length=1, max_length=500)
        focus: str | None = Field(None, pattern=r"^[A-Z]{1,2}\d{1,3}$")
        values: dict[str, float | None] = Field(default_factory=dict)
        quote_id: int | None = None

    @app.post("/v1/problems/{pid}/assistant")
    def assistant(pid: str, q: Question, s: Session = Depends(db)):
        _, built, ent, _ = load_problem(pid, q.as_of, q.cik, s, q.quote_id)
        from corpus.challenges.framework import check
        solved = {t.addr for t in built.targets if check(t, q.values.get(t.addr))}  # server decides what is solved
        return assistant_ask(s, pid, ent.cik, q.as_of.isoformat(), built, q.question, q.focus, solved)

    @app.get("/v1/companies/{cik}/picture")
    def picture(cik: str, as_of: date = Query(default_factory=date.today), s: Session = Depends(db)):
        ent = entity(cik, s)
        return {"company": ent_json(ent), "as_of": as_of.isoformat(), **company_picture(s, ent.id, as_of), "notice": NOTICE}

    # ------------------------------------------------------------ auth
    class Login(BaseModel):
        email: str = Field(min_length=3, max_length=254)
        password: str = Field(min_length=1, max_length=200)

    class Register(Login):
        code: str = Field(default="", max_length=200)  # ignored; kept so older clients still work
        name: str = Field(default="", max_length=40)

    class NameIn(BaseModel):
        name: str = Field(min_length=1, max_length=40)

    def set_session(resp: JSONResponse, u, refresh: str) -> JSONResponse:
        kw = {"httponly": True, "secure": settings.cookie_secure, "samesite": "lax", "path": "/"}
        resp.set_cookie("corpus_at", auth.access_token(u, settings.jwt_secret), max_age=int(auth.ACCESS_TTL.total_seconds()), **kw)
        resp.set_cookie("corpus_rt", refresh, max_age=int(auth.REFRESH_TTL.total_seconds()), **kw)
        return resp

    def me_json(u) -> dict:
        return {"user": {"id": u.id, "email": u.email, "role": u.role, "name": u.display_name}}

    def auth_call(fn):
        try:
            return fn()
        except auth.AuthError as e:
            raise ApiError(e.status, e.code, e.message) from None

    @app.post("/v1/auth/login")
    def login(body: Login, s: Session = Depends(db)):
        u = auth_call(lambda: auth.authenticate(s, body.email, body.password))
        rt = auth.issue_refresh(s, u)
        s.commit()
        return set_session(JSONResponse(me_json(u)), u, rt)

    @app.post("/v1/auth/register")
    def register(body: Register, s: Session = Depends(db)):
        u = auth_call(lambda: auth.create_user(s, body.email, body.password, "learner", body.name))
        rt = auth.issue_refresh(s, u)
        s.commit()
        return set_session(JSONResponse(me_json(u)), u, rt)

    @app.post("/v1/auth/refresh")
    def refresh(request: Request, s: Session = Depends(db)):
        u, rt = auth_call(lambda: auth.rotate_refresh(s, request.cookies.get("corpus_rt", "")))
        s.commit()
        return set_session(JSONResponse(me_json(u)), u, rt)

    @app.post("/v1/auth/logout")
    def logout(request: Request, s: Session = Depends(db)):
        if tok := request.cookies.get("corpus_rt"):
            auth.revoke_refresh(s, tok)
            s.commit()
        resp = JSONResponse({"ok": True})
        for c in ("corpus_at", "corpus_rt"):
            resp.delete_cookie(c, path="/")
        return resp

    @app.post("/v1/auth/me/name")
    def set_name(body: NameIn, request: Request, s: Session = Depends(db)):
        from corpus.db import AppUser
        u = s.get(AppUser, int(request.state.user["sub"]))
        if u is None or u.disabled:
            raise ApiError(401, "bad_token", "Not signed in")
        n = auth.clean_name(body.name)
        if not n:
            raise ApiError(422, "bad_name", "Enter a name")
        u.display_name = n
        s.commit()
        return me_json(u)

    @app.get("/v1/auth/me")
    def me(request: Request, s: Session = Depends(db)):
        from corpus.db import AppUser
        u = s.get(AppUser, int(request.state.user["sub"]))
        if u is None or u.disabled:
            raise ApiError(401, "bad_token", "Not signed in")
        return me_json(u)

    # ------------------------------------------------------------ saved progress
    from corpus.auth import progress as prog

    class ProgressIn(BaseModel):
        items: dict[str, dict] = Field(max_length=prog.MAX_ITEMS)

    @app.get("/v1/progress")
    def progress_get(request: Request, s: Session = Depends(db)):
        return {"items": prog.load(s, int(request.state.user["sub"]))}

    @app.post("/v1/progress")
    def progress_save(body: ProgressIn, request: Request, s: Session = Depends(db)):
        try:
            items = prog.save(s, int(request.state.user["sub"]), body.items)
        except ValueError as e:
            raise ApiError(422, "bad_progress", str(e)) from None
        s.commit()
        return {"items": items}

    # ------------------------------------------------------------ catalogue and company workspace
    from corpus.catalog import universe as cat
    from corpus.challenges.tree import company_tree
    from corpus.db import CatalogCompany
    from corpus.ingest.fetcher import Fetcher, RateLimiter
    from corpus.market import quotes as mk

    _fetcher: list[Fetcher] = []

    def fetcher() -> Fetcher:
        if not _fetcher:
            _fetcher.append(Fetcher(settings.sec_user_agent, RateLimiter(settings.max_requests_per_second)))
        return _fetcher[0]

    def cat_json(c: CatalogCompany) -> dict:
        return {"cik": c.cik, "ticker": c.ticker, "name": c.name, "exchange": c.exchange, "in_sp500": c.in_sp500,
                "sector": c.sector, "industry": c.industry, "status": c.load_status, "detail": c.load_detail,
                "loaded_at": c.loaded_at.isoformat() if c.loaded_at else None, "domain": cat.domain_of(c.website)}

    @app.get("/v1/catalog")
    def catalog(q: str = Query("", max_length=80), sp500: bool | None = None, sector: str | None = Query(None, max_length=80),
                loaded: bool | None = None, limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0), s: Session = Depends(db)):
        total, rows = cat.search(s, q, sp500, sector, loaded, limit, offset)
        sectors = sorted(x for x in s.scalars(select(CatalogCompany.sector).where(CatalogCompany.sector.is_not(None)).distinct()) if x)
        counts = {"all": s.query(CatalogCompany).count(), "sp500": s.query(CatalogCompany).filter(CatalogCompany.in_sp500).count(),
                  "loaded": s.query(CatalogCompany).filter(CatalogCompany.load_status == "loaded").count()}
        return {"total": total, "companies": [cat_json(c) for c in rows], "sectors": sectors, "counts": counts}

    @app.get("/v1/catalog/tree-spec")
    def catalog_tree_spec():
        from corpus.challenges.tree import tree_spec
        return tree_spec()

    @app.get("/v1/catalog/movers")
    def catalog_movers(kind: Literal["gainers", "losers", "active"] = "gainers", s: Session = Depends(db)):
        rows = mk.movers(kind)
        tick = [r["ticker"] for r in rows]
        known = {c.ticker.upper(): c for c in s.scalars(select(CatalogCompany).where(CatalogCompany.ticker.in_(tick)))}
        for r in rows:
            c = known.get((r["ticker"] or "").upper())
            r["cik"], r["status"], r["in_sp500"] = (c.cik, c.load_status, c.in_sp500) if c else (None, "not_in_sec", False)
            r["domain"] = cat.domain_of(c.website) if c else None
        return {"kind": kind, "movers": rows, "source": "Yahoo Finance via yfinance, delayed, personal use",
                "note": None if rows else "Yahoo Finance did not return a movers list. Try again in a few minutes."}

    @app.post("/v1/catalog/{cik}/load")
    def catalog_load(cik: str, s: Session = Depends(db)):
        if not cik.isdigit() or len(cik) != 10:
            raise ApiError(422, "bad_cik", "CIK must be 10 digits")
        try:
            res = cat.load_company(s, fetcher(), settings.raw_dir, cik)
        except KeyError:
            raise ApiError(404, "not_in_catalog", f"No catalogue company {cik}") from None
        s.commit()
        return res

    @app.get("/v1/catalog/{cik}/profile")
    def catalog_profile(cik: str, as_of: date = Query(default_factory=date.today), s: Session = Depends(db)):
        c = s.get(CatalogCompany, cik)
        if c is None:
            raise ApiError(404, "not_in_catalog", f"No catalogue company {cik}")
        q = mk.get_quote(s, settings.raw_dir, c.ticker)
        if q is not None and not c.website and (q.profile or {}).get("website"):
            c.website = str(q.profile["website"])[:255]
        s.commit()
        out = {"company": cat_json(c), "quote": mk.quote_dict(q), "history": mk.history(c.ticker), "notice": NOTICE}
        ent = cat.entity_for(s, cik)
        if ent is None or c.load_status != "loaded":
            return out | {"snapshot": None, "tree": None}
        ctx = make_ctx(s, ent.id, ent.name, False, as_of)
        keys = [("revenue", "Revenue"), ("operating_income", "Operating income"), ("net_income", "Net income"),
                ("cfo", "Operating cash flow"), ("capex", "Capex"), ("cash", "Cash"), ("long_term_debt", "Long-term debt"),
                ("total_assets", "Total assets"), ("total_equity", "Equity")]
        years = ctx.periods[-5:]
        snap = {"years": [ctx.fy(d) for d in years],
                "rows": [{"key": k, "label": lbl, "values": [(ctx.facts[(k, d)].value if (k, d) in ctx.facts else None) for d in years]} for k, lbl in keys]}
        return out | {"snapshot": snap, "tree": company_tree(s, ent, as_of, q is not None)}

    # ------------------------------------------------------------ careers, cases and mock interviews
    from corpus.careers import catalog as careers
    from corpus.careers import interview as iv

    class CaseAnswer(BaseModel):
        choice: int = Field(ge=0, le=9)

    class InterviewIn(BaseModel):
        career: str = Field(max_length=40, pattern=r"^[a-z-]+$")
        answers: dict[str, str] = Field(max_length=10)

    @app.get("/v1/careers")
    def careers_list():
        return {"careers": [careers.public_career(c, full=False) for c in careers.CAREERS],
                "model_scoring": bool(os.environ.get("ANTHROPIC_API_KEY"))}

    @app.get("/v1/careers/{cid}")
    def career_get(cid: str):
        c = careers.BY_ID.get(cid)
        if not c:
            raise ApiError(404, "career_not_found", f"No career {cid}")
        return careers.public_career(c)

    @app.post("/v1/cases/{case_id}/decide")
    def case_decide(case_id: str, a: CaseAnswer):
        if case_id not in careers.CASES:
            raise ApiError(404, "case_not_found", f"No case {case_id}")
        return careers.decide(case_id, a.choice)

    @app.post("/v1/interviews/evaluate")
    def interview_eval(body: InterviewIn, request: Request, s: Session = Depends(db)):
        if any(len(v) > 6000 for v in body.answers.values()):
            raise ApiError(422, "answer_too_long", "Each answer must be under 6000 characters")
        try:
            return iv.evaluate(s, int(request.state.user["sub"]), body.career, body.answers)
        except iv.InterviewError as e:
            raise ApiError(e.status, e.code, e.message) from None

    from corpus.careers import coach
    from corpus.challenges import own
    from corpus.market import news as news_mod

    class CoachIn(BaseModel):
        question: str = Field(min_length=1, max_length=600)
        name: str = Field(default="", max_length=40)

    @app.post("/v1/cases/{case_id}/assistant")
    def case_assistant(case_id: str, body: CoachIn, request: Request, s: Session = Depends(db)):
        try:
            return coach.ask(s, int(request.state.user["sub"]), case_id, body.question, body.name)
        except coach.CoachError as e:
            raise ApiError(e.status, e.code, e.message) from None

    from corpus.careers import debrief as debrief_mod

    class DebriefIn(BaseModel):
        text: str = Field(min_length=1, max_length=3000)
        name: str = Field(default="", max_length=40)

    @app.get("/v1/cases/{case_id}/guide")
    def case_guide(case_id: str, as_of: date = Query(default_factory=date.today), s: Session = Depends(db)):
        try:
            return debrief_mod.guide(s, case_id, as_of)
        except debrief_mod.DebriefError as e:
            raise ApiError(e.status, e.code, e.message) from None

    @app.post("/v1/cases/{case_id}/debrief")
    def case_debrief(case_id: str, body: DebriefIn, request: Request, s: Session = Depends(db)):
        try:
            return debrief_mod.evaluate(s, int(request.state.user["sub"]), case_id, body.text, body.name)
        except debrief_mod.DebriefError as e:
            raise ApiError(e.status, e.code, e.message) from None

    @app.get("/v1/careers/{cid}/episodes")
    def career_episodes(cid: str):
        from corpus.careers import episodes as eps
        if cid not in careers.BY_ID:
            raise ApiError(404, "career_not_found", f"No career {cid}")
        return {"career": cid, "episodes": eps.season(cid), "traits": list(eps.TRAITS),
                "notice": "Offices, people and numbers are FICTIONAL. Real-event cards state only facts from the cited sources."}

    from corpus.careers import drills as drills_mod

    class DrillIn(BaseModel):
        value: str | float | list[str] = Field(default="")

    class DrillWrite(BaseModel):
        text: str = Field(min_length=1, max_length=3000)

    @app.get("/v1/careers/{cid}/drills")
    def career_drills(cid: str):
        if cid not in careers.BY_ID:
            raise ApiError(404, "career_not_found", f"No career {cid}")
        return {"career": cid, "skills": drills_mod.SKILLS, "drills": [drills_mod.public(d) for d in drills_mod.for_career(cid)],
                "model_scoring": bool(os.environ.get("ANTHROPIC_API_KEY")),
                "notice": "Situations, people and numbers are FICTIONAL."}

    @app.post("/v1/drills/{did}/check")
    def drill_check(did: str, body: DrillIn):
        d = drills_mod.ALL.get(did)
        if not d:
            raise ApiError(404, "drill_not_found", f"No drill {did}")
        if isinstance(body.value, list) and len(body.value) > 12:
            raise ApiError(422, "bad_order", "Too many steps")
        try:
            return drills_mod.check(d, body.value)
        except drills_mod.DrillError as e:
            raise ApiError(e.status, e.code, e.message) from None

    @app.post("/v1/drills/{did}/write")
    def drill_write(did: str, body: DrillWrite, request: Request, s: Session = Depends(db)):
        d = drills_mod.ALL.get(did)
        if not d or d.kind != "write":
            raise ApiError(404, "drill_not_found", f"No writing drill {did}")
        try:
            return drills_mod.score_write(s, int(request.state.user["sub"]), d, body.text)
        except drills_mod.DrillError as e:
            raise ApiError(e.status, e.code, e.message) from None

    from corpus.careers import studies as studies_mod

    class StudyCheck(BaseModel):
        stage: str = Field(pattern="^(analyze|graph|present)$")
        answers: dict[str, float | int | str | None]

    class StudyWrite(BaseModel):
        stage: str = Field(pattern="^(document|present)$")
        fields: dict[str, str]

    def _study(sid: str):
        st = studies_mod.all_studies().get(sid)
        if not st:
            raise ApiError(404, "study_not_found", f"No case study {sid}")
        return st

    @app.get("/v1/careers/{cid}/studies")
    def career_studies(cid: str):
        order = {"template": 0, "guided": 1, "advanced": 2}
        out = [{"id": x.id, "title": x.title, "fictional": x.fictional, **{k: desk_mod.public_spec(x.id)[k] for k in ("side", "tier")}} for x in studies_mod.for_career(cid)]
        return {"career": cid, "studies": sorted(out, key=lambda x: order.get(x["tier"], 0))}

    @app.get("/v1/studies/{sid}")
    def study_get(sid: str):
        return studies_mod.public(_study(sid)) | {"desk": desk_mod.public_spec(sid)}

    from corpus.careers import desk as desk_mod
    from corpus.careers import objectives as obj_mod
    from corpus.careers import watch as watch_mod

    class Ticket(BaseModel):
        symbol: str = Field(max_length=12, pattern="^[A-Z0-9]+$")
        side: str = Field(pattern="^(buy|sell)$")
        qty: float = Field(gt=0, lt=1e9)

    class TradeIn(BaseModel):
        tickets: list[Ticket] = Field(max_length=50)

    class ChatIn(BaseModel):
        messages: list[dict[str, str]] = Field(max_length=30)

    def _desk(fn, *a):
        try:
            return fn(*a)
        except desk_mod.DeskError as e:
            raise ApiError(e.status, e.code, e.message) from None

    @app.get("/v1/terminal/screens")
    def terminal_screens():
        return desk_mod.screens() | {"instruments": desk_mod.instruments(), "notice": "Mock terminal for training. Not Bloomberg. Data from stored official snapshots or FICTIONAL, as labelled."}

    @app.post("/v1/terminal/ticket")
    def terminal_ticket(body: Ticket):
        return _desk(desk_mod.price_ticket, body.symbol, body.side, body.qty)

    @app.post("/v1/studies/{sid}/trade")
    def study_trade(sid: str, body: TradeIn):
        _study(sid)
        return _desk(desk_mod.check_trade, sid, [t.model_dump() for t in body.tickets])

    @app.post("/v1/studies/{sid}/chat")
    def study_chat(sid: str, body: ChatIn, request: Request, s: Session = Depends(db)):
        st = _study(sid)
        facts = "; ".join(f"{c.text} -> {c.why}" for c in [*st.analyze, *st.graph, st.decision])
        t = (desk_mod.spec(sid) or {}).get("trade") or {}
        facts += f"; Hedge: {t.get('task', '')} -> {t.get('why', '')}"
        return _desk(desk_mod.chat, s, int(request.state.user["sub"]), sid, facts[:4000], body.messages)

    @app.get("/v1/careers/{cid}/objectives")
    def career_objectives(cid: str):
        from corpus.challenges.problems import BY_ID as PB
        studies = {x.id: x.title for x in studies_mod.for_career(cid)}
        objs = [o | {"case_titles": {c: PB[c].title for c in o["cases"] if c in PB}, "study_title": studies.get(o["study"] or ""), "theory": obj_mod.THEORY.get(o["id"])}
                for o in obj_mod.OBJECTIVES.get(cid, [])]
        return {"career": cid, "side": obj_mod.CAREER_SIDE.get(cid, "both"), "mastery": obj_mod.MASTERY, "kpis": obj_mod.KPIS,
                "study_kpis": obj_mod.STUDY_KPIS, "sides": obj_mod.SIDES, "objectives": objs}

    from corpus.careers import predict as predict_mod

    class NewsIn(BaseModel):
        title: str = Field(min_length=1, max_length=400)
        summary: str = Field(default="", max_length=3000)
        provider: str = Field(default="", max_length=120)
        url: str = Field(default="", max_length=600)
        event: str = Field(min_length=1, max_length=120)

    @app.post("/v1/careers/{cid}/predict")
    def career_predict(cid: str, body: NewsIn, request: Request, s: Session = Depends(db)):
        """News to prediction card. Signed-in users get the agent-written card within daily caps;
        everyone else gets the playbook card. Statistics always come from code."""
        if cid not in careers.BY_ID:
            raise ApiError(404, "career_not_found", f"No career {cid}")
        ev = next((w for w in watch_mod.PLAYBOOK.get(cid, []) if w["event"] == body.event), None)
        if ev is None:
            raise ApiError(404, "event_not_found", "That event is not on this desk's watch list")
        news = body.model_dump()
        prov, user = None, request.state.user
        if user is not None:
            from datetime import UTC, datetime, timedelta

            from sqlalchemy import func

            from corpus.assistant.assistant import provider as _prov
            from corpus.db import InterviewRun
            since = datetime.now(UTC) - timedelta(days=1)
            q = select(func.count()).select_from(InterviewRun).where(InterviewRun.scorer == "predict", InterviewRun.created_at >= since)
            uid = int(user["sub"])
            if (s.scalar(q.where(InterviewRun.user_id == uid)) or 0) < 30 and (s.scalar(q) or 0) < 500:
                prov = _prov()
        key = f"{cid}|{'agent' if prov is not None else 'playbook'}|{body.url or body.title}"
        cached = key in predict_mod._CACHE
        out = predict_mod.card(news, ev, cid, prov)
        if prov is not None and not cached and out.get("agent") != "offline":
            from datetime import UTC, datetime

            from corpus.db import InterviewRun
            s.add(InterviewRun(user_id=int(user["sub"]), career=cid, created_at=datetime.now(UTC), scorer="predict", overall=0, result={"url": body.url[:300]}, cost_usd=0))
            s.commit()
        return out | {"signed_in": user is not None}

    class PredictSheetIn(BaseModel):
        series: str = Field(min_length=2, max_length=10)
        horizon: int = Field(default=5, ge=1, le=20)
        move: float = Field(ge=-10000, le=10000)
        p_up: float = Field(ge=0, le=1)
        title: str = Field(default="", max_length=200)
        values: dict[str, float | None] = Field(default_factory=dict, max_length=80)
        reveal: bool = False

    @app.post("/v1/predict/sheet")
    def predict_sheet(body: PredictSheetIn):
        try:
            built = predict_mod.build_sheet(body.series, body.horizon, body.move, body.p_up, body.title)
        except (KeyError, ValueError) as e:
            raise ApiError(422, "bad_prediction", str(e)) from None
        spec = {"title": built.title, "brief": built.brief, "cells": built.cells, "col_widths": built.col_widths,
                "targets": [{"addr": t.addr, "label": t.label, "fmt": t.fmt, "hint": t.hint} for t in built.targets],
                "background": built.background, "reference": built.reference}
        return spec | {"grade": ch.grade(built, body.values, body.reveal)} if (body.values or body.reveal) else spec

    @app.get("/v1/careers/{cid}/watch")
    def career_watch(cid: str):
        from corpus.market import career_news as cn
        c = careers.BY_ID.get(cid)
        if not c:
            raise ApiError(404, "career_not_found", f"No career {cid}")
        try:
            items = cn.for_tickers(cid, c.tickers)
        except Exception:  # noqa: BLE001 - playbook still useful without headlines
            items = []
        return {"playbook": watch_mod.PLAYBOOK.get(cid, []), "lens": watch_mod.SIDE_LENS, "side": obj_mod.CAREER_SIDE.get(cid, "both"),
                "headlines": watch_mod.tag(items, cid), "source": "Headlines: Yahoo Finance via yfinance, for personal study. Dates: official calendars linked."}

    @app.post("/v1/studies/{sid}/check")
    def study_check(sid: str, body: StudyCheck):
        return studies_mod.check(_study(sid), body.stage, {k: v for k, v in list(body.answers.items())[:20]})

    @app.post("/v1/studies/{sid}/write")
    def study_write(sid: str, body: StudyWrite, request: Request, s: Session = Depends(db)):
        try:
            return studies_mod.write(s, int(request.state.user["sub"]), _study(sid), body.stage, dict(list(body.fields.items())[:6]))
        except studies_mod.StudyError as e:
            raise ApiError(e.status, e.code, e.message) from None

    @app.get("/v1/careers/{cid}/news")
    def career_news(cid: str):
        from corpus.market import career_news as cn
        c = careers.BY_ID.get(cid)
        if not c:
            raise ApiError(404, "career_not_found", f"No career {cid}")
        return {"items": cn.for_tickers(cid, c.tickers), "tickers": c.tickers,
                "source": "Yahoo Finance via yfinance, for personal study"}

    class OwnIn(BaseModel):
        inputs: dict[str, float | None] = Field(max_length=20)
        values: dict[str, float | None] = Field(default_factory=dict, max_length=40)
        reveal: bool = False

    @app.post("/v1/own/statement")
    def own_statement(body: OwnIn):
        if any(v is not None and (abs(v) > 1e13 or v != v) for v in body.inputs.values()):
            raise ApiError(422, "bad_input", "Numbers must be finite and below 10 trillion")
        try:
            built = own.build({k: v for k, v in body.inputs.items() if v is not None})
        except own.OwnError as e:
            raise ApiError(422, "own_incomplete", str(e)) from None
        spec = {"title": built.title, "brief": built.brief, "cells": built.cells, "col_widths": built.col_widths,
                "targets": [{"addr": t.addr, "label": t.label, "fmt": t.fmt, "hint": t.hint} for t in built.targets],
                "background": built.background, "reference": built.reference, "fields": own.FIELDS}
        return spec | {"grade": ch.grade(built, body.values, body.reveal)} if (body.values or body.reveal) else spec

    @app.get("/v1/news")
    def news(s: Session = Depends(db)):
        try:
            out = news_mod.latest(fetcher())
            ciks = {i["cik"] for i in out["items"]}
            sites = {c.cik: c.website for c in s.scalars(select(CatalogCompany).where(CatalogCompany.cik.in_(ciks)))}
            return out | {"items": [i | {"domain": cat.domain_of(sites.get(i["cik"]))} for i in out["items"]]}
        except Exception:
            raise ApiError(503, "news_unavailable", "Filing news is unavailable right now") from None

    from corpus.auth import state as ustate

    class StateIn(BaseModel):
        fields: dict[str, dict] = Field(max_length=20)

    @app.get("/v1/me/state")
    def state_get(request: Request, s: Session = Depends(db)):
        return {"fields": ustate.load(s, int(request.state.user["sub"]))}

    @app.post("/v1/me/state")
    def state_save(body: StateIn, request: Request, s: Session = Depends(db)):
        try:
            return {"fields": ustate.save(s, int(request.state.user["sub"]), body.fields)}
        except ValueError as e:
            raise ApiError(413, "state_too_large", str(e)) from None

    @app.get("/v1/interviews")
    def interview_history(request: Request, s: Session = Depends(db)):
        return {"runs": iv.history(s, int(request.state.user["sub"]))}

    return app


app = make_app()
