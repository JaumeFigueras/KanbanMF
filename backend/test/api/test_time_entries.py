#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""Tests for the /api/v1/time-entries endpoints."""

import uuid
from datetime import datetime, timedelta, timezone

import pytest
import pytest_asyncio
from sqlalchemy import delete as sqlalchemy_delete, func, select, update

from src.model.board import Board
from src.model.board_list import BoardList
from src.model.card import Card
from src.model.label import Label
from src.model.time_entry import TimeEntry
from src.model.user import User


@pytest_asyncio.fixture
async def tracked_card(db_session_async, test_user: User) -> Card:
    """A labelled card on a board owned by test_user, to track time against."""
    board = Board(owner_id=test_user.id, name="Board")
    db_session_async.add(board)
    await db_session_async.flush()

    board_list = BoardList(board_id=board.id, name="List")
    label = Label(board_id=board.id, name="Urgent", color="#ff0000", position=0)
    db_session_async.add_all([board_list, label])
    await db_session_async.flush()

    card = Card(list_id=board_list.id, creator_id=test_user.id, name="Card", labels=[label])
    db_session_async.add(card)
    await db_session_async.commit()
    await db_session_async.refresh(card)
    return card


def _start_body(card: Card, board_id, list_id) -> dict:
    return {
        "board_id": str(board_id),
        "list_id": str(list_id),
        "card_id": str(card.id),
    }


async def _ids(db_session_async, card: Card) -> tuple:
    result = await db_session_async.execute(
        select(BoardList).where(BoardList.id == card.list_id)
    )
    board_list = result.scalar_one()
    return board_list.board_id, board_list.id


@pytest.mark.asyncio
async def test_time_entries_01(
    client, db_session_async, tracked_card: Card, auth_headers: dict[str, str]
) -> None:
    """
    Verify POST /start copies the board name, card name and labels onto the
    entry, and that the copy survives renaming and relabelling the card.

    Parameters
    ----------
    client : AsyncClient
        HTTP client wired to the FastAPI app, using the test database.
    db_session_async : AsyncSession
        Session used to mutate the card behind the API's back.
    tracked_card : Card
        The card being tracked.
    auth_headers : dict[str, str]
        Bearer token header for the card's owner.
    """
    board_id, list_id = await _ids(db_session_async, tracked_card)
    r = await client.post(
        "/api/v1/time-entries/start",
        json=_start_body(tracked_card, board_id, list_id),
        headers=auth_headers,
    )
    assert r.status_code == 201
    entry = r.json()
    assert entry["board_name"] == "Board"
    assert entry["card_name"] == "Card"
    assert entry["labels"] == [{"name": "Urgent", "color": "#ff0000"}]
    assert entry["ended_at"] is None

    # The snapshot is a copy: changing the card must not change the record.
    tracked_card.name = "Renamed"
    tracked_card.labels = []
    await db_session_async.commit()

    r = await client.get("/api/v1/time-entries", headers=auth_headers)
    assert r.status_code == 200
    assert r.json()[0]["card_name"] == "Card"
    assert r.json()[0]["labels"] == [{"name": "Urgent", "color": "#ff0000"}]


@pytest.mark.asyncio
async def test_time_entries_02(
    client, db_session_async, tracked_card: Card, auth_headers: dict[str, str]
) -> None:
    """
    Verify a second /start is refused while one entry is still running, and
    that stopping the first one frees the slot.

    Parameters
    ----------
    client : AsyncClient
        HTTP client wired to the FastAPI app, using the test database.
    db_session_async : AsyncSession
        Session used to resolve the card's board and list ids.
    tracked_card : Card
        The card being tracked.
    auth_headers : dict[str, str]
        Bearer token header for the card's owner.
    """
    board_id, list_id = await _ids(db_session_async, tracked_card)
    body = _start_body(tracked_card, board_id, list_id)

    first = await client.post("/api/v1/time-entries/start", json=body, headers=auth_headers)
    assert first.status_code == 201

    second = await client.post("/api/v1/time-entries/start", json=body, headers=auth_headers)
    assert second.status_code == 409

    entry_id = first.json()["id"]
    stopped = await client.post(f"/api/v1/time-entries/{entry_id}/stop", headers=auth_headers)
    assert stopped.status_code == 200
    assert stopped.json()["ended_at"] is not None

    # Already ended: stopping it again is a conflict, not a silent no-op.
    again = await client.post(f"/api/v1/time-entries/{entry_id}/stop", headers=auth_headers)
    assert again.status_code == 409

    third = await client.post("/api/v1/time-entries/start", json=body, headers=auth_headers)
    assert third.status_code == 201


