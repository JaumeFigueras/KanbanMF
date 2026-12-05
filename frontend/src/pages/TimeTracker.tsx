import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import {
  AppBar,
  Box,
  Button,
  IconButton,
  FormControl,
  InputLabel,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Select,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import {
  Add,
  Delete,
  Download,
  Edit,
  ErrorOutlined,
  MoreVert,
  Pause,
  PlayArrow,
  Stop,
} from '@mui/icons-material'
import dayjs from 'dayjs'
import { useTranslation } from 'react-i18next'
import { apiFetch, loadJson } from '../api/client'
import { latestOnly } from '../utils/latest'
import MainAppBar from '../components/MainAppBar'
import StartTimeEntryDialog from '../components/StartTimeEntryDialog'
import TimeEntryDialog from '../components/TimeEntryDialog'
import DeleteTimeEntryDialog from '../components/DeleteTimeEntryDialog'
import LabelChips from '../components/LabelChips'
import TimeEntryList from '../components/TimeEntryList'
import LoadFailure from '../components/LoadFailure'
import FailureMessage from '../components/FailureMessage'
import type { LoadState } from '../components/LoadFailure'
import type { TimeEntryRead } from '../types/timeTracker'
import { decimalHours, durationSeconds, formatDuration, formatRunning } from '../utils/duration'
import { findOverlappingEntryIds } from '../utils/overlap'
import { intlCodeFor, type DateFormat } from '../utils/locale'
import { toCsv } from '../utils/csv'

const ALL_MONTHS = 'all'

// The filters name a calendar year/month; the API takes instants. The
// conversion happens here, in the browser's own timezone, so the server
// never has to guess which timezone "March 2026" was meant in.
function filterRange(year: number, month: string): { from: string; to: string } {
  // Built from a concrete Y/M/1 date rather than by shifting today's date:
  // setting the month on, say, the 31st would overflow into the next one.
  const start = dayjs(new Date(year, month === ALL_MONTHS ? 0 : Number(month), 1))
  const end = month === ALL_MONTHS ? start.add(1, 'year') : start.add(1, 'month')
  return { from: start.toISOString(), to: end.toISOString() }
}

export default function TimeTracker() {
  const { t } = useTranslation()
  const theme = useTheme()
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'))
  // The ⋮ of the bar on a phone: Add entry and Export CSV.
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null)
  const [numberLocale, setNumberLocale] = useState('en')
  const [dateFormat, setDateFormat] = useState<DateFormat>('numeric')

  const [entries, setEntries] = useState<TimeEntryRead[]>([])
  // The entries show once they're in: neither a load under way nor a failed
  // one reads as "nothing tracked". Changing the filter keeps the rows on
  // screen until the new ones arrive.
  const [load, setLoad] = useState<LoadState>('loading')
  const [years, setYears] = useState<number[]>([])
  const [year, setYear] = useState(() => dayjs().year())
  const [month, setMonth] = useState<string>(() => String(dayjs().month()))
  // Re-rendered every second so the running entry's elapsed time ticks.
  const [now, setNow] = useState(() => Date.now())

  const [startOpen, setStartOpen] = useState(false)
  const [entryDialogOpen, setEntryDialogOpen] = useState(false)
  const [editingEntry, setEditingEntry] = useState<TimeEntryRead | null>(null)
  const [deletingEntry, setDeletingEntry] = useState<TimeEntryRead | null>(null)
  // While the entry in the strip is being ended, paused or continued, its
  // buttons, both End buttons and Start wait: a second click would ask again
  // for something already done, and be refused.
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  const running = useMemo(() => entries.find((e) => e.ended_at === null) ?? null, [entries])
  // Ended by Pause, waiting for Continue. Nothing is paused while something
  // runs: starting or continuing a task ends the pause.
  const paused = useMemo(() => (running ? null : entries.find((e) => e.paused) ?? null), [entries, running])
  // The entry the strip above the table shows.
  const current = running ?? paused
  // The running entry lives in the strip above the table, not in it — the
  // API returns it whatever the filter says, so it's filtered out here. The
  // paused one, which the API also returns whatever the filter, is recorded
  // time: it's in the table too, if it started in the period shown.
  const recorded = useMemo(() => {
    const { from, to } = filterRange(year, month)
    const shown = (e: TimeEntryRead) => {
      const start = Date.parse(e.started_at)
      return !e.paused || (start >= Date.parse(from) && start < Date.parse(to))
    }
    return entries.filter((e) => e.ended_at !== null && shown(e))
  }, [entries, year, month])

  // Only the latest answer counts: changing the month quickly sends a request
  // per month, and an older one arriving last would show the wrong month's
  // entries under the new filter.
  const [track] = useState(latestOnly)
  const fetchEntries = useCallback(() => {
    const { from, to } = filterRange(year, month)
    track('entries', loadJson<TimeEntryRead[]>(`/api/v1/time-entries?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`))
      .then((data) => {
        setEntries(data)
        setLoad('loaded')
      })
      .catch(() => {
        // Nothing stale is left to end or export.
        setEntries([])
        setLoad('failed')
      })
  }, [year, month, track])

  function retryEntries() {
    setLoad('loading')
    fetchEntries()
  }

  const fetchYears = useCallback(() => {
    apiFetch('/api/v1/time-entries/years')
      .then((r) => (r.ok ? r.json() as Promise<number[]> : []))
      .then(setYears)
      .catch(() => {})
  }, [])

  useEffect(() => {
    fetchEntries()
  }, [fetchEntries])

  useEffect(() => {
    fetchYears()
  }, [fetchYears])

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [running])

  // The current year is always offered even before it holds an entry —
  // otherwise the filter would have no valid value on a first visit.
  const yearOptions = useMemo(() => {
    const all = new Set([...years, dayjs().year(), year])
    return [...all].sort((a, b) => b - a)
  }, [years, year])

  const monthNames = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(intlCodeFor(numberLocale), { month: 'long' })
    return Array.from({ length: 12 }, (_, m) => formatter.format(new Date(2020, m, 1)))
  }, [numberLocale])

  const formatStamp = useCallback((iso: string) => {
    const options: Intl.DateTimeFormatOptions = dateFormat === 'textual'
      ? { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }
      : { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }
    return new Intl.DateTimeFormat(intlCodeFor(numberLocale), options).format(new Date(iso))
  }, [numberLocale, dateFormat])

  // Only the time, under the day it's on: the list on a phone.
  const formatTime = useCallback((iso: string) => (
    new Intl.DateTimeFormat(intlCodeFor(numberLocale), { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
  ), [numberLocale])

  // The weekday is in both formats on purpose: a day total only means
  // something once you can see whether it was a working day.
  const formatDay = useCallback((iso: string) => {
    const options: Intl.DateTimeFormatOptions = dateFormat === 'textual'
      ? { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }
      : { weekday: 'long', year: 'numeric', month: '2-digit', day: '2-digit' }
    return new Intl.DateTimeFormat(intlCodeFor(numberLocale), options).format(new Date(iso))
  }, [numberLocale, dateFormat])

  // Recomputed as the clock ticks: the running entry grows into recorded
  // ones, so what overlaps what can change while you watch.
  const overlapping = useMemo(() => findOverlappingEntryIds(entries, now), [entries, now])

  const totalSeconds = useMemo(
    () => recorded.reduce((sum, e) => sum + durationSeconds(e.started_at, e.ended_at, now), 0),
    [recorded, now],
  )

  // The table is grouped by the calendar day each entry *started* on, in the
  // browser's own timezone. A stretch of work running past midnight counts
  // wholly towards the day it began: splitting it across two days would
  // invent a start and an end the user never recorded.
  //
  // A Map keyed by the day, rather than a new group whenever the day changes
  // from one row to the next, so a single day can never end up with two
  // headers. Insertion order keeps the newest day first, the order the API
  // already returns the entries in.
  const days = useMemo(() => {
    const groups = new Map<string, TimeEntryRead[]>()
    for (const entry of recorded) {
      const key = dayjs(entry.started_at).format('YYYY-MM-DD')
      const group = groups.get(key)
      if (group) group.push(entry)
      else groups.set(key, [entry])
    }
    return [...groups].map(([key, entries]) => ({
      key,
      entries,
      seconds: entries.reduce((sum, e) => sum + durationSeconds(e.started_at, e.ended_at, now), 0),
    }))
  }, [recorded, now])

  function replaceEntry(entry: TimeEntryRead) {
    setEntries((prev) => {
      const exists = prev.some((e) => e.id === entry.id)
      const next = exists ? prev.map((e) => (e.id === entry.id ? entry : e)) : [entry, ...prev]
      return [...next].sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))
    })
    fetchYears()
  }

  // End, Pause and Continue, on the entry in the strip. End on a paused
  // entry only ends the pause; Continue answers with the new entry it starts.
  async function changeCurrent(action: 'stop' | 'pause' | 'continue', failedKey: string) {
    if (!current) return
    const entry = current
    setBusy(true)
    try {
      const r = await apiFetch(`/api/v1/time-entries/${entry.id}/${action}`, { method: 'POST' })
      if (!r.ok) {
        // Refused: it may have been ended, continued or deleted elsewhere
        // meanwhile, and no notification would tell this page, so the month
        // is fetched again rather than offering buttons on something gone.
        setFailure(t(failedKey, { name: entry.card_name }))
        fetchEntries()
        return
      }
      const changed = await r.json() as TimeEntryRead
      // A task started in a month the filter doesn't cover would vanish from
      // the table the moment it ends, so refetch rather than patch state.
      replaceEntry(changed)
      fetchEntries()
    } catch {
      // The connection dropped: as far as the page knows, nothing changed.
      setFailure(t(failedKey, { name: entry.card_name }))
    } finally {
      setBusy(false)
    }
  }

  const handleStop = () => changeCurrent('stop', 'timeTracker.stopFailed')

  function handleExport() {
    const header = [
      t('timeTracker.startColumn'),
      t('timeTracker.endColumn'),
      t('timeTracker.durationColumn'),
      t('timeTracker.hoursColumn'),
      t('timeTracker.boardColumn'),
      t('timeTracker.cardColumn'),
      t('timeTracker.labelsColumn'),
      t('timeTracker.commentColumn'),
    ]
    const rows = recorded.map((e) => {
      const seconds = durationSeconds(e.started_at, e.ended_at, now)
      return [
        // ISO-ish local time (not UTC): what the user saw in the table, in a
        // form every spreadsheet parses as a date.
        dayjs(e.started_at).format('YYYY-MM-DD HH:mm'),
        dayjs(e.ended_at ?? e.started_at).format('YYYY-MM-DD HH:mm'),
        formatDuration(seconds),
        decimalHours(seconds),
        e.board_name,
        e.card_name,
        e.labels.map((l) => l.name).join(', '),
        e.comment ?? '',
      ]
    })
    const csv = toCsv([header, ...rows])

    const suffix = month === ALL_MONTHS ? `${year}` : `${year}-${String(Number(month) + 1).padStart(2, '0')}`
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `time-entries-${suffix}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  // The year and the month: in the bar on a computer, above the page on a
  // phone, where the bar keeps one line.
  const periodFields = (
    <>
      <FormControl size="small" sx={{ minWidth: 110, flex: { xs: 1, sm: 'none' } }}>
        <InputLabel>{t('timeTracker.year')}</InputLabel>
        <Select
          label={t('timeTracker.year')}
          value={String(year)}
          onChange={(e) => setYear(Number(e.target.value))}
        >
          {yearOptions.map((y) => (
            <MenuItem key={y} value={String(y)}>{y}</MenuItem>
          ))}
        </Select>
      </FormControl>

      <FormControl size="small" sx={{ minWidth: 150, flex: { xs: 1, sm: 'none' } }}>
        <InputLabel>{t('timeTracker.month')}</InputLabel>
        <Select
          label={t('timeTracker.month')}
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        >
          <MenuItem value={ALL_MONTHS}>{t('timeTracker.allMonths')}</MenuItem>
          {monthNames.map((name, index) => (
            <MenuItem key={name} value={String(index)}>{name}</MenuItem>
          ))}
        </Select>
      </FormControl>
    </>
  )

  return (
    <>
      <MainAppBar
        onLocaleChanged={(num, fmt) => {
          setNumberLocale(num)
          setDateFormat(fmt)
        }}
      />

      {/* Secondary toolbar — same placement as the board page's own. On a
          phone it keeps one line, as the board's does: Start, and a ⋮ with
          Add entry and Export CSV. End is in the strip, right under it. */}
      <AppBar position="fixed" color="default" elevation={1} sx={{ top: { xs: '56px', sm: '64px' } }}>
        <Toolbar sx={{ gap: 1, flexWrap: 'wrap' }}>
          <Button
            variant="contained"
            color="primary"
            size="small"
            startIcon={<PlayArrow />}
            onClick={() => setStartOpen(true)}
            disabled={running !== null || busy}
          >
            {t('timeTracker.start')}
          </Button>
          {!isPhone && (
            <>
              <Button
                variant="outlined"
                color="inherit"
                size="small"
                startIcon={<Stop />}
                onClick={handleStop}
                disabled={current === null || busy}
              >
                {t('timeTracker.end')}
              </Button>
              <Button
                variant="outlined"
                color="inherit"
                size="small"
                startIcon={<Add />}
                onClick={() => { setEditingEntry(null); setEntryDialogOpen(true) }}
              >
                {t('timeTracker.addEntry')}
              </Button>
            </>
          )}

          <Box sx={{ flexGrow: 1 }} />

          {isPhone ? (
            <IconButton color="inherit" edge="end" aria-label={t('timeTracker.menu')} onClick={(e) => setMenuAnchor(e.currentTarget)}>
              <MoreVert />
            </IconButton>
          ) : (
            <>
              {periodFields}
              <Button
                variant="outlined"
                color="inherit"
                size="small"
                startIcon={<Download />}
                onClick={handleExport}
                disabled={recorded.length === 0}
              >
                {t('timeTracker.export')}
              </Button>
            </>
          )}
        </Toolbar>
      </AppBar>

      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={() => setMenuAnchor(null)}>
        <MenuItem onClick={() => { setMenuAnchor(null); setEditingEntry(null); setEntryDialogOpen(true) }}>
          <ListItemIcon><Add fontSize="small" /></ListItemIcon>
          <ListItemText>{t('timeTracker.addEntry')}</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => { setMenuAnchor(null); handleExport() }} disabled={recorded.length === 0}>
          <ListItemIcon><Download fontSize="small" /></ListItemIcon>
          <ListItemText>{t('timeTracker.export')}</ListItemText>
        </MenuItem>
      </Menu>

      <Toolbar />
      <Toolbar />

      <Box sx={{ p: { xs: 1, sm: 2 } }}>
        {isPhone && <Box sx={{ display: 'flex', gap: 1, pt: 1, mb: 2 }}>{periodFields}</Box>}
        {load === 'failed' && (
          <LoadFailure message={t('timeTracker.loadFailed')} onRetry={retryEntries} />
        )}
        {load === 'loaded' && (
          <>
            <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
              {current ? (
                // On a phone stacked: the task on the whole width, then its
                // clock, then Pause (or Continue) and End side by side.
                <Box
                  sx={{
                    display: 'flex',
                    flexDirection: { xs: 'column', sm: 'row' },
                    alignItems: { xs: 'stretch', sm: 'center' },
                    gap: { xs: 1, sm: 2 },
                    flexWrap: 'wrap',
                  }}
                >
                  <Box sx={{ minWidth: 0, flex: { xs: 'none', sm: 1 } }}>
                    <Typography variant="overline" color="text.secondary">
                      {running ? t('timeTracker.currentTask') : t('timeTracker.pausedTask')}
                    </Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                      {overlapping.has(current.id) && (
                        <Tooltip title={t('timeTracker.overlapWarning')}>
                          <ErrorOutlined color="error" fontSize="small" />
                        </Tooltip>
                      )}
                      <Typography variant="h6" sx={{ wordBreak: 'break-word' }}>
                        {current.card_name}
                      </Typography>
                    </Box>
                    <Typography variant="body2" color="text.secondary">
                      {current.board_name} · {formatStamp(current.started_at)}
                    </Typography>
                    {current.comment && (
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}
                      >
                        {current.comment}
                      </Typography>
                    )}
                    <LabelChips labels={current.labels} sx={{ mt: 0.5 }} />
                  </Box>
                  {/* A paused entry has ended: its time stands still. */}
                  <Typography variant="h4" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {formatRunning(durationSeconds(current.started_at, current.ended_at, now))}
                  </Typography>
                  {/* Its own line on a phone, half the width each; on a
                      computer the two are the line's own. */}
                  <Box sx={{ display: { xs: 'flex', sm: 'contents' }, gap: 1 }}>
                    {running ? (
                      <Button
                        variant="outlined"
                        startIcon={<Pause />}
                        onClick={() => changeCurrent('pause', 'timeTracker.pauseFailed')}
                        disabled={busy}
                        sx={{ flex: { xs: 1, sm: 'none' } }}
                      >
                        {t('timeTracker.pause')}
                      </Button>
                    ) : (
                      <Button
                        variant="outlined"
                        startIcon={<PlayArrow />}
                        onClick={() => changeCurrent('continue', 'timeTracker.continueFailed')}
                        disabled={busy}
                        sx={{ flex: { xs: 1, sm: 'none' } }}
                      >
                        {t('timeTracker.continue')}
                      </Button>
                    )}
                    <Button
                      variant="contained"
                      color="error"
                      startIcon={<Stop />}
                      onClick={handleStop}
                      disabled={busy}
                      sx={{ flex: { xs: 1, sm: 'none' } }}
                    >
                      {t('timeTracker.end')}
                    </Button>
                  </Box>
                </Box>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  {t('timeTracker.nothingRunning')}
                </Typography>
              )}
            </Paper>

            {isPhone ? (
              <TimeEntryList
                days={days}
                overlapping={overlapping}
                now={now}
                formatDay={formatDay}
                formatStamp={formatStamp}
                formatTime={formatTime}
                onEdit={(entry) => { setEditingEntry(entry); setEntryDialogOpen(true) }}
                onDelete={setDeletingEntry}
              />
            ) : (
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      {/* Unlabelled: it only ever holds the overlap warning. */}
                      <TableCell sx={{ width: 40 }} />
                      <TableCell>{t('timeTracker.startColumn')}</TableCell>
                      <TableCell>{t('timeTracker.endColumn')}</TableCell>
                      <TableCell align="right">{t('timeTracker.durationColumn')}</TableCell>
                      <TableCell>{t('timeTracker.boardColumn')}</TableCell>
                      <TableCell>{t('timeTracker.cardColumn')}</TableCell>
                      <TableCell>{t('timeTracker.labelsColumn')}</TableCell>
                      <TableCell>{t('timeTracker.commentColumn')}</TableCell>
                      <TableCell align="right">{t('timeTracker.actionsColumn')}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {recorded.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={9}>
                          <Typography variant="body2" color="text.secondary">
                            {t('timeTracker.noEntries')}
                          </Typography>
                        </TableCell>
                      </TableRow>
                    )}
                    {days.map((day) => (
                      <Fragment key={day.key}>
                        {/* The day's total sits in the Duration column, so it lines
                            up with the entry durations it adds up. */}
                        <TableRow sx={{ bgcolor: 'action.hover' }}>
                          <TableCell colSpan={3} sx={{ py: 0.75 }}>
                            <Typography variant="subtitle2">
                              {formatDay(day.entries[0].started_at)}
                            </Typography>
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{ py: 0.75, fontVariantNumeric: 'tabular-nums' }}
                          >
                            <Typography variant="subtitle2">{formatDuration(day.seconds)}</Typography>
                          </TableCell>
                          <TableCell colSpan={5} sx={{ py: 0.75 }} />
                        </TableRow>
                        {day.entries.map((entry) => (
                          <TableRow key={entry.id} hover>
                            <TableCell sx={{ width: 40 }}>
                              {overlapping.has(entry.id) && (
                                <Tooltip title={t('timeTracker.overlapWarning')}>
                                  <ErrorOutlined color="error" fontSize="small" sx={{ display: 'block' }} />
                                </Tooltip>
                              )}
                            </TableCell>
                            <TableCell>{formatStamp(entry.started_at)}</TableCell>
                            <TableCell>{entry.ended_at ? formatStamp(entry.ended_at) : ''}</TableCell>
                            <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                              {formatDuration(durationSeconds(entry.started_at, entry.ended_at, now))}
                            </TableCell>
                            <TableCell>{entry.board_name}</TableCell>
                            <TableCell>{entry.card_name}</TableCell>
                            <TableCell>
                              <LabelChips labels={entry.labels} />
                            </TableCell>
                            <TableCell sx={{ whiteSpace: 'pre-wrap', minWidth: 160 }}>
                              {entry.comment}
                            </TableCell>
                            <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                              <Tooltip title={t('timeTracker.editEntry')}>
                                <IconButton
                                  size="small"
                                  onClick={() => { setEditingEntry(entry); setEntryDialogOpen(true) }}
                                >
                                  <Edit fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title={t('timeTracker.deleteEntry')}>
                                <IconButton size="small" onClick={() => setDeletingEntry(entry)}>
                                  <Delete fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </TableCell>
                          </TableRow>
                        ))}
                      </Fragment>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}

            {recorded.length > 0 && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1, textAlign: 'right' }}>
                {t('timeTracker.total', { count: recorded.length, duration: formatDuration(totalSeconds) })}
              </Typography>
            )}
          </>
        )}
      </Box>

      <StartTimeEntryDialog
        open={startOpen}
        onClose={() => setStartOpen(false)}
        onStarted={(entry) => {
          // Starting another task ends a pause, in the backend too.
          setEntries((prev) => prev.map((e) => (e.paused ? { ...e, paused: false } : e)))
          replaceEntry(entry)
        }}
      />

      <TimeEntryDialog
        open={entryDialogOpen}
        onClose={() => setEntryDialogOpen(false)}
        entry={editingEntry}
        numberLocale={numberLocale}
        onSaved={(entry) => {
          replaceEntry(entry)
          // An entry can be moved (or added) outside the filtered range, so
          // let the filter decide what stays on screen.
          fetchEntries()
        }}
      />

      <DeleteTimeEntryDialog
        open={deletingEntry !== null}
        onClose={() => setDeletingEntry(null)}
        entry={deletingEntry}
        onDeleted={(entryId) => {
          setEntries((prev) => prev.filter((e) => e.id !== entryId))
          fetchYears()
        }}
      />

      <FailureMessage message={failure} onClose={() => setFailure(null)} />
    </>
  )
}
