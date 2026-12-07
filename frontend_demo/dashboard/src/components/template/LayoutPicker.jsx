import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Chip, Skeleton, Stack, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import TemplateRenderer from './TemplateRenderer';
import { api } from '../../api';
import { brand, fonts } from '../../theme';

const FAMILY_LABEL = { 'A-editorial': 'Editorial', 'B-fullbleed': 'Full-bleed photo', 'C-typeled': 'Crimson type-led' };

/**
 * Step 2 of a new request: three layouts generated for this channel, source type, audience, goal and number of photos.
 * The first one is the best match for the first audience. Previews use the faculty member's own photos and headline.
 */
export default function LayoutPicker({ channel, answers, headline, photoUrls = [], value, onChange, onCandidates }) {
  const [candidates, setCandidates] = useState(null);
  const [error, setError] = useState('');
  const [debounced, setDebounced] = useState(headline);
  const latest = useRef(0);
  useEffect(() => { const t = setTimeout(() => setDebounced(headline), 300); return () => clearTimeout(t); }, [headline]);

  const audience = [].concat(answers.audience || [])[0];
  const photoCount = photoUrls.length;
  useEffect(() => {
    const call = ++latest.current;
    setError('');
    api.suggestLayouts({ channel, contentType: answers.type, audience, goal: answers.goal, photoCount, headline: debounced })
      .then((list) => {
        if (call !== latest.current) return;
        setCandidates(list);
        onCandidates?.(list);
        if (list.length && !list.some((c) => c.layoutId === value)) onChange(list[0].layoutId);
        if (!list.length) onChange(null);
      })
      .catch((e) => { if (call === latest.current) { setError(e.message); setCandidates([]); } });
  }, [channel, answers.type, audience, answers.goal, photoCount, debounced]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <Alert severity="error">{error}</Alert>;
  const square = channel === 'instagram';
  const w = square ? 196 : 250;
  if (!candidates) return <Stack direction="row" spacing={1.5}>{[0, 1, 2].map((i) => <Skeleton key={i} variant="rectangular" width={w} height={square ? w : w * 0.525} />)}</Stack>;
  if (!candidates.length) return <Alert severity="warning">There is no layout for {photoCount} photo{photoCount === 1 ? '' : 's'} on this channel yet. Try a different number of photos, or ask the Admin to add one.</Alert>;

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${w + 16}px, 1fr))`, gap: 1.5 }}>
      {candidates.map((c, i) => {
        const on = c.layoutId === value;
        return (
          <Box key={c.layoutId} component="button" type="button" aria-pressed={on} onClick={() => onChange(c.layoutId)}
            sx={{ p: 1, border: `2px solid ${on ? brand.maroon : brand.line}`, borderRadius: 2, bgcolor: on ? brand.maroonTint : '#fff', cursor: 'pointer', font: 'inherit', textAlign: 'left', display: 'grid', gap: 0.75, justifyItems: 'start',
              '&:focus-visible': { outline: `3px solid ${brand.gold}`, outlineOffset: 2 }, '&:hover': { borderColor: brand.maroon } }}>
            <TemplateRenderer doc={c.document} width={w} photoUrls={photoUrls} label={`${FAMILY_LABEL[c.family] || c.family} layout preview`} />
            <Stack direction="row" spacing={0.75} alignItems="center" sx={{ width: '100%' }}>
              <Typography fontFamily={fonts.heading} fontWeight={700} fontSize={14} sx={{ textTransform: 'uppercase', flex: 1 }}>{FAMILY_LABEL[c.family] || c.name}</Typography>
              {i === 0 && <Chip size="small" label="Best match" sx={{ bgcolor: brand.gold, color: brand.ink, fontWeight: 700, height: 20 }} />}
              {on && <CheckIcon sx={{ color: brand.maroon, fontSize: 18 }} />}
            </Stack>
          </Box>
        );
      })}
    </Box>
  );
}
