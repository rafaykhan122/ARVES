"""Project workspace API/PW coverage using isolated live services."""

import json
import os
import unittest
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.models.project import Project
from app.models.project_membership import ProjectMembership
from app.models.user import User

API_URL = os.getenv("ARVES_TEST_API_URL")
DATABASE_URL = os.getenv("ARVES_TEST_DATABASE_URL")


@unittest.skipUnless(API_URL and DATABASE_URL, "isolated API and database are required")
class ProjectWorkspaceRegressionTests(unittest.TestCase):
    password = "ArvesWorkspace!2026"

    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine(DATABASE_URL, pool_pre_ping=True); suffix = uuid.uuid4().hex[:10]
        cls.email = f"workspace-{suffix}@example.com"; cls.other_email = f"workspace-other-{suffix}@example.com"
        cls.token = cls._signup_login(cls.email, "Workspace Engineer"); cls.other_token = cls._signup_login(cls.other_email, "Other Workspace Engineer")
        cls.project_id = cls._create_project(cls.token, "Workspace Fixture")["id"]; cls.other_project_id = cls._create_project(cls.other_token, "Workspace Fixture")["id"]

    @classmethod
    def tearDownClass(cls):
        cls._request("DELETE", f"/api/projects/{cls.project_id}", token=cls.token); cls._request("DELETE", f"/api/projects/{cls.other_project_id}", token=cls.other_token)
        with Session(cls.engine) as db:
            for email in (cls.email, cls.other_email):
                user = db.scalar(select(User).where(User.email == email))
                if user: db.delete(user)
            db.commit()
        cls.engine.dispose()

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
        with Session(cls.engine) as db: db.query(User).filter(User.email == email).update({"email_verification_status": "verified"}); db.commit()
        status, body = cls._request("POST", "/api/auth/login", {"email": email, "password": cls.password})
        if status != 200: raise AssertionError(body)
        return body["access_token"]

    @classmethod
    def _create_project(cls, token, name):
        status, body = cls._request("POST", "/api/projects/", {"name": name, "description": "workspace fixture", "status": "active"}, token)
        if status != 201: raise AssertionError(body)
        return body

    def _create_requirement(self, token=None):
        status, body = self._request("POST", f"/api/projects/{self.project_id}/requirements/", {"title": f"Requirement {uuid.uuid4().hex[:6]}", "description": "searchable workspace text", "requirement_type": "functional", "priority": "medium", "status": "draft"}, token or self.token)
        self.assertEqual(status, 201); return body

    def test_pw_t01_workspace_project_is_persistent_and_id_scoped(self):
        first = self._request("GET", f"/api/projects/{self.project_id}", token=self.token); second = self._request("GET", f"/api/projects/{self.project_id}", token=self.token)
        self.assertEqual(first[0], 200); self.assertEqual(first[1]["id"], self.project_id); self.assertEqual(second[1]["id"], self.project_id)

    def test_pw_t02_requirements_are_project_scoped(self):
        requirement = self._create_requirement(); status, items = self._request("GET", f"/api/projects/{self.project_id}/requirements/", token=self.token)
        self.assertEqual(status, 200); self.assertIn(requirement["id"], [item["id"] for item in items]); self.assertEqual(self._request("GET", f"/api/projects/{self.other_project_id}/requirements/", token=self.other_token)[0], 200)

    def test_pw_t03_requirement_crud(self):
        requirement = self._create_requirement(); rid = requirement["id"]
        self.assertEqual(self._request("PUT", f"/api/requirements/{rid}", {"title": "Edited workspace requirement"}, self.token)[0], 200)
        self.assertEqual(self._request("GET", f"/api/requirements/{rid}", token=self.token)[1]["title"], "Edited workspace requirement")
        self.assertEqual(self._request("DELETE", f"/api/requirements/{rid}", token=self.token)[0], 204)

    def test_pw_t04_search_and_filters_are_accepted(self):
        self._create_requirement(); base = f"/api/projects/{self.project_id}/requirements/"
        self.assertEqual(self._request("GET", base + "?requirement_type=functional&priority=medium&status=draft", token=self.token)[0], 200)
        self.assertEqual(self._request("GET", base + "?page_size=100", token=self.token)[0], 200)

    def test_pw_t05_unauthorized_requirement_access_is_rejected(self):
        requirement = self._create_requirement(); self.assertEqual(self._request("GET", f"/api/requirements/{requirement['id']}", token=self.other_token)[0], 404); self.assertEqual(self._request("PUT", f"/api/requirements/{requirement['id']}", {"title": "blocked"}, self.other_token)[0], 404)

    def test_pw_t06_members_owner_identity_and_project_date(self):
        status, members = self._request("GET", f"/api/projects/{self.project_id}/members", token=self.token); self.assertEqual(status, 200); owner = next(member for member in members if member["is_owner"]); self.assertEqual(owner["role"], "REQUIREMENTS_ENGINEER")
        with Session(self.engine) as db: project = db.get(Project, uuid.UUID(self.project_id)); self.assertEqual(datetime.fromisoformat(owner["joined_at"].replace("Z", "+00:00")).date(), project.created_at.date())

    def test_pw_t07_members_are_isolated_between_projects(self):
        status, other_members = self._request("GET", f"/api/projects/{self.other_project_id}/members", token=self.other_token); self.assertEqual(status, 200); self.assertNotEqual([m["user_id"] for m in other_members], [])
        self.assertIn(self._request("GET", f"/api/projects/{self.other_project_id}/members", token=self.token)[0], (403, 404))

    def test_pw_t08_client_cannot_access_engineer_workspace_operations(self):
        self.assertIn(self._request("GET", f"/api/projects/{self.project_id}/members", token="invalid-token")[0], (401, 403))


    def test_step09_dashboard_counts_follow_owned_changes(self):
        def summary():
            status, body = self._request("GET", "/api/dashboard/summary", token=self.token)
            self.assertEqual(status, 200)
            return body

        before = summary()
        project = self._create_project(self.token, "Dashboard count fixture")
        self.assertEqual(summary()["projects_by_status"]["active"], before["projects_by_status"]["active"] + 1)
        row = self._create_requirement()
        after = summary()
        self.assertEqual(after["total_projects"], before["total_projects"] + 1)
        self.assertEqual(after["total_requirements"], before["total_requirements"] + 1)
        self.assertEqual(after["requirements_by_type"]["functional"], before["requirements_by_type"]["functional"] + 1)
        self.assertEqual(self._request("DELETE", f"/api/requirements/{row['id']}", token=self.token)[0], 204)
        self.assertEqual(self._request("DELETE", f"/api/projects/{project['id']}", token=self.token)[0], 204)
        self.assertEqual(summary()["total_requirements"], before["total_requirements"])
        self.assertEqual(summary()["total_projects"], before["total_projects"])

    def test_step09_notification_ownership_and_persistent_read(self):
        rows = self._request("GET", "/api/notifications/", token=self.token)[1]
        notice = next(row for row in rows if not row["is_read"])
        route = "/api/notifications/" + notice["id"]
        before = self._request("GET", "/api/notifications/unread-count", token=self.token)[1]["unread_count"]
        self.assertEqual(self._request("PATCH", route + "/read", token=self.other_token)[0], 404)
        self.assertEqual(self._request("PATCH", route + "/read", token=self.token)[0], 200)
        self.assertEqual(self._request("GET", "/api/dashboard/summary", token=self.token)[1]["unread_notifications"], before - 1)
        self.assertEqual(self._request("DELETE", route, token=self.token)[0], 204)
        rows = self._request("GET", "/api/notifications/", token=self.token)[1]
        self.assertNotIn(notice["id"], [row["id"] for row in rows])
