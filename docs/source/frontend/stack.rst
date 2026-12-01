Stack and how it works
======================

The stack
---------

React 19 and TypeScript
   Function components and hooks throughout; the TypeScript build
   (``tsc -b``) is part of ``npm run build``, so a type error stops a build.

Vite
   The development server, with hot reloading and the ``/api`` proxy, and
   the production build into ``frontend/dist``.

Material UI (MUI)
   Every component on screen, the light and dark themes, and the date and
   time pickers (``@mui/x-date-pickers``).

react-router
   The routes, in ``src/App.tsx``.

react-i18next
   The English and Catalan interface.

dnd-kit
   Dragging boards, lists, cards, labels and checklists into order.

dayjs
   Dates: parsing, arithmetic, and formatting in the user's locale.

The application shell
---------------------

``src/main.tsx`` mounts ``App`` inside ``ThemeToggleProvider``.
``src/App.tsx`` applies the light or dark MUI theme, sets up the router and
wraps every route in ``AuthProvider``. The routes are:

.. list-table::
   :header-rows: 1
   :widths: 30 25 45

   * - Path
     - Page
     - Guard
   * - ``/boards``
     - ``Boards``
     - ``ProtectedRoute``
   * - ``/boards/:boardId``
     - ``Board``
     - ``ProtectedRoute``
   * - ``/time-tracker``
     - ``TimeTracker``
     - ``ProtectedRoute``
   * - ``/overdue``
     - ``OverdueTasks``
     - ``ProtectedRoute``
   * - ``/search``
     - ``SearchResults``
     - ``ProtectedRoute``
   * - ``/oauth/consent``
     - ``OAuthConsent``
     - ``ProtectedRoute``
   * - ``/signin``, ``/signup``
     - ``SignIn``, ``SignUp``
     - ``PublicRoute``
   * - ``/verify-email``
     - ``VerifyEmail``
     - none — it must work signed in or out
   * - anything else
     - redirect
     - to ``/boards`` if signed in, ``/signin`` if not

``ProtectedRoute`` shows a spinner while ``AuthProvider`` checks the session,
then either the page or a redirect to ``/signin``; ``PublicRoute`` sends a
signed-in user to ``/boards``. When the check gets no answer at all (see
`Signing in and staying signed in`_), ``ProtectedRoute`` shows
``UnreachablePage`` instead — *KanbanMF couldn't be reached*, with
:guilabel:`Try again` — and the ``/`` redirect goes to the boards to show it.

A page that sends the user to sign in is where they come back to afterwards:
``ProtectedRoute`` keeps its path in ``sessionStorage`` (``utils/returnTo.ts``),
and ``SignIn``, ``PublicRoute`` and the ``/`` redirect go there instead of
``/boards``; the next protected page shown clears it. It lives in
``sessionStorage`` rather than in router state because Google sign-in leaves
the app and comes back to ``/`` through the backend. This is what takes Claude's
connection request through sign-in to the consent page, and it also brings an
expired session back to the board it was on.

Signing out is not an expired session: the next sign-in on that tab, perhaps
someone else's, starts at ``/boards``. ``logout()`` sets the context's
``loggedOut`` flag, and ``ProtectedRoute`` remembers nothing while it is set
(the next ``login()`` clears it). The flag is needed because the order of
events can't be relied on: React Router applies the navigation to ``/signin``
as a transition, after the render in which the token is already gone, so
``ProtectedRoute`` first sees the page it is on with no session.

``logout()`` never rejects. When the server can't confirm the sign-out (no
answer, or a server error) it still signs the page out, but the refresh cookie
may still be good, and opening the app again would sign back in; it then also
sets ``signOutUnconfirmed`` (until the next ``login()``), and the sign-in page
shows a warning. That flag is in the context too, not in the router state of
the navigation to ``/signin``, for the same reason: ``ProtectedRoute``'s own
redirect to ``/signin`` can land after it and replace it.

