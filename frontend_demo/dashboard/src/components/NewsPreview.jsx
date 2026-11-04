import { Box, Button, Typography } from '@mui/material';
import TemplateCanvas from './TemplateCanvas';
import { brand, fonts } from '../theme';

// How the article will look on the public CIS News website.
export default function NewsPreview({ request }) {
  const a = request.article;
  return (
    <Box sx={{ border: `1px solid ${brand.line}`, overflow: 'hidden', bgcolor: '#fff' }}>
      <Box sx={{ px: 2.5, py: 1.25, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, borderBottom: `3px solid ${brand.gold}`, flexWrap: 'wrap' }}>
        <Typography fontFamily={fonts.heading} fontWeight={700} sx={{ color: brand.maroon, fontSize: 19, textTransform: 'uppercase' }}>Gannon CIS News</Typography>
        <Box sx={{ display: 'flex', gap: 2, fontFamily: fonts.heading, fontWeight: 700, fontSize: 13, textTransform: 'uppercase' }}>
          <span>News</span><span>Events</span><span>Research</span><span>Student projects</span>
        </Box>
      </Box>
      <TemplateCanvas template={request.template ?? 0} headline={request.graphicHeadline || a.headline} photo />
      <Box sx={{ p: { xs: 2.5, md: 4 }, maxWidth: 720 }}>
        <Typography variant="overline" sx={{ color: brand.maroon }}>{request.contentType || 'News'}</Typography>
        <Typography sx={{ fontFamily: fonts.heading, fontWeight: 700, fontSize: { xs: 26, md: 34 }, lineHeight: 1.1, mb: 1.5, textWrap: 'balance' }}>{a.headline}</Typography>
        <Typography sx={{ fontSize: 17, color: 'text.secondary', mb: 2.5 }}>{a.summary}</Typography>
        <Typography sx={{ lineHeight: 1.7, mb: 2 }}>{a.body}</Typography>
        <Button variant="contained" sx={{ bgcolor: brand.gold, color: brand.ink, '&:hover': { bgcolor: brand.goldDark } }}>{a.cta}</Button>
      </Box>
      <Box sx={{ bgcolor: '#1F1A1C', color: 'rgba(255,255,255,.8)', px: 2.5, py: 1.25, fontSize: 12 }}>
        Published by the Gannon University CIS Department. Every story is fact-checked against its source before it appears here.
      </Box>
    </Box>
  );
}
