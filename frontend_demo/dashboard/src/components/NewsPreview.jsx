import { Box, Button, Typography } from '@mui/material';
import ServerGraphic from './ServerGraphic';
import { brand, fonts } from '../theme';

// How the post will look in Instagram: square graphic, then the caption, then the hashtags.
function InstagramPreview({ request }) {
  const a = request.article;
  return (
    <Box sx={{ border: `1px solid ${brand.line}`, bgcolor: '#fff', maxWidth: 470, mx: 'auto' }}>
      <Box sx={{ px: 1.5, py: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box sx={{ width: 32, height: 32, borderRadius: '50%', bgcolor: brand.maroon, border: `2px solid ${brand.gold}` }} />
        <Typography fontWeight={700} fontSize={14}>gannonu_cis</Typography>
      </Box>
      <ServerGraphic request={request} maxWidth="100%" version={request.version} />
      <Box sx={{ p: 1.5 }}>
        <Typography fontSize={14} sx={{ whiteSpace: 'pre-wrap' }}><b>gannonu_cis</b> {a.summary}{a.body ? `\n\n${a.body}` : ''}</Typography>
        <Typography fontSize={14} sx={{ mt: 1, color: '#00376B' }}>{a.cta}</Typography>
        <Typography fontSize={11} color="text.secondary" sx={{ mt: 1 }}>{(a.summary + ' ' + a.body).length + a.cta.length} of 2,200 caption characters</Typography>
      </Box>
    </Box>
  );
}

// How the article will look on the public CIS News website.
export default function NewsPreview({ request }) {
  const a = request.article;
  if (request.channel === 'instagram') return <InstagramPreview request={request} />;
  return (
    <Box sx={{ border: `1px solid ${brand.line}`, overflow: 'hidden', bgcolor: '#fff' }}>
      <Box sx={{ px: 2.5, py: 1.25, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, borderBottom: `3px solid ${brand.gold}`, flexWrap: 'wrap' }}>
        <Typography fontFamily={fonts.heading} fontWeight={700} sx={{ color: brand.maroon, fontSize: 19, textTransform: 'uppercase' }}>Gannon CIS News</Typography>
        <Box sx={{ display: 'flex', gap: 2, fontFamily: fonts.heading, fontWeight: 700, fontSize: 13, textTransform: 'uppercase' }}>
          <span>News</span><span>Events</span><span>Research</span><span>Student projects</span>
        </Box>
      </Box>
      <ServerGraphic request={request} version={request.version} />
      <Box sx={{ p: { xs: 2.5, md: 4 }, maxWidth: 720 }}>
        <Typography variant="overline" sx={{ color: brand.maroon }}>{request.contentType || 'News'}</Typography>
        <Typography sx={{ fontFamily: fonts.heading, fontWeight: 700, fontSize: { xs: 26, md: 34 }, lineHeight: 1.1, mb: 1.5, textWrap: 'balance' }}>{a.headline}</Typography>
        <Typography sx={{ fontSize: 17, color: 'text.secondary', mb: 2.5 }}>{a.summary}</Typography>
        <Typography sx={{ lineHeight: 1.7, mb: 2 }}>{a.body}</Typography>
        <Button variant="contained" sx={{ bgcolor: brand.gold, color: brand.ink, '&:hover': { bgcolor: brand.goldDark } }}>{a.cta}</Button>
      </Box>
      <Box sx={{ bgcolor: '#1F1A1C', color: 'rgba(255,255,255,.8)', px: 2.5, py: 1.25, fontSize: 12 }}>
        Published by the Gannon University CIS Department. Every story is approved by the department before it appears here.
      </Box>
    </Box>
  );
}
