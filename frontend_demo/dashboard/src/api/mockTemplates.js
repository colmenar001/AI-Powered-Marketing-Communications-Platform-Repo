// Demo-mode twin of the template-system API (TemplateController + LayoutAdminController). Same response shapes.
// Generation uses the same seed data as the database (template-data/seed.json, written by tools/templates/build_seed.py)
// and the same rules (lib-template.js mirrors the Java engine), so the offline demo behaves like the real system.
import seedFile from '../template-data/seed.json';
import { audienceFor, buildDesign, carryOver, formatOfChannel, goalFor, isBlocked, liveChecks, photoAssets, rankLayouts, ratio, sampleContent, sourceTypeFor } from '../lib-template';

const clone = (o) => JSON.parse(JSON.stringify(o));

export function createTemplateMock({ find, wait }) {
  const seed = clone(seedFile);
  const assets = new Map();   // id -> { blob, requestId, kind }
  let nextAsset = 1, nextLayout = 100;
  const brandOf = () => (seed.brandKits.find((b) => b.departmentId === 1) || seed.brandKits.find((b) => b.departmentId == null)).tokens;
  const formatRow = (code) => seed.formats.find((f) => f.code === code);
  const layoutRow = (id) => {
    const l = seed.layouts.find((x) => x.id === Number(id));
    if (!l) throw { status: 404, message: `Layout ${id} was not found.` };
    return l;
  };

  const addAsset = (blob, requestId, kind = 'upload') => { const id = nextAsset++; assets.set(id, { blob, requestId, kind }); return id; };

  const contentOf = (r) => {
    const c = {};
    if (r.article) { c['draft:headline'] = r.article.headline; c['draft:summary'] = r.article.summary; }
    else if (r.graphicHeadline) c['draft:headline'] = r.graphicHeadline;
    for (const f of r.facts || []) if (f.confirmed && !(`fact:${f.key}` in c)) c[`fact:${f.key}`] = f.value;
    return c;
  };

  const fresh = (r, layoutId, photos) => {
    const l = layoutRow(layoutId);
    if (l.formatCode !== formatOfChannel(r.channel)) throw { status: 400, message: `That layout is not for ${r.channel}.` };
    const audience = r.audience || [].concat(r.answers?.audience || [])[0];
    return buildDesign({
      format: formatRow(l.formatCode), layout: { id: l.id, version: l.version ?? 1, family: l.family, definition: l.definition },
      sourceType: sourceTypeFor(seed, r.contentType), audience: audienceFor(seed, audience), goal: goalFor(seed, r.answers?.goal),
      brand: brandOf(), content: contentOf(r), contentType: r.contentType, photoAssetIds: photos,
    });
  };

  /** Creates the design the first time, then refreshes unedited text (same as TemplateService.ensureInstance). */
  const ensureDesign = (r) => {
    if (!r.layoutId) return null;
    if (!r.design) {
      r.design = fresh(r, r.layoutId, r.photoAssets || []);
    } else {
      const f = fresh(r, r.design.layoutId, photoAssets(r.design));
      for (const e of r.design.elements) {
        if (e.type !== 'text' || e.edited) continue;
        const n = f.elements.find((x) => x.id === e.id);
        if (n) { if ('text' in n) e.text = n.text; if ('items' in n) e.items = n.items; if (!e.userHidden) e.hidden = n.hidden; }
      }
    }
    r.graphicChecks = liveChecks(r.design, {});
    return r.design;
  };

  const view = (r, doc, saved) => ({
    requestId: r.requestId, document: clone(doc), checks: liveChecks(doc, {}), blocked: isBlocked(liveChecks(doc, {})), saved,
    editable: ['Needs review', 'Sent back'].includes(r.status), slots: sourceTypeFor(seed, r.contentType).slots,
    photos: [...assets.entries()].filter(([, a]) => a.requestId === r.requestId && a.kind === 'upload').map(([id]) => ({ id, width: 0, height: 0 })),
  });

  const canEdit = (r) => {
    if (!['Needs review', 'Sent back'].includes(r.status)) throw { status: 409, message: 'The graphic can only be changed while the post is in review with you (Needs review or Sent back).' };
    if (!r.layoutId) throw { status: 409, message: 'This request uses an older template that can\'t be edited. Make a new request to use the new templates.' };
  };

  const layoutOut = (l) => ({ ...clone(l), departmentId: l.departmentId ?? null, version: l.version ?? 1,
    assignments: seed.assignments.filter((a) => a.layoutId === l.id).map(({ sourceType, audienceStyle, priority }) => ({ sourceType, audienceStyle, priority })) });

  const api = {
    async templateOptions() {
      await wait(80);
      return { formats: clone(seed.formats), sourceTypes: clone(seed.sourceTypes), audienceStyles: clone(seed.audienceStyles), goals: clone(seed.goals) };
    },
    async suggestLayouts({ channel, contentType, audience, goal, photoCount = 1, headline }) {
      await wait(150);
      const formatCode = formatOfChannel(channel);
      if (!formatCode) throw { status: 400, message: 'Pick Website or Instagram.' };
      const st = sourceTypeFor(seed, contentType), aud = audienceFor(seed, audience), g = goalFor(seed, goal);
      return rankLayouts(seed, { formatCode, photoCount: Math.max(0, Math.min(3, photoCount)), sourceType: st.code, audienceStyle: aud.code }).map((l) => ({
        layoutId: l.id, name: l.name, family: l.family, photoCount: l.photoCount,
        document: buildDesign({ format: formatRow(formatCode), layout: { id: l.id, version: l.version ?? 1, family: l.family, definition: l.definition },
          sourceType: st, audience: aud, goal: g, brand: brandOf(), content: sampleContent(st, headline), contentType, photoAssetIds: [] }),
      }));
    },
    async getDesign(id, reset = false) {
      await wait(120);
      const r = find(id);
      if (!r.layoutId) throw { status: 404, message: 'This request uses an older template. Its graphic is the PNG on the server.' };
      const doc = ensureDesign(r);
      return reset ? view(r, fresh(r, doc.layoutId, photoAssets(doc)), false) : view(r, doc, true);
    },
    async designVariant(id, photoCount, family) {
      await wait(120);
      const r = find(id); canEdit(r);
      const doc = ensureDesign(r);
      const fam = family || doc.family;
      const l = seed.layouts.find((x) => x.status === 'active' && x.formatCode === doc.format.code && x.family === fam && x.photoCount === photoCount);
      if (!l) throw { status: 404, message: `There is no ${fam} layout with ${photoCount} photo${photoCount === 1 ? '' : 's'} yet. Ask the Admin to add one.` };
      const photos = [...photoAssets(doc)];
      for (const [aid, a] of assets) if (a.requestId === r.requestId && a.kind === 'upload' && !photos.includes(aid)) photos.push(aid);
      return view(r, carryOver(fresh(r, l.id, photos), doc), false);
    },
    async saveDesign(id, document) {
      await wait(250);
      const r = find(id); canEdit(r);
      for (const e of document.elements) {
        if (e.type === 'image' && e.image?.assetId != null && !assets.has(e.image.assetId)) throw { status: 400, message: 'Use a photo you uploaded for this post or one from the approved library.' };
      }
      r.design = clone(document);
      r.layoutId = document.layoutId;
      r.graphicChecks = liveChecks(r.design, {});
      r.blocked = (r.checks || []).some((c) => c.level === 'block') || isBlocked(r.graphicChecks);
      return view(r, r.design, true);
    },
    async addDesignPhoto(id, file) {
      await wait(200);
      const r = find(id); canEdit(r);
      if (!/\.(jpe?g|png)$/i.test(file?.name || '')) throw { status: 400, message: 'Use a JPG or PNG photo.' };
      return { id: addAsset(file, r.requestId), width: 0, height: 0 };
    },
    async assetBlob(id) {
      const a = assets.get(Number(id));
      if (!a) throw { status: 404, message: 'That image was not found.' };
      return a.blob;
    },

    // ---------- admin ----------
    async listLayouts(all = false) { await wait(100); return seed.layouts.filter((l) => all || l.status === 'active').map(layoutOut); },
    async addLayout(b) {
      await wait(200);
      if (!b.name?.trim()) throw { status: 400, message: 'Give the layout a name (up to 80 characters).' };
      const l = { id: nextLayout++, name: b.name.trim(), formatCode: b.formatCode, family: b.definition.family, photoCount: b.definition.photoCount, definition: clone(b.definition), status: 'active', version: 1, departmentId: 1 };
      seed.layouts.push(l); seed.assignments.push({ layoutId: l.id, sourceType: null, audienceStyle: null, priority: 100 });
      return layoutOut(l);
    },
    async updateLayout(id, b) {
      await wait(150);
      const l = layoutRow(id);
      if (b.name != null) l.name = b.name.trim();
      if (b.definition) {
        if (b.definition.photoCount !== l.photoCount) throw { status: 400, message: 'Keep the same number of photos. To change it, duplicate the layout instead.' };
        l.definition = clone(b.definition); l.version = (l.version ?? 1) + 1;
      }
      if (b.status) l.status = b.status;
      return layoutOut(l);
    },
    async retireLayout(id) { await wait(150); const l = layoutRow(id); l.status = 'retired'; return layoutOut(l); },
    async assignLayout(id, rows) {
      await wait(150);
      if (!rows?.length) throw { status: 400, message: 'A layout needs at least one assignment (use any source type and any audience).' };
      seed.assignments = seed.assignments.filter((a) => a.layoutId !== Number(id)).concat(rows.map((a) => ({ layoutId: Number(id), sourceType: a.sourceType || null, audienceStyle: a.audienceStyle || null, priority: Number(a.priority ?? 100) })));
      return layoutOut(layoutRow(id));
    },
    async getBrandKit() { await wait(80); return { departmentId: 1, inherited: false, tokens: clone(brandOf()) }; },
    async saveBrandKit({ colors, departmentName }) {
      await wait(200);
      const t = brandOf();
      const next = { ...t.colors, ...(colors || {}) };
      for (const v of Object.values(next)) if (!/^#[0-9a-f]{6}$/i.test(v)) throw { status: 400, message: 'Colors must look like #97002E.' };
      const pairs = [['onPrimary', 'primary', 'White text on the primary color'], ['accent', 'primary', 'Accent labels on the primary color'], ['primary', 'paper', 'Primary text on the paper color'],
        ['ink', 'paper', 'Body text on the paper color'], ['onDark', 'ink', 'White text on the dark color'], ['accent', 'ink', 'Accent text on the dark color'],
        ['onPrimaryMuted', 'primary', 'Muted text on the primary color'], ['inkMuted', 'paper', 'Muted text on the paper color']];
      const problems = pairs.map(([f, b, label]) => { const x = ratio(next[f], next[b]); return x + 1e-9 < 4.5 ? `${label} is ${x.toFixed(1)}:1 and needs 4.5:1.` : null; }).filter(Boolean);
      if (problems.length) throw { status: 400, message: problems.join(' ') };
      t.colors = next;
      if (departmentName != null) t.departmentName = departmentName.trim();
      return { departmentId: 1, inherited: false, tokens: clone(t) };
    },
    async uploadLogo(variant, file) {
      await wait(200);
      if (!/\.png$/i.test(file?.name || '')) throw { status: 400, message: 'Upload the logo as a PNG (transparent background works best).' };
      brandOf().logos[variant] = `asset:${addAsset(file, null, 'logo')}`;
      return { departmentId: 1, inherited: false, tokens: clone(brandOf()) };
    },
  };

  return { api, ensureDesign, addAsset };
}
