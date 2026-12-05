import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, Paper, Stack, TextField, Typography } from '@mui/material';
import TemplateRenderer from '../template/TemplateRenderer';
import useAssetUrls from '../template/useAssetUrls';
import { api } from '../../api';
import { ratio } from '../../lib-template';
import { brand, fonts } from '../../theme';
import { previewDoc } from './preview';

const COLORS = [
  ['primary', 'Primary (crimson)'], ['accent', 'Accent (gold)'], ['ink', 'Dark (charcoal)'], ['paper', 'Paper (off-white)'],
  ['onPrimary', 'Text on primary'], ['onPrimaryMuted', 'Muted text on primary'], ['onDark', 'Text on dark'], ['onDarkMuted', 'Muted text on dark'], ['inkMuted', 'Muted text on paper'],
];
// The pairs every layout relies on (the server refuses a kit that fails any of them).
const PAIRS = [
  ['onPrimary', 'primary', 'White text on primary'], ['accent', 'primary', 'Accent labels on primary'], ['primary', 'paper', 'Primary headline on paper'],
  ['ink', 'paper', 'Body text on paper'], ['onDark', 'ink', 'White text on dark'], ['accent', 'ink', 'Accent text on dark'],
  ['onPrimaryMuted', 'primary', 'Muted text on primary'], ['inkMuted', 'paper', 'Muted text on paper'],
];
const valid = (hex) => /^#[0-9a-f]{6}$/i.test(hex || '');

