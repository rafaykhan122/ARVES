import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.database import get_db
from app.models.clarification import Clarification, ClarificationEvent
from app.models.client_submission import ClientSubmission
from app.models.client_submission_review_event import ClientSubmissionReviewEvent
from app.models.project import Project
from app.models.project_membership import ProjectMembership
from app.models.user import CLIENT, REQUIREMENTS_ENGINEER, User
from app.schemas.activity import ProjectActivityView


router = APIRouter(prefix="/api")


def _description(event_type: str, new_status: str | None) -> str:
    descriptions = {
        "CLIENT_INTAKE_SUBMITTED": "Client intake submitted",
        "SUBMISSION_UNDER_REVIEW": "Submission marked under review",
        "SUBMISSION_REVIEWED": "Submission reviewed",
        "QUESTION_CREATED": "Clarification question created",
        "RESPONSE_SUBMITTED": "Clarification response submitted",
        "RESOLVED": "Clarification resolved",
        "REOPENED": "Clarification reopened",
    }
    return descriptions.get(event_type) or descriptions.get(new_status or "") or event_type.replace("_", " ").title()


def _submission_event_type(new_status: str) -> str:
    return {"SUBMITTED": "CLIENT_INTAKE_SUBMITTED", "UNDER_REVIEW": "SUBMISSION_UNDER_REVIEW", "REVIEWED": "SUBMISSION_REVIEWED"}.get(new_status, "SUBMISSION_STATUS_CHANGED")


def _authorized_project(db: Session, project_id: uuid.UUID, user: User) -> None:
    if user.role == REQUIREMENTS_ENGINEER:
        project = db.scalar(select(Project).where(Project.id == project_id, Project.owner_id == user.id))
    elif user.role == CLIENT:
        project = db.scalar(select(Project).join(ProjectMembership, ProjectMembership.project_id == Project.id).where(Project.id == project_id, ProjectMembership.user_id == user.id, ProjectMembership.membership_role == CLIENT, ProjectMembership.is_active.is_(True)))
    else:
        project = None
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")


@router.get("/projects/{project_id}/activity", response_model=list[ProjectActivityView])
def project_activity(project_id: uuid.UUID, event_type: str | None = Query(default=None, max_length=40), limit: int | None = Query(default=None, ge=1, le=100), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _authorized_project(db, project_id, user)
    submission_filter = []
    clarification_filter = []
    if user.role == CLIENT:
        submission_filter.append(ClientSubmission.client_user_id == user.id)
        clarification_filter.append(Clarification.client_user_id == user.id)
    submission_rows = db.execute(select(ClientSubmissionReviewEvent, User.full_name).join(User, User.id == ClientSubmissionReviewEvent.actor_id).join(ClientSubmission, ClientSubmission.id == ClientSubmissionReviewEvent.submission_id).where(ClientSubmissionReviewEvent.project_id == project_id, *submission_filter).order_by(ClientSubmissionReviewEvent.created_at.asc(), ClientSubmissionReviewEvent.id.asc())).all()
    clarification_rows = db.execute(select(ClarificationEvent, User.full_name).join(User, User.id == ClarificationEvent.actor_id).join(Clarification, Clarification.id == ClarificationEvent.clarification_id).where(ClarificationEvent.project_id == project_id, *clarification_filter).order_by(ClarificationEvent.created_at.asc(), ClarificationEvent.id.asc())).all()
    activities = [ProjectActivityView(id=event.id, project_id=event.project_id, event_type=_submission_event_type(event.new_status), actor_id=event.actor_id, actor_name=actor_name, submission_id=event.submission_id, created_at=event.created_at, description=_description(_submission_event_type(event.new_status), event.new_status)) for event, actor_name in submission_rows]
    activities.extend(ProjectActivityView(id=event.id, project_id=event.project_id, event_type=event.event_type, actor_id=event.actor_id, actor_name=actor_name, clarification_id=event.clarification_id, created_at=event.created_at, description=_description(event.event_type, event.new_status)) for event, actor_name in clarification_rows)
    if event_type:
        event_type = {"SUBMITTED": "CLIENT_INTAKE_SUBMITTED", "UNDER_REVIEW": "SUBMISSION_UNDER_REVIEW", "REVIEWED": "SUBMISSION_REVIEWED"}.get(event_type, event_type)
        activities = [item for item in activities if item.event_type == event_type]
    # The UI renders this list top-to-bottom, so the API contract is oldest first.
    # UUID is a deterministic tie-breaker for events written in the same timestamp.
    ordered = sorted(activities, key=lambda item: (item.created_at, item.id))
    return ordered if limit is None else ordered[:limit]
