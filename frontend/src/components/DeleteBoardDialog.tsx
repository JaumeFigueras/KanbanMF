import { useState } from 'react'
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material'
import { useTranslation } from 'react-i18next'
import type { BoardRead } from '../types/board'
import { apiFetch } from '../api/client'

interface Props {
  open: boolean
  onClose: () => void
  board: BoardRead | null
  onDeleted: (boardId: string) => void
}

export default function DeleteBoardDialog({ open, onClose, board, onDeleted }: Props) {
  const { t } = useTranslation()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleConfirm() {
    if (!board) return
    setSaving(true)
    setError(null)
    try {
      const r = await apiFetch(`/api/v1/boards/${board.id}`, {
        method: 'DELETE',
      })
      if (!r.ok) throw new Error()
      onDeleted(board.id)
      onClose()
    } catch {
      setError(t('common.saveError'))
    } finally {
      setSaving(false)
    }
  }

  function handleClose() {
    if (!saving) {
      setError(null)
      onClose()
    }
  }

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ color: 'error.main' }}>{t(board?.is_template ? 'boards.deleteTemplate' : 'boards.deleteBoard')}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <DialogContentText>
          {t('boards.deleteBoardConfirmMessage', { name: board?.name ?? '' })}
        </DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} variant="outlined" disabled={saving}>
          {t('common.cancel')}
        </Button>
        <Button onClick={handleConfirm} color="error" variant="contained" disabled={saving}>
          {t('boards.delete')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
