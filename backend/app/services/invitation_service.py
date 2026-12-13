import os
import uuid
from datetime import datetime, timedelta, timezone
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.security import create_opaque_token, hash_opaque_token
from app.models.project import Project
from app.models.project_invitation import ProjectInvitation
from app.models.project_membership import ProjectMembership
from app.models.user import CLIENT, REQUIREMENTS_ENGINEER, User


class InvitationError(ValueError): pass
class InvitationDuplicateError(InvitationError): pass
class InvitationNotFoundError(InvitationError): pass


def _minutes() -> int:
    return max(1, int(os.getenv("PROJECT_INVITATION_EXPIRE_MINUTES", "4320")))


def _cooldown() -> int:
    return max(1, int(os.getenv("PROJECT_INVITATION_RESEND_COOLDOWN_SECONDS", "60")))


def create_invitation(db: Session, project: Project, inviter: User, recipient_email: str) -> tuple[ProjectInvitation, str, int]:
    email = recipient_email.strip().lower()
    existing = db.scalar(select(ProjectInvitation).where(ProjectInvitation.project_id == project.id, ProjectInvitation.recipient_email == email, ProjectInvitation.status == "pending"))
    if existing: raise InvitationDuplicateError("An active invitation already exists for this email")
    membership = db.scalar(select(ProjectMembership).join(User, User.id == ProjectMembership.user_id).where(ProjectMembership.project_id == project.id, User.email == email, ProjectMembership.is_active.is_(True)))
    if membership: raise InvitationDuplicateError("This email already has active project access")
    if email == inviter.email.lower(): raise InvitationError("You cannot invite your own account")
    now = datetime.now(timezone.utc)
    raw = create_opaque_token()
    invitation = ProjectInvitation(project_id=project.id, inviter_id=inviter.id, recipient_email=email, intended_role=CLIENT, token_hash=hash_opaque_token(raw), status="pending", delivery_status="pending", created_at=now, expires_at=now + timedelta(minutes=_minutes()), last_sent_at=now)
    db.add(invitation); db.flush()
    return invitation, raw, _minutes()


def list_invitations(db: Session, project_id: uuid.UUID) -> list[ProjectInvitation]:
    return list(db.scalars(select(ProjectInvitation).where(ProjectInvitation.project_id == project_id).order_by(ProjectInvitation.created_at.desc())).all())


def get_invitation(db: Session, project_id: uuid.UUID, invitation_id: uuid.UUID) -> ProjectInvitation:
    invitation = db.scalar(select(ProjectInvitation).where(ProjectInvitation.id == invitation_id, ProjectInvitation.project_id == project_id).with_for_update())
    if not invitation: raise InvitationNotFoundError("Invitation not found")
    return invitation


def resend_invitation(db: Session, invitation: ProjectInvitation) -> tuple[str, int]:
    now = datetime.now(timezone.utc)
    if invitation.status == "revoked": raise InvitationError("Invitation is revoked")
    if invitation.status == "accepted": raise InvitationError("Invitation has already been accepted")
    if invitation.last_sent_at and (now - invitation.last_sent_at).total_seconds() < _cooldown(): raise InvitationError("Please wait before resending this invitation")
    invitation.status = "pending"; invitation.delivery_status = "pending"; invitation.delivery_error = None; invitation.last_sent_at = now; invitation.expires_at = now + timedelta(minutes=_minutes())
    raw = create_opaque_token(); invitation.token_hash = hash_opaque_token(raw)
    return raw, _minutes()


def revoke_invitation(db: Session, invitation: ProjectInvitation) -> None:
    if invitation.status == "pending":
        invitation.status = "revoked"; invitation.revoked_at = datetime.now(timezone.utc)
