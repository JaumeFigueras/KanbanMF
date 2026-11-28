#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""Tests for the TimeEntry ORM model's pause: its default and its constraints."""

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from src.model.time_entry import TimeEntry
from src.model.user import User


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

START = datetime(2026, 1, 16, 9, 0, tzinfo=timezone.utc)


def _make_user(db_session: Session, email: str = "owner@example.com") -> User:
    """Persist and return a user to own the entries."""
    user = User(email=email, display_name="Owner")
    db_session.add(user)
    db_session.commit()
    return user


def _entry(user: User, **kwargs) -> TimeEntry:
    """Return a transient entry of an hour, overridden by kwargs."""
    defaults = dict(
        user_id=user.id,
        started_at=START,
        ended_at=START + timedelta(hours=1),
        board_name="Board",
        card_name="Card",
        labels=[],
    )
    defaults.update(kwargs)
    return TimeEntry(**defaults)


# ---------------------------------------------------------------------------
# 01 – An entry isn't paused unless told so
# ---------------------------------------------------------------------------

def test_time_entry_01(db_session: Session) -> None:
    """
    Verify a new entry, running or ended, is stored as not paused.

    Parameters
    ----------
    db_session : Session
        SQLAlchemy session connected to a clean test database.

    Raises
    ------
    AssertionError
        If either entry comes back paused.
    """
    user = _make_user(db_session)
    ended = _entry(user)
    running = _entry(user, started_at=START + timedelta(hours=2), ended_at=None)
    db_session.add_all([ended, running])
    db_session.commit()
    db_session.refresh(ended)
    db_session.refresh(running)

    assert ended.paused is False
    assert running.paused is False


# ---------------------------------------------------------------------------
# 02 – Only an ended entry can be paused
# ---------------------------------------------------------------------------

def test_time_entry_02(db_session: Session) -> None:
    """
    Verify the database refuses a paused entry with no end: pausing is what
    ends it.

    Parameters
    ----------
    db_session : Session
        SQLAlchemy session connected to a clean test database.

    Raises
    ------
    AssertionError
        If the insert does not raise an IntegrityError.
    """
    user = _make_user(db_session)
    db_session.add(_entry(user, ended_at=None, paused=True))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


# ---------------------------------------------------------------------------
# 03 – One paused entry per user
# ---------------------------------------------------------------------------

def test_time_entry_03(db_session: Session) -> None:
    """
    Verify a user can have only one paused entry, while another user can
    have one of their own.

    Parameters
    ----------
    db_session : Session
        SQLAlchemy session connected to a clean test database.

    Raises
    ------
    AssertionError
        If the second paused entry of the same user does not raise an
        IntegrityError, or the other user's is refused.
    """
    user = _make_user(db_session)
    other = _make_user(db_session, "other@example.com")
    db_session.add_all([_entry(user, paused=True), _entry(other, paused=True)])
    db_session.commit()

    later = START + timedelta(hours=2)
    db_session.add(_entry(user, started_at=later, ended_at=later + timedelta(hours=1), paused=True))
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()
