
import os
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

import uuid

from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
    create_opaque_token,
    hash_opaque_token,
)
from app.models.auth_session import RefreshSession
from app.models.password_reset import PasswordResetToken
from app.models.user import User
from app.models.user import REQUIREMENTS_ENGINEER
from app.services.email_verification_service import create_verification_token
from app.schemas.auth import LoginRequest, SignupRequest


INVALID_CREDENTIALS_MESSAGE = "Invalid email or password"


class InvalidCredentialsError(ValueError):
    pass


class InactiveAccountError(ValueError):
    pass


class EmailNotVerifiedError(ValueError):
    pass


class InvalidAccessTokenError(ValueError):
    pass


def register_user(
    db: Session,
    signup_data: SignupRequest
) -> tuple[User, str, int]:
    # Check whether the email is already registered
    existing_user = db.scalar(
        select(User).where(
            User.email == str(signup_data.email).lower()
        )
    )

    if existing_user:
        raise ValueError("An account with this email already exists")

    # Create a new user with a hashed password
    new_user = User(
        full_name=signup_data.full_name,
        email=str(signup_data.email).lower(),
        password_hash=hash_password(signup_data.password),
        role=REQUIREMENTS_ENGINEER,
        is_active=True
    )

    try:
        db.add(new_user)
        db.flush()
        raw_token, expires_minutes = create_verification_token(db, new_user)
        db.commit()
        db.refresh(new_user)

        return new_user, raw_token, expires_minutes

    except Exception:
        db.rollback()
        raise


def authenticate_user(
    db: Session,
    login_data: LoginRequest
) -> tuple[User, str]:
    normalized_email = str(login_data.email).lower()
    user = db.scalar(
        select(User).where(User.email == normalized_email)
    )

    if not user:
        raise InvalidCredentialsError(INVALID_CREDENTIALS_MESSAGE)

    try:
        password_is_valid = verify_password(
            login_data.password,
            user.password_hash
        )
    except Exception:
        password_is_valid = False

    if not password_is_valid:
        raise InvalidCredentialsError(INVALID_CREDENTIALS_MESSAGE)

    if not user.is_active:
        raise InactiveAccountError("This account is inactive")

    if user.email_verification_status == "pending":
        raise EmailNotVerifiedError("Please verify your email address before signing in")

    return user, create_access_token(str(user.id))


def _duration_minutes(name: str, default: int) -> int:
    try:
        return max(1, int(os.getenv(name, str(default))))
    except ValueError as error:
        raise RuntimeError(f"{name} must be a valid integer") from error


def create_refresh_session(db: Session, user: User, remember_me: bool) -> tuple[str, int]:
    raw_token = create_opaque_token()
    now = datetime.now(timezone.utc)
    max_age = _duration_minutes("REMEMBER_ME_SESSION_MINUTES" if remember_me else "SESSION_MAX_MINUTES", 30 * 24 * 60 if remember_me else 24 * 60)
    session = RefreshSession(user_id=user.id, token_hash=hash_opaque_token(raw_token), token_family=create_opaque_token(), remember_me=remember_me, created_at=now, expires_at=now + timedelta(minutes=max_age))
    db.add(session)
    db.commit()
    return raw_token, max_age * 60


def rotate_refresh_session(db: Session, raw_token: str) -> tuple[User, str, int, bool]:
    now = datetime.now(timezone.utc)
    session = db.scalar(select(RefreshSession).where(RefreshSession.token_hash == hash_opaque_token(raw_token)).with_for_update())
    if not session:
        raise InvalidAccessTokenError("Invalid refresh session")
    if session.revoked_at is not None:
        # A rotated token being presented again is a refresh-token reuse signal.
        # Revoke the complete family so a stolen replacement cannot continue.
        family_sessions = db.scalars(select(RefreshSession).where(RefreshSession.token_family == session.token_family, RefreshSession.revoked_at.is_(None))).all()
        for family_session in family_sessions:
            family_session.revoked_at = now
        db.commit()
        raise InvalidAccessTokenError("Invalid refresh session")
    if session.expires_at <= now:
        raise InvalidAccessTokenError("Invalid refresh session")
    user = db.get(User, session.user_id)
    if not user or not user.is_active:
        raise InactiveAccountError("This account is inactive")
    session.revoked_at = now
    new_token = create_opaque_token()
    max_age = _duration_minutes("REMEMBER_ME_SESSION_MINUTES" if session.remember_me else "SESSION_MAX_MINUTES", 30 * 24 * 60 if session.remember_me else 24 * 60)
    replacement = RefreshSession(user_id=user.id, token_hash=hash_opaque_token(new_token), token_family=session.token_family, remember_me=session.remember_me, created_at=now, expires_at=now + timedelta(minutes=max_age))
    db.add(replacement)
    db.commit()
    return user, new_token, max_age * 60, session.remember_me


def revoke_refresh_session(db: Session, raw_token: str | None) -> None:
    if not raw_token:
        return
    session = db.scalar(select(RefreshSession).where(RefreshSession.token_hash == hash_opaque_token(raw_token)))
    if session and session.revoked_at is None:
        session.revoked_at = datetime.now(timezone.utc)
        db.commit()


def revoke_user_refresh_sessions(db: Session, user: User) -> None:
    now = datetime.now(timezone.utc)
    sessions = db.scalars(select(RefreshSession).where(RefreshSession.user_id == user.id, RefreshSession.revoked_at.is_(None))).all()
    for session in sessions:
        session.revoked_at = now
    db.commit()


def create_password_reset_token(db: Session, user: User) -> tuple[str, int]:
    now = datetime.now(timezone.utc)
    previous = db.scalars(select(PasswordResetToken).where(PasswordResetToken.user_id == user.id, PasswordResetToken.consumed_at.is_(None))).all()
    for token in previous:
        token.consumed_at = now
    raw_token = create_opaque_token()
    expires_minutes = _duration_minutes("PASSWORD_RESET_EXPIRE_MINUTES", 30)
    db.add(PasswordResetToken(user_id=user.id, token_hash=hash_opaque_token(raw_token), created_at=now, expires_at=now + timedelta(minutes=expires_minutes)))
    db.commit()
    return raw_token, expires_minutes


def consume_password_reset(db: Session, raw_token: str, new_password: str) -> User:
    now = datetime.now(timezone.utc)
    token = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token_hash == hash_opaque_token(raw_token)).with_for_update())
    if not token or token.consumed_at is not None or token.expires_at <= now:
        raise InvalidAccessTokenError("Invalid or expired password reset token")
    user = db.get(User, token.user_id)
    if not user or not user.is_active:
        raise InvalidAccessTokenError("Invalid or expired password reset token")
    token.consumed_at = now
    user.password_hash = hash_password(new_password)
    sessions = db.scalars(select(RefreshSession).where(RefreshSession.user_id == user.id, RefreshSession.revoked_at.is_(None))).all()
    for session in sessions:
        session.revoked_at = now
    db.commit()
    return user


def get_authenticated_user(
    db: Session,
    token: str
) -> User:
    try:
        user_id = uuid.UUID(decode_access_token(token))
    except (ValueError, TypeError):
        raise InvalidAccessTokenError("Invalid access token") from None

    user = db.get(User, user_id)
    if not user:
        raise InvalidAccessTokenError("Invalid access token")

    if not user.is_active:
        raise InactiveAccountError("This account is inactive")

    return user
