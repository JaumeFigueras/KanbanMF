#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""The card dialog on a phone, as jsdom can't lay it out: the three dates'
fields lined up, nothing sticking out of the dialog sideways, and a whole
date shown in its field, down to 320 px; the creator, members and assignees
on one line, their avatars going on to more lines when they don't fit."""

from datetime import datetime, timedelta, timezone

import pytest

from board_page import open_board

DATES = ["Start", "Due", "End"]

# Whether the field shows its date whole: its last section ends before the
# calendar button starts.
SHOWN_WHOLE = """group => {
  const sections = group.querySelectorAll('[role=spinbutton]')
  const button = group.closest('.MuiPickersInputBase-root').querySelector('button')
  return sections[sections.length - 1].getBoundingClientRect().right <= button.getBoundingClientRect().left
}"""


@pytest.mark.parametrize("width", [390, 320])
def test_the_dates_line_up_and_fit(page, make_user, sign_in, make_board, width):
    now = datetime.now(timezone.utc)
    user = make_user()
    board = make_board(user, {"To do": [{"name": "Homepage layout", "start_at": (now - timedelta(days=1)).isoformat(),
                                         "due_at": (now + timedelta(days=1)).isoformat()}]})
    page.set_viewport_size({"width": width, "height": 844})
    sign_in(user)
    open_board(page, board)
    page.get_by_text("Homepage layout", exact=True).click()
    dialog = page.get_by_role("dialog")

    fields = [dialog.get_by_role("group", name=date, exact=True) for date in DATES]
    assert len({round(field.bounding_box()["x"]) for field in fields}) == 1
    # The remove buttons on the dates' lines, inside the dialog.
    content = dialog.locator(".MuiDialogContent-root")
    assert content.evaluate("content => content.scrollWidth") == content.evaluate("content => content.clientWidth")
    for field in fields[:2]:
        assert field.evaluate(SHOWN_WHOLE)


def test_the_people_share_one_line(page, make_user, sign_in, make_board, api):
    emma = make_user()
    others = [make_user(name) for name in ("Liam Carter", "Sofia Lopez", "Noah Smith")]
    board = make_board(emma, {"To do": ["Homepage layout"]})
    owner = api(emma)
    for person in others:
        owner.post(f"/boards/{board.id}/shares", json={"user_id": person.id}).raise_for_status()
    owner.patch(f"/boards/{board.id}/lists/{board.lists['To do']}/cards/{board.cards['Homepage layout']}",
                json={"member_ids": [emma.id] + [person.id for person in others],
                      "assignee_ids": [emma.id]}).raise_for_status()
    page.set_viewport_size({"width": 320, "height": 844})
    sign_in(emma)
    open_board(page, board)
    page.get_by_text("Homepage layout", exact=True).click()
    dialog = page.get_by_role("dialog")

    titles = [dialog.get_by_text(title, exact=True) for title in ("Creator", "Members", "Assignees")]
    assert len({round(title.bounding_box()["y"]) for title in titles}) == 1
    # Four members and their + take two lines.
    first = dialog.get_by_role("button", name="Change the members: Emma Wilson").bounding_box()
    add = dialog.get_by_role("button", name="Add members").bounding_box()
    assert add["y"] > first["y"] + first["height"]
    content = dialog.locator(".MuiDialogContent-root")
    assert content.evaluate("content => content.scrollWidth") == content.evaluate("content => content.clientWidth")