/** Admin: the department's brand kit. Colors and the department name feed every generated design; saved posts keep their own copy. */
export default function BrandKitForm({ onError }) {
  const [kit, setKit] = useState(null);
  const [colors, setColors] = useState({});
  const [name, setName] = useState('');
  const [options, setOptions] = useState(null);
  const [layouts, setLayouts] = useState([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const logoRef = useRef(null);
  const [logoVariant, setLogoVariant] = useState('onDark');

  const load = (k) => { setKit(k); setColors(k.tokens.colors); setName(k.tokens.departmentName || ''); };
  useEffect(() => {
    api.getBrandKit().then(load).catch((e) => onError(e.message));
    api.templateOptions().then(setOptions).catch(() => {});
    api.listLayouts().then(setLayouts).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tokens = useMemo(() => (kit ? { ...kit.tokens, colors: Object.fromEntries(Object.entries(colors).map(([k, v]) => [k, valid(v) ? v : kit.tokens.colors[k]])), departmentName: name } : null), [kit, colors, name]);
  const logoIds = Object.values(kit?.tokens.logos || {}).filter((r) => String(r).startsWith('asset:')).map((r) => Number(String(r).slice(6)));
  const urls = useAssetUrls(logoIds);
  const samples = useMemo(() => {
    if (!options || !tokens) return [];
    const pick = (fam, n) => layouts.find((l) => l.formatCode === 'instagram_square' && l.family === fam && l.photoCount === n);
    return [pick('A-editorial', 0), pick('B-fullbleed', 0), pick('C-typeled', 0)].filter(Boolean).map((l) => previewDoc(l, options, tokens));
  }, [options, layouts, tokens]);

  if (!kit) return <Typography color="text.secondary">Loading the brand kit…</Typography>;
  const checks = PAIRS.map(([f, b, label]) => {
    const r = valid(colors[f]) && valid(colors[b]) ? ratio(colors[f], colors[b]) : 0;
    return { label, r, ok: r >= 4.5 };
  });
  const allOk = checks.every((c) => c.ok) && Object.values(colors).every(valid) && name.trim().length > 0;

  const save = async () => {
    setBusy(true); setMsg(''); onError('');
    try { load(await api.saveBrandKit({ colors, departmentName: name })); setMsg('Brand kit saved. New designs use it right away; saved posts keep their own colors.'); }
    catch (e) { onError(e.message); } finally { setBusy(false); }
  };
  const uploadLogo = async (file) => {
    setBusy(true); onError('');
    try { load(await api.uploadLogo(logoVariant, file)); setMsg('Logo updated.'); } catch (e) { onError(e.message); } finally { setBusy(false); }
  };

  return (
    <Stack spacing={3}>
      <Typography color="text.secondary" fontSize={14}>
        The brand kit is what keeps every generated graphic on brand: layouts only name colors (primary, accent, ink…), and the kit says what they are. Each pair below must pass WCAG AA (4.5:1) before the kit can be saved.
        {kit.inherited ? ' This department uses the global Gannon kit until you save its own.' : ''}
      </Typography>
      {msg && <Alert severity="success" onClose={() => setMsg('')}>{msg}</Alert>}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0,1fr) minmax(0,1fr)' }, gap: 3, alignItems: 'start' }}>
        <Paper sx={{ p: 2.5 }}>
          <Typography variant="h6" sx={{ mb: 2 }}>Colors</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
            {COLORS.map(([k, label]) => (
              <Stack key={k} direction="row" spacing={1} alignItems="center">
                <Box component="input" type="color" aria-label={`${label} color picker`} value={valid(colors[k]) ? colors[k] : '#000000'} onChange={(e) => setColors({ ...colors, [k]: e.target.value.toUpperCase() })}
                  sx={{ width: 40, height: 40, p: 0, border: `1px solid ${brand.line}`, borderRadius: 1, bgcolor: 'transparent', cursor: 'pointer' }} />
                <TextField id={`color-${k}`} size="small" label={label} value={colors[k] || ''} onChange={(e) => setColors({ ...colors, [k]: e.target.value.trim() })} error={!valid(colors[k])} fullWidth />
              </Stack>
            ))}
          </Box>
          <TextField id="dept-name" label="Department name on graphics" value={name} onChange={(e) => setName(e.target.value.slice(0, 60))} fullWidth sx={{ mt: 2.5 }} helperText={`${name.length} / 60`} />
          <Typography variant="h6" sx={{ mt: 2.5, mb: 1 }}>Contrast (WCAG AA)</Typography>
          <Stack spacing={0.75}>
            {checks.map((c) => (
              <Stack key={c.label} direction="row" spacing={1} alignItems="center">
                <Chip size="small" label={c.ok ? 'Pass' : 'Fail'} color={c.ok ? 'success' : 'error'} variant="outlined" sx={{ minWidth: 56 }} />
                <Typography fontSize={14} sx={{ flex: 1 }}>{c.label}</Typography>
                <Typography fontSize={13} sx={{ fontFamily: fonts.mono }}>{c.r.toFixed(1)}:1</Typography>
              </Stack>
            ))}
          </Stack>
          <Typography variant="h6" sx={{ mt: 2.5, mb: 1 }}>Logo</Typography>
          <Typography fontSize={13} color="text.secondary" sx={{ mb: 1 }}>The logo is locked on every design. Upload a PNG with a transparent background.</Typography>
          <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
            {['onDark', 'onLight'].map((v) => {
              const ref = kit.tokens.logos?.[v] || '';
              const custom = ref.startsWith('asset:') ? urls[Number(ref.slice(6))] : null;
              return (
                <Stack key={v} spacing={0.5} alignItems="flex-start">
                  <Box sx={{ px: 1.5, py: 1, bgcolor: v === 'onDark' ? brand.maroon : brand.page, border: `1px solid ${brand.line}`, borderRadius: 1, minWidth: 140, minHeight: 44, display: 'grid', placeItems: 'center' }}>
                    {custom ? <img src={custom} alt="" style={{ height: 32 }} /> : <Typography fontSize={12} color={v === 'onDark' ? '#fff' : 'text.secondary'}>{v === 'onDark' ? 'Gannon lockup (built in)' : 'GU mark (built in)'}</Typography>}
                  </Box>
                  <Button size="small" disabled={busy} onClick={() => { setLogoVariant(v); logoRef.current?.click(); }}>Replace {v === 'onDark' ? 'dark-background' : 'light-background'} logo</Button>
                </Stack>
              );
            })}
          </Stack>
          <input ref={logoRef} type="file" hidden accept="image/png" onChange={(e) => { if (e.target.files[0]) uploadLogo(e.target.files[0]); e.target.value = ''; }} />
          <Stack direction="row" spacing={1.5} sx={{ mt: 3 }} alignItems="center">
            <Button variant="contained" disabled={!allOk || busy} onClick={save}>{busy ? 'Saving…' : 'Save brand kit'}</Button>
            <Button color="inherit" disabled={busy} onClick={() => load(kit)}>Undo changes</Button>
            {!allOk && <Typography fontSize={13} color="error.main">Fix the failing pairs first.</Typography>}
          </Stack>
        </Paper>
        <Paper sx={{ p: 2.5 }}>
          <Typography variant="h6" sx={{ mb: 1.5 }}>Live preview</Typography>
          <Typography fontSize={13} color="text.secondary" sx={{ mb: 2 }}>Sample Event posts in the three layout families, using the colors on the left.</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 1.5 }}>
            {samples.map((d) => <TemplateRenderer key={d.layoutId} doc={d} width={200} photoSrc={(id) => urls[id]} label={`${d.family} preview`} />)}
          </Box>
        </Paper>
      </Box>
    </Stack>
  );
}
