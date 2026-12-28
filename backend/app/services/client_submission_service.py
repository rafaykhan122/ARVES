import uuid
from datetime import datetime, timezone

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.client_submission import ClientSubmission
from app.models.client_submission_review_event import ClientSubmissionReviewEvent
from app.models.notification import Notification
from app.models.project import Project
from app.models.project_membership import ProjectMembership
from app.models.user import CLIENT, User
from app.schemas.client_submission import ClientSubmissionFields
from app.schemas.notification import NotificationCreate
from app.services.notification_service import create_notification


class ClientSubmissionNotFoundError(ValueError):
    pass


class ClientSubmissionConflictError(ValueError):
    pass


def _reviewable(project_id: uuid.UUID):
    # Apply before counting, paging or loading a submission by ID. Drafts belong to the Client.
    return (
        ClientSubmission.project_id == project_id,
        ClientSubmission.status.in_(("SUBMITTED", "UNDER_REVIEW", "REVIEWED")),
    )


def _submission_query():
    return select(ClientSubmission, User.full_name, User.email).join(User, User.id == ClientSubmission.client_user_id)


def get_client_membership(db: Session, project_id: uuid.UUID, client_user_id: uuid.UUID) -> ProjectMembership:
    membership = db.scalar(select(ProjectMembership).where(
        ProjectMembership.project_id == project_id,
        ProjectMembership.user_id == client_user_id,
        ProjectMembership.membership_role == CLIENT,
        ProjectMembership.is_active.is_(True),
    ))
    if not membership:
        raise ClientSubmissionNotFoundError("Project not found")
    return membership


def create_or_get_draft(db: Session, project_id: uuid.UUID, client_user_id: uuid.UUID) -> ClientSubmission:
    get_client_membership(db, project_id, client_user_id)
    existing = db.scalar(select(ClientSubmission).where(
        ClientSubmission.project_id == project_id,
        ClientSubmission.client_user_id == client_user_id,
    ))
    if existing:
        return existing
    submission = ClientSubmission(project_id=project_id, client_user_id=client_user_id)
    try:
        db.add(submission)
        db.commit()
        db.refresh(submission)
        return submission
    except IntegrityError:
        db.rollback()
        submission = db.scalar(select(ClientSubmission).where(
            ClientSubmission.project_id == project_id,
            ClientSubmission.client_user_id == client_user_id,
        ))
        if not submission:
            raise ClientSubmissionConflictError("Submission already exists; please retry")
        return submission


def get_submission_for_client(db: Session, project_id: uuid.UUID, submission_id: uuid.UUID, client_user_id: uuid.UUID) -> ClientSubmission:
    get_client_membership(db, project_id, client_user_id)
    submission = db.scalar(select(ClientSubmission).where(
        ClientSubmission.id == submission_id,
        ClientSubmission.project_id == project_id,
        ClientSubmission.client_user_id == client_user_id,
    ))
    if not submission:
        raise ClientSubmissionNotFoundError("Submission not found")
    return submission


def update_draft(db: Session, submission: ClientSubmission, data: ClientSubmissionFields) -> ClientSubmission:
    if submission.status != "DRAFT":
        raise ClientSubmissionConflictError("Submitted intake content cannot be edited")
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(submission, field, value)
    submission.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(submission)
    return submission


def _record_event(db: Session, submission: ClientSubmission, actor_id: uuid.UUID, previous_status: str, new_status: str) -> None:
    db.add(ClientSubmissionReviewEvent(
        submission_id=submission.id,
        project_id=submission.project_id,
        actor_id=actor_id,
        previous_status=previous_status,
        new_status=new_status,
    ))


def list_review_history(db: Session, submission_id: uuid.UUID) -> list[tuple[ClientSubmissionReviewEvent, str]]:
    return list(db.execute(
        select(ClientSubmissionReviewEvent, User.full_name)
        .join(User, User.id == ClientSubmissionReviewEvent.actor_id)
        .where(ClientSubmissionReviewEvent.submission_id == submission_id)
        .order_by(ClientSubmissionReviewEvent.created_at.asc(), ClientSubmissionReviewEvent.id.asc())
    ).all())


