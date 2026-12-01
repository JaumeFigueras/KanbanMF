import { Box, Button, DialogActions, useMediaQuery } from '@mui/material'
import { alpha, useTheme } from '@mui/material/styles'
import type { Theme } from '@mui/material/styles'
import { FormatColorReset } from '@mui/icons-material'
import { useTranslation } from 'react-i18next'

interface Props {
  onReset: () => void
  onCancel: () => void
  onSave: () => void
  // While the colour is being saved, none of them can be pressed.
  saving: boolean
}

// The buttons of the board, list and card colour dialogs, on one line, each
// with a box around it: Reset to default (grey), Cancel (red) and Save
// (green). On a phone the three don't fit in words (Catalan, at 320 px), so
// Reset is a square with a crossed-out drop, its name saying what it does.
//
// Reset's border is the text's colour at half strength, as MUI draws Cancel's
// in red (its own grey outline would be the text's full colour).
const RESET_BORDER = { borderColor: (theme: Theme) => alpha(theme.palette.text.primary, 0.5) }

export default function ColorDialogActions({ onReset, onCancel, onSave, saving }: Props) {
  const { t } = useTranslation()
  const theme = useTheme()
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'))

  return (
    <DialogActions sx={{ px: 3, pb: 2, justifyContent: 'space-between' }}>
      {isPhone ? (
        <Button
          variant="outlined"
          color="inherit"
          onClick={onReset}
          disabled={saving}
          aria-label={t('boards.resetColorToDefault')}
          sx={{ ...RESET_BORDER, minWidth: 0, p: '5px' }}
        >
          <FormatColorReset />
        </Button>
      ) : (
        <Button variant="outlined" color="inherit" onClick={onReset} disabled={saving} sx={RESET_BORDER}>
          {t('boards.resetColorToDefault')}
        </Button>
      )}
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Button variant="outlined" color="error" onClick={onCancel} disabled={saving}>
          {t('common.cancel')}
        </Button>
        <Button variant="contained" color="success" onClick={onSave} disabled={saving}>
          {t('common.save')}
        </Button>
      </Box>
    </DialogActions>
  )
}
