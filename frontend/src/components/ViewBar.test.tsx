import { describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import { Archive } from '@mui/icons-material'
import { renderWithProviders } from '../test/render'
import { onPhone } from '../test/phone'
import ViewBar from './ViewBar'

function renderBar(props: Partial<Parameters<typeof ViewBar>[0]> = {}) {
  const onBack = vi.fn()
  const result = renderWithProviders(
    <ViewBar backLabel="Return to Board" onBack={onBack} icon={<Archive />} title="Archived Lists & Cards"
      subtitle="Website redesign" {...props} />,
  )
  return { ...result, onBack }
}

const lines = () => [...screen.getByRole('banner').querySelectorAll('.MuiTypography-root')].map((line) => line.textContent)

describe('ViewBar', () => {
  it('shows back first, in words, then its icon and its two lines', () => {
    renderBar()

    const bar = screen.getByRole('banner')
    const back = within(bar).getByRole('button', { name: 'Return to Board' })
    expect(back).toHaveTextContent('Return to Board')
    expect(back.className).toMatch(/MuiButton-outlined\b/)
    expect(bar.querySelector('svg:not([data-testid="ArrowBackIcon"])')).toHaveAttribute('data-testid', 'ArchiveIcon')
    expect(lines()).toEqual(['Archived Lists & Cards', 'Website redesign'])
  })

  it('has a single line without a subtitle', () => {
    renderBar({ subtitle: undefined })

    expect(lines()).toEqual(['Archived Lists & Cards'])
  })

  it('calls onBack from back, a button', async () => {
    const { user, onBack } = renderBar()

    await user.click(screen.getByRole('button', { name: 'Return to Board' }))

    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('makes back a link given where it leads, so it can open in a new tab', () => {
    renderBar({ backLabel: 'Back to Boards', backTo: '/boards', onBack: undefined })

    expect(screen.getByRole('link', { name: 'Back to Boards' })).toHaveAttribute('href', '/boards')
    expect(screen.queryByRole('button', { name: 'Back to Boards' })).not.toBeInTheDocument()
  })

  it.each([
    ['a button', {}, 'button'],
    ['a link', { backLabel: 'Return to Board', backTo: '/boards', onBack: undefined }, 'link'],
  ] as const)('has only an arrow for back on a phone, still named, as %s', (_what, props, role) => {
    onPhone()
    renderBar(props)

    const back = screen.getByRole(role, { name: 'Return to Board' })
    expect(back).toHaveTextContent('')
    expect(within(back).getByTestId('ArrowBackIcon')).toBeInTheDocument()
  })
})
