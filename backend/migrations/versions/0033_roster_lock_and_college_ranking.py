"""roster lock is off by default; colleges can be ranked by how many people they entered

Revision ID: 0033
Revises: 0032
"""
from alembic import op
import sqlalchemy as sa

revision = "0033"
down_revision = "0032"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Only the default for new fests changes; fests that already chose a setting keep it.
    with op.batch_alter_table("contingent_settings") as b:
        b.alter_column("lock_roster_after_close", existing_type=sa.Boolean(), existing_nullable=False, server_default="0")
    with op.batch_alter_table("competition_settings") as b:
        b.add_column(sa.Column("college_ranking_basis", sa.String(14), nullable=False, server_default="points"))


def downgrade() -> None:
    with op.batch_alter_table("competition_settings") as b:
        b.drop_column("college_ranking_basis")
    with op.batch_alter_table("contingent_settings") as b:
        b.alter_column("lock_roster_after_close", existing_type=sa.Boolean(), existing_nullable=False, server_default="1")
