"""
Messages the site sends to people outside a request, such as a password reset link.

The reset link goes only by email (never under the bell: someone else could be signed in). It is sent on the mail threads,
so a slow mail service does not hold up the page. Without a mail service in development it is written to the server log.
"""

import logging
import os

from app import mailer
from app.notices import Outgoing, deliver

log = logging.getLogger("hiveout.notify")
RESET_MINUTES = 30


def site_url() -> str:
    return mailer.site_url()


def show_links_in_responses() -> bool:
    """Development only: hand the link back to the page as well, so it can be tested without email.
    Needs APP_ENV=development to be set explicitly, so a server with no APP_ENV never does this."""
    return os.getenv("APP_ENV") == "development"


def send_password_reset(email: str, link: str) -> None:
    text, html = mailer.render(
        None, "Choose a new password",
        f"Someone asked to reset the password for the HiveOut account {email}. Use the button below to choose a new one. "
        f"The link works for {RESET_MINUTES} minutes and only once.",
        link, "Choose a new password",
        "If you did not ask for this, ignore this email. Your password stays as it is.",
    )
    deliver([Outgoing(to=email, subject="Reset your HiveOut password", text=text, html=html)])
