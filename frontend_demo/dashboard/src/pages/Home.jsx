import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Chip, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AutoStoriesOutlinedIcon from '@mui/icons-material/AutoStoriesOutlined';
import PageHeader from '../components/PageHeader';
import StatusChip from '../components/StatusChip';
import { api } from '../api';
import { useAuth } from '../auth';
import { brand, fonts } from '../theme';

const fmt = (iso) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export default function Home() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState(null);
  const [ideas, setIdeas] = useState([]);
  const [error, setError] = useState('');
  const faculty = user.role === 'FACULTY';

  useEffect(() => {
    api.listRequests().then(setRows).catch((e) => setError(e.message));
    if (faculty) api.suggestions().then(setIdeas).catch(() => {});
  }, [faculty]);

  return (
    <>
      <PageHeader
        eyebrow={faculty ? `Welcome, ${user.name}` : 'Approver'}
        title={faculty ? 'My' : 'All'} accent="Requests"
        subtitle={faculty ? 'Turn your research, events, courses and student news into ready-to-post content for the CIS News website and Instagram.' : 'Every request in the system, newest first.'}
        action={faculty && <Button variant="contained" size="large" startIcon={<AddIcon />} onClick={() => navigate('/requests/new')}>New request</Button>}
      />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {faculty && ideas.map((p) => (
        <Paper key={p.id} sx={{ p: 2.5, mb: 3, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', bgcolor: brand.band, borderLeft: `4px solid ${brand.gold}` }}>
          <AutoStoriesOutlinedIcon sx={{ color: brand.maroon, fontSize: 32 }} />
          <Box sx={{ flex: '1 1 320px', minWidth: 0 }}>
            <Typography variant="overline" sx={{ color: brand.maroon }}>Paper suggestion · found on {p.found}</Typography>
            <Typography fontFamily={fonts.heading} fontWeight={700} fontSize={20} sx={{ textTransform: 'uppercase', lineHeight: 1.15 }}>{p.title}</Typography>
            <Typography fontSize={14} color="text.secondary">{p.who} · published {p.date}. Want to turn it into a Research Spotlight?</Typography>
          </Box>
          <Button variant="outlined" color="inherit" onClick={() => navigate('/requests/new', { state: { type: 'Research paper' } })}>Create a spotlight</Button>
        </Paper>
      ))}

      <Paper>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Title</TableCell><TableCell>Type</TableCell><TableCell>Channel</TableCell><TableCell>Status</TableCell><TableCell align="right">Updated</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows === null && <TableRow><TableCell colSpan={5}>Loading…</TableCell></TableRow>}
              {rows?.length === 0 && <TableRow><TableCell colSpan={5}>No requests yet. Start one with New request.</TableCell></TableRow>}
              {rows?.map((r) => (
                <TableRow key={r.requestId} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/requests/${r.requestId}`)}>
                  <TableCell>
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                      <Typography fontWeight={700} fontSize={14}>{r.article?.headline || r.title}</Typography>
                      {r.sample && <Chip label="Sample" size="small" variant="outlined" sx={{ height: 20, fontSize: 11 }} />}
                    </Stack>
                  </TableCell>
                  <TableCell>{r.contentType}</TableCell>
                  <TableCell>Website</TableCell>
                  <TableCell><StatusChip status={r.status} /></TableCell>
                  <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums' }}>{fmt(r.updatedAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
    </>
  );
}
