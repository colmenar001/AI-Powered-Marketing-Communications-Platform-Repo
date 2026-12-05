import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, Divider, IconButton, MenuItem, Slider, Stack, Switch, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography, FormControlLabel } from '@mui/material';
import UndoIcon from '@mui/icons-material/Undo';
import RedoIcon from '@mui/icons-material/Redo';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import TemplateRenderer from './TemplateRenderer';
import useAssetUrls, { assetIdsOf } from './useAssetUrls';
import ChecksList from '../ChecksList';
import { api } from '../../api';
import { preparePhoto } from '../../lib-photo';
import { canMove, cellSize, elementLabel, isBlocked, liveChecks, nudge, updateElement } from '../../lib-template';
import { brand, fonts } from '../../theme';

export const FAMILIES = [
  { v: 'A-editorial', label: 'Editorial' },
  { v: 'B-fullbleed', label: 'Full-bleed photo' },
  { v: 'C-typeled', label: 'Crimson type-led' },
];

// Undo/redo as plain local state (no state library): past and future stacks around the present design.
function history(state, action) {
  switch (action.type) {
    case 'load': return { past: [], present: action.doc, future: [], live: null };
    case 'set': return { past: [...state.past, state.present].slice(-60), present: action.doc, future: [], live: null };
    case 'live': return { ...state, live: action.doc };   // while dragging: shown, not yet in history
    case 'commit': return state.live ? { past: [...state.past, state.present].slice(-60), present: state.live, future: [], live: null } : state;
    case 'undo': return state.past.length ? { past: state.past.slice(0, -1), present: state.past[state.past.length - 1], future: [state.present, ...state.future], live: null } : state;
    case 'redo': return state.future.length ? { past: [...state.past, state.present], present: state.future[0], future: state.future.slice(1), live: null } : state;
    default: return state;
  }
}

/**
 * The faculty member's graphic editor (Request page, "Post image" / "Header image" tab).
 * Click an element to select it, drag to move (snaps to the grid), drag the gold corner to resize, arrow keys nudge
 * (Shift+arrows resize). Text, details and photos are edited in the panel. The logo, colors and layout shapes are locked.
 * Saving sends the design to the server, which re-checks it and renders the final PNG.
 */
