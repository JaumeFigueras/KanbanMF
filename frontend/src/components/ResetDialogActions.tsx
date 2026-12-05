import type { ReactElement } from 'react'
import { Box, Button, DialogActions, useMediaQuery } from '@mui/material'
import { alpha, useTheme } from '@mui/material/styles'
import type { Theme } from '@mui/material/styles'
import { useTranslation } from 'react-i18next'

interface Props {
  // The button at the left, which puts back the default (a colour's, your
  // initials for an avatar): its name, the icon it is on a phone, and what
  // it does. Left out, there are only Cancel and Save, at the right.
  reset?: { label: string; icon: ReactElement; onClick: () => void }
  onCancel: () => void
  onSave: () => void
  // While the choice is being saved, none of them can be pressed.
  saving: boolean
  // Save also waits for something to save (the avatar dialog's image).
  saveDisabled?: boolean
}

// The buttons of a dialog where you pick something — the board, list and
// card colour dialogs, the avatar dialog — on one line, each with a box
// around it: the reset (grey) at the left, Cancel (red) and Save (green) at
// the right. On a phone the three don't fit in words (Catalan, at 320 px),
// so the reset is a square with its icon, its name saying what it does.
//
// The reset's border is the text's colour at half strength, as MUI draws
// Cancel's in red (its own grey outline would be the text's full colour).
const RESET_BORDER = { borderColor: (theme: Theme) => alpha(theme.palette.text.primary, 0.5) }

export default function ResetDialogActions({ reset, onCancel, onSave, saving, saveDisabled = false }: Props) {
  const { t } = useTranslation()
  const theme = useTheme()
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'))

  return (
    <DialogActions sx={{ px: 3, pb: 2, justifyContent: reset ? 'space-between' : 'flex-end' }}>
      {reset && (isPhone ? (
        <Button
          variant="outlined"
          color="inherit"
          onClick={reset.onClick}
          disabled={saving}
          aria-label={reset.label}
          sx={{ ...RESET_BORDER, minWidth: 0, p: '5px' }}
        >
          {reset.icon}
        </Button>
      ) : (
        <Button variant="outlined" color="inherit" onClick={reset.onClick} disabled={saving} sx={RESET_BORDER}>
          {reset.label}
        </Button>
      ))}
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Button variant="outlined" color="error" onClick={onCancel} disabled={saving}>
          {t('common.cancel')}
        </Button>
        <Button variant="contained" color="success" onClick={onSave} disabled={saving || saveDisabled}>
          {t('common.save')}
        </Button>
      </Box>
    </DialogActions>
  )
}
