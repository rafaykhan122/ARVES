import os
import unittest
from unittest.mock import MagicMock, patch

from app.services.email_service import send_email_verification_email


class EmailServiceSmtpConfigurationTests(unittest.TestCase):
    base = {
        "SMTP_HOST": "127.0.0.1",
        "SMTP_PORT": "8029",
        "SMTP_FROM_EMAIL": "arves@example.test",
        "SMTP_FROM_NAME": "ARVES",
        "SMTP_USE_TLS": "false",
        "SMTP_USE_SSL": "false",
    }

    def test_explicit_isolated_auth_disabled_does_not_call_login(self):
        values = {**self.base, "SMTP_USERNAME": "inherited-gmail-user", "SMTP_PASSWORD": "must-not-be-used", "SMTP_AUTH_ENABLED": "false"}
        smtp = MagicMock()
        smtp.__enter__.return_value = smtp
        with patch.dict(os.environ, values, clear=False), patch("app.services.email_service.smtplib.SMTP", return_value=smtp) as smtp_factory:
            self.assertTrue(send_email_verification_email("probe@example.com", "memory-token", 30))
        smtp_factory.assert_called_once_with("127.0.0.1", 8029, timeout=10)
        smtp.login.assert_not_called()
        smtp.send_message.assert_called_once()

    def test_explicit_auth_enabled_calls_login(self):
        values = {**self.base, "SMTP_USERNAME": "gmail-user", "SMTP_PASSWORD": "gmail-password", "SMTP_AUTH_ENABLED": "true"}
        smtp = MagicMock(); smtp.__enter__.return_value = smtp
        with patch.dict(os.environ, values, clear=False), patch("app.services.email_service.smtplib.SMTP", return_value=smtp):
            self.assertTrue(send_email_verification_email("probe@example.com", "memory-token", 30))
        smtp.login.assert_called_once_with("gmail-user", "gmail-password")

    def test_legacy_configuration_authenticates_when_username_exists(self):
        values = {**self.base, "SMTP_USERNAME": "legacy-user", "SMTP_PASSWORD": "legacy-password"}
        os.environ.pop("SMTP_AUTH_ENABLED", None)
        smtp = MagicMock(); smtp.__enter__.return_value = smtp
        with patch.dict(os.environ, values, clear=False), patch("app.services.email_service.smtplib.SMTP", return_value=smtp):
            self.assertTrue(send_email_verification_email("probe@example.com", "memory-token", 30))
        smtp.login.assert_called_once_with("legacy-user", "legacy-password")
