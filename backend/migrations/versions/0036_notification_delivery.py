"""notifications by email: each person's email choices, a link on every notice, announcements seen, and event reminders sent

Revision ID: 0036
Revises: 0035
"""
from alembic import op
import sqlalchemy as sa

revision = "0036"
down_revision = "0035"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("users") as b:
        b.add_column(sa.Column("email_prefs", sa.JSON(), nullable=True))
        b.add_column(sa.Column("announcements_seen_at", sa.DateTime(), nullable=True))
    with op.batch_alter_table("account_notices") as b:
        b.add_column(sa.Column("link", sa.String(300), nullable=True))
    with op.batch_alter_table("events") as b:
        b.add_column(sa.Column("reminder_sent_at", sa.DateTime(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("events") as b:
        b.drop_column("reminder_sent_at")
    with op.batch_alter_table("account_notices") as b:
        b.drop_column("link")
    with op.batch_alter_table("users") as b:
        b.drop_column("announcements_seen_at")
        b.drop_column("email_prefs")
