Time tracker
============

The time tracker records how long you spend on which card: start a task when
you begin, end it when you stop, and the time is logged. Your time entries are
**private** — nobody else can see them, not even the owner of the board the
card is on.

Click the timer icon in the top bar to open it.

.. figure:: img/time-tracker.png
   :alt: The Time Tracker page, with a task running and a table of entries
         grouped by day.

   The time tracker.

Tracking a task
---------------

Click :guilabel:`Start`, then choose the board, the list and the card you are
going to work on. Boards and lists you have tracked time on most in the last
three months are offered first. Each card is shown with its labels, in
alphabetical order (the first three, then how many more), so cards with the
same name can be told apart. Add a comment if you like — what this
stretch of work is about — and click :guilabel:`Start`.

The task appears under :guilabel:`Currently tracking`, with a running clock.
Click :guilabel:`End` when you stop. Only one task can run at a time: end the
current one before starting the next.

If the task can't be ended, for instance because the connection dropped, a
message at the bottom of the page says so and the clock keeps running: click
:guilabel:`End` again.

If you start a task within five minutes of ending the previous one, it is
recorded as starting exactly when the previous one ended. The moment spent
switching between tasks is not left as a gap.

Pausing a task
--------------

Taking a break? Click :guilabel:`Pause`, next to :guilabel:`End`. The
task ends there and its time is recorded, but it stays
at the top of the page under :guilabel:`Paused`, its clock standing still.

When you are back, click :guilabel:`Continue`. The same task starts again as
a new entry, with the same card, labels and comment, even if the card was
renamed or archived during the break, and its clock starts from zero. Each
stretch of work between breaks is a row of its own in the table, and the
breaks aren't counted. :guilabel:`Continue` always starts the clock when you
click it, even a minute after the pause: the five-minute rule above is for
switching tasks, not for breaks.

A pause lasts until you continue it, even if you leave the page, reload it or
open the time tracker on another device. If you won't go back to the task,
click :guilabel:`End`: the pause is over, and the time recorded stays as it
is. Starting another task ends the pause too.

If a pause or a continue fails, a message at the bottom of the page says so,
as for :guilabel:`End`, and nothing changes: click the button again.

Adding an entry afterwards
--------------------------

Forgot to start the clock? Click :guilabel:`Add entry` (on a phone, in the ⋮
menu at the right of the bar) and fill in the start and end times, the card
and a comment yourself. The start is filled in for you: if your last task
ended less than an hour ago, it starts where that one ended; otherwise, an
hour ago. The end is now.

Editing and deleting entries
----------------------------

Every entry has a pencil to edit it and a bin to delete it.

.. figure:: img/time-entry.png
   :alt: The Edit Time Entry dialog.

   Editing an entry.

An entry keeps a **copy** of the board name, card name and labels as they
were when the time was recorded. Renaming, archiving or deleting the card
later doesn't change your past entries — and editing those details here
changes only this entry, not the card. To pick the details up from a card
again, tick :guilabel:`Copy the details from a card again` and choose it.

Reading the table
-----------------

Choose a :guilabel:`Year` and a :guilabel:`Month` — or
:guilabel:`All months` — at the top right (on a phone, at the top of the
page). Entries are grouped by day, newest first, with each day's total on its
heading row.

On a phone the entries are a list rather than a table. Each shows its start
and end times on its first line — only the time, as the day is in the heading
above; the end's date too if it's on the next day — with its duration, the
pencil and the bin. Under them come the card, the board, the labels and the
comment.

A red warning icon marks an entry that **overlaps** another one: two stretches
of work that claim the same minutes. Edit the times of one of them to fix it.

Exporting
---------

:guilabel:`Export CSV` (on a phone, in the ⋮ menu) downloads the entries
shown — the year and month you chose — as a spreadsheet file. It has one row
per entry with the start, the end, the duration both as hours and minutes
(``2:05``) and as decimal hours (``2.08``), the board, the card, the labels
and the comment.

Card and board names, and labels, can be written by anyone on a board you
share. So that a spreadsheet never runs one as a formula, a cell that starts
with ``=``, ``+``, ``-`` or ``@`` is written with an apostrophe in front, which
keeps it as text; your spreadsheet may show that apostrophe.
