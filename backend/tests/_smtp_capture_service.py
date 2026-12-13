"""Configurable local SMTP capture for Step 05 browser acceptance tests."""

import asyncio
import os
import uuid
from datetime import datetime, timezone
from email import policy
from email.parser import BytesParser
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path

from aiosmtpd.controller import Controller


class CaptureHandler:
    async def handle_DATA(self, _server, _session, envelope):
        directory = Path(os.environ["ARVES_SMTP_CAPTURE_DIR"])
        directory.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
        (directory / f"{stamp}-{uuid.uuid4().hex}.eml").write_bytes(envelope.content)
        return "250 Message accepted for test capture"


class RetrievalHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path not in ("/latest", "/latest-link"):
            self.send_response(404)
            self.end_headers()
            return
        directory = Path(os.environ["ARVES_SMTP_CAPTURE_DIR"])
        messages = sorted(directory.glob("*.eml"), key=lambda path: path.stat().st_mtime, reverse=True)
        if not messages:
            self.send_response(404)
            self.end_headers()
            return
        content = messages[0].read_bytes()
        if self.path == "/latest-link":
            message = BytesParser(policy=policy.default).parsebytes(content)
            body = message.get_body(preferencelist=("html", "plain")).get_content()
            match = re.search(r"verify-email\?token=([A-Za-z0-9_-]+)", body)
            if not match:
                self.send_response(404)
                self.end_headers()
                return
            content = ("http://localhost:3004/verify-email?token=" + match.group(1)).encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/plain")
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            self.wfile.write(content)
            return
        self.send_response(200)
        self.send_header("Content-Type", "message/rfc822")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def log_message(self, *_args):
        return


async def main() -> None:
    controller = Controller(
        CaptureHandler(),
        hostname=os.getenv("SMTP_CAPTURE_HOST", "127.0.0.1"),
        port=int(os.getenv("SMTP_CAPTURE_PORT", "8029")),
    )
    controller.start()
    retrieval = ThreadingHTTPServer(
        ("127.0.0.1", int(os.getenv("SMTP_CAPTURE_HTTP_PORT", "8030"))),
        RetrievalHandler,
    )
    Thread(target=retrieval.serve_forever, daemon=True).start()
    try:
        await asyncio.Event().wait()
    finally:
        retrieval.shutdown()
        controller.stop()


if __name__ == "__main__":
    asyncio.run(main())
