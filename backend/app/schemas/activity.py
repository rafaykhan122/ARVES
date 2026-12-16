from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class ProjectActivityView(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    event_type: str
    actor_id: UUID
    actor_name: str
    submission_id: UUID | None = None
    clarification_id: UUID | None = None
    created_at: datetime
    description: str
