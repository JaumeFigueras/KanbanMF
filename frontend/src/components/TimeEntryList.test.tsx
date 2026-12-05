import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import dayjs from 'dayjs'
import { makeTimeEntry } from '../test/fixtures'
import { renderWithProviders } from '../test/render'
import TimeEntryList from './TimeEntryList'

// In Madrid, the tests' time zone: on 15 January 14:00 to 14:45, with two
// labels and a comment, and 10:00 to 11:00, with neither; on the 14th one
// from 23:30 to 01:30 the next day.
const CONTACT = makeTimeEntry({
  id: 'entry-1',
  card_name: 'Contact form',
  started_at: '2026-01-15T13:00:00Z',
  ended_at: '2026-01-15T13:45:00Z',
  labels: [{ name: 'Frontend', color: '#1976D2' }, { name: 'Bug', color: '#D32F2F' }],
  comment: 'Review with the team',
})
const FOOTER = makeTimeEntry({ id: 'entry-2', card_name: 'Footer links', started_at: '2026-01-15T09:00:00Z', ended_at: '2026-01-15T10:00:00Z' })
const RELEASE = makeTimeEntry({ id: 'entry-3', card_name: 'Release', started_at: '2026-01-14T22:30:00Z', ended_at: '2026-01-15T00:30:00Z' })

const DAYS = [
  { key: '2026-01-15', entries: [CONTACT, FOOTER], seconds: 6300 },
  { key: '2026-01-14', entries: [RELEASE], seconds: 7200 },
]

function renderList(props: Partial<ComponentProps<typeof TimeEntryList>> = {}) {
  const handlers = { onEdit: vi.fn(), onDelete: vi.fn() }
  const result = renderWithProviders(
    <TimeEntryList
      days={DAYS}
      overlapping={new Set()}
      now={Date.parse('2026-01-16T10:30:00Z')}
      formatDay={(iso) => dayjs(iso).format('dddd, DD/MM/YYYY')}
      formatStamp={(iso) => dayjs(iso).format('DD/MM/YYYY, HH:mm')}
      formatTime={(iso) => dayjs(iso).format('HH:mm')}
      {...handlers}
      {...props}
    />,
  )
  return { ...result, ...handlers }
}

// Every text the list shows, top to bottom.
const lines = () => [...document.querySelectorAll('.MuiTypography-root, .MuiChip-label')].map((line) => line.textContent)

// An entry, from its card's name.
const entry = (card: string) => screen.getByText(card).parentElement!

describe('TimeEntryList', () => {
  it('shows each day with its total, then its entries: times, duration, card, board, labels and comment', () => {
    renderList()

    expect(lines()).toEqual([
      'Thursday, 15/01/2026', '1:45',
      '14:00 – 14:45', '0:45', 'Contact form', 'Website redesign', 'Frontend', 'Bug', 'Review with the team',
      '10:00 – 11:00', '1:00', 'Footer links', 'Website redesign',
      'Wednesday, 14/01/2026', '2:00',
      '23:30 – 15/01/2026, 01:30', '2:00', 'Release', 'Website redesign',
    ])
  })

  it('flags the entries that overlap, before their times', () => {
    renderList({ overlapping: new Set(['entry-2']) })

    expect(screen.getAllByTestId('ErrorOutlinedIcon')).toHaveLength(1)
    expect(within(entry('Footer links')).getByTestId('ErrorOutlinedIcon').nextSibling).toHaveTextContent('10:00 – 11:00')
  })

  it.each([
    ['Edit entry', 'onEdit'],
    ['Delete entry', 'onDelete'],
  ] as const)('%s calls %s with its entry', async (name, handler) => {
    const list = renderList()

    await list.user.click(within(entry('Footer links')).getByRole('button', { name }))

    expect(list[handler]).toHaveBeenCalledExactlyOnceWith(FOOTER)
  })

  it('says no time is recorded without any day', () => {
    renderList({ days: [] })

    expect(lines()).toEqual(['No time recorded for this period.'])
  })
})
