import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Typography } from '@mui/material';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import { api } from '../api';
import { brand, fonts } from '../theme';

// Planned and posted items on a month calendar. Two items on one day are flagged as a conflict (design: content calendar).
export function toEvents(requests) {
  const events = requests.filter((r) => r.publishOn).map((r) => ({
    id: String(r.requestId),
    title: r.title,
    start: r.publishOn,
    allDay: true,
    extendedProps: { status: r.status },
    backgroundColor: ['Published', 'Posted'].includes(r.status) ? '#2E7D32' : brand.maroon,
    borderColor: 'transparent',
  }));
  const perDay = {};
  events.forEach((e) => { perDay[e.start] = (perDay[e.start] || 0) + 1; });
  return events.map((e) => (perDay[e.start] > 1 ? { ...e, title: `⚠ ${e.title}`, backgroundColor: '#B26A00' } : e));
}

export default function Calendar() {
  const [events, setEvents] = useState(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    api.listRequests().then((r) => setEvents(toEvents(r))).catch((e) => setError(e.message || 'Could not load the calendar.'));
  }, []);

  const conflicts = (events || []).filter((e) => e.title.startsWith('⚠')).length;
  return (
    <Box sx={{ p: { xs: 2, md: 4 }, maxWidth: 1100, mx: 'auto', width: '100%' }}>
      <Typography component="h1" sx={{ fontFamily: fonts.heading, fontWeight: 700, fontSize: 32, textTransform: 'uppercase', color: brand.maroon, mb: 1 }}>
        Content calendar
      </Typography>
      <Typography sx={{ mb: 2 }}>Approved posts on their planned dates. Green means published; maroon means planned; orange marks two posts on the same day.</Typography>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {conflicts > 0 && <Alert severity="warning" sx={{ mb: 2 }}>{conflicts} posts share a day. Consider moving one.</Alert>}
      <FullCalendar
        plugins={[dayGridPlugin]}
        initialView="dayGridMonth"
        events={events || []}
        height="auto"
        eventClick={(info) => navigate(`/requests/${info.event.id}`)}
        headerToolbar={{ left: 'prev,next today', center: 'title', right: '' }}
      />
    </Box>
  );
}
