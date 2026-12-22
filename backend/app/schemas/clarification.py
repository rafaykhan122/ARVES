from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


ClarificationStatus = Literal["OPEN", "ANSWERED", "RESOLVED"]


def clean_text(value: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError("Text must not be empty")
    return value


class ClarificationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=1, max_length=5000)
    field_reference: str | None = Field(default=None, max_length=80)

    _clean_question = field_validator("question") (clean_text)


class ClarificationResponseCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    response_text: str = Field(min_length=1, max_length=5000)

    _clean_response = field_validator("response_text")(clean_text)


class ClarificationReopen(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str = Field(min_length=1, max_length=2000)

    _clean_reason = field_validator("reason")(clean_text)


class ClarificationResponseView(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    clarification_id: UUID
    client_user_id: UUID
    client_name: str
    response_text: str
    created_at: datetime


class ClarificationEventView(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    clarification_id: UUID
    project_id: UUID
    actor_id: UUID
    actor_name: str
    event_type: str
    previous_status: ClarificationStatus | None
    new_status: ClarificationStatus | None
    reason: str | None
    created_at: datetime


class ClarificationView(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    submission_id: UUID
    engineer_id: UUID
    client_user_id: UUID
    client_name: str
    client_email: str
    question: str
    field_reference: str | None
    status: ClarificationStatus
    created_at: datetime
    updated_at: datetime
    resolved_at: datetime | None
    responses: list[ClarificationResponseView] = Field(default_factory=list)
    history: list[ClarificationEventView] = Field(default_factory=list)
