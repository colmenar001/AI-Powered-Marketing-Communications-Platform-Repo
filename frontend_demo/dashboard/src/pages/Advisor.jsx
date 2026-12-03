import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, Paper, Stack, TextField, Typography } from '@mui/material';
import PageHeader from '../components/PageHeader';
import { api } from '../api';
import { brand } from '../theme';

const STARTERS = ['I am a junior. Which courses can I take next?', 'What are the prerequisites for CIS 480?', 'What are the promotion requirements?'];

// Signed-in advisor chat. Answers come from the department knowledge base only, including faculty-only entries.
export default function Advisor() {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages, busy]);

  const send = async (question) => {
    const q = question.trim();
    if (!q || busy) return;
    const next = [...messages, { role: 'user', content: q }];
    setMessages(next); setText(''); setError(''); setBusy(true);
    try { setMessages([...next, { role: 'assistant', content: await api.chat(next) }]); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader eyebrow="Department" title="Ask the" accent="advisor"
        subtitle="Course prerequisites, what to take next, degree requirements, policies and benefits. It answers only from the knowledge base." />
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
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Box component="form" onSubmit={(e) => { e.preventDefault(); send(text); }} sx={{ display: 'flex', gap: 1 }}>
        <TextField fullWidth value={text} onChange={(e) => setText(e.target.value)} label="Your question" inputProps={{ maxLength: 1000 }} />
        <Button type="submit" variant="contained" disabled={busy || !text.trim()}>Send</Button>
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
        Guidance only. It can be wrong or out of date, and entries marked as samples are placeholders. Do not type student IDs, grades or other personal details. Confirm with the department before you act.
      </Typography>
    </>
  );
}
