"""Create project-scoped Client requirements intake submissions."""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e2f3a4b5c6d7"
down_revision: Union[str, Sequence[str], None] = "d1f0a8b7c6d5"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "client_submissions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("client_user_id", sa.Uuid(), nullable=False),
        sa.Column("business_problem", sa.Text(), nullable=True),
        sa.Column("project_objectives", sa.Text(), nullable=True),
        sa.Column("target_users", sa.Text(), nullable=True),
        sa.Column("expected_features", sa.Text(), nullable=True),
        sa.Column("business_rules", sa.Text(), nullable=True),
        sa.Column("constraints", sa.Text(), nullable=True),
        sa.Column("additional_context", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["client_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("project_id", "client_user_id", name="uq_client_submissions_project_client"),
        sa.CheckConstraint("status IN ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'REVIEWED')", name="ck_client_submissions_status"),
    )
    op.create_index("ix_client_submissions_project_status", "client_submissions", ["project_id", "status"])
    op.create_index("ix_client_submissions_client", "client_submissions", ["client_user_id"])


def downgrade() -> None:
    op.drop_index("ix_client_submissions_client", table_name="client_submissions")
    op.drop_index("ix_client_submissions_project_status", table_name="client_submissions")
    op.drop_table("client_submissions")
