"""create requirements table

Revision ID: a1b2c3d4e5f6
Revises: 8e7f6a5b4c3d
Create Date: 2026-12-03

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, Sequence[str], None] = "8e7f6a5b4c3d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create requirements without altering existing tables."""
    op.create_table(
        "requirements",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("requirement_code", sa.String(length=30), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("requirement_type", sa.String(length=30), nullable=False),
        sa.Column("priority", sa.String(length=20), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "requirement_type IN ('functional', 'non_functional', 'business_rule', 'constraint')",
            name="ck_requirements_type"
        ),
        sa.CheckConstraint(
            "priority IN ('low', 'medium', 'high', 'critical')",
            name="ck_requirements_priority"
        ),
        sa.CheckConstraint(
            "status IN ('draft', 'under_review', 'approved', 'rejected')",
            name="ck_requirements_status"
        ),
        sa.ForeignKeyConstraint(
            ["created_by"],
            ["users.id"],
            ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["project_id"],
            ["projects.id"],
            ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "project_id",
            "requirement_code",
            name="uq_requirements_project_code"
        )
    )
    op.create_index(
        "ix_requirements_project_created_at",
        "requirements",
        ["project_id", "created_at"],
        unique=False
    )
    op.create_index(
        "ix_requirements_project_type",
        "requirements",
        ["project_id", "requirement_type"],
        unique=False
    )
    op.create_index(
        "ix_requirements_project_priority",
        "requirements",
        ["project_id", "priority"],
        unique=False
    )
    op.create_index(
        "ix_requirements_project_status",
        "requirements",
        ["project_id", "status"],
        unique=False
    )


def downgrade() -> None:
    """Remove only the requirements table created by this revision."""
    op.drop_index("ix_requirements_project_status", table_name="requirements")
    op.drop_index("ix_requirements_project_priority", table_name="requirements")
    op.drop_index("ix_requirements_project_type", table_name="requirements")
    op.drop_index("ix_requirements_project_created_at", table_name="requirements")
    op.drop_table("requirements")
