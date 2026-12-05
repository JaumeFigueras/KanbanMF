import { useState } from 'react'
import {
  Alert,
  Dialog,
  DialogContent,
  DialogTitle,
} from '@mui/material'
import { FormatColorReset } from '@mui/icons-material'
import { useTranslation } from 'react-i18next'
import type { BoardListRead } from '../types/board'
import { apiFetch } from '../api/client'
import { DEFAULT_COLOR } from './ChangeBoardColorDialog'
import ColorPicker from './ColorPicker'
import ResetDialogActions from './ResetDialogActions'

interface Props {
  open: boolean
  onClose: () => void
  list: BoardListRead | null
  currentColor: string | null
  onSaved: (color: string | null) => void
}

export default function ChangeListColorDialog({ open, onClose, list, currentColor, onSaved }: Props) {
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
    if (!list) return
    setSaving(true)
    setError(null)
    try {
      const r = await apiFetch(
        `/api/v1/boards/${list.board_id}/lists/${list.id}/color`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ color }),
        },
      )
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
    if (!list) return
    setSaving(true)
    setError(null)
    try {
      const r = await apiFetch(
        `/api/v1/boards/${list.board_id}/lists/${list.id}/color`,
        { method: 'DELETE' },
      )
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
      <DialogTitle>{t('board.changeListColor')}</DialogTitle>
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