@pytest.mark.asyncio
async def test_time_entries_03(
    client, db_session_async, tracked_card: Card, auth_headers: dict[str, str]
) -> None:
    """
    Verify a manually recorded entry is created, that end must be after
    start, and that the from/to filter bounds the listing.

    Parameters
    ----------
    client : AsyncClient
        HTTP client wired to the FastAPI app, using the test database.
    db_session_async : AsyncSession
        Session used to resolve the card's board and list ids.
    tracked_card : Card
        The card the entries are recorded against.
    auth_headers : dict[str, str]
        Bearer token header for the card's owner.
    """
    board_id, list_id = await _ids(db_session_async, tracked_card)
    body = _start_body(tracked_card, board_id, list_id)

    january = datetime(2026, 1, 10, 9, 0, tzinfo=timezone.utc)
    r = await client.post(
        "/api/v1/time-entries",
        json={**body, "started_at": january.isoformat(),
              "ended_at": (january + timedelta(hours=2)).isoformat()},
        headers=auth_headers,
    )
    assert r.status_code == 201

    february = datetime(2026, 2, 10, 9, 0, tzinfo=timezone.utc)
    r = await client.post(
        "/api/v1/time-entries",
        json={**body, "started_at": february.isoformat(),
              "ended_at": (february + timedelta(hours=1)).isoformat()},
        headers=auth_headers,
    )
    assert r.status_code == 201

    backwards = await client.post(
        "/api/v1/time-entries",
        json={**body, "started_at": february.isoformat(),
              "ended_at": january.isoformat()},
        headers=auth_headers,
    )
    assert backwards.status_code == 422

    r = await client.get(
        "/api/v1/time-entries",
        params={"from": "2026-01-01T00:00:00+00:00", "to": "2026-02-01T00:00:00+00:00"},
        headers=auth_headers,
    )
    assert r.status_code == 200
    # Compared as instants: Postgres hands timestamptz back in the server's
    # own timezone, which need not be UTC.
    returned = [datetime.fromisoformat(e["started_at"]) for e in r.json()]
    assert returned == [january]

    r = await client.get("/api/v1/time-entries/years", headers=auth_headers)
    assert r.json() == [2026]


@pytest.mark.asyncio
async def test_time_entries_04(
    client, db_session_async, tracked_card: Card, auth_headers: dict[str, str]
) -> None:
    """
    Verify an entry can be edited and deleted, and that a card whose board
    the caller cannot see is refused as a snapshot source.

    Parameters
    ----------
    client : AsyncClient
        HTTP client wired to the FastAPI app, using the test database.
    db_session_async : AsyncSession
        Session used to create the other user's board.
    tracked_card : Card
        The card the entry is recorded against.
    auth_headers : dict[str, str]
        Bearer token header for the card's owner.
    """
    board_id, list_id = await _ids(db_session_async, tracked_card)
    start = datetime(2026, 3, 1, 8, 0, tzinfo=timezone.utc)
    created = await client.post(
        "/api/v1/time-entries",
        json={"board_id": str(board_id), "list_id": str(list_id), "card_id": str(tracked_card.id),
              "started_at": start.isoformat(), "ended_at": (start + timedelta(hours=1)).isoformat()},
        headers=auth_headers,
    )
    entry_id = created.json()["id"]

    # The snapshot text is editable on its own — the only way to fix an entry
    # whose card has since been deleted.
    r = await client.patch(
        f"/api/v1/time-entries/{entry_id}",
        json={"card_name": "Corrected", "ended_at": (start + timedelta(hours=3)).isoformat()},
        headers=auth_headers,
    )
    assert r.status_code == 200
    assert r.json()["card_name"] == "Corrected"

    r = await client.patch(
        f"/api/v1/time-entries/{entry_id}",
        json={"ended_at": (start - timedelta(hours=1)).isoformat()},
        headers=auth_headers,
    )
    assert r.status_code == 422

    # A board the caller has no access to can't be used as a snapshot source.
    other = User(email="other@example.com", display_name="Other", is_verified=True)
    db_session_async.add(other)
    await db_session_async.flush()
    other_board = Board(owner_id=other.id, name="Theirs")
    db_session_async.add(other_board)
    await db_session_async.flush()
    other_list = BoardList(board_id=other_board.id, name="List")
    db_session_async.add(other_list)
    await db_session_async.flush()
    other_card = Card(list_id=other_list.id, creator_id=other.id, name="Theirs")
    db_session_async.add(other_card)
    await db_session_async.commit()

    r = await client.post(
        "/api/v1/time-entries/start",
        json={"board_id": str(other_board.id), "list_id": str(other_list.id),
              "card_id": str(other_card.id)},
        headers=auth_headers,
    )
    assert r.status_code == 403

    r = await client.delete(f"/api/v1/time-entries/{entry_id}", headers=auth_headers)
    assert r.status_code == 204
    remaining = await db_session_async.execute(select(TimeEntry))
    assert remaining.scalars().all() == []


