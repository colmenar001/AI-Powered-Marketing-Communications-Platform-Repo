// Template system helpers (FR-3). Pure functions, no React.
// This mirrors the Java engine in backend .../studio/template/ (TemplateResolver, DesignValidator, DesignRenderer.box)
// so mock mode and live previews behave like the server. The server stays the source of truth: it re-checks every
// save and draws the final PNG.

// ---------------------------------------------------------------- geometry (TEMPLATE_SYSTEM.md §9.2)
/** Grid units -> pixels, extended to the canvas edge on the element's bleed sides. */
export function gridBox(format, el) {
  const s = format.safe || { top: 0, right: 0, bottom: 0, left: 0 };
  const cw = (format.width - s.left - s.right) / format.cols;
  const ch = (format.height - s.top - s.bottom) / format.rows;
  const b = el.box;
  let x = s.left + b.c * cw, y = s.top + b.r * ch, w = b.w * cw, h = b.h * ch;
  const bleed = el.bleed || [];
  if (bleed.includes('left')) { w += x; x = 0; }
  if (bleed.includes('top')) { h += y; y = 0; }
  if (bleed.includes('right')) w = format.width - x;
  if (bleed.includes('bottom')) h = format.height - y;
  return { x, y, w, h };
}

/** Size of one grid cell in pixels (used to snap drags). */
export function cellSize(format) {
  const s = format.safe;
  return { w: (format.width - s.left - s.right) / format.cols, h: (format.height - s.top - s.bottom) / format.rows };
}

// ---------------------------------------------------------------- WCAG contrast (same formulas as Contrast.java)
export function hexRgb(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) throw new Error('Colors must look like #97002E.');
  const v = parseInt(hex.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}
