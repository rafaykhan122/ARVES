"""Recipient-facing endpoints. A bearer invitation is never a login credential."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.core.security import hash_opaque_token, hash_password
from app.database import get_db
from app.models.project_invitation import ProjectInvitation
from app.models.project_membership import ProjectMembership
from app.models.user import CLIENT, User
from app.schemas.invitation import InvitationToken, InvitedRegistration

class InvitationRoute(APIRoute):
    """Do not echo submitted passwords or bearer values in validation errors."""

    def get_route_handler(self):
        handle = super().get_route_handler()

        async def sanitized(request: Request):
            try:
                return await handle(request)
            except RequestValidationError:
                raise HTTPException(422, "Check the invitation, full name and password requirements.") from None

        return sanitized


router = APIRouter(prefix="/api/invitations", route_class=InvitationRoute)


def pending_invitation(db: Session, token: str, *, lock: bool = False) -> ProjectInvitation:
    query = select(ProjectInvitation).where(ProjectInvitation.token_hash == hash_opaque_token(token))
    invitation = db.scalar(query.with_for_update() if lock else query)
    if (not invitation or invitation.status != "pending" or invitation.revoked_at
            or invitation.accepted_at or invitation.intended_role != CLIENT
            or invitation.expires_at <= datetime.now(timezone.utc) or not invitation.project):
        raise HTTPException(410, "This invitation is unavailable. Ask the project owner for a new invitation.")
    return invitation


@router.post("/inspect")
def inspect_invitation(data: InvitationToken, response: Response, db: Session = Depends(get_db)):
    invitation = pending_invitation(db, data.token)
    response.headers["Cache-Control"] = "no-store"
    return {"project_id": str(invitation.project_id), "project_name": invitation.project.name, "recipient_email": invitation.recipient_email,
            "role": invitation.intended_role, "expires_at": invitation.expires_at}


def activate(db: Session, invitation: ProjectInvitation, user: User):
    try:
        db.flush()
        membership = db.scalar(select(ProjectMembership).where(
            ProjectMembership.project_id == invitation.project_id, ProjectMembership.user_id == user.id
        ).with_for_update())
        now = datetime.now(timezone.utc)
        if invitation.expires_at <= now:
            raise HTTPException(410, "This invitation has expired.")
        if not membership:
            db.add(ProjectMembership(project_id=invitation.project_id, user_id=user.id,
                                     membership_role=CLIENT, created_at=now, updated_at=now))
        elif not membership.is_active:
            membership.is_active = True
            membership.created_at = membership.updated_at = now
        invitation.status = "accepted"
        invitation.accepted_at = now
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Unable to complete registration. Try signing in with the invited account.") from None
    return {"status": "accepted", "project_id": str(invitation.project_id), "project_name": invitation.project.name}


@router.post("/register", status_code=201)
def register_client(data: InvitedRegistration, db: Session = Depends(get_db)):
    invitation = pending_invitation(db, data.token, lock=True)
    if db.scalar(select(User.id).where(User.email == invitation.recipient_email)):
        raise HTTPException(409, "Unable to create this account. Sign in with the invited Client account.")
    user = User(full_name=data.full_name, email=invitation.recipient_email, role=CLIENT,
                password_hash=hash_password(data.password), email_verification_status="verified",
                email_verified_at=datetime.now(timezone.utc))
    db.add(user)
    return activate(db, invitation, user)


@router.post("/accept")
def accept_existing(data: InvitationToken, current: User = Depends(get_current_user), db: Session = Depends(get_db)):
    invitation = pending_invitation(db, data.token, lock=True)
    # Re-read under lock so a concurrent profile change cannot change the binding.
    db.refresh(current, with_for_update=True)
    if (current.role != CLIENT or not current.is_active or current.email_verification_status == "pending"
            or current.email.lower() != invitation.recipient_email):
        raise HTTPException(403, "Sign in with the Client account for the invited email address.")
    return activate(db, invitation, current)
