import { useState } from 'react'
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { Visibility, VisibilityOff } from '@mui/icons-material'
import { useTranslation } from 'react-i18next'
import { apiFetch } from '../api/client'
import { passwordProblem } from '../utils/password'

interface Props {
  open: boolean
  onClose: () => void
}

export default function ChangePasswordDialog({ open, onClose }: Props) {
  const { t } = useTranslation()
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showOld, setShowOld] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Reset the form each time the dialog opens. Done while rendering rather
  // than in an effect, so the first frame already shows the fresh values.
  const [wasOpen, setWasOpen] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setOldPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setShowOld(false)
      setShowNew(false)
      setShowConfirm(false)
      setError(null)
    }
  }

  function validate(): string | null {
    if (!oldPassword) return t('boards.oldPasswordRequired')
    if (!newPassword) return t('boards.newPasswordRequired')
    if (!confirmPassword) return t('boards.confirmPasswordRequired')
    const problem = passwordProblem(newPassword)
    if (problem) return t(problem)
    if (newPassword !== confirmPassword) return t('signUp.passwordMismatch')
    return null
  }

  async function handleSave() {
    const validationError = validate()
    if (validationError) { setError(validationError); return }

    setSaving(true)
    setError(null)
    try {
      const r = await apiFetch('/api/v1/users/me/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
      })
      if (r.status === 429) {
        setError(t('common.tooManyAttempts'))
        return
      }
      if (r.status === 400) {
        const body = await r.json()
        if (body.detail === 'Current password is incorrect') {
          setError(t('boards.wrongOldPassword'))
        } else {
          setError(t('common.saveError'))
        }
        return
      }
      if (!r.ok) throw new Error()
      onClose()
    } catch {
      setError(t('common.saveError'))
    } finally {
      setSaving(false)
    }
  }

  // Each field's eye button, named after the field it shows or hides.
  function visibilityAdornment(visible: boolean, toggle: () => void, showLabel: string, hideLabel: string) {
    return (
      <InputAdornment position="end">
        <IconButton onClick={toggle} edge="end" aria-label={visible ? hideLabel : showLabel}>
          {visible ? <VisibilityOff /> : <Visibility />}
        </IconButton>
      </InputAdornment>
    )
  }
  const oldEye = visibilityAdornment(
    showOld, () => setShowOld((v) => !v), t('common.showCurrentPassword'), t('common.hideCurrentPassword'),
  )
  const newEye = visibilityAdornment(
    showNew, () => setShowNew((v) => !v), t('common.showNewPassword'), t('common.hideNewPassword'),
  )
  const confirmEye = visibilityAdornment(
    showConfirm, () => setShowConfirm((v) => !v), t('common.showRepeatedPassword'), t('common.hideRepeatedPassword'),
  )

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{t('boards.changePassword')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            label={t('boards.oldPassword')}
            type={showOld ? 'text' : 'password'}
            value={oldPassword}
            onChange={(e) => setOldPassword(e.target.value)}
            slotProps={{ input: { endAdornment: oldEye } }}
            fullWidth
            autoFocus
          />
          <TextField
            label={t('boards.newPassword')}
            type={showNew ? 'text' : 'password'}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            slotProps={{ input: { endAdornment: newEye } }}
            fullWidth
          />
          <TextField
            label={t('signUp.confirmPassword')}
            type={showConfirm ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            slotProps={{ input: { endAdornment: confirmEye } }}
            fullWidth
          />
          <Typography variant="body2" color="text.secondary">
            {t('boards.changePasswordSignsOut')}
          </Typography>
        </Stack>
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
