"""a promo video link on each fest, played muted on the home page spotlight

Revision ID: 0035
Revises: 0034
"""
from alembic import op
import sqlalchemy as sa

revision = "0035"
down_revision = "0034"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("fests") as b:
        b.add_column(sa.Column("promo_video_url", sa.String(500), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("fests") as b:
        b.drop_column("promo_video_url")
