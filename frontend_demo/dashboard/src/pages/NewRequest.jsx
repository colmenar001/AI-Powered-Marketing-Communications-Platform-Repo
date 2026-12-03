import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Checkbox, Chip, Paper, Stack, TextField, Typography } from '@mui/material';
import LanguageIcon from '@mui/icons-material/Language';
import PhotoCameraOutlinedIcon from '@mui/icons-material/PhotoCameraOutlined';
import WorkOutlineIcon from '@mui/icons-material/WorkOutline';
import SchoolOutlinedIcon from '@mui/icons-material/SchoolOutlined';
import CheckIcon from '@mui/icons-material/Check';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import PageHeader from '../components/PageHeader';
import StepBar from '../components/StepBar';
import TemplateCanvas, { TEMPLATES, TemplateThumb } from '../components/TemplateCanvas';
import TracePanel from '../components/TracePanel';
import { api, USE_MOCK } from '../api';
import { SAMPLE_FILES } from '../api/mock';
import { useAuth } from '../auth';
import { brand, fonts } from '../theme';

const CHANNELS = [
  { id: 'website', name: 'Website', d: 'News article on the CIS News site', icon: <LanguageIcon />, live: true },
  { id: 'instagram', name: 'Instagram', d: 'Graphic, caption and hashtags', icon: <PhotoCameraOutlinedIcon /> },
  { id: 'linkedin', name: 'LinkedIn & X', d: 'Professional post plus a short X version', icon: <WorkOutlineIcon /> },
  { id: 'handshake', name: 'Handshake', d: 'Event or opportunity listing for students', icon: <SchoolOutlinedIcon /> },
];

const QUESTIONS = [
  { key: 'type', label: 'What are you promoting?', opts: ['Research paper', 'Event or talk', 'Industry talk', 'Achievement', 'Course or major', 'Senior design project', 'Industry-sponsored project', 'AI-related project', 'Lab or research opening', 'Student project'] },
  { key: 'audience', label: 'Who is each post for? (pick up to 3, you get one tailored post per audience)', opts: ['College students', 'High school students', 'Faculty and staff', 'Industry and alumni', 'Parents'], multi: true, max: 3 },
  { key: 'destination', label: 'Where will this be posted?', opts: ['Official pages', 'My own accounts'], hint: 'Official department and college pages need approval. Posts for your own social media accounts do not.' },
  { key: 'goal', label: 'What should this post achieve?', opts: ['Share a finding', 'Get registrations', 'Celebrate', 'Recruit students', 'Raise awareness'] },
  { key: 'tone', label: 'Tone', opts: ['Professional', 'Celebratory', 'Friendly', 'Inviting'] },
  { key: 'media', label: 'Do you want a header image with this post?', opts: ['Yes', 'No'] },
];

const CREATING = [
  'Searching the CIS knowledge base (faculty profile, program page, past posts)',
  'Checking for similar posts in the last 90 days',
  'Writing one Website article per audience within Gannon guidelines (Claude API)',
  'Filling your template headline and photo crop',
  'Fact-checking every sentence against your paper',
  'Checking brand, length and accessibility rules',
];

const kb = (n) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

function Nav({ onBack, onNext, nextLabel = 'Continue', disabled, hint }) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 3 }}>
      {onBack && <Button variant="outlined" color="inherit" onClick={onBack}>Back</Button>}
      <Button variant="contained" size="large" onClick={onNext} disabled={disabled}>{nextLabel}</Button>
      {hint && <Typography fontSize={13} color="text.secondary">{hint}</Typography>}
    </Stack>
  );
}