export default function TemplateEditor({ request, onSaved }) {
  const id = request.requestId;
  const [view, setView] = useState(null);           // the server's answer: { document, checks, slots, photos, editable, saved }
  const [savedDoc, setSavedDoc] = useState(null);
  const [h, dispatch] = useReducer(history, { past: [], present: null, future: [], live: null });
  const [selected, setSelected] = useState(null);
  const [fits, setFits] = useState({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [width, setWidth] = useState(520);
  const wrap = useRef(null);
  const drag = useRef(null);
  const fileRef = useRef(null);

  const doc = h.live || h.present;
  const dirty = !!(h.present && savedDoc && JSON.stringify(h.present) !== JSON.stringify(savedDoc));

  const load = useCallback((v, saved) => {
    setView(v); dispatch({ type: 'load', doc: v.document });
    if (saved) setSavedDoc(v.document);
  }, []);

  useEffect(() => {
    setError('');
    api.getDesign(id).then((v) => load(v, true)).catch((e) => setError(e.message));
  }, [id, load]);

  // Fit the canvas to the column: square posts up to 520 px wide, website images up to the column width.
  useEffect(() => {
    if (!wrap.current || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, Math.min(e.contentRect.width, doc?.format.width > doc?.format.height ? 760 : 520))));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, [doc?.format.width, doc?.format.height]);

  const photoIds = (view?.photos || []).map((p) => p.id);
  const urls = useAssetUrls(assetIdsOf(doc, photoIds));

  const set = (next) => next && dispatch({ type: 'set', doc: next });
  const sel = doc?.elements.find((e) => e.id === selected);
  const editable = view?.editable !== false;

  // ---------------- dragging (pointer events, snapped to whole grid cells)
  const onDragStart = (elId, kind, e) => {
    if (!editable) return;
    const el = doc.elements.find((x) => x.id === elId);
    if (!el || !canMove(el)) return;
    if (kind === 'move' && el.locks?.move) return;
    if (kind === 'resize' && el.locks?.resize) return;
    e.preventDefault();
    drag.current = { id: elId, kind, x: e.clientX, y: e.clientY, base: doc };
    const move = (ev) => {
      const d = drag.current;
      if (!d) return;
      const scale = width / d.base.format.width;
      const cell = cellSize(d.base.format);
      const dc = Math.round((ev.clientX - d.x) / scale / cell.w), dr = Math.round((ev.clientY - d.y) / scale / cell.h);
      const next = d.kind === 'move' ? nudge(d.base, d.id, { dc, dr }) : nudge(d.base, d.id, { dw: dc, dh: dr });
      dispatch({ type: 'live', doc: next || d.base });
    };
    const up = () => { drag.current = null; dispatch({ type: 'commit' }); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const onKey = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); dispatch({ type: e.shiftKey ? 'redo' : 'undo' }); return; }
    if (!sel || !editable || ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) { e.preventDefault(); set(e.shiftKey ? nudge(doc, sel.id, { dw: d[0], dh: d[1] }) : nudge(doc, sel.id, { dc: d[0], dr: d[1] })); }
    if (e.key === 'Escape') setSelected(null);
  };

  // ---------------- server actions
  const run = async (label, fn) => {
    setBusy(label); setError(''); setNote('');
    try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(''); }
  };
  const save = () => run('save', async () => {
    const v = await api.saveDesign(id, doc);
    load(v, true);
    setNote(v.blocked ? 'Saved. Fix the blocking issue below before you submit.' : 'Saved and checked.');
    onSaved?.(v);
  });
  const reset = () => run('reset', async () => { const v = await api.getDesign(id, true); set(v.document); setNote('Back to the layout. Save to keep it.'); });
  const variant = (photoCount, family) => run('variant', async () => {
    const v = await api.designVariant(id, photoCount, family);
    set(v.document); setSelected(null);
    setNote(`Switched layout. ${v.document.photoCount > (doc.photoCount || 0) ? 'Pick or upload the new photo, then ' : ''}Save to keep it.`);
  });
  const upload = (file) => run('upload', async () => {
    const ready = await preparePhoto(file);
    const asset = await api.addDesignPhoto(id, ready);
    setView((v) => ({ ...v, photos: [...(v.photos || []), asset] }));
    if (sel?.type === 'image') set(updateElement(doc, sel.id, { image: { ...sel.image, assetId: asset.id, crop: { x: 0.5, y: 0.5, zoom: 1 } } }));
  });
  const downloadPng = () => run('png', async () => {
    const blob = await api.graphicPng(id);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `request-${id}-graphic.png`; a.click();
    URL.revokeObjectURL(a.href);
  });

  if (error && !doc) return <Alert severity="error">{error}</Alert>;
  if (!doc) return <Typography color="text.secondary">Loading the graphic…</Typography>;

  const checks = dirty || !view?.saved ? liveChecks(doc, fits) : view.checks;
  const photoCount = doc.photoCount || 0;

  return (
    <Stack spacing={2} onKeyDown={onKey}>
      {/* Toolbar */}
      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
        <Tooltip title="Undo (Ctrl/Cmd+Z)"><span><IconButton size="small" aria-label="Undo" disabled={!h.past.length} onClick={() => dispatch({ type: 'undo' })}><UndoIcon fontSize="small" /></IconButton></span></Tooltip>
        <Tooltip title="Redo (Ctrl/Cmd+Shift+Z)"><span><IconButton size="small" aria-label="Redo" disabled={!h.future.length} onClick={() => dispatch({ type: 'redo' })}><RedoIcon fontSize="small" /></IconButton></span></Tooltip>
        <Tooltip title="Reset to the layout"><span><IconButton size="small" aria-label="Reset to layout" disabled={!editable || !!busy} onClick={reset}><RestartAltIcon fontSize="small" /></IconButton></span></Tooltip>
        <Divider flexItem orientation="vertical" />
        <Typography fontSize={13} color="text.secondary" sx={{ fontWeight: 600 }}>Photos</Typography>
        <ToggleButtonGroup size="small" exclusive value={photoCount} onChange={(_, n) => n !== null && n !== photoCount && variant(n)} disabled={!editable || !!busy} aria-label="Number of photos">
          {[0, 1, 2, 3].map((n) => <ToggleButton key={n} value={n} sx={{ px: 1.25, py: 0.25 }} aria-label={`${n} photos`}>{n}</ToggleButton>)}
        </ToggleButtonGroup>
        <TextField select size="small" label="Layout" value={doc.family} onChange={(e) => variant(photoCount, e.target.value)} disabled={!editable || !!busy} sx={{ minWidth: 170 }}>
          {FAMILIES.map((f) => <MenuItem key={f.v} value={f.v}>{f.label}</MenuItem>)}
        </TextField>
        <Box sx={{ flex: 1 }} />
        {dirty && <Chip size="small" color="warning" variant="outlined" label="Unsaved changes" />}
        <Button variant="contained" disabled={!editable || !!busy || (!dirty && view?.saved)} onClick={save}>{busy === 'save' ? 'Checking…' : 'Save graphic'}</Button>
      </Stack>
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      {note && <Alert severity="info" onClose={() => setNote('')}>{note}</Alert>}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: 'minmax(0,1fr) 300px' }, gap: 2.5, alignItems: 'start' }}>
        {/* Canvas */}
        <Box ref={wrap} tabIndex={0} aria-label="Graphic editor canvas. Arrow keys move the selected element, Shift with arrows resizes it." sx={{ minWidth: 0, outline: 'none', '&:focus-visible': { outline: `3px solid ${brand.gold}`, outlineOffset: 4 } }}>
          <TemplateRenderer doc={doc} width={width} interactive={editable} selectedId={selected} onSelect={setSelected} onDragStart={onDragStart}
            onFits={setFits} photoSrc={(aid) => urls[aid]} label={`${request.channel === 'instagram' ? 'Instagram post' : 'Website header'} graphic`} />
          <Typography fontSize={12} color="text.secondary" sx={{ mt: 1 }}>
            {doc.format.width} × {doc.format.height} px · {FAMILIES.find((f) => f.v === doc.family)?.label} layout · styled for {doc.audience?.replace('_', ' ')} · the PNG is drawn by the server from this design
          </Typography>
        </Box>

        {/* Inspector */}
        <Box sx={{ p: 2, bgcolor: brand.band, borderRadius: 2, borderLeft: `4px solid ${brand.gold}` }}>
          {!sel ? (
            <Stack spacing={1}>
              <Typography fontFamily={fonts.heading} fontWeight={700} sx={{ textTransform: 'uppercase' }}>Edit the graphic</Typography>
              <Typography fontSize={13.5}>Click the headline, the details or a photo to change it. Drag to move it on the grid; drag the gold corner to resize.</Typography>
              <Typography fontSize={13.5} color="text.secondary">The logo, colors and fonts come from the Gannon brand kit and are locked.</Typography>
              <Stack spacing={0.5} sx={{ pt: 1 }}>
                {doc.elements.filter((e) => e.type === 'text' || e.type === 'image').map((e) => (
                  <Button key={e.id} size="small" color="inherit" sx={{ justifyContent: 'flex-start', fontFamily: fonts.body, textTransform: 'none', fontWeight: 500 }} onClick={() => setSelected(e.id)}>
                    {elementLabel(e)}{e.hidden ? ' (hidden)' : ''}
                  </Button>
                ))}
              </Stack>
            </Stack>
          ) : (
            <Inspector el={sel} doc={doc} view={view} urls={urls} editable={editable} busy={busy}
              onChange={(patch) => set(updateElement(doc, sel.id, patch))} onUpload={() => fileRef.current?.click()} onClose={() => setSelected(null)} />
          )}
          <input ref={fileRef} type="file" hidden accept="image/jpeg,image/png" onChange={(e) => { if (e.target.files[0]) upload(e.target.files[0]); e.target.value = ''; }} />
        </Box>
      </Box>

      <Box sx={{ p: 2, border: `1px solid ${brand.line}`, borderRadius: 2 }}>
        <ChecksList title={dirty || !view?.saved ? 'Graphic checks (live, save to confirm)' : 'Graphic checks'} checks={checks} />
        {isBlocked(checks) && <Typography fontSize={13} color="error.main" fontWeight={700} sx={{ mt: 1 }}>A blocking issue stops Submit until it is fixed.</Typography>}
      </Box>
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
        <Button variant="outlined" color="inherit" disabled={dirty || !!busy} onClick={downloadPng}>{busy === 'png' ? 'Rendering…' : 'Download PNG'}</Button>
        {dirty && <Typography fontSize={12.5} color="text.secondary">Save first: the PNG is drawn from the saved design.</Typography>}
      </Stack>
    </Stack>
  );
}

