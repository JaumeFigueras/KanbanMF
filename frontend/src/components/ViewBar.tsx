import type { ReactElement } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { AppBar, Box, Button, IconButton, Toolbar, Typography, useMediaQuery } from '@mui/material'
import { alpha, useTheme } from '@mui/material/styles'
import { ArrowBack } from '@mui/icons-material'

interface Props {
  backLabel: string
  // Back leads to another page (a link, so it can open in a new tab) or,
  // without backTo, closes a view drawn over the page (a button).
  backTo?: string
  onBack?: () => void
  // Drawn in the bar's orange, before the title.
  icon: ReactElement
  title: string
  // Under the title, smaller: whose it is.
  subtitle?: string
}

// The bar under the top bar of a view you go back from (a board's archive,
// the overdue tasks): back first, where apps put it, then an icon and the
// view's name. It has the board bar's look (a colour at 15% behind it, a
// line of it under it) in orange, laid over the page's own background, as
// the page scrolls under the bar. On a phone back is only an arrow.
export default function ViewBar({ backLabel, backTo, onBack, icon, title, subtitle }: Props) {
  const theme = useTheme()
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'))
  const tint = alpha(theme.palette.warning.main, 0.15)
  const back = backTo === undefined ? { onClick: onBack } : { component: RouterLink, to: backTo }

  return (
    <AppBar
      position="fixed"
      color="default"
      elevation={1}
      sx={{
        top: { xs: '56px', sm: '64px' },
        bgcolor: 'background.default',
        backgroundImage: `linear-gradient(${tint}, ${tint})`,
        borderBottom: 1,
        borderColor: 'warning.main',
      }}
    >
      <Toolbar>
        {isPhone ? (
          <IconButton {...back} edge="start" color="inherit" aria-label={backLabel} sx={{ mr: 1 }}>
            <ArrowBack />
          </IconButton>
        ) : (
          <Button
            {...back}
            variant="outlined"
            color="inherit"
            size="small"
            startIcon={<ArrowBack />}
            sx={{ mr: 2, flexShrink: 0 }}
          >
            {backLabel}
          </Button>
        )}
        <Box sx={{ display: 'flex', color: 'warning.main', mr: 1.5 }}>{icon}</Box>
        {/* Each line cut short, never wrapped. */}
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.3 }} noWrap>
            {title}
          </Typography>
          {subtitle !== undefined && (
            <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.3 }} noWrap>
              {subtitle}
            </Typography>
          )}
        </Box>
      </Toolbar>
    </AppBar>
  )
}
