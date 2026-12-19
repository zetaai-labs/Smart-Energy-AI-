
from datetime import datetime, timedelta, timezone

import jwt
from pwdlib import PasswordHash

from app.config import settings

password_hash = PasswordHash.recommended()


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    return password_hash.verify(password, hashed_password)


def create_access_token(data: dict) -> str:
    to_encode = data.copy()

    expire = datetime.now(timezone.utc) + timedelta(
        minutes=settings.access_token_expire_minutes
    )

    to_encode.update({"exp": expire})

    return jwt.encode(
        to_encode,
        settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
    )


# --- request auth (Day 9: manager-only actions such as model retraining) -------------
from fastapi import Depends, HTTPException, status  # noqa: E402
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.db.models import User  # noqa: E402
from app.db.session import get_db  # noqa: E402

_bearer = HTTPBearer(auto_error=False)


def decode_token(token: str) -> dict:
    """Claims of a valid token. Raises jwt.PyJWTError when it is wrong or expired."""
    return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])


def current_claims(creds: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> dict:
    """Decoded JWT claims ({"sub", "role", "exp"}) or 401."""
    if creds is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Login required",
                            headers={"WWW-Authenticate": "Bearer"})
    try:
        return decode_token(creds.credentials)
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token",
                            headers={"WWW-Authenticate": "Bearer"}) from None


def user_from_claims(claims: dict, db: Session) -> User | None:
    user = db.get(User, int(claims["sub"])) if str(claims.get("sub", "")).isdigit() else None
    return user if user is not None and user.is_active else None


def current_user(claims: dict = Depends(current_claims), db: Session = Depends(get_db)) -> User:
    """The signed-in user, read from the database, or 401."""
    user = user_from_claims(claims, db)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account not found or inactive. Sign in again.",
                            headers={"WWW-Authenticate": "Bearer"})
    return user


def current_manager(user: User = Depends(current_user)) -> User:
    if user.role != "manager":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Needs role: manager")
    return user


def require_role(*roles: str):
    """Dependency: the logged-in user must have one of `roles` (e.g. "manager")."""
    def check(claims: dict = Depends(current_claims)) -> dict:
        if claims.get("role") not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, f"Needs role: {' or '.join(roles)}")
        return claims
    return check
