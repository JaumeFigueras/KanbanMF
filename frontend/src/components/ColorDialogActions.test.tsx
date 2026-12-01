import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '../test/render'
import { onPhone } from '../test/phone'
import ColorDialogActions from './ColorDialogActions'

const NAMES = ['Reset to default', 'Cancel', 'Save']

function renderActions(saving = false) {
  const handlers = { onReset: vi.fn(), onCancel: vi.fn(), onSave: vi.fn() }
  const result = renderWithProviders(<ColorDialogActions {...handlers} saving={saving} />)
  return { ...result, ...handlers }
}

const button = (name: string) => screen.getByRole('button', { name })

describe('ColorDialogActions', () => {
  // jsdom has no layout: that the three fit on one line, at 320 px in
  // Catalan too, is checked in a browser (e2e/test_dialogs_on_a_phone.py).
  it('draws a box around each button: Reset and Cancel outlined, Save filled', () => {
    renderActions()

    expect(NAMES.map((name) => button(name).className.match(/MuiButton-(outlined|contained)\b/)?.[1]))
      .toEqual(['outlined', 'outlined', 'contained'])
  })

  it('says Reset to default in words on a computer', () => {
    renderActions()

    expect(button('Reset to default')).toHaveTextContent('Reset to default')
    expect(screen.queryByTestId('FormatColorResetIcon')).not.toBeInTheDocument()
  })

  it('makes Reset a crossed-out drop on a phone, still named for screen readers', () => {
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

  it('lets none be pressed while the colour is being saved', () => {
    renderActions(true)

    for (const name of NAMES) expect(button(name)).toBeDisabled()
  })
})
