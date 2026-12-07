import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, IconButton, Paper, Stack, TextField, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { api } from '../api';
import { brand } from '../theme';
import knight from '../assets/goldenknight.jpg';

const STARTERS = ['I am a junior. Which courses can I take next?', 'What are the prerequisites for CIS 480?', 'What are the promotion requirements?'];

// Signed-in advisor chatbot, bottom right on every page. Answers come from the knowledge base only, including faculty-only entries.
export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages, busy, open]);

  const send = async (question) => {
    const q = question.trim();
    if (!q || busy) return;
    const next = [...messages, { role: 'user', content: q }];
    setMessages(next); setText(''); setError(''); setBusy(true);
    try { setMessages([...next, { role: 'assistant', content: await api.chat(next) }]); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Box sx={{ position: 'fixed', right: 20, bottom: 20, zIndex: 1200 }} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      {open && (
        <Paper elevation={8} component="section" aria-label="Advisor chat" sx={{ display: 'flex', flexDirection: 'column', width: 'min(380px, calc(100vw - 40px))', height: 'min(540px, calc(100vh - 130px))', mb: 1.5, overflow: 'hidden' }}>
          <Stack direction="row" alignItems="center" spacing={1.25} sx={{ px: 1.5, py: 1, bgcolor: brand.maroon, color: '#fff' }}>
            <Box component="img" src={knight} alt="" sx={{ width: 36, height: 36, borderRadius: '50%', bgcolor: '#fff' }} />
            <Typography fontWeight={700} sx={{ flex: 1 }}>Ask the Advisor</Typography>
            <IconButton onClick={() => setOpen(false)} aria-label="Close chat" sx={{ color: '#fff' }}><CloseIcon /></IconButton>
          </Stack>
          <Box sx={{ flex: 1, overflowY: 'auto', p: 1.5 }}>
      {messages.length === 0 && (
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mb: 2 }}>
          {STARTERS.map((s) => <Chip key={s} label={s} onClick={() => send(s)} variant="outlined" color="primary" />)}
        </Stack>
      )}
      <Box role="log" aria-live="polite" aria-label="Conversation with the advisor" sx={{ mb: 2 }}>
        {messages.map((m, i) => (
          <Box key={i} sx={{ display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start', mb: 1.5 }}>
            <Paper variant="outlined" sx={{ maxWidth: '85%', px: 2, py: 1.25, whiteSpace: 'pre-wrap', bgcolor: m.role === 'user' ? brand.maroon : 'background.paper', color: m.role === 'user' ? '#fff' : 'text.primary' }}>
              <Box component="span" sx={{ position: 'absolute', left: -9999 }}>{m.role === 'user' ? 'You said: ' : 'Advisor said: '}</Box>
              <Typography component="span">{m.content}</Typography>
            </Paper>
          </Box>
        ))}
        {busy && <Typography color="text.secondary">The advisor is thinking…</Typography>}
        <div ref={end} />
      </Box>
            {error && <Alert severity="error" sx={{ overflowWrap: 'anywhere' }}>{error}</Alert>}
          </Box>
          <Box sx={{ px: 1.5, pb: 1, pt: 1.5, borderTop: `1px solid ${brand.line}` }}>
      <Box component="form" onSubmit={(e) => { e.preventDefault(); send(text); }} sx={{ display: 'flex', gap: 1 }}>
        <TextField fullWidth value={text} onChange={(e) => setText(e.target.value)} label="Your question" size="small" autoFocus inputProps={{ maxLength: 1000 }} />
        <Button type="submit" variant="contained" disabled={busy || !text.trim()}>Send</Button>
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
        Guidance only. It can be wrong or out of date, and entries marked as samples are placeholders. Do not type student IDs, grades or other personal details. Confirm with the department before you act.
      </Typography>
          </Box>
        </Paper>
      )}
      <Box component="button" type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? 'Close advisor chat' : 'Open advisor chat'}
        sx={{ display: 'block', ml: 'auto', width: 72, height: 72, p: 0.5, borderRadius: '50%', border: `3px solid ${brand.maroon}`, bgcolor: '#fff', cursor: 'pointer', boxShadow: 6 }}>
        <Box component="img" src={knight} alt="" sx={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: '50%' }} />
      </Box>
    </Box>
  );
}
