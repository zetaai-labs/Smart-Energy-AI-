"""Alert emails over SMTP (Gmail: use a 16-character App Password).

High and critical alerts are emailed to ALERT_EMAIL_TO by one background thread, so a slow
mail server never delays an alert or an API answer. Without SMTP settings nothing is sent.

Try it:  python -m app.services.mailer      (sends one test email to ALERT_EMAIL_TO)
"""
from __future__ import annotations

import html
import logging
import smtplib
import ssl
import sys
from concurrent.futures import ThreadPoolExecutor
from email.message import EmailMessage

from app.config import settings

logger = logging.getLogger("petrosense.mail")

EMAIL_SEVERITIES = ("critical", "high")
COLOURS = {"critical": "#E03131", "high": "#E8590C"}
TIMEOUT_S = 20
ATTEMPTS = 2
_worker = ThreadPoolExecutor(max_workers=1, thread_name_prefix="alert-mail")


def missing_settings() -> list[str]:
    """Names of the settings still needed before emails can be sent."""
    needed = {"SMTP_HOST": settings.smtp_host, "SMTP_USER": settings.smtp_user,
              "SMTP_PASSWORD": settings.smtp_password, "ALERT_EMAIL_TO": settings.alert_recipients}
    return [name for name, value in needed.items() if not value]


def send(subject: str, text: str, html_body: str | None = None) -> None:
    """Send one email to ALERT_EMAIL_TO. Raises when it cannot be sent."""
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = f"PetroSense AI <{settings.smtp_user}>"
    message["To"] = ", ".join(settings.alert_recipients)
    message.set_content(text)
    if html_body:
        message.add_alternative(html_body, subtype="html")

    context = ssl.create_default_context()
    if settings.smtp_port == 465:
        server = smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=TIMEOUT_S, context=context)
    else:
        server = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=TIMEOUT_S)
    with server:
        if settings.smtp_port != 465:
            server.starttls(context=context)
        # Google shows App Passwords with spaces; they are not part of the password
        server.login(settings.smtp_user, settings.smtp_password.replace(" ", ""))
        server.send_message(message)


def alert_email(alert: dict) -> tuple[str, str, str]:
    """(subject, plain text, HTML) for one alert."""
    subject = f"[{alert['severity'].upper()}] {alert['asset_id']}: {alert['title']}"
    rows = [("Asset", f"{alert['asset_id']} ({alert['asset_name']})"), ("Location", alert["location"] or "-"),
            ("Severity", alert["severity"].capitalize()), ("What happened", alert["message"]),
            ("What to do", alert["recommended_action"] or "-"), ("Time", alert["time"])]
    closing = "Open the Alerts Center in PetroSense AI to acknowledge it."
    text = "\n".join(f"{k}: {v}" for k, v in rows) + f"\n\n{closing}\n"
    cells = "".join(
        f'<tr><td style="padding:8px 16px 8px 0;color:#64748B;vertical-align:top;white-space:nowrap">{k}</td>'
        f'<td style="padding:8px 0;color:#1E2239">{html.escape(str(v))}</td></tr>' for k, v in rows)
    body = (
        '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;border:1px solid #E2E5EF;'
        'border-radius:12px;overflow:hidden">'
        f'<div style="background:{COLOURS.get(alert["severity"], "#6366F1")};color:#fff;padding:16px 24px;'
        f'font-size:18px;font-weight:bold">{html.escape(alert["asset_id"])}: {html.escape(alert["title"])}</div>'
        f'<div style="padding:16px 24px"><table style="border-collapse:collapse;font-size:14px">{cells}</table>'
        f'<p style="color:#64748B;font-size:13px">{closing}</p></div></div>')
    return subject, text, body


def _deliver(alert_id: int) -> None:
    from app.db.models import Alert
    from app.db.session import SessionLocal
    from app.services.plant import aware

    try:
        with SessionLocal() as db:
            alert = db.get(Alert, alert_id)
            if alert is None or alert.email_sent or alert.severity not in EMAIL_SEVERITIES:
                return
            subject, text, body = alert_email({
                "severity": alert.severity, "asset_id": alert.asset_id, "asset_name": alert.asset.name,
                "location": alert.asset.location, "title": alert.title, "message": alert.message,
                "recommended_action": alert.recommended_action,
                "time": aware(alert.created_at).strftime("%d %b %Y, %H:%M:%S UTC"),
            })
        for attempt in range(1, ATTEMPTS + 1):
            try:
                send(subject, text, body)
                break
            except smtplib.SMTPAuthenticationError:
                raise  # a wrong password stays wrong
            except (OSError, smtplib.SMTPException):
                if attempt == ATTEMPTS:
                    raise
        with SessionLocal() as db:
            alert = db.get(Alert, alert_id)
            if alert is not None:
                alert.email_sent = True
                db.commit()
        logger.info("Alert #%s emailed to %d recipient(s)", alert_id, len(settings.alert_recipients))
    except Exception as exc:  # noqa: BLE001 - a mail problem must never stop the monitor
        logger.warning("Alert #%s was not emailed: %s", alert_id, explain(exc))


def notify(alert_ids: list[int]) -> None:
    """Email these alerts in the background (only high and critical ones are sent)."""
    if alert_ids and not missing_settings():
        for alert_id in alert_ids:
            _worker.submit(_deliver, alert_id)


def explain(exc: Exception) -> str:
    """A reason a person can act on."""
    if isinstance(exc, (smtplib.SMTPAuthenticationError, smtplib.SMTPServerDisconnected)):
        return "the mail server refused the login. Check SMTP_USER and create a new Gmail App Password."
    if isinstance(exc, smtplib.SMTPRecipientsRefused):
        return "the mail server refused the recipient. Check ALERT_EMAIL_TO."
    if isinstance(exc, OSError) and not isinstance(exc, smtplib.SMTPException):
        return f"cannot reach {settings.smtp_host}:{settings.smtp_port} ({exc})."
    return f"{type(exc).__name__}: {exc}"


def send_test() -> None:
    send("PetroSense AI: test email", "Alert emails are working. High and critical alerts will arrive here.")


if __name__ == "__main__":
    if missing_settings():
        sys.exit("Not sent. Fill these in backend/.env first: " + ", ".join(missing_settings()))
    try:
        send_test()
    except Exception as error:  # noqa: BLE001
        sys.exit("Not sent: " + explain(error))
    print(f"Test email sent to {len(settings.alert_recipients)} recipient(s).")
