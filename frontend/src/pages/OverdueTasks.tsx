import { useCallback, useEffect, useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Toolbar,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { ArrowBack, ExpandMore } from '@mui/icons-material'
import { useTranslation } from 'react-i18next'
import { loadJson } from '../api/client'
import { latestOnly } from '../utils/latest'
import { subscribeToNotifications, subscribeToReconnects } from '../api/ws'
import MainAppBar from '../components/MainAppBar'
import CardListColumn from '../components/CardListColumn'
import LoadFailure from '../components/LoadFailure'
import type { LoadState } from '../components/LoadFailure'
import { DEFAULT_COLOR } from '../components/ChangeBoardColorDialog'
import { LIGHT_TINT_WEIGHT, tintColor } from '../utils/colorTint'
import type { DateFormat } from '../utils/locale'
import type { OverdueBoardRead } from '../types/board'

export default function OverdueTasks() {
  const { t } = useTranslation()
  const theme = useTheme()
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'))

  const [numberLocale, setNumberLocale] = useState('en')
  const [dateFormat, setDateFormat] = useState<DateFormat>('numeric')
  const [boards, setBoards] = useState<OverdueBoardRead[]>([])
  // "No overdue tasks" reads as all done, so it waits for the answer, and a
  // failed load says so instead.
  const [load, setLoad] = useState<LoadState>('loading')
  // Which board accordions are open, keyed by board id. Not persisted: the
  // set of boards with overdue cards changes on its own as due dates pass.
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  // Fetched again on every notification: only the latest answer counts, as
  // an older one arriving last would put back what the newer one replaced.
  const [track] = useState(latestOnly)
  const fetchOverdue = useCallback(() => {
    track('overdue', loadJson<OverdueBoardRead[]>('/api/v1/boards/overdue'))
      .then((data) => {
        setBoards(data)
        setLoad('loaded')
      })
      .catch(() => setLoad('failed'))
  }, [track])

  function retryOverdue() {
    setLoad('loading')
    fetchOverdue()
  }

  useEffect(() => {
    fetchOverdue()
  }, [fetchOverdue])

  // Any card change anywhere can add or remove an overdue card, so this page
  // just refetches on every notification rather than inspecting the payload.
  useEffect(() => subscribeToNotifications(() => fetchOverdue()), [fetchOverdue])
  // And once the connection is back after a drop: the notifications sent
  // meanwhile never arrived.
  useEffect(() => subscribeToReconnects(() => fetchOverdue()), [fetchOverdue])

  // A card opens on its own board, with its edit dialog already up — see
  // the `card` search param Board.tsx reads.
  const cardLink = (boardId: string, cardId: string) => `/boards/${boardId}?card=${cardId}`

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
          the title, and the boards' sections 8 px from the screen's edges,
          with their names and lists 8 px inside. */}
      <Box sx={{ mt: { xs: 2, sm: 4 }, px: { xs: 1, sm: 3 } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: { xs: 1.5, sm: 3 } }}>
          <Button size="small" startIcon={<ArrowBack />} component={RouterLink} to="/boards">
            {t('overdue.backToBoards')}
          </Button>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            {t('overdue.title')}
          </Typography>
        </Box>

        {load === 'failed' ? (
          <LoadFailure message={t('overdue.loadFailed')} onRetry={retryOverdue} />
        ) : load === 'loading' ? null : boards.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            {t('overdue.noOverdueTasks')}
          </Typography>
        ) : (
          boards.map((board) => (
            <Accordion
              key={board.board_id}
              expanded={expanded[board.board_id] ?? false}
              onChange={(_, isExpanded) =>
                setExpanded((prev) => ({ ...prev, [board.board_id]: isExpanded }))
              }
              disableGutters={isPhone}
            >
              <AccordionSummary expandIcon={<ExpandMore />} sx={{ px: { xs: 1, sm: 2 } }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  {board.board_name} ({board.overdue_count})
                </Typography>
              </AccordionSummary>
              <AccordionDetails
                sx={{
                  // Same light board tint the board page paints behind its
                  // columns, so an expanded board reads as that board.
                  bgcolor: (theme) =>
                    tintColor(board.color ?? DEFAULT_COLOR, theme.palette.background.default, LIGHT_TINT_WEIGHT),
                  // Columns side by side, as on the board itself, scrolling
                  // sideways when they don't fit. (A CSS multi-column flow
                  // can't work here: an accordion body has no fixed height,
                  // so every column collapses into one.)
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: { xs: 1, sm: 2 },
                  overflowX: 'auto',
                  // On a phone, as the board's lists: 8 px from the edges,
                  // and a swipe settles on a list.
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
                    cardLink={(card) => cardLink(board.board_id, card.id)}
                  />
                ))}
              </AccordionDetails>
            </Accordion>
          ))
        )}
      </Box>
    </>
  )
}