export default function NewRequest() {
  const { user } = useAuth();
  const { state } = useLocation();
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({ type: state?.type || 'Research paper', audience: ['Industry and alumni'], destination: 'Official pages', goal: 'Share a finding', tone: 'Professional', media: 'Yes', focus: '' });
  const [templates, setTemplates] = useState(TEMPLATES.map((name, i) => ({ id: i + 1, name })));
  const [template, setTemplate] = useState(1);   // a template id from the server
  const [headline, setHeadline] = useState('Smaller AI models, smarter edge devices');
  const [photo, setPhoto] = useState(false);
  const [files, setFiles] = useState([]);
  const [req, setReq] = useState(null);
  const [facts, setFacts] = useState([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [error, setError] = useState('');

  // Templates are managed by the Admin, so the picker shows whatever the server says is active.
  useEffect(() => { api.listTemplates().then((t) => { const w = t.filter((x) => x.channel === 'website'); if (w.length) { setTemplates(w); setTemplate(w[0].id); } }).catch(() => {}); }, []);

  const go = (n) => { setError(''); setStep(n); window.scrollTo({ top: 0 }); };

  const toggle = (q, v) => setAnswers((a) => {
    if (!q.multi) return { ...a, [q.key]: v };
    const on = a[q.key].includes(v);
    if (!on && q.max && a[q.key].length >= q.max) return a;   // at most 3 audiences, each one is a separate post
    return { ...a, [q.key]: on ? a[q.key].filter((x) => x !== v) : [...a[q.key], v] };
  });

  const addFiles = (list) => {
    const ok = [...list].filter((f) => /\.(pdf|docx|pptx|txt|jpe?g|png)$/i.test(f.name) && f.size <= 20 * 1024 * 1024);
    if (ok.length !== list.length) setError('Some files were skipped. Use PDF, DOCX, PPTX, TXT, JPG or PNG files up to 20 MB.');
    setFiles((f) => [...f, ...ok]);
  };

  // "Use sample file" uploads the demo paper from public/sample/ (a real PDF when the backend is live).
  const sampleFiles = async () => {
    if (USE_MOCK) return SAMPLE_FILES;
    const blob = await fetch(`${import.meta.env.BASE_URL}sample/sample-research-paper.pdf`).then((r) => r.blob());
    return [new File([blob], 'sample-research-paper.pdf', { type: 'application/pdf' })];
  };

  const upload = async (useSample) => {
    setBusy(true); setError('');
    try {
      const r = await api.createRequest({ answers, channels: ['website'], template, headline, files: useSample ? await sampleFiles() : files, owner: user.email });
      setReq(r); setFacts(r.facts); setPhoto(true);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  // Step 5: animate the list while the server creates the draft.
  useEffect(() => {
    if (step !== 4 || !req) return;
    setDone(0);
    const t = setInterval(() => setDone((d) => Math.min(d + 1, CREATING.length - 1)), 420);
    api.generate(req.requestId, facts)
      .then((r) => { clearInterval(t); setDone(CREATING.length); setTimeout(() => navigate(`/requests/${r.requestId}`, { state: { fresh: true } }), 500); })
      .catch((e) => { clearInterval(t); setError(e.message); });
    return () => clearInterval(t);
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const allConfirmed = facts.length > 0 && facts.every((f) => f.confirmed);

  return (
    <>
      <StepBar current={step} />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {step === 0 && (
        <Paper sx={{ p: { xs: 2.5, md: 3.5 } }}>
          <PageHeader title="Where do you want to" accent="Share This?" subtitle="Each channel gets its own version, following its own Gannon guidelines. The Website channel is live in this version." />
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0,1fr))', lg: 'repeat(4, minmax(0,1fr))' }, gap: 1.5 }}>
            {CHANNELS.map((c) => (
              <Box key={c.id} aria-disabled={!c.live} aria-pressed={c.live} sx={{ p: 2, position: 'relative', border: `2px solid ${c.live ? brand.maroon : brand.line}`, bgcolor: c.live ? brand.maroonTint : 'transparent', opacity: c.live ? 1 : 0.55 }}>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ color: c.live ? brand.maroon : 'text.secondary' }}>
                  {c.icon}<Typography fontFamily={fonts.heading} fontWeight={700} fontSize={18} sx={{ textTransform: 'uppercase' }}>{c.name}</Typography>
                </Stack>
                <Typography fontSize={13} color="text.secondary" sx={{ mt: 0.5 }}>{c.d}</Typography>
                {c.live ? <CheckIcon sx={{ position: 'absolute', top: 10, right: 10, color: brand.maroon }} /> : <Chip size="small" label="Coming next" sx={{ mt: 1 }} />}
              </Box>
            ))}
          </Box>
          <Nav onNext={() => go(1)} />
        </Paper>
      )}

      {step === 1 && (
        <Paper sx={{ p: { xs: 2.5, md: 3.5 } }}>
          <PageHeader title="Tell us about" accent="This Post" subtitle="Choose from the options. You don't need to write instructions for the AI." />
          <Stack spacing={3}>
            {QUESTIONS.map((q) => (
              <Box key={q.key}>
                <Typography fontWeight={700} sx={{ mb: 1 }}>{q.label}</Typography>
                {q.hint && <Typography fontSize={13} color="text.secondary" sx={{ mb: 1, mt: -0.5 }}>{q.hint}</Typography>}
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  {q.opts.map((o) => {
                    const on = q.multi ? answers[q.key].includes(o) : answers[q.key] === o;
                    return (
                      <Chip
                        key={o} label={o} clickable aria-pressed={on} onClick={() => toggle(q, o)}
                        sx={{ fontSize: 14, height: 36, px: 0.5, borderRadius: 999, border: `1.5px solid ${on ? brand.maroon : brand.line}`, bgcolor: on ? brand.maroonTint : '#fff', color: on ? brand.maroon : 'text.primary', fontWeight: on ? 700 : 500 }}
                      />
                    );
                  })}
                </Stack>
              </Box>
            ))}
            <TextField id="focus" label="Optional: which item is this post about?" placeholder="For example: Team Falcon's parking app" value={answers.focus} onChange={(e) => setAnswers((a) => ({ ...a, focus: e.target.value.slice(0, 200) }))}
              helperText="Use this when your source lists several projects or items. One request covers one item." fullWidth />
          </Stack>
          <Nav onBack={() => go(0)} onNext={() => go(answers.media === 'Yes' ? 2 : 3)} disabled={answers.audience.length === 0} hint={answers.audience.length === 0 ? 'Pick at least one audience' : ''} />
        </Paper>
      )}

      {step === 2 && (
        <Paper sx={{ p: { xs: 2.5, md: 3.5 } }}>
          <PageHeader title="Choose and edit a" accent="Template" subtitle="The templates come from Gannon Marketing and are kept up to date by the Admin. You can change the photo and headline; the logo bar, colors and fonts are locked." />
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 1.25, mb: 3 }}>
            {templates.map((t, i) => (
              <Box key={t.id} component="button" type="button" aria-pressed={template === t.id} onClick={() => setTemplate(t.id)}
                sx={{ p: 0.75, border: `2px solid ${template === t.id ? brand.maroon : brand.line}`, bgcolor: '#fff', cursor: 'pointer', display: 'grid', gap: 0.5, font: 'inherit', fontSize: 11.5, textAlign: 'center', '&:focus-visible': { outline: `2px solid ${brand.maroon}`, outlineOffset: 2 } }}>
                <TemplateThumb index={i} />{t.name}
              </Box>
            ))}
          </Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0,1.4fr) minmax(0,1fr)' }, gap: 3 }}>
            <Box sx={{ minWidth: 0 }}>
              <TemplateCanvas name={templates.find((t) => t.id === template)?.name} headline={headline} photo={photo} />
              <Typography fontSize={12} color="text.secondary" sx={{ mt: 1 }}>Website header size · 1200 × 630 px · Logo bar, colors and fonts locked</Typography>
            </Box>
            <Stack spacing={2}>
              <TextField id="headline" label="Headline on graphic" value={headline} onChange={(e) => setHeadline(e.target.value.slice(0, 60))} helperText={`${headline.length} / 60 characters`} fullWidth />
              <Button variant="outlined" color="inherit" onClick={() => setPhoto(true)}>{photo ? 'Replace photo' : 'Add photo to placeholder'}</Button>
              <Alert severity="success" icon={false} sx={{ borderLeft: '3px solid #2E7D4F' }}>Contrast 9.1 : 1 · passes WCAG AA</Alert>
            </Stack>
          </Box>
          <Nav onBack={() => go(1)} onNext={() => go(3)} />
        </Paper>
      )}

      {step === 3 && (
        <Paper sx={{ p: { xs: 2.5, md: 3.5 } }}>
          <PageHeader title="Add your source" accent="Material" subtitle="Upload the paper, flyer, slides or notes. The system reads them and pulls out the facts for you." />
          {!req ? (
            <Box
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
              sx={{ border: `2px dashed ${brand.line}`, bgcolor: brand.band, p: 3, display: 'grid', gap: 1.5, justifyItems: 'start' }}
            >
              <Stack direction="row" spacing={1} alignItems="center"><UploadFileIcon sx={{ color: brand.maroon }} /><Typography fontWeight={700}>Drag files here (PDF, DOCX, PPTX, TXT, JPG, PNG · up to 20 MB each)</Typography></Stack>
              {files.map((f) => <Typography key={f.name} sx={{ fontFamily: fonts.mono, fontSize: 13 }}>{f.name} · {kb(f.size)}</Typography>)}
              <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
                <Button variant="outlined" color="inherit" onClick={() => fileRef.current?.click()}>Choose files</Button>
                {files.length > 0 && <Button variant="contained" onClick={() => upload(false)} disabled={busy}>{busy ? 'Reading your files…' : 'Upload and read'}</Button>}
                <Button onClick={() => upload(true)} disabled={busy}>{busy ? 'Reading…' : 'Use the sample paper'}</Button>
              </Stack>
              <input id="files" ref={fileRef} type="file" multiple hidden accept=".pdf,.docx,.pptx,.txt,.jpg,.jpeg,.png" onChange={(e) => addFiles(e.target.files)} />
            </Box>
          ) : (
            <Stack spacing={2.5}>
              <Box sx={{ border: `2px dashed ${brand.line}`, bgcolor: brand.band, p: 2 }}>
                {req.files.map((f) => <Typography key={f.name} sx={{ fontFamily: fonts.mono, fontSize: 13 }}>{f.name} · {kb(f.size)} · scanned, {f.scan}</Typography>)}
              </Box>
              <Alert severity="warning" sx={{ borderLeft: '3px solid #B26A00' }}>Privacy check: {req.privacy.note}</Alert>
              <Box>
                <Typography variant="h6">Confirm the key facts</Typography>
                <Typography fontSize={14} color="text.secondary" sx={{ mb: 1.5 }}>These are the only facts the AI is allowed to state. Fix anything that's wrong, then tick it.</Typography>
                <Stack spacing={1}>
                  {facts.map((f, i) => (
                    <Box key={f.key} sx={{ display: 'grid', gridTemplateColumns: { xs: '40px 1fr', sm: '40px 130px 1fr' }, gap: 1, alignItems: 'center' }}>
                      <Checkbox id={`fc${i}`} checked={f.confirmed} onChange={(e) => setFacts(facts.map((x, j) => (j === i ? { ...x, confirmed: e.target.checked } : x)))} inputProps={{ 'aria-label': `Confirm ${f.key}` }} />
                      <Typography component="label" htmlFor={`fv${i}`} fontSize={14} color="text.secondary">{f.key}</Typography>
                      <TextField id={`fv${i}`} size="small" value={f.value} onChange={(e) => setFacts(facts.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} sx={{ gridColumn: { xs: '2', sm: 'auto' } }} fullWidth />
                    </Box>
                  ))}
                </Stack>
              </Box>
              <TracePanel trace={req.trace} />
            </Stack>
          )}
          <Nav onBack={() => go(answers.media === 'Yes' ? 2 : 1)} onNext={() => go(4)} nextLabel="Create my posts" disabled={!allConfirmed} hint={req && !allConfirmed ? 'Confirm every fact to continue' : ''} />
        </Paper>
      )}

      {step === 4 && (
        <Paper sx={{ p: { xs: 2.5, md: 3.5 } }}>
          <PageHeader title="Creating your" accent="Post" subtitle="This usually takes under a minute. The AI is called once here; you never see or write its instructions." />
          <Stack spacing={1.25}>
            {CREATING.map((c, i) => (
              <Typography key={c} sx={{ display: 'flex', gap: 1.25, fontSize: 15, color: i < done ? 'text.primary' : 'text.secondary', fontWeight: i === done ? 700 : 400 }}>
                <Box component="span" sx={{ width: 18, color: i < done ? 'success.main' : 'text.disabled', fontWeight: 700 }}>{i < done ? '✓' : '•'}</Box>{c}
              </Typography>
            ))}
          </Stack>
        </Paper>
      )}
    </>
  );
}
