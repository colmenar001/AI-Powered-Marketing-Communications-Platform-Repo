import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Checkbox, Chip, IconButton, LinearProgress, MenuItem, Paper, Skeleton, Stack, TextField, Typography } from '@mui/material';
import LanguageIcon from '@mui/icons-material/Language';
import PhotoCameraOutlinedIcon from '@mui/icons-material/PhotoCameraOutlined';
import WorkOutlineIcon from '@mui/icons-material/WorkOutline';
import SchoolOutlinedIcon from '@mui/icons-material/SchoolOutlined';
import CheckIcon from '@mui/icons-material/Check';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import CloseIcon from '@mui/icons-material/Close';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import PageHeader from '../components/PageHeader';
import StepBar from '../components/StepBar';
import TemplateRenderer from '../components/template/TemplateRenderer';
import LayoutPicker from '../components/template/LayoutPicker';
import TracePanel from '../components/TracePanel';
import { api, USE_MOCK } from '../api';
import { SAMPLE_FILES } from '../api/mock';
import { preparePhoto } from '../lib-photo';
import { useAuth } from '../auth';
import { brand, fonts } from '../theme';

const CHANNELS = [
  { id: 'website', name: 'Website', d: 'News article on the CIS News site', icon: <LanguageIcon />, live: true,
    gets: ['Headline, summary and full article', 'Header graphic generated from a Gannon layout', 'Published on the CIS News site after approval'] },
  { id: 'instagram', name: 'Instagram', d: 'Square graphic, caption and hashtags', icon: <PhotoCameraOutlinedIcon />, live: true,
    gets: ['A ready-to-post graphic (PNG) generated from a Gannon layout', 'A caption in the voice of the department', 'Hashtags, always included', 'One tap to copy, download or share. You post it yourself'] },
  { id: 'linkedin', name: 'LinkedIn & X', d: 'Professional post plus a short X version', icon: <WorkOutlineIcon /> },
  { id: 'handshake', name: 'Handshake', d: 'Event or opportunity listing for students', icon: <SchoolOutlinedIcon /> },
];

const QUESTIONS = [
  { key: 'type', label: 'What are you promoting?', opts: ['Research paper', 'Event or talk', 'Industry talk', 'Achievement', 'Course', 'Major or minor', 'Senior design project', 'Industry-sponsored project', 'AI-related project', 'Lab or research opening', 'Student project'] },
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
  'Filling your layout with the headline, facts and photos',
  'Fact-checking every sentence against your paper',
  'Checking brand, length and accessibility rules',
];

const kb = (n) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : n < 1024 ? `${n} bytes` : `${Math.round(n / 1024)} KB`);

const fileIcon = (name) => (/\.(jpe?g|png)$/i.test(name) ? <ImageOutlinedIcon /> : <DescriptionOutlinedIcon />);

// A numbered card that groups related choices.
function Section({ n, title, hint, children }) {
  return (
    <Paper sx={{ p: { xs: 2, md: 2.5 }, borderLeft: `4px solid ${brand.maroon}` }}>
      <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: hint ? 0.5 : 1.5 }}>
        <Box sx={{ width: 28, height: 28, borderRadius: '50%', bgcolor: brand.maroon, color: '#fff', display: 'grid', placeItems: 'center', fontFamily: fonts.heading, fontWeight: 700, fontSize: 14, flexShrink: 0 }}>{n}</Box>
        <Typography fontWeight={700}>{title}</Typography>
      </Stack>
      {hint && <Typography fontSize={13} color="text.secondary" sx={{ mb: 1.5, ml: 5.5 }}>{hint}</Typography>}
      <Box sx={{ ml: { sm: 5.5 } }}>{children}</Box>
    </Paper>
  );
}

function Req({ ok, children }) {
  return (
    <Stack direction="row" spacing={1} alignItems="flex-start" sx={{ color: ok ? 'text.primary' : 'text.secondary' }}>
      {ok ? <CheckCircleIcon sx={{ fontSize: 20, color: 'success.main', mt: '1px' }} /> : <RadioButtonUncheckedIcon sx={{ fontSize: 20, color: 'text.disabled', mt: '1px' }} />}
      <Typography fontSize={14}>{children}</Typography>
    </Stack>
  );
}

function Nav({ onBack, onNext, nextLabel = 'Continue', disabled, hint }) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 3 }}>
      {onBack && <Button variant="outlined" color="inherit" onClick={onBack}>Back</Button>}
      <Button variant="contained" size="large" onClick={onNext} disabled={disabled}>{nextLabel}</Button>
      {hint && <Typography fontSize={13} color="text.secondary">{hint}</Typography>}
    </Stack>
  );
}