@pytest.mark.asyncio
async def test_time_entries_05(
    client, db_session_async, tracked_card: Card, auth_headers: dict[str, str]
) -> None:
    """
    Verify a task started just after the previous one ended takes that end as
    its start, so no phantom gap is left behind, and that a real break, a
    first-ever task and a future end time are all left alone.

    Parameters
    ----------
    client : AsyncClient
        HTTP client wired to the FastAPI app, using the test database.
    db_session_async : AsyncSession
        Session used to plant the preceding entry with a chosen end time.
    tracked_card : Card
        The card being tracked.
    auth_headers : dict[str, str]
        Bearer token header for the card's owner.
    """
    board_id, list_id = await _ids(db_session_async, tracked_card)
    body = _start_body(tracked_card, board_id, list_id)

    async def _previous(ended_ago: timedelta) -> datetime:
        """Replace the user's history with one entry ending `ended_ago` from now."""
        await db_session_async.execute(sqlalchemy_delete(TimeEntry))
        end = datetime.now(timezone.utc) - ended_ago
        db_session_async.add(TimeEntry(
            user_id=tracked_card.creator_id,
            started_at=end - timedelta(hours=1),
            ended_at=end,
            board_name="Board",
            card_name="Previous",
            labels=[],
        ))
        await db_session_async.commit()
        return end

    async def _start_and_stop() -> datetime:
        r = await client.post("/api/v1/time-entries/start", json=body, headers=auth_headers)
        assert r.status_code == 201
        started = datetime.fromisoformat(r.json()["started_at"])
        await client.post(f"/api/v1/time-entries/{r.json()['id']}/stop", headers=auth_headers)
        return started

    # A minute-old gap is an artefact of the clicking: closed.
    end = await _previous(timedelta(minutes=1))
    assert await _start_and_stop() == end

    # Just inside the five-minute window (not exactly on it: the clock moves
    # between planting the entry and the request, so an exact boundary test
    # would race).
    end = await _previous(timedelta(minutes=4, seconds=50))
    assert await _start_and_stop() == end

    # Just outside it: recorded as it happened.
    end = await _previous(timedelta(minutes=5, seconds=30))
    assert await _start_and_stop() > end + timedelta(minutes=5)

    # A real break is a real break.
    end = await _previous(timedelta(minutes=30))
    assert await _start_and_stop() > end + timedelta(minutes=29)

    # An entry whose end lies in the future (manually recorded) must not drag
    # the new task's start backwards — or forwards.
    end = await _previous(timedelta(minutes=-10))
    started = await _start_and_stop()
    assert started < end

    # Nothing to snap to on the very first task.
    await db_session_async.execute(sqlalchemy_delete(TimeEntry))
    await db_session_async.commit()
    before = datetime.now(timezone.utc)
    assert await _start_and_stop() >= before


