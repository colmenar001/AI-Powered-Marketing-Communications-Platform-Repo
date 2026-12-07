import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Paper, Skeleton, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import TodayOutlinedIcon from '@mui/icons-material/TodayOutlined';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import PageHeader from '../components/PageHeader';
import PlanDialog from '../components/PlanDialog';
import { useAuth } from '../auth';
import { api } from '../api';
import { brand, fonts } from '../theme';

const DONE = ['Published', 'Posted'];
// Two separate systems: the color says which channel, the style says how far along the post is.
// A new channel only needs one more line here.
const CHANNELS = { website: { name: 'Website', color: brand.maroon }, instagram: { name: 'Instagram', color: '#6A1B9A' }, both: { name: 'Website + Instagram', color: '#1F3A5F' } };
const STATUSES = [['idea', 'Planned idea'], ['approved', 'Approved'], ['published', 'Published']];
const channelOf = (c) => CHANNELS[c] || CHANNELS.website;
const chipStyle = (color, kind) => (kind === 'published'
  ? { backgroundColor: color, borderColor: color, textColor: '#fff' }
  : { backgroundColor: '#fff', borderColor: color, textColor: color });
// A planned item stays on the calendar until the post made from it has its own publish date.
export const openIdeas = (planned, requests) => planned.filter((p) => !requests.some((r) => r.requestId === p.requestId && r.publishOn));

export function toEvents(requests, planned = []) {
  const posts = requests.filter((r) => r.publishOn).map((r) => {
    const kind = DONE.includes(r.status) ? 'published' : 'approved';
    const channel = r.channel || 'website';
    return { id: String(r.requestId), title: kind === 'published' ? `✓ ${r.title}` : r.title, start: r.publishOn, allDay: true,
      extendedProps: { status: r.status, channel, kind }, ...chipStyle(channelOf(channel).color, kind) };
  });
  const ideas = openIdeas(planned, requests).map((p) => ({ id: `plan-${p.id}`, title: p.title, start: p.date, allDay: true,
    extendedProps: { status: 'Planned idea', channel: p.channel, kind: 'idea', planned: p }, ...chipStyle(channelOf(p.channel).color, 'idea') }));
  return [...posts, ...ideas];
}

const today = () => new Date().toISOString().slice(0, 10);
const daysFrom = (iso) => Math.round((new Date(`${iso}T12:00:00`) - new Date(`${today()}T12:00:00`)) / 864e5);
const when = (iso) => { const n = daysFrom(iso); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : n > 0 ? `In ${n} days` : `${-n} days ago`; };
const channelName = (c) => channelOf(c).name;

function Stat({ icon, label, value, color, note }) {
  return (
    <Paper sx={{ p: 2, display: 'flex', gap: 1.75, alignItems: 'center', borderTop: `4px solid ${color}` }}>
      <Box sx={{ width: 44, height: 44, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: `${color}1A`, color, flexShrink: 0 }}>{icon}</Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontFamily: fonts.heading, fontWeight: 700, fontSize: 30, lineHeight: 1 }}>{value}</Typography>
        <Typography fontSize={12.5} color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: '.05em', fontWeight: 700 }}>{label}</Typography>
        {note && <Typography fontSize={12} color="text.secondary">{note}</Typography>}
      </Box>
    </Paper>
  );
}

const markSx = (color, kind) => ({ border: `2px ${kind === 'idea' ? 'dashed' : 'solid'} ${color}`, bgcolor: kind === 'published' ? color : '#fff', color: kind === 'published' ? '#fff' : color });

