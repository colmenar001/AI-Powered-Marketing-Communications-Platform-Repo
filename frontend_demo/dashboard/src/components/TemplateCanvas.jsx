import { Box } from '@mui/material';
import { fonts } from '../theme';

// Templates are data. Each one is a row the Admin manages (name, size, layout, colors, footer text, photo shape),
// and the server draws the real PNG from that same row. This file only previews it: there are no template names,
// sizes or colors written here except the fallbacks used when a template has no value for something.
export const LAYOUTS = [
  { v: 'photo-right', label: 'Photo on the right' },
  { v: 'photo-left', label: 'Photo on the left' },
  { v: 'photo-top', label: 'Photo on top (centered)' },
  { v: 'text-only', label: 'Text only (no photo)' },
];

export const DEFAULTS = {
  name: '', width: 1200, height: 630, layout: 'photo-right', bgColor: '#97002E', accentColor: '#FBAF3F', textColor: '#FFFFFF',
  footerText: 'Gannon University · Computer and Information Science', photoShape: 'circle',
};

export const defaultLayout = (w, h) => (w >= h * 1.3 ? 'photo-right' : 'photo-top');

// Missing or empty values fall back to the defaults, the same rule the server uses.
export function withDefaults(t) {
  const src = t || {};
  const clean = Object.fromEntries(Object.entries(src).filter(([, v]) => v !== null && v !== undefined && v !== ''));
  const width = Number(clean.width) || DEFAULTS.width, height = Number(clean.height) || DEFAULTS.height;
  return { ...DEFAULTS, ...clean, width, height, layout: LAYOUTS.some((l) => l.v === clean.layout) ? clean.layout : defaultLayout(width, height) };
}

const luminance = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};

// The same geometry the server uses (GraphicRenderer), in pixels of the real image, then turned into percentages.
function geometry(t) {
  const { width: w, height: h, layout } = t;
  const centered = layout === 'photo-top' || layout === 'text-only';
  const wide = w >= h * 1.3;
  const footerH = Math.round(h * (wide ? 0.15 : 0.10)), usableH = h - footerH, margin = w * 0.06;
  const nameSize = w * (centered ? 0.03 : 0.026), headSize = layout === 'text-only' ? w * 0.075 : w * (centered ? 0.058 : 0.046);
  const nameY = h * (centered ? 0.09 : 0.20), pad = h * 0.04, lineH = headSize * 1.23;
  let d = 0, photoX = 0, photoY = 0, textX = margin, textW = w - 2 * margin, headY = h * 0.34;
  if (layout === 'photo-right') { d = Math.min(w * 0.31, usableH * 0.78); photoX = w - margin - d; photoY = (usableH - d) / 2; textW = photoX - margin - w * 0.05; }
  else if (layout === 'photo-left') { d = Math.min(w * 0.31, usableH * 0.78); photoX = margin; photoY = (usableH - d) / 2; textX = photoX + d + w * 0.05; textW = w - textX - margin; }
  else if (layout === 'photo-top') { d = Math.min(w * 0.38, usableH * 0.42); photoX = (w - d) / 2; photoY = h * 0.13; textX = w * 0.08; textW = w * 0.84; headY = photoY + d + h * 0.10; }
  else { textX = w * 0.08; textW = w * 0.84; }
  const maxLines = Math.max(1, Math.min(6, Math.floor((usableH - pad - headY) / lineH) + 1));
  return { centered, footerH, usableH, margin, nameSize, headSize, nameY, d, photoX, photoY, textX, textW, headY, maxLines, textOnlyTop: h * 0.18, textOnlyH: usableH - pad - h * 0.18 };
}

const pctW = (px, w) => `${(px / w) * 100}%`;
const cqw = (px, w) => `${(px / w) * 100}cqw`;

