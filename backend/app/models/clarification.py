import uuid
from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.client_submission import ClientSubmission
    from app.models.project import Project
    from app.models.user import User


class Clarification(Base):
    __tablename__ = "clarifications"
    __table_args__ = (
        CheckConstraint("status IN ('OPEN', 'ANSWERED', 'RESOLVED')", name="ck_clarifications_status"),
        Index("ix_clarifications_submission_status", "submission_id", "status"),
        Index("ix_clarifications_project_created", "project_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    project_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    submission_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("client_submissions.id", ondelete="CASCADE"), nullable=False)
    engineer_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    client_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    question: Mapped[str] = mapped_column(Text, nullable=False)
    field_reference: Mapped[str | None] = mapped_column(String(80), nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="OPEN")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    project: Mapped["Project"] = relationship("Project")
    submission: Mapped["ClientSubmission"] = relationship("ClientSubmission")
    engineer: Mapped["User"] = relationship("User", foreign_keys=[engineer_id])
    client: Mapped["User"] = relationship("User", foreign_keys=[client_user_id])
    responses: Mapped[list["ClarificationResponse"]] = relationship("ClarificationResponse", back_populates="clarification", cascade="all, delete-orphan")
    events: Mapped[list["ClarificationEvent"]] = relationship("ClarificationEvent", back_populates="clarification", cascade="all, delete-orphan")


class ClarificationResponse(Base):
    __tablename__ = "clarification_responses"
    __table_args__ = (Index("ix_clarification_responses_clarification_created", "clarification_id", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    clarification_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("clarifications.id", ondelete="CASCADE"), nullable=False)
    client_user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    response_text: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))

    clarification: Mapped["Clarification"] = relationship("Clarification", back_populates="responses")
    client: Mapped["User"] = relationship("User")


class ClarificationEvent(Base):
    __tablename__ = "clarification_events"
    __table_args__ = (Index("ix_clarification_events_clarification_created", "clarification_id", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    clarification_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("clarifications.id", ondelete="CASCADE"), nullable=False)
    project_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    actor_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    event_type: Mapped[str] = mapped_column(String(30), nullable=False)
    previous_status: Mapped[str | None] = mapped_column(String(20), nullable=True)
    new_status: Mapped[str | None] = mapped_column(String(20), nullable=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))

    clarification: Mapped["Clarification"] = relationship("Clarification", back_populates="events")
    actor: Mapped["User"] = relationship("User")
