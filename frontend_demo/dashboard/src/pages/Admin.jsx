import { useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, MenuItem, Paper, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Typography } from '@mui/material';
import PageHeader from '../components/PageHeader';
import TemplateCanvas, { LAYOUTS, TemplateThumb, withDefaults } from '../components/TemplateCanvas';
import { api } from '../api';
import BrandKitForm from '../components/admin/BrandKitForm';
import LayoutManager from '../components/admin/LayoutManager';

const CHANNELS = [
  { v: 'website', label: 'Website', w: 1200, h: 630 },
  { v: 'instagram', label: 'Instagram', w: 1080, h: 1080 },
  { v: 'linkedin', label: 'LinkedIn', w: 1200, h: 627 },
  { v: 'newsletter', label: 'Newsletter', w: 600, h: 200 },
];

const blankForm = (channel = 'website') => {
  const c = CHANNELS.find((x) => x.v === channel);
  const d = withDefaults({ width: c.w, height: c.h });
  return { id: null, name: '', channel, width: c.w, height: c.h, layout: d.layout, bgColor: d.bgColor, accentColor: d.accentColor, textColor: d.textColor, footerText: d.footerText, photoShape: d.photoShape };
};
const fromTemplate = (t) => ({ id: t.id, name: t.name, channel: t.channel, width: t.width, height: t.height, ...pick(withDefaults(t)) });
const pick = (d) => ({ layout: d.layout, bgColor: d.bgColor, accentColor: d.accentColor, textColor: d.textColor, footerText: d.footerText, photoShape: d.photoShape });

