"""wait alert subscriptions (push notifications)

Revision ID: 003
Revises: 002
Create Date: 2026-12-18
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "003"
down_revision: Union[str, None] = "002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "alert_subscriptions",
        sa.Column("id", sa.Integer(), autoincrement=True, primary_key=True),
        sa.Column("channel", sa.String(10), nullable=False),
        sa.Column("target", sa.Text(), nullable=False),
        sa.Column("owner_key", sa.String(64), nullable=False),
        sa.Column("port_id", sa.Integer(), sa.ForeignKey("ports_of_entry.id", ondelete="CASCADE"), nullable=False),
        sa.Column("lane_type_id", sa.Integer(), sa.ForeignKey("lane_types.id", ondelete="CASCADE"), nullable=False),
        sa.Column("threshold_minutes", sa.Integer(), nullable=False),
        sa.Column("repeat", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("armed", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("locale", sa.String(5), nullable=False, server_default="en"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("last_notified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("owner_key", "port_id", "lane_type_id", name="uq_alert_owner_port_lane"),
    )
    op.create_index("idx_alert_owner", "alert_subscriptions", ["owner_key"])


def downgrade() -> None:
    op.drop_index("idx_alert_owner", table_name="alert_subscriptions")
    op.drop_table("alert_subscriptions")
