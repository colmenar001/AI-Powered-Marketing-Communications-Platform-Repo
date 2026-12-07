import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import PageHeader from '../components/PageHeader';
import { api } from '../api';
import { useAuth } from '../auth';
import { brand } from '../theme';

const AUDIENCES = [{ v: '', label: 'Everyone' }, { v: 'student', label: 'Students' }, { v: 'faculty', label: 'Faculty' }];
const EMPTY = { heading: '', category: '', audience: 'student', text: '' };

// The department knowledge base: students' questions (prerequisites, schedules, financial aid, degree and admission
// requirements) and faculty's (promotion, policies, HR benefits). Only an Admin can add, change or delete entries.
export default function KnowledgeBase() {
  const { user } = useAuth();
  const admin = user.role === 'ADMIN';
  const [q, setQ] = useState('');
  const [audience, setAudience] = useState('');
  const [rows, setRows] = useState(null);
  const [edit, setEdit] = useState(null);   // null = closed, {id?, ...fields}
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    api.listKb({ q, audience }).then(setRows).catch((e) => { setError(e.message); setRows([]); });
  }, [q, audience]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const save = async () => {
    setError('');
    try {
      const body = { heading: edit.heading, text: edit.text, audience: edit.audience, category: edit.category };
      await (edit.id ? api.updateKb(edit.id, body) : api.addKb(body));
      setEdit(null); load();
    } catch (e) { setError(e.message); }
  };
  const remove = async (id) => {
    if (!window.confirm('Delete this entry?')) return;
    try { await api.deleteKb(id); load(); } catch (e) { setError(e.message); }
  };

  const groups = (rows || []).reduce((m, r) => ({ ...m, [r.category]: [...(m[r.category] || []), r] }), {});

  return (
    <>
      <PageHeader eyebrow="Department" title="Knowledge" accent="Base"
        subtitle="Answers for students (prerequisites, schedules, financial aid, degree and admission requirements) and for faculty (promotion, policies, HR benefits). Students can read the student entries on the CIS News site without signing in."
        action={admin && <Button variant="contained" onClick={() => setEdit({ ...EMPTY })}>Add entry</Button>} />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }} alignItems={{ sm: 'center' }}>
        <TextField id="kb-q" label="Search the knowledge base" value={q} onChange={(e) => setQ(e.target.value)} InputProps={{ startAdornment: <SearchIcon sx={{ mr: 1, color: 'text.secondary' }} /> }} sx={{ flex: 1, maxWidth: 520 }} />
        <Stack direction="row" spacing={1}>
          {AUDIENCES.map((a) => (
            <Chip key={a.v} label={a.label} clickable aria-pressed={audience === a.v} onClick={() => setAudience(a.v)}
              sx={{ border: `1.5px solid ${audience === a.v ? brand.maroon : brand.line}`, bgcolor: audience === a.v ? brand.maroonTint : '#fff', color: audience === a.v ? brand.maroon : 'text.primary', fontWeight: audience === a.v ? 700 : 500 }} />
          ))}
        </Stack>
      </Stack>

      {admin && edit && (
        <Paper sx={{ p: 2.5, mb: 3 }}>
          <Typography variant="h6" sx={{ mb: 1.5 }}>{edit.id ? 'Edit entry' : 'New entry'}</Typography>
          <Stack spacing={2}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField id="kb-h" label="Heading" value={edit.heading} onChange={(e) => setEdit({ ...edit, heading: e.target.value })} fullWidth />
              <TextField id="kb-c" label="Category" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} helperText="For example: Financial aid" fullWidth />
              <TextField id="kb-a" select label="Who can read it" value={edit.audience} onChange={(e) => setEdit({ ...edit, audience: e.target.value })} sx={{ minWidth: 190 }}>
                <MenuItem value="student">Students (public)</MenuItem>
                <MenuItem value="faculty">Faculty only</MenuItem>
                <MenuItem value="all">Everyone (public)</MenuItem>
              </TextField>
            </Stack>
            <TextField id="kb-t" label="Text" value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} multiline minRows={3} fullWidth />
            <Stack direction="row" spacing={1.5}>
              <Button variant="contained" onClick={save}>Save</Button>
              <Button color="inherit" onClick={() => setEdit(null)}>Cancel</Button>
            </Stack>
          </Stack>
        </Paper>
      )}

      {rows === null && <Typography color="text.secondary">Loading…</Typography>}
      {rows?.length === 0 && <Paper sx={{ p: 3 }}><Typography color="text.secondary">Nothing matches. Try a different word or audience.</Typography></Paper>}
      <Stack spacing={3}>
        {Object.entries(groups).map(([cat, items]) => (
          <Box key={cat}>
            <Typography variant="overline" sx={{ color: brand.maroon, fontWeight: 700 }}>{cat}</Typography>
            <Stack spacing={1.25}>
              {items.map((e) => (
                <Paper key={e.id} sx={{ p: 2, borderLeft: `4px solid ${e.audience === 'faculty' ? brand.gold : brand.maroon}` }}>
                  <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                    <Typography fontWeight={700}>{e.heading}</Typography>
                    <Chip size="small" variant="outlined" label={e.audience === 'faculty' ? 'Faculty only' : e.audience === 'student' ? 'Students' : 'Everyone'} />
                    {e.source === 'sample' && <Chip size="small" color="warning" variant="outlined" label="Sample text" />}
                  </Stack>
                  <Typography fontSize={14.5} sx={{ mt: 0.5, whiteSpace: 'pre-wrap' }}>{e.text}</Typography>
                  {admin && (
                    <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                      <Button size="small" onClick={() => setEdit({ id: e.id, heading: e.heading, category: e.category, audience: e.audience, text: e.text })}>Edit</Button>
                      <Button size="small" color="error" onClick={() => remove(e.id)}>Delete</Button>
                    </Stack>
                  )}
                </Paper>
              ))}
            </Stack>
          </Box>
        ))}
      </Stack>
    </>
  );
}
