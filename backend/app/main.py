
import logging
import os
import re
import threading
import time
import uuid

from fastapi import FastAPI, Depends, Header, HTTPException, Query, Request, Response, status
from sqlalchemy import select, text
from sqlalchemy.orm import Session
from fastapi.middleware.cors import CORSMiddleware

from app.client_projects import router as client_projects_router
from app.client_submissions import router as client_submissions_router
from app.clarifications import router as clarifications_router
from app.activity import router as activity_router
from app.database import engine, get_db
from app.invitation_acceptance import router as invitation_acceptance_router
from app.core.dependencies import get_current_user
from app.core.authorization import (
    require_client,
    get_authorized_project,
    get_owned_project_for_engineer,
    get_owned_requirement_for_engineer,
    require_requirements_engineer,
)
from app.core.security import create_access_token
from app.models.project_membership import ProjectMembership
from app.models.user import User
from app.schemas.auth import AuthMessageResponse, EmailVerificationConfirm, MeResponse, LoginRequest, LoginResponse, PasswordResetConfirm, PasswordResetRequest, SignupRequest, SignupResponse
from app.schemas.project import ProjectCreate, ProjectResponse, ProjectUpdate
from app.schemas.profile import (
    ChangePasswordRequest,
    PasswordChangeResponse,
    ProfileResponse,
    ProfileUpdateRequest,
)
from app.schemas.notification import (
    NotificationActionResponse,
    NotificationResponse,
    UnreadCountResponse,
)
from app.schemas.invitation import InvitationCreate, InvitationResponse
from app.schemas.member import ProjectMemberResponse
from app.schemas.dashboard import DashboardSummaryResponse
from app.schemas.requirement import (
    RequirementCreate,
    RequirementPriority,
    RequirementResponse,
    RequirementStatus,
    RequirementType,
    RequirementUpdate,
)
from app.services.auth_service import (
    EmailNotVerifiedError,
    InactiveAccountError,
    InvalidAccessTokenError,
    InvalidCredentialsError,
    authenticate_user,
    register_user,
    consume_password_reset,
    create_password_reset_token,
    create_refresh_session,
    revoke_refresh_session,
    rotate_refresh_session,
    revoke_user_refresh_sessions,
)
from app.services.email_service import send_email_verification_email, send_password_reset_email, send_project_invitation_email
from app.services.invitation_service import InvitationDuplicateError, InvitationError, InvitationNotFoundError, create_invitation, get_invitation, list_invitations, resend_invitation, revoke_invitation
from app.services.email_verification_service import (
    EmailVerificationError,
    confirm_verification,
    create_verification_token,
    inspect_verification_token,
)
from app.services.project_service import (
    ProjectNotFoundError,
    create_project as create_project_record,
    delete_project as delete_project_record,
    list_projects,
    list_assigned_projects,
    update_project as update_project_record,
)
from app.services.profile_service import (
    InvalidCurrentPasswordError,
    PasswordReuseError,
    change_password,
    update_profile,
)
from app.services.notification_service import (
    NotificationNotFoundError,
    delete_notification,
    get_owned_notification,
    get_unread_count,
    list_notifications,
    mark_all_notifications_read,
    mark_notification_read,
)
from app.services.dashboard_service import get_dashboard_summary
from app.services.requirement_service import (
    RequirementCodeConflictError,
    RequirementNotFoundError,
    create_requirement,
    delete_requirement,
    get_owned_requirement,
    list_requirements,
    update_requirement,
)


logger = logging.getLogger(__name__)
_rate_limit_lock = threading.Lock()
_rate_limit_buckets: dict[str, list[float]] = {}


def _allowed_origins() -> list[str]:
    configured_origins = os.getenv("ALLOWED_ORIGINS")
    if not configured_origins:
        return [
            "http://localhost:3000",
            "http://127.0.0.1:3000",
        ]

    return [origin.strip() for origin in configured_origins.split(",") if origin.strip()]


def _cookie_secure() -> bool:
    return os.getenv("COOKIE_SECURE", "false").lower() == "true"


def _refresh_cookie_name(tab_id: str | None) -> str:
    if tab_id and re.fullmatch(r"[A-Za-z0-9_-]{1,100}", tab_id):
        return f"arves_refresh_{tab_id}"
    return "arves_refresh"


def _validate_cookie_origin(origin: str | None) -> None:
    if origin and origin not in _allowed_origins():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Request origin is not allowed")