function Inspector({ el, doc, view, urls, editable, busy, onChange, onUpload, onClose }) {
  const locked = el.locks?.editText;
  const header = (
    <Stack direction="row" alignItems="center" spacing={1}>
      <Typography fontFamily={fonts.heading} fontWeight={700} sx={{ textTransform: 'uppercase', flex: 1 }}>{elementLabel(el)}</Typography>
      <Button size="small" color="inherit" onClick={onClose}>Done</Button>
    </Stack>
  );
  const visibility = !el.locks?.delete && (el.type === 'text') && (
    <FormControlLabel control={<Switch checked={!el.hidden} disabled={!editable} onChange={(e) => onChange({ hidden: !e.target.checked, userHidden: !e.target.checked })} />} label="Show on the graphic" />
  );

  if (el.type === 'image') {
    const crop = el.image?.crop || { x: 0.5, y: 0.5, zoom: 1 };
    const setCrop = (k, v) => onChange({ image: { ...el.image, crop: { ...crop, [k]: v } } });
    return (
      <Stack spacing={1.5}>
        {header}
        <Typography fontSize={13} color="text.secondary">Pick one of your photos or upload a new one. Only your own photos or approved library photos can be used.</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0.75 }}>
          {(view?.photos || []).map((p) => (
            <Box key={p.id} component="button" type="button" aria-pressed={el.image?.assetId === p.id} disabled={!editable} onClick={() => onChange({ image: { assetId: p.id, crop: { x: 0.5, y: 0.5, zoom: 1 } } })}
              sx={{ p: 0, aspectRatio: '1', border: `2px solid ${el.image?.assetId === p.id ? brand.maroon : 'transparent'}`, borderRadius: 1, overflow: 'hidden', cursor: 'pointer', bgcolor: '#ccc' }}>
              {urls[p.id] && <img src={urls[p.id]} alt={`Photo ${p.id}`} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
            </Box>
          ))}
          <Box component="button" type="button" onClick={onUpload} disabled={!editable || !!busy} aria-label="Upload a photo"
            sx={{ aspectRatio: '1', border: `2px dashed ${brand.maroon}`, borderRadius: 1, bgcolor: '#fff', cursor: 'pointer', display: 'grid', placeItems: 'center', color: brand.maroon }}>
            <AddPhotoAlternateOutlinedIcon />
          </Box>
        </Box>
        {busy === 'upload' && <Typography fontSize={12.5}>Uploading and scanning…</Typography>}
        {el.image?.assetId != null && (
          <>
            <Typography fontSize={13} fontWeight={600}>Crop</Typography>
            <Typography fontSize={12} color="text.secondary" id={`${el.id}-x`}>Left · right</Typography>
            <Slider size="small" min={0} max={1} step={0.01} value={crop.x} disabled={!editable} onChange={(_, v) => setCrop('x', v)} aria-labelledby={`${el.id}-x`} />
            <Typography fontSize={12} color="text.secondary" id={`${el.id}-y`}>Top · bottom</Typography>
            <Slider size="small" min={0} max={1} step={0.01} value={crop.y} disabled={!editable} onChange={(_, v) => setCrop('y', v)} aria-labelledby={`${el.id}-y`} />
            <Typography fontSize={12} color="text.secondary" id={`${el.id}-z`}>Zoom</Typography>
            <Slider size="small" min={1} max={3} step={0.05} value={crop.zoom} disabled={!editable} onChange={(_, v) => setCrop('zoom', v)} aria-labelledby={`${el.id}-z`} />
          </>
        )}
        {el.bleed?.length > 0 && <Typography fontSize={12} color="text.secondary"><LockOutlinedIcon sx={{ fontSize: 14, verticalAlign: '-2px' }} /> This photo runs to the edge, so its position is set by the layout.</Typography>}
      </Stack>
    );
  }

  if (el.items) {
    const slots = (view?.slots || []).filter((s) => (el.allowedKeys || []).includes(s.key));
    const items = el.items || [];
    const setValue = (slot, value) => {
      const has = items.some((i) => i.key === slot.key);
      const next = has ? items.map((i) => (i.key === slot.key ? { ...i, value, edited: true } : i))
        : [...items, { key: slot.key, label: slot.label, value, source: 'input', maxChars: slot.maxChars, edited: true }];
      onChange({ items: next.filter((i) => i.value.trim() !== '' || i.key === slot.key), edited: true });
    };
    const shown = slots.filter((s) => items.some((i) => i.key === s.key));
    const more = slots.filter((s) => !items.some((i) => i.key === s.key));
    const full = items.filter((i) => i.value.trim()).length >= (el.maxItems ?? 3);
    return (
      <Stack spacing={1.25}>
        {header}
        <Typography fontSize={13} color="text.secondary">Up to {el.maxItems ?? 3} details. Clear a field to remove it.</Typography>
        {shown.map((s) => {
          const it = items.find((i) => i.key === s.key);
          return <TextField key={s.key} id={`detail-${s.key}`} size="small" label={s.label} value={it?.value || ''} disabled={!editable}
            onChange={(e) => setValue(s, e.target.value.slice(0, 200))} helperText={it?.maxChars ? `${(it.value || '').length} / ${it.maxChars}` : ' '} sx={{ bgcolor: '#fff' }} />;
        })}
        {more.length > 0 && !full && (
          <TextField select size="small" label="Add a detail" value="" disabled={!editable} onChange={(e) => setValue(slots.find((s) => s.key === e.target.value), ' ')} sx={{ bgcolor: '#fff' }}>
            {more.map((s) => <MenuItem key={s.key} value={s.key}>{s.label}{s.source === 'input' ? ' (type it in)' : ''}</MenuItem>)}
          </TextField>
        )}
        {visibility}
      </Stack>
    );
  }

  const len = (el.text || '').length;
  return (
    <Stack spacing={1.25}>
      {header}
      {locked ? (
        <Typography fontSize={13}><LockOutlinedIcon sx={{ fontSize: 15, verticalAlign: '-2px' }} /> {el.text} comes from the brand kit and can't be edited here.</Typography>
      ) : (
        <TextField id={`text-${el.id}`} label="Text" value={el.text || ''} multiline minRows={el.id === 'headline' ? 2 : 1} disabled={!editable}
          onChange={(e) => onChange({ text: e.target.value.slice(0, 300), edited: true, hidden: el.userHidden ? true : !e.target.value.trim() })}
          helperText={el.maxChars ? `${len} / ${el.maxChars} characters${len > el.maxChars ? ' (shorter reads better)' : ''}` : `${len} characters`}
          error={el.maxChars ? len > el.maxChars : false} sx={{ bgcolor: '#fff' }} />
      )}
      {el.textSource?.startsWith('draft:') && !el.edited && <Typography fontSize={12} color="text.secondary">Follows your article headline until you edit it here.</Typography>}
      {visibility}
    </Stack>
  );
}
