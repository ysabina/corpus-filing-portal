"""Accounts, password hashing and tokens.

Access tokens are 15-minute HS256 JWTs. Refresh tokens are random strings, stored as SHA-256
hashes, valid for 14 days, single use and rotated on each refresh. Reusing a spent refresh token
revokes every token for that user, since it means one was stolen.
"""

from __future__ import annotations

import hashlib
import secrets
from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from corpus.db import AppUser, LoginAttempt, RefreshToken

ACCESS_TTL = timedelta(minutes=15)
REFRESH_TTL = timedelta(days=14)
LOCK_WINDOW = timedelta(minutes=15)
MAX_FAILS = 5
ROLES = ("learner", "admin")
_ph = PasswordHasher()
# verified against when the email is unknown, so timing does not reveal which emails exist
_DUMMY = _ph.hash(secrets.token_urlsafe(16))


class AuthError(Exception):
    def __init__(self, code: str, message: str, status: int = 401) -> None:
        self.code, self.message, self.status = code, message, status


def norm_email(email: str) -> str:
    return email.strip().lower()


def check_password_rules(pw: str) -> None:
    if len(pw) < 10:
        raise AuthError("weak_password", "Use at least 10 characters", 422)
    if len(pw) > 200:
        raise AuthError("weak_password", "Use at most 200 characters", 422)


def clean_name(name: str | None) -> str | None:
    """A display name: printable, no markup characters, trimmed to 40. Empty becomes None."""
    if not name:
        return None
    n = "".join(ch for ch in name if ch.isprintable() and ch not in "<>{}[]\\`").strip()[:40]
    return " ".join(n.split()) or None


def create_user(s: Session, email: str, password: str, role: str = "learner", name: str | None = None) -> AppUser:
    if role not in ROLES:
        raise AuthError("bad_role", f"Role must be one of {ROLES}", 422)
    email = norm_email(email)
    if "@" not in email or len(email) > 254:
        raise AuthError("bad_email", "Enter a valid email", 422)
    check_password_rules(password)
    if s.scalar(select(AppUser).where(AppUser.email == email)):
        raise AuthError("email_taken", "An account with this email exists", 409)
    u = AppUser(email=email, password_hash=_ph.hash(password), role=role, created_at=datetime.now(UTC), display_name=clean_name(name))
    s.add(u)
    s.flush()
    return u


def authenticate(s: Session, email: str, password: str) -> AppUser:
    email = norm_email(email)
    now = datetime.now(UTC)
    fails = s.scalar(select(func.count()).select_from(LoginAttempt)
                     .where(LoginAttempt.email == email, LoginAttempt.at > now - LOCK_WINDOW)) or 0
    if fails >= MAX_FAILS:
        raise AuthError("too_many_attempts", "Too many failed sign-ins. Try again in 15 minutes.", 429)
    u = s.scalar(select(AppUser).where(AppUser.email == email))
    try:
        _ph.verify(u.password_hash if u else _DUMMY, password)
        ok = u is not None and not u.disabled
    except (VerificationError, InvalidHashError):
        ok = False
    if not ok:
        s.add(LoginAttempt(email=email, at=now))
        s.commit()
        raise AuthError("bad_credentials", "Email or password is wrong")
    s.execute(delete(LoginAttempt).where(LoginAttempt.email == email))
    if _ph.check_needs_rehash(u.password_hash):
        u.password_hash = _ph.hash(password)
    return u


def access_token(u: AppUser, secret: str, now: datetime | None = None) -> str:
    now = now or datetime.now(UTC)
    return jwt.encode({"sub": str(u.id), "role": u.role, "iat": now, "exp": now + ACCESS_TTL, "typ": "access"},
                      secret, algorithm="HS256")


def decode_access(token: str, secret: str) -> dict:
    try:
        claims = jwt.decode(token, secret, algorithms=["HS256"], options={"require": ["exp", "sub", "role"]})
    except jwt.ExpiredSignatureError:
        raise AuthError("token_expired", "Session expired") from None
    except jwt.PyJWTError:
        raise AuthError("bad_token", "Not signed in") from None
    if claims.get("typ") != "access" or claims.get("role") not in ROLES:
        raise AuthError("bad_token", "Not signed in")
    return claims


def _h(tok: str) -> str:
    return hashlib.sha256(tok.encode()).hexdigest()


def issue_refresh(s: Session, u: AppUser) -> str:
    tok = secrets.token_urlsafe(32)
    s.add(RefreshToken(user_id=u.id, token_hash=_h(tok), expires_at=datetime.now(UTC) + REFRESH_TTL))
    s.flush()
    return tok


def rotate_refresh(s: Session, tok: str) -> tuple[AppUser, str]:
    row = s.scalar(select(RefreshToken).where(RefreshToken.token_hash == _h(tok)))
    if row is None:
        raise AuthError("bad_token", "Not signed in")
    if row.revoked:
        s.execute(update(RefreshToken).where(RefreshToken.user_id == row.user_id).values(revoked=True))
        s.commit()
        raise AuthError("token_reused", "Session ended. Sign in again.")
    if row.expires_at < datetime.now(UTC):
        raise AuthError("token_expired", "Session expired. Sign in again.")
    u = s.get(AppUser, row.user_id)
    if u is None or u.disabled:
        raise AuthError("bad_token", "Not signed in")
    row.revoked = True
    return u, issue_refresh(s, u)


def revoke_refresh(s: Session, tok: str) -> None:
    s.execute(update(RefreshToken).where(RefreshToken.token_hash == _h(tok)).values(revoked=True))