@pytest.mark.asyncio
async def test_time_entries_06(
    client, db_session_async, tracked_card: Card, auth_headers: dict[str, str]
) -> None:
    """
    Verify the comment can be written when starting or adding an entry and
    changed or removed afterwards, and that a blank one is stored as no
    comment at all.

    Parameters
    ----------
    client : AsyncClient
        HTTP client wired to the FastAPI app, using the test database.
    db_session_async : AsyncSession
        Session used to resolve the card's board and list ids.
    tracked_card : Card
        The card the entries are recorded against.
    auth_headers : dict[str, str]
        Bearer token header for the card's owner.
    """
    board_id, list_id = await _ids(db_session_async, tracked_card)

    # Written when the timer is started, and surrounding whitespace dropped.
    body = _start_body(tracked_card, board_id, list_id) | {"comment": "  Reviewing the TFE  "}
    r = await client.post("/api/v1/time-entries/start", json=body, headers=auth_headers)
    assert r.status_code == 201
    running_id = r.json()["id"]
    assert r.json()["comment"] == "Reviewing the TFE"

    # Stopping the entry leaves the note alone.
    r = await client.post(f"/api/v1/time-entries/{running_id}/stop", headers=auth_headers)
    assert r.json()["comment"] == "Reviewing the TFE"

    # Written when a stretch of work is added after the fact.
    start = datetime(2026, 3, 1, 8, 0, tzinfo=timezone.utc)
    created = await client.post(
        "/api/v1/time-entries",
        json={"board_id": str(board_id), "list_id": str(list_id), "card_id": str(tracked_card.id),
              "started_at": start.isoformat(), "ended_at": (start + timedelta(hours=1)).isoformat(),
              "comment": "Wrote up the meeting"},
        headers=auth_headers,
    )
    assert created.status_code == 201
    entry_id = created.json()["id"]
    assert created.json()["comment"] == "Wrote up the meeting"

    # Omitting it entirely means no note.
    r = await client.patch(
        f"/api/v1/time-entries/{entry_id}",
        json={"card_name": "Corrected"},
        headers=auth_headers,
    )
    assert r.json()["comment"] == "Wrote up the meeting"

    r = await client.patch(
        f"/api/v1/time-entries/{entry_id}",
        json={"comment": "Wrote it up properly"},
        headers=auth_headers,
    )
    assert r.status_code == 200
    assert r.json()["comment"] == "Wrote it up properly"

    # A blank note is how the field gets cleared — there's no separate call.
    r = await client.patch(
        f"/api/v1/time-entries/{entry_id}",
        json={"comment": "   "},
        headers=auth_headers,
    )
    assert r.status_code == 200
    assert r.json()["comment"] is None

    stored = await db_session_async.execute(
        select(TimeEntry.comment).where(TimeEntry.id == uuid.UUID(entry_id))
    )
    assert stored.scalar_one() is None

    # Nothing written at all is the same "no comment".
    r = await client.post(
        "/api/v1/time-entries",
        json={"board_id": str(board_id), "list_id": str(list_id), "card_id": str(tracked_card.id),
              "started_at": (start + timedelta(days=1)).isoformat(),
              "ended_at": (start + timedelta(days=1, hours=1)).isoformat()},
        headers=auth_headers,
    )
    assert r.status_code == 201
    assert r.json()["comment"] is None


