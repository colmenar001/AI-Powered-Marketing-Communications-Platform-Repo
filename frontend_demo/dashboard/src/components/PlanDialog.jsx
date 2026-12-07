import { useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from '@mui/material';
import { api } from '../api';
import { CONTENT_TYPES } from '../content-types';

// Add, move or delete a planned post, and start the real request from it.
export default function PlanDialog({ item, onClose, onSaved, onStart, onOpenRequest }) {
  const [form, setForm] = useState({ title: item.title || '', date: item.date || '', channel: item.channel || 'website', contentType: item.contentType || CONTENT_TYPES[0], note: item.note || '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const run = async (call) => {
    setBusy(true); setError('');
    try { await call(); onSaved(); } catch (e) { setError(e.message); setBusy(false); }
  };
  const saved = item.id != null;

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{saved ? 'Planned post' : 'Plan a post'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField id="plan-title" label="Title" placeholder="Spring Open House post" value={form.title} onChange={set('title')} inputProps={{ maxLength: 120 }} autoFocus />
          <TextField id="plan-date" type="date" label="Date" value={form.date} onChange={set('date')} InputLabelProps={{ shrink: true }} />
          <TextField id="plan-channel" select label="Channel" value={form.channel} onChange={set('channel')}>
            <MenuItem value="website">Website</MenuItem>
            <MenuItem value="instagram">Instagram</MenuItem>
            <MenuItem value="both">Both</MenuItem>
          </TextField>
          <TextField id="plan-type" select label="Source type" value={form.contentType} onChange={set('contentType')}>
            {CONTENT_TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
          </TextField>
          <TextField id="plan-note" label="Note (optional)" value={form.note} onChange={set('note')} multiline minRows={2} inputProps={{ maxLength: 500 }} />
          {saved && (item.requestId
            ? <Button variant="outlined" onClick={onOpenRequest}>Open the post</Button>
            : (item.channel === 'both' ? ['website', 'instagram'] : [item.channel]).map((c) => (
              <Button key={c} variant="outlined" onClick={() => onStart(c)}>{item.channel === 'both' ? `Start the ${c === 'website' ? 'website' : 'Instagram'} post` : 'Start this post'}</Button>
            )))}
        </Stack>
      </DialogContent>
      <DialogActions>
        {saved && <Button color="error" disabled={busy} onClick={() => run(() => api.deletePlanned(item.id))} sx={{ mr: 'auto' }}>Delete</Button>}
        <Button color="inherit" onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={busy || !form.title.trim() || !form.date} onClick={() => run(() => (saved ? api.updatePlanned(item.id, form) : api.addPlanned(form)))}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}
