import { useState } from 'react'
import {
  Alert,
  Dialog,
  DialogContent,
  DialogTitle,
} from '@mui/material'
import { FormatColorReset } from '@mui/icons-material'
import { useTranslation } from 'react-i18next'
import type { BoardRead } from '../types/board'
import { apiFetch } from '../api/client'
import ColorPicker from './ColorPicker'
import ResetDialogActions from './ResetDialogActions'

interface Props {
  open: boolean
  onClose: () => void
  // null for a board not created yet (the create board dialog): nothing is
  // saved, the colour is only handed to onSaved, to be sent with the board.
  board: BoardRead | null
  currentColor: string | null
  onSaved: (color: string | null) => void
}

// Fallback swatch value when the user hasn't picked a color yet — matches
// the app's default purple accent used elsewhere for owned boards.
export const DEFAULT_COLOR = '#9C27B0'

export default function ChangeBoardColorDialog({ open, onClose, board, currentColor, onSaved }: Props) {
  const { t } = useTranslation()
  const [color, setColor] = useState(currentColor ?? DEFAULT_COLOR)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Reset the form each time the dialog opens. Done while rendering rather
  // than in an effect, so the first frame already shows the fresh values.
  const [wasOpen, setWasOpen] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setColor(currentColor ?? DEFAULT_COLOR)
      setError(null)
    }
  }

  async function handleSave() {
    if (!board) {
      onSaved(color)
      onClose()
      return
    }
    setSaving(true)
    setError(null)
    try {
      const r = await apiFetch(`/api/v1/boards/${board.id}/color`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ color }),
      })
      if (!r.ok) throw new Error()
      onSaved(color)
      onClose()
    } catch {
      setError(t('common.saveError'))
    } finally {
      setSaving(false)
    }
  }

  async function handleReset() {
    if (!board) {
      onSaved(null)
      onClose()
      return
    }
    setSaving(true)
    setError(null)
    try {
      const r = await apiFetch(`/api/v1/boards/${board.id}/color`, { method: 'DELETE' })
      if (!r.ok) throw new Error()
      onSaved(null)
      onClose()
    } catch {
      setError(t('common.saveError'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{t('boards.changeBoardColor')}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <ColorPicker value={color} onChange={setColor} />
      </DialogContent>
      <ResetDialogActions
        reset={{ label: t('boards.resetColorToDefault'), icon: <FormatColorReset />, onClick: handleReset }}
        onCancel={onClose}
        onSave={handleSave}
        saving={saving}
      />
    </Dialog>
  )
}