@pytest.mark.asyncio
async def test_time_entries_07(
    client, db_session_async, tracked_card: Card, auth_headers: dict[str, str]
) -> None:
    """
    Verify the last-end lookup returns the latest end among the caller's
    finished entries — ignoring a running entry and other users' entries —
    and null when there is none.

    Parameters
    ----------
    client : AsyncClient
        HTTP client wired to the FastAPI app, using the test database.
    db_session_async : AsyncSession
        Session used to plant entries with chosen times.
    tracked_card : Card
        The card whose creator owns the entries.
    auth_headers : dict[str, str]
        Bearer token header for the card's owner.
    """
    def _entry(user_id, start: datetime, end: datetime | None) -> TimeEntry:
        return TimeEntry(
            user_id=user_id, started_at=start, ended_at=end,
            board_name="Board", card_name="Card", labels=[],
        )

    # Nothing recorded yet.
    r = await client.get("/api/v1/time-entries/last-end", headers=auth_headers)
    assert r.status_code == 200
    assert r.json() is None

    # A running entry has no end to offer.
    base = datetime(2026, 3, 1, 8, 0, tzinfo=timezone.utc)
    db_session_async.add(_entry(tracked_card.creator_id, base + timedelta(days=5), None))
    await db_session_async.commit()
    r = await client.get("/api/v1/time-entries/last-end", headers=auth_headers)
    assert r.json() is None

    # The latest *end* wins, not the latest start: the long entry started
    # first but finished last.
    long_end = base + timedelta(hours=10)
    other = User(email="other@example.com", display_name="Other User", is_verified=True)
    db_session_async.add(other)
    await db_session_async.flush()
    db_session_async.add_all([
        _entry(tracked_card.creator_id, base, long_end),
        _entry(tracked_card.creator_id, base + timedelta(hours=1), base + timedelta(hours=2)),
        # Someone else's later entry is none of the caller's business.
        _entry(other.id, base, base + timedelta(days=1)),
    ])
    await db_session_async.commit()
    r = await client.get("/api/v1/time-entries/last-end", headers=auth_headers)
    assert r.status_code == 200
    assert datetime.fromisoformat(r.json()) == long_end

    # Needs a signed-in user.
    r = await client.get("/api/v1/time-entries/last-end")
    assert r.status_code == 401


@pytest.mark.asyncio
async def test_time_entries_08(
    client, db_session_async, tracked_card: Card, auth_headers: dict[str, str]
) -> None:
    """
    Verify /start, a manual create and a re-copying edit all record the
    board, list and card ids the usage ranking is built from.

    Parameters
    ----------
    client : AsyncClient
        HTTP client wired to the FastAPI app, using the test database.
    db_session_async : AsyncSession
        Session used to read and clear the stored ids behind the API's back.
    tracked_card : Card
        The card being tracked.
    auth_headers : dict[str, str]
        Bearer token header for the card's owner.
    """
    board_id, list_id = await _ids(db_session_async, tracked_card)
    body = _start_body(tracked_card, board_id, list_id)
    expected = (board_id, list_id, tracked_card.id)

    async def stored_ids(entry_id: str) -> tuple:
        # A column query, so the result comes from the database rather than
        # from an object this shared session may already hold.
        result = await db_session_async.execute(
            select(TimeEntry.board_id, TimeEntry.list_id, TimeEntry.card_id)
            .where(TimeEntry.id == uuid.UUID(entry_id))
        )
        return tuple(result.one())

    started = await client.post("/api/v1/time-entries/start", json=body, headers=auth_headers)
    assert started.status_code == 201
    assert await stored_ids(started.json()["id"]) == expected

    start = datetime(2026, 1, 5, 9, 0, tzinfo=timezone.utc)
    created = await client.post(
        "/api/v1/time-entries",
        json={**body, "started_at": start.isoformat(), "ended_at": (start + timedelta(hours=1)).isoformat()},
        headers=auth_headers,
    )
    assert created.status_code == 201
    entry_id = created.json()["id"]
    assert await stored_ids(entry_id) == expected

    # An entry from before the ids were recorded gets them on a re-copy.
    await db_session_async.execute(
        update(TimeEntry)
        .where(TimeEntry.id == uuid.UUID(entry_id))
        .values(board_id=None, list_id=None, card_id=None)
    )
    await db_session_async.commit()
    patched = await client.patch(f"/api/v1/time-entries/{entry_id}", json=body, headers=auth_headers)
    assert patched.status_code == 200
    assert await stored_ids(entry_id) == expected


async def _plant_paused(db_session_async, card: Card, ended_ago: timedelta, **kwargs) -> TimeEntry:
    """Store an hour's entry of the card's creator, paused `ended_ago` ago."""
    board_id, list_id = await _ids(db_session_async, card)
    end = datetime.now(timezone.utc) - ended_ago
    defaults = dict(
        user_id=card.creator_id,
        started_at=end - timedelta(hours=1),
        ended_at=end,
        board_id=board_id,
        list_id=list_id,
        card_id=card.id,
        board_name="Board",
        card_name="Card",
        labels=[{"name": "Urgent", "color": "#ff0000"}],
        comment="Reviewing the TFE",
        paused=True,
    )
    defaults.update(kwargs)
    entry = TimeEntry(**defaults)
    db_session_async.add(entry)
    await db_session_async.commit()
    await db_session_async.refresh(entry)
    return entry


