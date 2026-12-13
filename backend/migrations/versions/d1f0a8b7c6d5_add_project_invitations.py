"""Add engineer-managed project invitations."""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "d1f0a8b7c6d5"
down_revision: Union[str, Sequence[str], None] = "d0e9f7a6b5c4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "project_invitations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("inviter_id", sa.Uuid(), nullable=False),
        sa.Column("recipient_email", sa.String(length=255), nullable=False),
        sa.Column("intended_role", sa.String(length=30), nullable=False),
        sa.Column("token_hash", sa.String(length=128), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("delivery_status", sa.String(length=20), nullable=False),
        sa.Column("delivery_error", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["inviter_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash", name="uq_project_invitations_token_hash"),
        sa.CheckConstraint("intended_role = 'CLIENT'", name="ck_project_invitations_role"),
        sa.CheckConstraint("status IN ('pending','accepted','expired','revoked')", name="ck_project_invitations_status"),
        sa.CheckConstraint("delivery_status IN ('pending','accepted','failed')", name="ck_project_invitations_delivery_status"),
    )
    op.create_index("ix_project_invitations_project_status", "project_invitations", ["project_id", "status"])
    op.create_index("ix_project_invitations_token_hash", "project_invitations", ["token_hash"], unique=True)
    op.create_index("ix_project_invitations_recipient_active", "project_invitations", ["project_id", "recipient_email", "status"])
    op.create_index(
        "uq_project_invitations_active_recipient",
        "project_invitations",
        ["project_id", "recipient_email"],
        unique=True,
        postgresql_where=sa.text("status = 'pending'"),
    )


def downgrade() -> None:
    op.drop_index("uq_project_invitations_active_recipient", table_name="project_invitations")
    op.drop_index("ix_project_invitations_recipient_active", table_name="project_invitations")
    op.drop_index("ix_project_invitations_token_hash", table_name="project_invitations")
    op.drop_index("ix_project_invitations_project_status", table_name="project_invitations")
    op.drop_table("project_invitations")