def _rate_limit(key: str, limit: int, window_seconds: int) -> bool:
    now = time.monotonic()
    cutoff = now - window_seconds
    with _rate_limit_lock:
        attempts = [timestamp for timestamp in _rate_limit_buckets.get(key, []) if timestamp > cutoff]
        if len(attempts) >= limit:
            _rate_limit_buckets[key] = attempts
            return False
        attempts.append(now)
        _rate_limit_buckets[key] = attempts
        if len(_rate_limit_buckets) > 4096:
            _rate_limit_buckets.clear()
        return True


def _client_key(request: Request) -> str:
    return request.client.host if request.client else "unknown"


app = FastAPI(
    title="ARVES API",
    description="AI-Assisted Software Generation and Validation System",
    version="1.0.0"
)

app.include_router(invitation_acceptance_router)
app.include_router(client_projects_router)
app.include_router(client_submissions_router)
app.include_router(clarifications_router)
app.include_router(activity_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {"message": "Welcome to ARVES API"}


@app.get("/health")
def health():
    return {"status": "healthy"}


@app.get("/health/database")
def database_health():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))

        return {
            "status": "connected",
            "database": "PostgreSQL"
        }

    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection failed"
        )


@app.post(
    "/api/auth/signup",
    response_model=SignupResponse,
    status_code=status.HTTP_201_CREATED
)
def signup(
    signup_data: SignupRequest,
    db: Session = Depends(get_db)
):
    try:
        user, verification_token, expires_minutes = register_user(db, signup_data)
        try:
            delivered = send_email_verification_email(user.email, verification_token, expires_minutes)
        except Exception:
            logger.exception("Email verification delivery failed")
            delivered = False
        if not delivered:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Account created, but the verification email could not be delivered. Please use resend verification.",
            )

        return SignupResponse(
            message="Account created successfully. Check your email to verify your address.",
            user_id=str(user.id),
            full_name=user.full_name,
            email=user.email,
            role=user.role,
            verification_required=True,
        )

    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error)
        )

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Account creation failed"
        )


@app.post(
    "/api/auth/login",
    response_model=LoginResponse,
    status_code=status.HTTP_200_OK
)
def login(
    login_data: LoginRequest,
    response: Response,
    request: Request,
    tab_id: str | None = Header(default=None, alias="X-Arves-Tab-Id"),
    db: Session = Depends(get_db)
):
    if not _rate_limit(f"login:{_client_key(request)}:{str(login_data.email).lower()}", 10, 300):
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Too many authentication attempts")
    try:
        user, access_token = authenticate_user(db, login_data)
        refresh_token, max_age = create_refresh_session(db, user, login_data.remember_me)
        response.set_cookie(_refresh_cookie_name(tab_id), refresh_token, httponly=True, secure=_cookie_secure(), samesite="lax", max_age=max_age if login_data.remember_me else None, path="/api/auth")

        return LoginResponse(
            access_token=access_token,
            token_type="bearer",
            user_id=str(user.id),
            full_name=user.full_name,
            email=user.email,
            role=user.role
        )

    except InvalidCredentialsError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    except InactiveAccountError:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is inactive"
        )

    except EmailNotVerifiedError:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please verify your email address before signing in",
        ) from None

    except RuntimeError as error:
        logger.error("Authentication configuration error: %s", error)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Login failed"
        )

    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Login failed"
        )


@app.post("/api/auth/refresh", response_model=LoginResponse, status_code=status.HTTP_200_OK)
def refresh_session(response: Response, request: Request, origin: str | None = Header(default=None), tab_id: str | None = Header(default=None, alias="X-Arves-Tab-Id"), db: Session = Depends(get_db)):
    _validate_cookie_origin(origin)
    if not _rate_limit(f"refresh:{_client_key(request)}", 30, 60):
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Too many authentication attempts")
    refresh_token = request.cookies.get(_refresh_cookie_name(tab_id))
    if not refresh_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")
    try:
        user, new_token, max_age, remember_me = rotate_refresh_session(db, refresh_token)
        response.set_cookie(_refresh_cookie_name(tab_id), new_token, httponly=True, secure=_cookie_secure(), samesite="lax", max_age=max_age if remember_me else None, path="/api/auth")
        return LoginResponse(access_token=create_access_token(str(user.id)), token_type="bearer", user_id=str(user.id), full_name=user.full_name, email=user.email, role=user.role)
    except (InvalidAccessTokenError, InactiveAccountError):
        response.delete_cookie(_refresh_cookie_name(tab_id), path="/api/auth")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required") from None


