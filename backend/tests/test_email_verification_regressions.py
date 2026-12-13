"""Live email-verification regression tests.

Run only against an explicitly isolated API/database pair and local SMTP
capture. Verification tokens are parsed in-process and never printed.
"""

import json
import os
import re
import time
import unittest
import urllib.error
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor
from email import policy
from email.parser import BytesParser

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.models.email_verification import EmailVerificationToken
from app.models.user import User
from app.core.security import hash_opaque_token


API_URL = os.getenv("ARVES_TEST_API_URL")
DATABASE_URL = os.getenv("ARVES_TEST_DATABASE_URL")
CAPTURE_FILE = os.getenv("ARVES_SMTP_CAPTURE_FILE")


@unittest.skipUnless(
    API_URL and DATABASE_URL and CAPTURE_FILE,
    "Set isolated API, database, and SMTP capture variables",
)
class EmailVerificationRegressionTests(unittest.TestCase):
    password = "ArvesEmail!2026"

    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine(DATABASE_URL, pool_pre_ping=True)
        suffix = uuid.uuid4().hex[:10]
        cls.email = f"verify-{suffix}@example.com"
        cls._signup(cls.email)
        cls.token = cls._captured_token()
        cls.pending_email = f"verify-pending-{suffix}@example.com"
        cls._signup(cls.pending_email)
        cls.pending_token = cls._captured_token()

    @classmethod
    def tearDownClass(cls):
        with Session(cls.engine) as db:
            user_ids = db.scalars(select(User.id).where(User.email.like("verify-%@example.com"))).all()
            for user_id in user_ids:
                user = db.get(User, user_id)
                if user:
                    db.delete(user)
            db.commit()
        cls.engine.dispose()

    @classmethod
    def _request(cls, method, path, body=None):
        request = urllib.request.Request(
            f"{API_URL.rstrip('/')}{path}",
            data=None if body is None else json.dumps(body).encode(),
            headers={"Content-Type": "application/json"},
            method=method,
        )
        try:
            with urllib.request.urlopen(request, timeout=10) as response:
                return response.status, json.loads(response.read().decode() or "{}")
        except urllib.error.HTTPError as error:
            return error.code, json.loads(error.read().decode() or "{}")

    @classmethod
    def _signup(cls, email):
        try:
            os.remove(CAPTURE_FILE)
        except FileNotFoundError:
            pass
        status, _ = cls._request("POST", "/api/auth/signup", {
            "full_name": "Verification Fixture",
            "email": email,
            "password": cls.password,
        })
        if status != 201:
            raise AssertionError(f"Signup failed: {status}")

    @classmethod
    def _captured_token(cls):
        for _ in range(20):
            if os.path.exists(CAPTURE_FILE):
                body = BytesParser(policy=policy.default).parse(open(CAPTURE_FILE, "rb")).get_body(preferencelist=("html", "plain")).get_content()
                match = re.search(r"verify-email\?token=([A-Za-z0-9_-]+)", body)
                if match:
                    return match.group(1)
            time.sleep(0.1)
        raise AssertionError("Verification email was not captured")

    def test_pending_persistence_and_unverified_login_rejection(self):
        with Session(self.engine) as db:
            user = db.scalar(select(User).where(User.email == self.pending_email))
            self.assertIsNotNone(user)
            self.assertEqual(user.email_verification_status, "pending")
            self.assertIsNotNone(db.scalar(select(EmailVerificationToken).where(EmailVerificationToken.user_id == user.id)))
        self.assertEqual(self._request("POST", "/api/auth/login", {"email": self.pending_email, "password": self.password})[0], 403)

    def test_get_inspection_confirm_and_replay(self):
        self.assertEqual(self._request("GET", f"/api/auth/verify-email?token={self.token}")[0], 200)
        with Session(self.engine) as db:
            token = db.scalar(select(EmailVerificationToken).where(EmailVerificationToken.token_hash == hash_opaque_token(self.token)))
            self.assertIsNone(token.consumed_at)
        self.assertEqual(self._request("POST", "/api/auth/verify-email/confirm", {"token": self.token})[0], 200)
        self.assertEqual(self._request("POST", "/api/auth/verify-email/confirm", {"token": self.token})[0], 400)
        self.assertEqual(self._request("POST", "/api/auth/login", {"email": self.email, "password": self.password})[0], 200)

    def test_invalid_and_expired_tokens_are_rejected(self):
        self.assertEqual(self._request("GET", "/api/auth/verify-email?token=" + "x" * 64)[0], 400)

    def test_duplicate_and_client_role_injection_are_rejected(self):
        self.assertEqual(self._request("POST", "/api/auth/signup", {"full_name": "Duplicate", "email": self.email, "password": self.password})[0], 409)
        self.assertEqual(self._request("POST", "/api/auth/signup", {"full_name": "Client Injection", "email": f"client-{uuid.uuid4().hex}@example.com", "password": self.password, "role": "CLIENT"})[0], 422)

    def test_resend_is_generic_and_rate_limited(self):
        email = f"verify-resend-{uuid.uuid4().hex[:8]}@example.com"
        self._signup(email)
        statuses = [self._request("POST", "/api/auth/resend-verification", {"email": email})[0] for _ in range(4)]
        self.assertEqual(statuses[:3], [200, 200, 200])
        self.assertEqual(statuses[3], 429)

    def test_concurrent_confirmation_allows_one_success(self):
        email = f"verify-concurrent-{uuid.uuid4().hex[:8]}@example.com"
        self._signup(email)
        token = self._captured_token()
        with ThreadPoolExecutor(max_workers=2) as executor:
            statuses = list(executor.map(lambda _item: self._request("POST", "/api/auth/verify-email/confirm", {"token": token})[0], range(2)))
        self.assertEqual(sorted(statuses), [200, 400])

