import uuid
import os
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.authorization import get_owned_project_for_engineer, require_client, require_requirements_engineer
from app.core.dependencies import get_current_user
from app.database import get_db
from app.models.client_submission import ClientSubmission
from app.models.client_submission_document import ClientSubmissionDocument
from app.models.project import Project
from app.models.user import CLIENT, REQUIREMENTS_ENGINEER, User
from app.schemas.client_submission import (
    ClientSubmissionResponse,
    ClientSubmissionReviewEventResponse,
    ClientSubmissionDocumentResponse,
    ClientSubmissionStatusUpdate,
    ClientSubmissionUpdate,
)
from app.services.client_submission_service import (
    ClientSubmissionConflictError,
    ClientSubmissionNotFoundError,
    change_review_status,
    create_or_get_draft,
    get_client_membership,
    get_engineer_submission,
    get_submission_for_client,
    list_project_submissions,
    list_review_history,
    open_submission_for_review,
    submit_draft,
    update_draft,
)
from app.services.document_extraction_service import DocumentProcessingError, MAX_DOCUMENTS, extract_text, analyze_intake_text, validate_upload


router = APIRouter(prefix="/api")


def _response(db: Session, submission, client_name: str, client_email: str) -> ClientSubmissionResponse:
    history = [ClientSubmissionReviewEventResponse(
        id=event.id, submission_id=event.submission_id, project_id=event.project_id,
        actor_id=event.actor_id, actor_name=actor_name,
        previous_status=event.previous_status, new_status=event.new_status,
        created_at=event.created_at,
    ) for event, actor_name in list_review_history(db, submission.id)]
    return ClientSubmissionResponse(
        id=submission.id,
        project_id=submission.project_id,
        client_user_id=submission.client_user_id,
        client_name=client_name,
        client_email=client_email,
        business_problem=submission.business_problem,
        project_objectives=submission.project_objectives,
        target_users=submission.target_users,
        expected_features=submission.expected_features,
        business_rules=submission.business_rules,
        constraints=submission.constraints,
        additional_context=submission.additional_context,
        status=submission.status,
        created_at=submission.created_at,
        updated_at=submission.updated_at,
        submitted_at=submission.submitted_at,
        review_history=history,
        documents=[ClientSubmissionDocumentResponse.model_validate(document) for document in db.scalars(select(ClientSubmissionDocument).where(ClientSubmissionDocument.submission_id == submission.id).order_by(ClientSubmissionDocument.created_at.asc(), ClientSubmissionDocument.id.asc())).all()],
    )


def _client_response(db: Session, submission, user: User) -> ClientSubmissionResponse:
    return _response(db, submission, user.full_name, user.email)


def _document_root() -> Path:
    return Path(os.getenv("ARVES_DOCUMENT_STORAGE_DIR", str(Path(__file__).resolve().parents[1] / "storage"))).resolve()


def _cleanup_new_document(target: Path | None, root: Path) -> None:
    if not target:
        return
    try:
        if target.exists():
            target.unlink()
        current = target.parent
        while current != root and current.is_relative_to(root) and current.exists():
            try:
                current.rmdir()
            except OSError:
                break
            current = current.parent
    except OSError:
        pass


@router.post("/projects/{project_id}/client-submissions/", response_model=ClientSubmissionResponse, status_code=status.HTTP_201_CREATED)
def create_client_submission_draft(
    project_id: uuid.UUID,
    user: User = Depends(require_client),
    db: Session = Depends(get_db),
):
    try:
        return _client_response(db, create_or_get_draft(db, project_id, user.id), user)
    except ClientSubmissionNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except ClientSubmissionConflictError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error


