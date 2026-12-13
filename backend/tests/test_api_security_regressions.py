"""Opt-in live API regression tests.

Run with ARVES_TEST_API_URL pointed at an isolated test database/service.
The suite intentionally skips when that variable is absent so normal local
test collection never mutates a developer database.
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


@unittest.skipUnless(API_URL, "Set ARVES_TEST_API_URL to run isolated live API tests")
class ApiSecurityRegressionTests(unittest.TestCase):
    password = "ArvesRegression!2026"

    @classmethod
    def setUpClass(cls):
        suffix = f"{int(time.time())}-{uuid.uuid4().hex[:8]}"
        cls.account_a = f"audit-a-{suffix}@example.com"
        cls.account_b = f"audit-b-{suffix}@example.com"
        cls.token_a = cls._signup_and_login(cls.account_a, "Audit Alpha")
        cls.token_b = cls._signup_and_login(cls.account_b, "Audit Beta")

    @classmethod
    def tearDownClass(cls):
        if not DATABASE_URL:
            return
        from sqlalchemy import create_engine
        from sqlalchemy.orm import Session

        from app.models.user import User

        engine = create_engine(DATABASE_URL, pool_pre_ping=True)
        with Session(engine) as db:
            for email in (cls.account_a, cls.account_b):
                user = db.query(User).filter(User.email == email).one_or_none()
                if user:
                    db.delete(user)
            db.commit()
        engine.dispose()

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
        signup_status, _ = cls._request(
            "POST",
            "/api/auth/signup",
            {"full_name": full_name, "email": email, "password": cls.password},
        )
        if signup_status not in (201, 409):
            raise AssertionError(f"Signup failed with status {signup_status}")
        cls._mark_fixture_verified(email)
        login_status, payload = cls._request(
            "POST", "/api/auth/login", {"email": email, "password": cls.password}
        )
        if login_status != 200:
            raise AssertionError(f"Login failed with status {login_status}")
        return payload["access_token"]

    @classmethod
    def _mark_fixture_verified(cls, email):
        if not DATABASE_URL:
            raise AssertionError("ARVES_TEST_DATABASE_URL is required for verified auth fixtures")
        from datetime import datetime, timezone
        from sqlalchemy import create_engine, update
        from sqlalchemy.orm import Session
        from app.models.user import User

        engine = create_engine(DATABASE_URL, pool_pre_ping=True)
        with Session(engine) as db:
            db.execute(update(User).where(User.email == email).values(email_verification_status="verified", email_verified_at=datetime.now(timezone.utc)))
            db.commit()
        engine.dispose()

    def test_invalid_token_is_rejected(self):
        status, _ = self._request("GET", "/api/auth/me", token="invalid-token")
        self.assertEqual(status, 401)

    def test_signup_role_is_server_controlled_and_auth_exposes_role(self):
        email = f"role-check-{int(time.time())}-{uuid.uuid4().hex[:8]}@example.com"
        status, payload = self._request(
            "POST",
            "/api/auth/signup",
            {
                "full_name": "Role Check",
                "email": email,
                "password": self.password,
                "role": "CLIENT",
            },
        )
        self.assertEqual(status, 422)

        status, payload = self._request(
            "GET", "/api/auth/me", token=self.token_a
        )
        self.assertEqual(status, 200)
        self.assertEqual(payload["role"], "REQUIREMENTS_ENGINEER")

    def test_profile_update_cannot_change_role(self):
        status, _ = self._request(
            "PUT",
            "/api/profile/me",
            {"full_name": "Audit Alpha Updated", "role": "CLIENT"},
            self.token_a,
        )
        self.assertEqual(status, 422)

    def test_project_and_requirement_ownership_isolation(self):
        status, project = self._request(
            "POST",
            "/api/projects/",
            {"name": "Ownership regression project", "description": "isolated", "status": "active"},
            self.token_a,
        )
        self.assertEqual(status, 201)
        project_id = project["id"]

        status, _ = self._request("GET", f"/api/projects/{project_id}", token=self.token_b)
        self.assertEqual(status, 404)

        status, requirement = self._request(
            "POST",
            f"/api/projects/{project_id}/requirements/",
            {
                "title": "Ownership regression requirement",
                "description": "isolated",
                "requirement_type": "functional",
                "priority": "medium",
                "status": "draft",
            },
            self.token_a,
        )
        self.assertEqual(status, 201)

        status, _ = self._request(
            "GET", f"/api/requirements/{requirement['id']}", token=self.token_b
        )
        self.assertEqual(status, 404)

        status, _ = self._request(
            "PUT",
            f"/api/requirements/{requirement['id']}",
            {"title": "cross-account mutation"},
            self.token_b,
        )
        self.assertEqual(status, 404)
        self.assertEqual(
            self._request("DELETE", f"/api/requirements/{requirement['id']}", token=self.token_b)[0],
            404,
        )

        self.assertEqual(
            self._request("DELETE", f"/api/requirements/{requirement['id']}", token=self.token_a)[0],
            204,
        )
        self.assertEqual(
            self._request("DELETE", f"/api/projects/{project_id}", token=self.token_a)[0],
            204,
        )
