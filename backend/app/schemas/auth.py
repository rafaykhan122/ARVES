
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models.user import CLIENT, REQUIREMENTS_ENGINEER


UserRole = Literal[REQUIREMENTS_ENGINEER, CLIENT]


class RegistrationCredentials(BaseModel):
    model_config = ConfigDict(extra="forbid")
    full_name: str = Field(min_length=2, max_length=100)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: str) -> str:
        value = value.strip()

        if len(value) < 2:
            raise ValueError("Full name must contain at least 2 characters")

        if not re.fullmatch(r"[A-Za-z][A-Za-z\s'-]*", value):
            raise ValueError("Full name contains invalid characters")

        return value

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if not re.search(r"[A-Z]", value):
            raise ValueError("Password must contain an uppercase letter")

        if not re.search(r"[a-z]", value):
            raise ValueError("Password must contain a lowercase letter")

        if not re.search(r"\d", value):
            raise ValueError("Password must contain a number")

        if not re.search(r"[^A-Za-z0-9]", value):
            raise ValueError("Password must contain a special character")

        return value


class SignupRequest(RegistrationCredentials):
    email: EmailStr


class SignupResponse(BaseModel):
    message: str
    user_id: str
    full_name: str
    email: EmailStr
    role: UserRole
    verification_required: bool = True


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    remember_me: bool = False


class LoginResponse(BaseModel):
    access_token: str
    token_type: str
    user_id: str
    full_name: str
    email: EmailStr
    role: UserRole


class MeResponse(BaseModel):
    user_id: str
    full_name: str
    email: EmailStr
    role: UserRole


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetConfirm(BaseModel):
    token: str = Field(min_length=32, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, value: str) -> str:
        if not re.search(r"[A-Z]", value) or not re.search(r"[a-z]", value) or not re.search(r"\d", value) or not re.search(r"[^A-Za-z0-9]", value):
            raise ValueError("Password must contain uppercase, lowercase, number, and special character")
        return value


class EmailVerificationConfirm(BaseModel):
    token: str = Field(min_length=32, max_length=256)


class AuthMessageResponse(BaseModel):
    message: str
