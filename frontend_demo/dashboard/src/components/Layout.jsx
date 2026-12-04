import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  AppBar, Box, Button, Divider, Drawer, List, ListItemButton, ListItemText, Stack, Toolbar, Typography, useMediaQuery,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import LogoutIcon from '@mui/icons-material/Logout';
import BrandMark from './BrandMark';
import { useAuth } from '../auth';
import { USE_MOCK, API_URL } from '../api';
import { brand, fonts } from '../theme';

const ROLE = { FACULTY: 'Faculty', APPROVER: 'Approver', ADMIN: 'Admin' };

const linkSx = {
  fontFamily: fonts.heading, fontWeight: 700, textTransform: 'uppercase', fontSize: 16, letterSpacing: '0.02em',
  color: brand.gold, textDecoration: 'none', px: 1, py: 0.5, borderBottom: '3px solid transparent', whiteSpace: 'nowrap',
  '&:hover': { color: '#fff' },
  '&.active': { color: '#fff', borderBottomColor: brand.gold },
  '&:focus-visible': { outline: `2px solid ${brand.gold}`, outlineOffset: 2 },
};

export default function Layout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const wide = useMediaQuery('(min-width:1400px)');
  const [open, setOpen] = useState(false);

  const items = [
    ...(user.role === 'FACULTY' ? [
      { to: '/requests', label: 'Home', end: true },
      { to: '/requests/new', label: 'New request' },
    ] : user.role === 'ADMIN' ? [
      { to: '/admin', label: 'Admin' },
      { to: '/reports', label: 'Reports' },
    ] : [
      { to: '/approvals', label: 'Reviews' },
      { to: '/requests', label: 'Requests', end: true },
      { to: '/reports', label: 'Reports' },
    ]),
    ...(user.role === 'ADMIN' ? [] : [{ to: '/calendar', label: 'Calendar' }]),
    { to: '/kb', label: 'Knowledge' },
    { to: '/advisor', label: 'Advisor' },
    { to: '/tech', label: 'How it works' },
  ];

  const out = () => { signOut(); navigate('/login'); };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <AppBar position="sticky" sx={{ bgcolor: brand.maroon, top: 0 }}>
        <Toolbar sx={{ minHeight: { xs: 64, sm: 84 }, gap: 2, px: { xs: 2, md: 4 } }}>
          <Box component={NavLink} to="/" sx={{ display: 'flex', textDecoration: 'none', minWidth: 0 }} aria-label="Home">
            <BrandMark />
          </Box>
          <Box sx={{ flex: 1 }} />
          {wide ? (
            <Stack direction="row" spacing={0.5} alignItems="center" component="nav" aria-label="Main">
              {items.map((it) => <Box key={it.to} component={NavLink} to={it.to} end={it.end} sx={linkSx}>{it.label}</Box>)}
              <Button onClick={out} startIcon={<LogoutIcon />} sx={{ ml: 1, bgcolor: brand.maroonDark, color: '#fff', fontSize: 15, borderRadius: 0, px: 2, py: 0.75, whiteSpace: 'nowrap', flexShrink: 0, '&:hover': { bgcolor: '#55001A' } }}>
                Sign out
              </Button>
            </Stack>
          ) : (
            <Button onClick={() => setOpen(true)} startIcon={<MenuIcon />} aria-label="Open menu" sx={{ bgcolor: brand.maroonDark, color: brand.gold, fontSize: 18, borderRadius: 0, px: 2, '&:hover': { bgcolor: '#55001A' } }}>
              Menu
            </Button>
          )}
        </Toolbar>
      </AppBar>

      <Drawer anchor="right" open={!wide && open} onClose={() => setOpen(false)} PaperProps={{ sx: { width: 300, bgcolor: brand.maroon, color: '#fff', border: 0 } }}>
        <Box sx={{ p: 2.5 }}>
          <Typography sx={{ fontFamily: fonts.heading, color: brand.gold, textTransform: 'uppercase', fontWeight: 700 }}>{user.name}</Typography>
          <Typography fontSize={13} sx={{ opacity: 0.85 }}>{user.email} · {ROLE[user.role]}</Typography>
        </Box>
        <Divider sx={{ borderColor: 'rgba(255,255,255,.2)' }} />
        <List>
          {items.map((it) => (
            <ListItemButton key={it.to} component={NavLink} to={it.to} end={it.end} onClick={() => setOpen(false)} sx={{ '&.active': { bgcolor: brand.maroonDark } }}>
              <ListItemText primary={it.label} primaryTypographyProps={{ fontFamily: fonts.heading, fontWeight: 700, textTransform: 'uppercase', fontSize: 20, color: brand.gold }} />
            </ListItemButton>
          ))}
          <ListItemButton onClick={out}>
            <ListItemText primary="Sign out" primaryTypographyProps={{ fontFamily: fonts.heading, fontWeight: 700, textTransform: 'uppercase', fontSize: 20, color: '#fff' }} />
          </ListItemButton>
        </List>
      </Drawer>

      {wide && (
        <Box sx={{ bgcolor: brand.band, borderBottom: `1px solid ${brand.line}` }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ maxWidth: 1280, mx: 'auto', px: 4, py: 0.75 }}>
            <Typography fontSize={13} color="text.secondary">
              Signed in as <b>{user.name}</b> · {user.email} · {ROLE[user.role]}
            </Typography>
            <Typography sx={{ fontFamily: fonts.mono, fontSize: 12, color: 'text.secondary' }}>
              {USE_MOCK ? 'Sample data mode' : `Live API · ${API_URL}`}
            </Typography>
          </Stack>
        </Box>
      )}

      <Box component="main" sx={{ flex: 1, width: '100%', maxWidth: 1280, mx: 'auto', px: { xs: 2, md: 4 }, py: { xs: 3, md: 4 } }}>
        <Outlet />
      </Box>

      <Box component="footer" sx={{ bgcolor: brand.footer, color: '#fff' }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" sx={{ maxWidth: 1280, mx: 'auto', px: { xs: 2, md: 4 }, py: 3 }}>
          <Box>
            <Typography sx={{ fontFamily: fonts.heading, fontWeight: 700, textTransform: 'uppercase', color: brand.gold }}>CIS Content Studio</Typography>
            <Typography fontSize={13} sx={{ opacity: 0.8 }}>Computer &amp; Information Science · Gannon University · Erie, Pennsylvania</Typography>
          </Box>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
            <Typography fontSize={12} sx={{ opacity: 0.7, fontFamily: fonts.heading, textTransform: 'uppercase', fontWeight: 700 }}>Built with</Typography>
            {['React + Vite', 'Material UI', 'Spring Boot', 'PostgreSQL', 'Claude API'].map((t) => (
              <Typography key={t} sx={{ fontFamily: fonts.mono, fontSize: 11.5, border: '1px solid rgba(255,255,255,.3)', borderRadius: 1, px: 0.75, py: 0.1 }}>{t}</Typography>
            ))}
          </Stack>
        </Stack>
      </Box>
    </Box>
  );
}
