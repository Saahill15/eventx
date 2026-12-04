"""Send transactional email through Brevo's HTTP API. Keys come from the environment and are never logged."""

import html as _html
import json
import logging
import os
import urllib.error
import urllib.request
from typing import Optional

log = logging.getLogger("hiveout.mail")

BREVO_URL = "https://api.brevo.com/v3/smtp/email"
BRAND = "#26356F"      # deep indigo, the accent colour of the site
PORCELAIN = "#F5F6FA"


class MailNotConfigured(Exception):
    """No Brevo key or sender address is set."""


class MailFailed(Exception):
    """Brevo could not be reached or refused the message."""


def site_url() -> str:
    return os.getenv("SITE_URL", "http://localhost:3000").rstrip("/")


def send_email(to: str, subject: str, text: str, html: Optional[str] = None) -> None:
    api_key = os.getenv("BREVO_API_KEY", "")
    sender = os.getenv("MAIL_FROM_EMAIL", "")
    if not api_key or not sender:
        # In local development there is no mail service: show the message in the server log instead
        if os.getenv("APP_ENV", "development") == "development":
            log.warning("Email not configured; would have sent to %s: %s\n%s", to, subject, text)
            return
        raise MailNotConfigured("BREVO_API_KEY and MAIL_FROM_EMAIL must be set")

    payload = {
        "sender": {"email": sender, "name": os.getenv("MAIL_FROM_NAME", "HiveOut")},
        "to": [{"email": to}],
        "subject": subject,
        "textContent": text,
    }
    if html:
        payload["htmlContent"] = html
    request = urllib.request.Request(
        BREVO_URL,
        data=json.dumps(payload).encode(),
        headers={"api-key": api_key, "content-type": "application/json", "accept": "application/json"},
        method="POST",
    )
    try:
        urllib.request.urlopen(request, timeout=10).close()
    except (urllib.error.URLError, TimeoutError) as exc:
        raise MailFailed("The email service did not accept the message") from exc


def absolute(link: Optional[str]) -> Optional[str]:
    """A link on the site, made absolute for an email. Full addresses are left as they are."""
    if not link:
        return None
    if link.startswith(("http://", "https://")):
        return link
    return f"{site_url()}{link if link.startswith('/') else '/' + link}"


def render(greeting_name: Optional[str], title: str, body: str, link: Optional[str] = None, action: str = "Open HiveOut",
           footer: Optional[str] = None) -> tuple:
    """
    The plain-text and HTML versions of one message, in the site's look: a greeting, a headline, the message, one button.
    Everything put in is text and is escaped, so a fest name or a reason typed by someone cannot inject markup.
    """
    url = absolute(link)
    hello = f"Hi {greeting_name}," if greeting_name else "Hi,"
    foot = footer or "You get this email because of your HiveOut account."

    text = f"{hello}\n\n{title}\n\n{body}\n"
    if url:
        text += f"\n{action}: {url}\n"
    text += f"\n—\nHiveOut · {foot}\n"

    e = _html.escape
    paragraphs = "".join(f'<p style="margin:0 0 12px;line-height:1.55">{e(p)}</p>' for p in body.split("\n") if p.strip())
    button = (
        f'<p style="margin:20px 0 4px"><a href="{e(url, quote=True)}" style="display:inline-block;background:{BRAND};color:#ffffff;'
        f'text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">{e(action)}</a></p>'
    ) if url else ""
    html = (
        f'<!doctype html><html><body style="margin:0;padding:0;background:{PORCELAIN}">'
        f'<div style="max-width:560px;margin:0 auto;padding:28px 16px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#141826">'
        f'<p style="margin:0 0 18px;font-weight:800;font-size:18px;color:{BRAND}">HiveOut</p>'
        f'<div style="background:#ffffff;border-radius:16px;padding:24px;border:1px solid #e6e8f0">'
        f'<p style="margin:0 0 6px;color:#5b6070">{e(hello)}</p>'
        f'<h1 style="margin:0 0 14px;font-size:20px;line-height:1.3">{e(title)}</h1>'
        f'{paragraphs}{button}</div>'
        f'<p style="margin:16px 4px 0;font-size:12px;color:#7a7f8f;line-height:1.5">{e(foot)}</p>'
        f'</div></body></html>'
    )
    return text, html
