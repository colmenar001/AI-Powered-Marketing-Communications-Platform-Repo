import { useEffect, useState } from 'react';
import { Alert, Box, Paper, Skeleton, Stack, Typography } from '@mui/material';
import PageHeader from '../components/PageHeader';
import { api } from '../api';
import { brand, fonts } from '../theme';

const STATUS_COLOR = { Draft: '#8A8F98', 'Needs review': '#B26A00', 'In review': '#B26A00', 'Sent back': '#C62828', Approved: '#1F6FB2', Scheduled: '#5E35B1', Published: '#2E7D32', Posted: '#2E7D32' };
const CHANNEL_COLOR = { website: brand.maroon, instagram: '#B8860B', linkedin: '#0A66C2', newsletter: '#5F6368' };
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function Tile({ label, value, hint, color }) {
  return (
    <Paper sx={{ p: 2.5, borderTop: `5px solid ${color || brand.maroon}` }}>
      <Typography fontFamily={fonts.heading} fontWeight={700} fontSize={44} lineHeight={1} data-testid={`tile-${label}`}>{value}</Typography>
      <Typography fontWeight={700} sx={{ mt: 0.5 }}>{label}</Typography>
      {hint && <Typography fontSize={13} color="text.secondary">{hint}</Typography>}
    </Paper>
  );
}

// A plain horizontal bar list. Each row is a label, a bar sized against the biggest value, and the number.
function Bars({ title, rows, colorOf, empty = 'Nothing yet.' }) {
  const max = Math.max(1, ...(rows || []).map((r) => r.count));
  return (
    <Paper sx={{ p: 2.5 }}>
      <Typography variant="h6" sx={{ mb: 1.5 }}>{title}</Typography>
      {rows?.length ? (
        <Stack spacing={1.25}>
          {rows.map((r) => (
            <Box key={r.label} sx={{ display: 'grid', gridTemplateColumns: { xs: '110px 1fr 34px', sm: '150px 1fr 40px' }, alignItems: 'center', gap: 1.5 }}>
              <Typography fontSize={14} noWrap title={r.label}>{cap(r.label)}</Typography>
              <Box sx={{ height: 14, bgcolor: brand.band, borderRadius: 999, overflow: 'hidden' }}>
                <Box sx={{ width: `${(r.count / max) * 100}%`, height: '100%', bgcolor: colorOf?.(r.label) || brand.maroon, borderRadius: 999, minWidth: r.count ? 6 : 0 }} />
              </Box>
              <Typography fontSize={14} fontWeight={700} align="right">{r.count}</Typography>
            </Box>
          ))}
        </Stack>
      ) : <Typography color="text.secondary" fontSize={14}>{empty}</Typography>}
    </Paper>
  );
}

export default function Reports() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.reportSummary().then(setData).catch((e) => setError(e.message || 'Could not load the report.')); }, []);

  const status = (s) => data?.byStatus.find((x) => x.label === s)?.count ?? 0;
  const live = status('Published') + status('Posted');
  const channels = [...new Set((data?.channelByStatus || []).map((x) => x.channel))];
  const matrixStatuses = ['Draft', 'Needs review', 'In review', 'Sent back', 'Approved', 'Scheduled', 'Published', 'Posted'].filter((s) => (data?.channelByStatus || []).some((x) => x.status === s));
  const cell = (ch, st) => data.channelByStatus.find((x) => x.channel === ch && x.status === st)?.count ?? 0;

  return (
    <>
      <PageHeader eyebrow="Numbers" title="Content" accent="Reports" subtitle={data ? `${data.scope}. How many posts exist, where they are going and what is waiting.` : 'How many posts exist, where they are going and what is waiting.'} />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!data && !error && <Stack spacing={2}><Skeleton variant="rounded" height={110} /><Skeleton variant="rounded" height={260} /></Stack>}
      {data && (
        <Stack spacing={3}>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2 }}>
            <Tile label="All posts" value={data.total} hint="Every request ever made" />
            <Tile label="Live" value={live} hint="Published or posted" color="#2E7D32" />
            <Tile label="Waiting for review" value={data.waitingForReview} hint="Needs an approver" color="#B26A00" />
            <Tile label="Sent back" value={data.sentBack} hint="Faculty need to fix these" color="#C62828" />
          </Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 3 }}>
            <Bars title="Posts by status" rows={data.byStatus} colorOf={(l) => STATUS_COLOR[l]} />
            <Bars title="Posts by channel" rows={data.byChannel} colorOf={(l) => CHANNEL_COLOR[l]} />
          </Box>
          {channels.length > 0 && (
            <Paper sx={{ p: 2.5, overflowX: 'auto' }}>
              <Typography variant="h6" sx={{ mb: 1.5 }}>Channel by status</Typography>
              <Box component="table" sx={{ borderCollapse: 'collapse', minWidth: 520, width: '100%', '& th, & td': { p: 1, textAlign: 'center', borderBottom: `1px solid ${brand.line}`, fontSize: 14 }, '& th:first-of-type, & td:first-of-type': { textAlign: 'left' } }}>
                <thead><tr><th scope="col">Channel</th>{matrixStatuses.map((s) => <th key={s} scope="col">{s}</th>)}</tr></thead>
                <tbody>{channels.map((ch) => <tr key={ch}><th scope="row">{cap(ch)}</th>{matrixStatuses.map((s) => { const n = cell(ch, s); return <td key={s} style={{ fontWeight: n ? 700 : 400, color: n ? undefined : '#9aa0a6' }}>{n}</td>; })}</tr>)}</tbody>
              </Box>
            </Paper>
          )}
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 3 }}>
            <Bars title="What people promote" rows={data.byType} />
            <Bars title="Most used templates" rows={data.topTemplates} />
            <Bars title="Published per month" rows={data.publishedByMonth} empty="No posts have been published in the last six months." />
            <Bars title="Clubs with the most posts" rows={data.topClubs} empty="No post has named a club yet." />
            {data.byDepartment && <Bars title="Posts by department" rows={data.byDepartment} />}
          </Box>
        </Stack>
      )}
    </>
  );
}
