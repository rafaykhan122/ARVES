"""Applicable INV-T coverage against an explicitly isolated runtime."""

import json
import os
import time
import unittest
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from email import policy
from email.parser import BytesParser

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.core.security import hash_password, hash_opaque_token
from app.models.project_invitation import ProjectInvitation
from app.models.project_membership import ProjectMembership
from app.models.project import Project
from app.models.user import REQUIREMENTS_ENGINEER, User


API_URL = os.getenv("ARVES_TEST_API_URL")
DATABASE_URL = os.getenv("ARVES_TEST_DATABASE_URL")
CAPTURE_FILE = os.getenv("ARVES_SMTP_CAPTURE_FILE")


@unittest.skipUnless(API_URL and DATABASE_URL and CAPTURE_FILE, "isolated API, database, and SMTP capture are required")
class InvitationRegressionTests(unittest.TestCase):
    password = "ArvesInvitation!2026"

    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine(DATABASE_URL, pool_pre_ping=True)
        suffix = uuid.uuid4().hex[:10]
        cls.email = f"inv-owner-{suffix}@example.com"
        cls.other_email = f"inv-other-{suffix}@example.com"
        cls.token = cls._signup_login(cls.email, "Invitation Owner")
        cls.other_token = cls._signup_login(cls.other_email, "Other Owner")
        status, project = cls._request("POST", "/api/projects/", {"name": "Invitation Fixture", "status": "active"}, cls.token)
        if status != 201: raise AssertionError(f"project fixture failed: {status}")
        cls.project_id = project["id"]
        status, other_project = cls._request("POST", "/api/projects/", {"name": "Other Invitation Fixture", "status": "active"}, cls.other_token)
        if status != 201: raise AssertionError(f"other project fixture failed: {status}")
        cls.other_project_id = other_project["id"]

    @classmethod
    def tearDownClass(cls):
        try:
            cls._request("DELETE", f"/api/projects/{cls.project_id}", token=cls.token)
            cls._request("DELETE", f"/api/projects/{cls.other_project_id}", token=cls.other_token)
            with Session(cls.engine) as db:
                for email in (cls.email, cls.other_email):
                    user = db.scalar(select(User).where(User.email == email))
                    if user: db.delete(user)
                db.commit()
        finally: cls.engine.dispose()

    @classmethod
    def _request(cls, method, path, body=None, token=None):
        request = urllib.request.Request(f"{API_URL.rstrip('/')}{path}", data=None if body is None else json.dumps(body).encode(), headers={"Content-Type": "application/json", **({"Authorization": f"Bearer {token}"} if token else {})}, method=method)
        try:
            with urllib.request.urlopen(request, timeout=10) as response: return response.status, json.loads(response.read().decode() or "{}")
        except urllib.error.HTTPError as error: return error.code, json.loads(error.read().decode() or "{}")

    @classmethod
    def _signup_login(cls, email, name):
        status, _ = cls._request("POST", "/api/auth/signup", {"full_name": name, "email": email, "password": cls.password})
        if status not in (201, 409): raise AssertionError(status)
        with Session(cls.engine) as db:
            db.query(User).filter(User.email == email).update({"email_verification_status": "verified"})
            db.commit()
        status, body = cls._request("POST", "/api/auth/login", {"email": email, "password": cls.password})
        if status != 200: raise AssertionError(body)
        return body["access_token"]

    @classmethod
    def _create_invitation(cls, email=None):
        email = email or f"client-{uuid.uuid4().hex[:8]}@example.com"
        status, body = cls._request("POST", f"/api/projects/{cls.project_id}/invitations", {"recipient_email": email}, cls.token)
        return status, body, email

    def test_inv_t01_owner_creates_project_invitation(self):
        status, body, _ = self._create_invitation()
        self.assertEqual(status, 201); self.assertEqual(body["project_id"], self.project_id)

    def test_inv_t02_application_email_is_captured(self):
        status, _, email = self._create_invitation()
        self.assertEqual(status, 201)
        for _ in range(20):
            if os.path.exists(CAPTURE_FILE): break
            time.sleep(.1)
        self.assertTrue(os.path.exists(CAPTURE_FILE))
        message = BytesParser(policy=policy.default).parse(open(CAPTURE_FILE, "rb"))
        self.assertIn(email, message.get("To", "")); self.assertIn("Invitation Fixture", message.get("Subject", ""))

    def test_inv_t03_token_is_hashed_and_not_returned(self):
        status, body, email = self._create_invitation()
        self.assertEqual(status, 201); self.assertNotIn("token", json.dumps(body).lower())
        with Session(self.engine) as db:
            invitation = db.scalar(select(ProjectInvitation).where(ProjectInvitation.recipient_email == email))
            self.assertIsNotNone(invitation); self.assertTrue(invitation.token_hash)

    def test_inv_t04_duplicate_active_invitation_is_rejected(self):
        email = f"duplicate-{uuid.uuid4().hex[:8]}@example.com"; self.assertEqual(self._create_invitation(email)[0], 201); self.assertEqual(self._create_invitation(email)[0], 409)

    def test_inv_t05_invalid_recipient_is_rejected(self):
        self.assertEqual(self._request("POST", f"/api/projects/{self.project_id}/invitations", {"recipient_email": "not-an-email"}, self.token)[0], 422)

    def test_inv_t06_cross_project_invitation_is_rejected(self):
        self.assertIn(self._request("POST", f"/api/projects/{self.other_project_id}/invitations", {"recipient_email": f"cross-{uuid.uuid4().hex[:8]}@example.com"}, self.token)[0], (403, 404))

    def test_inv_t07_resend_rotates_persisted_token(self):
        status, body, email = self._create_invitation(); self.assertEqual(status, 201)
        with Session(self.engine) as db: before = db.scalar(select(ProjectInvitation).where(ProjectInvitation.recipient_email == email)).token_hash
        cooldown_status, cooldown_body = self._request("POST", f"/api/projects/{self.project_id}/invitations/{body['id']}/resend", token=self.token)
        self.assertEqual(cooldown_status, 429); self.assertIn("wait", cooldown_body.get("detail", "").lower())
        with Session(self.engine) as db:
            invitation = db.scalar(select(ProjectInvitation).where(ProjectInvitation.id == uuid.UUID(body["id"])))
            invitation.last_sent_at = datetime.now(timezone.utc) - timedelta(minutes=2)
            db.commit()
        try: os.remove(CAPTURE_FILE)
        except FileNotFoundError: pass
        status, response = self._request("POST", f"/api/projects/{self.project_id}/invitations/{body['id']}/resend", token=self.token)
        self.assertEqual(status, 200)
        self.assertEqual(response["delivery_status"], "accepted")
        with Session(self.engine) as db:
            after = db.scalar(select(ProjectInvitation).where(ProjectInvitation.recipient_email == email))
            self.assertNotEqual(before, after.token_hash); self.assertEqual(after.status, "pending")
        for _ in range(20):
            if os.path.exists(CAPTURE_FILE): break
            time.sleep(.1)
        self.assertTrue(os.path.exists(CAPTURE_FILE))

    def test_inv_t08_revoke_updates_lifecycle(self):
        status, body, _ = self._create_invitation(); self.assertEqual(status, 201)
        status, revoked = self._request("POST", f"/api/projects/{self.project_id}/invitations/{body['id']}/revoke", token=self.token)
        self.assertEqual(status, 200); self.assertEqual(revoked["status"], "revoked")

    def test_inv_t09_pending_invitation_does_not_create_membership(self):
        status, _, email = self._create_invitation(); self.assertEqual(status, 201)
        with Session(self.engine) as db:
            user = db.scalar(select(User).where(User.email == email))
            self.assertIsNone(user)
            self.assertEqual(db.scalar(select(ProjectInvitation).where(ProjectInvitation.recipient_email == email)).status, "pending")

    def test_inv_t10_unauthorized_list_is_rejected(self):
        self.assertIn(self._request("GET", f"/api/projects/{self.project_id}/invitations", token=self.other_token)[0], (403, 404))

