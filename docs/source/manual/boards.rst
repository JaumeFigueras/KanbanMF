Boards and lists
================

The boards overview
-------------------

The boards overview is the first screen after signing in. Click
**KanbanMF** in the top bar to come back to it from anywhere.

.. figure:: img/boards-overview.png
   :alt: The boards overview.

   The boards overview.

Boards are grouped in sections:

:guilabel:`Starred`
   The boards you starred, for quick access. A starred board appears both
   here and in its own section.

:guilabel:`My Boards`
   The boards you created.

:guilabel:`Shared with me`
   Boards other people created and shared with you. The round avatar on each
   tile shows its owner.

:guilabel:`Templates`
   Starting points for new boards — see :doc:`templates`.

:guilabel:`Archived Boards`
   The boards you archived — see below.

Click a section's title to fold it away; KanbanMF remembers which sections
you folded, in this browser — except :guilabel:`Archived Boards`, which is
folded each time you open the overview. A section with no boards is shown
folded too; you can still unfold it. The box in the top bar searches
every board (see :doc:`search`). Above the sections, :guilabel:`New` creates
a board and :guilabel:`Overdue` opens the :doc:`overdue tasks <overdue>`
page.

The order, the stars and the colours are **yours alone**: someone you share a
board with can star it, colour it and place it differently on their own
overview without affecting yours.

Creating a board
~~~~~~~~~~~~~~~~

Click :guilabel:`New`, type its name and click **Save**. To star it straight
away, click the star at the right of its name, which fills in.

.. figure:: img/create-board.png
   :alt: The dialog to create a board, with a template chosen, the lists it
         will create and the colour it will get.

   Creating a board from a template.

If you have templates, or someone shared one with you, the dialog also offers
a :guilabel:`Template`. Choose one to start the board with a copy of its
lists — the dialog previews them. Leave it on :guilabel:`None (empty board)`
for a board with no lists.

Under :guilabel:`Color`, the board starts with the default look. To give it a
colour straight away, click :guilabel:`Choose`, the button with a palette: the
:guilabel:`Change Color` dialog opens, as from a board's tile (see
:ref:`manual-colours`), and **Save** gives the new board that colour;
:guilabel:`Reset to default` takes it back. With a template, the board gets
the colour you gave the template, shown there, unless you choose another. If
you do, the template's lists without a colour of their own take it too, as
lists you add later do. Choosing a template after a colour keeps the colour
you chose. Like any board colour it is yours alone, and you can change it
later from the tile's menu.

Starring and reordering
~~~~~~~~~~~~~~~~~~~~~~~

Click the star on a board's tile to star it, and again to unstar it. To
change the order of the boards in a section, drag a tile by its four-arrow
handle and drop it where you want it.

.. _manual-keyboard-moves:

Every handle you drag something by — a board's tile, a list, a card, a
checklist, a checklist item, a label — works from the keyboard too:
:kbd:`Tab` to the handle, press :kbd:`Space` or :kbd:`Enter` to pick the item
up, move it with the arrow keys, and press :kbd:`Space` or :kbd:`Enter` again
to drop it, or :kbd:`Escape` to put it back. On a board, the left and right
arrows move a list, or a card to the list beside it, and the up and down
arrows move a card within its list. A screen reader says what you picked up,
what it is over as it moves, and where you dropped it.

If a star or a new order can't be saved, for instance because the connection
dropped, a message at the bottom of the page says so, and the board goes back
to how it was. Restoring an archived board (see below) works the same way.

If your boards can't be loaded, the page says so where they would be, with a
:guilabel:`Try again` button, rather than show empty sections. Every page
does the same with what it shows: a board, a list's cards, the archive, the
overdue tasks, a search and the time tracker each say when they couldn't be
loaded.

The board menu on the overview
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Each tile has a menu (☰) at its top right.

.. figure:: img/board-tile-menu.png
   :alt: A board tile with its menu open.

   The menu of a board you own.

:guilabel:`Change Name`
   Rename the board. Owner only.

:guilabel:`Change Color`
   Pick the board's colour, or :guilabel:`Reset to default`. The colour tints
   the tile and the board itself, and is only what *you* see (see
   :ref:`manual-colours`).

:guilabel:`Share`
   Share the board with other people — see :doc:`sharing`. Owner only.

:guilabel:`E-Mail notification`
   Your due-date reminders for this board — see :doc:`notifications`.

:guilabel:`Archive Board`
   Owner only; see below.

On a board shared with you, the menu only has the items you can use: the
colour and your e-mail notifications.

Archiving and deleting a board
------------------------------

Archiving hides a board from the overview — for you and for everyone it is
shared with — without losing anything. To see your archived boards, unfold
:guilabel:`Archived Boards`, the last section of the overview.

While a board is archived, only you can open it: the people it is shared with
can't see or change it until you restore it. Anyone who has it open when you
archive it is told they no longer have access. Restoring it gives everyone
their access back, with nothing to share again.

.. figure:: img/archived-boards.png
   :alt: The Archived Boards section with one board.

   An archived board.

