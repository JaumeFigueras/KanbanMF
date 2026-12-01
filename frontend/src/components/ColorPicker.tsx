import { useState } from 'react'
import { Box, TextField } from '@mui/material'
import { useTranslation } from 'react-i18next'
import { PALETTE_COLUMNS } from '../utils/colorPalette'

const SHADE_COUNT = PALETTE_COLUMNS[0].shades.length
// At most; narrower where the dialog is (a phone), so that every column fits.
const SWATCH_SIZE = 36

// Row-major order (row 0 = lightest shade of every column, ...) so the flat
// list lines up with a CSS grid using PALETTE_COLUMNS.length columns and
// the browser's default row-first auto-placement.
const GRID_SWATCHES = Array.from({ length: SHADE_COUNT }, (_, row) =>
  PALETTE_COLUMNS.map((col) => ({ name: col.name, hex: col.shades[row] })),
).flat()

const HEX_RE = /^#[0-9A-Fa-f]{6}$/

interface Props {
  value: string
  onChange: (color: string) => void
}

// Shared by the board/list/card color dialogs. Renders our own fixed swatch
// table rather than delegating to the browser's native <input type="color">
// — that native picker looks completely different from browser to browser
// (a flat swatch grid in some, a full HSV wheel in others), which is what
// caused the picker to look inconsistent. The hex field next to the preview
// lets a user type any color the table doesn't cover.
export default function ColorPicker({ value, onChange }: Props) {
  const { t } = useTranslation()
  const [hexInput, setHexInput] = useState(value)

  function handleHexChange(raw: string) {
    // The field can't be emptied (clearing it leaves the #), so a colour
    // pasted with its own # lands after that one; spaces often come along
    // too. Both are dropped, and anything past six digits. (A maxlength
    // would make the browser cut the paste short instead.)
    const normalized = `#${raw.replace(/[#\s]/g, '').slice(0, 6)}`
    setHexInput(normalized)
    if (HEX_RE.test(normalized)) onChange(normalized)
  }

  function handleSwatchClick(hex: string) {
    setHexInput(hex)
    onChange(hex)
  }

  return (
    <Box sx={{ mt: 1 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
        <Box
          sx={{
            width: 40,
            height: 40,
            flexShrink: 0,
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 1,
            bgcolor: HEX_RE.test(hexInput) ? hexInput : value,
          }}
        />
        <TextField
          size="small"
          value={hexInput}
          onChange={(e) => handleHexChange(e.target.value)}
          error={!HEX_RE.test(hexInput)}
          slotProps={{
            htmlInput: { style: { textTransform: 'uppercase' }, 'aria-label': t('common.hexColor') },
          }}
          sx={{ width: 120 }}
        />
      </Box>

      <Box
        sx={{
          display: 'grid',
          // Equal columns of up to SWATCH_SIZE, shrinking to share the
          // width when it's less, the swatches staying square.
          gridTemplateColumns: `repeat(${PALETTE_COLUMNS.length}, minmax(0, ${SWATCH_SIZE}px))`,
          gap: 0.5,
        }}
      >
        {GRID_SWATCHES.map(({ name, hex }, i) => {
          const selected = value.toLowerCase() === hex.toLowerCase()
          return (
            <Box
              key={`${name}-${i}`}
              component="button"
              type="button"
              onClick={() => handleSwatchClick(hex)}
              aria-label={hex}
              aria-pressed={selected}
              title={`${name} ${hex}`}
              sx={{
                width: '100%',
                aspectRatio: '1',
                borderRadius: 0.5,
                bgcolor: hex,
                cursor: 'pointer',
                p: 0,
                border: '2px solid',
                borderColor: selected ? 'text.primary' : 'divider',
                boxShadow: selected ? 2 : 'none',
              }}
            />
          )
        })}
      </Box>
    </Box>
  )
}
