#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Lists on a phone, as jsdom can't lay them out. On the board, and on the
overdue tasks and search results, each list nearly as wide as the screen and
a swipe settling on a list; on the board, a card taken to another list by
holding it at the screen's edge, which scrolls the board. In the board's
archive, the lists one under another."""

from datetime import datetime, timedelta, timezone

import pytest
from playwright.sync_api import expect

from board_page import column, expect_cards, expect_shown, move_patch, open_board, order_put
from dragging import centre, eventually, let_go
from live_updates import wait_until

PHONE = {"width": 390, "height": 844}


def left(page, list_name) -> int:
    """Where the list starts, from the screen's left edge."""
    return round(column(page, list_name).bounding_box()["x"])


def shown(page, list_name):
    """A list the page only shows (archive, overdue tasks, search results),
    found by its name."""
    return page.locator(".MuiPaper-elevation2").filter(has=page.get_by_text(list_name, exact=True))


def box(locator) -> dict[str, int]:
    return {side: round(value) for side, value in locator.bounding_box().items()}


def swipe(page, x_from, x_to, y):
    """A finger moved across the screen, as a phone's touch screen tells it."""
    cdp = page.context.new_cdp_session(page)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x_from, "y": y}]})
    for step in range(1, 11):
        cdp.send("Input.dispatchTouchEvent",
                 {"type": "touchMove", "touchPoints": [{"x": x_from + (x_to - x_from) * step / 10, "y": y}]})
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    cdp.detach()


@pytest.mark.parametrize("width, list_width", [(390, 350), (320, 280)])
def test_a_list_is_the_screens_width_but_for_a_sliver_of_the_next(page, make_user, sign_in, make_board, width,
                                                                   list_width):
    user = make_user()
    board = make_board(user, {"To do": ["Homepage layout"], "Doing": ["Logo"]})
    page.set_viewport_size({**PHONE, "width": width})
    sign_in(user)
    open_board(page, board)

    to_do = column(page, "To do").bounding_box()
    assert (round(to_do["x"]), round(to_do["width"])) == (8, list_width)
    # 8 px on, then 24 px of the next list.
    assert left(page, "Doing") == width - 24
    assert page.evaluate("document.documentElement.scrollWidth") == width


def test_a_swipe_settles_on_the_next_list(page, make_user, sign_in, make_board):
    user = make_user()
    board = make_board(user, {"To do": ["Homepage layout"], "Doing": ["Logo"], "Done": []})
    page.set_viewport_size(PHONE)
    sign_in(user)
    open_board(page, board)

    # Under the lists, on the board itself; less than half a list.
    to_do = column(page, "To do").bounding_box()
    swipe(page, 300, 200, to_do["y"] + to_do["height"] + 40)

    eventually(lambda: left(page, "Doing"), 8)


def test_a_card_held_at_the_screens_edge_reaches_the_next_list(page, make_user, sign_in, make_board):
    user = make_user()
    board = make_board(user, {"To do": ["Homepage layout", "Contact form"], "Doing": [], "Done": []})
    page.set_viewport_size(PHONE)
    sign_in(user)
    open_board(page, board)

    x, y = centre(page.get_by_role("button", name="Move Homepage layout", exact=True))
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 6, y + 6, steps=3)
    # Held at the edge, the board scrolls, the card staying under the finger;
    # off the edge, it stops, with the card over the next list.
    page.mouse.move(PHONE["width"] - 10, y + 6, steps=10)
    assert wait_until(page, lambda: left(page, "Doing") < 100)
    page.mouse.move(250, y + 6, steps=5)
    expect_shown(page, "Doing", ["Homepage layout"])
    let_go(page, move_patch(board, "To do", "Homepage layout"), order_put(board, "Doing"), order_put(board, "To do"))

    expect_cards(page, "Doing", ["Homepage layout"])
    # Let go between two lists, the board settles on the one under the card.
    eventually(lambda: left(page, "Doing"), 8)


@pytest.mark.parametrize("address", ["/overdue", "/search?q=page"])
def test_overdue_tasks_and_search_results_show_a_boards_lists_as_the_board_does(page, make_user, sign_in, make_board,
                                                                               address):
    yesterday = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    user = make_user()
    # A third list, for the second to have room to settle at the start.
    make_board(user, {"To do": [{"name": "Homepage layout", "due_at": yesterday}],
                      "Doing": [{"name": "Contact page", "due_at": yesterday}],
                      "Done": [{"name": "Page speed", "due_at": yesterday}]})
    page.set_viewport_size(PHONE)
    sign_in(user)
    page.goto(address)
    board = page.get_by_role("button", name="Website redesign (3)")
    # Overdue tasks start folded, search results open.
    if board.get_attribute("aria-expanded") == "false":
        board.click()

    # As on the boards page, the board's section 8 px from the screen's edges,
    # with its name and lists 8 px inside; then 24 px of the next list.
    row = box(shown(page, "To do").locator("xpath=.."))
    to_do = box(shown(page, "To do"))
    assert (row["x"], row["width"]) == (8, PHONE["width"] - 16)
    assert (to_do["x"], to_do["width"]) == (row["x"] + 8, row["width"] - 40)
    assert box(page.get_by_text("Website redesign (3)"))["x"] == to_do["x"]
    assert box(shown(page, "Doing"))["x"] == row["x"] + row["width"] - 24
    assert page.evaluate("document.documentElement.scrollWidth") == PHONE["width"]

    swipe(page, row["x"] + row["width"] - 40, row["x"] + row["width"] - 140, to_do["y"] + 20)

    eventually(lambda: box(shown(page, "Doing"))["x"], row["x"] + 8)


def test_the_archive_shows_the_lists_one_under_another(page, make_user, sign_in, make_board, api):
    user = make_user()
    board = make_board(user, {"To do": ["Homepage layout"], "Doing": ["Logo", "Old logo"]})
    owner = api(user)
    owner.patch(f"/boards/{board.id}/lists/{board.lists['To do']}", json={"is_archived": True}).raise_for_status()
    owner.patch(f"/boards/{board.id}/lists/{board.lists['Doing']}/cards/{board.cards['Old logo']}",
                json={"is_archived": True}).raise_for_status()
    page.set_viewport_size(PHONE)
    sign_in(user)
    page.goto(f"/boards/{board.id}?archive=1")

    # The archived list, then the one an archived card is from.
    expect(shown(page, "Doing")).to_be_visible()
    to_do, doing = box(shown(page, "To do")), box(shown(page, "Doing"))
    assert (to_do["x"], to_do["width"]) == (doing["x"], doing["width"]) == (8, PHONE["width"] - 16)
    assert doing["y"] > to_do["y"] + to_do["height"]
    assert page.evaluate("document.documentElement.scrollWidth") == PHONE["width"]
