import { Box } from '@mui/material';
import { fonts } from '../theme';

export const TEMPLATES = ['Research Spotlight', 'Event Announcement', 'Achievement', 'New Course', 'Lab Opening', 'Guest Speaker', 'Student Project', 'Deadline Reminder', 'Quote Card', 'Photo Feature'];

const MAROON = '#97002E', GOLD = '#FBAF3F';

// Small preview of each Marketing template's layout.
export function TemplateThumb({ index }) {
  const v = index % 3;
  return (
    <Box sx={{ aspectRatio: '1.9 / 1', bgcolor: MAROON, position: 'relative', borderRadius: '3px', overflow: 'hidden' }}>
      {v === 0 && <Box sx={{ position: 'absolute', right: '8%', top: '16%', width: '26%', height: '58%', bgcolor: '#E9E2E4', borderRadius: '2px' }} />}
      {v === 1 && <Box sx={{ position: 'absolute', left: 0, top: 0, width: '45%', height: '100%', bgcolor: '#E9E2E4' }} />}
      {v === 2 && <Box sx={{ position: 'absolute', left: '30%', top: '12%', width: '40%', height: '46%', bgcolor: '#E9E2E4', borderRadius: '2px' }} />}
      <Box sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '16%', bgcolor: GOLD }} />
    </Box>
  );
}

// Website header image, 1200 x 630. Logo bar, colors and fonts are locked; photo and headline are editable.
// `name` comes from the template list the server returns; the constant above is only a fallback for old data.
export default function TemplateCanvas({ template = 0, name, headline, photo, maxWidth }) {
  return (
    <Box sx={{ aspectRatio: '1200 / 630', width: '100%', maxWidth, bgcolor: MAROON, color: '#fff', position: 'relative', overflow: 'hidden', borderRadius: '3px', containerType: 'inline-size' }}>
      <Box sx={{ position: 'absolute', left: '6%', top: '14%', fontFamily: fonts.heading, fontWeight: 700, fontSize: '2.6cqw', letterSpacing: '0.1em', color: GOLD, textTransform: 'uppercase' }}>
        {name || TEMPLATES[template]}
      </Box>
      <Box sx={{ position: 'absolute', left: '6%', top: '24%', width: '52%', fontFamily: fonts.heading, fontWeight: 700, fontSize: '4.6cqw', lineHeight: 1.05, textTransform: 'uppercase' }}>
        {headline}
      </Box>
      <Box
        sx={{
          position: 'absolute', right: '6%', top: '11%', width: '31%', aspectRatio: '1', borderRadius: '50%', display: 'grid', placeItems: 'center',
          fontSize: '2.6cqw', textAlign: 'center',
          ...(photo
            ? { border: '2px solid #fff', background: 'radial-gradient(circle at 50% 38%, #E8CDB5 0 22%, transparent 23%), radial-gradient(ellipse at 50% 100%, #3B4A63 0 48%, transparent 49%), #C9D3DF' }
            : { border: '2px dashed rgba(255,255,255,.7)', bgcolor: 'rgba(255,255,255,.08)' }),
        }}
      >
        {!photo && <span>Photo<br />placeholder</span>}
      </Box>
      <Box sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '15%', bgcolor: GOLD, color: '#3A0F19', display: 'flex', alignItems: 'center', px: '6%', fontFamily: fonts.heading, fontWeight: 700, fontSize: '2.3cqw', textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden' }}>
        Gannon University · Computer and Information Science
      </Box>
    </Box>
  );
}
