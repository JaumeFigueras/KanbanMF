Components
==========

``src/components/`` holds one component per file. Grouped by where they
appear:

Application shell
   ``MainAppBar`` (the top bar on signed-in pages: the KanbanMF link home,
   the search box when the page passes a ``search`` scope, time tracker, the
   profile button with the user menu and its dialogs, sign out; on a phone, a ☰ at the left opens the menu, headed
   by the user's name, and the bar keeps only the avatar, with no name or sign-out button; a profile that fails to load leaves the page where it
   is, with :guilabel:`Try again` in the user menu), ``AuthControls`` (the language and
   theme controls on the sign-in pages), ``LanguageSelector``,
   ``GoogleButton``.

Routing guards
   ``ProtectedRoute`` and ``PublicRoute``, and ``UnreachablePage``, which
   ``ProtectedRoute`` shows when the start-up check got no answer.

Boards overview
   ``BoardCard`` (a board or template tile, with its menu and drag handle),
   ``ArchivedBoardCard``, ``CreateBoardDialog`` (empty, from a template, or a
   new template; in the colour picked in ``ChangeBoardColorDialog``, else the
   template's: only one picked is sent, as the backend copies the
   template's), ``DuplicateTemplateDialog``, ``ArchiveBoardDialog``,
   ``DeleteBoardDialog``, ``ChangeBoardNameDialog``,
   ``ChangeBoardColorDialog`` (saves the colour; without a board, for one not
   created yet, it only hands it back).

The board
   ``BoardListColumn`` (a list: header, menu and its cards),
   ``ArchiveAllCardsDialog`` (asks, with the count, before the list's
   :guilabel:`Archive All Cards`), ``CreateListDialog``, ``RenameListDialog``, ``ChangeListColorDialog``,
   ``CardItem`` (a draggable card with its menu) around ``CardFace`` (what
   a card shows, reused on the overdue and search pages), ``CardDialog`` (create and edit,
   with labels, dates, people and checklists), ``CardDateField`` (a date's
   label, field and remove button: three cells of the dialog's grid of dates,
   so the fields line up),
   ``ChangeCardColorDialog``, ``CopyCardDialog`` (also used to extract a
   checklist item into a card), ``ArchivedListsView`` (the archive, which can
   outline one card: where a search of the archive leads; its lists one
   under another, in one centred column, on a phone as wide as the screen),
   and
   ``CardListColumn``, the read-only column of the overdue and search pages,
   where each card is a link to wherever the page's ``cardLink`` says (on a
   phone, as wide as ``BoardListColumn``).

Labels, checklists and people
   ``ManageLabelsDialog``, ``EditLabelDialog`` and ``DeleteLabelDialog``
   (the board's labels), ``CardLabelPickerDialog`` (a card's labels), ``ChecklistDialog``,
   ``CopyChecklistDialog``, ``SelectUserDialog`` (members and assignees),
   ``PersonAvatar``.

Sharing and notifications
   ``ShareBoardDialog`` (shares, user search, invitations),
   ``EmailNotificationDialog`` (a user's reminders for a board; saves on
   every change).

Time tracker
   ``StartTimeEntryDialog``, ``TimeEntryDialog`` (add and edit),
   ``DeleteTimeEntryDialog``, and ``CardPicker``, the board → list → card
   chooser both entry dialogs use, which offers the most-used boards and
   lists first. ``TimeEntryList`` is the entries on a phone, in place of the
   table: the same days with their totals, each entry on a few lines (its
   times, only the time unless it ends on another day, then the card, the
   board, the labels and the comment).

Account
   ``ChangeDisplayNameDialog``, ``ChangePasswordDialog``,
   ``UploadAvatarDialog``, ``LanguageLocalizationDialog``,
   ``ConnectedAppsDialog`` (the apps allowed to reach the user's boards, from
   ``/oauth/grants``: change a connection's boards or read-only flag, revoke
   it; also shows the ``/mcp`` address to give Claude).

Shared pieces
   ``ColorPicker`` (the fixed palette behind every colour dialog; on a phone
   its swatches shrink, from 36 px, so that all ten columns fit),
   ``ResetDialogActions`` (the buttons of the board, list and card colour
   dialogs and of the avatar dialog, on one line, each with a box: the reset
   that puts back the default — Reset to default, Remove avatar — at the
   left, Cancel and Save at the right; on a phone the reset is an icon, as
   the three don't fit in words),
   ``ViewBar`` (the orange bar under the top bar of the archive and the
   overdue tasks: back first, a link or a button, then an icon and the
   view's name, on two lines if given a subtitle; on a phone back is only an
   arrow),
   ``LabelChips`` (a wrapping row of labels as small coloured chips, for the
   time tracker and its card picker; given a ``max``, sorted and cut short,
   with a *+N* chip for the rest),
   ``FailureMessage`` (the message at the foot of the boards page, the board,
   its archive and the time tracker when a change made on the page itself — a
   star, a menu entry, a drag, ending the task being tracked — can't be
   saved), ``LoadFailure`` (what a page, or a list
   column, shows in place of data it couldn't load, with :guilabel:`Try
   again`; also the ``LoadState`` type the pages keep their load in).
