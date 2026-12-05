import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { FormatColorReset } from '@mui/icons-material'
import { renderWithProviders } from '../test/render'
import { onPhone } from '../test/phone'
import ResetDialogActions from './ResetDialogActions'

const NAMES = ['Reset to default', 'Cancel', 'Save']

// As a colour dialog has them, unless told otherwise.
function renderActions(props: Partial<ComponentProps<typeof ResetDialogActions>> = {}) {
  const handlers = { onReset: vi.fn(), onCancel: vi.fn(), onSave: vi.fn() }
  const result = renderWithProviders(
    <ResetDialogActions
      reset={{ label: 'Reset to default', icon: <FormatColorReset />, onClick: handlers.onReset }}
      onCancel={handlers.onCancel}
      onSave={handlers.onSave}
      saving={false}
      {...props}
    />,
  )
  return { ...result, ...handlers }
}

const button = (name: string) => screen.getByRole('button', { name })

describe('ResetDialogActions', () => {
  // jsdom has no layout: that the three fit on one line, at 320 px in
  // Catalan too, is checked in a browser (e2e/test_dialogs_on_a_phone.py).
  it('draws a box around each button: the reset and Cancel outlined, Save filled', () => {
    renderActions()

    expect(NAMES.map((name) => button(name).className.match(/MuiButton-(outlined|contained)\b/)?.[1]))
      .toEqual(['outlined', 'outlined', 'contained'])
  })

  it('says the reset in words on a computer', () => {
    renderActions()

    expect(button('Reset to default')).toHaveTextContent('Reset to default')
    expect(screen.queryByTestId('FormatColorResetIcon')).not.toBeInTheDocument()
  })

  it('makes the reset its icon on a phone, still named for screen readers', () => {
    onPhone()
    renderActions()

    expect(button('Reset to default')).toHaveTextContent('')
    expect(button('Reset to default')).toContainElement(screen.getByTestId('FormatColorResetIcon'))
    expect(button('Reset to default').className).toMatch(/MuiButton-outlined\b/)
  })

  it.each([
    ['Reset to default', 'onReset'],
    ['Cancel', 'onCancel'],
    ['Save', 'onSave'],
  ] as const)('%s calls %s', async (name, handler) => {
    const actions = renderActions()

    await actions.user.click(button(name))

    expect(actions[handler]).toHaveBeenCalledTimes(1)
  })

  it('lets none be pressed while the choice is being saved', () => {
    renderActions({ saving: true })

    for (const name of NAMES) expect(button(name)).toBeDisabled()
  })

  it('holds Save back until there is something to save, and only Save', () => {
    renderActions({ saveDisabled: true })

    expect(button('Save')).toBeDisabled()
    expect(button('Reset to default')).toBeEnabled()
    expect(button('Cancel')).toBeEnabled()
  })

  it('has only Cancel and Save, at the right, without a reset', () => {
    renderActions({ reset: undefined })

    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Cancel', 'Save'])
    expect(button('Cancel').closest('.MuiDialogActions-root')).toHaveStyle({ justifyContent: 'flex-end' })
  })
})
