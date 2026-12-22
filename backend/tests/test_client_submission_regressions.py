"""Opt-in Client requirements intake authorization and lifecycle coverage."""

import json
import os
import time
import unittest
import urllib.error
import urllib.request
import uuid

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.project_membership import ProjectMembership
from app.models.user import CLIENT, REQUIREMENTS_ENGINEER, User


API_URL = os.getenv("ARVES_TEST_API_URL")
DATABASE_URL = os.getenv("ARVES_TEST_DATABASE_URL")


@unittest.skipUnless(API_URL and DATABASE_URL, "isolated API and database are required")
class ClientSubmissionRegressionTests(unittest.TestCase):
    password = "ArvesIntake!2026"

    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine(DATABASE_URL, pool_pre_ping=True)
        suffix = f"{int(time.time())}-{uuid.uuid4().hex[:8]}"
        cls.engineer_email = f"intake-engineer-{suffix}@example.com"
        cls.other_engineer_email = f"intake-other-engineer-{suffix}@example.com"
        cls.client_email = f"intake-client-{suffix}@example.com"
        cls.unjoined_client_email = f"intake-unjoined-{suffix}@example.com"
        cls.engineer_token = cls._signup_and_login(cls.engineer_email, "Intake Engineer")
        cls.other_engineer_token = cls._signup_and_login(cls.other_engineer_email, "Other Intake Engineer")
        cls.client_id = cls._create_user(cls.client_email, "Intake Client", CLIENT)
        cls.unjoined_client_id = cls._create_user(cls.unjoined_client_email, "Unjoined Client", CLIENT)
        cls.client_token = cls._login(cls.client_email)
        cls.unjoined_client_token = cls._login(cls.unjoined_client_email)

    def setUp(self):
        status, body = self._request("POST", "/api/projects/", {"name": f"Intake fixture {uuid.uuid4().hex[:6]}", "status": "active"}, self.engineer_token)
        self.assertEqual(status, 201, body)
        self.project_id = body["id"]
        with Session(self.engine) as db:
            db.add(ProjectMembership(project_id=uuid.UUID(self.project_id), user_id=self.client_id, membership_role=CLIENT, is_active=True))
            db.commit()

    def tearDown(self):
        self._request("DELETE", f"/api/projects/{self.project_id}", token=self.engineer_token)

    @classmethod
    def tearDownClass(cls):
        with Session(cls.engine) as db:
            for email in (cls.engineer_email, cls.other_engineer_email, cls.client_email, cls.unjoined_client_email):
                user = db.scalar(select(User).where(User.email == email))
                if user:
                    db.delete(user)
            db.commit()
        cls.engine.dispose()

    @classmethod
    def _request(cls, method, path, body=None, token=None):
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        request = urllib.request.Request(f"{API_URL.rstrip('/')}{path}", data=None if body is None else json.dumps(body).encode(), headers=headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=10) as response:
                return response.status, json.loads(response.read().decode() or "{}")
        except urllib.error.HTTPError as error:
            return error.code, json.loads(error.read().decode() or "{}")

    @classmethod
    def _create_user(cls, email, name, role):
        with Session(cls.engine) as db:
            user = User(full_name=name, email=email, password_hash=hash_password(cls.password), role=role, is_active=True, email_verification_status="legacy")
            db.add(user); db.commit(); db.refresh(user)
            return user.id

    @classmethod
    def _signup_and_login(cls, email, name):
        status, body = cls._request("POST", "/api/auth/signup", {"full_name": name, "email": email, "password": cls.password})
        if status not in (201, 409):
            raise AssertionError(body)
        with Session(cls.engine) as db:
            db.query(User).filter(User.email == email).update({"email_verification_status": "verified"}); db.commit()
        return cls._login(email)

    @classmethod
    def _login(cls, email):
        status, body = cls._request("POST", "/api/auth/login", {"email": email, "password": cls.password})
        if status != 200:
            raise AssertionError(body)
        return body["access_token"]

    def _draft(self):
        return self._request("POST", f"/api/projects/{self.project_id}/client-submissions/", token=self.client_token)

    def _fields(self):
        return {"business_problem": "Manual intake is fragmented", "project_objectives": "Create one shared intake", "target_users": "Operations teams", "expected_features": "Structured submission and review"}

    def test_draft_creation_is_idempotent_and_editable(self):
        first_status, first = self._draft(); second_status, second = self._draft()
        self.assertEqual(first_status, 201); self.assertEqual(second_status, 201); self.assertEqual(first["id"], second["id"])
        status, updated = self._request("PATCH", f"/api/projects/{self.project_id}/client-submissions/{first['id']}", {"business_problem": "Updated problem"}, self.client_token)
        self.assertEqual(status, 200); self.assertEqual(updated["business_problem"], "Updated problem")

    def test_submission_validates_required_fields_and_locks_content(self):
        _, draft = self._draft()
        self.assertEqual(self._request("POST", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}/submit", token=self.client_token)[0], 422)
        self.assertEqual(self._request("PATCH", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}", self._fields(), self.client_token)[0], 200)
        status, submitted = self._request("POST", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}/submit", token=self.client_token)
        self.assertEqual(status, 200); self.assertEqual(submitted["status"], "SUBMITTED"); self.assertIsNotNone(submitted["submitted_at"])
        self.assertEqual(self._request("PATCH", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}", {"business_problem": "blocked"}, self.client_token)[0], 409)

    def test_engineer_review_transitions_and_notifications(self):
        _, draft = self._draft(); self.assertEqual(self._request("PATCH", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}", self._fields(), self.client_token)[0], 200)
        self.assertEqual(self._request("POST", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}/submit", token=self.client_token)[0], 200)
        client_status, client_before_review = self._request("GET", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}", token=self.client_token)
        self.assertEqual(client_status, 200); self.assertEqual(client_before_review["status"], "SUBMITTED")
        status, items = self._request("GET", f"/api/projects/{self.project_id}/client-submissions/", token=self.engineer_token)
        self.assertEqual(status, 200); self.assertEqual(items[0]["client_email"], self.client_email)
        search_status, search_items = self._request("GET", f"/api/projects/{self.project_id}/client-submissions/?search=Intake%20Client&status=SUBMITTED&sort=client&page_size=10", token=self.engineer_token)
        self.assertEqual(search_status, 200); self.assertEqual([item["id"] for item in search_items], [draft["id"]])
        open_status, opened = self._request("POST", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}/open", token=self.engineer_token)
        self.assertEqual(open_status, 200); self.assertEqual(opened["status"], "UNDER_REVIEW"); self.assertEqual(len(opened["review_history"]), 2)
        repeat_status, repeated = self._request("POST", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}/open", token=self.engineer_token)
        self.assertEqual(repeat_status, 200); self.assertEqual(repeated["status"], "UNDER_REVIEW"); self.assertEqual(len(repeated["review_history"]), 2)
        client_status, client_after_open = self._request("GET", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}", token=self.client_token)
        self.assertEqual(client_status, 200); self.assertEqual(client_after_open["status"], "UNDER_REVIEW"); self.assertEqual(len(client_after_open["review_history"]), 2)
        self.assertEqual(self._request("PATCH", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}/status", {"status": "REVIEWED"}, self.engineer_token)[0], 200)
        detail_status, detail = self._request("GET", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}", token=self.engineer_token)
        self.assertEqual(detail_status, 200); self.assertEqual([event["new_status"] for event in detail["review_history"]], ["SUBMITTED", "UNDER_REVIEW", "REVIEWED"])
        self.assertEqual(self._request("PATCH", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}/status", {"status": "REVIEWED"}, self.engineer_token)[0], 200)
        self.assertEqual(len(self._request("GET", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}", token=self.engineer_token)[1]["review_history"]), 3)
        self.assertEqual(self._request("GET", "/api/notifications/", token=self.client_token)[0], 200)
        self.assertEqual(self._request("GET", "/api/notifications/", token=self.engineer_token)[0], 200)
        activity_status, activity = self._request("GET", f"/api/projects/{self.project_id}/activity", token=self.engineer_token)
        self.assertEqual(activity_status, 200); self.assertEqual([item["event_type"] for item in activity][-2:], ["SUBMISSION_UNDER_REVIEW", "SUBMISSION_REVIEWED"])

    def test_cross_project_and_role_isolation(self):
        _, draft = self._draft()
        self.assertIn(self._request("GET", f"/api/projects/{self.project_id}/client-submissions/", token=self.unjoined_client_token)[0], (403, 404))
        self.assertIn(self._request("GET", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}", token=self.unjoined_client_token)[0], (403, 404))
        self.assertIn(self._request("POST", f"/api/projects/{self.project_id}/client-submissions/", token=self.engineer_token)[0], (403, 404))
        self.assertIn(self._request("POST", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}/open", token=self.client_token)[0], (403, 404))
        self.assertIn(self._request("PATCH", f"/api/projects/{self.project_id}/client-submissions/{draft['id']}/status", {"status": "UNDER_REVIEW"}, self.client_token)[0], (403, 404))
        self.assertIn(self._request("GET", f"/api/projects/{self.project_id}/client-submissions/", token=self.other_engineer_token)[0], (403, 404))
