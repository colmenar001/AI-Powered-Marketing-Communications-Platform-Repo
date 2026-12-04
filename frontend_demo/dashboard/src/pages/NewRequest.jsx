import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Checkbox, Chip, IconButton, LinearProgress, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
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
import TemplateCanvas, { TemplateThumb } from '../components/TemplateCanvas';
import TracePanel from '../components/TracePanel';
import { api, USE_MOCK } from '../api';
import { SAMPLE_FILES } from '../api/mock';
import { preparePhoto } from '../lib-photo';
import { useAuth } from '../auth';
import { brand, fonts } from '../theme';

const CHANNELS = [
  { id: 'website', name: 'Website', d: 'News article on the CIS News site', icon: <LanguageIcon />, live: true,
    gets: ['Headline, summary and full article', 'Header graphic made from a template', 'Published on the CIS News site after approval'] },
  { id: 'instagram', name: 'Instagram', d: 'Square graphic, caption and hashtags', icon: <PhotoCameraOutlinedIcon />, live: true,
    gets: ['A ready-to-post graphic (PNG) from a template', 'A caption in the voice of the department', 'Hashtags, always included', 'One tap to copy, download or share. You post it yourself'] },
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

export default function NewRequest() {
  const { user } = useAuth();
  const { state } = useLocation();
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({ type: state?.type || 'Research paper', audience: ['Industry and alumni'], destination: 'Official pages', goal: 'Share a finding', tone: 'Professional', media: 'Yes', focus: '' });
  const [channel, setChannel] = useState('website');   // one channel per request: website or instagram
  const [allTemplates, setAllTemplates] = useState([]);   // whatever the server lists as active: as many as the Admin has added
  const templates = allTemplates.filter((x) => x.channel === channel);
  const [clubs, setClubs] = useState([]);
  useEffect(() => { api.listClubs().then(setClubs).catch(() => {}); }, []);
  const [template, setTemplate] = useState(1);   // a template id from the server
  const selected = templates.find((x) => x.id === template);
  const [headline, setHeadline] = useState('Smaller AI models, smarter edge devices');
  const [photo, setPhoto] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);   // the real photo, uploaded with the other files
  const [photoUrl, setPhotoUrl] = useState('');
  const photoRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [req, setReq] = useState(null);
  const [facts, setFacts] = useState([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);   // a file is being dragged over the drop zone
  const needsGraphic = channel === 'instagram' || answers.media === 'Yes';   // Instagram always has a graphic

  // Templates are managed by the Admin, so the picker shows whatever the server says is active.
  useEffect(() => { api.listTemplates().then((t) => { if (t.length) setAllTemplates(t); }).catch(() => {}); }, []);
  // Switching channel switches the template list; keep the choice only if it belongs to the new channel.
  useEffect(() => { if (templates.length && !templates.some((x) => x.id === template)) setTemplate(templates[0].id); }, [channel, allTemplates]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (n) => { setError(''); setStep(n); window.scrollTo({ top: 0 }); };

  const toggle = (q, v) => setAnswers((a) => {
    if (!q.multi) return { ...a, [q.key]: v };
    const on = a[q.key].includes(v);
    if (!on && q.max && a[q.key].length >= q.max) return a;   // at most 3 audiences, each one is a separate post
    return { ...a, [q.key]: on ? a[q.key].filter((x) => x !== v) : [...a[q.key], v] };
  });

  const pickPhoto = async (f) => {
    if (!f) return;
    try {
      const ready = await preparePhoto(f);   // applies the phone's rotation, converts to JPEG and shrinks large photos
      setError(''); if (photoUrl) URL.revokeObjectURL(photoUrl);
      setPhotoFile(ready); setPhotoUrl(URL.createObjectURL(ready)); setPhoto(true);
    } catch (e) { setError(e.message); }
  };
  const clearPhoto = () => { if (photoUrl) URL.revokeObjectURL(photoUrl); setPhotoFile(null); setPhotoUrl(''); setPhoto(false); };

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
      const r = await api.createRequest({ answers: channel === 'instagram' ? { ...answers, media: 'Yes' } : answers, channels: [channel], template, headline, files: [...(useSample ? await sampleFiles() : files), ...(photoFile ? [photoFile] : [])], owner: user.email });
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
          <PageHeader title="Choose and edit a" accent="Template" subtitle="The templates come from Gannon Marketing and are kept up to date by the Admin. You can change the photo and headline; the layout, colors and footer belong to the template." />
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 1.25, mb: 3 }}>
            {templates.map((t, i) => (
              <Box key={t.id} component="button" type="button" aria-pressed={template === t.id} onClick={() => setTemplate(t.id)}
                sx={{ p: 0.75, border: `2px solid ${template === t.id ? brand.maroon : brand.line}`, bgcolor: '#fff', cursor: 'pointer', display: 'grid', gap: 0.5, font: 'inherit', fontSize: 11.5, textAlign: 'center', '&:focus-visible': { outline: `2px solid ${brand.maroon}`, outlineOffset: 2 } }}>
                <TemplateThumb template={t} />{t.name}
              </Box>
            ))}
          </Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0,1.4fr) minmax(0,1fr)' }, gap: 3 }}>
            <Box sx={{ minWidth: 0 }}>
              {selected ? <TemplateCanvas template={selected} maxWidth={selected.width <= selected.height * 1.3 ? 460 : undefined} headline={headline} photo={photoUrl || photo} />
                : <Alert severity="warning">There is no template for this channel yet. Ask the Admin to add one.</Alert>}
              <Typography fontSize={12} color="text.secondary" sx={{ mt: 1 }}>{selected ? `${selected.width} × ${selected.height} px · Footer and colors come from the template` : ''}</Typography>
            </Box>
            <Stack spacing={2}>
              <TextField id="headline" label="Headline on graphic" value={headline} onChange={(e) => setHeadline(e.target.value.slice(0, 60))} helperText={`${headline.length} / 60 characters`} fullWidth />
              {selected?.layout !== 'text-only' ? (
                <Box>
                  <input ref={photoRef} type="file" hidden accept="image/*" onChange={(e) => { pickPhoto(e.target.files[0]); e.target.value = ''; }} />
                  <Box onClick={() => !photoFile && photoRef.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pickPhoto(e.dataTransfer.files[0]); }}
                    sx={{ border: `2px dashed ${photoFile ? brand.maroon : '#b9b3ad'}`, borderRadius: 2, bgcolor: photoFile ? '#fff' : brand.band, p: 1.5, cursor: photoFile ? 'default' : 'pointer' }}>
                    {photoFile ? (
                      <Stack direction="row" spacing={1.5} alignItems="center">
                        <Box component="img" src={photoUrl} alt="Your photo" sx={{ width: 64, height: 64, objectFit: 'cover', borderRadius: selected?.photoShape === 'square' ? 1.5 : '50%', border: `1px solid ${brand.line}` }} />
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography fontWeight={700} fontSize={14} noWrap>{photoFile.name}</Typography>
                          <Typography fontSize={12} color="text.secondary">{kb(photoFile.size)} · ready</Typography>
                        </Box>
                        <Button size="small" color="inherit" onClick={() => photoRef.current?.click()}>Replace</Button>
                        <IconButton size="small" aria-label="Remove photo" onClick={clearPhoto}><CloseIcon fontSize="small" /></IconButton>
                      </Stack>
                    ) : (
                      <Stack alignItems="center" spacing={0.5} sx={{ py: 1.5, textAlign: 'center' }}>
                        <AddPhotoAlternateOutlinedIcon sx={{ color: brand.maroon, fontSize: 30 }} />
                        <Typography fontWeight={700} fontSize={14}>Upload photo (JPG or PNG)</Typography>
                        <Typography fontSize={12} color="text.secondary">Choose from your device or drag it here. Phone photos work too.</Typography>
                      </Stack>
                    )}
                  </Box>
                  <Typography fontSize={12} color="text.secondary" sx={{ mt: 1 }}>{`Cropped to a ${selected?.photoShape === 'square' ? 'rounded square' : 'circle'} and sent with your other files. Without a photo the graphic keeps the dashed placeholder.`}</Typography>
                </Box>
              ) : <Alert severity="info">This template is text only, so no photo is used.</Alert>}
              <Box sx={{ p: 2, bgcolor: brand.band, borderRadius: 2, borderLeft: `4px solid ${brand.gold}` }}>
                <Typography fontFamily={fonts.heading} fontWeight={700} fontSize={14} sx={{ textTransform: 'uppercase', mb: 1 }}>Checklist for this graphic</Typography>
                <Stack spacing={0.75}>
                  <Req ok={!!selected}>Template chosen{selected ? `: ${selected.name}` : ''}</Req>
                  <Req ok={!!selected}>{selected ? `Size ${selected.width} × ${selected.height} px` : 'Size set by the template'}</Req>
                  <Req ok={headline.trim().length >= 5}>Headline of 5 to 60 characters ({headline.length})</Req>
                  {selected?.layout !== 'text-only' && <Req ok={!!photoFile}>{photoFile ? 'Photo added' : 'Photo added (optional, a placeholder shows without one)'}</Req>}
                  <Req ok>Colors and contrast checked by the template</Req>
                </Stack>
              </Box>
            </Stack>
          </Box>
          <Nav onBack={() => go(1)} onNext={() => go(3)} disabled={!selected || headline.trim().length < 5} hint={headline.trim().length < 5 ? 'Write a headline of at least 5 characters' : ''} />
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
                  {channel === 'instagram' && <Req ok={!!photoFile}>{photoFile ? `Instagram photo ready: ${photoFile.name}` : 'Instagram photo: added on the Template step'}</Req>}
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
