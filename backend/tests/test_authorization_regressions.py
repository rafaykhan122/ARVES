"""Opt-in live authorization coverage using isolated, temporary fixtures.

The suite requires a separately configured API/database pair. It never runs
against a developer database unless the operator explicitly supplies both
``ARVES_TEST_API_URL`` and ``ARVES_TEST_DATABASE_URL``.
"""

import json
import os
import time
import unittest
import urllib.error
import urllib.request
import uuid


API_URL = os.getenv("ARVES_TEST_API_URL")
DATABASE_URL = os.getenv("ARVES_TEST_DATABASE_URL")


@unittest.skipUnless(
    API_URL and DATABASE_URL,
    "Set ARVES_TEST_API_URL and ARVES_TEST_DATABASE_URL for isolated authorization tests",
)
class AuthorizationRegressionTests(unittest.TestCase):
    password = "ArvesAuthorization!2026"

    @classmethod
    def setUpClass(cls):
        from sqlalchemy import create_engine
        from sqlalchemy.orm import sessionmaker

        from app.core.security import hash_password
        from app.models.project_membership import ProjectMembership
        from app.models.user import CLIENT, User

        cls._engine = create_engine(DATABASE_URL, pool_pre_ping=True)
        cls._session_factory = sessionmaker(bind=cls._engine)
        cls._User = User
        cls._ProjectMembership = ProjectMembership
        cls._CLIENT = CLIENT
        suffix = f"{int(time.time())}-{uuid.uuid4().hex[:8]}"
        cls.engine_email = f"authz-engineer-{suffix}@example.com"
        cls.client_a_email = f"authz-client-a-{suffix}@example.com"
        cls.client_b_email = f"authz-client-b-{suffix}@example.com"

        cls.engineer_token = cls._signup_and_login(cls.engine_email, "Authz Engineer")
        cls.client_a_id = cls._create_client(cls.client_a_email, "Authz Client A")
        cls.client_b_id = cls._create_client(cls.client_b_email, "Authz Client B")
        status, project = cls._request(
            "POST", "/api/projects/", {"name": "Authz fixture", "status": "active"}, cls.engineer_token
        )
        if status != 201:
            raise AssertionError(f"Fixture project creation failed: {status} {project}")
        cls.project_id = project["id"]
        cls.requirement_id = None
        with cls._session_factory() as db:
            db.add(cls._ProjectMembership(
                project_id=uuid.UUID(cls.project_id),
                user_id=cls.client_a_id,
                membership_role=cls._CLIENT,
                is_active=True,
            ))
            db.commit()
        cls.client_a_token = cls._login(cls.client_a_email)
        cls.client_b_token = cls._login(cls.client_b_email)

    @classmethod
    def tearDownClass(cls):
        if not hasattr(cls, "_session_factory"):
            return
        try:
            if getattr(cls, "engineer_token", None) and getattr(cls, "project_id", None):
                cls._request("DELETE", f"/api/projects/{cls.project_id}", token=cls.engineer_token)
            with cls._session_factory() as db:
                for email in (cls.engine_email, cls.client_a_email, cls.client_b_email):
                    user = db.query(cls._User).filter(cls._User.email == email).one_or_none()
                    if user:
                        db.delete(user)
                db.commit()
        finally:
            cls._engine.dispose()

    @classmethod
    def _request(cls, method, path, body=None, token=None):
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        request = urllib.request.Request(
            f"{API_URL.rstrip('/')}{path}",
            data=None if body is None else json.dumps(body).encode(),
            headers=headers,
            method=method,
        )
        try:
            with urllib.request.urlopen(request, timeout=10) as response:
                return response.status, json.loads(response.read().decode() or "{}")
        except urllib.error.HTTPError as error:
            return error.code, json.loads(error.read().decode() or "{}")

    @classmethod
    def _signup_and_login(cls, email, full_name):
        status, _ = cls._request("POST", "/api/auth/signup", {
            "full_name": full_name, "email": email, "password": cls.password,
        })
        if status not in (201, 409):
            raise AssertionError(f"Engineer signup failed: {status}")
        cls._mark_fixture_verified(email)
        return cls._login(email)

    @classmethod
    def _mark_fixture_verified(cls, email):
        from datetime import datetime, timezone
        from sqlalchemy import update
        with cls._session_factory() as db:
            db.execute(update(cls._User).where(cls._User.email == email).values(email_verification_status="verified", email_verified_at=datetime.now(timezone.utc)))
            db.commit()

    @classmethod
    def _login(cls, email):
        status, payload = cls._request("POST", "/api/auth/login", {
            "email": email, "password": cls.password,
        })
        if status != 200:
            raise AssertionError(f"Login failed: {status} {payload}")
        return payload["access_token"]

    @classmethod
    def _create_client(cls, email, full_name):
        from app.core.security import hash_password

        with cls._session_factory() as db:
            user = cls._User(
                full_name=full_name,
                email=email,
                password_hash=hash_password(cls.password),
                role=cls._CLIENT,
                is_active=True,
                email_verification_status="legacy",
            )
            db.add(user)
            db.commit()
            return user.id

    def test_client_workspace_identity_is_role_scoped(self):
        path = "/api/client/workspace"
        self.assertEqual(self._request("GET", path)[0], 401)
        self.assertEqual(self._request("GET", path, token=self.engineer_token)[0], 403)
        status, profile = self._request("GET", path, token=self.client_a_token)
        self.assertEqual(status, 200)
        self.assertEqual(profile["email"], self.client_a_email)
        self.assertEqual(profile["role"], "CLIENT")

    def test_active_membership_grants_only_project_read_access(self):
        self.assertEqual(self._request("GET", f"/api/projects/{self.project_id}", token=self.client_a_token)[0], 200)
        self.assertEqual(self._request("GET", f"/api/projects/{self.project_id}", token=self.client_b_token)[0], 404)
        status, projects = self._request("GET", "/api/projects/", token=self.client_a_token)
        self.assertEqual(status, 200)
        self.assertEqual([project["id"] for project in projects], [self.project_id])

    def test_client_cannot_mutate_projects_or_requirements(self):
        body = {"name": "forbidden", "status": "active"}
        self.assertEqual(self._request("POST", "/api/projects/", body, self.client_a_token)[0], 403)
        self.assertEqual(self._request("PUT", f"/api/projects/{self.project_id}", body, self.client_a_token)[0], 403)
        self.assertEqual(self._request("DELETE", f"/api/projects/{self.project_id}", token=self.client_a_token)[0], 403)
        requirement_body = {"title": "internal", "requirement_type": "functional", "priority": "medium", "status": "draft"}
        self.assertEqual(self._request("GET", f"/api/projects/{self.project_id}/requirements/", token=self.client_a_token)[0], 403)
        self.assertEqual(self._request("POST", f"/api/projects/{self.project_id}/requirements/", requirement_body, self.client_a_token)[0], 403)

    def test_inactive_or_revoked_membership_denies_access_immediately(self):
        with self._session_factory() as db:
            membership = db.query(self._ProjectMembership).filter_by(
                project_id=uuid.UUID(self.project_id), user_id=self.client_a_id
            ).one()
            membership.is_active = False
            db.commit()
        self.assertEqual(self._request("GET", f"/api/projects/{self.project_id}", token=self.client_a_token)[0], 404)

        path = f"/api/client/projects/{self.project_id}"
        self.assertEqual(self._request("GET", path, token=self.client_a_token)[0], 404)
        self.assertEqual(self._request("GET", "/api/client/projects", token=self.client_a_token)[1], [])
        self.assertEqual(self._request("GET", "/api/client/summary", token=self.client_a_token)[1]["joined"], 0)

    def test_account_isolation_and_engineer_dashboard_scope(self):
        self.assertEqual(self._request("GET", "/api/dashboard/summary", token=self.client_a_token)[0], 403)
        profile_status, profile = self._request("GET", "/api/profile/me", token=self.client_a_token)
        self.assertEqual(profile_status, 200)
        self.assertEqual(profile["email"], self.client_a_email)
        self.assertEqual(self._request("GET", "/api/notifications/", token=self.client_a_token)[0], 200)

    def test_database_rejects_invalid_role_and_duplicate_membership(self):
        from datetime import datetime, timezone
        from sqlalchemy import text
        from sqlalchemy.exc import IntegrityError

        with self._session_factory() as db:
            with self.assertRaises(IntegrityError):
                db.execute(text(
                    "INSERT INTO users "
                    "(id, full_name, email, password_hash, role, is_active, created_at) "
                    "VALUES (:id, :full_name, :email, :password_hash, :role, true, :created_at)"
                ), {
                    "id": uuid.uuid4(),
                    "full_name": "Invalid Role",
                    "email": f"invalid-role-{uuid.uuid4().hex}@example.com",
                    "password_hash": "fixture",
                    "role": "ADMIN",
                    "created_at": datetime.now(timezone.utc),
                })
            db.rollback()

            with self.assertRaises(IntegrityError):
                db.add(self._ProjectMembership(
                    project_id=uuid.UUID(self.project_id),
                    user_id=self.client_a_id,
                    membership_role=self._CLIENT,
                    is_active=True,
                ))
                db.commit()
            db.rollback()

    def test_public_signup_is_engineer_only_and_client_cannot_escalate_role(self):
        email = f"client-signup-role-{uuid.uuid4().hex}@example.com"
        status, _ = self._request("POST", "/api/auth/signup", {
            "full_name": "Attempted Client",
            "email": email,
            "password": self.password,
            "role": self._CLIENT,
        })
        self.assertEqual(status, 422)
        self.assertEqual(self._request(
            "PUT", "/api/profile/me", {"full_name": "Escalated", "role": "REQUIREMENTS_ENGINEER"}, self.client_a_token
        )[0], 422)

    def test_login_me_refresh_logout_and_password_recovery_compatibility(self):
        login_request = urllib.request.Request(
            f"{API_URL.rstrip('/')}/api/auth/login",
            data=json.dumps({"email": self.client_a_email, "password": self.password, "remember_me": True}).encode(),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(login_request, timeout=10) as response:
            self.assertEqual(response.status, 200)
            login_payload = json.loads(response.read().decode())
            refresh_cookie = response.headers.get("Set-Cookie", "").split(";", 1)[0]
        self.assertTrue(refresh_cookie.startswith("arves_refresh="))
        self.assertEqual(self._request("GET", "/api/auth/me", token=login_payload["access_token"])[0], 200)

        refresh_request = urllib.request.Request(
            f"{API_URL.rstrip('/')}/api/auth/refresh",
            headers={"Cookie": refresh_cookie},
            method="POST",
        )
        with urllib.request.urlopen(refresh_request, timeout=10) as response:
            self.assertEqual(response.status, 200)
            rotated_payload = json.loads(response.read().decode())
            rotated_cookie = response.headers.get("Set-Cookie", "").split(";", 1)[0]
        self.assertTrue(rotated_payload["access_token"])
        logout_request = urllib.request.Request(
            f"{API_URL.rstrip('/')}/api/auth/logout",
            headers={"Cookie": rotated_cookie},
            method="POST",
        )
        with urllib.request.urlopen(logout_request, timeout=10) as response:
            self.assertEqual(response.status, 200)
        self.assertEqual(self._request("POST", "/api/auth/forgot-password", {"email": self.client_a_email})[0], 200)

    def test_tab_scoped_refresh_sessions_do_not_cross_accounts(self):
        def login_with_tab(email, tab_id):
            request = urllib.request.Request(
                f"{API_URL.rstrip('/')}/api/auth/login",
                data=json.dumps({"email": email, "password": self.password}).encode(),
                headers={"Content-Type": "application/json", "X-Arves-Tab-Id": tab_id},
                method="POST",
            )
            with urllib.request.urlopen(request, timeout=10) as response:
                return json.loads(response.read().decode()), response.headers.get("Set-Cookie", "").split(";", 1)[0]

        def refresh_with_tab(tab_id, cookie):
            request = urllib.request.Request(
                f"{API_URL.rstrip('/')}/api/auth/refresh",
                headers={"Cookie": cookie, "X-Arves-Tab-Id": tab_id},
                method="POST",
            )
            with urllib.request.urlopen(request, timeout=10) as response:
                return json.loads(response.read().decode()), response.headers.get("Set-Cookie", "").split(";", 1)[0]

        engineer, engineer_cookie = login_with_tab(self.engine_email, "tab-engineer")
        client, client_cookie = login_with_tab(self.client_a_email, "tab-client")
        engineer_refresh, engineer_cookie = refresh_with_tab("tab-engineer", engineer_cookie)
        client_refresh, client_cookie = refresh_with_tab("tab-client", client_cookie)
        self.assertEqual(engineer_refresh["user_id"], engineer["user_id"])
        self.assertEqual(client_refresh["user_id"], client["user_id"])

        logout_request = urllib.request.Request(
            f"{API_URL.rstrip('/')}/api/auth/logout",
            headers={"Cookie": engineer_cookie, "X-Arves-Tab-Id": "tab-engineer"},
            method="POST",
        )
        with urllib.request.urlopen(logout_request, timeout=10) as response:
            self.assertEqual(response.status, 200)
        client_after_logout, _ = refresh_with_tab("tab-client", client_cookie)
        self.assertEqual(client_after_logout["user_id"], client["user_id"])



    def test_client_dashboard_summary_and_project_projection(self):
        for token, count in [(self.client_a_token, 1), (self.client_b_token, 0)]:
            status, summary = self._request("GET", "/api/client/summary", token=token)
            self.assertEqual(status, 200)
            self.assertEqual((summary["joined"], summary["active"]), (count, count))
            status, projects = self._request("GET", "/api/client/projects", token=token)
            self.assertEqual(status, 200)
            self.assertEqual(projects, summary["recent_projects"])
            self.assertEqual(len(projects), count)
        path = f"/api/client/projects/{self.project_id}"
        status, detail = self._request("GET", path, token=self.client_a_token)
        self.assertEqual(status, 200)
        self.assertEqual(detail["id"], self.project_id)
        self.assertEqual(detail["engineer"], "Authz Engineer")
        self.assertEqual(set(detail), {"id", "name", "description", "status", "engineer",
                                      "joined_at", "created_at", "updated_at"})
        self.assertEqual(self._request("GET", path, token=self.client_b_token)[0], 404)
        for path in (path, "/api/client/projects", "/api/client/summary"):
            self.assertEqual(self._request("GET", path, token=self.engineer_token)[0], 403)

    def test_client_notifications_are_private_and_update_overview(self):
        from app.models.notification import Notification
        with self._session_factory() as db:
            notice = Notification(user_id=self.client_a_id, title="Fixture update",
                                  message="Synthetic project notification", type="project_update")
            db.add(notice)
            db.commit()
            notice_id = str(notice.id)
        route = "/api/notifications/" + notice_id
        summary = "/api/client/summary"
        before = self._request("GET", summary, token=self.client_a_token)[1]
        self.assertIn(notice_id, [item["id"] for item in before["recent_notifications"]])
        other = self._request("GET", summary, token=self.client_b_token)[1]
        self.assertNotIn(notice_id, [item["id"] for item in other["recent_notifications"]])
        self.assertEqual(self._request("PATCH", route + "/read", token=self.client_b_token)[0], 404)
        self.assertEqual(self._request("DELETE", route, token=self.client_b_token)[0], 404)
        self.assertEqual(self._request("PATCH", route + "/read", token=self.client_a_token)[0], 200)
        after = self._request("GET", summary, token=self.client_a_token)[1]
        self.assertEqual(after["unread"], before["unread"] - 1)
        self.assertEqual(self._request("DELETE", route, token=self.client_a_token)[0], 204)
