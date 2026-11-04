import { useEffect, useState } from 'react';
import { Box, Chip, Paper, Stack, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { brand, fonts } from '../theme';

// Each tech gets one consistent color so the class can follow it across the demo
// (same names as the architecture diagram).
const techColor = {
  'Spring Security': '#B23A2E',
  'Redaction filter': '#B23A2E',
  'Apache PDFBox': '#3D5A80',
  PostgreSQL: '#2F6690',
  'PostgreSQL full-text search': '#2F6690',
  'Claude API': '#98002E',
  'Fact-check engine': '#2E7D4F',
  'React dashboard': '#5A4FCF',
  'Fact extractor': '#2E7D4F',
  'Check engine': '#2E7D4F',
  'Spring Boot': '#4E5B31',
  'SHA-256': '#5A4FCF',
  'Gannon email': '#8A5A00',
  'Public news API': '#2F6690',
};

// Shows every step the server ran for this request and which technology ran it.
// Steps appear one after another so the audience can follow the request.
export default function TracePanel({ trace = [], animate = true }) {
  const [shown, setShown] = useState(animate ? 0 : trace.length);

  useEffect(() => {
    if (!animate) { setShown(trace.length); return; }
    setShown(0);
    const timers = trace.map((_, i) => setTimeout(() => setShown(i + 1), 350 * (i + 1)));
    return () => timers.forEach(clearTimeout);
  }, [trace, animate]);

  const total = trace.reduce((s, t) => s + t.ms, 0);

  return (
    <Paper sx={{ p: 2 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="baseline" sx={{ mb: 1.5 }}>
        <Box>
          <Typography variant="overline" color="text.secondary">System trace</Typography>
          <Typography variant="h6" sx={{ lineHeight: 1.1 }}>What the server just did</Typography>
        </Box>
        {trace.length > 0 && (
          <Typography sx={{ fontFamily: fonts.mono, fontSize: 12, color: 'text.secondary' }}>
            {(total / 1000).toFixed(2)} s total
          </Typography>
        )}
      </Stack>

      {trace.length === 0 && (
        <Typography color="text.secondary" fontSize={13}>
          Submit or re-check a request to see each step and the technology behind it.
        </Typography>
      )}

      <Stack component="ol" spacing={0} sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {trace.slice(0, shown).map((t, i) => (
          <Box
            component="li"
            key={i}
            sx={{
              display: 'grid', gridTemplateColumns: '22px 1fr auto', gap: 1, py: 1,
              borderTop: i ? `1px solid ${brand.line}` : 'none',
              animation: 'traceIn .3s ease-out',
              '@keyframes traceIn': { from: { opacity: 0, transform: 'translateY(4px)' }, to: { opacity: 1, transform: 'none' } },
              '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
            }}
          >
            <CheckCircleIcon sx={{ fontSize: 18, color: 'success.main', mt: '2px' }} />
            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                <Typography fontSize={13} fontWeight={700}>{t.step}</Typography>
                <Chip
                  size="small"
                  label={t.tech}
                  sx={{ height: 20, fontSize: 11, color: '#fff', bgcolor: techColor[t.tech] || '#555' }}
                />
              </Stack>
              <Typography fontSize={12} color="text.secondary" sx={{ mt: 0.25 }}>{t.detail}</Typography>
            </Box>
            <Typography sx={{ fontFamily: fonts.mono, fontSize: 12, color: 'text.secondary', textAlign: 'right' }}>
              {t.ms.toLocaleString()} ms
            </Typography>
          </Box>
        ))}
      </Stack>
    </Paper>
  );
}