async def _paused_flag(db_session_async, entry_id) -> bool:
    """Whether the entry is paused, read from the database."""
    result = await db_session_async.execute(
        select(TimeEntry.paused).where(TimeEntry.id == uuid.UUID(str(entry_id)))
    )
    return result.scalar_one()


async def _other_users_paused_entry(db_session_async) -> TimeEntry:
    """A paused entry belonging to someone other than the test user."""
    other = User(email="other@example.com", display_name="Other", is_verified=True)
    db_session_async.add(other)
    await db_session_async.flush()
    end = datetime.now(timezone.utc) - timedelta(minutes=10)
    entry = TimeEntry(
        user_id=other.id, started_at=end - timedelta(hours=1), ended_at=end,
        board_name="Theirs", card_name="Theirs", labels=[], paused=True,
    )
    db_session_async.add(entry)
    await db_session_async.commit()
    return entry


@pytest.mark.asyncio
async def test_time_entries_09(
    client, db_session_async, tracked_card: Card, auth_headers: dict[str, str]
) -> None:
    """
    Verify POST /pause ends the running entry now and marks it paused, and
    that an ended entry, paused or not, or someone else's, can't be paused.

    Parameters
    ----------
    client : AsyncClient
        HTTP client wired to the FastAPI app, using the test database.
    db_session_async : AsyncSession
        Session used to resolve the card's ids and plant other entries.
    tracked_card : Card
        The card being tracked.
    auth_headers : dict[str, str]
        Bearer token header for the card's owner.
    """
    board_id, list_id = await _ids(db_session_async, tracked_card)
    started = await client.post(
        "/api/v1/time-entries/start",
        json=_start_body(tracked_card, board_id, list_id),
        headers=auth_headers,
    )
    assert started.status_code == 201
    assert started.json()["paused"] is False
    entry_id = started.json()["id"]

    before = datetime.now(timezone.utc)
    r = await client.post(f"/api/v1/time-entries/{entry_id}/pause", headers=auth_headers)
    assert r.status_code == 200
    assert r.json()["paused"] is True
    assert datetime.fromisoformat(r.json()["ended_at"]) >= before
    assert r.json()["card_name"] == "Card"
    assert await _paused_flag(db_session_async, entry_id) is True

    # Nothing is running any more.
    r = await client.get("/api/v1/time-entries/running", headers=auth_headers)
    assert r.json() is None

    # Already paused, so already ended.
    r = await client.post(f"/api/v1/time-entries/{entry_id}/pause", headers=auth_headers)
    assert r.status_code == 409

    # An entry ended with End can't be paused afterwards either.
    start = datetime(2026, 1, 5, 9, 0, tzinfo=timezone.utc)
    created = await client.post(
        "/api/v1/time-entries",
        json={**_start_body(tracked_card, board_id, list_id), "started_at": start.isoformat(),
              "ended_at": (start + timedelta(hours=1)).isoformat()},
        headers=auth_headers,
    )
    r = await client.post(f"/api/v1/time-entries/{created.json()['id']}/pause", headers=auth_headers)
    assert r.status_code == 409
    assert await _paused_flag(db_session_async, created.json()["id"]) is False

    # Someone else's entry is reported as missing, as everywhere else here.
    theirs = await _other_users_paused_entry(db_session_async)
    await db_session_async.execute(
        update(TimeEntry).where(TimeEntry.id == theirs.id).values(ended_at=None, paused=False)
    )
    await db_session_async.commit()
    r = await client.post(f"/api/v1/time-entries/{theirs.id}/pause", headers=auth_headers)
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_time_entries_10(
    client, db_session_async, tracked_card: Card, auth_headers: dict[str, str]
) -> None:
    """
    Verify POST /continue starts a copy of the paused entry from now — even a
    minute after the pause, where /start would snap back to its end — and
    takes the pause off the paused one.

    Parameters
    ----------
    client : AsyncClient
        HTTP client wired to the FastAPI app, using the test database.
    db_session_async : AsyncSession
        Session used to plant the paused entry and change the card.
    tracked_card : Card
        The card that was being tracked.
    auth_headers : dict[str, str]
        Bearer token header for the card's owner.
    """
    paused = await _plant_paused(db_session_async, tracked_card, timedelta(minutes=1))
    board_id, list_id = await _ids(db_session_async, tracked_card)

    # The copy comes from the entry, not the card: renamed, relabelled and
    # deleted during the break, it changes nothing.
    await db_session_async.refresh(tracked_card, ["labels"])
    tracked_card.name = "Renamed"
    tracked_card.labels = []
    tracked_card.is_deleted = True
    await db_session_async.commit()

    r = await client.post(f"/api/v1/time-entries/{paused.id}/continue", headers=auth_headers)
    assert r.status_code == 201
    continued = r.json()
    assert continued["id"] != str(paused.id)
    assert continued["ended_at"] is None
    assert continued["paused"] is False
    assert continued["board_name"] == "Board"
    assert continued["card_name"] == "Card"
    assert continued["labels"] == [{"name": "Urgent", "color": "#ff0000"}]
    assert continued["comment"] == "Reviewing the TFE"
    # The break is kept: not snapped back to the pause's end.
    assert datetime.fromisoformat(continued["started_at"]) > paused.ended_at + timedelta(seconds=50)

    # The ids the usage ranking counts are copied too.
    result = await db_session_async.execute(
        select(TimeEntry.board_id, TimeEntry.list_id, TimeEntry.card_id)
        .where(TimeEntry.id == uuid.UUID(continued["id"]))
    )
    assert tuple(result.one()) == (board_id, list_id, tracked_card.id)

    # The paused entry is left as it was, but no longer paused.
    assert await _paused_flag(db_session_async, paused.id) is False
    r = await client.get("/api/v1/time-entries/running", headers=auth_headers)
    assert r.json()["id"] == continued["id"]

    # Continued once: there's nothing paused to continue any more.
    await client.post(f"/api/v1/time-entries/{continued['id']}/stop", headers=auth_headers)
    r = await client.post(f"/api/v1/time-entries/{paused.id}/continue", headers=auth_headers)
    assert r.status_code == 409