@app.post("/api/auth/logout", response_model=AuthMessageResponse, status_code=status.HTTP_200_OK)
def logout(response: Response, request: Request, origin: str | None = Header(default=None), tab_id: str | None = Header(default=None, alias="X-Arves-Tab-Id"), db: Session = Depends(get_db)):
    _validate_cookie_origin(origin)
    refresh_token = request.cookies.get(_refresh_cookie_name(tab_id))
    revoke_refresh_session(db, refresh_token)
    response.delete_cookie(_refresh_cookie_name(tab_id), path="/api/auth")
    return AuthMessageResponse(message="Logged out successfully")


@app.post("/api/auth/forgot-password", response_model=AuthMessageResponse, status_code=status.HTTP_200_OK)
def forgot_password(request_data: PasswordResetRequest, request: Request, db: Session = Depends(get_db)):
    allowed = _rate_limit(f"forgot:{_client_key(request)}:{str(request_data.email).lower()}", 5, 900)
    user = db.scalar(select(User).where(User.email == str(request_data.email).lower()))
    if allowed and user and user.is_active:
        try:
            token, expires_minutes = create_password_reset_token(db, user)
            send_password_reset_email(user.email, token, expires_minutes)
        except Exception:
            logger.exception("Password reset delivery failed")
    return AuthMessageResponse(message="If an account exists for this email address, password reset instructions will be sent.")


@app.post("/api/auth/reset-password", response_model=AuthMessageResponse, status_code=status.HTTP_200_OK)
def reset_password(request_data: PasswordResetConfirm, request: Request, db: Session = Depends(get_db)):
    if not _rate_limit(f"reset:{_client_key(request)}", 10, 900):
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Too many password reset attempts")
    try:
        consume_password_reset(db, request_data.token, request_data.new_password)
    except InvalidAccessTokenError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired password reset link") from None
    return AuthMessageResponse(message="Password reset successfully. Please sign in with your new password.")


@app.get("/api/auth/verify-email", response_model=AuthMessageResponse, status_code=status.HTTP_200_OK)
def inspect_email_verification(token: str = Query(..., min_length=32, max_length=256), db: Session = Depends(get_db)):
    try:
        inspect_verification_token(db, token)
    except EmailVerificationError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired email verification link") from None
    return AuthMessageResponse(message="Email verification is ready. Confirm to activate your account.")


@app.post("/api/auth/verify-email/confirm", response_model=AuthMessageResponse, status_code=status.HTTP_200_OK)
def confirm_email_verification(request_data: EmailVerificationConfirm, db: Session = Depends(get_db)):
    try:
        user = confirm_verification(db, request_data.token)
    except EmailVerificationError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired email verification link") from None
    if user.email_verification_status == "verified":
        return AuthMessageResponse(message="Email verified successfully. You can now sign in.")
    return AuthMessageResponse(message="Email verified successfully. You can now sign in.")


@app.post("/api/auth/resend-verification", response_model=AuthMessageResponse, status_code=status.HTTP_200_OK)
def resend_email_verification(request_data: PasswordResetRequest, request: Request, db: Session = Depends(get_db)):
    if not _rate_limit(f"verify-resend:{_client_key(request)}:{str(request_data.email).lower()}", 3, 900):
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Too many verification email requests")
    user = db.scalar(select(User).where(User.email == str(request_data.email).lower()))
    if user and user.is_active and user.email_verification_status == "pending":
        token, expires_minutes = create_verification_token(db, user)
        db.commit()
        try:
            send_email_verification_email(user.email, token, expires_minutes)
        except Exception:
            logger.exception("Verification resend delivery failed")
    return AuthMessageResponse(message="If the account requires verification, a new email will be sent.")


@app.get(
    "/api/auth/me",
    response_model=MeResponse,
    status_code=status.HTTP_200_OK
)
def me(
    current_user: User = Depends(get_current_user),
):
    return MeResponse(
        user_id=str(current_user.id),
        full_name=current_user.full_name,
        email=current_user.email,
        role=current_user.role,
    )


