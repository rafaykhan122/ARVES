"""Add constrained user roles and project membership foundation.

The legacy application stored ``requirements_engineer`` as a free-form role.
Only that known value is normalized. Unknown values abort the migration before
any schema mutation so an operator can classify them safely.
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c9d8e7f6a5b4"
down_revision: Union[str, Sequence[str], None] = "b7c8d9e0f1a2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    legacy_rows = bind.execute(
        sa.text("SELECT role, COUNT(*) FROM users GROUP BY role ORDER BY role")
    ).all()
    allowed_legacy = {"requirements_engineer", "REQUIREMENTS_ENGINEER"}
    ambiguous = [str(role) for role, _count in legacy_rows if role not in allowed_legacy]
    if ambiguous:
        raise RuntimeError(
            "Ambiguous legacy user roles prevent safe migration: "
            + ", ".join(ambiguous)
            + ". Classify these accounts before retrying."
        )

    bind.execute(
        sa.text(
            "UPDATE users SET role = 'REQUIREMENTS_ENGINEER' "
            "WHERE role IN ('requirements_engineer', 'REQUIREMENTS_ENGINEER')"
        )
    )
    op.create_check_constraint(
        "ck_users_role", "users", "role IN ('REQUIREMENTS_ENGINEER', 'CLIENT')"
    )

    op.create_table(
        "project_memberships",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("membership_role", sa.String(length=30), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("membership_role = 'CLIENT'", name="ck_project_memberships_role"),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("project_id", "user_id", name="uq_project_memberships_project_user"),
    )
    op.create_index("ix_project_memberships_project_id", "project_memberships", ["project_id"])
    op.create_index("ix_project_memberships_user_id", "project_memberships", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_project_memberships_user_id", table_name="project_memberships")
    op.drop_index("ix_project_memberships_project_id", table_name="project_memberships")
    op.drop_table("project_memberships")
    op.drop_constraint("ck_users_role", "users", type_="check")
    op.execute(
        sa.text(
            "UPDATE users SET role = 'requirements_engineer' "
            "WHERE role = 'REQUIREMENTS_ENGINEER'"
        )
    )