Whatever can be clicked can also be reached with the keyboard, and is
announced by screen readers for what it is: a link when it leads to another
page, a button when it acts on this one. A ``Box`` or ``Typography`` with an
``onClick`` is neither, and :kbd:`Tab` skips it. That is how the top bar's
profile, its KanbanMF title and the cards on the overdue and search pages
used to be. The profile is now a ``ButtonBase`` that says it opens a menu
(``aria-haspopup``, ``aria-expanded``, ``aria-controls``). The title is a
``Link`` to ``/boards``, and each card a ``CardActionArea`` rendered as a
router link, so both also open in a new tab. So were the buttons that led
to another page by calling ``navigate()``: the board tiles,
the boards page's :guilabel:`Overdue`, the time tracker's button, the back buttons
and the search page's matching boards. Each is now the same MUI component
rendered as a router link (``component={RouterLink}``), so it looks as it
did. A tile is dragged by its handle only, so its body can be a link. The
cards on a board are the one exception: the card itself only takes a click,
but its menu has :guilabel:`Edit Card`.

Every button has a name, in the page's language. The buttons that every
board, list or card repeats are named after it — "Menu for Website
redesign", "Add a card to To do", "Move the list Doing" — or a screen
reader's list of buttons would show the same name over and over. A tooltip
names the button it wraps, but a name the button gives itself wins, so a
tile's star shows "Star" and is called "Star Website redesign". So are the
buttons each item repeats in the checklist dialog, after the item's number,
as its field is: "Remove item 2" beside "Item 2". The signed-out pages'
controls (language, theme, show password) are translated like everything
else. Where a form has more than one password, each show-password button
says which: "Show the repeated password" on the sign-up page, "Show the
current password" and "Show the new password" in the change-password
dialog. :kbd:`Tab` reaches each, after its field.

Signing in and staying signed in
--------------------------------

``AuthProvider`` (``src/context/AuthContext.tsx``) owns the session. On start
it has no access token: it asks for one with the refresh cookie (below) and,
if there is a session, calls ``/api/v1/users/me``, which also sets the
interface language from the user's preferences. No session, and the user is
signed out.

Only a refusal ends a session: the refresh answering ``401`` or ``403``
(no session, or not any more), or ``/users/me`` doing so. No answer, or a
server error — the proxy's ``502`` while the backend restarts, a laptop
waking up before its network — says nothing about the session, which may
well still be good, so nothing is decided on it:

- ``/users/me`` failing that way leaves the user signed in; the top bar says
  it couldn't load the profile (below), and loads it again on every page.
- The start-up refresh failing that way sets ``unreachable``, and
  ``ProtectedRoute`` says so with :guilabel:`Try again`, which runs the check
  again (``retryStartUp()``). The signed-out pages are shown as usual: they
  report a failed request themselves.
- In the middle of work, ``refreshAccessToken()`` rejects with
  ``RefreshUnanswered`` and keeps the token as it is. The request that needed
  it fails like a dropped connection, so its page says it couldn't load or
  save, and the next ``401`` tries the refresh again.

All three used to sign the tab out: the user landed on the sign-in page with
a session that was still good, and only a reload, once the server answered,
signed them back in.

The tokens themselves are explained in :doc:`../backend/stack`: a 15-minute
access token the frontend keeps, and a 30-day refresh token in an
``HTTP-only`` cookie it never sees. The access token is kept **only in
memory**, in ``src/api/client.ts`` — never in ``localStorage``, where any
script running in the page could read it at any time and where it stayed on
disk after the browser closed. The price is one refresh per page load and per
tab.

Each refresh rotates the cookie, which every tab shares: two tabs refreshing
at the same moment would send the same cookie, and the one that lost the race
would be signed out. ``refreshAccessToken()`` therefore takes a Web Lock
(``navigator.locks``) around the request, so the tabs take turns and the
second one sends the cookie the first one just received. Within a tab,
concurrent callers share one refresh.

Talking to the API
------------------

Every authenticated call goes through ``apiFetch()`` in
``src/api/client.ts``. It adds the ``Authorization`` header and the tab's
``X-Client-Id``, and when an answer is ``401`` it refreshes the access token
once through the cookie and repeats the request. Callers never deal with
expiry. Concurrent ``401``\s share a single refresh instead of each starting
their own, which matters because a refresh token works only once.

Relative URLs only
~~~~~~~~~~~~~~~~~~

Every call uses a **relative** URL — ``/api/v1/...`` — and the WebSocket URL
is built from ``window.location``. The page and the API therefore always
share an origin:

- in development, Vite serves the page on port 5173 and proxies ``/api``,
  WebSocket upgrades included, to ``http://localhost:8000``
  (``frontend/vite.config.ts``), and ``/mcp`` and ``/.well-known/oauth-*``
  too, so the MCP server can be tried at ``http://localhost:5173/mcp``;
- in production, Apache serves the built page and proxies ``/api`` (and
  ``/mcp`` and the OAuth discovery documents) to the backend
  (:doc:`../setup/production`).

In production the page is served with a Content-Security-Policy
(``deploy/apache-kanbanmf.conf``): scripts only from this site — no inline
``<script>``, no ``onclick=``, no ``eval`` — styles from this site or inline
(Emotion writes them at run time), images from this site or ``blob:``, and
requests only to this site. The development server sends no such header, so
something that breaks it only shows in production: a font or script from a
CDN, an image from another host, or a ``data:`` URL needs the policy changed
first.

No CORS, no host or port to configure, and the cookie just works. A hardcoded
``http://localhost:8000`` would seem to work in development and break in
production, where the browser can't reach port 8000 at all. New code should
use ``apiFetch`` with a relative path.

When a load fails
~~~~~~~~~~~~~~~~~

A page that reads ``r.ok ? r.json() : []`` turns a server error into "no
boards" or "no overdue tasks", which reads as an answer. Loads go through
``loadJson()`` instead, which rejects anything but an ``ok`` answer just as a
dropped connection, and the page keeps where its load stands in a
``LoadState`` — ``'loading'``, ``'failed'`` or ``'loaded'``. Its "nothing
here" text shows only once ``'loaded'``; ``'failed'`` shows a ``LoadFailure``
with :guilabel:`Try again` in its place, and the boards page, the archive,
the overdue tasks and the time tracker show nothing at all while
``'loading'``. Try again goes back to ``'loading'`` first, so a second failure
shows as a new answer rather than as nothing happening. The search page shows
:guilabel:`Searching…` until its answer, and keeps a failure with the query it
belongs to, as it keeps its results.

A fetch made again later — on a notification, or after a change that
failed — replaces what was there when it fails too: the page can no longer
tell whether what it shows is still true. On the board, a list whose cards
couldn't be loaded says so in its column and loses the cards it showed; the
board doesn't ask for them again on its own (Try again does), and a card
dropped on it goes back, since the order the drop saves would leave out the
cards not shown. The board itself, or its lists, failing replaces the whole
page.

The boards page and the board page also ask ``/users/me`` who the user is,
and that answer is part of their load. On the boards page it tells which
templates are the user's own (the Templates section mixes theirs with shared
ones); on the board page it tells whether the user owns the board, which
shows :guilabel:`Delete` in the archive. Without it, a template of the user's
would look like someone else's and Delete would be missing, without a word.
So the boards page shows its sections once both the boards and that answer
are in, and its failure shows the same ``LoadFailure`` as the boards'; on the
board page it fails the page as the board does. Try again asks again for
whichever failed.

A board's lists refused (``403`` or ``404``) most likely mean the board was
taken away — unshared, archived for someone it was shared with, deleted —
and the board's own answer then shows the Forbidden page. The lists usually
answer first, though, so saying they couldn't be loaded would flash on the
way to Forbidden. A refused list asks for the board again instead, and waits
for that answer: Forbidden, or, if the board still opens, the lists' failure.
``loadJson()`` rejects with an ``HttpError`` carrying the status, which is
how the page tells a refusal from a server error; any other failure of the
lists says so at once. A notification that fetches the lists after the user
lost the board thus also ends on Forbidden.

The top bar loads the user's profile on every signed-in page. A failure leaves
the page where it is, and puts :guilabel:`Try again` at the top of the user
menu. The name and the language dialogs start from that profile, and save
every field they show, so their menu entries wait for it rather than open on
defaults. (The bar used to go to ``/signin``, which sends a signed-in user on
to the boards, whose bar failed the same way: the board or search the user was
on was lost, and while the failure lasted the page bounced between the two.)
An expired session needs nothing from the bar: the refused refresh clears the
token, and ``ProtectedRoute`` goes to ``/signin``, remembering the page.