@router.get("/projects/{project_id}/client-submissions/", response_model=list[ClientSubmissionResponse])
def list_client_submissions(
    project_id: uuid.UUID,
    response: Response,
    status_filter: Literal["DRAFT", "SUBMITTED", "UNDER_REVIEW", "REVIEWED"] | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=200),
    sort: Literal["newest", "oldest", "updated", "client", "status"] = Query(default="newest"),
    page: int = Query(default=1, ge=1, le=10000),
    page_size: int = Query(default=100, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role == CLIENT:
        try:
            get_client_membership(db, project_id, current_user.id)
        except ClientSubmissionNotFoundError as error:
            raise HTTPException(status_code=404, detail=str(error)) from error
        rows = []
        submission = db.scalar(select(ClientSubmission).where(
            ClientSubmission.project_id == project_id,
            ClientSubmission.client_user_id == current_user.id,
        ))
        if submission and (status_filter is None or submission.status == status_filter):
            rows.append(_client_response(db, submission, current_user))
        return rows
    if current_user.role != REQUIREMENTS_ENGINEER:
        raise HTTPException(status_code=403, detail="Access denied")
    project = db.scalar(select(Project).where(Project.id == project_id, Project.owner_id == current_user.id))
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    rows, total = list_project_submissions(db, project_id, search=search, status_filter=status_filter, sort=sort, offset=(page - 1) * page_size, limit=page_size)
    if response is not None:
        response.headers["X-Total-Count"] = str(total)
    return [_response(db, submission, client_name, client_email) for submission, client_name, client_email in rows]


@router.get("/projects/{project_id}/client-submissions/{submission_id}", response_model=ClientSubmissionResponse)
def get_client_submission(
    project_id: uuid.UUID,
    submission_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        if current_user.role == CLIENT:
            submission = get_submission_for_client(db, project_id, submission_id, current_user.id)
            return _client_response(db, submission, current_user)
        if current_user.role == REQUIREMENTS_ENGINEER:
            project = db.scalar(select(Project).where(Project.id == project_id, Project.owner_id == current_user.id))
            if not project:
                raise ClientSubmissionNotFoundError("Submission not found")
            submission, client_name, client_email = get_engineer_submission(db, project_id, submission_id)
            return _response(db, submission, client_name, client_email)
        raise HTTPException(status_code=403, detail="Access denied")
    except ClientSubmissionNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@router.patch("/projects/{project_id}/client-submissions/{submission_id}", response_model=ClientSubmissionResponse)
def update_client_submission_draft(
    project_id: uuid.UUID,
    submission_id: uuid.UUID,
    data: ClientSubmissionUpdate,
    user: User = Depends(require_client),
    db: Session = Depends(get_db),
):
    try:
        submission = update_draft(db, get_submission_for_client(db, project_id, submission_id, user.id), data)
        return _client_response(db, submission, user)
    except ClientSubmissionNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except ClientSubmissionConflictError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error


@router.post("/projects/{project_id}/client-submissions/{submission_id}/submit", response_model=ClientSubmissionResponse)
def submit_client_submission(
    project_id: uuid.UUID,
    submission_id: uuid.UUID,
    user: User = Depends(require_client),
    db: Session = Depends(get_db),
):
    try:
        project = db.scalar(select(Project).where(Project.id == project_id))
        if not project:
            raise ClientSubmissionNotFoundError("Project not found")
        submission = submit_draft(db, get_submission_for_client(db, project_id, submission_id, user.id), project.owner_id)
        return _client_response(db, submission, user)
    except ClientSubmissionNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except ClientSubmissionConflictError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.post("/projects/{project_id}/client-submissions/{submission_id}/documents", response_model=ClientSubmissionDocumentResponse, status_code=status.HTTP_201_CREATED)
def upload_client_submission_document(
    project_id: uuid.UUID,
    submission_id: uuid.UUID,
    document: UploadFile = File(...),
    user: User = Depends(require_client),
    db: Session = Depends(get_db),
):
    try:
        committed = False
        submission = get_submission_for_client(db, project_id, submission_id, user.id)
        if submission.status != "DRAFT":
            raise ClientSubmissionConflictError("Only draft intakes can receive documents")
        count = int(db.scalar(select(func.count(ClientSubmissionDocument.id)).where(ClientSubmissionDocument.submission_id == submission.id)) or 0)
        if count >= MAX_DOCUMENTS:
            raise ClientSubmissionConflictError(f"You can upload up to {MAX_DOCUMENTS} documents for an intake")
        payload = document.file.read()
        suffix = validate_upload(document.filename, document.content_type, payload)
        extracted_text = extract_text(payload, suffix)
        extracted_fields, missing_fields, extraction_status = analyze_intake_text(extracted_text)
        root = _document_root()
        stored_name = f"{uuid.uuid4().hex}{suffix}"
        target = root / str(project_id) / str(submission.id) / stored_name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(payload)
        row = ClientSubmissionDocument(submission_id=submission.id, project_id=project_id, client_user_id=user.id, original_filename=Path(document.filename or "document").name[:255], stored_filename=str(target.relative_to(root)), content_type=document.content_type or "application/octet-stream", file_size=len(payload), extraction_status=extraction_status, extracted_text=extracted_text, extracted_fields=extracted_fields, missing_fields=missing_fields)
        db.add(row)
        try:
            db.commit()
        except Exception:
            db.rollback()
            _cleanup_new_document(target, root)
            raise
        committed = True
        db.refresh(row)
        return row
    except (DocumentProcessingError, ClientSubmissionNotFoundError, ClientSubmissionConflictError) as error:
        db.rollback()
        if 'target' in locals() and not committed:
            _cleanup_new_document(target, root)
        raise HTTPException(status_code=422 if isinstance(error, DocumentProcessingError) else 404 if isinstance(error, ClientSubmissionNotFoundError) else 409, detail=str(error)) from error
    except Exception as error:
        db.rollback()
        if 'target' in locals() and not committed:
            _cleanup_new_document(target, root)
        raise HTTPException(status_code=500, detail="The document could not be saved. Please try again.") from error


@router.delete("/projects/{project_id}/client-submissions/{submission_id}/documents/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_client_submission_document(
    project_id: uuid.UUID,
    submission_id: uuid.UUID,
    document_id: uuid.UUID,
    user: User = Depends(require_client),
    db: Session = Depends(get_db),
):
    try:
        submission = get_submission_for_client(db, project_id, submission_id, user.id)
        if submission.status != "DRAFT":
            raise HTTPException(status_code=409, detail="Only draft intake documents can be removed")
        row = db.scalar(select(ClientSubmissionDocument).where(ClientSubmissionDocument.id == document_id, ClientSubmissionDocument.submission_id == submission.id, ClientSubmissionDocument.client_user_id == user.id))
        if not row:
            raise HTTPException(status_code=404, detail="Document not found")
        root = _document_root()
        target = (root / row.stored_filename).resolve()
        deleted_bytes = None
        if target.is_relative_to(root) and target.exists():
            deleted_bytes = target.read_bytes()
            target.unlink()
        try:
            db.delete(row)
            db.commit()
        except Exception:
            db.rollback()
            if deleted_bytes is not None and not target.exists():
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(deleted_bytes)
            raise
    except ClientSubmissionNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except HTTPException:
        raise
    except Exception as error:
        db.rollback()
        raise HTTPException(status_code=500, detail="The document could not be removed. Please try again.") from error


@router.patch("/projects/{project_id}/client-submissions/{submission_id}/status", response_model=ClientSubmissionResponse)
def update_client_submission_status(
    project_id: uuid.UUID,
    submission_id: uuid.UUID,
    data: ClientSubmissionStatusUpdate,
    current_user: User = Depends(require_requirements_engineer),
    _project: Project = Depends(get_owned_project_for_engineer),
    db: Session = Depends(get_db),
):
    try:
        row = get_engineer_submission(db, project_id, submission_id, for_update=True)
        submission = change_review_status(db, row, data.status, current_user.id)
        return _response(db, submission, row[1], row[2])
    except ClientSubmissionNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except ClientSubmissionConflictError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error


@router.post("/projects/{project_id}/client-submissions/{submission_id}/open", response_model=ClientSubmissionResponse)
def open_client_submission(
    project_id: uuid.UUID,
    submission_id: uuid.UUID,
    current_user: User = Depends(require_requirements_engineer),
    _project: Project = Depends(get_owned_project_for_engineer),
    db: Session = Depends(get_db),
):
    try:
        row = get_engineer_submission(db, project_id, submission_id, for_update=True)
        submission = open_submission_for_review(db, row, current_user.id)
        return _response(db, submission, row[1], row[2])
    except ClientSubmissionNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except ClientSubmissionConflictError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
