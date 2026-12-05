Pages
=====

``src/pages/`` holds one component per route; the routes and their guards are
in ``src/App.tsx`` (see :doc:`../stack`). All API paths below are under
``/api/v1``.

``Boards`` — ``/boards``
   The boards overview: :guilabel:`New` and :guilabel:`Overdue` at the
   top, the Starred, My Boards, Shared with me and Templates sections
   (folding state kept in ``localStorage``; an empty one shows folded), the Archived Boards section
   (always folded at first, loaded when unfolded), and the dialogs to create, rename, recolour, share, duplicate, archive and
   delete. Fetches ``/boards``, ``/boards/order``, ``/boards/archived``,
   each board's colour, and ``/users/me``, which tells which templates are
   the user's own; saves order, stars and colours as the user changes them.

``Board`` — ``/boards/:boardId``
   One board. Owns the lists and every list's cards (so a card can be dragged
   between lists), the drag-and-drop logic, the sort mode (per board, in
   ``localStorage``), the archive view and the card dialog. Fetches the
   board, ``/users/me`` (whether the user owns it), the user's colours on
   it, the lists and their order, and each list's cards and card order;
   refetches on WebSocket events for this board, and all of it after a
   reconnect. A ``?card=<id>`` query opens that card's dialog once loaded — the
   overdue and search pages link here that way. ``?archive=1`` opens the
   archive view, and ``&highlight=<id>`` outlines a card in it: where a
   search of the archive leads back to. On a phone the board's bar holds
   only its name and a ⋮, the board menu, which takes the bar's buttons as
   its first entries (its Sort cards opens the sort menu in its place), and
   a swipe settles on a list (see :doc:`../stack`, "Drag and drop").

``OverdueTasks`` — ``/overdue``
   Every overdue card the user can see, from ``/boards/overdue``, grouped by
   board and list; each card is a link to it on its board. On a phone its
   sections are laid out as the boards page's (8 px from the screen's edges,
   no gutters), and a board's lists as on the board: nearly the screen's
   width, and a swipe settles on one.

``SearchResults`` — ``/search``
   The results of a search, laid out like the overdue page, from ``/search``.
   The query and the scope live in the address (``q``, ``board``,
   ``archived``; see ``utils/search.ts``), so the page reloads and goes Back
   like any other. Its own box updates ``q`` in place as you type. Each card
   is a link: a live card to its board; an archived one back to the archive
   view or to the boards page's Archived Boards section
   (``/boards?archived=1``).

``OAuthConsent`` — ``/oauth/consent``
   Where an app such as Claude asks to reach the user's boards: the backend's
   ``/oauth/authorize`` sends the browser here with ``?request=<id>``. It shows
   who asks, the account signed in, and where the answer goes (with a warning
   when that is a program on this computer), offers the user's own live boards
   (``/oauth/requests/<id>``) and a read-only switch, and sends the browser on
   to the ``redirect_to`` that ``approve`` or ``deny`` answers. With
   ``?error=<code>`` it only explains why the request was stopped. A request
   that's gone (``404``, or ``422`` for an address that names none) says it
   has expired; any other failed load says so with :guilabel:`Try again`.
   An ``approve`` refused with ``422`` — a ticked board archived or deleted
   since the page loaded — loads the boards again, keeps only those still
   offered ticked, and says so. Messages are kept as translation keys, so
   they follow the page's own language switch, which loads nothing again.

``TimeTracker`` — ``/time-tracker``
   The running task, or the paused one, with Pause or Continue and End; the
   year/month filter; the table of entries grouped by day with totals and
   overlap warnings; the start/add/edit/delete dialogs;
   and the CSV export, built in the browser from the rows on screen. Uses
   ``/time-entries`` and its sub-routes. On a phone the bar keeps one line,
   Start and a ⋮ with Add entry and Export CSV (End is the strip's alone);
   the year and month go above the page, the strip is stacked, and
   ``TimeEntryList`` stands in for the table.

``SignIn`` — ``/signin``
   E-mail and password sign-in (``/auth/local/login``), or the Google button.
   Only a 401 or a 422 says the address or password is wrong.

``SignUp`` — ``/signup``
   Account creation (``/auth/local/register``), in the language chosen on the
   page. With ``?invite=<token>`` it previews the invitation
   (``/invitations/<token>``) and says who invited the user to which board;
   :guilabel:`Create account` waits for the preview, a failed one offers
   :guilabel:`Try again`, and only a 404 says the invitation is no longer
   valid. An address the backend refuses is said under the field.

``VerifyEmail`` — ``/verify-email``
   Opened from the verification e-mail: posts the token to
   ``/auth/local/verify-email`` and reports the result. Only a 400 says the
   link is invalid or expired; a server error or no answer offers
   :guilabel:`Try again`. The token works once — the backend forgets it as it
   verifies the address — so the page sends one check per link, even when
   React's development mode runs the effect twice (a ref remembers the token
   it checked); only :guilabel:`Try again` sends another. Opening the link
   again is still a new page, and the backend can't tell a used token from an
   unknown one, so "invalid" says the link may have been used already and
   offers :guilabel:`Sign in` first, then :guilabel:`Back to sign up`.
   Unguarded, so it works whether or not the user is signed in.