// A live drawing of a template, for the picker, the editor and the Admin page.
export default function TemplateCanvas({ template, name, headline, photo, maxWidth }) {
  const t = withDefaults({ ...template, ...(name ? { name } : {}) });
  const g = geometry(t), w = t.width, h = t.height;
  const ink = t.textColor, onAccent = luminance(t.accentColor) > 0.5 ? '#3A0F19' : '#FFFFFF';
  const hasPhoto = g.d > 0;
  const shape = t.photoShape === 'square' ? '8%' : '50%';
  const real = typeof photo === 'string' && photo;

  return (
    <Box data-testid="template-canvas" data-layout={t.layout} data-size={`${w}x${h}`} sx={{ aspectRatio: `${w} / ${h}`, width: '100%', maxWidth, mx: maxWidth ? 'auto' : 0, bgcolor: t.bgColor, color: ink, position: 'relative', overflow: 'hidden', borderRadius: '3px', containerType: 'inline-size' }}>
      <Box sx={{ position: 'absolute', top: `${((g.nameY - g.nameSize * 0.85) / h) * 100}%`, left: g.centered ? 0 : pctW(g.textX, w), right: g.centered ? 0 : undefined, textAlign: g.centered ? 'center' : 'left',
        fontFamily: fonts.heading, fontWeight: 700, fontSize: cqw(g.nameSize, w), letterSpacing: '0.1em', color: t.accentColor, textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', maxWidth: pctW(w - 2 * g.margin, w) }}>
        {t.name}
      </Box>

      {t.layout === 'text-only' ? (
        <Box sx={{ position: 'absolute', left: pctW(g.textX, w), width: pctW(g.textW, w), top: `${(g.textOnlyTop / h) * 100}%`, height: `${(g.textOnlyH / h) * 100}%`, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
          <Box sx={{ fontFamily: fonts.heading, fontWeight: 700, fontSize: cqw(g.headSize, w), lineHeight: 1.05, textTransform: 'uppercase', display: '-webkit-box', WebkitLineClamp: g.maxLines, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{headline}</Box>
        </Box>
      ) : (
        <Box sx={{ position: 'absolute', left: pctW(g.textX, w), width: pctW(g.textW, w), top: `${((g.headY - g.headSize * 0.85) / h) * 100}%`, textAlign: g.centered ? 'center' : 'left',
          fontFamily: fonts.heading, fontWeight: 700, fontSize: cqw(g.headSize, w), lineHeight: 1.05, textTransform: 'uppercase', display: '-webkit-box', WebkitLineClamp: g.maxLines, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {headline}
        </Box>
      )}

      {hasPhoto && (
        <Box sx={{ position: 'absolute', left: pctW(g.photoX, w), top: `${(g.photoY / h) * 100}%`, width: pctW(g.d, w), aspectRatio: '1', borderRadius: shape, display: 'grid', placeItems: 'center', fontSize: cqw(w * 0.026, w), textAlign: 'center',
          ...(real ? { border: `2px solid ${ink}`, backgroundImage: `url(${photo})`, backgroundSize: 'cover', backgroundPosition: 'center' }
            : photo ? { border: `2px solid ${ink}`, background: 'radial-gradient(circle at 50% 38%, #E8CDB5 0 22%, transparent 23%), radial-gradient(ellipse at 50% 100%, #3B4A63 0 48%, transparent 49%), #C9D3DF' }
              : { border: `2px dashed ${ink}`, bgcolor: 'rgba(255,255,255,.08)' }) }}>
          {!photo && <span>Photo<br />placeholder</span>}
        </Box>
      )}

      <Box sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${(g.footerH / h) * 100}%`, bgcolor: t.accentColor, color: onAccent, display: 'flex', alignItems: 'center', justifyContent: g.centered ? 'center' : 'flex-start', px: pctW(g.margin, w),
        fontFamily: fonts.heading, fontWeight: 700, fontSize: cqw(w * 0.023, w), textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden' }}>
        {t.footerText}
      </Box>
    </Box>
  );
}

// A small preview of a template in the picker: the same drawing, at thumbnail size.
export function TemplateThumb({ template }) {
  return <TemplateCanvas template={template} headline="Headline" photo />;
}