@app.get(
    "/api/profile/me",
    response_model=ProfileResponse,
    status_code=status.HTTP_200_OK
)
def get_profile(current_user: User = Depends(get_current_user)):
    return ProfileResponse(
        user_id=current_user.id,
        full_name=current_user.full_name,
        email=current_user.email,
        role=current_user.role,
        is_active=current_user.is_active,
        created_at=current_user.created_at
        ,email_verification_status=current_user.email_verification_status
    )


@app.put(
    "/api/profile/me",
    response_model=ProfileResponse,
    status_code=status.HTTP_200_OK
)
def edit_profile(
    profile_data: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    try:
        user = update_profile(db, current_user, profile_data)
        return ProfileResponse(
            user_id=user.id,
            full_name=user.full_name,
            email=user.email,
            role=user.role,
            is_active=user.is_active,
            created_at=user.created_at
            ,email_verification_status=user.email_verification_status
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Profile update failed"
        ) from None


@app.put(
    "/api/profile/me/password",
    response_model=PasswordChangeResponse,
    status_code=status.HTTP_200_OK
)
def edit_password(
    password_data: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    try:
        change_password(db, current_user, password_data)
        revoke_user_refresh_sessions(db, current_user)
        return PasswordChangeResponse(message="Password changed successfully")
    except InvalidCurrentPasswordError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect"
        ) from None
    except PasswordReuseError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from the current password"
        ) from None
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Password change failed"
        ) from None


@app.post(
    "/api/projects/",
    response_model=ProjectResponse,
    status_code=status.HTTP_201_CREATED
)
def create_project_endpoint(
    project_data: ProjectCreate,
    current_user: User = Depends(require_requirements_engineer),
    db: Session = Depends(get_db)
):
    try:
        return create_project_record(db, current_user.id, project_data)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Project creation failed"
        ) from None


@app.get(
    "/api/projects/",
    response_model=list[ProjectResponse],
    status_code=status.HTTP_200_OK
)
def get_projects(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    try:
        if current_user.role == "CLIENT":
            return list_assigned_projects(db, current_user.id)
        return list_projects(db, current_user.id)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Projects could not be loaded"
        ) from None


@app.get(
    "/api/projects/{project_id}",
    response_model=ProjectResponse,
    status_code=status.HTTP_200_OK
)
def get_project(
    project_id: uuid.UUID,
    project: object = Depends(get_authorized_project),
):
    return project


@app.get(
    "/api/projects/{project_id}/members",
    response_model=list[ProjectMemberResponse],
    status_code=status.HTTP_200_OK,
)
def get_project_members(
    project_id: uuid.UUID,
    project=Depends(get_owned_project_for_engineer),
    db: Session = Depends(get_db),
):
    members = [
        ProjectMemberResponse(
            user_id=project.owner.id,
            full_name=project.owner.full_name,
            email=project.owner.email,
            role=project.owner.role,
            is_owner=True,
            is_active=project.owner.is_active,
            joined_at=project.created_at,
        )
    ]
    rows = db.execute(
        select(User, ProjectMembership.created_at, ProjectMembership.membership_role)
        .join(ProjectMembership, ProjectMembership.user_id == User.id)
        .where(
            ProjectMembership.project_id == project.id,
            ProjectMembership.is_active.is_(True),
        )
    ).all()
    for user, joined_at, membership_role in rows:
        members.append(
            ProjectMemberResponse(
                user_id=user.id,
                full_name=user.full_name,
                email=user.email,
                role=membership_role,
                is_owner=False,
                is_active=user.is_active,
                joined_at=joined_at,
            )
        )
    return members


@app.put(
    "/api/projects/{project_id}",
    response_model=ProjectResponse,
    status_code=status.HTTP_200_OK
)
def update_project_endpoint(
    project_id: uuid.UUID,
    project_data: ProjectUpdate,
    current_user: User = Depends(require_requirements_engineer),
    db: Session = Depends(get_db),
    project = Depends(get_owned_project_for_engineer),
):
    try:
        return update_project_record(db, project, project_data)
    except ProjectNotFoundError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        ) from None
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Project update failed"
        ) from None


@app.delete(
    "/api/projects/{project_id}",
    status_code=status.HTTP_204_NO_CONTENT
)
def delete_project_endpoint(
    project_id: uuid.UUID,
    current_user: User = Depends(require_requirements_engineer),
    db: Session = Depends(get_db),
    project = Depends(get_owned_project_for_engineer),
):
    try:
        delete_project_record(db, project)
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    except ProjectNotFoundError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        ) from None
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Project deletion failed"
        ) from None


