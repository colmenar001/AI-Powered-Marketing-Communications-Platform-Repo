import { Box, Button, Stack, Typography } from '@mui/material';
import { fonts } from '../theme';

// Color always comes with words (WCAG): each sentence also gets a symbol, and the legend names each color.
export const LOOK = {
  supported: { bg: 'rgba(46,125,79,.12)', line: '#2E7D4F', sym: '✓', label: 'Matches your source' },
  unclear: { bg: 'rgba(178,106,0,.15)', line: '#B26A00', sym: '!', label: 'General statement, check it' },
  contradicted: { bg: 'rgba(198,40,40,.12)', line: '#C62828', sym: '✕', label: 'Contradicts your source, must fix' },
  none: { bg: 'rgba(0,0,0,.05)', line: '#9E9E9E', sym: '–', label: 'Nothing to check' },
};

export function Legend() {
  return (
    <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap sx={{ fontSize: 12.5, color: 'text.secondary' }}>
      {['supported', 'unclear', 'contradicted'].map((k) => (
        <Box key={k} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          <Box sx={{ width: 14, height: 14, bgcolor: LOOK[k].bg, borderBottom: `2px solid ${LOOK[k].line}`, display: 'grid', placeItems: 'center', fontSize: 10, fontWeight: 700, color: LOOK[k].line }}>{LOOK[k].sym}</Box>
          {LOOK[k].label}
        </Box>
      ))}
    </Stack>
  );
}

export default function SentenceView({ sentences = [], selected, onSelect, onFix }) {
  const sel = selected != null ? sentences[selected] : null;
  return (
    <Stack spacing={1.5}>
      <Box sx={{ lineHeight: 2.1, fontSize: 15.5 }}>
        {sentences.map((s, i) => {
          const l = LOOK[s.status] || LOOK.none;
          return (
            <Box
              key={i} component="span" role="button" tabIndex={0}
              aria-label={`${l.label}: ${s.text}`}
              onClick={() => onSelect?.(i)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect?.(i))}
              sx={{
                bgcolor: l.bg, borderBottom: `2px solid ${l.line}`, px: 0.5, py: 0.25, mr: 0.5, cursor: 'pointer', borderRadius: '2px',
                outline: selected === i ? `2px solid ${l.line}` : 'none', outlineOffset: 1,
                '&:focus-visible': { outline: `2px solid ${l.line}` },
              }}
            >
              <Box component="sup" sx={{ color: l.line, fontWeight: 700, mr: 0.25 }}>{l.sym}</Box>{s.text}
            </Box>
          );
        })}
      </Box>
      {sel && (
        <Box sx={{ p: 1.5, borderRadius: 1, border: '1px solid', borderColor: 'divider', bgcolor: 'background.default' }}>
          <Typography sx={{ fontFamily: fonts.mono, fontSize: 11.5, color: LOOK[sel.status].line, fontWeight: 500 }}>
            {LOOK[sel.status].label.toUpperCase()}
          </Typography>
          <Typography fontSize={14} sx={{ mt: 0.5 }}>{sel.source}</Typography>
          {sel.fix && onFix && (
            <Button variant="contained" size="small" sx={{ mt: 1.25 }} onClick={() => onFix(sel)}>
              Use the date from my paper
            </Button>
          )}
        </Box>
      )}
    </Stack>
  );
}
