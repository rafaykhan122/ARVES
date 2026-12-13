import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.project import Project
from app.models.project_membership import ProjectMembership
from app.models.user import CLIENT
from app.schemas.notification import NotificationCreate
from app.schemas.project import ProjectCreate, ProjectUpdate
from app.services.notification_service import create_notification


class ProjectNotFoundError(ValueError):
    pass


def create_project(
    db: Session,
    owner_id: uuid.UUID,
    project_data: ProjectCreate
) -> Project:
    project = Project(
        owner_id=owner_id,
        **project_data.model_dump()
    )
    try:
        db.add(project)
        db.flush()
        create_notification(
            db,
            owner_id,
            NotificationCreate(
                title="Project created",
                message=f"Project \u201c{project.name}\u201d was created.",
                type="project_created",
                project_id=project.id
            )
        )
        db.commit()
        db.refresh(project)
    except Exception:
        db.rollback()
        raise
    return project


def list_projects(db: Session, owner_id: uuid.UUID) -> list[Project]:
    statement = (
        select(Project)
        .where(Project.owner_id == owner_id)
        .order_by(Project.created_at.desc())
    )
    return list(db.scalars(statement).all())


def list_assigned_projects(db: Session, client_id: uuid.UUID) -> list[Project]:
    statement = (
        select(Project)
        .join(ProjectMembership, ProjectMembership.project_id == Project.id)
        .where(
            ProjectMembership.user_id == client_id,
            ProjectMembership.membership_role == CLIENT,
            ProjectMembership.is_active.is_(True),
        )
        .order_by(Project.created_at.desc())
    )
    return list(db.scalars(statement).all())


def get_owned_project(
    db: Session,
    project_id: uuid.UUID,
    owner_id: uuid.UUID
) -> Project:
    statement = select(Project).where(
        Project.id == project_id,
        Project.owner_id == owner_id
    )
    project = db.scalar(statement)
    if not project:
        raise ProjectNotFoundError("Project not found")
    return project


def update_project(
    db: Session,
    project: Project,
    project_data: ProjectUpdate
) -> Project:
    for field, value in project_data.model_dump(exclude_unset=True).items():
        setattr(project, field, value)

    try:
        create_notification(
            db,
            project.owner_id,
            NotificationCreate(
                title="Project updated",
                message=f"Project \u201c{project.name}\u201d was updated.",
                type="project_updated",
                project_id=project.id
            )
        )
        db.commit()
        db.refresh(project)
    except Exception:
        db.rollback()
        raise
    return project


def delete_project(db: Session, project: Project) -> None:
    try:
        create_notification(
            db,
            project.owner_id,
            NotificationCreate(
                title="Project deleted",
                message=f"Project \u201c{project.name}\u201d was deleted.",
                type="project_deleted",
                related_entity_id=str(project.id)
            )
        )
        db.delete(project)
        db.commit()
    except Exception:
        db.rollback()
        raise
