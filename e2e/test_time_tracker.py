#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""The time tracker's Pause and Continue against the real backend: a pause is
kept by the server, so it outlasts a reload and shows on a page opened later,
and Continue starts a copy of the paused entry. jsdom's faked endpoints can
show neither."""

import re
from datetime import datetime, timedelta, timezone

from playwright.sync_api import expect

NOTHING_TRACKED = "No task is being tracked right now."


def strip(page):
    """The strip above the table, while it shows a task: the only paper with
    an overline (Currently tracking, or Paused)."""
    return page.locator(".MuiPaper-root").filter(has=page.locator(".MuiTypography-overline"))


def clock(tracking):
    return tracking.get_by_text(re.compile(r"^\d+:\d{2}:\d{2}$"))


def entries(client) -> list[dict]:
    """Every entry the user has, newest first."""
    return client.get("/time-entries").raise_for_status().json()


def track_a_task(make_board, api, user) -> tuple:
    """A task running for an hour and a half, started through the API: a card
    with a label, and a comment. Its clock can't be mistaken for one that
    starts from zero."""
    board = make_board(user, {"Doing": ["Homepage layout"]})
    client = api(user)
    label = client.post(f"/boards/{board.id}/labels",
                        json={"name": "Design", "color": "#7B1FA2"}).raise_for_status().json()
    client.patch(f"/boards/{board.id}/lists/{board.lists['Doing']}/cards/{board.cards['Homepage layout']}",
                 json={"label_ids": [label["id"]]}).raise_for_status()
    entry = client.post("/time-entries/start", json={
        "board_id": board.id, "list_id": board.lists["Doing"], "card_id": board.cards["Homepage layout"],
        "comment": "First draft",
    }).raise_for_status().json()
    client.patch(f"/time-entries/{entry['id']}", json={
        "started_at": (datetime.now(timezone.utc) - timedelta(minutes=90)).isoformat(),
    }).raise_for_status()
    return client, entry


def test_a_pause_outlasts_a_reload_and_continue_starts_a_copy(page, make_user, sign_in, make_board, api):
    user = make_user()
    client, entry = track_a_task(make_board, api, user)
    sign_in(user)
    page.goto("/time-tracker")
    tracking = strip(page)
    expect(tracking.get_by_text("Currently tracking")).to_be_visible()
    expect(clock(tracking)).to_have_text(re.compile(r"^1:30:\d{2}$"))

    tracking.get_by_role("button", name="Pause").click()

    expect(tracking.get_by_text("Paused", exact=True)).to_be_visible()
    expect(tracking.get_by_role("button", name="Continue")).to_be_enabled()
    [paused] = entries(client)
    assert paused["id"] == entry["id"] and paused["paused"] and paused["ended_at"] is not None

    # Kept by the server: a reload finds the task paused, its clock standing
    # still at the paused entry's time.
    page.reload()
    expect(tracking.get_by_text("Paused", exact=True)).to_be_visible()
    expect(clock(tracking)).to_have_text(re.compile(r"^1:30:\d{2}$"))
    frozen = clock(tracking).inner_text()
    page.wait_for_timeout(1500)  # time for the clock to tick, which it mustn't
    expect(clock(tracking)).to_have_text(frozen)
    expect(page.get_by_role("button", name="Start")).to_be_enabled()

    tracking.get_by_role("button", name="Continue").click()

    # A new entry, its clock from zero, and ticking.
    expect(tracking.get_by_text("Currently tracking")).to_be_visible()
    expect(clock(tracking)).to_have_text(re.compile(r"^0:00:\d{2}$"))
    expect(clock(tracking)).not_to_have_text(clock(tracking).inner_text())
    expect(tracking.get_by_role("button", name="Pause")).to_be_enabled()
    continued, before = entries(client)
    assert before["id"] == entry["id"] and not before["paused"] and before["ended_at"] == paused["ended_at"]
    assert continued["id"] != entry["id"] and continued["ended_at"] is None and not continued["paused"]
    for copied in ("board_name", "card_name", "labels", "comment"):
        assert continued[copied] == before[copied], copied
    assert continued["labels"] == [{"name": "Design", "color": "#7B1FA2"}]
    # Started when Continue was clicked, not snapped back to the pause's end.
    assert datetime.fromisoformat(continued["started_at"]) > datetime.fromisoformat(paused["ended_at"])

    tracking.get_by_role("button", name="End").click()

    expect(page.get_by_text(NOTHING_TRACKED)).to_be_visible()
    ended, first = entries(client)
    assert ended["id"] == continued["id"] and ended["ended_at"] is not None and not ended["paused"]
    assert first == before
    # Both stretches of work are rows of the table.
    expect(page.get_by_role("row").filter(has_text="Homepage layout")).to_have_count(2)


def test_ending_a_pause_leaves_the_entries_as_they_are(page, make_user, sign_in, make_board, api):
    user = make_user()
    client, entry = track_a_task(make_board, api, user)
    # Paused on another device: the page, opened afterwards, finds it so.
    client.post(f"/time-entries/{entry['id']}/pause").raise_for_status()
    [paused] = entries(client)
    sign_in(user)
    page.goto("/time-tracker")
    tracking = strip(page)
    expect(tracking.get_by_text("Paused", exact=True)).to_be_visible()
    expect(tracking.get_by_text("Homepage layout")).to_be_visible()

    tracking.get_by_role("button", name="End").click()

    expect(page.get_by_text(NOTHING_TRACKED)).to_be_visible()
    expect(page.get_by_role("button", name="Pause")).to_have_count(0)
    expect(page.get_by_role("button", name="Continue")).to_have_count(0)
    expect(page.get_by_role("button", name="End")).to_be_disabled()
    expect(page.get_by_role("button", name="Start")).to_be_enabled()
    [after] = entries(client)
    assert after["id"] == paused["id"] and not after["paused"]
    for unchanged in ("started_at", "ended_at", "board_name", "card_name", "labels", "comment"):
        assert after[unchanged] == paused[unchanged], unchanged
    # The pause is over on the server too.
    page.reload()
    expect(page.get_by_text(NOTHING_TRACKED)).to_be_visible()
