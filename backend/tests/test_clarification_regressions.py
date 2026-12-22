"""Opt-in B3 clarification lifecycle and authorization coverage."""

import json
import os
import time
import unittest
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.clarification import ClarificationEvent
from app.models.client_submission_review_event import ClientSubmissionReviewEvent
from app.models.project_membership import ProjectMembership
from app.models.user import CLIENT, User


API_URL = os.getenv("ARVES_TEST_API_URL")
DATABASE_URL = os.getenv("ARVES_TEST_DATABASE_URL")


@unittest.skipUnless(API_URL and DATABASE_URL, "isolated API and database are required")
class ClarificationRegressionTests(unittest.TestCase):
    password = "ArvesClarification!2026"

    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine(DATABASE_URL, pool_pre_ping=True)
        suffix = f"{int(time.time())}-{uuid.uuid4().hex[:8]}"
        cls.engineer_email = f"clarification-engineer-{suffix}@example.com"
        cls.client_email = f"clarification-client-{suffix}@example.com"
        cls.other_client_email = f"clarification-other-{suffix}@example.com"
        cls.engineer_token = cls._signup_and_login(cls.engineer_email, "Clarification Engineer")
        cls.client_id = cls._create_client(cls.client_email, "Clarification Client")
        cls.other_client_token = cls._create_client_and_login(cls.other_client_email, "Other Client")
        cls.client_token = cls._login(cls.client_email)

    def setUp(self):
        status, body = self._request("POST", "/api/projects/", {"name": f"Clarification fixture {uuid.uuid4().hex[:6]}", "status": "active"}, self.engineer_token)
        self.assertEqual(status, 201, body); self.project_id = body["id"]
        with Session(self.engine) as db:
            db.add(ProjectMembership(project_id=uuid.UUID(self.project_id), user_id=self.client_id, membership_role=CLIENT, is_active=True)); db.commit()
        self.submission_id = self._prepare_submission()

    def tearDown(self):
        self._request("DELETE", f"/api/projects/{self.project_id}", token=self.engineer_token)

    @classmethod
    def tearDownClass(cls):
        with Session(cls.engine) as db:
            for email in (cls.engineer_email, cls.client_email, cls.other_client_email):
                user = db.scalar(select(User).where(User.email == email))
                if user: db.delete(user)
            db.commit()
        cls.engine.dispose()

    @classmethod
    def _request(cls, method, path, body=None, token=None):
        headers = {"Content-Type": "application/json"}
        if token: headers["Authorization"] = f"Bearer {token}"
        request = urllib.request.Request(f"{API_URL.rstrip('/')}{path}", data=None if body is None else json.dumps(body).encode(), headers=headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=10) as response: return response.status, json.loads(response.read().decode() or "{}")
        except urllib.error.HTTPError as error: return error.code, json.loads(error.read().decode() or "{}")

    @classmethod
    def _signup_and_login(cls, email, name):
        status, body = cls._request("POST", "/api/auth/signup", {"full_name": name, "email": email, "password": cls.password})
        if status not in (201, 409): raise AssertionError(body)
        with Session(cls.engine) as db: db.query(User).filter(User.email == email).update({"email_verification_status": "verified"}); db.commit()
        return cls._login(email)

    @classmethod
    def _create_client(cls, email, name):
        with Session(cls.engine) as db:
            user = User(full_name=name, email=email, password_hash=hash_password(cls.password), role=CLIENT, is_active=True, email_verification_status="legacy"); db.add(user); db.commit(); db.refresh(user); return user.id

    @classmethod
    def _create_client_and_login(cls, email, name):
        cls._create_client(email, name); return cls._login(email)

    @classmethod
    def _login(cls, email):
        status, body = cls._request("POST", "/api/auth/login", {"email": email, "password": cls.password})
        if status != 200: raise AssertionError(body)
        return body["access_token"]

    def _prepare_submission(self):
        status, draft = self._request("POST", f"/api/projects/{self.project_id}/client-submissions/", token=self.client_token); self.assertEqual(status, 201)
        fields = {"business_problem": "Clarification problem", "project_objectives": "Clarification objective", "target_users": "Operators", "expected_features": "Review loop"}
        self.assertEqual(self._request("PATCH", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}", fields, self.client_token)[0], 200)
        self.assertEqual(self._request("POST", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}/submit", token=self.client_token)[0], 200)
        return draft["id"]

    def test_question_response_resolve_reopen_and_history(self):
        status, clarification = self._request("POST", f"/api/projects/{self.project_id}/client-submissions/{self.submission_id}/clarifications/", {"question": "Which users need the reporting view?", "field_reference": "target_users"}, self.engineer_token)
        self.assertEqual(status, 201); clarification_id = clarification["id"]
        self.assertEqual(self._request("GET", f"/api/projects/{self.project_id}/clarifications/?submission_id={self.submission_id}", token=self.client_token)[0], 200)
        status, answered = self._request("POST", f"/api/projects/{self.project_id}/clarifications/{clarification_id}/responses", {"response_text": "Operations managers and project owners."}, self.client_token)
        self.assertEqual(status, 200); self.assertEqual(answered["status"], "ANSWERED"); self.assertEqual(len(answered["responses"]), 1)
        status, resolved = self._request("PATCH", f"/api/projects/{self.project_id}/clarifications/{clarification_id}/resolve", token=self.engineer_token)
        self.assertEqual(status, 200); self.assertEqual(resolved["status"], "RESOLVED")
        status, reopened = self._request("POST", f"/api/projects/{self.project_id}/clarifications/{clarification_id}/reopen", {"reason": "Please clarify the reporting frequency."}, self.engineer_token)
        self.assertEqual(status, 200); self.assertEqual(reopened["status"], "OPEN")
        status, answered_again = self._request("POST", f"/api/projects/{self.project_id}/clarifications/{clarification_id}/responses", {"response_text": "Weekly reporting is sufficient."}, self.client_token)
        self.assertEqual(status, 200); self.assertEqual(len(answered_again["responses"]), 2); self.assertGreaterEqual(len(answered_again["history"]), 4)
        with Session(self.engine) as db:
            tie_timestamp = datetime(2026, 1, 1, tzinfo=timezone.utc)
            db.query(ClientSubmissionReviewEvent).filter(ClientSubmissionReviewEvent.project_id == uuid.UUID(self.project_id)).update({"created_at": tie_timestamp})
            db.query(ClarificationEvent).filter(ClarificationEvent.project_id == uuid.UUID(self.project_id)).update({"created_at": tie_timestamp})
            db.commit()
        status, engineer_activity = self._request("GET", f"/api/projects/{self.project_id}/activity", token=self.engineer_token)
        self.assertEqual(status, 200); self.assertIn("RESPONSE_SUBMITTED", [item["event_type"] for item in engineer_activity])
        self.assertEqual([(item["created_at"], item["id"]) for item in engineer_activity], sorted((item["created_at"], item["id"]) for item in engineer_activity))
        status, client_activity = self._request("GET", f"/api/projects/{self.project_id}/activity", token=self.client_token)
        self.assertEqual(status, 200); self.assertIn("REOPENED", [item["event_type"] for item in client_activity])
        self.assertEqual([(item["created_at"], item["id"]) for item in client_activity], sorted((item["created_at"], item["id"]) for item in client_activity))
        self.assertIn(self._request("GET", f"/api/projects/{self.project_id}/activity", token=self.other_client_token)[0], (403, 404))

    def test_invalid_transition_and_cross_client_access_are_rejected(self):
        status, clarification = self._request("POST", f"/api/projects/{self.project_id}/client-submissions/{self.submission_id}/clarifications/", {"question": "Please clarify the constraint."}, self.engineer_token)
        self.assertEqual(status, 201); cid = clarification["id"]
        self.assertEqual(self._request("PATCH", f"/api/projects/{self.project_id}/clarifications/{cid}/resolve", token=self.engineer_token)[0], 409)
        unauthorized_status, unauthorized_body = self._request("GET", f"/api/projects/{self.project_id}/clarifications/{cid}", token=self.other_client_token)
        self.assertEqual(unauthorized_status, 404); self.assertEqual(unauthorized_body["detail"], "Clarification not found")
        self.assertIn(self._request("POST", f"/api/projects/{self.project_id}/clarifications/{cid}/responses", {"response_text": "not allowed"}, self.other_client_token)[0], (403, 404))