@app.post("/api/projects/{project_id}/invitations", response_model=InvitationResponse, status_code=status.HTTP_201_CREATED)
def create_project_invitation_endpoint(project_id: uuid.UUID, invitation_data: InvitationCreate, current_user: User = Depends(require_requirements_engineer), project: object = Depends(get_owned_project_for_engineer), db: Session = Depends(get_db)):
    try:
        invitation, raw_token, expires_minutes = create_invitation(db, project, current_user, str(invitation_data.recipient_email))
        try:
            delivered = send_project_invitation_email(invitation.recipient_email, raw_token, max(1, expires_minutes // 60), current_user.full_name, project.name)
            invitation.delivery_status = "accepted" if delivered else "failed"
        except Exception as error:
            invitation.delivery_status = "failed"; invitation.delivery_error = str(error)[:500]
        db.commit(); db.refresh(invitation)
        return invitation
    except InvitationDuplicateError as error:
        db.rollback(); raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(error)) from None
    except InvitationError as error:
        db.rollback(); raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error)) from None
    except Exception:
        db.rollback(); raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Invitation creation failed") from None


@app.get("/api/projects/{project_id}/invitations", response_model=list[InvitationResponse], status_code=status.HTTP_200_OK)
def list_project_invitations_endpoint(project_id: uuid.UUID, project: object = Depends(get_owned_project_for_engineer), db: Session = Depends(get_db)):
    return list_invitations(db, project.id)


@app.post("/api/projects/{project_id}/invitations/{invitation_id}/resend", response_model=InvitationResponse, status_code=status.HTTP_200_OK)
def resend_project_invitation_endpoint(project_id: uuid.UUID, invitation_id: uuid.UUID, project: object = Depends(get_owned_project_for_engineer), db: Session = Depends(get_db)):
    try:
        invitation = get_invitation(db, project.id, invitation_id); raw_token, expires_minutes = resend_invitation(db, invitation)
        try:
            delivered = send_project_invitation_email(invitation.recipient_email, raw_token, max(1, expires_minutes // 60), invitation.inviter.full_name, project.name)
            invitation.delivery_status = "accepted" if delivered else "failed"
        except Exception as error:
            invitation.delivery_status = "failed"; invitation.delivery_error = str(error)[:500]
        db.commit(); db.refresh(invitation); return invitation
    except InvitationNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation not found") from None
    except InvitationError as error:
        db.rollback(); raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS if "wait" in str(error).lower() else status.HTTP_400_BAD_REQUEST, detail=str(error)) from None


@app.post("/api/projects/{project_id}/invitations/{invitation_id}/revoke", response_model=InvitationResponse, status_code=status.HTTP_200_OK)
def revoke_project_invitation_endpoint(project_id: uuid.UUID, invitation_id: uuid.UUID, project: object = Depends(get_owned_project_for_engineer), db: Session = Depends(get_db)):
    try:
        invitation = get_invitation(db, project.id, invitation_id); revoke_invitation(db, invitation); db.commit(); db.refresh(invitation); return invitation
    except InvitationNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation not found") from None


@app.get(
    "/api/notifications/",
    response_model=list[NotificationResponse],
    status_code=status.HTTP_200_OK
)
def get_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    try:
        return list_notifications(db, current_user.id)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Notifications could not be loaded"
        ) from None


@app.get(
    "/api/notifications/unread-count",
    response_model=UnreadCountResponse,
    status_code=status.HTTP_200_OK
)
def get_notifications_unread_count(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    try:
        return UnreadCountResponse(
            unread_count=get_unread_count(db, current_user.id)
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unread notification count could not be loaded"
        ) from None


@app.patch(
    "/api/notifications/read-all",
    response_model=NotificationActionResponse,
    status_code=status.HTTP_200_OK
)
def mark_all_notifications_as_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    try:
        updated_count = mark_all_notifications_read(db, current_user.id)
        return NotificationActionResponse(
            message="Notifications marked as read",
            updated_count=updated_count
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Notifications could not be updated"
        ) from None


@app.patch(
    "/api/notifications/{notification_id}/read",
    response_model=NotificationResponse,
    status_code=status.HTTP_200_OK
)
def mark_notification_as_read(
    notification_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    try:
        notification = get_owned_notification(
            db,
            notification_id,
            current_user.id
        )
        return mark_notification_read(notification, db)
    except NotificationNotFoundError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found"
        ) from None
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Notification could not be updated"
        ) from None


