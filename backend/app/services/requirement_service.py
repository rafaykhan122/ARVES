import re
import uuid

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.project import Project
from app.models.requirement import Requirement
from app.schemas.notification import NotificationCreate
from app.schemas.requirement import RequirementCreate, RequirementUpdate
from app.services.notification_service import create_notification


CODE_PREFIXES = {
    "functional": "FR",
    "non_functional": "NFR",
    "business_rule": "BR",
    "constraint": "CON",
}


class RequirementNotFoundError(ValueError):
    pass


class RequirementCodeConflictError(ValueError):
    pass


def _lock_owned_project(
    db: Session,
    project_id: uuid.UUID,
    owner_id: uuid.UUID
) -> Project:
    project = db.scalar(
        select(Project)
        .where(
            Project.id == project_id,
            Project.owner_id == owner_id
        )
        .with_for_update()
    )
    if not project:
        raise RequirementNotFoundError("Project not found")
    return project


def _next_requirement_code(
    db: Session,
    project_id: uuid.UUID,
    requirement_type: str
) -> str:
    prefix = CODE_PREFIXES[requirement_type]
    existing_codes = db.scalars(
        select(Requirement.requirement_code).where(
            Requirement.project_id == project_id,
            Requirement.requirement_type == requirement_type
        )
    ).all()

    highest_number = 0
    pattern = re.compile(rf"^REQ-{re.escape(prefix)}-(\d+)$")
    for code in existing_codes:
        match = pattern.fullmatch(code)
        if match:
            highest_number = max(highest_number, int(match.group(1)))

    return f"REQ-{prefix}-{highest_number + 1:03d}"


def create_requirement(
    db: Session,
    project_id: uuid.UUID,
    owner_id: uuid.UUID,
    requirement_data: RequirementCreate
) -> Requirement:
    project = _lock_owned_project(db, project_id, owner_id)
    requirement_code = _next_requirement_code(
        db,
        project.id,
        requirement_data.requirement_type
    )
    requirement = Requirement(
        project_id=project.id,
        requirement_code=requirement_code,
        created_by=owner_id,
        **requirement_data.model_dump()
    )

    try:
        db.add(requirement)
        db.flush()
        create_notification(
            db,
            owner_id,
            NotificationCreate(
                title="Requirement created",
                message=f"Requirement {requirement.requirement_code} was created.",
                type="requirement_created",
                project_id=project.id,
                related_entity_id=str(requirement.id)
            )
        )
        db.commit()
        db.refresh(requirement)
        return requirement
    except IntegrityError:
        db.rollback()
        raise RequirementCodeConflictError(
            "Requirement code generation conflicted; please try again"
        ) from None
    except Exception:
        db.rollback()
        raise


def list_requirements(
    db: Session,
    project_id: uuid.UUID,
    owner_id: uuid.UUID,
    requirement_type: str | None = None,
    priority: str | None = None,
    status: str | None = None,
    offset: int = 0,
    limit: int = 50
) -> list[Requirement]:
    project = db.scalar(
        select(Project).where(
            Project.id == project_id,
            Project.owner_id == owner_id
        )
    )
    if not project:
        raise RequirementNotFoundError("Project not found")

    statement = (
        select(Requirement)
        .join(Project, Project.id == Requirement.project_id)
        .where(
            Requirement.project_id == project_id,
            Project.owner_id == owner_id
        )
        .order_by(Requirement.created_at.asc(), Requirement.id.asc())
        .offset(offset)
        .limit(limit)
    )
    if requirement_type:
        statement = statement.where(Requirement.requirement_type == requirement_type)
    if priority:
        statement = statement.where(Requirement.priority == priority)
    if status:
        statement = statement.where(Requirement.status == status)

    return list(db.scalars(statement).all())


def get_owned_requirement(
    db: Session,
    requirement_id: uuid.UUID,
    owner_id: uuid.UUID
) -> Requirement:
    statement = (
        select(Requirement)
        .join(Project, Project.id == Requirement.project_id)
        .where(
            Requirement.id == requirement_id,
            Project.owner_id == owner_id
        )
    )
    requirement = db.scalar(statement)
    if not requirement:
        raise RequirementNotFoundError("Requirement not found")
    return requirement


def update_requirement(
    db: Session,
    requirement_id: uuid.UUID,
    owner_id: uuid.UUID,
    requirement_data: RequirementUpdate
) -> Requirement:
    project = db.scalar(
        select(Project)
        .join(Requirement, Requirement.project_id == Project.id)
        .where(
            Requirement.id == requirement_id,
            Project.owner_id == owner_id
        )
        .with_for_update()
    )
    if not project:
        raise RequirementNotFoundError("Requirement not found")

    requirement = db.scalar(
        select(Requirement).where(Requirement.id == requirement_id)
    )
    if not requirement:
        raise RequirementNotFoundError("Requirement not found")

    update_values = requirement_data.model_dump(exclude_unset=True)
    new_type = update_values.get("requirement_type")
    if new_type and new_type != requirement.requirement_type:
        requirement.requirement_code = _next_requirement_code(
            db,
            project.id,
            new_type
        )

    for field, value in update_values.items():
        setattr(requirement, field, value)

    try:
        create_notification(
            db,
            owner_id,
            NotificationCreate(
                title="Requirement updated",
                message=f"Requirement {requirement.requirement_code} was updated.",
                type="requirement_updated",
                project_id=project.id,
                related_entity_id=str(requirement.id)
            )
        )
        db.commit()
        db.refresh(requirement)
        return requirement
    except IntegrityError:
        db.rollback()
        raise RequirementCodeConflictError(
            "Requirement code generation conflicted; please try again"
        ) from None
    except Exception:
        db.rollback()
        raise


def delete_requirement(
    db: Session,
    requirement_id: uuid.UUID,
    owner_id: uuid.UUID
) -> None:
    requirement = get_owned_requirement(db, requirement_id, owner_id)
    try:
        create_notification(
            db,
            owner_id,
            NotificationCreate(
                title="Requirement deleted",
                message=f"Requirement {requirement.requirement_code} was deleted.",
                type="requirement_deleted",
                project_id=requirement.project_id,
                related_entity_id=str(requirement.id)
            )
        )
        db.delete(requirement)
        db.commit()
    except Exception:
        db.rollback()
        raise