@pytest.mark.asyncio
async def test_time_entries_11(
    client, db_session_async, tracked_card: Card, auth_headers: dict[str, str]
) -> None:
    """
    Verify POST /continue is refused while another entry runs, keeping the
    pause, and for an entry that isn't paused or isn't the caller's.

    Parameters
    ----------
    client : AsyncClient
        HTTP client wired to the FastAPI app, using the test database.
    db_session_async : AsyncSession
        Session used to plant the entries.
    tracked_card : Card
        The card that was being tracked.
    auth_headers : dict[str, str]
        Bearer token header for the card's owner.
    """
    paused = await _plant_paused(db_session_async, tracked_card, timedelta(minutes=10))
    # Planted: through the API, starting a task ends the pause. Refused all
    # the same, as /start refuses a second running entry.
    db_session_async.add(TimeEntry(
        user_id=tracked_card.creator_id,
        started_at=datetime.now(timezone.utc) - timedelta(minutes=5),
        ended_at=None, board_name="Board", card_name="Other", labels=[],
    ))
    await db_session_async.commit()

    r = await client.post(f"/api/v1/time-entries/{paused.id}/continue", headers=auth_headers)
    assert r.status_code == 409
    assert await _paused_flag(db_session_async, paused.id) is True
    count = await db_session_async.execute(select(func.count()).select_from(TimeEntry))
    assert count.scalar_one() == 2

    # A finished entry that was never paused.
    start = datetime(2026, 1, 5, 9, 0, tzinfo=timezone.utc)
    finished = TimeEntry(
        user_id=tracked_card.creator_id, started_at=start, ended_at=start + timedelta(hours=1),
        board_name="Board", card_name="Card", labels=[],
    )
    db_session_async.add(finished)
    await db_session_async.execute(sqlalchemy_delete(TimeEntry).where(TimeEntry.ended_at.is_(None)))
    await db_session_async.commit()
    r = await client.post(f"/api/v1/time-entries/{finished.id}/continue", headers=auth_headers)
    assert r.status_code == 409

    theirs = await _other_users_paused_entry(db_session_async)
    r = await client.post(f"/api/v1/time-entries/{theirs.id}/continue", headers=auth_headers)
    assert r.status_code == 404
    assert await _paused_flag(db_session_async, theirs.id) is True


