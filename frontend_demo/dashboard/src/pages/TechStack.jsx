import { useEffect, useState } from 'react';
import { Box, Chip, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import PageHeader from '../components/PageHeader';
import { api, API_URL, USE_MOCK } from '../api';
import { brand, fonts } from '../theme';

const stack = [
  ['Tier 1 · Browser', 'Content dashboard', 'React 18 + Vite, Material UI, axios, React Router', 'This app: sign-in, requests, review, publishing', ':5173'],
  ['Tier 1 · Browser', 'CIS News website', 'React 18 + Vite, React Router, CSS', 'Public page that lists Published articles', ':5174'],
  ['Tier 2 · Server', 'Application server', 'Java 21 + Spring Boot 3.3', 'REST API that runs every step; health at /actuator/health, API docs at /swagger-ui.html', ':8080'],
  ['Tier 2 · Server', 'Sign-in and roles', 'Spring Security, Argon2id, TOTP 2FA', 'Checks who you are and what you can do', ''],
  ['Tier 2 · Server', 'Document reading', 'Apache PDFBox', 'Pulls text from the uploaded PDF', ''],
  ['Tier 2 · Server', 'Data protection', 'Java regex redaction filter', 'Removes student data before the AI call', ''],
  ['Tier 2 · Server', 'Fact-check', 'Plain Java rules', 'Checks dates, numbers, names against the PDF', ''],
  ['Tier 3 · Data', 'Database', 'PostgreSQL + full-text search, Flyway, Spring JDBC', 'Requests, articles, sentence checks, fingerprints, audit log', ':5432'],
  ['Tier 3 · Data', 'File storage', 'uploads/ folder', 'Uploaded PDFs', ''],
  ['Outside', 'AI model (LLM)', 'Claude API · claude-sonnet-5-5', 'Writes the article, returns JSON', 'HTTPS'],
];

export default function TechStack() {
  const [health, setHealth] = useState(null);
  useEffect(() => { api.health().then(setHealth).catch(() => setHealth({ api: 'DOWN', database: 'UNKNOWN', claude: 'UNKNOWN' })); }, []);

  const pill = (label, status) => (
    <Chip
      key={label}
      label={`${label}: ${status ?? '…'}`}
      sx={{
        fontFamily: fonts.mono, fontWeight: 500,
        bgcolor: status === 'UP' ? 'rgba(46,125,79,.12)' : status === 'DOWN' ? 'rgba(198,40,40,.12)' : brand.page,
        color: status === 'UP' ? 'success.main' : status === 'DOWN' ? 'error.main' : 'text.secondary',
      }}
    />
  );

  return (
    <>
      <PageHeader eyebrow="How it works" title="The technology behind" accent="Each Request" subtitle="The dashboard and the news site only talk to the Spring Boot API. Only the API talks to the database and the Claude API." />

      <Paper sx={{ p: 2.5, mb: 3 }}>
        <Typography variant="h6" sx={{ mb: 1.5 }}>Connection status</Typography>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {pill('Spring Boot API', health?.api)}
          {pill('PostgreSQL', health?.database)}
          {pill('Claude API', health?.claude)}
        </Stack>
        <Typography fontSize={12} color="text.secondary" sx={{ mt: 1.5, fontFamily: fonts.mono }}>
          {USE_MOCK ? 'Mock mode: sample data, no backend calls.' : `Calling ${API_URL}`}
        </Typography>
      </Paper>

      <Paper>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Tier</TableCell><TableCell>Part</TableCell><TableCell>Technology</TableCell><TableCell>Job</TableCell><TableCell>Port</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {stack.map(([tier, part, tech, job, port]) => (
                <TableRow key={part}>
                  <TableCell sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>{tier}</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>{part}</TableCell>
                  <TableCell sx={{ fontFamily: fonts.mono, fontSize: 12.5 }}>{tech}</TableCell>
                  <TableCell>{job}</TableCell>
                  <TableCell sx={{ fontFamily: fonts.mono, fontSize: 12.5 }}>{port}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
      <Box sx={{ height: 8 }} />
    </>
  );
}
