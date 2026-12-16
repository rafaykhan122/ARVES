import uuid
from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, CheckConstraint, DateTime, String
from sqlalchemy.orm import validates
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.notification import Notification
    from app.models.project import Project
    from app.models.requirement import Requirement
    from app.models.auth_session import RefreshSession
    from app.models.password_reset import PasswordResetToken
    from app.models.email_verification import EmailVerificationToken
    from app.models.project_membership import ProjectMembership
    from app.models.client_submission import ClientSubmission


REQUIREMENTS_ENGINEER = "REQUIREMENTS_ENGINEER"
CLIENT = "CLIENT"
VALID_USER_ROLES = frozenset({REQUIREMENTS_ENGINEER, CLIENT})


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "role IN ('REQUIREMENTS_ENGINEER', 'CLIENT')",
            name="ck_users_role"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        primary_key=True,
        default=uuid.uuid4
    )

    full_name: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    email: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        index=True,
        nullable=False
    )

    password_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=False
    )

    role: Mapped[str] = mapped_column(
        String(30),
        nullable=False
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    email_verification_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="pending"
    )
    email_verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    projects: Mapped[list["Project"]] = relationship(
        "Project",
        back_populates="owner",
        cascade="all, delete-orphan"
    )

    notifications: Mapped[list["Notification"]] = relationship(
        "Notification",
        back_populates="recipient",
        cascade="all, delete-orphan"
    )

    created_requirements: Mapped[list["Requirement"]] = relationship(
        "Requirement",
        back_populates="creator",
        cascade="all, delete-orphan"
    )

    refresh_sessions: Mapped[list["RefreshSession"]] = relationship(
        "RefreshSession", back_populates="user", cascade="all, delete-orphan"
    )
    password_reset_tokens: Mapped[list["PasswordResetToken"]] = relationship(
        "PasswordResetToken", back_populates="user", cascade="all, delete-orphan"
    )
    email_verification_tokens: Mapped[list["EmailVerificationToken"]] = relationship(
        "EmailVerificationToken", back_populates="user", cascade="all, delete-orphan"
    )
    project_memberships: Mapped[list["ProjectMembership"]] = relationship(
        "ProjectMembership", back_populates="user", cascade="all, delete-orphan"
    )
    client_submissions: Mapped[list["ClientSubmission"]] = relationship(
        "ClientSubmission", back_populates="client", cascade="all, delete-orphan"
    )

    @validates("role")
    def validate_role(self, _key: str, value: str) -> str:
        if value not in VALID_USER_ROLES:
            raise ValueError(f"Invalid user role: {value}")
        return value
