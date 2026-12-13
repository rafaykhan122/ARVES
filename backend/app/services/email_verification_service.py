import os
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import create_opaque_token, hash_opaque_token
from app.models.email_verification import EmailVerificationToken
from app.models.user import User


class EmailVerificationError(ValueError):
    pass


def _duration_minutes() -> int:
    try:
        return max(1, int(os.getenv("EMAIL_VERIFICATION_EXPIRE_MINUTES", "1440")))
    except ValueError as error:
        raise RuntimeError("EMAIL_VERIFICATION_EXPIRE_MINUTES must be a valid integer") from error


def create_verification_token(db: Session, user: User) -> tuple[str, int]:
    now = datetime.now(timezone.utc)
    previous = db.scalars(
        select(EmailVerificationToken).where(
            EmailVerificationToken.user_id == user.id,
            EmailVerificationToken.consumed_at.is_(None),
            EmailVerificationToken.revoked_at.is_(None),
        )
    ).all()
    for token in previous:
        token.revoked_at = now
    minutes = _duration_minutes()
    raw_token = create_opaque_token()
    db.add(EmailVerificationToken(
        user_id=user.id,
        intended_email=user.email,
        token_hash=hash_opaque_token(raw_token),
        created_at=now,
        expires_at=now + timedelta(minutes=minutes),
    ))
    return raw_token, minutes


def inspect_verification_token(db: Session, raw_token: str) -> EmailVerificationToken:
    token = db.scalar(
        select(EmailVerificationToken).where(
            EmailVerificationToken.token_hash == hash_opaque_token(raw_token),
        )
    )
    now = datetime.now(timezone.utc)
    if not token or token.consumed_at is not None or token.revoked_at is not None or token.expires_at <= now:
        raise EmailVerificationError("Invalid or expired email verification link")
    user = db.get(User, token.user_id)
    if not user or user.email.lower() != token.intended_email.lower():
        raise EmailVerificationError("Invalid or expired email verification link")
    return token


def confirm_verification(db: Session, raw_token: str) -> User:
    token = db.scalar(
        select(EmailVerificationToken)
        .where(EmailVerificationToken.token_hash == hash_opaque_token(raw_token))
        .with_for_update()
    )
    now = datetime.now(timezone.utc)
    if not token or token.consumed_at is not None or token.revoked_at is not None or token.expires_at <= now:
        raise EmailVerificationError("Invalid or expired email verification link")
    user = db.get(User, token.user_id)
    if not user or user.email.lower() != token.intended_email.lower():
        raise EmailVerificationError("Invalid or expired email verification link")
    if user.email_verification_status == "verified":
        token.consumed_at = now
        db.commit()
        return user
    token.consumed_at = now
    user.email_verification_status = "verified"
    user.email_verified_at = now
    db.commit()
    db.refresh(user)
    return user