The signed-out pages keep the same line between no answer and a refusal.
Signing in, signing up and the verification link say *KanbanMF couldn't be
reached* when the request gets no answer, and *Something went wrong* when the
server fails; only the backend's own refusal says the password is wrong, the
link invalid or expired, or the invitation no longer valid — told by the
status, and by ``detail`` where one status covers several things (a 400 from
``/register`` is an expired invitation only with that ``detail``, and a 422
is the address only when its ``loc`` names it). The invitation preview is a
load like the others, with a ``LoadFailure``, and :guilabel:`Create account`
waits for it, since it decides which address is locked.

Real-time updates
-----------------

``src/api/ws.ts`` keeps one WebSocket per tab, opened when the user signs in,
closed when they sign out, and reopened three seconds after it drops. Its
first message is ``{"type": "auth", "token": ...}`` with the access token:
the token isn't in the address, which the web server logs. If the backend
refuses it (close code 1008 — usually a token that expired while the computer
slept), the client refreshes the token three seconds later, which reconnects
it, or signs the user out if the session is gone. A refresh that gets no
answer is tried again every three seconds, until one is answered, the user
signs out, or a token got by a page's request has reconnected the socket. Messages say what changed — ``card_moved`` on such board and
list — and are handed to every subscriber.

Pages subscribe with ``subscribeToNotifications()`` and react by refetching:
the board page reloads its lists on a ``list_*`` event for its board, one
list's cards on a ``card_*`` event naming that list, and every list's cards on
``labels_changed``, as every card shows its labels. It never tries to apply
the change to its state by itself, so what it shows is always exactly what the
server returns, per-user colours and order included. A message tagged with
the tab's own client id (``isOwnNotification()``) is ignored: that tab made
the change and already shows it.

The messages sent while a tab has no socket are lost. So when a socket opens
again after a drop, or after a refused token was replaced, ``ws.ts`` tells
every page that subscribed with ``subscribeToReconnects()``, and each fetches
again everything it shows: the board page its board, lists and every list's
cards (an open card dialog gets its card from them), the boards page its
boards (and the archived boards when shown), the overdue tasks, the search
results, and an open share dialog its people and invitations. Not on a tab's
first socket since signing in: the pages fetched what they show as they
opened. The archive view has no live updates at all: it shows what it
fetched when it opened.

That leaves one gap, known and not yet closed. A tab is told of changes only
once the backend has read its socket's token, and the backend doesn't say
when that is, so a page can't wait for it before fetching. A change made
between a page's fetch and that moment is never shown, until something else
changes there or the page is reloaded. When a tab loads, the page's first
fetch and the socket's token go out side by side; on a reconnect, the fetch
starts as the token is sent. Closing it needs the backend to answer the
token, so the pages can fetch after the answer. The end-to-end tests wait
for that moment their own way (see `The end-to-end harness`_).

Several changes in a row send several messages, and so several requests for
the same thing, whose answers can come back in any order: an older one
arriving last would put back what the newer one replaced. Every page that
fetches the same thing again sends those requests through a ``latestOnly()``
tracker (``src/utils/latest.ts``), keyed by what they fetch, which drops any
answer a newer request with the same key has replaced: the board's lists,
each list's cards and the colours; the boards page's boards and archived
boards; the overdue tasks; and the time tracker's entries, for a month
changed quickly. The search page uses one key for every search, whatever its
query: it keeps its answer with the query it belongs to, so an answer for an
older query never showed, but arriving after the new query's it replaced
those results, and the page said *Searching…* over results it had received.

The board loads the cards of each list it hasn't shown yet in one effect,
which runs again whenever another list's cards arrive; it skips the lists
whose cards are already on their way, or each answer would ask again for
every list still waiting.

.. graphviz::
   :caption: One change, every other tab.
   :alt: A user action calls the REST API; the backend notifies all tabs; the
         other tabs refetch over REST.

   digraph flow {
     rankdir=LR;
     node [shape=box, style="rounded,filled", fillcolor="#E3F2FD", color="#1976D2"];
     edge [color="#555555"];
     action [label="User action\nin tab A", fillcolor="#FFF3E0", color="#F57C00"];
     rest   [label="apiFetch\nPATCH /api/v1/…"];
     api    [label="Backend"];
     ws     [label="ws.ts\nin every tab"];
     refetch[label="Tab B: apiFetch GET\n→ new state", fillcolor="#E8F5E9", color="#388E3C"];
     ignore [label="Tab A: own change,\nignored", fillcolor="#F5F5F5", color="#9E9E9E"];
     action -> rest -> api -> ws;
     ws -> refetch;
     ws -> ignore [style=dashed];
   }