function Row({ r, onOpen }) {
  const d = new Date(`${r.publishOn}T12:00:00`);
  const kind = r.idea ? 'idea' : DONE.includes(r.status) ? 'published' : 'approved';
  return (
    <Box component="button" type="button" onClick={onOpen} sx={{ all: 'unset', boxSizing: 'border-box', display: 'grid', gridTemplateColumns: '52px minmax(0,1fr)', gap: 1.5, p: 1.25, borderRadius: 2, cursor: 'pointer', width: '100%',
      '&:hover': { bgcolor: brand.maroonTint }, '&:focus-visible': { outline: `3px solid ${brand.gold}`, outlineOffset: 1 } }}>
      <Box sx={{ ...markSx(channelOf(r.channel).color, kind), borderRadius: 1.5, textAlign: 'center', py: 0.5, fontFamily: fonts.heading, textTransform: 'uppercase', lineHeight: 1 }}>
        <Box component="span" sx={{ display: 'block', fontSize: 11, letterSpacing: '.08em', fontWeight: 700 }}>{d.toLocaleString('en-US', { month: 'short' })}</Box>
        <Box component="span" sx={{ display: 'block', fontSize: 22, fontWeight: 700, mt: 0.25 }}>{d.getDate()}</Box>
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography fontWeight={700} fontSize={14.5} sx={{ lineHeight: 1.25 }}>{r.title}</Typography>
        <Typography fontSize={12} color="text.secondary" sx={{ mt: 0.5 }}>{channelName(r.channel)} · {when(r.publishOn)} · {r.status}</Typography>
      </Box>
    </Box>
  );
}

