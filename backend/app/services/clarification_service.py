import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.clarification import Clarification, ClarificationEvent, ClarificationResponse
from app.models.client_submission import ClientSubmission
from app.models.user import CLIENT, REQUIREMENTS_ENGINEER, User
from app.schemas.clarification import ClarificationCreate, ClarificationReopen, ClarificationResponseCreate
from app.schemas.notification import NotificationCreate
from app.services.client_submission_service import ClientSubmissionConflictError, ClientSubmissionNotFoundError, get_client_membership
from app.services.notification_service import create_notification


class ClarificationNotFoundError(ValueError):
    pass


class ClarificationConflictError(ValueError):
    pass


def get_submitted_submission(db: Session, project_id: uuid.UUID, submission_id: uuid.UUID) -> ClientSubmission:
    submission = db.scalar(select(ClientSubmission).where(ClientSubmission.id == submission_id, ClientSubmission.project_id == project_id))
    if not submission:
        raise ClarificationNotFoundError("Submission not found")
    if submission.status == "DRAFT":
        raise ClarificationConflictError("Clarifications are available after submission")
    return submission


def _event(db: Session, clarification: Clarification, actor_id: uuid.UUID, event_type: str, previous: str | None = None, new: str | None = None, reason: str | None = None) -> None:
    db.add(ClarificationEvent(clarification_id=clarification.id, project_id=clarification.project_id, actor_id=actor_id, event_type=event_type, previous_status=previous, new_status=new, reason=reason))


def get_authorized_clarification(db: Session, clarification_id: uuid.UUID) -> Clarification:
    clarification = db.scalar(select(Clarification).where(Clarification.id == clarification_id))
    if not clarification:
        raise ClarificationNotFoundError("Clarification not found")
    return clarification


def create_clarification(db: Session, project_id: uuid.UUID, submission_id: uuid.UUID, engineer: User, data: ClarificationCreate) -> Clarification:
    submission = get_submitted_submission(db, project_id, submission_id)
    clarification = Clarification(project_id=project_id, submission_id=submission.id, engineer_id=engineer.id, client_user_id=submission.client_user_id, question=data.question, field_reference=data.field_reference, status="OPEN")
    db.add(clarification)
    db.flush()
    _event(db, clarification, engineer.id, "QUESTION_CREATED", None, "OPEN")
    create_notification(db, submission.client_user_id, NotificationCreate(title="Clarification requested", message="Your Requirements Engineer asked a clarification question about your intake.", type="clarification_created", project_id=project_id, related_entity_id=str(clarification.id)))
    db.commit(); db.refresh(clarification)
    return clarification


def list_clarifications(db: Session, project_id: uuid.UUID, submission_id: uuid.UUID | None = None, client_user_id: uuid.UUID | None = None, status: str | None = None) -> list[Clarification]:
    statement = select(Clarification).where(Clarification.project_id == project_id)
    if submission_id:
        statement = statement.where(Clarification.submission_id == submission_id)
    if client_user_id:
        statement = statement.where(Clarification.client_user_id == client_user_id)
    if status:
        statement = statement.where(Clarification.status == status)
    return list(db.scalars(statement.order_by(Clarification.created_at.asc(), Clarification.id.asc())).all())


def submit_response(db: Session, clarification: Clarification, client: User, data: ClarificationResponseCreate) -> Clarification:
    get_client_membership(db, clarification.project_id, client.id)
    if clarification.client_user_id != client.id:
        raise ClarificationNotFoundError("Clarification not found")
    if clarification.status != "OPEN":
        raise ClarificationConflictError("A response can only be submitted to an open clarification")
    response = ClarificationResponse(clarification_id=clarification.id, client_user_id=client.id, response_text=data.response_text)
    db.add(response)
    clarification.status = "ANSWERED"; clarification.updated_at = datetime.now(timezone.utc)
    _event(db, clarification, client.id, "RESPONSE_SUBMITTED", "OPEN", "ANSWERED")
    create_notification(db, clarification.engineer_id, NotificationCreate(title="Clarification answered", message="A Client answered a clarification question.", type="clarification_answered", project_id=clarification.project_id, related_entity_id=str(clarification.id)))
    db.commit(); db.refresh(clarification)
    return clarification


def resolve_clarification(db: Session, clarification: Clarification, engineer: User) -> Clarification:
    if clarification.engineer_id != engineer.id:
        raise ClarificationNotFoundError("Clarification not found")
    if clarification.status != "ANSWERED":
        raise ClarificationConflictError("Only an answered clarification can be resolved")
    clarification.status = "RESOLVED"; clarification.resolved_at = datetime.now(timezone.utc); clarification.updated_at = datetime.now(timezone.utc)
    _event(db, clarification, engineer.id, "RESOLVED", "ANSWERED", "RESOLVED")
    create_notification(db, clarification.client_user_id, NotificationCreate(title="Clarification resolved", message="Your Requirements Engineer resolved a clarification.", type="clarification_resolved", project_id=clarification.project_id, related_entity_id=str(clarification.id)))
    db.commit(); db.refresh(clarification)
    return clarification


def reopen_clarification(db: Session, clarification: Clarification, engineer: User, data: ClarificationReopen) -> Clarification:
    if clarification.engineer_id != engineer.id:
        raise ClarificationNotFoundError("Clarification not found")
    if clarification.status != "RESOLVED":
        raise ClarificationConflictError("Only a resolved clarification can be reopened")
    clarification.status = "OPEN"; clarification.resolved_at = None; clarification.updated_at = datetime.now(timezone.utc)
    _event(db, clarification, engineer.id, "REOPENED", "RESOLVED", "OPEN", data.reason)
    create_notification(db, clarification.client_user_id, NotificationCreate(title="Clarification reopened", message="Your Requirements Engineer reopened a clarification and requested another response.", type="clarification_reopened", project_id=clarification.project_id, related_entity_id=str(clarification.id)))
    db.commit(); db.refresh(clarification)
    return clarification
