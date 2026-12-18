"""port area, plus hours, status and construction notice from CBP

Revision ID: 002
Revises: 001
Create Date: 2026-12-18
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "002"
down_revision: Union[str, None] = "001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("ports_of_entry", sa.Column("area", sa.String(50), nullable=True))
    op.add_column("ports_of_entry", sa.Column("hours", sa.String(100), nullable=True))
    op.add_column("ports_of_entry", sa.Column("port_status", sa.String(30), nullable=True))
    op.add_column("ports_of_entry", sa.Column("construction_notice", sa.Text(), nullable=True))
    op.add_column("ports_of_entry", sa.Column("status_updated_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("ports_of_entry", "status_updated_at")
    op.drop_column("ports_of_entry", "construction_notice")
    op.drop_column("ports_of_entry", "port_status")
    op.drop_column("ports_of_entry", "hours")
    op.drop_column("ports_of_entry", "area")