The tab id is a random UUID kept in memory, new on every page load, so two
tabs of the same browser count as two clients — even a duplicated tab, which
gets a copy of the other one's ``sessionStorage``.

Drag and drop
-------------

dnd-kit drives every reorder. On a board, lists and cards share one
``DndContext``, because a card can move from one list's column to another's;
a custom collision rule makes a dragged list only look at other lists. While
dragging, the page moves the item in its own state so the drop feels
immediate, then saves:

- a list's new position as the board's full list order;
- a card moved to another list with a ``PATCH`` of its ``list_id``;
- a card's new position, in the *custom* sort order, as the list's full card
  order.

Under the *due date* sort, only cards without a due date can be reordered by
hand, and under the alphabetical sorts positions aren't saved at all; see
``src/utils/cardSort.ts``. The boards page orders board tiles the same way,
per section, and dialogs reorder labels, checklists and checklist items.

The card's order waits for its move, since the backend refuses an order that
names a card it still has in another list. If either is refused, or isn't
sent at all, the board puts the lists the drag touched back as they were when
it started (it keeps a copy of every list's cards and order at the start),
fetches them again, and says so in a ``FailureMessage`` at the foot of the
page. With a connection, the fetch shows whatever the server has; without
one, it fails too, and those lists say their cards couldn't be loaded (see
`When a load fails`_). A list reorder,
and a tile on the boards page, go back the same way. So does a label moved in
the Labels dialog, which says so in the dialog, then fetches the labels again:
the backend refuses an order that doesn't name every label, so a refusal most
likely means one was added or deleted elsewhere, and trying again with the
labels as they are now can work. The other changes made
on these pages without a dialog — archiving a card or a list from its menu,
*Archive All Cards*, a star, restoring a board, list or card — leave the page
as it was when they fail (a star goes back) and say so the same way; the
archives and restores also fetch again what they touched, in case it changed
elsewhere meanwhile. The time tracker says the same when the task being
tracked can't be ended, paused or continued; a refusal fetches the month
again, as the task may have been ended, continued or deleted in another tab,
which no notification would tell it (time entries are private, so they send
none). Both its :guilabel:`End` buttons, :guilabel:`Pause` or
:guilabel:`Continue`, and :guilabel:`Start` are disabled while one of these
is on its way.

While a card is moved, and until its drop is saved or undone, the board
fetches no list's cards, though notifications may ask for them: an answer
would put a list back as the server has it, without the card the move put
into it (which then showed nowhere, and was never saved) or with the card it
took out (which then showed twice). The lists asked for meanwhile, and those
whose answer arrives meanwhile, are fetched once the last move under way is
over (``cardFetchHoldRef`` in ``Board.tsx``).

On a phone, a list is nearly as wide as the screen, and the board snaps a
swipe to a list (CSS scroll snapping). Snapping is off while something is
dragged: dnd-kit scrolls the board in small steps while the pointer is near
its edge, and each of them would snap to the next list, taking the board to
its last one at once. Let go, snapping comes back, and the board settles on
the nearest list.

Every reorder also works from the keyboard: each ``DndContext`` has dnd-kit's
``KeyboardSensor`` beside the pointer one, with ``sortableKeyboardCoordinates``
for the arrow keys. The board needs a rule of its own: as its lists, cards and
the lists' drop areas are all drop targets together, the stock one would take
a list onto its own cards, or a card past the next one into its list's drop
area. ``boardKeyboardCoordinates`` (in ``Board.tsx``) moves a list only among
the lists, and a card up and down within its list, or sideways to a card of
another list or into an empty one. Escape cancels a move, with the keyboard or
the mouse; on a board, ``onDragCancel`` undoes a card's move into another list
as a drop on a list whose cards couldn't be loaded does. A card let go away
from every list doesn't go back: ``closestCenter`` always finds a nearest drop
target, so the card is already shown in the list nearest to it, and lands
there. In a dialog, MUI keeps Escape for closing
it and stops it before it reaches the document, where dnd-kit listens, so the
dialogs pass it on themselves (``cancelDragOnEscape``). What a screen reader
hears comes from ``src/utils/dragAccessibility.ts``: the instructions every
handle points to, a role description in place of "button", and announcements
that name the item and what it is over, in the page's language.

