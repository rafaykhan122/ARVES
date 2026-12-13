import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.notification import Notification
from app.models.project import Project
from app.models.requirement import Requirement
from app.schemas.dashboard import (
    DashboardNotificationSummary,
    DashboardProjectProgress,
    DashboardProjectSummary,
    DashboardRequirementSummary,
    DashboardSummaryResponse,
)


PROJECT_STATUSES = ("active", "completed", "on_hold")
REQUIREMENT_TYPES = (
    "functional",
    "non_functional",
    "business_rule",
    "constraint",
)
REQUIREMENT_STATUSES = ("draft", "under_review", "approved", "rejected")
REQUIREMENT_PRIORITIES = ("low", "medium", "high", "critical")


def _empty_counts(values: tuple[str, ...]) -> dict[str, int]:
    return {value: 0 for value in values}


def _apply_counts(
    counts: dict[str, int],
    rows: list[tuple[str, int]]
) -> None:
    for key, count in rows:
        if key in counts:
            counts[key] = int(count)


def get_dashboard_summary(
    db: Session,
    owner_id: uuid.UUID
) -> DashboardSummaryResponse:
    project_status_counts = _empty_counts(PROJECT_STATUSES)
    project_status_rows = db.execute(
        select(Project.status, func.count(Project.id))
        .where(Project.owner_id == owner_id)
        .group_by(Project.status)
    ).all()
    _apply_counts(project_status_counts, project_status_rows)

    project_count = db.scalar(
        select(func.count(Project.id)).where(Project.owner_id == owner_id)
    ) or 0

    requirement_scope = Requirement.project_id == Project.id
    requirement_owner_scope = Project.owner_id == owner_id

    requirement_type_counts = _empty_counts(REQUIREMENT_TYPES)
    _apply_counts(
        requirement_type_counts,
        db.execute(
            select(Requirement.requirement_type, func.count(Requirement.id))
            .join(Project, requirement_scope)
            .where(requirement_owner_scope)
            .group_by(Requirement.requirement_type)
        ).all()
    )

    requirement_status_counts = _empty_counts(REQUIREMENT_STATUSES)
    _apply_counts(
        requirement_status_counts,
        db.execute(
            select(Requirement.status, func.count(Requirement.id))
            .join(Project, requirement_scope)
            .where(requirement_owner_scope)
            .group_by(Requirement.status)
        ).all()
    )

    requirement_priority_counts = _empty_counts(REQUIREMENT_PRIORITIES)
    _apply_counts(
        requirement_priority_counts,
        db.execute(
            select(Requirement.priority, func.count(Requirement.id))
            .join(Project, requirement_scope)
            .where(requirement_owner_scope)
            .group_by(Requirement.priority)
        ).all()
    )

    requirement_count = db.scalar(
        select(func.count(Requirement.id))
        .join(Project, requirement_scope)
        .where(requirement_owner_scope)
    ) or 0

    recent_projects = [
        DashboardProjectSummary.model_validate(project)
        for project in db.scalars(
            select(Project)
            .where(Project.owner_id == owner_id)
            .order_by(Project.updated_at.desc(), Project.created_at.desc())
            .limit(5)
        ).all()
    ]

    project_progress_rows = db.execute(
        select(
            Project,
            func.count(Requirement.id).label("total_requirements"),
            func.count(Requirement.id).filter(
                Requirement.status == "approved"
            ).label("approved_requirements"),
            func.count(Requirement.id).filter(
                Requirement.status == "under_review"
            ).label("under_review_requirements"),
            func.count(Requirement.id).filter(
                Requirement.status == "draft"
            ).label("draft_requirements"),
        )
        .outerjoin(Requirement, Requirement.project_id == Project.id)
        .where(Project.owner_id == owner_id)
        .group_by(
            Project.id,
            Project.name,
            Project.description,
            Project.status,
            Project.created_at,
            Project.updated_at,
        )
        .order_by(Project.updated_at.desc(), Project.created_at.desc())
        .limit(5)
    ).all()
    project_progress = []
    for (
        project,
        total_requirements,
        approved_requirements,
        under_review_requirements,
        draft_requirements,
    ) in project_progress_rows:
        total = int(total_requirements or 0)
        approved = int(approved_requirements or 0)
        project_progress.append(
            DashboardProjectProgress(
                id=project.id,
                name=project.name,
                description=project.description,
                status=project.status,
                created_at=project.created_at,
                updated_at=project.updated_at,
                total_requirements=total,
                approved_requirements=approved,
                under_review_requirements=int(under_review_requirements or 0),
                draft_requirements=int(draft_requirements or 0),
                approval_progress=round((approved / total) * 100, 1)
                if total else 0.0,
            )
        )

    recent_requirement_rows = db.execute(
        select(Requirement, Project.name)
        .join(Project, requirement_scope)
        .where(requirement_owner_scope)
        .order_by(Requirement.updated_at.desc(), Requirement.created_at.desc())
        .limit(5)
    ).all()
    recent_requirements = [
        DashboardRequirementSummary(
            id=requirement.id,
            project_id=requirement.project_id,
            project_name=project_name,
            requirement_code=requirement.requirement_code,
            title=requirement.title,
            requirement_type=requirement.requirement_type,
            priority=requirement.priority,
            status=requirement.status,
            created_at=requirement.created_at,
            updated_at=requirement.updated_at
        )
        for requirement, project_name in recent_requirement_rows
    ]

    unread_notifications = db.scalar(
        select(func.count(Notification.id)).where(
            Notification.user_id == owner_id,
            Notification.is_read.is_(False)
        )
    ) or 0

    recent_notification_rows = db.execute(
        select(Notification, Project.name)
        .outerjoin(Project, Notification.project_id == Project.id)
        .where(Notification.user_id == owner_id)
        .order_by(Notification.created_at.desc())
        .limit(5)
    ).all()
    recent_notifications = [
        DashboardNotificationSummary(
            id=notification.id,
            title=notification.title,
            message=notification.message,
            type=notification.type,
            is_read=notification.is_read,
            created_at=notification.created_at,
            project_id=notification.project_id,
            project_name=project_name
        )
        for notification, project_name in recent_notification_rows
    ]

    return DashboardSummaryResponse(
        total_projects=int(project_count),
        projects_by_status=project_status_counts,
        total_requirements=int(requirement_count),
        requirements_by_type=requirement_type_counts,
        requirements_by_status=requirement_status_counts,
        requirements_by_priority=requirement_priority_counts,
        unread_notifications=int(unread_notifications),
        recent_projects=recent_projects,
        project_progress=project_progress,
        recent_requirements=recent_requirements,
        recent_notifications=recent_notifications
    )
