from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.core.authorization import require_client
from app.database import get_db
from app.models.user import User
from app.models.project import Project
from app.models.project_membership import ProjectMembership as Membership
from app.models.notification import Notification
from app.models.client_submission import ClientSubmission
from app.models.clarification import Clarification
from app.schemas.notification import NotificationResponse
from app.services.notification_service import get_unread_count

router = APIRouter(prefix="/api/client")


class ClientProject(BaseModel):
    id: UUID
    name: str
    description: str | None
    status: str
    created_at: datetime
    updated_at: datetime
    engineer: str
    joined_at: datetime


class ClientTask(BaseModel):
    id: str
    kind: str
    project_id: UUID
    project_name: str
    title: str
    action_label: str
    href: str
    created_at: datetime


class ClientNotification(BaseModel):
    id: UUID
    title: str
    message: str
    type: str
    is_read: bool
    created_at: datetime
    project_id: UUID | None
    related_entity_id: str | None
    project_name: str | None = None


class ClientSummary(BaseModel):
    joined: int
    active: int
    unread: int
    recent_projects: list[ClientProject]
    recent_notifications: list[ClientNotification]
    pending_tasks: list[ClientTask]


def visible_projects(user_id):
    return (select(Project.id, Project.name, Project.description, Project.status,
                   Project.created_at, Project.updated_at, User.full_name.label("engineer"),
                   Membership.created_at.label("joined_at"))
            .join(Membership, Membership.project_id == Project.id)
            .join(User, User.id == Project.owner_id)
            .where(Membership.user_id == user_id, Membership.is_active.is_(True),
                   Membership.membership_role == "CLIENT"))


@router.get("/projects", response_model=list[ClientProject])
def projects(user: User = Depends(require_client), db: Session = Depends(get_db)):
    return db.execute(visible_projects(user.id).order_by(Project.updated_at.desc(), Project.id)).mappings().all()


@router.get("/projects/{project_id}", response_model=ClientProject)
def details(project_id: UUID, user: User = Depends(require_client), db: Session = Depends(get_db)):
    row = db.execute(visible_projects(user.id).where(Project.id == project_id)).mappings().one_or_none()
    if row is None:
        raise HTTPException(404, "Project unavailable")
    return row


@router.get("/summary", response_model=ClientSummary)
def summary(user: User = Depends(require_client), db: Session = Depends(get_db)):
    visible = visible_projects(user.id)
    rows = visible.subquery()
    joined, active = db.execute(select(func.count(), func.count().filter(rows.c.status == "active")).select_from(rows)).one()
    project_rows = db.execute(visible.order_by(Project.updated_at.desc(), Project.id)).mappings().all()
    pending_tasks: list[ClientTask] = []
    for project in project_rows:
        submission = db.scalar(select(ClientSubmission).where(ClientSubmission.project_id == project.id, ClientSubmission.client_user_id == user.id))
        if submission is None or submission.status == "DRAFT":
            pending_tasks.append(ClientTask(id=f"intake:{project.id}", kind="intake", project_id=project.id, project_name=project.name, title="Complete requirements intake", action_label="Continue intake", href=f"/client/dashboard/projects/{project.id}#intake", created_at=submission.updated_at if submission else project.updated_at))
        clarifications = db.scalars(select(Clarification).where(Clarification.project_id == project.id, Clarification.client_user_id == user.id, Clarification.status == "OPEN").order_by(Clarification.created_at.asc(), Clarification.id.asc())).all()
        for clarification in clarifications:
            pending_tasks.append(ClientTask(id=f"clarification:{clarification.id}", kind="clarification", project_id=project.id, project_name=project.name, title="Answer clarification question", action_label="Answer questions", href=f"/client/dashboard/projects/{project.id}#clarifications", created_at=clarification.created_at))
    pending_tasks.sort(key=lambda task: (0 if task.kind == "clarification" else 1, -task.created_at.timestamp(), task.id))
    recent_notification_rows = db.execute(select(Notification, Project.name.label("project_name")).outerjoin(Project, Notification.project_id == Project.id).where(Notification.user_id == user.id).order_by(Notification.created_at.desc(), Notification.id.desc()).limit(5)).all()
    recent_notifications = [ClientNotification.model_validate({**NotificationResponse.model_validate(notification).model_dump(), "project_name": project_name}) for notification, project_name in recent_notification_rows]
    return dict(joined=joined, active=active, unread=get_unread_count(db, user.id), pending_tasks=pending_tasks,
                recent_projects=db.execute(visible.order_by(Project.updated_at.desc(), Project.id).limit(5)).mappings().all(),
                recent_notifications=recent_notifications)
