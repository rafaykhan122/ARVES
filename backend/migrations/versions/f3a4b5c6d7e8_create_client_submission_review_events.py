"""Create immutable Client submission review events."""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f3a4b5c6d7e8"
down_revision: Union[str, Sequence[str], None] = "e2f3a4b5c6d7"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "client_submission_review_events",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("submission_id", sa.Uuid(), nullable=False),
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("actor_id", sa.Uuid(), nullable=False),
        sa.Column("previous_status", sa.String(length=20), nullable=False),
        sa.Column("new_status", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["submission_id"], ["client_submissions.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_client_submission_review_events_submission_created", "client_submission_review_events", ["submission_id", "created_at"])
    op.create_index("ix_client_submission_review_events_project_created", "client_submission_review_events", ["project_id", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_client_submission_review_events_project_created", table_name="client_submission_review_events")
    op.drop_index("ix_client_submission_review_events_submission_created", table_name="client_submission_review_events")
    op.drop_table("client_submission_review_events")
