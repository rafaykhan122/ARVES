"""Sanitized, read-only verification-token integrity diagnostic for isolated runs."""
import re
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.core.security import hash_opaque_token
from app.models.email_verification import EmailVerificationToken
from app.models.user import User
from tests.verification_mime_parser import extract_verification_token


def run(capture_file: str, recipient: str, database_url: str) -> dict:
    extracted = extract_verification_token(capture_file, recipient) or ""
    now = datetime.now(timezone.utc)
    engine = create_engine(database_url, pool_pre_ping=True)
    try:
        with Session(engine) as db:
            user = db.scalar(select(User).where(User.email == recipient.lower()))
            records = list(db.scalars(select(EmailVerificationToken).where(EmailVerificationToken.user_id == user.id).order_by(EmailVerificationToken.created_at.desc()))) if user else []
            matching = next((record for record in records if hash_opaque_token(extracted) == record.token_hash), None) if extracted else None
            api_status = None
            api_url = os.environ.get("ARVES_TEST_API_URL")
            if api_url and extracted:
                try:
                    with urllib.request.urlopen(f"{api_url.rstrip('/')}/api/auth/verify-email?token={urllib.parse.quote(extracted)}", timeout=10) as response:
                        api_status = response.status
                except urllib.error.HTTPError as error:
                    api_status = error.code
            return {
                "recipient_header_matches": bool(extracted),
                "verification_records": len(records),
                "token_extracted": bool(extracted),
                "token_length": len(extracted),
                "token_format_valid": bool(re.fullmatch(r"[A-Za-z0-9_-]+", extracted)) if extracted else False,
                "token_hash_matches_persisted": matching is not None,
                "token_expired": bool(matching and matching.expires_at <= now),
                "token_consumed": bool(matching and matching.consumed_at),
                "token_revoked": bool(matching and matching.revoked_at),
                "account_found": user is not None,
                "account_verification_status": user.email_verification_status if user else "not_found",
                "verification_endpoint": "GET /api/auth/verify-email?token=<redacted>",
                "verification_api_status": api_status,
                "diagnosis": "valid_integrity_record" if matching and matching.expires_at > now and not matching.consumed_at and not matching.revoked_at and api_status in (None, 200) else "token_hash_mismatch_or_invalid_lifecycle",
            }
    finally:
        engine.dispose()


if __name__ == "__main__":
    capture = os.environ.get("ARVES_SMTP_CAPTURE_FILE")
    recipient = os.environ.get("ARVES_DIAGNOSTIC_EMAIL")
    database = os.environ.get("ARVES_TEST_DATABASE_URL")
    if not capture or not recipient or not database:
        raise SystemExit("ARVES_SMTP_CAPTURE_FILE, ARVES_DIAGNOSTIC_EMAIL, and ARVES_TEST_DATABASE_URL are required")
    result = run(capture, recipient, database)
    print(json.dumps(result, sort_keys=True))
    if not result["token_hash_matches_persisted"] or result["token_expired"] or result["token_consumed"] or result["token_revoked"] or result.get("verification_api_status") not in (None, 200):
        raise SystemExit(2)