def submit_draft(db: Session, submission: ClientSubmission, engineer_id: uuid.UUID) -> ClientSubmission:
    if submission.status != "DRAFT":
        raise ClientSubmissionConflictError("Only a draft can be submitted")
    required = {
        "business_problem": submission.business_problem,
        "project_objectives": submission.project_objectives,
        "target_users": submission.target_users,
        "expected_features": submission.expected_features,
    }
    missing = [name.replace("_", " ") for name, value in required.items() if not value or not value.strip()]
    if missing:
        raise ClientSubmissionConflictError("Complete required fields before submitting: " + ", ".join(missing))
    now = datetime.now(timezone.utc)
    submission.status = "SUBMITTED"
    submission.submitted_at = now
    submission.updated_at = now
    _record_event(db, submission, submission.client_user_id, "DRAFT", "SUBMITTED")
    create_notification(db, engineer_id, NotificationCreate(
        title="Client intake submitted",
        message="A Client submitted a requirements intake for your project.",
        type="client_intake_submitted",
        project_id=submission.project_id,
        related_entity_id=str(submission.id),
    ))
    db.commit()
    db.refresh(submission)
    return submission


def list_project_submissions(
    db: Session,
    project_id: uuid.UUID,
    *,
    search: str | None = None,
    status_filter: str | None = None,
    sort: str = "newest",
    offset: int = 0,
    limit: int = 100,
) -> tuple[list[tuple[ClientSubmission, str, str]], int]:
    filters = list(_reviewable(project_id))
    if status_filter:
        filters.append(ClientSubmission.status == status_filter)
    if search and search.strip():
        term = f"%{search.strip()}%"
        filters.append(or_(User.full_name.ilike(term), User.email.ilike(term), ClientSubmission.business_problem.ilike(term), ClientSubmission.project_objectives.ilike(term)))
    count = int(db.scalar(select(func.count(ClientSubmission.id)).join(User, User.id == ClientSubmission.client_user_id).where(*filters)) or 0)
    statement = _submission_query().where(*filters)
    if sort == "oldest":
        statement = statement.order_by(ClientSubmission.created_at.asc(), ClientSubmission.id.asc())
    elif sort == "updated":
        statement = statement.order_by(ClientSubmission.updated_at.desc(), ClientSubmission.id.desc())
    elif sort == "client":
        statement = statement.order_by(func.lower(User.full_name).asc(), User.id.asc(), ClientSubmission.id.asc())
    elif sort == "status":
        statement = statement.order_by(ClientSubmission.status.asc(), ClientSubmission.updated_at.desc(), ClientSubmission.id.desc())
    else:
        statement = statement.order_by(ClientSubmission.submitted_at.desc().nullslast(), ClientSubmission.updated_at.desc(), ClientSubmission.id.desc())
    return list(db.execute(statement.offset(offset).limit(limit)).all()), count


def get_engineer_submission(db: Session, project_id: uuid.UUID, submission_id: uuid.UUID, *, for_update: bool = False) -> tuple[ClientSubmission, str, str]:
    statement = _submission_query().where(*_reviewable(project_id), ClientSubmission.id == submission_id)
    if for_update:
        statement = statement.with_for_update()
    row = db.execute(statement).one_or_none()
    if not row:
        raise ClientSubmissionNotFoundError("Submission not found")
    return row


def open_submission_for_review(db: Session, row: tuple[ClientSubmission, str, str], actor_id: uuid.UUID) -> ClientSubmission:
    submission, _client_name, _client_email = row
    if submission.status in {"UNDER_REVIEW", "REVIEWED"}:
        return submission
    if submission.status != "SUBMITTED":
        raise ClientSubmissionConflictError("Only submitted intakes can be opened for review")
    return change_review_status(db, row, "UNDER_REVIEW", actor_id)


def change_review_status(db: Session, row: tuple[ClientSubmission, str, str], status: str, actor_id: uuid.UUID) -> ClientSubmission:
    submission, _client_name, _client_email = row
    if status == submission.status:
        return submission
    allowed = {"SUBMITTED": "UNDER_REVIEW", "UNDER_REVIEW": "REVIEWED"}
    if allowed.get(submission.status) != status:
        raise ClientSubmissionConflictError("Review status must progress from submitted to under review to reviewed")
    previous_status = submission.status
    submission.status = status
    submission.updated_at = datetime.now(timezone.utc)
    _record_event(db, submission, actor_id, previous_status, status)
    title = "Client intake under review" if status == "UNDER_REVIEW" else "Client intake reviewed"
    message = "Your requirements intake is now under review." if status == "UNDER_REVIEW" else "Your requirements intake has been reviewed."
    create_notification(db, submission.client_user_id, NotificationCreate(
        title=title, message=message, type="client_intake_status_changed",
        project_id=submission.project_id, related_entity_id=str(submission.id),
    ))
    db.commit()
    db.refresh(submission)
    return submission
