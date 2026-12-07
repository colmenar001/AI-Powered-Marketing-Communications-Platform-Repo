import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Alert, Box, Button, Paper, Snackbar, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import PageHeader from '../components/PageHeader';
import StepBar from '../components/StepBar';
import StatusChip from '../components/StatusChip';
import SentenceView, { Legend } from '../components/SentenceView';
import ChecksList from '../components/ChecksList';
import TracePanel from '../components/TracePanel';
import NewsPreview from '../components/NewsPreview';
import ServerGraphic from '../components/ServerGraphic';
import PostKit from '../components/PostKit';
import TemplateEditor from '../components/template/TemplateEditor';
import { api } from '../api';
import { useAuth } from '../auth';
import { brand, fonts } from '../theme';

const STEP = { 'Needs review': 5, 'Sent back': 5, 'In review': 6, Approved: 7, Scheduled: 7, Published: 7, Posted: 7 };
// Local date (not UTC), so "Publish now" sends today's date in the evening too.
const today = () => new Date().toLocaleDateString('en-CA');

function Fingerprint({ value }) {
  return (
    <Paper sx={{ p: 2, bgcolor: brand.band }}>
      <Typography variant="h6">Approved version locked</Typography>
      <Typography fontSize={14} color="text.secondary">Any change from here on sends the post back for approval.</Typography>
      <Typography sx={{ fontFamily: fonts.mono, fontSize: 12, wordBreak: 'break-all', mt: 1 }}>SHA-256 · {value}</Typography>
    </Paper>
  );
}

// The preview of a finished post. Instagram posts also get the ready-to-post panel (image, caption, hashtags),
// because the system never posts to Instagram itself: a person does, from these files.
function FinishedPost({ r }) {
  return (
    <>
      <NewsPreview request={r} />
      {r.channel === 'instagram' && r.article && <PostKit request={r} />}
    </>
  );
}

