import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Chip, Paper, Skeleton, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import TodayOutlinedIcon from '@mui/icons-material/TodayOutlined';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import PageHeader from '../components/PageHeader';
import { api } from '../api';
import { brand, fonts } from '../theme';

const DONE = ['Published', 'Posted'];
const COLORS = { planned: brand.maroon, done: '#2E7D32', conflict: '#B26A00' };

// Planned and posted items on a month calendar. Two items on one day are flagged as a conflict (design: content calendar).
export function toEvents(requests) {
  const events = requests.filter((r) => r.publishOn).map((r) => ({
    id: String(r.requestId),
    title: r.title,
    start: r.publishOn,
    allDay: true,
    extendedProps: { status: r.status, channel: r.channel || 'website', kind: DONE.includes(r.status) ? 'done' : 'planned' },
    backgroundColor: DONE.includes(r.status) ? COLORS.done : COLORS.planned,
    borderColor: 'transparent',
  }));
  const perDay = {};
  events.forEach((e) => { perDay[e.start] = (perDay[e.start] || 0) + 1; });
  return events.map((e) => (perDay[e.start] > 1
    ? { ...e, title: `⚠ ${e.title}`, backgroundColor: COLORS.conflict, extendedProps: { ...e.extendedProps, kind: 'conflict' } }
    : e));
}

const today = () => new Date().toISOString().slice(0, 10);
const daysFrom = (iso) => Math.round((new Date(`${iso}T12:00:00`) - new Date(`${today()}T12:00:00`)) / 864e5);
const when = (iso) => { const n = daysFrom(iso); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : n > 0 ? `In ${n} days` : `${-n} days ago`; };
const channelName = (c) => (c === 'instagram' ? 'Instagram' : 'Website');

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

function Row({ r, onOpen }) {
  const d = new Date(`${r.publishOn}T12:00:00`);
  const done = DONE.includes(r.status);
  return (
    <Box component="button" type="button" onClick={onOpen} sx={{ all: 'unset', boxSizing: 'border-box', display: 'grid', gridTemplateColumns: '52px minmax(0,1fr)', gap: 1.5, p: 1.25, borderRadius: 2, cursor: 'pointer', width: '100%',
      '&:hover': { bgcolor: brand.maroonTint }, '&:focus-visible': { outline: `3px solid ${brand.gold}`, outlineOffset: 1 } }}>
      <Box sx={{ bgcolor: done ? COLORS.done : brand.maroon, color: '#fff', borderRadius: 1.5, textAlign: 'center', py: 0.75, fontFamily: fonts.heading, textTransform: 'uppercase', lineHeight: 1 }}>
        <Box component="span" sx={{ display: 'block', fontSize: 11, letterSpacing: '.08em', color: brand.gold, fontWeight: 700 }}>{d.toLocaleString('en-US', { month: 'short' })}</Box>
        <Box component="span" sx={{ display: 'block', fontSize: 22, fontWeight: 700, mt: 0.25 }}>{d.getDate()}</Box>
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography fontWeight={700} fontSize={14.5} sx={{ lineHeight: 1.25 }}>{r.title}</Typography>
        <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
          <Chip size="small" label={channelName(r.channel)} sx={{ height: 20, fontSize: 11, bgcolor: r.channel === 'instagram' ? '#FBE9C9' : brand.band }} />
          <Typography fontSize={12} color="text.secondary">{when(r.publishOn)} · {r.status}</Typography>
        </Stack>
      </Box>
    </Box>
  );
}

