from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


SubmissionStatus = Literal["DRAFT", "SUBMITTED", "UNDER_REVIEW", "REVIEWED"]
ReviewStatus = Literal["UNDER_REVIEW", "REVIEWED"]


def _clean(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    return value or None


class ClientSubmissionFields(BaseModel):
    model_config = ConfigDict(extra="forbid")

    business_problem: str | None = Field(default=None, max_length=5000)
    project_objectives: str | None = Field(default=None, max_length=5000)
    target_users: str | None = Field(default=None, max_length=3000)
    expected_features: str | None = Field(default=None, max_length=10000)
    business_rules: str | None = Field(default=None, max_length=10000)
    constraints: str | None = Field(default=None, max_length=5000)
    additional_context: str | None = Field(default=None, max_length=5000)

    _normalize_business_problem = field_validator("business_problem", mode="before")(_clean)
    _normalize_project_objectives = field_validator("project_objectives", mode="before")(_clean)
    _normalize_target_users = field_validator("target_users", mode="before")(_clean)
    _normalize_expected_features = field_validator("expected_features", mode="before")(_clean)
    _normalize_business_rules = field_validator("business_rules", mode="before")(_clean)
    _normalize_constraints = field_validator("constraints", mode="before")(_clean)
    _normalize_additional_context = field_validator("additional_context", mode="before")(_clean)


class ClientSubmissionUpdate(ClientSubmissionFields):
    pass


class ClientSubmissionReviewEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    submission_id: UUID
    project_id: UUID
    actor_id: UUID
    actor_name: str
    previous_status: SubmissionStatus
    new_status: SubmissionStatus
    created_at: datetime


class ClientSubmissionDocumentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    original_filename: str
    content_type: str
    file_size: int
    extraction_status: str
    extraction_error: str | None
    extracted_fields: dict[str, str]
    missing_fields: list[str]
    created_at: datetime


class ClientSubmissionResponse(ClientSubmissionFields):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    client_user_id: UUID
    client_name: str
    client_email: str
    status: SubmissionStatus
    created_at: datetime
    updated_at: datetime
    submitted_at: datetime | None
    review_history: list["ClientSubmissionReviewEventResponse"] = Field(default_factory=list)
    documents: list["ClientSubmissionDocumentResponse"] = Field(default_factory=list)


class ClientSubmissionStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: ReviewStatus
