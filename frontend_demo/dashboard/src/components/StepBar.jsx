import { Box } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import { brand, fonts } from '../theme';

// The Website channel screens, sign-in already done. No Approver step: a draft that
// passes the fact-check is published to CIS News when the faculty member submits it.
export const STAGES = ['Channels', 'Questions', 'Template', 'Upload', 'Create', 'Review', 'Publish'];

export default function StepBar({ current }) {
  return (
    <Box component="ol" aria-label="Progress" sx={{ display: 'flex', gap: 0.75, overflowX: 'auto', listStyle: 'none', m: 0, p: 0, pb: 0.5, mb: 3 }}>
      {STAGES.map((s, i) => {
        const done = i < current, now = i === current;
        return (
          <Box
            component="li" key={s} aria-current={now ? 'step' : undefined}
            sx={{
              display: 'flex', alignItems: 'center', gap: 0.5, whiteSpace: 'nowrap', px: 1.5, py: 0.5, borderRadius: 999,
              fontFamily: fonts.heading, fontWeight: 700, textTransform: 'uppercase', fontSize: 13, letterSpacing: '0.02em',
              border: `1.5px solid ${now ? brand.maroon : done ? '#2E7D4F' : brand.line}`,
              bgcolor: now ? brand.maroon : 'transparent',
              color: now ? '#fff' : done ? '#2E7D4F' : 'text.secondary',
            }}
          >
            {done ? <CheckIcon sx={{ fontSize: 15 }} /> : `${i + 1}.`} {s}
          </Box>
        );
      })}
    </Box>
  );
}
