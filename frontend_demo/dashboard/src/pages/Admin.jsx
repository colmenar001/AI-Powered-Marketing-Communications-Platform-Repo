import { useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, MenuItem, Paper, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Typography } from '@mui/material';
import PageHeader from '../components/PageHeader';
import { api } from '../api';

const CHANNELS = [
  { v: 'website', label: 'Website', w: 1200, h: 630 },
  { v: 'instagram', label: 'Instagram', w: 1080, h: 1080 },
  { v: 'linkedin', label: 'LinkedIn', w: 1200, h: 627 },
  { v: 'newsletter', label: 'Newsletter', w: 600, h: 200 },
];

function Templates({ onError }) {
  const [rows, setRows] = useState(null);
  const [form, setForm] = useState({ name: '', channel: 'website', width: 1200, height: 630 });
  const [renaming, setRenaming] = useState({});   // id -> new name being typed
  const load = () => api.listTemplates(true).then(setRows).catch((e) => onError(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (fn) => { onError(''); try { await fn(); await load(); } catch (e) { onError(e.message); } };
  const pickChannel = (v) => { const c = CHANNELS.find((x) => x.v === v); setForm({ ...form, channel: v, width: c.w, height: c.h }); };

  return (
    <Stack spacing={3}>
      <Typography color="text.secondary" fontSize={14}>
        Marketing &amp; Communications designs the templates; the Admin adds them here. A retired template disappears from the picker, and posts that already used it keep their graphic.
      </Typography>
      <Paper>
        <TableContainer>
          <Table size="small">
            <TableHead><TableRow><TableCell>Name</TableCell><TableCell>Channel</TableCell><TableCell>Size</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
            <TableBody>
              {rows === null && <TableRow><TableCell colSpan={5}>Loading…</TableCell></TableRow>}
              {rows?.map((t) => (
                <TableRow key={t.id} sx={{ opacity: t.active ? 1 : 0.55 }}>
                  <TableCell>
                    {renaming[t.id] !== undefined
                      ? <TextField size="small" value={renaming[t.id]} onChange={(e) => setRenaming({ ...renaming, [t.id]: e.target.value })} inputProps={{ 'aria-label': `New name for ${t.name}` }} />
                      : t.name}
                  </TableCell>
                  <TableCell sx={{ textTransform: 'capitalize' }}>{t.channel}</TableCell>
                  <TableCell>{t.width} × {t.height}</TableCell>
                  <TableCell><Chip size="small" variant="outlined" color={t.active ? 'success' : 'default'} label={t.active ? 'In use' : 'Retired'} /></TableCell>
                  <TableCell align="right">
                    {renaming[t.id] !== undefined
                      ? <Button size="small" onClick={() => act(async () => { await api.updateTemplate(t.id, { name: renaming[t.id] }); setRenaming(({ [t.id]: _x, ...rest }) => rest); })}>Save name</Button>
                      : <Button size="small" onClick={() => setRenaming({ ...renaming, [t.id]: t.name })}>Rename</Button>}
                    <Button size="small" color={t.active ? 'error' : 'primary'} onClick={() => act(() => (t.active ? api.retireTemplate(t.id) : api.updateTemplate(t.id, { active: true })))}>{t.active ? 'Retire' : 'Restore'}</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
      <Paper sx={{ p: 2.5 }}>
        <Typography variant="h6" sx={{ mb: 1.5 }}>Add a template</Typography>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'flex-start' }}>
          <TextField id="t-name" label="Template name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value.slice(0, 60) })} sx={{ flex: 1 }} />
          <TextField id="t-ch" select label="Channel" value={form.channel} onChange={(e) => pickChannel(e.target.value)} sx={{ minWidth: 160 }}>
            {CHANNELS.map((c) => <MenuItem key={c.v} value={c.v}>{c.label}</MenuItem>)}
          </TextField>
          <TextField id="t-w" type="number" label="Width (px)" value={form.width} onChange={(e) => setForm({ ...form, width: Number(e.target.value) })} sx={{ width: 130 }} />
          <TextField id="t-h" type="number" label="Height (px)" value={form.height} onChange={(e) => setForm({ ...form, height: Number(e.target.value) })} sx={{ width: 130 }} />
          <Button variant="contained" sx={{ height: 56 }} disabled={!form.name.trim()} onClick={() => act(async () => { await api.addTemplate(form); setForm({ ...form, name: '' }); })}>Add</Button>
        </Stack>
        <Typography fontSize={12} color="text.secondary" sx={{ mt: 1.5 }}>Only the Website header is rendered by the dashboard today. Other channel sizes are stored so their templates can be managed now.</Typography>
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

export default function Admin() {
  const [tab, setTab] = useState(0);
  const [error, setError] = useState('');
  return (
    <>
      <PageHeader eyebrow="Admin" title="Templates &" accent="Departments" subtitle="Keep the graphic templates and departments up to date. Changes apply to every post made afterwards." />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Tabs value={tab} onChange={(_, v) => { setError(''); setTab(v); }} sx={{ mb: 3 }}>
        <Tab label="Graphic templates" /><Tab label="Departments" />
      </Tabs>
      <Box>{tab === 0 ? <Templates onError={setError} /> : <Departments onError={setError} />}</Box>
    </>
  );
}