function Templates({ onError }) {
  const [rows, setRows] = useState(null);
  const [form, setForm] = useState(blankForm());
  const load = () => api.listTemplates(true).then(setRows).catch((e) => onError(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (fn) => { onError(''); try { await fn(); await load(); } catch (e) { onError(e.message); } };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const pickChannel = (v) => { const c = CHANNELS.find((x) => x.v === v); setForm({ ...form, channel: v, width: c.w, height: c.h, layout: withDefaults({ width: c.w, height: c.h }).layout }); };
  const editing = form.id !== null;
  const save = () => act(async () => {
    if (editing) await api.updateTemplate(form.id, { name: form.name, width: form.width, height: form.height, layout: form.layout, bgColor: form.bgColor, accentColor: form.accentColor, textColor: form.textColor, footerText: form.footerText, photoShape: form.photoShape });
    else await api.addTemplate(form);
    setForm(blankForm(form.channel));
  });

  return (
    <Stack spacing={3}>
      <Typography color="text.secondary" fontSize={14}>
        Marketing &amp; Communications designs the templates; the Admin adds them here. Each template stores its own size, layout, colors, footer text and photo shape, so you can add as many different ones as you need. A retired template disappears from the picker, and posts that already used it keep their graphic.
      </Typography>
      <Paper>
        <TableContainer>
          <Table size="small">
            <TableHead><TableRow><TableCell>Preview</TableCell><TableCell>Name</TableCell><TableCell>Channel</TableCell><TableCell>Size</TableCell><TableCell>Layout</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
            <TableBody>
              {rows === null && <TableRow><TableCell colSpan={7}>Loading…</TableCell></TableRow>}
              {rows?.length === 0 && <TableRow><TableCell colSpan={7}>No templates yet. Add the first one below.</TableCell></TableRow>}
              {rows?.map((t) => (
                <TableRow key={t.id} sx={{ opacity: t.active ? 1 : 0.55 }}>
                  <TableCell sx={{ width: 130 }}><TemplateThumb template={t} /></TableCell>
                  <TableCell>{t.name}</TableCell>
                  <TableCell sx={{ textTransform: 'capitalize' }}>{t.channel}</TableCell>
                  <TableCell>{t.width} × {t.height}</TableCell>
                  <TableCell>{LAYOUTS.find((l) => l.v === withDefaults(t).layout)?.label}</TableCell>
                  <TableCell><Chip size="small" variant="outlined" color={t.active ? 'success' : 'default'} label={t.active ? 'In use' : 'Retired'} /></TableCell>
                  <TableCell align="right">
                    <Button size="small" onClick={() => { setForm(fromTemplate(t)); window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }); }}>Edit</Button>
                    <Button size="small" onClick={() => { setForm({ ...fromTemplate(t), id: null, name: `${t.name} copy` }); window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }); }}>Duplicate</Button>
                    <Button size="small" color={t.active ? 'error' : 'primary'} onClick={() => act(() => (t.active ? api.retireTemplate(t.id) : api.updateTemplate(t.id, { active: true })))}>{t.active ? 'Retire' : 'Restore'}</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
      <Paper sx={{ p: 2.5 }}>
        <Typography variant="h6" sx={{ mb: 1.5 }}>{editing ? `Edit template: ${form.name || '…'}` : 'Add a template'}</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0,1.1fr) minmax(0,1fr)' }, gap: 3, alignItems: 'start' }}>
          <Stack spacing={2}>
            <TextField id="t-name" label="Template name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value.slice(0, 60) })} />
            <Stack direction="row" spacing={2}>
              <TextField id="t-ch" select label="Channel" value={form.channel} onChange={(e) => pickChannel(e.target.value)} disabled={editing} sx={{ flex: 1 }} helperText={editing ? 'The channel cannot change' : 'Sets the usual size'}>
                {CHANNELS.map((c) => <MenuItem key={c.v} value={c.v}>{c.label}</MenuItem>)}
              </TextField>
              <TextField id="t-w" type="number" label="Width (px)" value={form.width} onChange={(e) => setForm({ ...form, width: Number(e.target.value) })} sx={{ width: 120 }} />
              <TextField id="t-h" type="number" label="Height (px)" value={form.height} onChange={(e) => setForm({ ...form, height: Number(e.target.value) })} sx={{ width: 120 }} />
            </Stack>
            <Stack direction="row" spacing={2}>
              <TextField id="t-layout" select label="Layout" value={form.layout} onChange={set('layout')} sx={{ flex: 1 }}>
                {LAYOUTS.map((l) => <MenuItem key={l.v} value={l.v}>{l.label}</MenuItem>)}
              </TextField>
              <TextField id="t-shape" select label="Photo shape" value={form.photoShape} onChange={set('photoShape')} sx={{ width: 150 }} disabled={form.layout === 'text-only'}>
                <MenuItem value="circle">Circle</MenuItem><MenuItem value="square">Square</MenuItem>
              </TextField>
            </Stack>
            <Stack direction="row" spacing={2}>
              <TextField id="t-bg" type="color" label="Background" value={form.bgColor} onChange={set('bgColor')} sx={{ flex: 1 }} InputLabelProps={{ shrink: true }} />
              <TextField id="t-accent" type="color" label="Accent and footer bar" value={form.accentColor} onChange={set('accentColor')} sx={{ flex: 1 }} InputLabelProps={{ shrink: true }} />
              <TextField id="t-text" type="color" label="Text" value={form.textColor} onChange={set('textColor')} sx={{ flex: 1 }} InputLabelProps={{ shrink: true }} />
            </Stack>
            <TextField id="t-footer" label="Footer text" value={form.footerText} onChange={(e) => setForm({ ...form, footerText: e.target.value.slice(0, 80) })} helperText={`${form.footerText.length} / 80 characters`} />
            <Stack direction="row" spacing={1.5}>
              <Button variant="contained" disabled={!form.name.trim()} onClick={save}>{editing ? 'Save changes' : 'Add template'}</Button>
              {(editing || form.name) && <Button onClick={() => setForm(blankForm(form.channel))}>{editing ? 'Cancel' : 'Clear'}</Button>}
            </Stack>
            {editing && <Typography fontSize={12} color="text.secondary">Saving changes also changes the graphic of every post that already uses this template.</Typography>}
          </Stack>
          <Box>
            <Typography variant="overline" color="text.secondary">Live preview</Typography>
            <TemplateCanvas template={form} name={form.name || 'Template name'} headline="Your headline appears here" photo maxWidth={form.width <= form.height * 1.3 ? 360 : undefined} />
            <Typography fontSize={12} color="text.secondary" sx={{ mt: 1 }}>{form.width} × {form.height} px. The server draws the real image from these same values.</Typography>
          </Box>
        </Box>
      </Paper>
    </Stack>
  );
}

