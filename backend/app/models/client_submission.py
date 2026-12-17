import uuid
from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.project import Project
    from app.models.user import User
    from app.models.client_submission_review_event import ClientSubmissionReviewEvent
    from app.models.client_submission_document import ClientSubmissionDocument


class ClientSubmission(Base):
    __tablename__ = "client_submissions"
    __table_args__ = (
        UniqueConstraint("project_id", "client_user_id", name="uq_client_submissions_project_client"),
        CheckConstraint(
            "status IN ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'REVIEWED')",
            name="ck_client_submissions_status",
        ),
        Index("ix_client_submissions_project_status", "project_id", "status"),
        Index("ix_client_submissions_client", "client_user_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    project_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    client_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    business_problem: Mapped[str | None] = mapped_column(Text, nullable=True)
    project_objectives: Mapped[str | None] = mapped_column(Text, nullable=True)
    target_users: Mapped[str | None] = mapped_column(Text, nullable=True)
    expected_features: Mapped[str | None] = mapped_column(Text, nullable=True)
    business_rules: Mapped[str | None] = mapped_column(Text, nullable=True)
    constraints: Mapped[str | None] = mapped_column(Text, nullable=True)
    additional_context: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="DRAFT")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    project: Mapped["Project"] = relationship("Project", back_populates="client_submissions")
    client: Mapped["User"] = relationship("User", back_populates="client_submissions")
    review_events: Mapped[list["ClientSubmissionReviewEvent"]] = relationship(
        "ClientSubmissionReviewEvent", back_populates="submission", cascade="all, delete-orphan"
    )
    documents: Mapped[list["ClientSubmissionDocument"]] = relationship(
        "ClientSubmissionDocument", back_populates="submission", cascade="all, delete-orphan"
    )
