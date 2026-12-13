import os
import smtplib
from email.message import EmailMessage
from html import escape


def _smtp_auth_enabled(username: str | None) -> bool:
    configured = os.getenv("SMTP_AUTH_ENABLED")
    if configured is None:
        return bool(username)
    return configured.strip().lower() in {"1", "true", "yes", "on"}


def _send_message(message: EmailMessage) -> None:
    host = os.getenv("SMTP_HOST")
    port = int(os.getenv("SMTP_PORT", "587"))
    username = os.getenv("SMTP_USERNAME")
    password = os.getenv("SMTP_PASSWORD")
    use_ssl = os.getenv("SMTP_USE_SSL", "false").strip().lower() == "true"
    use_tls = os.getenv("SMTP_USE_TLS", "true").strip().lower() == "true"
    auth_enabled = _smtp_auth_enabled(username)
    if not host or not message["From"]:
        raise RuntimeError("SMTP host and sender are required")
    if auth_enabled and not username:
        raise RuntimeError("SMTP_AUTH_ENABLED=true requires SMTP_USERNAME")
    smtp_type = smtplib.SMTP_SSL if use_ssl else smtplib.SMTP
    with smtp_type(host, port, timeout=10) as smtp:
        if use_tls and not use_ssl:
            smtp.starttls()
        if auth_enabled:
            smtp.login(username, password or "")
        smtp.send_message(message)


def _base_message(subject: str, sender: str, recipient: str) -> EmailMessage:
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = os.getenv("SMTP_FROM_NAME", "ARVES") + f" <{sender}>"
    message["To"] = recipient
    return message


def send_password_reset_email(recipient: str, token: str, expires_minutes: int) -> bool:
    sender = os.getenv("SMTP_FROM_EMAIL")
    if not sender or not os.getenv("SMTP_HOST"):
        return False
    frontend_base = os.getenv("FRONTEND_BASE_URL", "http://localhost:3000").rstrip("/")
    message = _base_message("Reset your ARVES password", sender, recipient)
    message.set_content(f"Use this secure ARVES password reset link within {expires_minutes} minutes:\n\n{frontend_base}/reset-password?token={token}\n\nIf you did not request this, you can ignore this email.")
    _send_message(message)
    return True


def send_email_verification_email(recipient: str, token: str, expires_minutes: int) -> bool:
    sender = os.getenv("SMTP_FROM_EMAIL")
    if not sender or not os.getenv("SMTP_HOST"):
        return False
    frontend_base = os.getenv("FRONTEND_BASE_URL", "http://localhost:3000").rstrip("/")
    link = f"{frontend_base}/verify-email?token={token}"
    message = _base_message("Verify your ARVES email address", sender, recipient)
    message.set_content(f"Welcome to ARVES. Confirm your email address within {expires_minutes} minutes:\n\n{link}\n\nIf you did not create this account, you can ignore this email.")
    message.add_alternative(f"<html><body><h2>Verify your ARVES email address</h2><p>Confirm your email address to activate your ARVES Requirements Engineer account.</p><p><a href=\"{link}\">Verify email address</a></p><p>This secure link expires in {expires_minutes} minutes. If you did not create this account, you can ignore this email.</p></body></html>", subtype="html")
    _send_message(message)
    return True


def send_project_invitation_email(recipient: str, token: str, expires_hours: int, inviter_name: str, project_name: str) -> bool:
    sender = os.getenv("SMTP_FROM_EMAIL")
    if not sender or not os.getenv("SMTP_HOST"):
        return False
    frontend_base = os.getenv("FRONTEND_BASE_URL", "http://localhost:3000").rstrip("/")
    link = f"{frontend_base}/invite/accept#token={token}"
    message = _base_message(f"You are invited to {project_name} on ARVES", sender, recipient)
    message.set_content(f"{inviter_name} invited you to join {project_name} on ARVES as a Client. Open the link to review and explicitly accept your invitation. This invitation expires in {expires_hours} hours.\n\n{link}\n\nIf you did not expect this invitation, ignore this email.")
    inviter_name, project_name = escape(inviter_name), escape(project_name)
    message.add_alternative(f"<html><body><h2>ARVES Client invitation</h2><p>{inviter_name} invited you to join <strong>{project_name}</strong> as a Client.</p><p>Open the link to review and explicitly accept your invitation.</p><p>This invitation expires in {expires_hours} hours.</p><p><a href=\"{link}\">View invitation</a></p><p>If you did not expect this invitation, ignore this email.</p></body></html>", subtype="html")
    _send_message(message)
    return True
