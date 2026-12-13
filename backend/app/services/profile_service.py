from sqlalchemy.orm import Session

from app.core.security import hash_password, verify_password
from app.models.user import User
from app.schemas.profile import ChangePasswordRequest, ProfileUpdateRequest


class InvalidCurrentPasswordError(ValueError):
    pass


class PasswordReuseError(ValueError):
    pass


def update_profile(
    db: Session,
    user: User,
    profile_data: ProfileUpdateRequest
) -> User:
    user.full_name = profile_data.full_name

    try:
        db.commit()
        db.refresh(user)
        return user
    except Exception:
        db.rollback()
        raise


def change_password(
    db: Session,
    user: User,
    password_data: ChangePasswordRequest
) -> None:
    try:
        current_password_is_valid = verify_password(
            password_data.current_password,
            user.password_hash
        )
    except Exception:
        current_password_is_valid = False

    if not current_password_is_valid:
        raise InvalidCurrentPasswordError("Current password is incorrect")

    if verify_password(password_data.new_password, user.password_hash):
        raise PasswordReuseError("New password must be different from the current password")

    user.password_hash = hash_password(password_data.new_password)

    try:
        db.commit()
    except Exception:
        db.rollback()
        raise
