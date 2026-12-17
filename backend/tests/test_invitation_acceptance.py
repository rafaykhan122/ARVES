"""Recipient API integration, executed only by the isolated runner."""
import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.models.project_invitation import ProjectInvitation
from app.models.project_membership import ProjectMembership
from app.models.user import User
from tests.test_invitation_regressions import InvitationRegressionTests as _Suite
from tests.verification_mime_parser import extract_verification_token

# Use the existing HTTP fixtures without collecting their unittest cases again.
request_api = _Suite._request
password = _Suite.password
del _Suite

@pytest.fixture
def owner():
    url = os.getenv("ARVES_TEST_DATABASE_URL")
    if not url or not os.getenv("ARVES_TEST_API_URL"):
        pytest.skip("isolated runner required")
    engine = create_engine(url)
    assert engine.url.database.startswith("arves_test_")
    email = f"owner-{uuid.uuid4().hex}@example.com"
    assert request_api("POST", "/api/auth/signup", {"email": email, "password": password, "full_name": "Project Owner"})[0] == 201
    token = extract_verification_token(os.environ["ARVES_SMTP_CAPTURE_FILE"], email)
    assert token is not None
    assert request_api("POST", "/api/auth/verify-email/confirm", {"token": token})[0] == 200
    status, login = request_api("POST", "/api/auth/login", {"email": email, "password": password})
    assert status == 200
    auth = login["access_token"]
    try:
        yield engine, auth
    finally:
        engine.dispose()

def invite(auth, email):
    status, project = request_api("POST", "/api/projects/", {"name": "Acceptance fixture", "status": "active"}, auth)
    assert status == 201
    route = f"/api/projects/{project['id']}/invitations"
    status, row = request_api("POST", route, {"recipient_email": email}, auth)
    assert status == 201
    token = extract_verification_token(os.environ["ARVES_SMTP_CAPTURE_FILE"], email, "invitation")
    assert token is not None
    return project["id"], row["id"], {"token": token}

def test_registration_atomic_replay_and_existing_client(owner):
    engine, auth = owner
    email = f"client-{uuid.uuid4().hex}@example.com"
    project, invitation_id, proof = invite(auth, email)
    status, info = request_api("POST", "/api/invitations/inspect", proof)
    assert status == 200 and set(info) == {"project_id", "project_name", "recipient_email", "expires_at", "role"}
    assert info["recipient_email"] == email and info["role"] == "CLIENT"
    registration = dict(proof, full_name="Invited Client", password=password)
    for key in ("role", "email", "project_id"):
        assert request_api("POST", "/api/invitations/register", dict(registration, **{key: "override"}))[0] == 422
    assert request_api("POST", "/api/invitations/accept", proof)[0] == 401
    assert request_api("POST", "/api/invitations/accept", proof, auth)[0] == 403
    with Session(engine) as db:
        assert db.scalar(select(User.id).where(User.email == email)) is None
        assert db.get(ProjectInvitation, uuid.UUID(invitation_id)).status == "pending"
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: request_api("POST", "/api/invitations/register", registration)[0], range(2)))
    assert sorted(results) == [201, 410]
    assert request_api("POST", "/api/invitations/inspect", proof)[0] == 410
    with Session(engine) as db:
        user = db.scalar(select(User).where(User.email == email))
        assert user.role == "CLIENT" and user.email_verification_status == "verified"
        row = db.get(ProjectInvitation, uuid.UUID(invitation_id))
        membership = db.scalars(select(ProjectMembership).where(ProjectMembership.user_id == user.id)).one()
        assert row.accepted_at == membership.created_at and membership.project_id == uuid.UUID(project)
    status, login = request_api("POST", "/api/auth/login", {"email": email, "password": password})
    assert status == 200
    client = login["access_token"]
    assert request_api("GET", "/api/dashboard/summary", token=client)[0] == 403
    second, _, next_proof = invite(auth, email)
    assert request_api("GET", f"/api/projects/{second}", token=client)[0] == 404
    assert request_api("POST", "/api/invitations/register", dict(registration, **next_proof))[0] == 409
    assert request_api("POST", "/api/invitations/accept", next_proof, client)[0] == 200
    assert request_api("GET", f"/api/projects/{second}", token=client)[0] == 200
    assert request_api("POST", "/api/invitations/accept", next_proof, client)[0] == 410
    with Session(engine) as db:
        member = db.scalars(select(ProjectMembership).where(ProjectMembership.project_id == uuid.UUID(second))).one()
        member.is_active = False
        member_id = member.id
        db.commit()
    invitation_route = f"/api/projects/{second}/invitations"
    assert request_api("POST", invitation_route, {"recipient_email": email}, auth)[0] == 201
    reissued = extract_verification_token(os.environ["ARVES_SMTP_CAPTURE_FILE"], email, "invitation")
    assert reissued is not None
    assert request_api("POST", "/api/invitations/accept", {"token": reissued}, client)[0] == 200
    with Session(engine) as db:
        member = db.scalars(select(ProjectMembership).where(ProjectMembership.project_id == uuid.UUID(second))).one()
        assert member.is_active and member.id == member_id
    _, _, other = invite(auth, f"other-{uuid.uuid4().hex}@example.com")
    assert request_api("POST", "/api/invitations/accept", other, client)[0] == 403

def test_unavailable_links_do_not_activate(owner):
    engine, auth = owner
    email = f"expired-{uuid.uuid4().hex}@example.com"
    project, invitation_id, proof = invite(auth, email)
    with Session(engine) as db:
        row = db.get(ProjectInvitation, uuid.UUID(invitation_id))
        row.expires_at = row.last_sent_at = datetime.now(timezone.utc) - timedelta(hours=2)
        db.commit()
    route = f"/api/projects/{project}/invitations/{invitation_id}"
    assert request_api("POST", "/api/invitations/register", dict(proof, full_name="Client Fixture", password=password))[0] == 410
    assert request_api("POST", route + "/resend", token=auth)[0] == 200
    assert request_api("POST", "/api/invitations/inspect", proof)[0] == 410
    fresh = extract_verification_token(os.environ["ARVES_SMTP_CAPTURE_FILE"], email, "invitation")
    assert fresh is not None
    assert request_api("POST", route + "/revoke", token=auth)[0] == 200
    for token in (fresh, "invalid"):
        assert request_api("POST", "/api/invitations/inspect", {"token": token})[0] == 410
    deleted_project, _, deleted_proof = invite(auth, email)
    assert request_api("DELETE", f"/api/projects/{deleted_project}", token=auth)[0] in (200, 204)
    assert request_api("POST", "/api/invitations/inspect", deleted_proof)[0] == 410
    with Session(engine) as db:
        assert db.scalar(select(User.id).where(User.email == email)) is None
