import { Box, Stack, Typography } from '@mui/material';
import { brand } from '../theme';

// gannon.edu style title: regular uppercase words with one bold maroon word ("MY REQUESTS").
export default function PageHeader({ eyebrow, title, accent, subtitle, action }) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'flex-end' }} spacing={2} sx={{ mb: 3 }}>
      <Box sx={{ minWidth: 0 }}>
        {eyebrow && <Typography variant="overline" sx={{ color: brand.maroon, display: 'block' }}>{eyebrow}</Typography>}
        <Typography variant="h4" component="h1" sx={{ lineHeight: 1.05, textWrap: 'balance' }}>
          {title}{accent && <> <Box component="span" sx={{ color: brand.maroon, fontWeight: 700 }}>{accent}</Box></>}
        </Typography>
        {subtitle && <Typography color="text.secondary" sx={{ mt: 1, maxWidth: '65ch', fontSize: 15 }}>{subtitle}</Typography>}
      </Box>
      {action}
    </Stack>
  );
}