@app.delete(
    "/api/notifications/{notification_id}",
    status_code=status.HTTP_204_NO_CONTENT
)
def remove_notification(
    notification_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    try:
        notification = get_owned_notification(
            db,
            notification_id,
            current_user.id
        )
        delete_notification(notification, db)
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    except NotificationNotFoundError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found"
        ) from None
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Notification could not be deleted"
        ) from None


@app.get(
    "/api/dashboard/summary",
    response_model=DashboardSummaryResponse,
    status_code=status.HTTP_200_OK
)
def dashboard_summary(
    current_user: User = Depends(require_requirements_engineer),
    db: Session = Depends(get_db)
):
    try:
        return get_dashboard_summary(db, current_user.id)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Dashboard summary could not be loaded"
        ) from None


@app.post(
    "/api/projects/{project_id}/requirements/",
    response_model=RequirementResponse,
    status_code=status.HTTP_201_CREATED
)
def create_project_requirement(
    project_id: uuid.UUID,
    requirement_data: RequirementCreate,
    current_user: User = Depends(require_requirements_engineer),
    db: Session = Depends(get_db),
    project = Depends(get_owned_project_for_engineer),
):
    try:
        return create_requirement(
            db,
            project_id,
            current_user.id,
            requirement_data
        )
    except RequirementNotFoundError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        ) from None
    except RequirementCodeConflictError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error)
        ) from None
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Requirement creation failed"
        ) from None


@app.get(
    "/api/projects/{project_id}/requirements/",
    response_model=list[RequirementResponse],
    status_code=status.HTTP_200_OK
)
def get_project_requirements(
    project_id: uuid.UUID,
    requirement_type: RequirementType | None = Query(default=None),
    priority: RequirementPriority | None = Query(default=None),
    requirement_status: RequirementStatus | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
    current_user: User = Depends(require_requirements_engineer),
    db: Session = Depends(get_db),
    project = Depends(get_owned_project_for_engineer),
):
    try:
        return list_requirements(
            db,
            project_id,
            current_user.id,
            requirement_type=requirement_type,
            priority=priority,
            status=requirement_status,
            offset=(page - 1) * page_size,
            limit=page_size
        )
    except RequirementNotFoundError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found"
        ) from None
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Requirements could not be loaded"
        ) from None


@app.get(
    "/api/requirements/{requirement_id}",
    response_model=RequirementResponse,
    status_code=status.HTTP_200_OK
)
def get_requirement(
    requirement_id: uuid.UUID,
    current_user: User = Depends(require_requirements_engineer),
    db: Session = Depends(get_db),
    requirement = Depends(get_owned_requirement_for_engineer),
):
    try:
        return get_owned_requirement(db, requirement_id, current_user.id)
    except RequirementNotFoundError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Requirement not found"
        ) from None
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Requirement could not be loaded"
        ) from None


@app.put(
    "/api/requirements/{requirement_id}",
    response_model=RequirementResponse,
    status_code=status.HTTP_200_OK
)
def edit_requirement(
    requirement_id: uuid.UUID,
    requirement_data: RequirementUpdate,
    current_user: User = Depends(require_requirements_engineer),
    db: Session = Depends(get_db),
    requirement = Depends(get_owned_requirement_for_engineer),
):
    try:
        return update_requirement(
            db,
            requirement_id,
            current_user.id,
            requirement_data
        )
    except RequirementNotFoundError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Requirement not found"
        ) from None
    except RequirementCodeConflictError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error)
        ) from None
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Requirement update failed"
        ) from None


@app.delete(
    "/api/requirements/{requirement_id}",
    status_code=status.HTTP_204_NO_CONTENT
)
def remove_requirement(
    requirement_id: uuid.UUID,
    current_user: User = Depends(require_requirements_engineer),
    db: Session = Depends(get_db),
    requirement = Depends(get_owned_requirement_for_engineer),
):
    try:
        delete_requirement(db, requirement_id, current_user.id)
        return Response(status_code=status.HTTP_204_NO_CONTENT)
    except RequirementNotFoundError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Requirement not found"
        ) from None
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Requirement deletion failed"
        ) from None


@app.get("/api/client/workspace", response_model=MeResponse)
def client_workspace(current_user: User = Depends(require_client)):
    return me(current_user)
