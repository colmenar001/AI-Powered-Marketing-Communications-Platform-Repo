import { useState } from 'react';
import { Box, Typography } from '@mui/material';
import { brand, fonts } from '../theme';

// Logo: the official Gannon logo (white + gold, made for the maroon header).
// 1) Preferred: save it into src/assets/ as gannon-logo.png (or .svg) so the app does not depend on gannon.edu.
// 2) Otherwise it loads from gannon.edu. If neither loads, the name is shown as text.
const local = Object.values(import.meta.glob('../assets/gannon-logo.{svg,png}', { eager: true, import: 'default' }))[0];
const REMOTE = 'https://www.gannon.edu/media/gannon-university/site-assets/images/GU-logo.png';

export default function BrandMark({ size = 'md' }) {
  const [failed, setFailed] = useState(false);
  const big = size === 'lg';
  const src = local || REMOTE;
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1.25, sm: 2 }, minWidth: 0 }}>
      {!failed ? (
        <Box
          component="img" src={src} alt="Gannon University" onError={() => setFailed(true)}
          sx={{ height: big ? 52 : { xs: 30, sm: 40 }, width: 'auto', display: 'block', maxWidth: { xs: 200, sm: 'none' } }}
        />
      ) : (
        <Typography sx={{ fontFamily: '"Times New Roman", Georgia, serif', fontVariant: 'small-caps', color: '#fff', fontSize: big ? 32 : { xs: 20, sm: 26 }, lineHeight: 1, letterSpacing: '0.02em', whiteSpace: 'nowrap' }}>
          Gannon University
        </Typography>
      )}
      <Box sx={{ borderLeft: '1px solid rgba(255,255,255,.4)', pl: { xs: 1.25, sm: 2 }, minWidth: 0, display: { xs: big ? 'block' : 'none', sm: 'block' } }}>
        <Typography sx={{ fontFamily: fonts.heading, fontWeight: 700, textTransform: 'uppercase', color: brand.gold, fontSize: big ? 22 : 18, lineHeight: 1, whiteSpace: 'nowrap' }}>
          CIS Content Studio
        </Typography>
        <Typography sx={{ display: big ? 'block' : { xs: 'block', md: 'none', xl: 'block' }, fontFamily: fonts.heading, color: 'rgba(255,255,255,.85)', fontSize: 12, letterSpacing: '0.04em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
          Computer &amp; Information Science
        </Typography>
      </Box>
    </Box>
  );
}