// The selected layout, large, with the faculty member's own photos and headline.
function PreviewBox({ doc, photoUrls, channel }) {
  const ref = useRef(null);
  const [w, setW] = useState(460);
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.min(e.contentRect.width, channel === 'instagram' ? 460 : 640))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [channel]);
  return (
    <Box ref={ref} sx={{ minWidth: 0 }}>
      {doc ? <TemplateRenderer doc={doc} width={w} photoUrls={photoUrls} label="Selected layout preview" />
        : <Skeleton variant="rectangular" width={w} height={channel === 'instagram' ? w : w * 0.525} />}
      <Typography fontSize={12} color="text.secondary" sx={{ mt: 1 }}>{doc ? `${doc.format.width} × ${doc.format.height} px · sample details until your facts are confirmed` : 'Loading layouts…'}</Typography>
    </Box>
  );
}

export default function NewRequest() {
  const { user } = useAuth();
  const { state } = useLocation();
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({ type: state?.type || 'Research paper', audience: ['Industry and alumni'], destination: 'Official pages', goal: 'Share a finding', tone: 'Professional', media: 'Yes', focus: '' });
  const [channel, setChannel] = useState('website');   // one channel per request: website or instagram
  const [clubs, setClubs] = useState([]);
  useEffect(() => { api.listClubs().then(setClubs).catch(() => {}); }, []);
  // Template system (FR-3): the layout is generated from channel + source type + audience + goal + number of photos.
  const [layoutId, setLayoutId] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const chosenLayout = candidates.find((c) => c.layoutId === layoutId);
  const [headline, setHeadline] = useState('Smaller AI models, smarter edge devices');
  const [photos, setPhotos] = useState([]);   // up to 3 { file, url }: the photos for the graphic, uploaded with the other files
  const photoUrls = photos.map((p) => p.url);
  const photoRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [req, setReq] = useState(null);
  const [facts, setFacts] = useState([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);   // a file is being dragged over the drop zone
  const needsGraphic = channel === 'instagram' || answers.media === 'Yes';   // Instagram always has a graphic

  const go = (n) => { setError(''); setStep(n); window.scrollTo({ top: 0 }); };

  const toggle = (q, v) => setAnswers((a) => {
    if (!q.multi) return { ...a, [q.key]: v };
    const on = a[q.key].includes(v);
    if (!on && q.max && a[q.key].length >= q.max) return a;   // at most 3 audiences, each one is a separate post
    return { ...a, [q.key]: on ? a[q.key].filter((x) => x !== v) : [...a[q.key], v] };
  });

  const addPhotos = async (list) => {
    const room = 3 - photos.length;
    if (room <= 0) { setError('A graphic holds up to 3 photos. Remove one to add another.'); return; }
    try {
      const ready = [];
      for (const f of [...list].slice(0, room)) {
        if (!/^image\//.test(f.type) && !/\.(jpe?g|png|heic)$/i.test(f.name)) continue;
        const file = await preparePhoto(f);   // applies the phone's rotation, converts to JPEG and shrinks large photos
        ready.push({ file, url: URL.createObjectURL(file) });
      }
      setError(''); setPhotos((p) => [...p, ...ready].slice(0, 3));
    } catch (e) { setError(e.message); }
  };
  const removePhoto = (i) => setPhotos((p) => { URL.revokeObjectURL(p[i].url); return p.filter((_, j) => j !== i); });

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
      const r = await api.createRequest({ answers: channel === 'instagram' ? { ...answers, media: 'Yes' } : answers, channels: [channel], headline,
        layoutId: needsGraphic ? layoutId : null, files: [...(useSample ? await sampleFiles() : files), ...(needsGraphic ? photos.map((p) => p.file) : [])], owner: user.email });
      setReq(r); setFacts(r.facts);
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

  const removeFile = (i) => setFiles((f) => f.filter((_, j) => j !== i));
  const chosen = CHANNELS.find((c) => c.id === channel);
  const allConfirmed = facts.length > 0 && facts.every((f) => f.confirmed);

  return (
    <>
      <StepBar current={step} />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {step === 0 && (
        <Paper sx={{ p: { xs: 2.5, md: 3.5 } }}>
          <PageHeader title="Where do you want to" accent="Share This?" subtitle="Each channel gets its own version, following its own Gannon guidelines. Website and Instagram are live in this version." />
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0,1fr))', lg: 'repeat(4, minmax(0,1fr))' }, gap: 2 }}>
            {CHANNELS.map((c) => {
              const on = c.live && channel === c.id;
              return (
                <Box key={c.id} component={c.live ? 'button' : 'div'} type={c.live ? 'button' : undefined} onClick={c.live ? () => setChannel(c.id) : undefined} aria-disabled={!c.live} aria-pressed={c.live ? on : false}
                  sx={{ p: 2.25, position: 'relative', textAlign: 'left', font: 'inherit', color: 'inherit', cursor: c.live ? 'pointer' : 'default', borderRadius: 2, minHeight: 150,
                    border: `2px solid ${on ? brand.maroon : brand.line}`, bgcolor: on ? brand.maroonTint : '#fff', opacity: c.live ? 1 : 0.55, boxShadow: on ? '0 6px 18px rgba(151,0,46,.15)' : 'none', transition: 'box-shadow .15s, transform .15s, border-color .15s',
                    ...(c.live && { '&:hover': { transform: 'translateY(-2px)', borderColor: brand.maroon } }), '&:focus-visible': { outline: `3px solid ${brand.gold}`, outlineOffset: 2 } }}>
                  <Box sx={{ width: 46, height: 46, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: on ? brand.maroon : brand.band, color: on ? '#fff' : brand.maroon, mb: 1.25 }}>{c.icon}</Box>
                  <Typography fontFamily={fonts.heading} fontWeight={700} fontSize={19} sx={{ textTransform: 'uppercase', lineHeight: 1.1 }}>{c.name}</Typography>
                  <Typography fontSize={13} color="text.secondary" sx={{ mt: 0.5 }}>{c.d}</Typography>
                  {c.live ? (on && <CheckIcon sx={{ position: 'absolute', top: 12, right: 12, color: brand.maroon }} />) : <Chip size="small" label="Coming next" sx={{ mt: 1.25 }} />}
                </Box>
              );
            })}
          </Box>
          <Box sx={{ mt: 3, p: 2.5, bgcolor: brand.band, borderRadius: 2, borderLeft: `4px solid ${brand.gold}` }}>
            <Typography fontFamily={fonts.heading} fontWeight={700} sx={{ textTransform: 'uppercase', mb: 1 }}>Your {chosen.name} post will include</Typography>
            <Stack spacing={0.75}>{chosen.gets.map((g) => <Req key={g} ok>{g}</Req>)}</Stack>
          </Box>
          <Nav onNext={() => go(1)} />
        </Paper>
      )}

      {step === 1 && (
        <>
          <PageHeader title="Tell us about" accent="This Post" subtitle="Choose from the options. You don't need to write instructions for the AI." />
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0,1fr) 300px' }, gap: 3, alignItems: 'start' }}>
            <Stack spacing={2}>
              {QUESTIONS.filter((q) => !(q.key === 'media' && channel === 'instagram')).map((q, n) => (
                <Section key={q.key} n={n + 1} title={q.label} hint={q.hint}>
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    {q.opts.map((o) => {
                      const on = q.multi ? answers[q.key].includes(o) : answers[q.key] === o;
                      return (
                        <Chip key={o} label={o} clickable aria-pressed={on} onClick={() => toggle(q, o)} icon={on ? <CheckIcon style={{ fontSize: 16, color: brand.maroon }} /> : undefined}
                          sx={{ fontSize: 14, height: 38, px: 0.5, borderRadius: 999, border: `1.5px solid ${on ? brand.maroon : brand.line}`, bgcolor: on ? brand.maroonTint : '#fff', color: on ? brand.maroon : 'text.primary', fontWeight: on ? 700 : 500 }} />
                      );
                    })}
                  </Stack>
                </Section>
              ))}
              {clubs.length > 0 && (
                <Section n={QUESTIONS.length - (channel === 'instagram' ? 1 : 0) + 1} title="Optional: is this for a student club?" hint="Pick the club and students will find this event on that club's page and in the events list.">
                  <TextField id="club" select label="Club" value={answers.clubId || ''} onChange={(e) => setAnswers((a) => ({ ...a, clubId: e.target.value }))} fullWidth size="small">
                    <MenuItem value="">Not for a club</MenuItem>
                    {clubs.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
                  </TextField>
                </Section>
              )}
              <Section n={QUESTIONS.length - (channel === 'instagram' ? 1 : 0) + (clubs.length > 0 ? 2 : 1)} title="Optional: which item is this post about?" hint="Use this when your source lists several projects or items. One request covers one item.">
                <TextField id="focus" label="Item" placeholder="For example: Team Falcon's parking app" value={answers.focus} onChange={(e) => setAnswers((a) => ({ ...a, focus: e.target.value.slice(0, 200) }))} fullWidth size="small" />
              </Section>
            </Stack>
            <Paper sx={{ p: 2.5, position: { lg: 'sticky' }, top: { lg: 112 }, bgcolor: brand.band }}>
              <Typography fontFamily={fonts.heading} fontWeight={700} sx={{ textTransform: 'uppercase', mb: 1.5 }}>Your choices</Typography>
              <Stack spacing={1.25} divider={<Box sx={{ borderTop: `1px solid ${brand.line}` }} />}>
                {[['Channel', chosen.name], ['Promoting', answers.type], ['Audience', answers.audience.join(', ') || 'Pick at least one'], ['Posted on', answers.destination], ['Goal', answers.goal], ['Tone', answers.tone], ...(channel === 'instagram' ? [] : [['Header image', answers.media]])].map(([k, v]) => (
                  <Box key={k}><Typography fontSize={12} color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: '.06em', fontWeight: 700 }}>{k}</Typography><Typography fontSize={14} fontWeight={600}>{v}</Typography></Box>
                ))}
              </Stack>
            </Paper>
          </Box>
          <Paper sx={{ p: { xs: 2, md: 2.5 }, mt: 3 }}>
            <Nav onBack={() => go(0)} onNext={() => go(needsGraphic ? 2 : 3)} disabled={answers.audience.length === 0} hint={answers.audience.length === 0 ? 'Pick at least one audience' : ''} />
          </Paper>
        </>
      )}

      {step === 2 && (
        <Paper sx={{ p: { xs: 2.5, md: 3.5 } }}>
          <PageHeader title="Choose your" accent="Layout" subtitle="These layouts are generated from your answers: what you are promoting, who it is for and what it should achieve. Each audience gets its own styled version, and you can edit everything after the post is written." />
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0,1.3fr) minmax(0,1fr)' }, gap: 3 }}>
            <PreviewBox doc={chosenLayout?.document} photoUrls={photoUrls} channel={channel} />
            <Stack spacing={2}>
              <TextField id="headline" label="Headline on the graphic" value={headline} onChange={(e) => setHeadline(e.target.value.slice(0, 70))} helperText={`${headline.length} / 70 characters · the AI's headline replaces this once your post is written`} fullWidth />
              <Box>
                <Typography fontWeight={700} fontSize={14} sx={{ mb: 0.75 }}>Photos for the graphic ({photos.length} of 3)</Typography>
                <input ref={photoRef} type="file" hidden multiple accept="image/*" onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
                <Box onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addPhotos(e.dataTransfer.files); }}
                  sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 1 }}>
                  {photos.map((p, i) => (
                    <Box key={p.url} sx={{ position: 'relative', aspectRatio: '1', borderRadius: 1.5, overflow: 'hidden', border: `1px solid ${brand.line}` }}>
                      <Box component="img" src={p.url} alt={`Photo ${i + 1}`} sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                      <IconButton size="small" aria-label={`Remove photo ${i + 1}`} onClick={() => removePhoto(i)} sx={{ position: 'absolute', top: 4, right: 4, bgcolor: 'rgba(255,255,255,.9)', '&:hover': { bgcolor: '#fff' } }}><CloseIcon fontSize="small" /></IconButton>
                    </Box>
                  ))}
                  {photos.length < 3 && (
                    <Box component="button" type="button" onClick={() => photoRef.current?.click()} aria-label="Add a photo"
                      sx={{ aspectRatio: '1', border: `2px dashed ${brand.maroon}`, borderRadius: 1.5, bgcolor: brand.band, cursor: 'pointer', display: 'grid', placeItems: 'center', font: 'inherit', color: brand.maroon, '&:focus-visible': { outline: `3px solid ${brand.gold}` } }}>
                      <Stack alignItems="center" spacing={0.25}><AddPhotoAlternateOutlinedIcon /><Typography fontSize={12.5} fontWeight={700}>Add photo</Typography></Stack>
                    </Box>
                  )}
                </Box>
                <Typography fontSize={12} color="text.secondary" sx={{ mt: 0.75 }}>0 to 3 photos (JPG or PNG; phone photos work too). The layout changes to fit how many you add. Use your own photos or ones you have permission to use.</Typography>
              </Box>
              <Box sx={{ p: 2, bgcolor: brand.band, borderRadius: 2, borderLeft: `4px solid ${brand.gold}` }}>
                <Typography fontFamily={fonts.heading} fontWeight={700} fontSize={14} sx={{ textTransform: 'uppercase', mb: 1 }}>Checklist for this graphic</Typography>
                <Stack spacing={0.75}>
                  <Req ok={!!chosenLayout}>Layout chosen{chosenLayout ? `: ${chosenLayout.name}` : ''}</Req>
                  <Req ok={headline.trim().length >= 5}>Headline of 5 to 70 characters ({headline.length})</Req>
                  <Req ok>{photos.length ? `${photos.length} photo${photos.length > 1 ? 's' : ''} added` : 'No photo: a type-only layout is used'}</Req>
                  <Req ok>Colors, fonts, logo and contrast come from the Gannon brand kit</Req>
                </Stack>
              </Box>
            </Stack>
          </Box>
          <Typography variant="h6" sx={{ mt: 3, mb: 1.5 }}>Pick a layout</Typography>
          <LayoutPicker channel={channel} answers={answers} headline={headline} photoUrls={photoUrls} value={layoutId} onChange={setLayoutId} onCandidates={setCandidates} />
          <Nav onBack={() => go(1)} onNext={() => go(3)} disabled={!chosenLayout || headline.trim().length < 5} hint={!chosenLayout ? 'Pick a layout' : headline.trim().length < 5 ? 'Write a headline of at least 5 characters' : ''} />
        </Paper>
      )}

      {step === 3 && (
        <Paper sx={{ p: { xs: 2.5, md: 3.5 } }}>
          <PageHeader title="Add your source" accent="Material" subtitle="Upload the paper, flyer, slides or notes. The system reads them and pulls out the facts for you." />
          {!req ? (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0,1.5fr) minmax(0,1fr)' }, gap: 3, alignItems: 'start' }}>
              <Stack spacing={2}>
                <Box
                  onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); }}
                  sx={{ border: `2px dashed ${over ? brand.maroon : '#b9b3ad'}`, bgcolor: over ? brand.maroonTint : brand.band, borderRadius: 2, p: { xs: 3, md: 4 }, display: 'grid', gap: 1.5, justifyItems: 'center', textAlign: 'center', transition: 'background .15s, border-color .15s' }}
                >
                  <Box sx={{ width: 60, height: 60, borderRadius: '50%', bgcolor: '#fff', border: `1px solid ${brand.line}`, display: 'grid', placeItems: 'center' }}><UploadFileIcon sx={{ color: brand.maroon, fontSize: 30 }} /></Box>
                  <Typography fontWeight={700} fontSize={17}>{over ? 'Drop to add' : 'Drag files here'}</Typography>
                  <Typography fontSize={13} color="text.secondary">PDF, DOCX, PPTX, TXT, JPG or PNG · up to 20 MB each</Typography>
                  <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap justifyContent="center">
                    <Button variant="outlined" color="inherit" onClick={() => fileRef.current?.click()}>Choose files</Button>
                    <Button onClick={() => upload(true)} disabled={busy}>{busy ? 'Reading…' : 'Use the sample paper'}</Button>
                  </Stack>
                  <input id="files" ref={fileRef} type="file" multiple hidden accept=".pdf,.docx,.pptx,.txt,.jpg,.jpeg,.png" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
                </Box>
                {files.length > 0 && (
                  <Stack spacing={1}>
                    {files.map((f, i) => (
                      <Stack key={`${f.name}-${i}`} direction="row" spacing={1.5} alignItems="center" sx={{ p: 1.25, border: `1px solid ${brand.line}`, borderRadius: 2, bgcolor: '#fff' }}>
                        <Box sx={{ color: brand.maroon, display: 'grid' }}>{fileIcon(f.name)}</Box>
                        <Box sx={{ flex: 1, minWidth: 0 }}><Typography noWrap fontWeight={600} fontSize={14}>{f.name}</Typography><Typography fontSize={12} color="text.secondary">{kb(f.size)}</Typography></Box>
                        <IconButton size="small" aria-label={`Remove ${f.name}`} onClick={() => removeFile(i)}><CloseIcon fontSize="small" /></IconButton>
                      </Stack>
                    ))}
                    <Box><Button variant="contained" onClick={() => upload(false)} disabled={busy}>{busy ? 'Reading your files…' : `Upload and read ${files.length} file${files.length > 1 ? 's' : ''}`}</Button></Box>
                  </Stack>
                )}
              </Stack>
              <Box sx={{ p: 2.5, bgcolor: brand.band, borderRadius: 2, borderLeft: `4px solid ${brand.gold}` }}>
                <Typography fontFamily={fonts.heading} fontWeight={700} sx={{ textTransform: 'uppercase', mb: 1.25 }}>What to upload</Typography>
                <Stack spacing={1}>
                  <Req ok={files.length > 0}>The document with the facts: a paper, flyer, slides or notes</Req>
                  <Req ok>Up to 20 MB per file, scanned for viruses on arrival</Req>
                  <Req ok>Personal details such as student IDs and emails are removed before the AI sees them</Req>
                  {needsGraphic && <Req ok>{photos.length ? `${photos.length} photo${photos.length > 1 ? 's' : ''} for the graphic, from the Layout step` : 'No photos for the graphic (added on the Layout step)'}</Req>}
                </Stack>
              </Box>
            </Box>
          ) : (
            <Stack spacing={2.5}>
              <Stack spacing={1}>
                {req.files.map((f) => (
                  <Stack key={f.name} direction="row" spacing={1.5} alignItems="center" sx={{ p: 1.25, border: `1px solid ${brand.line}`, borderRadius: 2, bgcolor: brand.band }}>
                    <Box sx={{ color: brand.maroon, display: 'grid' }}>{fileIcon(f.name)}</Box>
                    <Box sx={{ flex: 1, minWidth: 0 }}><Typography noWrap fontWeight={600} fontSize={14}>{f.name}</Typography><Typography fontSize={12} color="text.secondary">{kb(f.size)} · scanned, {f.scan}</Typography></Box>
                    <CheckCircleIcon sx={{ color: 'success.main' }} />
                  </Stack>
                ))}
              </Stack>
              <Alert severity="warning" sx={{ borderLeft: '3px solid #B26A00' }}>Privacy check: {req.privacy.note}</Alert>
              <Box>
                <Typography variant="h6">Confirm the key facts</Typography>
                <Typography fontSize={14} color="text.secondary" sx={{ mb: 1.5 }}>These are the only facts the AI is allowed to state. Fix anything that's wrong, then tick it. {facts.filter((f) => f.confirmed).length} of {facts.length} confirmed.</Typography>
                <LinearProgress variant="determinate" value={facts.length ? (facts.filter((f) => f.confirmed).length / facts.length) * 100 : 0} sx={{ mb: 1.5, height: 6, borderRadius: 3 }} />
                <Stack spacing={1}>
                  {facts.map((f, i) => (
                    <Box key={f.key} sx={{ display: 'grid', gridTemplateColumns: { xs: '40px 1fr', sm: '40px 130px 1fr' }, gap: 1, alignItems: 'center', p: 0.75, borderRadius: 2, border: `1px solid ${f.confirmed ? '#9fd0b2' : brand.line}`, bgcolor: f.confirmed ? '#f1f9f4' : '#fff' }}>
                      <Checkbox id={`fc${i}`} checked={f.confirmed} onChange={(e) => setFacts(facts.map((x, j) => (j === i ? { ...x, confirmed: e.target.checked } : x)))} inputProps={{ 'aria-label': `Confirm ${f.key}` }} />
                      <Typography component="label" htmlFor={`fv${i}`} fontSize={14} color="text.secondary" fontWeight={600}>{f.key}</Typography>
                      <TextField id={`fv${i}`} size="small" value={f.value} onChange={(e) => setFacts(facts.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} sx={{ gridColumn: { xs: '2', sm: 'auto' }, bgcolor: '#fff' }} fullWidth />
                    </Box>
                  ))}
                </Stack>
              </Box>
              <TracePanel trace={req.trace} />
            </Stack>
          )}
          <Nav onBack={() => go(needsGraphic ? 2 : 1)} onNext={() => go(4)} nextLabel="Create my posts" disabled={!allConfirmed} hint={req && !allConfirmed ? 'Confirm every fact to continue' : ''} />
        </Paper>
      )}

      {step === 4 && (
        <Paper sx={{ p: { xs: 2.5, md: 3.5 } }}>
          <PageHeader title="Creating your" accent="Post" subtitle="This usually takes under a minute. The AI is called once here; you never see or write its instructions." />
          <LinearProgress variant="determinate" value={(Math.min(done, CREATING.length) / CREATING.length) * 100} sx={{ mb: 2.5, height: 8, borderRadius: 4 }} />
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
