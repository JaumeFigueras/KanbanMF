import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  InputAdornment,
  TextField,
  Toolbar,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { Add, EventBusy, ExpandMore, Search } from '@mui/icons-material'
import { useTranslation } from 'react-i18next'
import { apiFetch, loadJson } from '../api/client'
import { isOwnNotification, subscribeToNotifications, subscribeToReconnects } from '../api/ws'
import MainAppBar from '../components/MainAppBar'
import CreateBoardDialog from '../components/CreateBoardDialog'
import ChangeBoardNameDialog from '../components/ChangeBoardNameDialog'
import ArchiveBoardDialog from '../components/ArchiveBoardDialog'
import DeleteBoardDialog from '../components/DeleteBoardDialog'
import ShareBoardDialog from '../components/ShareBoardDialog'
import EmailNotificationDialog from '../components/EmailNotificationDialog'
import DuplicateTemplateDialog from '../components/DuplicateTemplateDialog'
import BoardCard from '../components/BoardCard'
import ArchivedBoardCard from '../components/ArchivedBoardCard'
import FailureMessage from '../components/FailureMessage'
import LoadFailure from '../components/LoadFailure'
import type { LoadState } from '../components/LoadFailure'
import type { BoardOrderRead, BoardRead, BoardsResponse } from '../types/board'
import { MIN_SEARCH_LENGTH, searchPlaceholderKey, searchUrl } from '../utils/search'
import { readStored, writeStored } from '../utils/storage'
import { latestOnly } from '../utils/latest'
import { dragAccessibility } from '../utils/dragAccessibility'

const ACCORDION_KEY = 'kanbanmf.boards.accordions'

interface AccordionState {
  starred: boolean
  myBoards: boolean
  sharedWithMe: boolean
  templates: boolean
}

const DEFAULT_ACCORDION: AccordionState = { starred: true, myBoards: true, sharedWithMe: true, templates: true }

// Only the sections' own true/false values are taken from what's stored:
// anything else (an unknown key, a value that isn't true or false, text
// that isn't JSON) leaves the default.
function readAccordionState(): AccordionState {
  let stored: unknown = null
  try {
    stored = JSON.parse(readStored('local', ACCORDION_KEY) ?? 'null')
  } catch {
    // Not JSON: nothing usable.
  }
  const state = { ...DEFAULT_ACCORDION }
  if (stored && typeof stored === 'object') {
    for (const key of Object.keys(DEFAULT_ACCORDION) as (keyof AccordionState)[]) {
      const value = (stored as Record<string, unknown>)[key]
      if (typeof value === 'boolean') state[key] = value
    }
  }
  return state
}

const BOARD_GRID_SX = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
  gap: { xs: 1, sm: 2 },
  pt: { xs: 0, sm: 1 },
}

// On a phone the sections keep only the space they need: with the
// Accordions' disableGutters, an open title is as low as a folded one and
// open sections sit together; the titles and tiles are 8 px from the
// edges, and the tiles straight under the title. Elsewhere, MUI's own.
const SECTION_SUMMARY_SX = { px: { xs: 1, sm: 2 } }
const SECTION_DETAILS_SX = { pt: { xs: 0, sm: 1 }, px: { xs: 1, sm: 2 }, pb: { xs: 1, sm: 2 } }

const EMPTY_ORDER: BoardOrderRead = { starred_ids: [], owned_ids: [], shared_ids: [], template_ids: [] }

type Section = 'starred' | 'owned' | 'shared' | 'templates'

