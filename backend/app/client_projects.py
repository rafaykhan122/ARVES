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


class ClientSummary(BaseModel):
    joined: int
    active: int
    unread: int
    recent_projects: list[ClientProject]
    recent_notifications: list[NotificationResponse]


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
    return dict(joined=joined, active=active, unread=get_unread_count(db, user.id),
                recent_projects=db.execute(visible.order_by(Project.updated_at.desc(), Project.id).limit(5)).mappings().all(),
                recent_notifications=db.scalars(select(Notification).where(Notification.user_id == user.id)
                                               .order_by(Notification.created_at.desc(), Notification.id).limit(5)).all())