Each archived board's menu has :guilabel:`Restore Board`, which puts it back
where it was, and :guilabel:`Delete Board`, which deletes it permanently,
with its lists and cards. Deleting can't be undone, and a board can only be
deleted once it is archived.

Working on a board
------------------

Click a board's tile to open it.

.. figure:: img/board.png
   :alt: A board with four lists.

   A board.

The bar under the board's name holds:

:guilabel:`Add List`
   Add a new list at the right end of the board.

:guilabel:`Labels`
   The board's labels — see :ref:`manual-labels`.

:guilabel:`Sort cards`
   How the cards are ordered in every list of the board — see
   :ref:`manual-sorting`.

:guilabel:`Archived Lists & Cards`
   The board's archived lists and cards — see :ref:`manual-archive`.

The menu (☰) at the right of the bar has your :guilabel:`E-Mail notification`
settings for the board, and the box in the top bar searches the board (see
:doc:`search`).

On a phone the bar keeps only the board's name and its menu, a ⋮ there (the
☰ is the top bar's). The four buttons are the menu's first entries, before
:guilabel:`E-Mail notification`; :guilabel:`Sort cards` opens the sort options
in the menu's place.

What you do on the board itself — dragging a list or a card, archiving one
from its menu, restoring one from the archive — is saved straight away. If it
can't be saved, for instance because the connection dropped, a message at the
bottom of the page says so, and the board shows things as they were: a list or
card you dragged goes back to its place, and one you archived stays. Without a
connection the board can't check what's saved, so it says instead that the
cards of the lists involved couldn't be loaded (or, for a list you dragged,
the board), until you click :guilabel:`Try again`.

Lists
~~~~~

Each list's header has three controls: the four-arrow handle to drag the
list to another position, **+** to add a card to it (see :doc:`cards`), and
the list menu (☰).

On a phone each list is nearly as wide as the screen, with a sliver of the
next one at the right. Swipe sideways to go from list to list: the board
always settles on one.

.. figure:: img/list-menu.png
   :alt: A list with its menu open.

   The list menu.

:guilabel:`Archive All Cards`
   Archive every card in the list in one go — handy for clearing out a
   *Done* list. The list itself stays. It asks first, saying how many cards
   it will archive, since getting them back means restoring them one by one
   from the :ref:`archive <manual-archive>`.

:guilabel:`Rename List`
   Change the list's name.

:guilabel:`Change Color`
   The list's colour, again only for you. New cards you add to a coloured
   list take its colour (see :ref:`manual-colours`).

:guilabel:`Archive List`
   Hide the list, with all its cards, from the board.

Everyone with access to the board can add, rename, reorder and archive
lists.

.. _manual-sorting:

Sorting cards
~~~~~~~~~~~~~

.. figure:: img/sort-cards.png
   :alt: The Sort cards menu.

   The sort options.

:guilabel:`Custom order`
   The order you arrange by dragging cards. This is the default.

:guilabel:`Due date`
   Cards with no due date first — still in the order you dragged them into —
   then the dated ones, soonest first. Only the undated cards can be moved by
   hand; a dated card's place follows from its date.

:guilabel:`Alphabetically (A-Z)` and :guilabel:`Alphabetically (Z-A)`
   By card name.

The choice applies to every list of the board, and is remembered per board,
in this browser.

.. _manual-archive:

Archived lists and cards
~~~~~~~~~~~~~~~~~~~~~~~~

:guilabel:`Archived Lists & Cards` in the board's bar (on a phone, in its ⋮
menu) shows what has been archived on the board: archived lists, with their
cards, and archived cards from lists that are still on the board. They're
shown one under another, in one column: on a phone as wide as the screen.

.. figure:: img/archive-view.png
   :alt: The Archived Lists & Cards view.

   Archived lists and cards.

Use a list's or a card's menu (☰) to :guilabel:`Restore` it to the board.
The board's owner can also delete it permanently from the same menu; that
can't be undone. :guilabel:`Return to Board`, at the start of the bar (on a
phone, an arrow), takes you back. While the archive is open, the box in the
top bar searches it (see :doc:`search`).

Cards and people who left the board
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

When someone is removed from a board, the cards they are on are archived and
replaced by copies without them (see :doc:`sharing`). In the archive, those
originals are marked :guilabel:`Replaced`, and they can never be restored:
the copy is already on the board. Trying to restore one explains why, and
:guilabel:`Open the current card` takes you to the copy.

.. figure:: img/card-replaced.png
   :alt: The dialog that explains a card was replaced, with a button to open
         the current card.

   A replaced card can't be restored.

An archived card can also hold someone who was removed while it was
archived. It can't be restored as it is either; the dialog names the people
who left, and :guilabel:`Copy Card` makes a copy without them instead. If
they are given access to the board again, the card can be restored.

Restoring an archived list works differently, since it brings back all its
cards at once: the list is restored, and any of its cards that holds people
who left the board is replaced as described above, with you taking their
place.
