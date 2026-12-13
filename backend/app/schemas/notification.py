from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class NotificationCreate(BaseModel):
    title: str = Field(min_length=1, max_length=150)
    message: str = Field(min_length=1, max_length=5000)
    type: str = Field(min_length=1, max_length=50)
    project_id: UUID | None = None
    related_entity_id: str | None = Field(default=None, max_length=100)


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    message: str
    type: str
    is_read: bool
    created_at: datetime
    project_id: UUID | None
    related_entity_id: str | None


class UnreadCountResponse(BaseModel):
    unread_count: int


class NotificationActionResponse(BaseModel):
    message: str
    updated_count: int = 0