export default function Boards() {
  const { t } = useTranslation()
  const navigate = useNavigate()

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  // Locale settings received from MainAppBar (used for card date formatting)
  const [numberLocale, setNumberLocale] = useState('en')
  const [dateFormat, setDateFormat] = useState<'numeric' | 'textual'>('numeric')

  // Boards
  const [boards, setBoards] = useState<BoardsResponse>({ owned: [], shared: [], templates: [] })
  const [order, setOrder] = useState<BoardOrderRead>(EMPTY_ORDER)
  // The sections show once the boards are in, so neither a load under way
  // nor a failed one reads as having no boards.
  const [boardsLoad, setBoardsLoad] = useState<LoadState>('loading')

  // Owned and shared templates share one section, so which ones this user
  // owns (and may rename/share/archive) is decided by owner_id, not section.
  // The sections wait for it as for the boards, and fail with it: a template
  // of yours would otherwise look like someone else's, without a word.
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [meLoad, setMeLoad] = useState<LoadState>('loading')

  // This user's personal color per board, keyed by board id. Lifted up here
  // (rather than fetched inside BoardCard) because a starred board renders
  // twice — once in "Starred", once in "My Boards"/"Shared with me" — and
  // both instances must share and update the same color.
  const [boardColors, setBoardColors] = useState<Record<string, string | null>>({})
  const fetchedColorIdsRef = useRef(new Set<string>())

  // Shared across all four DnD sections (Starred / My Boards / Shared / Templates)
  // since a drag is only ever active in one at a time — drives the floating
  // <DragOverlay> clone each section renders.
  const [draggingBoardId, setDraggingBoardId] = useState<string | null>(null)

  // Board UI state
  const [createBoardOpen, setCreateBoardOpen] = useState(false)
  const [createTemplateOpen, setCreateTemplateOpen] = useState(false)
  const [changeBoardNameOpen, setChangeBoardNameOpen] = useState(false)
  const [selectedBoard, setSelectedBoard] = useState<BoardRead | null>(null)
  const [shareBoardOpen, setShareBoardOpen] = useState(false)
  const [emailNotificationOpen, setEmailNotificationOpen] = useState(false)
  const [archiveBoardOpen, setArchiveBoardOpen] = useState(false)
  const [duplicateTemplateOpen, setDuplicateTemplateOpen] = useState(false)
  const [searchParams, setSearchParams] = useSearchParams()
  // ?archived=1 — where an archived-boards search leads back to — opens the
  // page with the Archived Boards section unfolded.
  const [showArchived, setShowArchived] = useState(() => searchParams.get('archived') === '1')
  const [archivedSearch, setArchivedSearch] = useState('')
  const [archivedBoards, setArchivedBoards] = useState<BoardRead[]>([])
  const [archivedLoad, setArchivedLoad] = useState<LoadState>('loading')
  const [boardToDelete, setBoardToDelete] = useState<BoardRead | null>(null)
  const [deleteBoardOpen, setDeleteBoardOpen] = useState(false)
  const [accordion, setAccordion] = useState<AccordionState>(readAccordionState)
  // The empty sections unfolded on this visit (see sectionProps).
  const [openedEmpty, setOpenedEmpty] = useState<Partial<AccordionState>>({})
  const theme = useTheme()
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'))
  // A change made on the page itself (a star, a restore, a drag) that
  // couldn't be saved, said at the foot of the page.
  const [failure, setFailure] = useState<string | null>(null)

  function toggleAccordion(key: keyof AccordionState) {
    setAccordion(prev => {
      const next = { ...prev, [key]: !prev[key] }
      writeStored('local', ACCORDION_KEY, JSON.stringify(next))
      return next
    })
  }

  // An empty section shows folded, whatever is remembered for it. Unfolded
  // anyway, it stays open until the page is left, and nothing is stored:
  // that's how Templates' New Template is reached with no templates yet.
  function sectionProps(key: keyof AccordionState, count: number) {
    const empty = count === 0
    return {
      expanded: empty ? Boolean(openedEmpty[key]) : accordion[key],
      onChange: () => {
        if (empty) setOpenedEmpty(prev => ({ ...prev, [key]: !prev[key] }))
        else toggleAccordion(key)
      },
      disableGutters: isPhone,
    }
  }

  const handleLocaleChanged = useCallback((num: string, fmt: 'numeric' | 'textual') => {
    setNumberLocale(num)
    setDateFormat(fmt)
  }, [])

  // The boards and the archived boards are fetched again on every
  // notification, and only the latest answer of each counts: an older one
  // arriving last would put back what the newer one replaced.
  const [track] = useState(latestOnly)

  // A promise chain rather than an async function: every setState then sits
  // in a callback, which lets the lint rule against setting state directly
  // inside an effect see that the effect calling this doesn't.
  const fetchBoards = useCallback(() => {
    track('boards', Promise.all([
      loadJson<BoardsResponse>('/api/v1/boards'),
      loadJson<BoardOrderRead>('/api/v1/boards/order'),
    ]))
      .then(([fetchedBoards, fetchedOrder]) => {
        setBoards(fetchedBoards)
        setOrder(fetchedOrder)
        setBoardsLoad('loaded')
      })
      .catch(() => setBoardsLoad('failed'))
  }, [track])

  const fetchArchivedBoards = useCallback(() => {
    track('archived', loadJson<BoardRead[]>('/api/v1/boards/archived'))
      .then(data => {
        setArchivedBoards(data)
        setArchivedLoad('loaded')
      })
      .catch(() => setArchivedLoad('failed'))
  }, [track])

  const fetchMe = useCallback(() => {
    loadJson<{ id: string }>('/api/v1/users/me')
      .then(data => {
        setCurrentUserId(data.id)
        setMeLoad('loaded')
      })
      .catch(() => setMeLoad('failed'))
  }, [])

  // The boards' sections: shown once the boards and who you are are both in.
  const sectionsLoad: LoadState = boardsLoad === 'failed' || meLoad === 'failed' ? 'failed'
    : boardsLoad === 'loaded' && meLoad === 'loaded' ? 'loaded'
      : 'loading'

  // Try again, for whichever failed: what was there goes while it loads, so
  // a second failure shows as a new answer rather than nothing happening.
  function retryBoards() {
    if (boardsLoad === 'failed') {
      setBoardsLoad('loading')
      fetchBoards()
    }
    if (meLoad === 'failed') {
      setMeLoad('loading')
      fetchMe()
    }
  }

  function retryArchivedBoards() {
    setArchivedLoad('loading')
    fetchArchivedBoards()
  }

  // Each board carries its owner's avatar state (owner_has_avatar) in the
  // payload it was fetched with, so changing your own avatar only shows up
  // on the cards you own once they're fetched again.
  const handleAvatarChanged = useCallback(() => {
    fetchBoards()
    if (showArchived) fetchArchivedBoards()
  }, [fetchBoards, fetchArchivedBoards, showArchived])

  useEffect(() => {
    fetchBoards()
  }, [fetchBoards])

  // The section ?archived=1 unfolded needs its boards on the first load.
  const [archivedOnLoad] = useState(showArchived)
  useEffect(() => {
    if (archivedOnLoad) fetchArchivedBoards()
  }, [archivedOnLoad, fetchArchivedBoards])

  // Then drop the parameter, so a reload after folding the section doesn't
  // unfold it again.
  useEffect(() => {
    if (!searchParams.has('archived')) return
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.delete('archived')
      return next
    }, { replace: true })
  }, [searchParams, setSearchParams])

  useEffect(() => { fetchMe() }, [fetchMe])

  // Fetch this user's color for each board the first time it's seen; boards
  // already fetched are skipped so re-renders (e.g. a star toggle) don't
  // refetch colors that are already known.
  useEffect(() => {
    const allIds = [...boards.owned, ...boards.shared, ...boards.templates].map(b => b.id)
    const idsToFetch = allIds.filter(id => !fetchedColorIdsRef.current.has(id))
    if (idsToFetch.length === 0) return
    idsToFetch.forEach(id => fetchedColorIdsRef.current.add(id))

    Promise.all(
      idsToFetch.map(id =>
        apiFetch(`/api/v1/boards/${id}/color`)
          .then(r => r.ok ? r.json() as Promise<{ color: string | null }> : null)
          .then(data => [id, data?.color ?? null] as const)
          .catch(() => [id, null] as const)
      )
    ).then(entries => {
      setBoardColors(prev => {
        const next = { ...prev }
        for (const [id, color] of entries) next[id] = color
        return next
      })
    })
  }, [boards])

  function handleColorChanged(boardId: string, color: string | null) {
    setBoardColors(prev => ({ ...prev, [boardId]: color }))
  }

  // Board list changes made elsewhere (another tab, another session, or by
  // whoever a board is shared with) arrive here as bare notifications; a
  // notification we triggered ourselves is skipped since our own local state
  // is already up to date.
  useEffect(() => {
    return subscribeToNotifications((notification) => {
      // Invitations change only the share dialog, and labels only the cards
      // on a board, never the board list.
      if (isOwnNotification(notification)) return
      if (notification.type === 'board_invitations_changed' || notification.type === 'labels_changed') return
      fetchBoards()
      if (showArchived) fetchArchivedBoards()
    })
  }, [fetchBoards, fetchArchivedBoards, showArchived])

  // Back after the connection dropped: the notifications sent meanwhile
  // never arrived.
  useEffect(() => subscribeToReconnects(() => {
    fetchBoards()
    if (showArchived) fetchArchivedBoards()
  }), [fetchBoards, fetchArchivedBoards, showArchived])

  // ── Board handlers ────────────────────────────────────────────────────────

  function handleBoardCreated(board: BoardRead) {
    if (board.is_template) {
      setBoards(prev => ({ ...prev, templates: [...prev.templates, board] }))
      setOrder(prev => ({ ...prev, template_ids: [...prev.template_ids, board.id] }))
      return
    }
    setBoards(prev => ({ ...prev, owned: [...prev.owned, board] }))
    setOrder(prev => ({
      ...prev,
      owned_ids: [...prev.owned_ids, board.id],
      starred_ids: board.is_starred ? [...prev.starred_ids, board.id] : prev.starred_ids,
    }))
  }

  async function handleStarToggle(boardId: string, starred: boolean) {
    // Optimistic update
    const applyToggle = (list: BoardRead[], value: boolean) =>
      list.map(b => b.id === boardId ? { ...b, is_starred: value } : b)
    setBoards(prev => ({ ...prev, owned: applyToggle(prev.owned, starred), shared: applyToggle(prev.shared, starred) }))
    setOrder(prev => ({
      ...prev,
      starred_ids: starred
        ? [...prev.starred_ids, boardId]
        : prev.starred_ids.filter(id => id !== boardId),
    }))

    const saved = await apiFetch(`/api/v1/boards/${boardId}/star`, {
      method: starred ? 'POST' : 'DELETE',
    }).then(r => r.ok, () => false)

    if (!saved) {
      // Refused, or the connection dropped: the star goes back, and the
      // page says so.
      const name = [...boards.owned, ...boards.shared].find(b => b.id === boardId)?.name ?? ''
      setFailure(t(starred ? 'boards.starFailed' : 'boards.unstarFailed', { name }))
      setBoards(prev => ({ ...prev, owned: applyToggle(prev.owned, !starred), shared: applyToggle(prev.shared, !starred) }))
      setOrder(prev => ({
        ...prev,
        starred_ids: starred
          ? prev.starred_ids.filter(id => id !== boardId)
          : [...prev.starred_ids, boardId],
      }))
    }
  }

  function handleChangeBoardName(board: BoardRead) {
    setSelectedBoard(board)
    setChangeBoardNameOpen(true)
  }

  function handleBoardNameSaved(boardId: string, newName: string) {
    const update = (list: BoardRead[]) =>
      list.map(b => b.id === boardId ? { ...b, name: newName } : b)
    setBoards(prev => ({ owned: update(prev.owned), shared: update(prev.shared), templates: update(prev.templates) }))
  }

  function handleShareBoard(board: BoardRead) {
    setSelectedBoard(board)
    setShareBoardOpen(true)
  }

  function handleEmailNotification(board: BoardRead) {
    setSelectedBoard(board)
    setEmailNotificationOpen(true)
  }

  function handleDuplicateTemplate(board: BoardRead) {
    setSelectedBoard(board)
    setDuplicateTemplateOpen(true)
  }

  function handleArchiveBoard(board: BoardRead) {
    setSelectedBoard(board)
    setArchiveBoardOpen(true)
  }

  function handleBoardArchived(boardId: string) {
    const remove = (list: BoardRead[]) => list.filter(b => b.id !== boardId)
    setBoards(prev => ({ owned: remove(prev.owned), shared: remove(prev.shared), templates: remove(prev.templates) }))
    setOrder(prev => ({
      owned_ids: prev.owned_ids.filter(id => id !== boardId),
      starred_ids: prev.starred_ids.filter(id => id !== boardId),
      shared_ids: prev.shared_ids.filter(id => id !== boardId),
      template_ids: prev.template_ids.filter(id => id !== boardId),
    }))
    if (showArchived) {
      const archived = [...boards.owned, ...boards.templates].find(b => b.id === boardId)
      if (archived) setArchivedBoards(prev => [{ ...archived, is_archived: true }, ...prev])
    }
  }

  async function handleRestoreBoard(board: BoardRead) {
    const restored = await apiFetch(`/api/v1/boards/${board.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_archived: false }),
    }).then(r => r.ok, () => false)
    if (!restored) {
      // Refused, it may have been restored or deleted elsewhere meanwhile:
      // the archived boards are fetched again.
      setFailure(t('boards.restoreFailed', { name: board.name }))
      fetchArchivedBoards()
      return
    }
    setArchivedBoards(prev => prev.filter(b => b.id !== board.id))
    const orderKey = board.is_template ? 'template_ids' : 'owned_ids'
    setOrder(prev => ({ ...prev, [orderKey]: [...prev[orderKey], board.id] }))
    fetchBoards()
  }

  function handleDeleteBoard(board: BoardRead) {
    setBoardToDelete(board)
    setDeleteBoardOpen(true)
  }

  function handleBoardDeleted(boardId: string) {
    setArchivedBoards(prev => prev.filter(b => b.id !== boardId))
    setOrder(prev => ({
      owned_ids: prev.owned_ids.filter(id => id !== boardId),
      starred_ids: prev.starred_ids.filter(id => id !== boardId),
      shared_ids: prev.shared_ids.filter(id => id !== boardId),
      template_ids: prev.template_ids.filter(id => id !== boardId),
    }))
  }

  function handleToggleArchived() {
    setShowArchived(true)
    fetchArchivedBoards()
  }

  // ── Derived board sections (sorted by stored order) ──────────────────────

  function applySectionOrder<T extends { id: string }>(items: T[], ids: string[]): T[] {
    const byId = new Map(items.map(i => [i.id, i]))
    const ordered = ids.filter(id => byId.has(id)).map(id => byId.get(id)!)
    const unordered = items.filter(i => !ids.includes(i.id))
    return [...ordered, ...unordered]
  }

  const starredBoards = useMemo(() => {
    const all = [...boards.owned, ...boards.shared].filter(b => b.is_starred)
    return applySectionOrder(all, order.starred_ids)
  }, [boards, order.starred_ids])

  const myBoards = useMemo(
    () => applySectionOrder(boards.owned, order.owned_ids),
    [boards.owned, order.owned_ids],
  )

  const sharedBoards = useMemo(
    () => applySectionOrder(boards.shared, order.shared_ids),
    [boards.shared, order.shared_ids],
  )

  const templateBoards = useMemo(
    () => applySectionOrder(boards.templates, order.template_ids),
    [boards.templates, order.template_ids],
  )

  // The "Starred" and "Templates" sections mix owned and shared boards, so
  // ownership has to be looked up per board rather than assumed from which
  // section it's in.
  const ownedBoardIds = useMemo(
    () => new Set([
      ...boards.owned.map(b => b.id),
      ...boards.templates.filter(b => b.owner_id === currentUserId).map(b => b.id),
    ]),
    [boards.owned, boards.templates, currentUserId],
  )

  function handleBoardDragStart(event: DragStartEvent) {
    setDraggingBoardId(event.active.id as string)
  }

  function handleSectionDragEnd(event: DragEndEvent, section: Section) {
    setDraggingBoardId(null)
    const { active, over } = event
    if (!over || active.id === over.id) return

    const sectionBoards = {
      starred: starredBoards,
      owned: myBoards,
      shared: sharedBoards,
      templates: templateBoards,
    }[section]
    const orderKey = ({
      starred: 'starred_ids',
      owned: 'owned_ids',
      shared: 'shared_ids',
      templates: 'template_ids',
    } as const)[section]

    const ids = sectionBoards.map(b => b.id)
    const oldIdx = ids.indexOf(active.id as string)
    const newIdx = ids.indexOf(over.id as string)
    if (oldIdx === -1 || newIdx === -1) return

    const newIds = arrayMove(ids, oldIdx, newIdx)
    const newOrder = { ...order, [orderKey]: newIds }
    const before = order[orderKey]
    setOrder(newOrder)

    // Refused or not sent: the section goes back to its order before the
    // drag, and the page says so.
    apiFetch('/api/v1/boards/order', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newOrder),
    })
      .then(r => r.ok, () => false)
      .then(saved => {
        if (saved) return
        setOrder(prev => ({ ...prev, [orderKey]: before }))
        setFailure(t('common.moveFailed'))
      })
  }

  const sharedCardProps = {
    numberLocale,
    dateFormat,
    onStarToggle: handleStarToggle,
    onChangeName: handleChangeBoardName,
    onShare: handleShareBoard,
    onArchive: handleArchiveBoard,
    onEmailNotification: handleEmailNotification,
    onDuplicate: handleDuplicateTemplate,
    onColorChanged: handleColorChanged,
  }

  const allBoards = [...boards.owned, ...boards.shared, ...boards.templates]
  const draggingBoard = draggingBoardId
    ? allBoards.find(b => b.id === draggingBoardId) ?? null
    : null
  const boardDragAccessibility = dragAccessibility(t, id => allBoards.find(b => b.id === id)?.name ?? '')

  return (
    <>
      <MainAppBar onLocaleChanged={handleLocaleChanged} onAvatarChanged={handleAvatarChanged} search={{}} />

      {/* ── Dialogs ──────────────────────────────────────────────────────── */}

      <CreateBoardDialog
        open={createBoardOpen}
        onClose={() => setCreateBoardOpen(false)}
        onCreated={handleBoardCreated}
        templates={templateBoards}
        currentUserId={currentUserId}
      />

      <CreateBoardDialog
        mode="template"
        open={createTemplateOpen}
        onClose={() => setCreateTemplateOpen(false)}
        onCreated={handleBoardCreated}
      />

      <ChangeBoardNameDialog
        open={changeBoardNameOpen}
        onClose={() => setChangeBoardNameOpen(false)}
        board={selectedBoard}
        onSaved={handleBoardNameSaved}
      />

      <ShareBoardDialog
        open={shareBoardOpen}
        onClose={() => setShareBoardOpen(false)}
        board={selectedBoard}
        numberLocale={numberLocale}
        dateFormat={dateFormat}
      />

      <EmailNotificationDialog
        open={emailNotificationOpen}
        onClose={() => setEmailNotificationOpen(false)}
        board={selectedBoard}
      />

      {/* The copy is a new template owned by this user, so it lands in the
          Templates section exactly like a freshly created one. */}
      <DuplicateTemplateDialog
        open={duplicateTemplateOpen}
        onClose={() => setDuplicateTemplateOpen(false)}
        template={selectedBoard}
        onDuplicated={handleBoardCreated}
      />

      <ArchiveBoardDialog
        open={archiveBoardOpen}
        onClose={() => setArchiveBoardOpen(false)}
        board={selectedBoard}
        onArchived={handleBoardArchived}
      />

      <DeleteBoardDialog
        open={deleteBoardOpen}
        onClose={() => setDeleteBoardOpen(false)}
        board={boardToDelete}
        onDeleted={handleBoardDeleted}
      />

      {/* ── Main content ─────────────────────────────────────────────────── */}

      <Toolbar />{/* spacer for the fixed AppBar */}
      {/* On a phone, half the space above and below New and Overdue, and the
          sections almost as wide as the screen: 8 px from its edges. */}
      <Box sx={{ mt: { xs: 2, sm: 4 }, px: { xs: 1, sm: 3 } }}>
        {/* The page's two actions, side by side on any screen: New, the main
            one, and Overdue, a link to its own page. Their words are short to
            fit a phone; their names, for screen readers, say more. The phone's
            narrower gap keeps them on one line at 320 px in Catalan too. */}
        <Box sx={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: { xs: 1, sm: 2 }, mb: { xs: 2, sm: 4 } }}>
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={() => setCreateBoardOpen(true)}
            aria-label={t('boards.createNewBoard')}
          >
            {t('boards.new')}
          </Button>
          <Button
            variant="outlined"
            color="warning"
            startIcon={<EventBusy />}
            component={RouterLink}
            to="/overdue"
            aria-label={t('boards.showOverdueTasks')}
          >
            {t('boards.overdue')}
          </Button>
        </Box>

        {sectionsLoad === 'failed' && (
          <LoadFailure message={t('boards.loadFailed')} onRetry={retryBoards} />
        )}
        {sectionsLoad === 'loaded' && (
          <>
            {/* Starred */}
            <Accordion {...sectionProps('starred', starredBoards.length)}>
              <AccordionSummary expandIcon={<ExpandMore />} sx={SECTION_SUMMARY_SX}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  {t('boards.starredBoards')} ({starredBoards.length})
                </Typography>
              </AccordionSummary>
              <AccordionDetails sx={SECTION_DETAILS_SX}>
                {starredBoards.length === 0
                  ? <Typography variant="body2" color="text.secondary">{t('boards.noBoardsYet')}</Typography>
                  : <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      accessibility={boardDragAccessibility}
                      onDragStart={handleBoardDragStart}
                      onDragEnd={e => handleSectionDragEnd(e, 'starred')}
                    >
                      <SortableContext items={starredBoards.map(b => b.id)} strategy={rectSortingStrategy}>
                        <Box sx={BOARD_GRID_SX}>
                          {starredBoards.map(board => (
                            <BoardCard
                              key={board.id}
                              id={board.id}
                              board={board}
                              isOwned={ownedBoardIds.has(board.id)}
                              color={boardColors[board.id] ?? null}
                              {...sharedCardProps}
                            />
                          ))}
                        </Box>
                      </SortableContext>
                      <DragOverlay>
                        {draggingBoard ? (
                          <BoardCard
                            id={draggingBoard.id}
                            board={draggingBoard}
                            isOwned={ownedBoardIds.has(draggingBoard.id)}
                            color={boardColors[draggingBoard.id] ?? null}
                            {...sharedCardProps}
                            dragOverlay
                          />
                        ) : null}
                      </DragOverlay>
                    </DndContext>
                }
              </AccordionDetails>
            </Accordion>

            {/* My Boards */}
            <Accordion {...sectionProps('myBoards', myBoards.length)}>
              <AccordionSummary expandIcon={<ExpandMore />} sx={SECTION_SUMMARY_SX}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  {t('boards.myBoards')} ({myBoards.length})
                </Typography>
              </AccordionSummary>
              <AccordionDetails sx={SECTION_DETAILS_SX}>
                {myBoards.length === 0
                  ? <Typography variant="body2" color="text.secondary">{t('boards.noBoardsYet')}</Typography>
                  : <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      accessibility={boardDragAccessibility}
                      onDragStart={handleBoardDragStart}
                      onDragEnd={e => handleSectionDragEnd(e, 'owned')}
                    >
                      <SortableContext items={myBoards.map(b => b.id)} strategy={rectSortingStrategy}>
                        <Box sx={BOARD_GRID_SX}>
                          {myBoards.map(board => (
                            <BoardCard
                              key={board.id}
                              id={board.id}
                              board={board}
                              isOwned={ownedBoardIds.has(board.id)}
                              color={boardColors[board.id] ?? null}
                              {...sharedCardProps}
                            />
                          ))}
                        </Box>
                      </SortableContext>
                      <DragOverlay>
                        {draggingBoard ? (
                          <BoardCard
                            id={draggingBoard.id}
                            board={draggingBoard}
                            isOwned={ownedBoardIds.has(draggingBoard.id)}
                            color={boardColors[draggingBoard.id] ?? null}
                            {...sharedCardProps}
                            dragOverlay
                          />
                        ) : null}
                      </DragOverlay>
                    </DndContext>
                }
              </AccordionDetails>
            </Accordion>

            {/* Shared with me */}
            <Accordion {...sectionProps('sharedWithMe', sharedBoards.length)}>
              <AccordionSummary expandIcon={<ExpandMore />} sx={SECTION_SUMMARY_SX}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  {t('boards.sharedWithMe')} ({sharedBoards.length})
                </Typography>
              </AccordionSummary>
              <AccordionDetails sx={SECTION_DETAILS_SX}>
                {sharedBoards.length === 0
                  ? <Typography variant="body2" color="text.secondary">{t('boards.noBoardsYet')}</Typography>
                  : <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      accessibility={boardDragAccessibility}
                      onDragStart={handleBoardDragStart}
                      onDragEnd={e => handleSectionDragEnd(e, 'shared')}
                    >
                      <SortableContext items={sharedBoards.map(b => b.id)} strategy={rectSortingStrategy}>
                        <Box sx={BOARD_GRID_SX}>
                          {sharedBoards.map(board => (
                            <BoardCard
                              key={board.id}
                              id={board.id}
                              board={board}
                              isOwned={ownedBoardIds.has(board.id)}
                              color={boardColors[board.id] ?? null}
                              {...sharedCardProps}
                            />
                          ))}
                        </Box>
                      </SortableContext>
                      <DragOverlay>
                        {draggingBoard ? (
                          <BoardCard
                            id={draggingBoard.id}
                            board={draggingBoard}
                            isOwned={ownedBoardIds.has(draggingBoard.id)}
                            color={boardColors[draggingBoard.id] ?? null}
                            {...sharedCardProps}
                            dragOverlay
                          />
                        ) : null}
                      </DragOverlay>
                    </DndContext>
                }
              </AccordionDetails>
            </Accordion>

            {/* Templates — owned and shared together; never starred */}
            <Accordion {...sectionProps('templates', templateBoards.length)}>
              <AccordionSummary expandIcon={<ExpandMore />} sx={SECTION_SUMMARY_SX}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  {t('boards.templates')} ({templateBoards.length})
                </Typography>
              </AccordionSummary>
              <AccordionDetails sx={SECTION_DETAILS_SX}>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1 }}>
                  <Button variant="outlined" size="small" startIcon={<Add />} onClick={() => setCreateTemplateOpen(true)}>
                    {t('boards.newTemplate')}
                  </Button>
                </Box>
                {templateBoards.length === 0
                  ? <Typography variant="body2" color="text.secondary">{t('boards.noTemplatesYet')}</Typography>
                  : <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      accessibility={boardDragAccessibility}
                      onDragStart={handleBoardDragStart}
                      onDragEnd={e => handleSectionDragEnd(e, 'templates')}
                    >
                      <SortableContext items={templateBoards.map(b => b.id)} strategy={rectSortingStrategy}>
                        <Box sx={BOARD_GRID_SX}>
                          {templateBoards.map(board => (
                            <BoardCard
                              key={board.id}
                              id={board.id}
                              board={board}
                              isOwned={ownedBoardIds.has(board.id)}
                              color={boardColors[board.id] ?? null}
                              {...sharedCardProps}
                            />
                          ))}
                        </Box>
                      </SortableContext>
                      <DragOverlay>
                        {draggingBoard ? (
                          <BoardCard
                            id={draggingBoard.id}
                            board={draggingBoard}
                            isOwned={ownedBoardIds.has(draggingBoard.id)}
                            color={boardColors[draggingBoard.id] ?? null}
                            {...sharedCardProps}
                            dragOverlay
                          />
                        ) : null}
                      </DragOverlay>
                    </DndContext>
                }
              </AccordionDetails>
            </Accordion>
          </>
        )}

        {/* Archived Boards: a section like the others, but folded unless
            ?archived=1 (not remembered), and its boards load only when it's
            unfolded. Its count shows only while unfolded: folded, nothing
            keeps it up to date. */}
        <Accordion
          expanded={showArchived}
          onChange={(_, expanded) => { if (expanded) handleToggleArchived(); else setShowArchived(false) }}
          slotProps={{ transition: { unmountOnExit: true } }}
          disableGutters={isPhone}
        >
          <AccordionSummary expandIcon={<ExpandMore />} sx={SECTION_SUMMARY_SX}>
            <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
              {t('boards.archivedBoards')}{showArchived && archivedLoad === 'loaded' && ` (${archivedBoards.length})`}
            </Typography>
          </AccordionSummary>
          <AccordionDetails sx={SECTION_DETAILS_SX}>
            <Box
              component="form"
              role="search"
              onSubmit={(e) => {
                e.preventDefault()
                const q = archivedSearch.trim()
                if (q.length >= MIN_SEARCH_LENGTH) navigate(searchUrl(q, { archived: true }))
              }}
              sx={{ mb: 2 }}
            >
              <TextField
                value={archivedSearch}
                onChange={(e) => setArchivedSearch(e.target.value)}
                placeholder={t(searchPlaceholderKey({ archived: true }))}
                size="small"
                fullWidth
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <Search />
                      </InputAdornment>
                    ),
                  },
                  htmlInput: { 'aria-label': t(searchPlaceholderKey({ archived: true })), enterKeyHint: 'search' },
                }}
                sx={{ maxWidth: 400 }}
              />
            </Box>
            {archivedLoad === 'failed' && (
              <LoadFailure message={t('boards.archivedLoadFailed')} onRetry={retryArchivedBoards} />
            )}
            {archivedLoad === 'loaded' && (archivedBoards.length === 0
              ? <Typography variant="body2" color="text.secondary">{t('boards.noBoardsYet')}</Typography>
              : <Box sx={BOARD_GRID_SX}>
                  {archivedBoards.map(board => (
                    <ArchivedBoardCard
                      key={board.id}
                      board={board}
                      numberLocale={numberLocale}
                      dateFormat={dateFormat}
                      onRestore={handleRestoreBoard}
                      onDelete={handleDeleteBoard}
                    />
                  ))}
                </Box>
            )}
          </AccordionDetails>
        </Accordion>
      </Box>

      <FailureMessage message={failure} onClose={() => setFailure(null)} />
    </>
  )
}
