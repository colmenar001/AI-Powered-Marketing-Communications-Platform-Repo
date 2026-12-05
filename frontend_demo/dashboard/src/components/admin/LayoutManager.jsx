import { useEffect, useState } from 'react';
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Paper, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import TemplateRenderer from '../template/TemplateRenderer';
import { api } from '../../api';
import { previewDoc } from './preview';

const FAMILY = { 'A-editorial': 'Editorial', 'B-fullbleed': 'Full-bleed photo', 'C-typeled': 'Crimson type-led' };

/** Where a layout applies: source type (or any) x audience (or any), with a priority (lower shows first). */
function Assignments({ layout, options, onClose, onSaved, onError }) {
  const [rows, setRows] = useState(layout.assignments.map((a) => ({ ...a })));
  const set = (i, k, v) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const save = async () => {
    onError('');
    try { await api.assignLayout(layout.id, rows.map((r) => ({ sourceType: r.sourceType || null, audienceStyle: r.audienceStyle || null, priority: Number(r.priority) }))); onSaved(); }
    catch (e) { onError(e.message); }
  };
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Where “{layout.name}” is suggested</DialogTitle>
      <DialogContent>
        <Typography fontSize={14} color="text.secondary" sx={{ mb: 2 }}>The wizard suggests the best match first: rules that name a source type or audience beat “any”, then the lower priority wins.</Typography>
        <Stack spacing={1.25}>
          {rows.map((r, i) => (
            <Stack key={i} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
              <TextField select size="small" label="Source type" value={r.sourceType || ''} onChange={(e) => set(i, 'sourceType', e.target.value || null)} sx={{ minWidth: 200 }}>
                <MenuItem value="">Any source type</MenuItem>
                {options.sourceTypes.map((s) => <MenuItem key={s.code} value={s.code}>{s.label}</MenuItem>)}
              </TextField>
              <TextField select size="small" label="Audience" value={r.audienceStyle || ''} onChange={(e) => set(i, 'audienceStyle', e.target.value || null)} sx={{ minWidth: 220 }}>
                <MenuItem value="">Any audience</MenuItem>
                {options.audienceStyles.map((a) => <MenuItem key={a.code} value={a.code}>{a.label}</MenuItem>)}
              </TextField>
              <TextField size="small" type="number" label="Priority" value={r.priority} onChange={(e) => set(i, 'priority', e.target.value)} sx={{ width: 110 }} inputProps={{ min: 0, max: 1000 }} />
              <IconButton aria-label="Remove rule" onClick={() => setRows(rows.filter((_, j) => j !== i))}><DeleteOutlineIcon /></IconButton>
            </Stack>
          ))}
          <Box><Button onClick={() => setRows([...rows, { sourceType: null, audienceStyle: null, priority: 100 }])}>Add a rule</Button></Box>
        </Stack>
      </DialogContent>
      <DialogActions><Button color="inherit" onClick={onClose}>Cancel</Button><Button variant="contained" onClick={save} disabled={!rows.length}>Save rules</Button></DialogActions>
    </Dialog>
  );
}

/** Edit a layout's definition as JSON (grid boxes, slots, style and color tokens, locks). The server validates it before saving. */
function JsonEditor({ layout, onClose, onSaved, onError }) {
  const [name, setName] = useState(layout.name);
  const [text, setText] = useState(JSON.stringify(layout.definition, null, 2));
  const [parseError, setParseError] = useState('');
  const save = async (asCopy) => {
    onError(''); let def;
    try { def = JSON.parse(text); setParseError(''); } catch (e) { setParseError(`That is not valid JSON: ${e.message}`); return; }
    try {
      if (asCopy) await api.addLayout({ name: `${name} (copy)`, formatCode: layout.formatCode, definition: def });
      else await api.updateLayout(layout.id, { name, definition: def });
      onSaved();
    } catch (e) { onError(e.message); }
  };
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Edit layout</DialogTitle>
      <DialogContent>
        <TextField id="layout-name" label="Name" value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} fullWidth sx={{ mt: 1, mb: 2 }} />
        <Typography fontSize={13} color="text.secondary" sx={{ mb: 1 }}>
          Boxes are whole grid units ({layout.formatCode === 'instagram_square' ? '12 × 12' : '12 × 6'}). Styles and colors are brand-kit token names. Saved posts keep their own copy, so editing never changes a finished post.
        </Typography>
        <TextField id="layout-json" value={text} onChange={(e) => setText(e.target.value)} multiline minRows={16} maxRows={28} fullWidth error={!!parseError} helperText={parseError || ' '}
          InputProps={{ sx: { fontFamily: '"IBM Plex Mono", ui-monospace, monospace', fontSize: 12.5 } }} />
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>Cancel</Button>
        <Button onClick={() => save(true)}>Save as a copy</Button>
        <Button variant="contained" onClick={() => save(false)}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}

