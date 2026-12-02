"""digital passes for visiting colleges' delegates: a pass code and gate check-in on each person on a roster

Revision ID: 0034
Revises: 0033
"""
import uuid

from alembic import op
import sqlalchemy as sa

revision = "0034"
down_revision = "0033"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("contingent_members") as b:
        b.add_column(sa.Column("pass_code", sa.String(64), nullable=True))
        b.add_column(sa.Column("checked_in", sa.Boolean(), nullable=False, server_default="0"))
        b.add_column(sa.Column("checked_in_at", sa.DateTime(), nullable=True))
        b.add_column(sa.Column("checked_in_by", sa.Integer(), sa.ForeignKey("users.id", name="fk_member_checked_in_by"), nullable=True))
    conn = op.get_bind()
    for (member_id,) in conn.execute(sa.text("SELECT id FROM contingent_members")).fetchall():
        conn.execute(sa.text("UPDATE contingent_members SET pass_code = :c WHERE id = :i"), {"c": uuid.uuid4().hex, "i": member_id})
    op.create_index("ix_contingent_members_pass_code", "contingent_members", ["pass_code"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_contingent_members_pass_code", table_name="contingent_members")
    with op.batch_alter_table("contingent_members") as b:
        b.drop_column("checked_in_by")
        b.drop_column("checked_in_at")
        b.drop_column("checked_in")
        b.drop_column("pass_code")
