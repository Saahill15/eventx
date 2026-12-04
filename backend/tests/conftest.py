import os

# Must be set before app.auth.jwt is imported (it refuses to load without a strong key).
os.environ.setdefault("SECRET_KEY", "test-only-secret-key-not-used-anywhere-else-0123456789")

# Password hashing is deliberately slow. Tests make hundreds of accounts, so they use the cheapest cost (production always uses 12).
os.environ.setdefault("BCRYPT_ROUNDS", "4")

# Notification emails go out on threads after a commit. Tests send them at once, so a test can see what was sent.
os.environ.setdefault("MAIL_SYNC", "1")
# No reminder loop in tests: a test runs the reminders itself when it wants them.
os.environ.setdefault("REMINDERS", "off")


import pytest  # noqa: E402


@pytest.fixture(autouse=True)
def payment_gateway_off():
    """Whatever keys the developer has in .env, tests run with online payment off unless a test turns it on with a fake."""
    from app import cashfree
    cashfree._override = False
    yield
    cashfree._override = None


@pytest.fixture
def outbox(monkeypatch):
    """Every notification email sent during the test, as (to, subject, text)."""
    from app import mailer
    sent = []
    monkeypatch.setattr(mailer, "send_email", lambda to, subject, text, html=None: sent.append((to, subject, text)))
    return sent
