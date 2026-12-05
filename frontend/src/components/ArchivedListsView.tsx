import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AppBar,
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Toolbar,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { alpha, useTheme } from '@mui/material/styles'
import { Archive, ArrowBack, DeleteForever, Menu as HamburgerIcon, Unarchive } from '@mui/icons-material'
import { useTranslation } from 'react-i18next'
import { apiFetch, loadJson } from '../api/client'
import type { BoardListRead, CardRead } from '../types/board'
import type { DateFormat } from '../utils/locale'
import CardFace from './CardFace'
import CopyCardDialog from './CopyCardDialog'
import FailureMessage from './FailureMessage'
import LoadFailure from './LoadFailure'
import type { LoadState } from './LoadFailure'

interface Props {
  boardId: string
  boardName: string
  activeLists: BoardListRead[]
  numberLocale: string
  dateFormat: DateFormat
  isOwner: boolean
  // A card to point out when the view opens: the search result the user
  // clicked. Scrolled into view and outlined for a few seconds.
  highlightCardId?: string | null
  onReturn: () => void
  // Leaves the archive view and opens a card on the board.
  onOpenCard: (cardId: string) => void
}

interface ListColumn {
  listId: string
  listName: string
  archived: boolean
  cards: CardRead[]
}

// How long a highlighted card stays outlined.
export const HIGHLIGHT_MS = 4000

type ItemTarget =
  | { type: 'list'; id: string; listId: string; name: string }
  | { type: 'card'; id: string; listId: string; name: string }

// Why the backend refused to restore a card (409 from cards.py's
// _check_restorable): it was replaced when someone on it was removed from
// the board, or it holds people who have left the board since it was archived.
type RestoreBlock =
  | { kind: 'replaced'; replacedById: string | null }
  | { kind: 'formerPeople'; names: string[]; card: ItemTarget }