In the custom order, a card dragged into another list also goes into that
list's order, at the place where it's shown. ``sortCards`` draws a card
missing from its list's order at the top, while dnd-kit shows it lower, where
the pointer or the arrow keys took it; dnd-kit then reported the card above
that place as the one it was over, which is what a screen reader was told.
With the card in the order, the two agree. The list's order comes again with
its cards, and an undone move puts it back.

Theming and colours
-------------------

``appTheme(dark, language)`` (``src/theme/index.ts``) builds the MUI theme:
light or dark, with MUI's own texts in the given language (see
:ref:`below <frontend-mui-texts>`). On a phone (``breakpoints.down('sm')``)
it brings every dialog to 8 px from the screen's edges, as the boards page's
sections are, instead of MUI's 32 px: one rule for all of them, so no dialog
is narrower than another. ``AppThemeProvider`` builds it again when
either changes: ``ThemeToggleContext`` switches light and dark and remembers
the choice in ``localStorage``, per browser, and the language comes from
i18next. Board, list and card colours come from the
API — they are per user — and are applied as tints, blended into an opaque
colour where tints nest (a card on a coloured list) so they don't bleed into
each other (``src/utils/colorTint.ts``). On the board page, the viewer's
colour for every list and card is in one map, fetched with the lists. Columns
and cards draw from it and keep no colour of their own, and a colour saved
from a menu goes back into the map. That way the floating copy of a dragged
list or card, and a card drawn afresh in the list it's dropped in, all show
it. Pickers offer the fixed palette in ``src/utils/colorPalette.ts``.

What the browser keeps
----------------------

``localStorage``: the theme, each board's card sort mode, and which sections
of the boards page are folded. ``sessionStorage``: the page to come back to
after signing in. The access token and the tab's client id stay in memory
only, so every page load starts without them. Everything else comes from the
server on every load.

All of it goes through ``src/utils/storage.ts`` (``readStored``,
``writeStored``, ``removeStored``), and ``eslint.config.js`` refuses any other
use of ``localStorage`` or ``sessionStorage`` in the app's code. A browser that
blocks site data throws as soon as either is read — a ``SecurityError`` from
the property itself, not only from its methods — and a full storage throws on
writing. Read straight, that was a blank page, since the theme is read before
anything is drawn; through these functions the app works and only forgets. What
is read back is checked too: a sort mode that isn't one is the custom order,
and only true or false is taken for a folded section. The tests block the
storage with ``blockSiteData()`` (``src/test/blockSiteData.ts``).

Internationalisation
--------------------

``src/i18n/index.ts`` sets up i18next with two languages, English and
Catalan, from ``locales/en.ts`` and ``locales/ca.ts``. English is the default
and the fallback for any missing key. Signed out, the language box on the
sign-in page decides; signed in, the user's preference does, applied when the
session is checked and whenever the user changes it.

Dates are formatted separately from the language: the user's *dates & times
format* (``en``, ``en_GB`` or ``ca_ES``) picks the ``Intl`` and dayjs locale
(``src/utils/locale.ts``), so the interface can be in English with European
dates.

A new text means a new key in **both** ``en.ts`` and ``ca.ts``.

.. _frontend-mui-texts:

