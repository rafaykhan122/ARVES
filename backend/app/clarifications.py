import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.authorization import get_owned_project_for_engineer, require_client, require_requirements_engineer
from app.core.dependencies import get_current_user
from app.database import get_db
from app.models.clarification import Clarification, ClarificationEvent, ClarificationResponse
from app.models.project import Project
from app.models.user import CLIENT, REQUIREMENTS_ENGINEER, User
from app.schemas.clarification import ClarificationCreate, ClarificationEventView, ClarificationReopen, ClarificationResponseCreate, ClarificationResponseView, ClarificationStatus, ClarificationView
from app.services.client_submission_service import ClientSubmissionNotFoundError, get_client_membership
from app.services.clarification_service import ClarificationConflictError, ClarificationNotFoundError, create_clarification, get_authorized_clarification, get_submitted_submission, list_clarifications, reopen_clarification, resolve_clarification, submit_response


router = APIRouter(prefix="/api")


def _view(db: Session, clarification: Clarification) -> ClarificationView:
    responses = [ClarificationResponseView(id=row[0].id, clarification_id=row[0].clarification_id, client_user_id=row[0].client_user_id, client_name=row[1], response_text=row[0].response_text, created_at=row[0].created_at) for row in db.execute(select(ClarificationResponse, User.full_name).join(User, User.id == ClarificationResponse.client_user_id).where(ClarificationResponse.clarification_id == clarification.id).order_by(ClarificationResponse.created_at.asc(), ClarificationResponse.id.asc())).all()]
    history = [ClarificationEventView(id=row[0].id, clarification_id=row[0].clarification_id, project_id=row[0].project_id, actor_id=row[0].actor_id, actor_name=row[1], event_type=row[0].event_type, previous_status=row[0].previous_status, new_status=row[0].new_status, reason=row[0].reason, created_at=row[0].created_at) for row in db.execute(select(ClarificationEvent, User.full_name).join(User, User.id == ClarificationEvent.actor_id).where(ClarificationEvent.clarification_id == clarification.id).order_by(ClarificationEvent.created_at.asc(), ClarificationEvent.id.asc())).all()]
    return ClarificationView(id=clarification.id, project_id=clarification.project_id, submission_id=clarification.submission_id, engineer_id=clarification.engineer_id, client_user_id=clarification.client_user_id, client_name=clarification.client.full_name, client_email=clarification.client.email, question=clarification.question, field_reference=clarification.field_reference, status=clarification.status, created_at=clarification.created_at, updated_at=clarification.updated_at, resolved_at=clarification.resolved_at, responses=responses, history=history)


def _engineer_can_access(db: Session, project_id: uuid.UUID, submission_id: uuid.UUID | None, engineer: User) -> None:
    project = db.scalar(select(Project).where(Project.id == project_id, Project.owner_id == engineer.id))
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if submission_id:
        try:
            get_submitted_submission(db, project_id, submission_id)
        except (ClarificationNotFoundError, ClarificationConflictError) as error:
            raise HTTPException(status_code=404, detail=str(error)) from error


def _client_can_access(db: Session, project_id: uuid.UUID, submission_id: uuid.UUID, client: User) -> None:
    try:
        get_client_membership(db, project_id, client.id)
        get_submitted_submission(db, project_id, submission_id)
    except (ClientSubmissionNotFoundError, ClarificationNotFoundError, ClarificationConflictError) as error:
        raise HTTPException(status_code=404, detail="Clarification not found") from error


@router.post("/projects/{project_id}/client-submissions/{submission_id}/clarifications/", response_model=ClarificationView, status_code=status.HTTP_201_CREATED)
def create_clarification_endpoint(project_id: uuid.UUID, submission_id: uuid.UUID, data: ClarificationCreate, engineer: User = Depends(require_requirements_engineer), _project: Project = Depends(get_owned_project_for_engineer), db: Session = Depends(get_db)):
    try:
        return _view(db, create_clarification(db, project_id, submission_id, engineer, data))
    except ClarificationNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except ClarificationConflictError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error


@router.get("/projects/{project_id}/clarifications/", response_model=list[ClarificationView])
def list_clarifications_endpoint(project_id: uuid.UUID, submission_id: uuid.UUID | None = Query(default=None), status_filter: Literal["OPEN", "ANSWERED", "RESOLVED"] | None = Query(default=None, alias="status"), current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if current_user.role == REQUIREMENTS_ENGINEER:
        _engineer_can_access(db, project_id, submission_id, current_user)
        items = list_clarifications(db, project_id, submission_id=submission_id, status=status_filter)
    elif current_user.role == CLIENT:
        if not submission_id:
            raise HTTPException(status_code=404, detail="Clarifications not found")
        _client_can_access(db, project_id, submission_id, current_user)
        items = list_clarifications(db, project_id, submission_id=submission_id, client_user_id=current_user.id, status=status_filter)
    else:
        raise HTTPException(status_code=403, detail="Access denied")
    return [_view(db, item) for item in items]


@router.get("/projects/{project_id}/clarifications/{clarification_id}", response_model=ClarificationView)
def get_clarification_endpoint(project_id: uuid.UUID, clarification_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    try:
        item = get_authorized_clarification(db, clarification_id)
        if item.project_id != project_id:
            raise ClarificationNotFoundError("Clarification not found")
        if current_user.role == REQUIREMENTS_ENGINEER:
            _engineer_can_access(db, project_id, item.submission_id, current_user)
        elif current_user.role == CLIENT:
            _client_can_access(db, project_id, item.submission_id, current_user)
            if item.client_user_id != current_user.id:
                raise ClarificationNotFoundError("Clarification not found")
        else:
            raise HTTPException(status_code=403, detail="Access denied")
        return _view(db, item)
    except ClarificationNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@router.post("/projects/{project_id}/clarifications/{clarification_id}/responses", response_model=ClarificationView)
def respond_to_clarification(project_id: uuid.UUID, clarification_id: uuid.UUID, data: ClarificationResponseCreate, client: User = Depends(require_client), db: Session = Depends(get_db)):
    try:
        item = get_authorized_clarification(db, clarification_id)
        if item.project_id != project_id:
            raise ClarificationNotFoundError("Clarification not found")
        _client_can_access(db, project_id, item.submission_id, client)
        return _view(db, submit_response(db, item, client, data))
    except ClarificationNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except ClarificationConflictError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error


@router.patch("/projects/{project_id}/clarifications/{clarification_id}/resolve", response_model=ClarificationView)
def resolve_clarification_endpoint(project_id: uuid.UUID, clarification_id: uuid.UUID, engineer: User = Depends(require_requirements_engineer), _project: Project = Depends(get_owned_project_for_engineer), db: Session = Depends(get_db)):
    try:
        item = get_authorized_clarification(db, clarification_id)
        if item.project_id != project_id:
            raise ClarificationNotFoundError("Clarification not found")
        return _view(db, resolve_clarification(db, item, engineer))
    except ClarificationNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except ClarificationConflictError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error


@router.post("/projects/{project_id}/clarifications/{clarification_id}/reopen", response_model=ClarificationView)
def reopen_clarification_endpoint(project_id: uuid.UUID, clarification_id: uuid.UUID, data: ClarificationReopen, engineer: User = Depends(require_requirements_engineer), _project: Project = Depends(get_owned_project_for_engineer), db: Session = Depends(get_db)):
    try:
        item = get_authorized_clarification(db, clarification_id)
        if item.project_id != project_id:
            raise ClarificationNotFoundError("Clarification not found")
        return _view(db, reopen_clarification(db, item, engineer, data))
    except ClarificationNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except ClarificationConflictError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