export function luminance(c) {
  const f = (x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
export function ratio(a, b) {
  const [ca, cb] = [typeof a === 'string' ? hexRgb(a) : a, typeof b === 'string' ? hexRgb(b) : b];
  const la = luminance(ca), lb = luminance(cb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
export const blend = (top, bottom, a) => top.map((t, i) => t * a + bottom[i] * (1 - a));
export const required = (px) => (px >= 48 ? 3 : 4.5);

// ---------------------------------------------------------------- the generator (TemplateResolver.build)
const clone = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));

export function resolveTokens(brand, styleOverrides = {}, aud = {}) {
  const t = clone(brand);
  for (const [name, over] of Object.entries(styleOverrides || {})) {
    const st = t.styles[name] || {};
    for (const [k, v] of Object.entries(over)) { if (v === null) delete st[k]; else st[k] = v; }
    t.styles[name] = st;
  }
  const scale = aud.headlineScale ?? 1;
  for (const [name, st] of Object.entries(t.styles)) {
    if (!name.startsWith('headline')) continue;
    st.maxPx = Math.max(st.minPx ?? 40, Math.round((st.maxPx ?? 100) * scale));
    if (aud.headlineCase === 'upper') st.case = 'upper';
    else if (aud.headlineCase === 'sentence') delete st.case;
  }
  return t;
}

function slotValue(slot, input) {
  const src = slot.source || 'input';
  if (src.startsWith('static:')) {
    if (slot.key === 'eyebrow') {
      const ct = (input.sourceType.contentTypes || []).find((c) => c.type === input.contentType && c.eyebrow);
      if (ct) return ct.eyebrow;
    }
    return src.slice(7);
  }
  if (src === 'input') return '';
  return String(input.content?.[src] ?? '').trim();
}

function detailItems(el, input, factor) {
  const slots = input.sourceType.slots || [];
  const emphasis = input.goal?.emphasis;
  const show = Math.min(el.maxItems ?? 3, input.audience.tokens?.detailSlots ?? 3);
  const candidates = slots.filter((s) => {
    if (s.key === 'headline' || s.key === 'eyebrow') return false;
    const v = slotValue(s, input);
    return v && v.length <= (el.maxItemChars ?? 200);
  });
  const chosen = [...candidates].sort((a, b) => (a.key === emphasis ? -1 : a.priority ?? 9) - (b.key === emphasis ? -1 : b.priority ?? 9)).slice(0, Math.max(0, show));
  const keep = new Set(chosen.map((s) => s.key));
  const item = (s) => ({ key: s.key, label: s.label, value: slotValue(s, input), source: s.source, maxChars: Math.max(10, Math.round((s.maxChars ?? 80) * factor)), edited: false });
  return [...candidates.filter((s) => s.key === emphasis && keep.has(s.key)), ...candidates.filter((s) => keep.has(s.key) && s.key !== emphasis)].map(item);
}

/**
 * input: { format, layout: {id, version, family, definition}, sourceType, audience, goal, brand, content, contentType, photoAssetIds }
 * content keys are slot sources: "draft:headline", "draft:summary", "fact:Title", ...
 */
export function buildDesign(input) {
  const def = input.layout.definition;
  const aud = input.audience.tokens || {};
  const tokens = resolveTokens(input.brand, def.styleOverrides, aud);
  const factor = aud.maxCharsFactor ?? 1;
  const slots = input.sourceType.slots || [];
  const detailKeys = slots.filter((s) => s.key !== 'headline' && s.key !== 'eyebrow').map((s) => s.key);
  let photo = 0;
  const elements = def.elements.map((e0) => {
    const e = clone(e0);
    if (e.type === 'text') {
      e.edited = false;
      if (e.slot === '*details') {
        e.items = detailItems(e, input, factor); e.allowedKeys = detailKeys; e.hidden = e.items.length === 0;
      } else if (e.slot === 'brand:departmentName') {
        Object.assign(e, { text: tokens.departmentName || '', textSource: 'brand:departmentName', maxChars: 60, hidden: !tokens.departmentName, locks: { ...(e.locks || {}), editText: true } });
      } else if (e.slot === 'cta') {
        const cta = input.goal?.cta || '';
        Object.assign(e, { text: cta, textSource: 'goal:cta', maxChars: 40, hidden: !cta });
      } else {
        const s = slots.find((x) => x.key === e.slot);
        const text = s ? slotValue(s, input) : '';
        const max = s ? Math.max(10, Math.round((s.maxChars ?? 80) * (e.slot === 'headline' ? 1 : factor))) : 300;
        Object.assign(e, { text, textSource: s?.source || 'input', maxChars: max, hidden: !text });
      }
    } else if (e.type === 'image') {
      const ids = input.photoAssetIds || [];
      e.image = { assetId: photo < ids.length ? ids[photo] : null, crop: { x: e.focal?.x ?? 0.5, y: e.focal?.y ?? 0.5, zoom: 1 } };
      photo++;
    } else if (e.type === 'shape') {
      if (e.shape === 'line' && e.fill?.color === 'accent' && aud.accentWeight) e.fill = { ...e.fill, weight: aud.accentWeight };
    } else if (e.type === 'logo') {
      e.locks = { move: true, resize: true, delete: true };
    }
    return e;
  });
  const grid = input.format.grid;
  return {
    schemaVersion: 1, layoutId: input.layout.id, layoutVersion: input.layout.version ?? 1, family: def.family, photoCount: def.photoCount,
    format: { code: input.format.code, width: input.format.width, height: input.format.height, cols: grid.cols, rows: grid.rows, safe: clone(grid.safe) },
    sourceType: input.sourceType.code, audience: input.audience.code, goal: input.goal?.code ?? null, contentType: input.contentType,
    tokens, background: clone(def.background), elements,
  };
}

/** Keeps edited text (by slot) and photos (in order) when moving to another layout (Add/Remove photo). */
export function carryOver(fresh, old) {
  const bySlot = {};
  const oldImages = [];
  for (const e of old.elements) {
    if (e.type === 'text' && e.slot && !(e.slot in bySlot)) bySlot[e.slot] = e;
    if (e.type === 'image') oldImages.push(e);
  }
  let i = 0;
  for (const e of fresh.elements) {
    if (e.type === 'text') {
      const was = bySlot[e.slot];
      if (was?.edited) { if ('text' in was) e.text = was.text; if ('items' in was) e.items = clone(was.items); e.edited = true; e.hidden = was.hidden; }
      if (was?.userHidden) { e.hidden = true; e.userHidden = true; }
    } else if (e.type === 'image') {
      while (i < oldImages.length && oldImages[i].image?.assetId == null) i++;
      if (i < oldImages.length) { e.image = clone(oldImages[i].image); i++; }
    }
  }
  return fresh;
}

export const photoAssets = (doc) => doc.elements.filter((e) => e.type === 'image' && e.image?.assetId != null).map((e) => e.image.assetId);

// ---------------------------------------------------------------- picking rows (TemplateService, mirrored for mock mode)
export const formatOfChannel = (channel) => ({ website: 'website_feature', instagram: 'instagram_square' }[channel]);
export const sourceTypeFor = (seed, contentType) =>
  seed.sourceTypes.find((s) => s.contentTypes.some((c) => c.type === contentType)) || seed.sourceTypes.find((s) => s.code === 'research_paper');
export const audienceFor = (seed, audience) => seed.audienceStyles.find((a) => a.audiences.includes(audience)) || seed.audienceStyles.find((a) => a.isDefault);
export const goalFor = (seed, goal) => seed.goals.find((g) => g.goals.includes(goal)) || seed.goals.find((g) => g.isDefault);

/** Ranked candidates, one per family: most specific assignment first, then priority (lower first). */
export function rankLayouts(seed, { formatCode, photoCount, sourceType, audienceStyle, departmentId = 1 }) {
  const rows = [];
  for (const l of seed.layouts) {
    if (l.status !== 'active' || l.formatCode !== formatCode || l.photoCount !== photoCount) continue;
    if (l.departmentId != null && l.departmentId !== departmentId) continue;
    for (const a of seed.assignments.filter((x) => x.layoutId === l.id)) {
      if (a.sourceType != null && a.sourceType !== sourceType) continue;
      if (a.audienceStyle != null && a.audienceStyle !== audienceStyle) continue;
      rows.push({ l, spec: (a.sourceType != null) + (a.audienceStyle != null), priority: a.priority });
    }
  }
  rows.sort((a, b) => b.spec - a.spec || a.priority - b.priority || a.l.id - b.l.id);
  const seen = new Set(), fams = new Set(), out = [];
  for (const r of rows) {
    if (seen.has(r.l.id) || fams.has(r.l.family)) continue;
    seen.add(r.l.id); fams.add(r.l.family); out.push(r.l);
  }
  return out.slice(0, 3);
}

/** Readable stand-ins for the picker before facts exist (same as TemplateService.sampleContent). */
export function sampleContent(sourceType, headline) {
  const c = { 'draft:headline': headline?.trim() || 'Your headline goes here' };
  for (const s of sourceType.slots) {
    if (!(s.source.startsWith('fact:') || s.source.startsWith('draft:')) || s.source === 'draft:headline') continue;
    c[s.source] = { date: 'Saturday, Feb. 6', time: '9 a.m. – 9 p.m.', place: 'Zurn Science Center', person: 'Dr. Jordan Ellis' }[s.kind] || s.label;
  }
  return c;
}

// ---------------------------------------------------------------- live checks (DesignValidator.checks, using the editor's measured fits)
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const LABELS = { headline: 'The headline', meta: 'The details', eyebrow: 'The eyebrow', dept: 'The department name', cta: 'The call to action', logo: 'The logo' };
export const elementLabel = (e) => (e.id.startsWith('photo') ? `Photo ${e.id.length > 5 ? e.id.slice(5) : 1}` : LABELS[e.id] || `The ${e.id}`);

export function liveChecks(doc, fits = {}) {
  const out = [];
  const colors = doc.tokens.colors;
  let contrastOk = true, fitOk = true;
  doc.elements.forEach((e, i) => {
    const label = elementLabel(e);
    if (e.type === 'image' && !e.hidden && e.image?.assetId == null) out.push({ level: 'block', label: `${label} is empty. Add a photo, or choose a layout with fewer photos.` });
    if (e.type !== 'text' || e.hidden) return;
    const fit = fits[e.id];
    if (fit?.overflow) { fitOk = false; out.push({ level: 'block', label: `${label} does not fit its box, even at the smallest allowed size. Shorten it or make the box bigger.` }); }
    if (e.maxChars && (e.text || '').length > e.maxChars) out.push({ level: 'warn', label: `${label} has ${e.text.length} characters; under ${e.maxChars} reads better for this audience.` });
    for (const it of e.items || []) if (it.maxChars && (it.value || '').length > it.maxChars) out.push({ level: 'warn', label: `${it.label} is long for this audience; under ${it.maxChars} characters reads better.` });
    const tb = gridBox(doc.format, e);
    let under = [hexRgb(colors[doc.background.color] || '#FFFFFF')];
    let overPhoto = false, scrim = false;
    for (const u of doc.elements.slice(0, i)) {
      if (u.hidden) continue;
      const ub = gridBox(doc.format, u);
      if (!overlaps(tb, ub)) continue;
      if (u.type === 'image') { under = [[1, 1, 1], [0, 0, 0]]; overPhoto = true; scrim = false; }
      else if (u.type === 'shape' && u.shape !== 'line' && colors[u.fill?.color]) {
        let op = u.fill.opacity ?? 1;
        if (u.fill.gradient === 'to-top') op *= Math.max(0, Math.min(1, (tb.y - ub.y) / ub.h));
        const c = hexRgb(colors[u.fill.color]);
        under = under.map((bg) => blend(c, bg, op));
        if (overPhoto) scrim = true;
      }
    }
    const fg = colors[e.color];
    if (!fg) { contrastOk = false; out.push({ level: 'block', label: `${label} uses a color that is not in the brand kit.` }); return; }
    const worst = Math.min(...under.map((bg) => ratio(hexRgb(fg), bg)));
    const need = required(fit?.px ?? 0);
    if (overPhoto && !scrim) { contrastOk = false; out.push({ level: 'block', label: `${label} sits on a photo without an overlay. Move it onto the colored area.` }); }
    else if (worst + 1e-9 < need) { contrastOk = false; out.push({ level: 'block', label: `${label} is hard to read on its background (${worst.toFixed(1)}:1, needs ${need.toFixed(1)}:1).` }); }
  });
  if (contrastOk) out.push({ level: 'ok', label: 'All text passes WCAG AA contrast' });
  if (fitOk) out.push({ level: 'ok', label: 'All text fits inside the safe margins' });
  out.push({ level: 'ok', label: 'Logo, colors and fonts come from the brand kit' });
  return out;
}

export const isBlocked = (checks) => (checks || []).some((c) => c.level === 'block');

// ---------------------------------------------------------------- editing helpers used by the editor
/** Move or resize an element by whole cells, kept inside the grid. Returns null if the element can't change that way. */
export function nudge(doc, id, { dc = 0, dr = 0, dw = 0, dh = 0 }) {
  const e = doc.elements.find((x) => x.id === id);
  if (!e || !canMove(e)) return null;
  if ((dc || dr) && e.locks?.move) return null;
  if ((dw || dh) && e.locks?.resize) return null;
  const { cols, rows } = doc.format;
  const b = { ...e.box };
  b.w = Math.max(1, Math.min(cols, b.w + dw)); b.h = Math.max(1, Math.min(rows, b.h + dh));
  b.c = Math.max(0, Math.min(cols - b.w, b.c + dc)); b.r = Math.max(0, Math.min(rows - b.h, b.r + dr));
  if (b.c === e.box.c && b.r === e.box.r && b.w === e.box.w && b.h === e.box.h) return null;
  return { ...doc, elements: doc.elements.map((x) => (x.id === id ? { ...x, box: b } : x)) };
}

/** Text and photos without bleed can move; shapes, the logo and anything that bleeds are fixed by the layout. */
export const canMove = (e) => (e.type === 'text' || e.type === 'image') && !(e.bleed?.length) && !(e.locks?.move && e.locks?.resize);

export const updateElement = (doc, id, patch) => ({ ...doc, elements: doc.elements.map((x) => (x.id === id ? { ...x, ...patch } : x)) });

/** CSS for a text style token (the same values the Java renderer reads). */
export function styleCss(st = {}) {
  return {
    fontFamily: '"Roboto Condensed", "Arial Narrow", Arial, sans-serif',
    fontWeight: st.weight ?? 400,
    lineHeight: st.lineHeight ?? 1.15,
    textTransform: st.case === 'upper' ? 'uppercase' : 'none',
    letterSpacing: st.tracking ? `${st.tracking}em` : 'normal',
    whiteSpace: st.nowrap ? 'nowrap' : 'normal',
  };
}
