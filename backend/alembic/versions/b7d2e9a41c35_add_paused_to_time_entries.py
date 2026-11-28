"""add paused to time entries

The time tracker's Pause ends the running entry and marks it paused, so that
Continue can start a copy of it after the break — after a reload, or from
another device, too. Only an ended entry can be paused, and a user has at
most one paused entry, both enforced here like the running entry.

Revision ID: b7d2e9a41c35
Revises: 1f834ef99eb1
Create Date: 2026-11-28 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'b7d2e9a41c35'
down_revision: Union[str, Sequence[str], None] = '1f834ef99eb1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column(
        'time_entries',
        sa.Column(
            'paused',
            sa.Boolean(),
            nullable=False,
            server_default='false',
            comment='Ended by Pause, and not yet continued or ended: Continue starts a copy of it.',
        ),
    )
    op.create_check_constraint(
        'ck_time_entries_paused_has_ended',
        'time_entries',
        'NOT paused OR ended_at IS NOT NULL',
    )
    op.create_index(
        'ux_time_entries_one_paused_per_user',
        'time_entries',
        ['user_id'],
        unique=True,
        postgresql_where=sa.text('paused'),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index('ux_time_entries_one_paused_per_user', table_name='time_entries')
    op.drop_constraint('ck_time_entries_paused_has_ended', 'time_entries', type_='check')
    op.drop_column('time_entries', 'paused')