export default function Calendar() {
  const [requests, setRequests] = useState(null);
  const [error, setError] = useState('');
  const [channel, setChannel] = useState('all');
  const navigate = useNavigate();

  useEffect(() => {
    api.listRequests().then(setRequests).catch((e) => setError(e.message || 'Could not load the calendar.'));
  }, []);

  const shown = useMemo(() => (requests || []).filter((r) => channel === 'all' || (r.channel || 'website') === channel), [requests, channel]);
  const events = useMemo(() => toEvents(shown), [shown]);
  const dated = shown.filter((r) => r.publishOn);
  const upcoming = dated.filter((r) => !DONE.includes(r.status) && r.publishOn >= today()).sort((a, b) => a.publishOn.localeCompare(b.publishOn));
  const recent = dated.filter((r) => DONE.includes(r.status)).sort((a, b) => b.publishOn.localeCompare(a.publishOn)).slice(0, 4);
  const conflicts = events.filter((e) => e.extendedProps.kind === 'conflict');
  const conflictDays = new Set(conflicts.map((e) => e.start)).size;
  const thisMonth = dated.filter((r) => r.publishOn.slice(0, 7) === today().slice(0, 7)).length;

  const open = (id) => navigate(`/requests/${id}`);
  const filters = [['all', 'All channels'], ['website', 'Website'], ['instagram', 'Instagram']];

  return (
    <>
      <PageHeader eyebrow="Plan ahead" title="Content" accent="Calendar" subtitle="Every approved post on its planned date. Click a post to open it."
        action={<Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate('/requests/new')}>New request</Button>} />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0,1fr))', md: 'repeat(4, minmax(0,1fr))' }, gap: 2, mb: 3 }}>
        {requests === null && !error ? [0, 1, 2, 3].map((i) => <Skeleton key={i} variant="rounded" height={84} />) : (
          <>
            <Stat icon={<EventAvailableOutlinedIcon />} label="Coming up" value={upcoming.length} color={brand.maroon} note={upcoming[0] ? `Next: ${when(upcoming[0].publishOn).toLowerCase()}` : 'Nothing scheduled'} />
            <Stat icon={<CheckCircleOutlineIcon />} label="Published" value={dated.filter((r) => DONE.includes(r.status)).length} color={COLORS.done} note="Live or posted" />
            <Stat icon={<TodayOutlinedIcon />} label="This month" value={thisMonth} color="#1F3A5F" note="Posts with a date" />
            <Stat icon={<WarningAmberOutlinedIcon />} label="Same-day clashes" value={conflictDays} color={COLORS.conflict} note={conflictDays ? 'Consider moving one' : 'No clashes'} />
          </>
        )}
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0,1fr) 320px' }, gap: 3, alignItems: 'start' }}>
        <Paper sx={{ p: { xs: 1.5, md: 2.5 } }}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
            {filters.map(([v, label]) => (
              <Chip key={v} label={label} clickable aria-pressed={channel === v} onClick={() => setChannel(v)}
                sx={{ height: 34, borderRadius: 999, fontWeight: channel === v ? 700 : 500, border: `1.5px solid ${channel === v ? brand.maroon : brand.line}`, bgcolor: channel === v ? brand.maroonTint : '#fff', color: channel === v ? brand.maroon : 'text.primary' }} />
            ))}
            <Box sx={{ flex: 1 }} />
            <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap aria-label="Legend">
              {[['Planned', COLORS.planned], ['Published', COLORS.done], ['Same day', COLORS.conflict]].map(([l, c]) => (
                <Stack key={l} direction="row" spacing={0.5} alignItems="center"><Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: c }} /><Typography fontSize={12} color="text.secondary">{l}</Typography></Stack>
              ))}
              <Stack direction="row" spacing={0.5} alignItems="center"><Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: brand.gold }} /><Typography fontSize={12} color="text.secondary">Instagram</Typography></Stack>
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
            '& .fc .fc-daygrid-event': { borderRadius: '5px', mx: '3px', mb: '2px', cursor: 'pointer', overflow: 'hidden', '&:hover': { filter: 'brightness(1.12)' } },
            '& .fc .fc-daygrid-event.ev-instagram': { boxShadow: `inset 5px 0 0 ${brand.gold}` },
            '& .fc .fc-daygrid-event.ev-instagram .fc-event-title-text': { pl: '11px' },
            '& .fc .fc-daygrid-more-link': { fontWeight: 700, color: brand.maroon, fontSize: 12, ml: '6px' },
            '@media (max-width: 600px)': {   // too narrow to read titles in a day cell: show colored bars, the lists below name them
              '& .fc .fc-daygrid-event': { minHeight: 8, height: 8, borderRadius: 4, mx: '4px', mb: '3px' },
              '& .fc .fc-daygrid-event .fc-event-title-text': { display: 'none' },
              '& .fc .fc-daygrid-day-frame': { minHeight: 64 },
              '& .fc .fc-daygrid-more-link': { fontSize: 11, ml: '4px' },
            },
            '& .fc-event-title-text': { px: '6px', py: '2px', fontSize: 12, fontWeight: 600, color: '#fff', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', whiteSpace: 'normal', overflow: 'hidden', lineHeight: 1.25 },
          }}>
            <FullCalendar
              plugins={[dayGridPlugin]}
              initialView="dayGridMonth"
              events={events}
              height="auto"
              fixedWeekCount={false}
              dayMaxEvents={3}
              eventClick={(info) => open(info.event.id)}
              eventClassNames={(arg) => [`ev-${arg.event.extendedProps.channel}`]}
              eventContent={(arg) => <span className="fc-event-title-text" title={`${arg.event.title} · ${channelName(arg.event.extendedProps.channel)} · ${arg.event.extendedProps.status}`}>{arg.event.title}</span>}
              headerToolbar={{ left: 'title', center: '', right: 'prev,today,next' }}
              buttonText={{ today: 'Today' }}
            />
          </Box>
          {requests && dated.length === 0 && (
            <Alert severity="info" sx={{ mt: 2 }} action={<Button color="inherit" size="small" onClick={() => navigate('/requests/new')}>New request</Button>}>
              Nothing is scheduled yet. Posts appear here once they are approved and given a publish date.
            </Alert>
          )}
        </Paper>

        <Stack spacing={2.5}>
          <Paper sx={{ p: 2 }}>
            <Typography fontFamily={fonts.heading} fontWeight={700} sx={{ textTransform: 'uppercase', mb: 1 }}>Coming up</Typography>
            {upcoming.length ? <Stack spacing={0.5}>{upcoming.slice(0, 6).map((r) => <Row key={r.requestId} r={r} onOpen={() => open(r.requestId)} />)}</Stack>
              : <Typography fontSize={14} color="text.secondary">Nothing scheduled. Approved posts with a future date show up here.</Typography>}
          </Paper>
          <Paper sx={{ p: 2 }}>
            <Typography fontFamily={fonts.heading} fontWeight={700} sx={{ textTransform: 'uppercase', mb: 1 }}>Recently published</Typography>
            {recent.length ? <Stack spacing={0.5}>{recent.map((r) => <Row key={r.requestId} r={r} onOpen={() => open(r.requestId)} />)}</Stack>
              : <Typography fontSize={14} color="text.secondary">Published and posted items appear here.</Typography>}
          </Paper>
          {conflictDays > 0 && (
            <Alert severity="warning" icon={<WarningAmberOutlinedIcon />}>{conflictDays} {conflictDays === 1 ? 'day has' : 'days have'} more than one post. Consider moving one so they don't compete.</Alert>
          )}
        </Stack>
      </Box>
    </>
  );
}
