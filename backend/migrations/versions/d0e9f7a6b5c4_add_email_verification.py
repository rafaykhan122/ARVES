"""Add email verification state and hashed verification tokens."""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d0e9f7a6b5c4"
down_revision: Union[str, Sequence[str], None] = "c9d8e7f6a5b4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("email_verification_status", sa.String(length=20), nullable=True))
    op.add_column("users", sa.Column("email_verified_at", sa.DateTime(timezone=True), nullable=True))
    op.execute(sa.text("UPDATE users SET email_verification_status = 'legacy' WHERE email_verification_status IS NULL"))
    op.alter_column("users", "email_verification_status", nullable=False)
    op.create_check_constraint(
        "ck_users_email_verification_status",
        "users",
        "email_verification_status IN ('legacy', 'pending', 'verified')",
    )
    op.create_table(
        "email_verification_tokens",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("intended_email", sa.String(length=255), nullable=False),
        sa.Column("token_hash", sa.String(length=128), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash", name="email_verification_tokens_token_hash_key"),
    )
    op.create_index("ix_email_verification_tokens_user_id", "email_verification_tokens", ["user_id"])
    op.create_index("ix_email_verification_tokens_token_hash", "email_verification_tokens", ["token_hash"], unique=True)
    op.create_index("ix_email_verification_tokens_user_active", "email_verification_tokens", ["user_id", "consumed_at", "expires_at"])


def downgrade() -> None:
    op.drop_index("ix_email_verification_tokens_user_active", table_name="email_verification_tokens")
    op.drop_index("ix_email_verification_tokens_token_hash", table_name="email_verification_tokens")
    op.drop_index("ix_email_verification_tokens_user_id", table_name="email_verification_tokens")
    op.drop_table("email_verification_tokens")
    op.drop_constraint("ck_users_email_verification_status", "users", type_="check")
    op.drop_column("users", "email_verified_at")
    op.drop_column("users", "email_verification_status")
