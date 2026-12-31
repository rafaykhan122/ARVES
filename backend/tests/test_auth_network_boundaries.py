"""Offline authentication and development-network boundary coverage."""

import unittest
from unittest.mock import patch

from fastapi import HTTPException

from app.main import _refresh_cookie_name, _validate_cookie_origin


class AuthNetworkBoundaryTests(unittest.TestCase):
    def test_refresh_cookie_names_are_tab_scoped_and_reject_unsafe_ids(self):
        self.assertEqual(_refresh_cookie_name("tab-A_123"), "arves_refresh_tab-A_123")
        self.assertEqual(_refresh_cookie_name("bad;path=/"), "arves_refresh")
        self.assertEqual(_refresh_cookie_name(""), "arves_refresh")

    def test_origin_validation_allows_only_configured_loopback_origins(self):
        with patch.dict("os.environ", {"ALLOWED_ORIGINS": "http://127.0.0.1:3000,http://localhost:3000"}, clear=False):
            _validate_cookie_origin("http://127.0.0.1:3000")
            with self.assertRaises(HTTPException) as error:
                _validate_cookie_origin("http://192.168.1.20:3000")
        self.assertEqual(error.exception.status_code, 403)


if __name__ == "__main__":
    unittest.main()
