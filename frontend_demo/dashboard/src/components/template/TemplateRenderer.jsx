import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Box } from '@mui/material';
import { gridBox, styleCss } from '../../lib-template';
import lockup from '../../assets/template/gu-lockup-ondark.png';
import mark from '../../assets/template/gu-mark.png';

const BUILTIN_LOGOS = { 'builtin:gu-lockup': lockup, 'builtin:gu-mark': mark };

const rgba = (hex, a) => {
  const v = parseInt((hex || '#000000').slice(1), 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`;
};

// Labelled details and joined details, drawn the same way the Java renderer lays them out.
function Details({ el, tokens }) {
  const st = tokens.styles[el.style] || {};
  const colors = tokens.colors;
  const items = el.items || [];
  if (!st.labelled) {
    const sep = (st.joiner || '<br>').includes('<br>') ? '\n' : (st.joiner || '').replaceAll('&nbsp;', ' ');
    return <span style={{ whiteSpace: sep === '\n' ? 'pre-line' : 'normal' }}>{items.map((i) => i.value).join(sep)}</span>;
  }
  const lab = tokens.styles[st.labelStyle || 'label'] || {};
  const labelCss = { ...styleCss(lab), fontSize: lab.px, color: colors[el.labelColor || el.color], marginBottom: lab.px * 0.2, whiteSpace: 'nowrap' };
  if (st.columns) {
    return (
      <span style={{ display: 'flex', gap: `${st.colGap ?? 1.4}em` }}>
        {items.map((i) => <span key={i.key} style={{ display: 'block' }}><span style={{ ...labelCss, display: 'block' }}>{i.label}</span><span style={{ display: 'block', whiteSpace: 'nowrap' }}>{i.value}</span></span>)}
      </span>
    );
  }
  return items.map((i, n) => (
    <span key={i.key} style={{ display: 'block', marginBottom: n < items.length - 1 ? `${st.gap ?? 0.35}em` : 0 }}>
      <span style={{ ...labelCss, display: 'block' }}>{i.label}</span>
      <span style={{ display: 'block' }}>{i.value}</span>
    </span>
  ));
}

/**
 * Draws a design document (template_instance.document) at any display width. The canvas is laid out at its real
 * pixel size and scaled with a CSS transform, so text fitting works in true pixels, like the server renderer.
 * Interactive mode adds selection, a move handle (the element) and a resize handle (bottom-right corner).
 */
export default function TemplateRenderer({ doc, width = 480, photoSrc, photoUrls, selectedId, onSelect, onDragStart, onFits, interactive = false, label }) {
  const canvasRef = useRef(null);
  const [fontsReady, setFontsReady] = useState(0);
  useEffect(() => { let on = true; document.fonts?.ready?.then(() => on && setFontsReady((n) => n + 1)); return () => { on = false; }; }, []);

  const { format, tokens } = doc;
  const scale = width / format.width;

  // Text fit: the largest size between the style's minPx and maxPx at which the text fits its box.
  useLayoutEffect(() => {
    const root = canvasRef.current;
    if (!root) return;
    const fits = {};
    root.querySelectorAll('[data-fit]').forEach((box) => {
      const inner = box.firstElementChild;
      const min = Number(box.dataset.min), max = Number(box.dataset.max);
      const fitsAt = (px) => { inner.style.fontSize = `${px}px`; return inner.scrollHeight <= box.clientHeight + 0.5 && inner.scrollWidth <= box.clientWidth + 0.5; };
      let best = min, overflow = true;
      for (let px = max; px >= min; px--) { if (fitsAt(px)) { best = px; overflow = false; break; } }
      inner.style.fontSize = `${best}px`;
      fits[box.dataset.fit] = { px: best, overflow: overflow && box.clientHeight > 0 };
    });
    onFits?.(fits);
  }, [doc, fontsReady]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Box role="img" aria-label={label || 'Graphic preview'} sx={{ width, height: format.height * scale, position: 'relative', overflow: 'hidden', borderRadius: '3px', boxShadow: '0 1px 3px rgba(0,0,0,.18)', flexShrink: 0 }}>
      <div ref={canvasRef} style={{ position: 'absolute', left: 0, top: 0, width: format.width, height: format.height, transform: `scale(${scale})`, transformOrigin: '0 0', background: tokens.colors[doc.background?.color] || '#fff' }}
        onPointerDown={interactive ? (e) => { if (e.target === canvasRef.current) onSelect?.(null); } : undefined}>
        {doc.elements.map((el, idx) => {
          if (el.hidden && !(interactive && el.id === selectedId)) return null;
          const b = gridBox(format, el);
          const pos = { position: 'absolute', left: b.x, top: b.y, width: b.w, height: b.h };
          const selectable = interactive && (el.type === 'text' || el.type === 'image');
          const sel = interactive && el.id === selectedId;
          const handlers = selectable ? { onPointerDown: (e) => { e.stopPropagation(); onSelect?.(el.id); onDragStart?.(el.id, 'move', e); } } : {};
          const cursor = selectable ? { cursor: 'move' } : {};
          let body = null;
          if (el.type === 'image') {
            const url = photoUrls?.[doc.elements.slice(0, idx).filter((x) => x.type === 'image').length] || (el.image?.assetId != null ? photoSrc?.(el.image.assetId) : null);
            const c = el.image?.crop || { x: 0.5, y: 0.5, zoom: 1 };
            body = url
              ? <img src={url} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${c.x * 100}% ${c.y * 100}%`, transform: `scale(${c.zoom})`, transformOrigin: `${c.x * 100}% ${c.y * 100}%`, display: 'block', pointerEvents: 'none' }} />
              : <div style={{ width: '100%', height: '100%', background: '#8E8E94', display: 'grid', placeItems: 'center', color: '#F2F2F2', fontFamily: '"Roboto Condensed", sans-serif', fontWeight: 700, letterSpacing: '0.12em', fontSize: Math.max(14, Math.min(28, b.w / 12)) }}>ADD PHOTO</div>;
            body = <div style={{ ...pos, ...cursor, overflow: 'hidden' }} {...handlers}>{body}</div>;
          } else if (el.type === 'shape') {
            const color = tokens.colors[el.fill?.color];
            const op = el.fill?.opacity ?? 1;
            if (el.shape === 'line') {
              const wt = el.fill?.weight ?? tokens.spacing?.rule ?? 3;
              const len = el.length ?? 1;
              const edge = el.edge || 'top';
              const r = edge === 'bottom' ? { left: b.x, top: b.y + b.h - wt, width: b.w * len, height: wt }
                : edge === 'left' ? { left: b.x, top: b.y, width: wt, height: b.h * len }
                  : edge === 'right' ? { left: b.x + b.w - wt, top: b.y, width: wt, height: b.h * len }
                    : { left: b.x, top: b.y, width: b.w * len, height: wt };
              body = <div style={{ position: 'absolute', ...r, background: color, opacity: op, pointerEvents: 'none' }} />;
            } else if (el.fill?.gradient === 'to-top') {
              body = <div style={{ ...pos, background: `linear-gradient(to top, ${rgba(color, op)}, ${rgba(color, 0)})`, pointerEvents: 'none' }} />;
            } else {
              body = <div style={{ ...pos, background: color, opacity: op, pointerEvents: 'none' }} />;
            }
          } else if (el.type === 'logo') {
            const ref = tokens.logos?.[el.variant] || (el.variant === 'onLight' ? 'builtin:gu-mark' : 'builtin:gu-lockup');
            const src = BUILTIN_LOGOS[ref] || (ref?.startsWith('asset:') ? photoSrc?.(Number(ref.slice(6))) : null);
            const jc = { left: 'flex-start', right: 'flex-end', center: 'center' }[el.align || 'left'];
            const ai = { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[el.valign || 'bottom'];
            body = <div style={{ ...pos, display: 'flex', justifyContent: jc, alignItems: ai, pointerEvents: 'none' }}>{src && <img src={src} alt="Gannon University" style={{ height: Math.min(el.heightPx || 48, b.h), maxWidth: '100%', objectFit: 'contain' }} />}</div>;
          } else if (el.type === 'text') {
            const st = tokens.styles[el.style] || {};
            const jc = { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[el.valign || 'top'];
            body = (
              <div data-fit={el.id} data-min={st.minPx ?? 16} data-max={st.maxPx ?? 40} {...handlers}
                style={{ ...pos, ...cursor, display: 'flex', flexDirection: 'column', justifyContent: jc, textAlign: el.align || 'left', color: tokens.colors[el.color], opacity: el.hidden ? 0.35 : 1 }}>
                <div style={{ ...styleCss(st), fontSize: st.maxPx ?? 40 }}>{el.items ? <Details el={el} tokens={tokens} /> : (el.text || (sel ? 'Type here' : ''))}</div>
              </div>
            );
          }
          return (
            <div key={el.id} style={{ display: 'contents' }}>
              {body}
              {sel && (
                <div style={{ ...pos, outline: `${3 / scale}px solid #FBAF3F`, outlineOffset: 0, pointerEvents: 'none', boxShadow: `0 0 0 ${1 / scale}px #1B1B1F inset` }}>
                  {!(el.locks?.resize) && !(el.bleed?.length) && (
                    <div onPointerDown={(e) => { e.stopPropagation(); onDragStart?.(el.id, 'resize', e); }} aria-label="Resize"
                      style={{ position: 'absolute', right: -14 / scale, bottom: -14 / scale, width: 28 / scale, height: 28 / scale, background: '#FBAF3F', border: `${2 / scale}px solid #1B1B1F`, borderRadius: 4 / scale, cursor: 'nwse-resize', pointerEvents: 'auto' }} />
                  )}
                </div>
              )}
            </div>
          );
        })}
        {interactive && selectedId && (() => {
          // Faint grid while an element is selected, so snapping is visible.
          const s = format.safe, cw = (format.width - s.left - s.right) / format.cols, ch = (format.height - s.top - s.bottom) / format.rows;
          return <div style={{ position: 'absolute', left: s.left, top: s.top, width: format.width - s.left - s.right, height: format.height - s.top - s.bottom, pointerEvents: 'none',
            backgroundImage: `linear-gradient(to right, rgba(251,175,63,.35) ${1 / scale}px, transparent ${1 / scale}px), linear-gradient(to bottom, rgba(251,175,63,.35) ${1 / scale}px, transparent ${1 / scale}px)`,
            backgroundSize: `${cw}px ${ch}px`, outline: `${1 / scale}px dashed rgba(251,175,63,.8)` }} />;
        })()}
      </div>
    </Box>
  );
}
