import { Fragment } from 'react'
import { Box, IconButton, Paper, Tooltip, Typography } from '@mui/material'
import { Delete, Edit, ErrorOutlined } from '@mui/icons-material'
import dayjs from 'dayjs'
import { useTranslation } from 'react-i18next'
import LabelChips from './LabelChips'
import type { TimeEntryRead } from '../types/timeTracker'
import { durationSeconds, formatDuration } from '../utils/duration'

interface Day {
  key: string
  entries: TimeEntryRead[]
  seconds: number
}

interface Props {
  // The entries grouped by the day they started, newest first, each day
  // with its total: the time tracker's own grouping.
  days: Day[]
  overlapping: Set<string>
  now: number
  formatDay: (iso: string) => string
  formatStamp: (iso: string) => string
  formatTime: (iso: string) => string
  onEdit: (entry: TimeEntryRead) => void
  onDelete: (entry: TimeEntryRead) => void
}

// The time tracker's recorded entries on a phone, where its table's nine
// columns don't fit: the same days, each with its total, and each entry on a
// few lines — its times (only the time, as the day is above it; an end on
// another day keeps its date), its duration, edit and delete, then the card,
// the board, the labels and the comment, the last two only if there are any.
export default function TimeEntryList({
  days,
  overlapping,
  now,
  formatDay,
  formatStamp,
  formatTime,
  onEdit,
  onDelete,
}: Props) {
  const { t } = useTranslation()

  function times(entry: TimeEntryRead) {
    if (entry.ended_at === null) return formatTime(entry.started_at)
    const end = dayjs(entry.ended_at).isSame(dayjs(entry.started_at), 'day')
      ? formatTime(entry.ended_at)
      : formatStamp(entry.ended_at)
    return `${formatTime(entry.started_at)} – ${end}`
  }

  return (
    <Paper variant="outlined">
      {days.length === 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ px: 1.5, py: 1 }}>
          {t('timeTracker.noEntries')}
        </Typography>
      )}
      {days.map((day, index) => (
        <Fragment key={day.key}>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 1,
              px: 1.5,
              py: 0.75,
              bgcolor: 'action.hover',
              ...(index > 0 && { borderTop: 1, borderColor: 'divider' }),
            }}
          >
            <Typography variant="subtitle2">{formatDay(day.entries[0].started_at)}</Typography>
            <Typography variant="subtitle2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
              {formatDuration(day.seconds)}
            </Typography>
          </Box>
          {day.entries.map((entry) => (
            <Box key={entry.id} sx={{ px: 1.5, py: 1, borderTop: 1, borderColor: 'divider' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                {overlapping.has(entry.id) && (
                  <Tooltip title={t('timeTracker.overlapWarning')}>
                    <ErrorOutlined color="error" fontSize="small" sx={{ display: 'block' }} />
                  </Tooltip>
                )}
                <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {times(entry)}
                </Typography>
                <Typography variant="body2" sx={{ ml: 'auto', pl: 1, fontVariantNumeric: 'tabular-nums' }}>
                  {formatDuration(durationSeconds(entry.started_at, entry.ended_at, now))}
                </Typography>
                <Tooltip title={t('timeTracker.editEntry')}>
                  <IconButton size="small" onClick={() => onEdit(entry)}>
                    <Edit fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title={t('timeTracker.deleteEntry')}>
                  <IconButton size="small" edge="end" onClick={() => onDelete(entry)}>
                    <Delete fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
              <Typography variant="body1" sx={{ wordBreak: 'break-word' }}>{entry.card_name}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-word' }}>
                {entry.board_name}
              </Typography>
              <LabelChips labels={entry.labels} sx={{ mt: 0.5 }} />
              {entry.comment && (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 0.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}
                >
                  {entry.comment}
                </Typography>
              )}
            </Box>
          ))}
        </Fragment>
      ))}
    </Paper>
  )
}
