"""Centralized role and project authorization rules.

The access token identifies a server-side ``User``.  This module deliberately
does not accept role, owner, or membership values from request payloads.
"""

import uuid

from fastapi import Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.database import get_db
from app.models.project import Project
from app.models.project_membership import ProjectMembership
from app.models.requirement import Requirement
from app.models.user import CLIENT, REQUIREMENTS_ENGINEER, User


def require_requirements_engineer(
    current_user: User = Depends(get_current_user),
) -> User:
    if current_user.role != REQUIREMENTS_ENGINEER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Requirements Engineer access required",
        )
    return current_user


def require_client(
    current_user: User = Depends(get_current_user),
) -> User:
    if current_user.role != CLIENT:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Client access required",
        )
    return current_user


def get_authorized_project(
    project_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Project:
    """Return a project visible to the authenticated actor.

    Engineers see only projects they own. Clients see only projects with an
    active CLIENT membership. Both paths return 404 for an inaccessible
    resource so project existence is not disclosed.
    """
    statement = select(Project).where(Project.id == project_id)
    if current_user.role == REQUIREMENTS_ENGINEER:
        statement = statement.where(Project.owner_id == current_user.id)
    elif current_user.role == CLIENT:
        statement = statement.join(
            ProjectMembership,
            ProjectMembership.project_id == Project.id,
        ).where(
            ProjectMembership.user_id == current_user.id,
            ProjectMembership.membership_role == CLIENT,
            ProjectMembership.is_active.is_(True),
        )
    else:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied",
        )

    project = db.scalar(statement)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found",
        )
    return project


def get_owned_project_for_engineer(
    project_id: uuid.UUID,
    current_user: User = Depends(require_requirements_engineer),
    db: Session = Depends(get_db),
) -> Project:
    project = db.scalar(
        select(Project).where(
            Project.id == project_id,
            Project.owner_id == current_user.id,
        )
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    return project


def get_owned_requirement_for_engineer(
    requirement_id: uuid.UUID,
    current_user: User = Depends(require_requirements_engineer),
    db: Session = Depends(get_db),
) -> Requirement:
    requirement = db.scalar(
        select(Requirement)
        .join(Project, Project.id == Requirement.project_id)
        .where(
            Requirement.id == requirement_id,
            Project.owner_id == current_user.id,
        )
    )
    if not requirement:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Requirement not found")
    return requirement

