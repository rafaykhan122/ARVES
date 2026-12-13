from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


RequirementType = Literal[
    "functional",
    "non_functional",
    "business_rule",
    "constraint",
]
RequirementPriority = Literal["low", "medium", "high", "critical"]
RequirementStatus = Literal["draft", "under_review", "approved", "rejected"]


class RequirementCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=10000)
    requirement_type: RequirementType = "functional"
    priority: RequirementPriority = "medium"
    status: RequirementStatus = "draft"

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Requirement title must not be empty")
        return value

    @field_validator("description")
    @classmethod
    def normalize_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None


class RequirementUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=10000)
    requirement_type: RequirementType | None = None
    priority: RequirementPriority | None = None
    status: RequirementStatus | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Requirement title must not be empty")
        return value

    @field_validator("description")
    @classmethod
    def normalize_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None


class RequirementResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    requirement_code: str
    title: str
    description: str | None
    requirement_type: RequirementType
    priority: RequirementPriority
    status: RequirementStatus
    created_by: UUID
    created_at: datetime
    updated_at: datetime
