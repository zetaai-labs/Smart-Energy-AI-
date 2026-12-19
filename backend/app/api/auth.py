"""Sign up, sign in, and who am I. Passwords are stored only as Argon2 hashes."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.core.security import create_access_token, current_user, hash_password, verify_password
from app.db.models import User
from app.db.session import get_db
from app.services import audit

router = APIRouter(prefix="/api/auth", tags=["authentication"])


class SignupRequest(BaseModel):
    full_name: str = Field(max_length=120)
    email: EmailStr = Field(max_length=180)
    password: str = Field(min_length=8, max_length=128)
    accept_terms: bool

    @field_validator("full_name")
    @classmethod
    def _clean_name(cls, value: str) -> str:
        value = " ".join(value.split())
        if len(value) < 2:
            raise ValueError("Enter your full name")
        return value


    @field_validator("accept_terms")
    @classmethod
    def _must_accept(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Please accept the Terms & Conditions")
        return value


class UserResponse(BaseModel):
    user_id: int
    email: str
    full_name: str
    role: str


class LoginResponse(UserResponse):
    access_token: str
    token_type: str


def _profile(user: User) -> dict:
    return {"user_id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role}


def _session(user: User) -> dict:
    token = create_access_token({"sub": str(user.id), "role": user.role})
    return {"access_token": token, "token_type": "bearer", **_profile(user)}


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(body: SignupRequest, db: Session = Depends(get_db)):
    """Create an operator account. The person then signs in with it. Managers are never created here."""
    if not settings.allow_signup:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Sign-up is closed. Ask your manager for an account.")

    taken = HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists. Please log in.")
    email = body.email.strip().lower()
    if db.scalar(select(User.id).where(User.email == email)) is not None:
        raise taken

    user = User(email=email, full_name=body.full_name, hashed_password=hash_password(body.password), role="operator",
                terms_accepted_at=datetime.now(timezone.utc))
    db.add(user)
    try:
        db.flush()
    except IntegrityError:  # the same email was registered at the same moment
        db.rollback()
        raise taken from None
    audit.record(db, user, "auth.register")
    db.commit()
    return _profile(user)


@router.post("/login", response_model=LoginResponse)
def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    email = form_data.username.strip().lower()

    user = db.scalar(select(User).where(User.email == email))

    if not user or not verify_password(
        form_data.password, user.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive",
        )

    audit.record(db, user, "auth.login")
    db.commit()
    return _session(user)


@router.get("/me", response_model=UserResponse)
def me(user: User = Depends(current_user)):
    return _profile(user)
