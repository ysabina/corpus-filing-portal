import os

os.environ.setdefault("JWT_SECRET", "test-secret-" + "x" * 40)
os.environ["COOKIE_SECURE"] = "0"  # TestClient talks plain http
os.environ.setdefault("SIGNUP_CODE", "invite-123")

import pytest
from sqlalchemy import text

TEST_DB = os.environ.get("TEST_DATABASE_URL",
                         "postgresql+psycopg://sabinayessaly@/corpus_test?host=/tmp")


@pytest.fixture()
def session():
    from corpus.db import Base, get_engine, session_factory
    eng = get_engine(TEST_DB)
    Base.metadata.drop_all(eng)
    Base.metadata.create_all(eng)
    with session_factory(TEST_DB)() as s:
        yield s
    with eng.begin() as c:
        c.execute(text("select 1"))
