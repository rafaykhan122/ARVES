import uuid
from datetime import datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.client_submission import ClientSubmission
    from app.models.project import Project
    from app.models.user import User


class ClientSubmissionReviewEvent(Base):
    __tablename__ = "client_submission_review_events"
    __table_args__ = (
        Index("ix_client_submission_review_events_submission_created", "submission_id", "created_at"),
        Index("ix_client_submission_review_events_project_created", "project_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    submission_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("client_submissions.id", ondelete="CASCADE"), nullable=False)
    project_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    actor_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    previous_status: Mapped[str] = mapped_column(String(20), nullable=False)
    new_status: Mapped[str] = mapped_column(String(20), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))

    submission: Mapped["ClientSubmission"] = relationship("ClientSubmission", back_populates="review_events")
    project: Mapped["Project"] = relationship("Project")
    actor: Mapped["User"] = relationship("User")