/** Admin: every layout, with a live preview from the current brand kit. Retire instead of delete; old posts keep their design. */
export default function LayoutManager({ onError }) {
  const [rows, setRows] = useState(null);
  const [options, setOptions] = useState(null);
  const [tokens, setTokens] = useState(null);
  const [format, setFormat] = useState('instagram_square');
  const [assigning, setAssigning] = useState(null);
  const [editing, setEditing] = useState(null);
  const load = () => api.listLayouts(true).then(setRows).catch((e) => onError(e.message));
  useEffect(() => {
    load();
    api.templateOptions().then(setOptions).catch((e) => onError(e.message));
    api.getBrandKit().then((k) => setTokens(k.tokens)).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (fn) => { onError(''); try { await fn(); await load(); } catch (e) { onError(e.message); } };

  if (!rows || !options || !tokens) return <Typography color="text.secondary">Loading layouts…</Typography>;
  const shown = rows.filter((l) => l.formatCode === format);
  const label = (a) => `${a.sourceType ? options.sourceTypes.find((s) => s.code === a.sourceType)?.label : 'Any type'} · ${a.audienceStyle ? options.audienceStyles.find((s) => s.code === a.audienceStyle)?.label.split(' (')[0] : 'any audience'} · ${a.priority}`;

  return (
    <Stack spacing={2}>
      <Typography color="text.secondary" fontSize={14}>
        Layouts are the arrangements the generator fills in. Each one serves every source type; the rules decide which family each audience sees first. Faculty can only move text and photos inside a layout's grid; the logo and shapes stay locked.
      </Typography>
      <Tabs value={format} onChange={(_, v) => setFormat(v)}>
        <Tab value="instagram_square" label={`Instagram (${rows.filter((l) => l.formatCode === 'instagram_square').length})`} />
        <Tab value="website_feature" label={`Website (${rows.filter((l) => l.formatCode === 'website_feature').length})`} />
      </Tabs>
      <Paper>
        <TableContainer>
          <Table size="small">
            <TableHead><TableRow><TableCell>Preview</TableCell><TableCell>Layout</TableCell><TableCell>Photos</TableCell><TableCell>Suggested for</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
            <TableBody>
              {shown.map((l) => (
                <TableRow key={l.id} sx={{ opacity: l.status === 'retired' ? 0.5 : 1 }}>
                  <TableCell sx={{ width: format === 'instagram_square' ? 130 : 190 }}><TemplateRenderer doc={previewDoc(l, options, tokens)} width={format === 'instagram_square' ? 112 : 172} label={`${l.name} preview`} /></TableCell>
                  <TableCell><Typography fontWeight={600} fontSize={14}>{FAMILY[l.family] || l.family}</Typography><Typography fontSize={12} color="text.secondary">{l.name} · v{l.version}{l.departmentId ? ' · this department' : ' · all departments'}</Typography></TableCell>
                  <TableCell>{l.photoCount}</TableCell>
                  <TableCell sx={{ maxWidth: 260 }}><Stack spacing={0.25}>{l.assignments.slice(0, 4).map((a, i) => <Typography key={i} fontSize={12}>{label(a)}</Typography>)}{l.assignments.length > 4 && <Typography fontSize={12} color="text.secondary">+{l.assignments.length - 4} more</Typography>}</Stack></TableCell>
                  <TableCell><Chip size="small" variant="outlined" color={l.status === 'active' ? 'success' : 'default'} label={l.status === 'active' ? 'In use' : l.status === 'retired' ? 'Retired' : 'Draft'} /></TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Button size="small" onClick={() => setAssigning(l)}>Rules</Button>
                    <Button size="small" onClick={() => setEditing(l)}>Edit</Button>
                    <Button size="small" color={l.status === 'retired' ? 'primary' : 'error'} onClick={() => act(() => (l.status === 'retired' ? api.updateLayout(l.id, { status: 'active' }) : api.retireLayout(l.id)))}>{l.status === 'retired' ? 'Restore' : 'Retire'}</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
      {assigning && <Assignments layout={assigning} options={options} onError={onError} onClose={() => setAssigning(null)} onSaved={() => { setAssigning(null); load(); }} />}
      {editing && <JsonEditor layout={editing} onError={onError} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </Stack>
  );
}
