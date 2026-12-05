#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Dialogs on a phone, as jsdom can't lay them out. The card dialog: the
three dates' fields lined up, nothing sticking out of the dialog sideways,
and a whole date shown in its field, down to 320 px; the creator, members
and assignees on one line, their avatars going on to more lines when they
don't fit. The colour dialogs: every column of the palette shown, and their
three buttons on one line, in Catalan too, as the avatar dialog's."""

import base64
import re
from datetime import datetime, timedelta, timezone

import pytest

from board_page import open_board

DATES = ["Start", "Due", "End"]

# Whether the field shows its date whole: its last section ends before the
# calendar button starts.
# A 1x1 PNG, for a user to have an avatar.
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=")

SHOWN_WHOLE = """group => {
  const sections = group.querySelectorAll('[role=spinbutton]')
  const button = group.closest('.MuiPickersInputBase-root').querySelector('button')
  return sections[sections.length - 1].getBoundingClientRect().right <= button.getBoundingClientRect().left
}"""


@pytest.mark.parametrize("width", [390, 320])
def test_the_card_dialogs_dates_line_up_and_fit(page, make_user, sign_in, make_board, width):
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


def test_the_card_dialogs_people_share_one_line(page, make_user, sign_in, make_board, api):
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


# The swatches' sizes: shrunk to fit a phone, as they were on a computer.
@pytest.mark.parametrize("width, swatch", [(390, 29), (320, 22), (1600, 36)])
def test_the_colour_picker_shows_every_column(page, make_user, sign_in, make_board, width, swatch):
    user = make_user()
    board = make_board(user, {"To do": ["Homepage layout"]})
    page.set_viewport_size({"width": width, "height": 844})
    sign_in(user)
    open_board(page, board)
    page.get_by_role("button", name="Menu for the list To do").click()
    page.get_by_role("menuitem", name="Change Color").click()
    dialog = page.get_by_role("dialog")

    swatches = dialog.get_by_role("button", name=re.compile(r"^#[0-9A-F]{6}$"))
    sizes = swatches.evaluate_all("swatches => swatches.map(s => [s.getBoundingClientRect().width, "
                                  "s.getBoundingClientRect().height])")
    assert len(sizes) == 70
    assert {(round(w), round(h)) for w, h in sizes} == {(swatch, swatch)}
    content = dialog.locator(".MuiDialogContent-root")
    assert content.evaluate("content => content.scrollWidth") == content.evaluate("content => content.clientWidth")


# At 320 px; Catalan's words are the longest.
@pytest.mark.parametrize("language, menu, item, buttons", [
    (None, "Menu for the list To do", "Change Color", ["Reset to default", "Cancel", "Save"]),
    ("ca_ES", "Menú de la llista To do", "Canvia el color", ["Restableix", "Cancel·la", "Desa"]),
])
def test_the_colour_dialogs_buttons_share_one_line(page, make_user, sign_in, make_board, api, language, menu, item,
                                                    buttons):
    user = make_user()
    if language:
        api(user).put("/users/me/preferences", json={"language_locale": language}).raise_for_status()
    board = make_board(user, {"To do": ["Homepage layout"]})
    page.set_viewport_size({"width": 320, "height": 844})
    sign_in(user)
    page.goto(f"/boards/{board.id}")
    page.get_by_role("button", name=menu, exact=True).click()
    page.get_by_role("menuitem", name=item).click()

    assert_on_one_line(page.get_by_role("dialog"), buttons)


@pytest.mark.parametrize("language, profile, item, buttons", [
    (None, "User profile", "Change / Remove avatar", ["Remove avatar", "Cancel", "Save"]),
    ("ca_ES", "Perfil d'usuari", "Canvia / Elimina l'avatar", ["Elimina l'avatar", "Cancel·la", "Desa"]),
])
def test_the_avatar_dialogs_buttons_share_one_line(page, make_user, sign_in, api, language, profile, item, buttons):
    user = make_user()
    client = api(user)
    if language:
        client.put("/users/me/preferences", json={"language_locale": language}).raise_for_status()
    client.put("/users/me/avatar", files={"file": ("me.png", PNG, "image/png")}).raise_for_status()
    page.set_viewport_size({"width": 320, "height": 844})
    sign_in(user)
    page.goto("/boards")
    page.get_by_role("button", name=profile, exact=True).click()
    page.get_by_role("menuitem", name=item).click()

    assert_on_one_line(page.get_by_role("dialog"), buttons)


def assert_on_one_line(dialog, buttons):
    """The dialog's three buttons on one line, left to right, inside its 24 px
    margins."""
    boxes = [dialog.get_by_role("button", name=name, exact=True).bounding_box() for name in buttons]
    assert len({round(b["y"] + b["height"] / 2) for b in boxes}) == 1
    paper = dialog.bounding_box()
    assert paper["x"] + 24 <= boxes[0]["x"]
    assert boxes[0]["x"] + boxes[0]["width"] <= boxes[1]["x"]
    assert boxes[1]["x"] + boxes[1]["width"] <= boxes[2]["x"]
    assert boxes[2]["x"] + boxes[2]["width"] <= paper["x"] + paper["width"] - 24
