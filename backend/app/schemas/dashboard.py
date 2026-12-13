from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class DashboardProjectSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    description: str | None
    status: str
    created_at: datetime
    updated_at: datetime


class DashboardProjectProgress(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    description: str | None
    status: str
    created_at: datetime
    updated_at: datetime
    total_requirements: int
    approved_requirements: int
    under_review_requirements: int
    draft_requirements: int
    approval_progress: float


class DashboardRequirementSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    project_name: str
    requirement_code: str
    title: str
    requirement_type: str
    priority: str
    status: str
    created_at: datetime
    updated_at: datetime


class DashboardNotificationSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    message: str
    type: str
    is_read: bool
    created_at: datetime
    project_id: UUID | None
    project_name: str | None


class DashboardSummaryResponse(BaseModel):
    total_projects: int
    projects_by_status: dict[str, int]
    total_requirements: int
    requirements_by_type: dict[str, int]
    requirements_by_status: dict[str, int]
    requirements_by_priority: dict[str, int]
    unread_notifications: int
    recent_projects: list[DashboardProjectSummary]
    project_progress: list[DashboardProjectProgress]
    recent_requirements: list[DashboardRequirementSummary]
    recent_notifications: list[DashboardNotificationSummary]