@pytest.mark.asyncio
async def test_time_entries_12(
    client, db_session_async, tracked_card: Card, auth_headers: dict[str, str]
) -> None:
    """
    Verify POST /stop on a paused entry — End during a pause — takes the
    pause off and leaves its times alone, and that a second one is refused.

    Parameters
    ----------
    client : AsyncClient
        HTTP client wired to the FastAPI app, using the test database.
    db_session_async : AsyncSession
        Session used to plant the paused entry.
    tracked_card : Card
        The card that was being tracked.
    auth_headers : dict[str, str]
        Bearer token header for the card's owner.
    """
    paused = await _plant_paused(db_session_async, tracked_card, timedelta(minutes=10))

    r = await client.post(f"/api/v1/time-entries/{paused.id}/stop", headers=auth_headers)
    assert r.status_code == 200
    assert r.json()["paused"] is False
    assert datetime.fromisoformat(r.json()["started_at"]) == paused.started_at
    assert datetime.fromisoformat(r.json()["ended_at"]) == paused.ended_at
    assert await _paused_flag(db_session_async, paused.id) is False

    # Ended for good now, as any other ended entry.
    r = await client.post(f"/api/v1/time-entries/{paused.id}/stop", headers=auth_headers)
    assert r.status_code == 409


@pytest.mark.asyncio
async def test_time_entries_13(
    client, db_session_async, tracked_card: Card, auth_headers: dict[str, str]
) -> None:
    """
    Verify starting another task during a pause takes the pause off, as End
    would.

    Parameters
    ----------
    client : AsyncClient
        HTTP client wired to the FastAPI app, using the test database.
    db_session_async : AsyncSession
        Session used to plant the paused entry.
    tracked_card : Card
        The card that was being tracked.
    auth_headers : dict[str, str]
        Bearer token header for the card's owner.
    """
    paused = await _plant_paused(db_session_async, tracked_card, timedelta(minutes=30))
    board_id, list_id = await _ids(db_session_async, tracked_card)

    r = await client.post(
        "/api/v1/time-entries/start",
        json=_start_body(tracked_card, board_id, list_id),
        headers=auth_headers,
    )
    assert r.status_code == 201
    assert r.json()["paused"] is False
    assert await _paused_flag(db_session_async, paused.id) is False


@pytest.mark.asyncio
async def test_time_entries_14(
    client, db_session_async, tracked_card: Card, auth_headers: dict[str, str]
) -> None:
    """
    Verify the listing always includes the paused entry, as it does the
    running one, whatever the from/to filter, and once the pause is over
    leaves it to the filter again.

    Parameters
    ----------
    client : AsyncClient
        HTTP client wired to the FastAPI app, using the test database.
    db_session_async : AsyncSession
        Session used to plant the paused entry.
    tracked_card : Card
        The card that was being tracked.
    auth_headers : dict[str, str]
        Bearer token header for the card's owner.
    """
    paused = await _plant_paused(db_session_async, tracked_card, timedelta(minutes=10))
    long_ago = {"from": "2020-01-01T00:00:00+00:00", "to": "2020-02-01T00:00:00+00:00"}

    r = await client.get("/api/v1/time-entries", params=long_ago, headers=auth_headers)
    assert r.status_code == 200
    assert [(e["id"], e["paused"]) for e in r.json()] == [(str(paused.id), True)]

    # Within the filter it's listed once, not twice.
    r = await client.get("/api/v1/time-entries", headers=auth_headers)
    assert [e["id"] for e in r.json()] == [str(paused.id)]

    await client.post(f"/api/v1/time-entries/{paused.id}/stop", headers=auth_headers)
    r = await client.get("/api/v1/time-entries", params=long_ago, headers=auth_headers)
    assert r.json() == []
