import { useEffect, useState } from 'react'
import { Link as RouterLink, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowBack, ExpandMore, Search } from '@mui/icons-material'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Chip,
  InputAdornment,
  TextField,
  Toolbar,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import MainAppBar from '../components/MainAppBar'
import LoadFailure from '../components/LoadFailure'
import CardListColumn from '../components/CardListColumn'
import { DEFAULT_COLOR } from '../components/ChangeBoardColorDialog'
import { apiFetch, loadJson } from '../api/client'
import { latestOnly } from '../utils/latest'
import { subscribeToNotifications, subscribeToReconnects } from '../api/ws'
import type { BoardRead, SearchResults as SearchResultsData } from '../types/board'
import type { DateFormat } from '../utils/locale'
import { LIGHT_TINT_WEIGHT, tintColor } from '../utils/colorTint'
import { MIN_SEARCH_LENGTH, scopeFromParams, searchApiParams, searchPlaceholderKey } from '../utils/search'

// How long typing has to pause before the search runs.
const SEARCH_DEBOUNCE_MS = 300

// The search results, laid out like the overdue tasks page: one section per
// board, its lists side by side holding the matching cards. Everything comes
// from the address (see utils/search), and typing in the box here updates
// the address in place, so Back leaves the page rather than stepping through
// every keystroke.
export default function SearchResults() {
  const { t } = useTranslation()
  const theme = useTheme()
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'))
  const [searchParams, setSearchParams] = useSearchParams()
  const q = (searchParams.get('q') ?? '').trim()
  const { boardId, archived } = scopeFromParams(searchParams)
  const scope = { boardId, archived }

  const [numberLocale, setNumberLocale] = useState('en')
  const [dateFormat, setDateFormat] = useState<DateFormat>('numeric')
  const [text, setText] = useState(q)
  // The results with the query they answer, so a slow answer to an older
  // query is never shown for the current one.
  const [results, setResults] = useState<{ key: string; data: SearchResultsData } | null>(null)
  // The query whose search last failed, kept by its key for the same
  // reason, and Try again's count, which runs the search once more.
  const [failedKey, setFailedKey] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  // The board's name, with the board it belongs to: Back between two
  // boards' searches keeps the page, and one board's name mustn't show for
  // the other.
  const [namedBoard, setNamedBoard] = useState<{ id: string; name: string } | null>(null)
  // Board sections start open; this holds the ones the user folded.
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  // Follow the address when it changes from outside (Back, a new search
  // from the top bar). Done while rendering, so the box never shows a stale
  // value for a frame.
  const [shownQ, setShownQ] = useState(q)
  if (q !== shownQ) {
    setShownQ(q)
    if (q !== text.trim()) setText(q)
  }

  // Typing updates the address once it pauses.
  useEffect(() => {
    const trimmed = text.trim()
    if (trimmed === q) return
    const handle = setTimeout(() => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev)
        next.set('q', trimmed)
        return next
      }, { replace: true })
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(handle)
  }, [text, q, setSearchParams])

  // Only the latest search's answer counts, whatever its query: an older
  // one arriving last would replace the newer results, for the same query
  // (on a notification) or a query no longer shown, which left the page
  // saying "Searching…" over results it had received.
  const [track] = useState(latestOnly)
  const key = searchApiParams(q, { boardId, archived })
  useEffect(() => {
    if (q.length < MIN_SEARCH_LENGTH) return
    const fetchResults = () => {
      track('search', loadJson<SearchResultsData>(`/api/v1/search?${key}`))
        .then((data) => {
          setResults({ key, data })
          setFailedKey((prev) => (prev === key ? null : prev))
        })
        .catch(() => setFailedKey(key))
    }
    fetchResults()
    // Any change anywhere can add or remove a match, so this page just
    // searches again on every notification, as the overdue page does, and
    // once the connection is back after a drop, as notifications were lost.
    const stopNotifications = subscribeToNotifications(() => fetchResults())
    const stopReconnects = subscribeToReconnects(fetchResults)
    return () => {
      stopNotifications()
      stopReconnects()
    }
  }, [key, q, attempt, track])

  // Try again: the failure goes, so "Searching…" shows until the answer.
  function retrySearch() {
    setFailedKey(null)
    setAttempt((n) => n + 1)
  }

  // The board's name, for the heading and the back button.
  useEffect(() => {
    if (!boardId) return
    track('board', apiFetch(`/api/v1/boards/${boardId}`))
      .then((r) => (r.ok ? (r.json() as Promise<BoardRead>) : null))
      .then((board) => { if (board) setNamedBoard({ id: boardId, name: board.name }) })
      .catch(() => {})
  }, [boardId, track])
  // Until it's in, or if it can't be loaded, the texts say "this board".
  const boardName = namedBoard && namedBoard.id === boardId ? namedBoard.name : null

  const failed = q.length >= MIN_SEARCH_LENGTH && failedKey === key
  const data = q.length >= MIN_SEARCH_LENGTH && results?.key === key ? results.data : null

  let scopeText: string
  let backLabel: string
  let backTo: string
  if (boardId && archived) {
    scopeText = boardName === null
      ? t('search.scopeThisBoardArchive')
      : t('search.scopeBoardArchive', { name: boardName })
    backLabel = t('search.backToArchive')
    backTo = `/boards/${boardId}?archive=1`
  } else if (boardId) {
    scopeText = boardName === null ? t('search.scopeThisBoard') : t('search.scopeBoard', { name: boardName })
    backLabel = boardName === null ? t('search.backToThisBoard') : t('search.backToBoard', { name: boardName })
    backTo = `/boards/${boardId}`
  } else {
    scopeText = t(archived ? 'search.scopeArchivedBoards' : 'search.scopeAll')
    backLabel = t('overdue.backToBoards')
    backTo = archived ? '/boards?archived=1' : '/boards'
  }

  // Where a result leads. Live cards open on their board, with their dialog
  // up; archived ones can't be opened, so they lead to where they're kept.
  function cardLink(cardBoardId: string, cardId: string): string {
    if (!archived) return `/boards/${cardBoardId}?card=${cardId}`
    if (boardId) return `/boards/${cardBoardId}?archive=1&highlight=${cardId}`
    return '/boards?archived=1'
  }

  // Where a matching board leads: to it, or, if archived, to where it's kept.
  function boardLink(matchedBoardId: string): string {
    return archived ? '/boards?archived=1' : `/boards/${matchedBoardId}`
  }

  const cardCount = data?.boards.reduce((sum, b) => sum + b.match_count, 0) ?? 0

  return (
    <>
      <MainAppBar
        onLocaleChanged={(num, fmt) => {
          setNumberLocale(num)
          setDateFormat(fmt)
        }}
      />

      <Toolbar />{/* spacer for the fixed AppBar */}
      {/* On a phone, as on the boards page: half the space above and below
          the title and the search box, and the boards' sections 8 px from the
          screen's edges, with their names and lists 8 px inside. */}
      <Box sx={{ mt: { xs: 2, sm: 4 }, px: { xs: 1, sm: 3 } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 2, mb: { xs: 1, sm: 2 } }}>
          <Button size="small" startIcon={<ArrowBack />} component={RouterLink} to={backTo}>
            {backLabel}
          </Button>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            {t('search.title')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {scopeText}
          </Typography>
        </Box>

        <TextField
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t(searchPlaceholderKey(scope))}
          autoFocus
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
            htmlInput: { 'aria-label': t(searchPlaceholderKey(scope)), enterKeyHint: 'search' },
          }}
          sx={{ maxWidth: 520, mb: { xs: 1.5, sm: 3 } }}
        />

        {q.length < MIN_SEARCH_LENGTH ? (
          <Typography variant="body2" color="text.secondary">
            {t('search.tooShort', { count: MIN_SEARCH_LENGTH })}
          </Typography>
        ) : failed ? (
          <LoadFailure message={t('search.failed')} onRetry={retrySearch} />
        ) : !data ? (
          <Typography variant="body2" color="text.secondary" role="status">
            {t('search.searching')}
          </Typography>
        ) : (
          <>
            {data.matching_boards.length > 0 && (
              <Box sx={{ mb: 3 }}>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>{t('search.boards')}</Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  {data.matching_boards.map((board) => (
                    <Chip
                      key={board.board_id}
                      label={board.board_name}
                      component={RouterLink}
                      to={boardLink(board.board_id)}
                      clickable
                      variant="outlined"
                      sx={{
                        borderColor: board.color ?? undefined,
                        bgcolor: (theme) => board.color
                          ? tintColor(board.color, theme.palette.background.default, LIGHT_TINT_WEIGHT)
                          : undefined,
                      }}
                    />
                  ))}
                </Box>
              </Box>
            )}

            {data.boards.length === 0 && data.matching_boards.length === 0 && (
              <Typography variant="body2" color="text.secondary">
                {t('search.noResults', { q })}
              </Typography>
            )}

            {data.truncated && (
              <Alert severity="info" sx={{ mb: 2 }}>
                {t('search.truncated', { count: cardCount })}
              </Alert>
            )}

            {data.boards.length > 0 && data.matching_boards.length > 0 && (
              <Typography variant="subtitle2" sx={{ mb: 1 }}>{t('search.cards')}</Typography>
            )}

            {data.boards.map((board) => (
              <Accordion
                key={board.board_id}
                expanded={!collapsed[board.board_id]}
                onChange={(_, isExpanded) =>
                  setCollapsed((prev) => ({ ...prev, [board.board_id]: !isExpanded }))
                }
                disableGutters={isPhone}
              >
                <AccordionSummary expandIcon={<ExpandMore />} sx={{ px: { xs: 1, sm: 2 } }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    {board.board_name} ({board.match_count})
                  </Typography>
                </AccordionSummary>
                <AccordionDetails
                  sx={{
                    // Same tint and side-by-side columns as the overdue page.
                    bgcolor: (theme) =>
                      tintColor(board.color ?? DEFAULT_COLOR, theme.palette.background.default, LIGHT_TINT_WEIGHT),
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    gap: { xs: 1, sm: 2 },
                    overflowX: 'auto',
                    px: { xs: 1, sm: 2 },
                    pb: { xs: 1, sm: 2 },
                    scrollSnapType: { xs: 'x mandatory', sm: 'none' },
                    scrollPaddingInline: (theme) => theme.spacing(1),
                    '& > *': { scrollSnapAlign: 'start' },
                  }}
                >
                  {board.lists.map((list) => (
                    <CardListColumn
                      key={list.list_id}
                      list={list}
                      numberLocale={numberLocale}
                      dateFormat={dateFormat}
                      cardColors={board.card_colors}
                      matchedIn={board.matched_in}
                      cardLink={(card) => cardLink(board.board_id, card.id)}
                    />
                  ))}
                </AccordionDetails>
              </Accordion>
            ))}
          </>
        )}
      </Box>
    </>
  )
}