function Departments({ onError }) {
  const [rows, setRows] = useState(null);
  const [form, setForm] = useState({ code: '', name: '' });
  const load = () => api.listDepartments().then(setRows).catch((e) => onError(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const add = async () => { onError(''); try { await api.addDepartment(form.code, form.name); setForm({ code: '', name: '' }); await load(); } catch (e) { onError(e.message); } };

  return (
    <Stack spacing={3}>
      <Typography color="text.secondary" fontSize={14}>
        Every user, request and knowledge base entry belongs to one department. Approvers only see and approve their own department's requests.
        New users are assigned to a department in <code>application.yml</code> (<code>studio.users[].department</code>).
      </Typography>
      <Paper>
        <TableContainer>
          <Table size="small">
            <TableHead><TableRow><TableCell>Code</TableCell><TableCell>Name</TableCell></TableRow></TableHead>
            <TableBody>
              {rows === null && <TableRow><TableCell colSpan={2}>Loading…</TableCell></TableRow>}
              {rows?.map((d) => <TableRow key={d.id}><TableCell><b>{d.code}</b></TableCell><TableCell>{d.name}</TableCell></TableRow>)}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
      <Paper sx={{ p: 2.5 }}>
        <Typography variant="h6" sx={{ mb: 1.5 }}>Add a department</Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField id="d-code" label="Code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().slice(0, 10) })} helperText="2 to 10 letters or digits" sx={{ width: 160 }} />
          <TextField id="d-name" label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value.slice(0, 80) })} sx={{ flex: 1 }} />
          <Button variant="contained" sx={{ height: 56 }} disabled={form.code.length < 2 || !form.name.trim()} onClick={add}>Add</Button>
        </Stack>
      </Paper>
    </Stack>
  );
}

const CLUB_CATEGORIES = [['tech', 'Tech'], ['academic', 'Academic'], ['arts', 'Arts'], ['sports', 'Sports'], ['culture', 'Culture'], ['service', 'Service'], ['other', 'Other']];
const EMPTY_CLUB = { name: '', category: 'tech', description: '', meets: '', location: '', contactEmail: '', website: '', source: 'official', active: true };

