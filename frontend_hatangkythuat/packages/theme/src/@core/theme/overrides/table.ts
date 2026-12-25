// MUI Imports
import type { Theme } from '@mui/material/styles'

// Fix: MUI stickyHeader TableCells default to transparent background,
// which causes header text to be invisible in dark mode.
// Also fix TableRow with bgcolor='grey.50' which is too light in dark mode -
// We use CSS to ensure TableHead rows and cells always have correct background.
const table = (): Theme['components'] => {
  return {
    MuiTableCell: {
      styleOverrides: {
        stickyHeader: ({ theme }) => ({
          backgroundColor: theme.palette.background.paper,
          color: theme.palette.text.primary,
        }),
        head: ({ theme }) => ({
          color: theme.palette.text.primary,
          // Override any explicit background set on parent TableRow (e.g. grey.50)
          // by using a higher-specificity rule that still respects theme
          '.MuiTableHead-root &': {
            backgroundColor: theme.palette.background.paper,
          },
        }),
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: ({ theme }) => ({
          // Override TableHead rows that use grey.50 - make them theme-aware
          '.MuiTableHead-root &': {
            backgroundColor: `${theme.palette.background.paper} !important`,
          },
        }),
      },
    },
  }
}

export default table
