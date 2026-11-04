import { createTheme } from '@mui/material/styles';

// Matched to gannon.edu (Nov 2026):
// header maroon rgb(151,0,46) #97002E, gold nav links #FBAF3F, dark footer #333333,
// warm light-gray section bands, Univers 67 (bold condensed, uppercase) for headings and nav
// -> Roboto Condensed 700 on the web, system sans for body text.
export const brand = {
  maroon: '#97002E',
  maroonDark: '#6E0021',
  maroonTint: '#F6E6EB',
  gold: '#FBAF3F',
  goldDark: '#C9861C',
  ink: '#212529',
  muted: '#5F6368',
  line: '#DDD8D3',
  band: '#F1EEEA',
  page: '#F7F5F2',
  footer: '#333333',
  white: '#FFFFFF',
};

export const fonts = {
  heading: '"Roboto Condensed", "Univers LT Std", "Arial Narrow", Arial, sans-serif',
  body: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  mono: '"IBM Plex Mono", ui-monospace, Menlo, monospace',
};

const heading = { fontFamily: fonts.heading, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.01em' };

const theme = createTheme({
  palette: {
    primary: { main: brand.maroon, dark: brand.maroonDark, contrastText: '#fff' },
    secondary: { main: brand.gold, dark: brand.goldDark, contrastText: brand.ink },
    success: { main: '#2E7D4F' },
    warning: { main: '#B26A00' },
    error: { main: '#C62828' },
    background: { default: brand.page, paper: brand.white },
    text: { primary: brand.ink, secondary: brand.muted },
    divider: brand.line,
  },
  shape: { borderRadius: 4 },
  typography: {
    fontFamily: fonts.body,
    fontSize: 14,
    h1: heading, h2: heading, h3: heading,
    h4: { ...heading, fontWeight: 400, fontSize: '2.2rem' },
    h5: heading,
    h6: { ...heading, fontSize: '1.05rem' },
    overline: { fontFamily: fonts.heading, fontWeight: 700, letterSpacing: '0.06em', fontSize: '0.8rem' },
    button: { fontFamily: fonts.heading, fontWeight: 700, letterSpacing: '0.02em', fontSize: '0.95rem' },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 6, paddingInline: 18 },
        outlined: { borderWidth: 2, '&:hover': { borderWidth: 2 } },
        outlinedInherit: { borderColor: brand.ink, color: brand.ink },
      },
    },
    MuiPaper: { defaultProps: { elevation: 0 }, styleOverrides: { root: { border: `1px solid ${brand.line}`, borderRadius: 4 } } },
    MuiAppBar: { styleOverrides: { root: { border: 0, borderRadius: 0 } } },
    MuiDrawer: { styleOverrides: { paper: { borderRadius: 0 } } },
    MuiChip: { styleOverrides: { root: { fontWeight: 700, borderRadius: 4 } } },
    MuiTab: { styleOverrides: { root: { fontFamily: fonts.heading, fontWeight: 700, fontSize: '0.95rem' } } },
    MuiTableCell: { styleOverrides: { head: { fontFamily: fonts.heading, fontWeight: 700, textTransform: 'uppercase', fontSize: 12.5, letterSpacing: '0.04em', color: brand.muted } } },
  },
});

export default theme;
