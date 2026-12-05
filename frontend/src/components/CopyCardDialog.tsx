import { useEffect, useId, useState } from 'react'
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material'
import { useTranslation } from 'react-i18next'
import type { BoardListRead, BoardRead, BoardsResponse, CardRead } from '../types/board'
import { apiFetch } from '../api/client'

interface Props {
  open: boolean
  onClose: () => void
  boardId: string
  listId: string
  cardId: string
  // The source card's current title — prefilled into the name field so
  // copying doesn't force retyping it; the user can still edit or clear it.
  // CardDialog reuses this dialog to extract a checklist item into its own
  // card, and passes the item's text here instead.
  cardName: string
  // Reports the target list, the newly created card, and the color it was
  // copied with (see cards.py's copy_card) so the caller can render it with
  // its final color right away — same shape as CardDialog's onCreated.
  onCopied: (targetListId: string, card: CardRead, color: string | null) => void
  // Overrides the dialog heading. Defaults to "Copy Card"; the checklist-item
  // extraction reuses the dialog under its own title.
  title?: string
  // Passed through to the copy endpoint. Both default to true, so a plain
  // copy is a full copy; extracting a checklist item clears both — it wants
  // the card's labels, dates, people and color but an empty description and
  // no checklists. See cards.py's copy_card.
  includeDescription?: boolean
  includeChecklists?: boolean
}

export default function CopyCardDialog({
  open,
  onClose,
  boardId,
  listId,
  cardId,
  cardName,
  onCopied,
  title,
  includeDescription = true,
  includeChecklists = true,
}: Props) {
  const { t } = useTranslation()
  // Each select is named by its label only when the two are linked by id.
  const boardLabelId = useId()
  const listLabelId = useId()
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState(false)
  const [boards, setBoards] = useState<BoardRead[]>([])
  const [targetBoardId, setTargetBoardId] = useState(boardId)
  const [lists, setLists] = useState<BoardListRead[]>([])
  const [targetListId, setTargetListId] = useState(listId)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Reset the form each time the dialog opens. Done while rendering rather
  // than in an effect, so the first frame already shows the fresh values.
  const [wasOpen, setWasOpen] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setName(cardName)
      setNameError(false)
      setTargetBoardId(boardId)
      setError(null)
    }
  }

  useEffect(() => {
    if (!open) return
    apiFetch('/api/v1/boards')
      .then(r => r.ok ? r.json() as Promise<BoardsResponse> : Promise.reject())
      .then(data => setBoards([...data.owned, ...data.shared]))
      .catch(() => setError(t('board.copyCardLoadError')))
  }, [open, t])

  useEffect(() => {
    if (!open || !targetBoardId) return
    apiFetch(`/api/v1/boards/${targetBoardId}/lists`)
      .then(r => r.ok ? r.json() as Promise<BoardListRead[]> : Promise.reject())
      .then(data => {
        setLists(data)
        // Keep the current list selected when it's still on this board (the
        // common case — the target board defaults to the source board);
        // otherwise fall back to that board's first list.
        setTargetListId(prev =>
          data.some(l => l.id === prev) ? prev : (data[0]?.id ?? ''))
      })
      .catch(() => setError(t('board.copyCardLoadError')))
  }, [open, targetBoardId, t])

  function handleBoardChange(nextBoardId: string) {
    setTargetBoardId(nextBoardId)
    // Reset to the source list only when switching back to the source
    // board; otherwise the list effect above picks a default once its
    // lists load.
    setTargetListId(nextBoardId === boardId ? listId : '')
  }

  async function handleSave() {
    const trimmed = name.trim()
    if (!trimmed) {
      setNameError(true)
      return
    }
    if (!targetListId) {
      setError(t('board.noListsOnBoard'))
      return
    }

    setSaving(true)
    setError(null)
    try {
      const r = await apiFetch(
        `/api/v1/boards/${boardId}/lists/${listId}/cards/${cardId}/copy`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: trimmed,
            target_board_id: targetBoardId,
            target_list_id: targetListId,
            include_description: includeDescription,
            include_checklists: includeChecklists,
          }),
        },
      )
      if (!r.ok) throw new Error()
      const copied: CardRead = await r.json()

      // Fetched before onCopied fires (not after) so the caller can render
      // the copy with its final color immediately — the color endpoint is
      // per-user/per-card, not part of CardRead, and copy_card already
      // propagated the source card's color server-side.
      const colorRes = await apiFetch(
        `/api/v1/boards/${targetBoardId}/lists/${targetListId}/cards/${copied.id}/color`,
      )
      const colorData = colorRes.ok ? await colorRes.json() as { color: string | null } : null

      onCopied(targetListId, copied, colorData?.color ?? null)
      onClose()
    } catch {
      setError(t('common.saveError'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{title ?? t('board.copyCard')}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <TextField
          slotProps={{ htmlInput: { maxLength: 255 } }}
          label={t('board.cardName')}
          placeholder={t('board.copyCardNamePlaceholder')}
          value={name}
          onChange={(e) => { setName(e.target.value); setNameError(false) }}
          onKeyDown={(e) => { if (e.key === 'Enter') handleSave() }}
          error={nameError}
          helperText={nameError ? t('board.cardNameRequired') : undefined}
          fullWidth
          required
          autoFocus
          disabled={saving}
          sx={{ mt: 1 }}
        />

        <FormControl fullWidth size="small" sx={{ mt: 2 }}>
          <InputLabel id={boardLabelId}>{t('board.targetBoard')}</InputLabel>
          <Select
            labelId={boardLabelId}
            label={t('board.targetBoard')}
            value={targetBoardId}
            onChange={(e) => handleBoardChange(e.target.value)}
            disabled={saving}
          >
            {boards.map(b => (
              <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>
            ))}
          </Select>
        </FormControl>

        <FormControl fullWidth size="small" sx={{ mt: 2 }} disabled={saving || lists.length === 0}>
          <InputLabel id={listLabelId}>{t('board.targetList')}</InputLabel>
          <Select
            labelId={listLabelId}
            label={t('board.targetList')}
            value={targetListId}
            onChange={(e) => setTargetListId(e.target.value)}
          >
            {lists.map(l => (
              <MenuItem key={l.id} value={l.id}>{l.name}</MenuItem>
            ))}
          </Select>
        </FormControl>
        {lists.length === 0 && (
          <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
            {t('board.noListsOnBoard')}
          </Typography>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} color="error" variant="outlined" disabled={saving}>
          {t('common.cancel')}
        </Button>
        <Button onClick={handleSave} color="success" variant="contained" disabled={saving}>
          {t('common.save')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
