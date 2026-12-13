from datetime import datetime, timezone
from uuid import UUID
from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator
from app.schemas.auth import RegistrationCredentials


class InvitationToken(BaseModel):
    model_config = ConfigDict(extra="forbid")
    token: str = Field(min_length=1, max_length=256, repr=False)


class InvitedRegistration(RegistrationCredentials, InvitationToken):
    pass


class InvitationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    recipient_email: EmailStr


class InvitationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    project_id: UUID
    recipient_email: EmailStr
    intended_role: str
    status: str
    delivery_status: str
    created_at: datetime
    expires_at: datetime
    last_sent_at: datetime | None
    revoked_at: datetime | None

    @model_validator(mode="after")
    def effective_status(self):
        if self.status == "pending" and self.expires_at <= datetime.now(timezone.utc):
            self.status = "expired"
        return self
