import asyncio
import os
from pathlib import Path

from aiosmtpd.controller import Controller


class CaptureHandler:
    def __init__(self):
        self.rejected_once = set()

    async def handle_DATA(self, _server, session, envelope):
        recipient = envelope.rcpt_tos[0].lower()
        if recipient.startswith("step09-reject-once-") and recipient.endswith("@example.com") and recipient not in self.rejected_once:
            self.rejected_once.add(recipient)
            return "451 Synthetic temporary submission failure"
        output = Path(os.environ["ARVES_SMTP_CAPTURE_FILE"])
        temporary = output.with_suffix(output.suffix + ".tmp")
        temporary.write_bytes(envelope.content)
        temporary.replace(output)
        return "250 Message accepted for audit"


async def main() -> None:
    controller = Controller(
        CaptureHandler(),
        hostname=os.getenv("SMTP_CAPTURE_HOST", "127.0.0.1"),
        port=int(os.getenv("SMTP_CAPTURE_PORT", "8026")),
    )
    controller.start()
    try:
        await asyncio.Event().wait()
    finally:
        controller.stop()


if __name__ == "__main__":
    asyncio.run(main())
