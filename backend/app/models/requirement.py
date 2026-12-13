import uuid
from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.project import Project
    from app.models.user import User


class Requirement(Base):
    __tablename__ = "requirements"
    __table_args__ = (
        UniqueConstraint(
            "project_id",
            "requirement_code",
            name="uq_requirements_project_code"
        ),
        CheckConstraint(
            "requirement_type IN ('functional', 'non_functional', 'business_rule', 'constraint')",
            name="ck_requirements_type"
        ),
        CheckConstraint(
            "priority IN ('low', 'medium', 'high', 'critical')",
            name="ck_requirements_priority"
        ),
        CheckConstraint(
            "status IN ('draft', 'under_review', 'approved', 'rejected')",
            name="ck_requirements_status"
        ),
        Index("ix_requirements_project_created_at", "project_id", "created_at"),
        Index("ix_requirements_project_type", "project_id", "requirement_type"),
        Index("ix_requirements_project_priority", "project_id", "priority"),
        Index("ix_requirements_project_status", "project_id", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        primary_key=True,
        default=uuid.uuid4
    )

    project_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False
    )

    requirement_code: Mapped[str] = mapped_column(
        String(30),
        nullable=False
    )

    title: Mapped[str] = mapped_column(
        String(200),
        nullable=False
    )

    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )

    requirement_type: Mapped[str] = mapped_column(
        String(30),
        nullable=False
    )

    priority: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="medium"
    )

    status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="draft"
    )

    created_by: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    project: Mapped["Project"] = relationship(
        "Project",
        back_populates="requirements"
    )
    creator: Mapped["User"] = relationship(
        "User",
        back_populates="created_requirements"
    )
