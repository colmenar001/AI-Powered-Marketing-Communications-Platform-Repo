import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import PageHeader from '../components/PageHeader';
import { api } from '../api';
import { brand, fonts } from '../theme';

export default function Approvals() {
  const navigate = useNavigate();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { api.listRequests().then((all) => setRows(all.filter((r) => r.status === 'In review'))).catch((e) => setError(e.message)); }, []);

  return (
    <>
      <PageHeader eyebrow="Approver" title="Review" accent="Queue" subtitle="Each draft is shown next to its source with every check result. Nobody can approve their own request." />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {rows === null && <Typography color="text.secondary">Loading…</Typography>}
      {rows?.length === 0 && <Paper sx={{ p: 3 }}><Typography color="text.secondary">Nothing is waiting. Drafts appear here after faculty submit them.</Typography></Paper>}
      <Stack spacing={1.5}>
        {rows?.map((r) => {
          const yellow = (r.sentences || []).filter((s) => s.status === 'unclear').length;
          return (
            <Paper key={r.requestId} sx={{ p: 2, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', borderLeft: `4px solid ${brand.maroon}` }}>
              <Box sx={{ flex: '1 1 300px', minWidth: 0 }}>
                <Typography fontSize={12.5} color="text.secondary">#{r.requestId} · {r.contentType} · Website · from {r.owner}</Typography>
                <Typography fontFamily={fonts.heading} fontWeight={700} fontSize={20} sx={{ textTransform: 'uppercase', lineHeight: 1.15 }}>{r.article.headline}</Typography>
                <Typography fontSize={13.5} sx={{ color: yellow ? 'warning.main' : 'success.main', fontWeight: 700 }}>
                  {yellow ? `${yellow} general statement${yellow > 1 ? 's' : ''} for you to judge` : 'All factual sentences match the source'}
                </Typography>
              </Box>
              <Button variant="contained" onClick={() => navigate(`/requests/${r.requestId}`)}>Review</Button>
            </Paper>
          );
        })}
      </Stack>
    </>
  );
}
