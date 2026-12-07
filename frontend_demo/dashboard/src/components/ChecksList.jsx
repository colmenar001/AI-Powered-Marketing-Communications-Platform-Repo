import { Box, Stack, Typography } from '@mui/material';

const look = {
  ok: { sym: '✓', color: 'success.main' },
  warn: { sym: '!', color: 'warning.main' },
  block: { sym: '✕', color: 'error.main' },
};

export default function ChecksList({ checks = [], title = 'Automatic checks' }) {
  return (
    <Box>
      <Typography variant="h6" sx={{ mb: 1 }}>{title}</Typography>
      <Stack spacing={1}>
        {checks.map((c, i) => (
          <Box key={i} sx={{ display: 'grid', gridTemplateColumns: '18px 1fr', gap: 1, fontSize: 14 }}>
            <Box sx={{ color: look[c.level].color, fontWeight: 700 }}>{look[c.level].sym}</Box>
            <Box>{c.label}{c.level === 'block' && <Box component="span" sx={{ color: 'error.main', fontWeight: 700 }}> · blocking</Box>}</Box>
          </Box>
        ))}
      </Stack>
    </Box>
  );
}