export default function ArchivedListsView({
  boardId,
  boardName,
  activeLists,
  numberLocale,
  dateFormat,
  isOwner,
  highlightCardId,
  onReturn,
  onOpenCard,
}: Props) {
  const { t } = useTranslation()
  const theme = useTheme()
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'))
  const [archivedLists, setArchivedLists] = useState<BoardListRead[]>([])
  const [archivedCards, setArchivedCards] = useState<CardRead[]>([])
  // "Nothing archived" only once the archive is in, never while it loads
  // or when it couldn't be loaded.
  const [load, setLoad] = useState<LoadState>('loading')
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null)
  const [menuTarget, setMenuTarget] = useState<ItemTarget | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ItemTarget | null>(null)
  const [deleteError, setDeleteError] = useState(false)
  // While a deletion is on its way, the question can't be answered again or
  // closed.
  const [deleting, setDeleting] = useState(false)
  const [restoreBlock, setRestoreBlock] = useState<RestoreBlock | null>(null)
  const [copyTarget, setCopyTarget] = useState<ItemTarget | null>(null)
  // A restore that couldn't be saved, said at the foot of the page.
  const [failure, setFailure] = useState<string | null>(null)
  const [highlighted, setHighlighted] = useState(highlightCardId ?? null)
  const highlightRef = useRef<HTMLDivElement | null>(null)

  const fetchArchived = useCallback(() => {
    Promise.all([
      loadJson<BoardListRead[]>(`/api/v1/boards/${boardId}/lists/archived`),
      loadJson<CardRead[]>(`/api/v1/boards/${boardId}/cards/archived`),
    ])
      .then(([lists, cards]) => {
        setArchivedLists(lists)
        setArchivedCards(cards)
        setLoad('loaded')
      })
      .catch(() => setLoad('failed'))
  }, [boardId])

  useEffect(() => { fetchArchived() }, [fetchArchived])

  function retryArchived() {
    setLoad('loading')
    fetchArchived()
  }

  // Once the highlighted card is on screen, bring it into view, and let the
  // outline fade after a few seconds.
  const highlightShown = archivedCards.some(c => c.id === highlighted)
  useEffect(() => {
    if (!highlightShown) return
    highlightRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const handle = setTimeout(() => setHighlighted(null), HIGHLIGHT_MS)
    return () => clearTimeout(handle)
  }, [highlightShown])

  // One column per list — archived lists first (orange header), then any
  // list whose own cards were archived individually while it stayed active
  // (plain header) — same column shape and card face as the live board.
  const columns = useMemo<ListColumn[]>(() => {
    const cardsByList = new Map<string, CardRead[]>()
    for (const card of archivedCards) {
      const list = cardsByList.get(card.list_id) ?? []
      list.push(card)
      cardsByList.set(card.list_id, list)
    }

    const archivedListColumns: ListColumn[] = archivedLists.map(list => ({
      listId: list.id,
      listName: list.name,
      archived: true,
      cards: cardsByList.get(list.id) ?? [],
    }))

    const archivedListIds = new Set(archivedLists.map(l => l.id))
    const activeListsById = new Map(activeLists.map(l => [l.id, l]))
    const looseCardColumns: ListColumn[] = []
    for (const [listId, cards] of cardsByList) {
      if (archivedListIds.has(listId)) continue
      looseCardColumns.push({
        listId,
        listName: activeListsById.get(listId)?.name ?? '',
        archived: false,
        cards,
      })
    }

    return [...archivedListColumns, ...looseCardColumns]
  }, [archivedLists, archivedCards, activeLists])

  function openMenu(e: React.MouseEvent<HTMLElement>, target: ItemTarget) {
    e.stopPropagation()
    setMenuAnchor(e.currentTarget)
    setMenuTarget(target)
  }

  function closeMenu() {
    setMenuAnchor(null)
    setMenuTarget(null)
  }

  async function handleRestore() {
    const target = menuTarget
    closeMenu()
    if (!target) return

    const url = target.type === 'list'
      ? `/api/v1/boards/${boardId}/lists/${target.id}`
      : `/api/v1/boards/${boardId}/lists/${target.listId}/cards/${target.id}`
    const r = await apiFetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_archived: false }),
    }).catch(() => null)
    if (r?.status === 409) {
      const detail = (await r.json()).detail
      setRestoreBlock(detail.code === 'card_replaced'
        ? { kind: 'replaced', replacedById: detail.replaced_by_id }
        : { kind: 'formerPeople', names: detail.names, card: target })
      return
    }
    if (!r?.ok) {
      // Refused otherwise, it may have been restored or deleted elsewhere
      // meanwhile: the archive is fetched again.
      setFailure(t(target.type === 'list' ? 'board.restoreListFailed' : 'board.restoreCardFailed', { name: target.name }))
      fetchArchived()
      return
    }

    if (target.type === 'list') {
      // Restoring a list also restores its cards (backend cascade), so both
      // disappear from this view together.
      setArchivedLists(prev => prev.filter(l => l.id !== target.id))
      setArchivedCards(prev => prev.filter(c => c.list_id !== target.id))
    } else {
      setArchivedCards(prev => prev.filter(c => c.id !== target.id))
    }
  }

  function handleDeleteClick() {
    if (menuTarget) {
      // Each question starts clean: a failure belongs to the one it happened in.
      setDeleteError(false)
      setDeleteTarget(menuTarget)
    }
    closeMenu()
  }

  function closeDelete() {
    if (!deleting) setDeleteTarget(null)
  }

  async function handleDeleteConfirmed() {
    const target = deleteTarget
    if (!target) return
    setDeleteError(false)
    setDeleting(true)

    const url = target.type === 'list'
      ? `/api/v1/boards/${boardId}/lists/${target.id}`
      : `/api/v1/boards/${boardId}/lists/${target.listId}/cards/${target.id}`
    const r = await apiFetch(url, { method: 'DELETE' }).catch(() => null)
    setDeleting(false)
    if (!r?.ok) {
      setDeleteError(true)
      return
    }

    if (target.type === 'list') {
      setArchivedLists(prev => prev.filter(l => l.id !== target.id))
      setArchivedCards(prev => prev.filter(c => c.list_id !== target.id))
    } else {
      setArchivedCards(prev => prev.filter(c => c.id !== target.id))
    }
    setDeleteTarget(null)
  }

  return (
    <>
      {/* The board bar's look (its colour at 15% behind it, a line of it
          under it), in the archive's orange. Laid over the page's own
          background, as the archive scrolls under the bar. */}
      <AppBar
        position="fixed"
        color="default"
        elevation={1}
        sx={{
          top: { xs: '56px', sm: '64px' },
          bgcolor: 'background.default',
          backgroundImage: `linear-gradient(${alpha(theme.palette.warning.main, 0.15)}, ${alpha(theme.palette.warning.main, 0.15)})`,
          borderBottom: 1,
          borderColor: 'warning.main',
        }}
      >
        <Toolbar>
          {/* Back first, where apps put it: on a phone only the arrow. */}
          {isPhone ? (
            <IconButton edge="start" color="inherit" aria-label={t('board.returnToBoard')} onClick={onReturn} sx={{ mr: 1 }}>
              <ArrowBack />
            </IconButton>
          ) : (
            <Button
              variant="outlined"
              color="inherit"
              size="small"
              startIcon={<ArrowBack />}
              onClick={onReturn}
              sx={{ mr: 2, flexShrink: 0 }}
            >
              {t('board.returnToBoard')}
            </Button>
          )}
          <Archive sx={{ color: 'warning.main', mr: 1.5 }} />
          {/* Where you are, then whose archive it is: each cut short, never wrapped. */}
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.3 }} noWrap>
              {t('board.archivedListsAndCards')}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.3 }} noWrap>
              {boardName}
            </Typography>
          </Box>
        </Toolbar>
      </AppBar>

      {/* Two spacers: one per fixed bar */}
      <Toolbar />
      <Toolbar />

      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={closeMenu}>
        <MenuItem onClick={handleRestore}>
          <ListItemIcon><Unarchive fontSize="small" /></ListItemIcon>
          <ListItemText>{t('board.restore')}</ListItemText>
        </MenuItem>
        {isOwner && (
          <MenuItem onClick={handleDeleteClick} sx={{ color: 'error.main' }}>
            <ListItemIcon><DeleteForever fontSize="small" color="error" /></ListItemIcon>
            <ListItemText>{t('common.delete')}</ListItemText>
          </MenuItem>
        )}
      </Menu>

      <Dialog open={Boolean(deleteTarget)} onClose={closeDelete} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ color: 'error.main' }}>{t('board.deleteConfirmTitle')}</DialogTitle>
        <DialogContent>
          {deleteError && <Alert severity="error" sx={{ mb: 2 }}>{t('common.saveError')}</Alert>}
          <DialogContentText>
            {t('board.deleteConfirmMessage', { name: deleteTarget?.name ?? '' })}
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={closeDelete} variant="outlined" disabled={deleting}>{t('common.cancel')}</Button>
          <Button onClick={handleDeleteConfirmed} color="error" variant="contained" disabled={deleting}>
            {t('common.delete')}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(restoreBlock)} onClose={() => setRestoreBlock(null)} maxWidth="xs" fullWidth>
        <DialogTitle>
          {t(restoreBlock?.kind === 'replaced' ? 'board.cardReplacedTitle' : 'board.formerPeopleTitle')}
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            {restoreBlock?.kind === 'replaced'
              ? t('board.cardReplacedMessage')
              : t('board.formerPeopleMessage', { names: restoreBlock?.names.join(', ') ?? '' })}
          </DialogContentText>
          {restoreBlock?.kind === 'replaced' && !restoreBlock.replacedById && (
            <DialogContentText sx={{ mt: 1.5 }}>{t('board.cardReplacedGone')}</DialogContentText>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setRestoreBlock(null)}>{t('common.close')}</Button>
          {restoreBlock?.kind === 'replaced' && restoreBlock.replacedById && (
            <Button variant="contained" onClick={() => onOpenCard(restoreBlock.replacedById ?? '')}>
              {t('board.openCurrentCard')}
            </Button>
          )}
          {restoreBlock?.kind === 'formerPeople' && (
            <Button
              variant="contained"
              onClick={() => {
                setCopyTarget(restoreBlock.card)
                setRestoreBlock(null)
              }}
            >
              {t('board.copyCard')}
            </Button>
          )}
        </DialogActions>
      </Dialog>

      {copyTarget && (
        <CopyCardDialog
          open
          onClose={() => setCopyTarget(null)}
          boardId={boardId}
          listId={copyTarget.listId}
          cardId={copyTarget.id}
          cardName={copyTarget.name}
          onCopied={() => setCopyTarget(null)}
        />
      )}

      {load === 'failed' ? (
        <Box sx={{ p: 3 }}>
          <LoadFailure message={t('board.archiveLoadFailed')} onRetry={retryArchived} />
        </Box>
      ) : load === 'loading' ? null : columns.length === 0 ? (
        <Box sx={{ p: 3 }}>
          <Typography variant="body2" color="text.secondary">{t('board.noArchivedLists')}</Typography>
        </Box>
      ) : (
        // Multi-column (masonry-like) flow: columns fill top-to-bottom and
        // wrap downward once the row is full, instead of growing endlessly
        // to the right — columns naturally vary in height with their cards.
        // On a phone that's one column: the lists one under another, as wide
        // as the screen but for 8 px each side.
        <Box sx={{ p: { xs: 1, sm: 2 }, columnWidth: 330, columnGap: '16px' }}>
          {columns.map(column => (
            <Paper
              key={column.listId}
              elevation={2}
              sx={{
                width: { xs: '100%', sm: 330 },
                display: 'inline-block',
                breakInside: 'avoid',
                mb: { xs: 1, sm: 2 },
                borderRadius: 2,
                overflow: 'hidden',
                border: column.archived
                  ? (theme) => `1px solid ${theme.palette.mode === 'dark' ? 'rgba(237, 108, 2, 0.35)' : '#ffe0b2'}`
                  : undefined,
              }}
            >
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  px: 1.5,
                  py: 0.75,
                  ...(column.archived
                    ? { bgcolor: 'warning.main', color: 'warning.contrastText' }
                    : { borderBottom: 1, borderColor: 'divider' }),
                }}
              >
                <Typography variant="subtitle2" sx={{ flex: 1, fontWeight: 700, fontSize: '0.9625rem' }} noWrap>
                  {column.listName}
                </Typography>
                {column.archived && (
                  <IconButton
                    size="small"
                    aria-label={t('board.listMenuNamed', { name: column.listName })}
                    color="inherit"
                    onClick={(e) => openMenu(e, { type: 'list', id: column.listId, listId: column.listId, name: column.listName })}
                  >
                    <HamburgerIcon sx={{ fontSize: 20 }} />
                  </IconButton>
                )}
              </Box>
              <Box sx={{ p: 1 }}>
                {column.cards.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">{t('board.noCardsInList')}</Typography>
                ) : (
                  column.cards.map(card => (
                    <Card
                      key={card.id}
                      variant="outlined"
                      ref={card.id === highlighted ? highlightRef : undefined}
                      sx={{
                        mb: 1,
                        transition: 'outline-color 0.6s',
                        outline: '3px solid',
                        outlineColor: card.id === highlighted ? 'primary.main' : 'transparent',
                      }}
                    >
                      <CardFace
                        card={card}
                        numberLocale={numberLocale}
                        dateFormat={dateFormat}
                        // Cards inside an archived list have no menu of their
                        // own — restoring/deleting the list covers all of
                        // them together. Only a card archived individually
                        // (its list still active) gets its own menu.
                        headerActions={
                          <>
                            {card.replaced_by_id && (
                              <Chip label={t('board.replaced')} size="small" variant="outlined" sx={{ mr: 0.5 }} />
                            )}
                            {!column.archived && (
                              <IconButton
                                size="small"
                                aria-label={t('board.cardMenuNamed', { name: card.name })}
                                onClick={(e) => openMenu(e, { type: 'card', id: card.id, listId: column.listId, name: card.name })}
                              >
                                <HamburgerIcon sx={{ fontSize: 22 }} />
                              </IconButton>
                            )}
                          </>
                        }
                      />
                    </Card>
                  ))
                )}
              </Box>
            </Paper>
          ))}
        </Box>
      )}

      <FailureMessage message={failure} onClose={() => setFailure(null)} />
    </>
  )
}