export default function Calendar() {
  const [requests, setRequests] = useState(null);
  const [error, setError] = useState('');
  const [planned, setPlanned] = useState([]);
  const [plan, setPlan] = useState(null);   // the planned item being added or edited
  const { user } = useAuth();
  const faculty = user?.role === 'FACULTY';
  const navigate = useNavigate();

  useEffect(() => {
    api.listRequests().then(setRequests).catch((e) => setError(e.message || 'Could not load the calendar.'));
    if (faculty) api.listPlanned().then(setPlanned).catch((e) => setError(e.message || 'Could not load your planned posts.'));
  }, [faculty]);

  const shown = useMemo(() => requests || [], [requests]);
  const events = useMemo(() => toEvents(shown, planned), [shown, planned]);
  const dated = shown.filter((r) => r.publishOn);
  const ideas = openIdeas(planned, shown).map((p) => ({ idea: p, requestId: `plan-${p.id}`, title: p.title, publishOn: p.date, channel: p.channel, status: 'Planned idea' }));
  // Planned ideas stay listed after their date, so an unfinished one is not forgotten.
  const upcoming = [...dated.filter((r) => !DONE.includes(r.status) && r.publishOn >= today()), ...ideas].sort((a, b) => a.publishOn.localeCompare(b.publishOn));
  const recent = dated.filter((r) => DONE.includes(r.status)).sort((a, b) => b.publishOn.localeCompare(a.publishOn)).slice(0, 4);
  const thisMonth = [...dated, ...ideas].filter((r) => r.publishOn.slice(0, 7) === today().slice(0, 7)).length;

  const open = (id) => navigate(`/requests/${id}`);
  const openRow = (r) => (r.idea ? setPlan(r.idea) : open(r.requestId));
  const reload = () => api.listPlanned().then(setPlanned);

  return (
    <>
      <PageHeader eyebrow="Plan ahead" title="Content" accent="Calendar" subtitle="Your planned ideas and every approved post, by date. Click an item to open it."
        action={<Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate('/requests/new')}>New request</Button>} />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0,1fr))', md: 'repeat(3, minmax(0,1fr))' }, gap: 2, mb: 3 }}>
        {requests === null && !error ? [0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" height={84} />) : (
          <>
            <Stat icon={<EventAvailableOutlinedIcon />} label="Coming up" value={upcoming.length} color={brand.maroon} note={upcoming[0] ? `Next: ${when(upcoming[0].publishOn).toLowerCase()}` : 'Nothing scheduled'} />
            <Stat icon={<CheckCircleOutlineIcon />} label="Published" value={dated.filter((r) => DONE.includes(r.status)).length} color="#2E7D32" note="Live or posted" />
            <Stat icon={<TodayOutlinedIcon />} label="This month" value={thisMonth} color="#1F3A5F" note="Posts with a date" />
          </>
        )}
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0,1fr) 320px' }, gap: 3, alignItems: 'start' }}>
        <Paper sx={{ p: { xs: 1.5, md: 2.5 } }}>
          <Stack spacing={0.75} sx={{ mb: 2 }} aria-label="Legend">
            <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap alignItems="center">
              <Typography fontSize={12} fontWeight={700} sx={{ width: 64 }}>Channel</Typography>
              {['website', 'instagram', 'both'].map((c) => (
                <Stack key={c} direction="row" spacing={0.5} alignItems="center"><Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: CHANNELS[c].color }} /><Typography fontSize={12} color="text.secondary">{CHANNELS[c].name}</Typography></Stack>
              ))}
            </Stack>
            <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap alignItems="center">
              <Typography fontSize={12} fontWeight={700} sx={{ width: 64 }}>Status</Typography>
              {STATUSES.map(([k, label]) => (
                <Stack key={k} direction="row" spacing={0.5} alignItems="center">
                  <Box sx={{ ...markSx('#555', k), width: 16, height: 14, borderRadius: '3px', fontSize: 10, display: 'grid', placeItems: 'center' }}>{k === 'published' ? '✓' : ''}</Box>
                  <Typography fontSize={12} color="text.secondary">{label}</Typography>
                </Stack>
              ))}
            </Stack>
          </Stack>

          <Box sx={{
            '& .fc': { fontFamily: fonts.body },
            '& .fc-toolbar': { flexWrap: 'wrap', gap: 1, mb: '1rem !important' },
            '& .fc-toolbar-title': { fontFamily: fonts.heading, fontWeight: 700, textTransform: 'uppercase', fontSize: { xs: '1.35rem', md: '1.7rem' }, color: brand.ink },
            '& .fc .fc-button': { bgcolor: '#fff', color: brand.maroon, border: `2px solid ${brand.maroon}`, fontFamily: fonts.heading, fontWeight: 700, textTransform: 'uppercase', borderRadius: '6px', boxShadow: 'none !important', '&:hover': { bgcolor: brand.maroonTint }, '&:disabled': { opacity: 0.5 } },
            '& .fc .fc-button-primary:not(:disabled):active, & .fc .fc-button-primary:not(:disabled).fc-button-active': { bgcolor: brand.maroon, color: '#fff' },
            '& .fc .fc-button-group > .fc-button': { borderRadius: 0, '&:first-of-type': { borderRadius: '6px 0 0 6px' }, '&:last-of-type': { borderRadius: '0 6px 6px 0' } },
            '& .fc-theme-standard td, & .fc-theme-standard th, & .fc-theme-standard .fc-scrollgrid': { borderColor: brand.line },
            '& .fc .fc-col-header-cell': { bgcolor: brand.maroon, border: `1px solid ${brand.maroon}` },
            '& .fc .fc-col-header-cell-cushion': { color: '#fff', fontFamily: fonts.heading, textTransform: 'uppercase', letterSpacing: '.06em', fontSize: 13, py: 1, textDecoration: 'none' },
            '& .fc .fc-daygrid-day-number': { fontSize: 13, fontWeight: 600, p: '6px 8px', color: brand.ink, textDecoration: 'none' },
            '& .fc .fc-day-other .fc-daygrid-day-number': { color: '#b0aaa4', fontWeight: 400 },
            '& .fc td.fc-day-other': { bgcolor: '#FAF8F6' },
            '& .fc td.fc-day-sat, & .fc td.fc-day-sun': { bgcolor: '#FCFBFA' },
            '& .fc td.fc-day-today': { bgcolor: `${brand.gold}2E !important` },
            '& .fc .fc-day-today .fc-daygrid-day-number': { bgcolor: brand.maroon, color: '#fff', borderRadius: '50%', width: 26, height: 26, display: 'grid', placeItems: 'center', m: '4px', p: 0 },
            '& .fc .fc-daygrid-day-frame': { minHeight: { xs: 74, md: 104 } },
            '& .fc .fc-daygrid-event.ev-idea': { borderStyle: 'dashed', borderWidth: 2 },
            '& .fc .fc-daygrid-event.ev-approved': { borderWidth: 2 },
            '& .fc .fc-daygrid-event': { borderRadius: '5px', mx: '3px', mb: '2px', cursor: 'pointer', overflow: 'hidden', '&:hover': { filter: 'brightness(1.12)' } },
            '& .fc .fc-daygrid-more-link': { fontWeight: 700, color: brand.maroon, fontSize: 12, ml: '6px' },
            '@media (max-width: 600px)': {   // too narrow to read titles in a day cell: show colored bars, the lists below name them
              '& .fc .fc-daygrid-event': { minHeight: 8, height: 8, borderRadius: 4, mx: '4px', mb: '3px' },
              '& .fc .fc-daygrid-event .fc-event-title-text': { display: 'none' },
              '& .fc .fc-daygrid-day-frame': { minHeight: 64 },
              '& .fc .fc-daygrid-more-link': { fontSize: 11, ml: '4px' },
            },
            '& .fc-event-title-text': { px: '6px', py: '2px', fontSize: 12, fontWeight: 600, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', whiteSpace: 'normal', overflow: 'hidden', lineHeight: 1.25 },
          }}>
            <FullCalendar
              plugins={[dayGridPlugin]}
              initialView="dayGridMonth"
              events={events}
              height="auto"
              fixedWeekCount={false}
              dayMaxEvents={3}
              eventDisplay="block"
              eventClick={(info) => (info.event.extendedProps.planned ? setPlan(info.event.extendedProps.planned) : open(info.event.id))}
              eventClassNames={(arg) => [`ev-${arg.event.extendedProps.kind}`]}
              eventContent={(arg) => <span className="fc-event-title-text" title={`${arg.event.title} · ${channelName(arg.event.extendedProps.channel)} · ${arg.event.extendedProps.status}`}>{arg.event.title}</span>}
              headerToolbar={{ left: 'title', center: '', right: 'prev,today,next' }}
              buttonText={{ today: 'Today' }}
            />
          </Box>
          {requests && events.length === 0 && (
            <Alert severity="info" sx={{ mt: 2 }} action={<Button color="inherit" size="small" onClick={() => navigate('/requests/new')}>New request</Button>}>
              Nothing is on the calendar yet. Plan a post, or start a request.
            </Alert>
          )}
        </Paper>

        <Stack spacing={2.5}>
          <Paper sx={{ p: 2 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
              <Typography fontFamily={fonts.heading} fontWeight={700} sx={{ textTransform: 'uppercase' }}>Coming up</Typography>
              {faculty && <Button size="small" startIcon={<AddIcon />} onClick={() => setPlan({})}>Plan a post</Button>}
            </Stack>
            {upcoming.length ? <Stack spacing={0.5}>{upcoming.slice(0, 6).map((r) => <Row key={r.requestId} r={r} onOpen={() => openRow(r)} />)}</Stack>
              : <Typography fontSize={14} color="text.secondary">Nothing scheduled. Planned ideas and approved posts show up here.</Typography>}
          </Paper>
          <Paper sx={{ p: 2 }}>
            <Typography fontFamily={fonts.heading} fontWeight={700} sx={{ textTransform: 'uppercase', mb: 1 }}>Recently published</Typography>
            {recent.length ? <Stack spacing={0.5}>{recent.map((r) => <Row key={r.requestId} r={r} onOpen={() => open(r.requestId)} />)}</Stack>
              : <Typography fontSize={14} color="text.secondary">Published and posted items appear here.</Typography>}
          </Paper>
        </Stack>
      </Box>
      {plan && <PlanDialog item={plan} onClose={() => setPlan(null)} onSaved={() => { setPlan(null); reload(); }}
        onStart={(channel) => navigate('/requests/new', { state: { title: plan.title, type: plan.contentType, channel, plannedId: plan.id } })}
        onOpenRequest={() => open(plan.requestId)} />}
    </>
  );
}
