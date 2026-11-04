import { useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { Alert, Box, Button, Paper, Snackbar, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import PageHeader from '../components/PageHeader';
import StepBar from '../components/StepBar';
import StatusChip from '../components/StatusChip';
import SentenceView, { Legend } from '../components/SentenceView';
import ChecksList from '../components/ChecksList';
import TracePanel from '../components/TracePanel';
import NewsPreview from '../components/NewsPreview';
import TemplateCanvas from '../components/TemplateCanvas';
import { api } from '../api';
import { useAuth } from '../auth';
import { brand, fonts } from '../theme';

// Website channel: Review (5) -> Publish (6). No Approver step.
const STEP = { 'Needs review': 5, 'Sent back': 5, Scheduled: 6, Published: 6 };

function Fingerprint({ value }) {
  return (
    <Paper sx={{ p: 2, bgcolor: brand.band }}>
      <Typography variant="h6">Published version locked</Typography>
      <Typography fontSize={14} color="text.secondary">SHA-256 fingerprint of the exact text that went live on CIS News.</Typography>
      <Typography sx={{ fontFamily: fonts.mono, fontSize: 12, wordBreak: 'break-all', mt: 1 }}>SHA-256 · {value}</Typography>
    </Paper>
  );
}

export default function Request() {
  const { id } = useParams();
  const { state } = useLocation();
  const { user } = useAuth();
  const [r, setR] = useState(null);
  const [tab, setTab] = useState(0);
  const [sel, setSel] = useState(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  useEffect(() => { api.getRequest(id).then((x) => { setR(x); setDraft(x.article); }).catch((e) => setError(e.message)); }, [id]);

  if (error && !r) return <Alert severity="error">{error}</Alert>;
  if (!r) return <Typography color="text.secondary">Loading…</Typography>;

  const faculty = user.role === 'FACULTY';
  const run = async (label, fn, msg, after) => {
    setBusy(label); setError('');
    try { const x = await fn(); setR(x); setDraft(x.article); setSel(null); if (msg) setToast(msg); after?.(x); }
    catch (e) { setError(e.message); }
    finally { setBusy(''); }
  };
  const fix = (s) => {
    const body = r.article.body.replace(s.text, s.text.replace(s.fix.from, s.fix.to.trim()));
    run('fix', () => api.saveDraft(r.requestId, { ...r.article, body }), 'Fixed and checked again');
  };

  const header = (
    <>
      {STEP[r.status] != null && <StepBar current={STEP[r.status]} />}
      <PageHeader eyebrow={`Request #${r.requestId} · ${r.contentType} · Website${r.version ? ` · version ${r.version}` : ''}`} title={r.article?.headline || r.title} action={<StatusChip status={r.status} />} />
      {r.comment && r.status === 'Sent back' && <Alert severity="warning" sx={{ mb: 2 }}>Approver comment: {r.comment}</Alert>}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
    </>
  );

  // ---------- Faculty: review and edit (step 6) ----------
  if (faculty && ['Needs review', 'Sent back'].includes(r.status)) {
    return (
      <>
        {header}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0,1fr) 360px' }, gap: 3, alignItems: 'start' }}>
          <Paper sx={{ minWidth: 0 }}>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, borderBottom: `1px solid ${brand.line}` }} variant="scrollable">
              <Tab label="Article" /><Tab label="Header image" /><Tab label="Preview on CIS News" />
            </Tabs>
            <Box sx={{ p: 2.5 }}>
              {tab === 0 && !editing && (
                <Stack spacing={2}>
                  <Typography color="text.secondary" fontSize={14}>Click any sentence to see where it came from.</Typography>
                  <Legend />
                  <Box>
                    <Typography variant="overline" color="text.secondary">Summary</Typography>
                    <Typography sx={{ fontSize: 16 }}>{r.article.summary}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="overline" color="text.secondary">Article body</Typography>
                    <SentenceView sentences={r.sentences} selected={sel} onSelect={setSel} onFix={fix} />
                  </Box>
                  <Box>
                    <Typography variant="overline" color="text.secondary">Call to action</Typography>
                    <Typography>{r.article.cta}</Typography>
                  </Box>
                </Stack>
              )}
              {tab === 0 && editing && (
                <Stack spacing={2}>
                  <TextField id="headline" label="Headline" value={draft.headline} onChange={(e) => setDraft({ ...draft, headline: e.target.value })} fullWidth />
                  <TextField id="summary" label="Summary" value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} fullWidth multiline minRows={2} />
                  <TextField id="body" label="Article body" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} fullWidth multiline minRows={6} />
                  <TextField id="cta" label="Call to action" value={draft.cta} onChange={(e) => setDraft({ ...draft, cta: e.target.value })} fullWidth />
                  <Typography fontSize={12} color="text.secondary">Saving creates a new version, and only the changed sentences are checked again.</Typography>
                </Stack>
              )}
              {tab === 1 && (
                <Stack spacing={1.5}>
                  <TemplateCanvas template={r.template ?? 0} headline={r.graphicHeadline || r.article.headline} photo />
                  <TextField id="alt" label="Alt text (read by screen readers)" value={draft.altText || ''} onChange={(e) => setDraft({ ...draft, altText: e.target.value })} fullWidth multiline />
                  <Typography fontSize={12} color="text.secondary">Rendered by the server at 1200 × 630 px. Logo bar, colors and fonts locked.</Typography>
                </Stack>
              )}
              {tab === 2 && <NewsPreview request={{ ...r, article: draft }} />}
            </Box>
            <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap alignItems="center" sx={{ px: 2.5, pb: 2.5 }}>
              {editing || JSON.stringify(draft) !== JSON.stringify(r.article) ? (
                <>
                  <Button variant="contained" disabled={!!busy} onClick={() => run('save', () => api.saveDraft(r.requestId, draft), 'Saved and checked again', () => setEditing(false))}>{busy === 'save' ? 'Checking…' : 'Save and re-check'}</Button>
                  <Button color="inherit" onClick={() => { setDraft(r.article); setEditing(false); }}>Cancel</Button>
                </>
              ) : (
                <>
                  <Button variant="outlined" color="inherit" onClick={() => { setTab(0); setEditing(true); }}>Edit text</Button>
                  <Button variant="outlined" color="inherit" onClick={() => setToast('In the full system, this asks Claude for a new version with the same facts and rules.')}>Rewrite with a different angle</Button>
                  {/* No Approver step: on success the request comes back Published and the Published screen below renders. */}
                  <Button variant="contained" size="large" disabled={r.blocked || !!busy} onClick={() => run('submit', () => api.submit(r.requestId), 'Published to CIS News')}>{busy === 'submit' ? 'Publishing…' : 'Publish to CIS News'}</Button>
                  {r.blocked && <Typography fontSize={13} color="error.main" fontWeight={700}>Fix the red sentence to publish</Typography>}
                </>
              )}
            </Stack>
          </Paper>
          <Stack spacing={3} sx={{ minWidth: 0 }}>
            <Paper sx={{ p: 2.5 }}><ChecksList checks={r.checks} /></Paper>
            <TracePanel trace={r.trace} animate={!!state?.fresh} />
          </Stack>
        </Box>
        <Snackbar open={!!toast} autoHideDuration={3500} onClose={() => setToast('')} message={toast} />
      </>
    );
  }

  // ---------- Published (straight after "Publish to CIS News"), scheduled, or waiting ----------
  return (
    <>
      {header}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0,1fr) 360px' }, gap: 3, alignItems: 'start' }}>
        <Stack spacing={2} sx={{ minWidth: 0 }}>
          {r.status === 'Published' && <Alert severity="success">Live on the CIS News website{r.publishOn ? ` since ${r.publishOn}` : ''}.</Alert>}
          {r.status === 'Scheduled' && <Alert severity="success">Scheduled to go live on the CIS News website on {r.publishOn}.</Alert>}
          {r.article
            ? <NewsPreview request={r} />
            : <Alert severity="info">This request has no draft yet. The article is created after the key facts are confirmed. If that step didn't finish, start a new request.</Alert>}
        </Stack>
        <Stack spacing={3}>{r.fingerprint && <Fingerprint value={r.fingerprint} />}{r.trace?.length > 0 && <TracePanel trace={r.trace} />}</Stack>
      </Box>
      <Snackbar open={!!toast} autoHideDuration={3500} onClose={() => setToast('')} message={toast} />
    </>
  );
}
