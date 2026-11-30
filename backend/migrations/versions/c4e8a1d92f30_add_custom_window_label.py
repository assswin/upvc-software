"""add custom window label to measurements

Revision ID: c4e8a1d92f30
Revises: b7c2d4e8f901
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c4e8a1d92f30"
down_revision: Union[str, Sequence[str], None] = "b7c2d4e8f901"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "measurements",
        sa.Column("custom_label", sa.String(length=50), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("measurements", "custom_label")