export default function Request() {
  const { id } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [r, setR] = useState(null);
  const [tab, setTab] = useState(0);
  const [sel, setSel] = useState(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [comment, setComment] = useState('');
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  useEffect(() => { api.getRequest(id).then((x) => { setR(x); setDraft(x.article); }).catch((e) => setError(e.message)); }, [id]);

  if (error && !r) return <Alert severity="error">{error}</Alert>;
  if (!r) return <Typography color="text.secondary">Loading…</Typography>;

  const faculty = user.role === 'FACULTY';
  const personal = r.destination === 'personal';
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
      <PageHeader eyebrow={`Request #${r.requestId} · ${r.contentType} · ${personal ? 'Your own accounts' : r.channel === 'instagram' ? 'Instagram' : 'Website'}${r.audience ? ` · for ${r.audience}` : ''}${r.version ? ` · version ${r.version}` : ''}`} title={r.article?.headline || r.title} action={<StatusChip status={r.status} />} />
      {r.siblings?.length > 0 && (
        <Alert severity="info" sx={{ mb: 2 }} action={null}>
          This source also produced {r.siblings.length} other post{r.siblings.length > 1 ? 's' : ''}, one per audience. Each is checked and approved on its own:{' '}
          {r.siblings.map((s) => <Button key={s.requestId} size="small" onClick={() => navigate(`/requests/${s.requestId}`)}>{s.audience || `#${s.requestId}`}</Button>)}
        </Alert>
      )}
      {personal && r.status !== 'Posted' && <Alert severity="info" sx={{ mb: 2 }}>This post is for your own social media accounts, so it does not need approval. The system never posts for you: copy the text and post it yourself.</Alert>}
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
              <Tab label="Article" /><Tab label={r.channel === 'instagram' ? 'Post image' : 'Header image'} /><Tab label={r.channel === 'instagram' ? 'Preview on Instagram' : 'Preview on CIS News'} />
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
                    <Typography variant="overline" color="text.secondary">{r.channel === 'instagram' ? 'Caption' : 'Article body'}</Typography>
                    <SentenceView sentences={r.sentences} selected={sel} onSelect={setSel} onFix={fix} />
                  </Box>
                  <Box>
                    <Typography variant="overline" color="text.secondary">{r.channel === 'instagram' ? 'Hashtags' : 'Call to action'}</Typography>
                    <Typography sx={r.channel === 'instagram' ? { color: '#00376B', fontWeight: 600 } : undefined}>{r.article.cta}</Typography>
                  </Box>
                </Stack>
              )}
              {tab === 0 && editing && (
                <Stack spacing={2}>
                  <TextField id="headline" label="Headline" value={draft.headline} onChange={(e) => setDraft({ ...draft, headline: e.target.value })} fullWidth />
                  <TextField id="summary" label="Summary" value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} fullWidth multiline minRows={2} />
                  <TextField id="body" label={r.channel === 'instagram' ? 'Caption' : 'Article body'} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} fullWidth multiline minRows={6} />
                  <TextField id="cta" label={r.channel === 'instagram' ? 'Hashtags' : 'Call to action'} value={draft.cta} onChange={(e) => setDraft({ ...draft, cta: e.target.value })} fullWidth />
                  <Typography fontSize={12} color="text.secondary">Saving creates a new version, and only the changed sentences are checked again.</Typography>
                </Stack>
              )}
              {tab === 1 && r.layoutId && (
                <Stack spacing={2}>
                  {/* Template system (FR-3): the generated design, editable here; the server re-checks and renders it. */}
                  <TemplateEditor request={r} onSaved={() => api.getRequest(r.requestId).then(setR).catch(() => {})} />
                  <TextField id="alt" label="Alt text (read by screen readers)" value={draft.altText || ''} onChange={(e) => setDraft({ ...draft, altText: e.target.value })} fullWidth multiline
                    helperText="Describe the photo and the headline. Saved with the article text (Save and re-check)." />
                </Stack>
              )}
              {tab === 1 && !r.layoutId && (
                <Stack spacing={1.5}>
                  <ServerGraphic request={r} version={r.version} />
                  <TextField id="alt" label="Alt text (read by screen readers)" value={draft.altText || ''} onChange={(e) => setDraft({ ...draft, altText: e.target.value })} fullWidth multiline />
                  <Typography fontSize={12} color="text.secondary">Rendered by the server at {r.templateSpec ? `${r.templateSpec.width} × ${r.templateSpec.height}` : r.channel === 'instagram' ? '1080 × 1080' : '1200 × 630'} px from an older template. Logo bar, colors and fonts locked.</Typography>
                  <Button variant="outlined" sx={{ alignSelf: 'flex-start' }} onClick={() => run('png', async () => {
                    const blob = await api.graphicPng(r.requestId);
                    const a = document.createElement('a');
                    a.href = URL.createObjectURL(blob); a.download = `request-${r.requestId}-graphic.png`; a.click();
                    URL.revokeObjectURL(a.href);
                    return r;
                  }, 'Graphic downloaded')}>Download PNG</Button>
                </Stack>
              )}
              {tab === 2 && <NewsPreview request={{ ...r, article: draft }} />}
              {tab === 2 && r.channel === 'instagram' && <PostKit request={{ ...r, article: draft }} />}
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
                  <Button variant="contained" size="large" disabled={r.blocked || !!busy} onClick={() => run('submit', () => api.submit(r.requestId), personal ? 'Ready to post. No approval needed.' : 'Sent to the Approver', personal ? undefined : () => navigate('/'))}>{personal ? 'Finish (no approval needed)' : 'Submit for approval'}</Button>
                  {r.blocked && <Typography fontSize={13} color="error.main" fontWeight={700}>Fix the blocking issue (a red sentence or the graphic's checks) to submit</Typography>}
                </>
              )}
            </Stack>
          </Paper>
          <Stack spacing={3} sx={{ minWidth: 0 }}>
            <Paper sx={{ p: 2.5 }}><ChecksList checks={r.checks} title="Article checks" /></Paper>
            {r.layoutId && r.graphicChecks?.length > 0 && <Paper sx={{ p: 2.5 }}><ChecksList checks={r.graphicChecks} title="Graphic checks" /></Paper>}
            <TracePanel trace={r.trace} animate={!!state?.fresh} />
          </Stack>
        </Box>
        <Snackbar open={!!toast} autoHideDuration={3500} onClose={() => setToast('')} message={toast} />
      </>
    );
  }

  // ---------- Approver: review beside the source (step 7) ----------
  if (user.role === 'APPROVER' && r.status === 'In review') {
    return (
      <>
        {header}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0,0.8fr) minmax(0,1.2fr)' }, gap: 3, alignItems: 'start' }}>
          <Paper sx={{ p: 2.5 }}>
            <Typography variant="h6" sx={{ mb: 1.5 }}>Source and confirmed facts</Typography>
            <Stack spacing={1.25}>
              {r.facts.map((f) => (
                <Box key={f.key}>
                  <Typography sx={{ fontFamily: fonts.mono, fontSize: 11.5, color: 'text.secondary' }}>{f.key.toUpperCase()} · {f.source}</Typography>
                  <Typography fontSize={14.5}>{f.value}</Typography>
                </Box>
              ))}
            </Stack>
          </Paper>
          <Stack spacing={3} sx={{ minWidth: 0 }}>
            <Paper sx={{ p: 2.5 }}>
              <Typography variant="h6" sx={{ mb: 1 }}>Website draft{r.version ? ` · version ${r.version}` : ''}</Typography>
              <Legend />
              <Box sx={{ mt: 1.5 }}><SentenceView sentences={r.sentences || []} selected={sel} onSelect={setSel} /></Box>
            </Paper>
            <Paper sx={{ p: 2.5 }}><ChecksList checks={r.checks || []} title="Article checks" /></Paper>
            <Paper sx={{ p: 2.5 }}>
              <Typography variant="h6" sx={{ mb: 1.5 }}>{r.channel === 'instagram' ? 'Post image' : 'Header image'}</Typography>
              <ServerGraphic request={r} version={r.version} />
              {r.graphicChecks?.length > 0 && <Box sx={{ mt: 2 }}><ChecksList checks={r.graphicChecks} title="Graphic checks" /></Box>}
            </Paper>
            <Paper sx={{ p: 2.5 }}>
              <TextField id="comment" label="Comments to the faculty member (optional)" value={comment} onChange={(e) => setComment(e.target.value)} fullWidth multiline minRows={2} />
              <Stack direction="row" spacing={1.5} sx={{ mt: 2 }} flexWrap="wrap" useFlexGap>
                <Button variant="outlined" color="inherit" disabled={!!busy} onClick={() => run('back', () => api.sendBack(r.requestId, comment), 'Sent back to the faculty member', () => navigate('/approvals'))}>Send back</Button>
                <Button variant="contained" size="large" disabled={!!busy || r.blocked} onClick={() => run('approve', () => api.approve(r.requestId, user.role, comment), 'Approved. The faculty member was emailed.')}>{busy === 'approve' ? 'Approving…' : 'Approve'}</Button>
              </Stack>
            </Paper>
          </Stack>
        </Box>
        <Snackbar open={!!toast} autoHideDuration={3500} onClose={() => setToast('')} message={toast} />
      </>
    );
  }

  // ---------- Own accounts: copy the text, post it yourself, mark it posted ----------
  if (r.status === 'Approved' && personal) {
    const copyText = `${r.article.headline}\n\n${r.article.body}\n\n${r.article.cta}`;
    return (
      <>
        {header}
        <Paper sx={{ p: 2.5, maxWidth: 760 }}>
          <Typography variant="h6" sx={{ mb: 1 }}>Post it on your {r.channel === 'instagram' ? 'Instagram' : 'own accounts'}</Typography>
          {r.channel === 'instagram'
            ? <Box sx={{ mb: 2 }}><FinishedPost r={r} /></Box>
            : <Typography sx={{ whiteSpace: 'pre-wrap', fontSize: 15, mb: 2 }}>{copyText}</Typography>}
          <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
            {r.channel !== 'instagram' && <Button variant="outlined" color="inherit" onClick={() => navigator.clipboard?.writeText(copyText).then(() => setToast('Copied. Paste it into your post.'))}>Copy text</Button>}
            <Button variant="contained" size="large" disabled={!!busy} onClick={() => run('pub', () => api.publish(r.requestId, today()), 'Marked as posted')}>Mark as posted</Button>
          </Stack>
          <Typography fontSize={12} color="text.secondary" sx={{ mt: 1.5 }}>This post is not added to the official CIS News site. To post on an official department or college page, make a new request and choose "Official pages".</Typography>
        </Paper>
        <Snackbar open={!!toast} autoHideDuration={3500} onClose={() => setToast('')} message={toast} />
      </>
    );
  }

  // ---------- Approved: faculty picks the publish date (step 8) ----------
  if (r.status === 'Approved') {
    return (
      <>
        {header}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0,1fr) 360px' }, gap: 3, alignItems: 'start' }}>
          <Stack spacing={3} sx={{ minWidth: 0 }}>
            <Paper sx={{ overflow: 'hidden' }}>
              <Box sx={{ bgcolor: brand.band, px: 2, py: 1.25, fontSize: 13, color: 'text.secondary', display: 'grid' }}>
                <b style={{ color: brand.ink }}>From: CIS Content Studio</b><span>To: {r.owner}</span><span>Subject: Your {r.channel === 'instagram' ? 'Instagram' : 'Website'} post was approved</span>
              </Box>
              <Typography sx={{ p: 2, fontSize: 14 }}>Your post "{r.article.headline}" was approved{r.comment ? `: "${r.comment}"` : ''}. {r.channel === 'instagram' ? 'Use the Ready to post panel below to save the image and caption, then post it on Instagram yourself.' : 'Pick a date and it goes live on the CIS News website.'}</Typography>
            </Paper>
            {r.channel === 'instagram' ? (
              <Alert severity="success">Approved for Instagram. The system never posts to social media for you, so the image and caption are ready below.</Alert>
            ) : faculty ? (
              <Paper sx={{ p: 2.5 }}>
                <Typography variant="h6" sx={{ mb: 1.5 }}>Publish on CIS News</Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
                  <TextField id="date" type="date" label="Publish date" value={date} onChange={(e) => setDate(e.target.value)} InputLabelProps={{ shrink: true }} inputProps={{ min: today() }} />
                  <Button variant="contained" size="large" disabled={!!busy} onClick={() => run('pub', () => api.publish(r.requestId, date), date === today() ? 'Published to CIS News' : 'Scheduled for CIS News')}>
                    {date === today() ? 'Publish now' : 'Schedule'}
                  </Button>
                </Stack>
                <Typography fontSize={12} color="text.secondary" sx={{ mt: 1.5 }}>The system checks the approval fingerprint again before publishing. It never posts to social media.</Typography>
              </Paper>
            ) : <Alert severity="success">Approved. The faculty member now picks the publish date.</Alert>}
            <FinishedPost r={r} />
          </Stack>
          <Stack spacing={3}><Fingerprint value={r.fingerprint} /><TracePanel trace={r.trace} /></Stack>
        </Box>
        <Snackbar open={!!toast} autoHideDuration={3500} onClose={() => setToast('')} message={toast} />
      </>
    );
  }

  // ---------- Published, scheduled, or waiting ----------
  return (
    <>
      {header}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0,1fr) 360px' }, gap: 3, alignItems: 'start' }}>
        <Stack spacing={2} sx={{ minWidth: 0 }}>
          {r.status === 'In review' && <Alert severity="info">With the Approver. You'll get an email when it's approved or sent back.</Alert>}
          {r.status === 'Published' && <Alert severity="success">Live on the CIS News website{r.publishOn ? ` since ${r.publishOn}` : ''}.</Alert>}
          {r.status === 'Posted' && <Alert severity="success">Marked as posted on your own accounts{r.publishOn ? ` on ${r.publishOn}` : ''}. It is not on the official CIS News site.</Alert>}
          {r.status === 'Scheduled' && <Alert severity="success">Scheduled to go live on the CIS News website on {r.publishOn}.</Alert>}
          {r.article
            ? <FinishedPost r={r} />
            : <Alert severity="info">This request has no draft yet. The article is created after the key facts are confirmed. If that step didn't finish, start a new request.</Alert>}
        </Stack>
        <Stack spacing={3}>{r.fingerprint && <Fingerprint value={r.fingerprint} />}{r.trace?.length > 0 && <TracePanel trace={r.trace} />}</Stack>
      </Box>
      <Snackbar open={!!toast} autoHideDuration={3500} onClose={() => setToast('')} message={toast} />
    </>
  );
}
