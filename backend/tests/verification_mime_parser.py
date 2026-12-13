"""Authoritative test-only MIME verification-link parser."""

import argparse
import json
import re
from email import policy
from email.parser import BytesParser


def extract_verification_token(capture_file: str, recipient: str, kind: str = "verification") -> str | None:
    with open(capture_file, "rb") as stream:
        message = BytesParser(policy=policy.default).parse(stream)
    if not message["To"] or recipient.lower() not in {a.addr_spec.lower() for a in message["To"].addresses}:
        return None
    body_part = message.get_body(preferencelist=("plain", "html"))
    body = body_part.get_content() if body_part else message.get_content()
    prefix = "/invite/accept#token=" if kind == "invitation" else "/verify-email?token="
    match = re.search(re.escape(prefix) + r"([A-Za-z0-9_-]{20,})(?:\r?\n([A-Za-z0-9_-]+))?", body)
    return f"{match.group(1)}{match.group(2) or ''}" if match else None


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--capture-file", required=True)
    parser.add_argument("--recipient", required=True)
    parser.add_argument("--kind", choices=("verification", "invitation"), default="verification")
    args = parser.parse_args()
    token = extract_verification_token(args.capture_file, args.recipient, args.kind)
    # stdout is consumed by the calling test process and is never logged.
    print(json.dumps({"token": token}))
    raise SystemExit(0 if token else 2)