MUI writes some texts of its own: a drop-down's arrow and clear buttons and
its "No options" and "Loading…", an alert's close button, and everything in
the date pickers (the dialog's title, its tabs and buttons, the clock's
columns, the empty field's ``DD/MM/YYYY``). The theme gives MUI these from
the app's translations, most of them in a ``mui`` section of the locale
files, so a language switch reaches them too. English uses MUI's own words,
so it reads as MUI ships it. MUI's own Catalan sits underneath, for what the
app never shows (the week numbers, the range pickers); it isn't used for the
rest because it gets some wrong (*Obert*, the adjective, for the drop-down's
Open; *Tancat* for an alert's Close; the date and time tabs swapped) and puts
the others in the infinitive, where KanbanMF uses the imperative. In Catalan
the empty field reads ``DD/MM/AAAA``.

The theme also writes the calendar's weekdays in two letters, where MUI
writes one: one letter repeats (T and S in English), and in Catalan every
weekday is a D. Those names, like the months, come from the dayjs locale, so
they follow the dates & times format, not the language.

.. _frontend-testing:

Testing
-------

Two suites test the frontend: Vitest runs the components, pages and helpers
in Node, and the end-to-end suite runs the production build in Chromium,
against a real backend. How to run them is in :doc:`../setup/workflow`, and
:doc:`code/tests` describes each helper; this part is about why they work
the way they do.

Vitest, with the backend faked at the network
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

The tests run in jsdom, a browser's DOM written in JavaScript, with React
Testing Library: they find what's on screen by its role and name, as a
screen reader would, and click and type with ``user-event``. Each test checks
one behaviour, and its name says which. A test sits next to the file it
tests.

The backend is faked by MSW (Mock Service Worker), which answers the app's
requests at the network rather than replacing the app's own functions. So
``apiFetch``, the refresh and retry of an expired token, and every path for
an error status, a refusal or no answer run as they do in a browser. A test
says what the server answers, and can hold an answer back to see what the
page shows meanwhile (``heldAnswer``). The fake server starts with no
endpoints at all (``src/test/server.ts``): each test declares the ones it
touches, usually with ``fakeEndpoint()`` (``src/test/endpoints.ts``), which
also records what each received, as the backend would read it. A request no
test declared never reaches the network: it fails, as one without a
connection would, and so does the test, whatever the page made of the
failure. Every endpoint a test touches is one it declared. A test must also
wait until its page has finished loading: a request sent just before it ends
can reach MSW only once its endpoints are gone, and fails the next test.

``renderWithProviders()`` (``src/test/render.tsx``) draws a component the way
the app does: the MUI theme, a router at the address the test gives, and, if
asked, a signed-in session, whose start-up refresh and ``/users/me`` it
answers. ``src/test/fixtures.ts`` builds complete API objects with plain
defaults, so a test names only what it's about.

The WebSocket is replaced by ``FakeWebSocket`` (``src/test/fakeWebSocket.ts``),
installed after MSW starts, as MSW wraps the browser's WebSocket and the app
must get the fake. It records what the app sends, and a test plays the
server with it: it opens the socket, sends a notification, drops the
connection. ``src/test/setup.ts``, which runs before every test file, also
puts back after each test what outlives it: the access token and the socket,
both kept in module state, the storage, and a clock the test fixed.

Every test starts in English and runs in the ``Europe/Madrid`` time zone,
whatever the machine's, as due dates, overdue cards and the time tracker
depend on it. A test gets 15 seconds, and each ``waitFor`` or ``findBy…``
10, where the defaults are 5 and 1: with every file running in parallel,
and more so with coverage, the heaviest dialogs took several seconds on a
development machine. A wait still ends as soon as what it waits for is
there, so the longer limits only slow down a test that fails.

Where jsdom stops
~~~~~~~~~~~~~~~~~

jsdom isn't a browser, and some of what the app does needs one:

- **Layout.** jsdom places nothing: every element is at the top left, with
  no size. dnd-kit works out what a dragged item is over from where things
  are, so a mouse drag can't be tested there, nor where the arrow keys take
  an item. Vitest still picks items up with the keyboard, and checks what a
  screen reader is told and what is sent (``src/test/drag.ts``).
- **Web Locks.** jsdom has no ``navigator.locks``. A Vitest test fakes one,
  to check that the refresh asks for it, but not that two tabs really take
  turns.
- **The refresh cookie.** It is HTTP-only, and set and replaced by the
  backend, which Vitest doesn't run: whether a reload or a second tab stays
  signed in can't be seen there.
- **The Content-Security-Policy.** Only production sends it, from the Apache
  vhost, and jsdom wouldn't enforce it.

These are what the end-to-end suite is for, beside the paths that cross the
frontend and the backend, such as live updates, Claude's connection and a
time tracker pause outlasting a reload.

The end-to-end harness
~~~~~~~~~~~~~~~~~~~~~~

The tests are in ``e2e/``, in Python, with pytest and Playwright, as the
screenshot script is, so they use the backend's virtualenv and can make what
they need with the backend's own models.

Each run starts everything and throws it away afterwards
(``e2e/conftest.py``), on free ports, so it needs nothing running first and
never touches the development servers or database:

- a PostgreSQL of its own (``pytest-postgresql``, as the backend's tests),
  with the schema built by ``alembic upgrade head``, as in production — the
  backend's tests build theirs from the SQL files instead;
- the backend from the working copy, with e-mail and Google sign-in off
  through environment variables, which outrank ``backend/.env``;
- the frontend's production build, served by ``vite preview`` with the
  Content-Security-Policy read from ``deploy/apache-kanbanmf.conf`` (the
  WebSocket's host replaced by the run's address), so what production would
  block fails the tests.

Users are made straight in the database (``make_user``), as the API would
send a verification e-mail, and a test signs in the same way (``sign_in``): a
session in the database, and its refresh cookie in the browser, as the
sign-in form would leave them. The form allows 30 sign-ins per 15 minutes
from one address, and every test comes from the same one, so only the tests
of signing in, and of Claude's connection when signed out, use it. Boards and
cards are made through the API, as their owner would make them
(``make_board``, ``api``).

Each test gets a browser context of its own (cookies, storage) and makes its
own users, with addresses no other test uses, and boards, so no test depends
on another or on their order. Any error in the browser's console, a CSP
violation among them, and any exception the page doesn't catch fails the
test, whatever it checks; a test that causes one on purpose takes it out. The
browser's own note of a request that got an error status isn't counted: the
app deals with those, and the tests check what it shows. Tests wait for what
the page shows, never for a fixed time: Playwright's ``expect`` waits until
it holds, and the helpers in ``e2e/dragging.py`` read the page again until
it does (``eventually``). A fixed wait only gives something that mustn't
happen the time to show, such as a request a drop shouldn't send
(``nothing_sent``).

Live updates need two people, so ``another_browser`` opens a second browser
context, signed in as someone else; its errors fail the test too. A page is
told of changes only once the backend has read its socket's token, which the
backend doesn't say (see `Real-time updates`_). So ``listening()``
(``e2e/live_updates.py``) makes a change that changes nothing — the board's
list order, sent again as it is — until every page has been told of it, and
only then does the test make its own. The tests also check that the page
that made a change fetches nothing again for it. A dropped connection is
made by the test, between the page and the backend
(``page.route_web_socket``), as Chromium's offline mode leaves an open
WebSocket alone.

For Claude's connection, the test plays Claude
(``e2e/test_claude_connection.py``): it finds the authorization server from
the MCP server's 401, registers, and sends the browser to the consent page,
all through the app's own address, as in production. The callback is a
``.example`` address, never a real host; the browser's request for it is
answered by the test (``page.route``), which reads the code from it, so
nothing leaves the computer.

``make test-e2e-cov`` takes its coverage from the browser: Chromium records
the code each page runs (V8 coverage, taken before each ``goto`` or reload
too, which would throw it away), and ``e2e/coverage.mjs`` maps it back to
``frontend/src`` through the build's source maps, with the tools Vitest's
coverage uses. It isn't added to Vitest's: it shows what the end-to-end
tests leave untried, which is how three drag paths that no test ran were
found.

Conventions for new UI
----------------------

- One component per file in ``src/components/``; one file per route in
  ``src/pages/``.
- API calls through ``apiFetch`` with relative URLs, and loads through
  ``loadJson()`` with a ``LoadState``, so a failure shows a ``LoadFailure``
  rather than no data (see `When a load fails`_); a change made on the page
  itself, not in a dialog, that fails says so in a ``FailureMessage``.
- Every visible text through ``t('…')``, with its key in both locale files.
- Subscribe to WebSocket events and refetch, rather than patching state
  from a notification; subscribe to reconnects too, and send the refetches
  through ``latestOnly()`` (see `Real-time updates`_).
- Whatever can be clicked is a button, or a link when it leads to another
  page, with a name in the page's language (see `The application shell`_).
- ``localStorage`` and ``sessionStorage`` only through ``src/utils/storage.ts``.