function Clubs({ onError }) {
  const [rows, setRows] = useState(null);
  const [form, setForm] = useState(EMPTY_CLUB);
  const [editing, setEditing] = useState(null);   // the id being edited, or null when adding
  const load = () => api.adminClubs().then(setRows).catch((e) => onError(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k, max) => (e) => setForm((f) => ({ ...f, [k]: e.target.value.slice(0, max) }));
  const save = async () => {
    onError('');
    try { editing ? await api.updateClub(editing, form) : await api.addClub(form); setForm(EMPTY_CLUB); setEditing(null); await load(); } catch (e) { onError(e.message); }
  };
  const edit = (c) => { setEditing(c.id); setForm({ ...EMPTY_CLUB, ...Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v ?? ''])) }); window.scrollTo?.({ top: document.body.scrollHeight, behavior: 'smooth' }); };
  const toggle = async (c) => { onError(''); try { c.active ? await api.retireClub(c.id) : await api.updateClub(c.id, { ...c, active: true }); await load(); } catch (e) { onError(e.message); } };

  return (
    <Stack spacing={3}>
      <Typography color="text.secondary" fontSize={14}>
        Add every student club here once. Students see them on the public Clubs page, faculty can pick a club when they create an event post,
        and the advisor chatbot answers questions about clubs from this list. A retired club disappears from the lists, and its old posts keep working.
      </Typography>
      <Paper>
        <TableContainer>
          <Table size="small">
            <TableHead><TableRow><TableCell>Club</TableCell><TableCell>Category</TableCell><TableCell>Meets</TableCell><TableCell>Contact</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
            <TableBody>
              {rows === null && <TableRow><TableCell colSpan={6}>Loading…</TableCell></TableRow>}
              {rows?.length === 0 && <TableRow><TableCell colSpan={6}>No clubs yet. Add the first one below.</TableCell></TableRow>}
              {rows?.map((c) => (
                <TableRow key={c.id} sx={{ opacity: c.active ? 1 : 0.55 }}>
                  <TableCell><b>{c.name}</b>{c.source === 'sample' && <Chip size="small" label="Sample" sx={{ ml: 1 }} />}</TableCell>
                  <TableCell sx={{ textTransform: 'capitalize' }}>{c.category}</TableCell>
                  <TableCell>{c.meets || '—'}{c.location ? ` · ${c.location}` : ''}</TableCell>
                  <TableCell>{c.contactEmail || '—'}</TableCell>
                  <TableCell><Chip size="small" variant="outlined" color={c.active ? 'success' : 'default'} label={c.active ? 'Listed' : 'Retired'} /></TableCell>
                  <TableCell align="right">
                    <Button size="small" onClick={() => edit(c)}>Edit</Button>
                    <Button size="small" color={c.active ? 'warning' : 'primary'} onClick={() => toggle(c)}>{c.active ? 'Retire' : 'Restore'}</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
      <Paper sx={{ p: 2.5 }}>
        <Typography variant="h6" sx={{ mb: 1.5 }}>{editing ? 'Edit club' : 'Add a club'}</Typography>
        <Stack spacing={2}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField id="c-name" label="Club name" value={form.name} onChange={set('name', 80)} sx={{ flex: 1 }} />
            <TextField id="c-cat" select label="Category" value={form.category} onChange={set('category', 20)} sx={{ width: 200 }}>
              {CLUB_CATEGORIES.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
            </TextField>
          </Stack>
          <TextField id="c-desc" label="What the club does" value={form.description} onChange={set('description', 500)} multiline minRows={2} helperText={`${form.description.length}/500`} />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField id="c-meets" label="When it meets" placeholder="Thursdays 6:00 PM" value={form.meets} onChange={set('meets', 120)} sx={{ flex: 1 }} />
            <TextField id="c-loc" label="Where" placeholder="Zurn Hall 101" value={form.location} onChange={set('location', 120)} sx={{ flex: 1 }} />
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField id="c-mail" label="Contact email" value={form.contactEmail} onChange={set('contactEmail', 120)} sx={{ flex: 1 }} />
            <TextField id="c-web" label="Website (optional)" placeholder="https://" value={form.website} onChange={set('website', 200)} sx={{ flex: 1 }} />
          </Stack>
          <Stack direction="row" spacing={1.5}>
            <Button variant="contained" disabled={form.name.trim().length < 2 || !form.description.trim()} onClick={save}>{editing ? 'Save changes' : 'Add club'}</Button>
            {editing && <Button onClick={() => { setEditing(null); setForm(EMPTY_CLUB); }}>Cancel</Button>}
          </Stack>
        </Stack>
      </Paper>
    </Stack>
  );
}

export default function Admin() {
  const [tab, setTab] = useState(0);
  const [error, setError] = useState('');
  return (
    <>
      <PageHeader eyebrow="Admin" title="Templates," accent="Brand & Departments" subtitle="Keep the layouts, brand kit, student clubs and departments up to date. Changes apply to every post made afterwards; finished posts keep their own design." />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Tabs value={tab} onChange={(_, v) => { setError(''); setTab(v); }} sx={{ mb: 3 }}>
        <Tab label="Layouts" /><Tab label="Brand kit" /><Tab label="Older templates" /><Tab label="Clubs" /><Tab label="Departments" />
      </Tabs>
      <Box>{tab === 0 ? <LayoutManager onError={setError} /> : tab === 1 ? <BrandKitForm onError={setError} /> : tab === 2 ? <Templates onError={setError} /> : tab === 3 ? <Clubs onError={setError} /> : <Departments onError={setError} />}</Box>
    </>
  );
}
