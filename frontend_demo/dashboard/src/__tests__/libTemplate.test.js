import { describe, expect, it } from 'vitest';
import seed from '../template-data/seed.json';
import { audienceFor, buildDesign, carryOver, goalFor, gridBox, isBlocked, liveChecks, nudge, rankLayouts, ratio, sampleContent, sourceTypeFor } from '../lib-template';

const brand = seed.brandKits.find((b) => b.departmentId == null).tokens;
const layout = (format, family, n) => seed.layouts.find((l) => l.formatCode === format && l.family === family && l.photoCount === n);
const build = (l, contentType, audience, goal, content, photos = []) => {
  const st = sourceTypeFor(seed, contentType);
  return buildDesign({ format: seed.formats.find((f) => f.code === l.formatCode), layout: l, sourceType: st, audience: audienceFor(seed, audience),
    goal: goalFor(seed, goal), brand, content: content || sampleContent(st, 'Hack the Lake returns'), contentType, photoAssetIds: photos });
};
const el = (doc, id) => doc.elements.find((e) => e.id === id);

describe('lib-template mirrors the Java template engine', () => {
  it('converts grid units to pixels with the safe margins, and bleeds to the edge', () => {
    const f = { width: 1080, height: 1080, cols: 12, rows: 12, safe: { top: 72, right: 72, bottom: 72, left: 72 } };
    expect(gridBox(f, { box: { c: 0, r: 6, w: 4, h: 1 } })).toEqual({ x: 72, y: 540, w: 312, h: 78 });
    expect(gridBox(f, { box: { c: 6, r: 7, w: 6, h: 5 }, bleed: ['right', 'bottom'] })).toEqual({ x: 540, y: 618, w: 540, h: 462 });
  });

  it('seeds 24 layouts: 3 families x 0-3 photos x Instagram and Website', () => {
    expect(seed.layouts).toHaveLength(24);
    for (const fam of ['A-editorial', 'B-fullbleed', 'C-typeled']) for (const f of ['instagram_square', 'website_feature']) for (const n of [0, 1, 2, 3]) expect(layout(f, fam, n)).toBeTruthy();
  });

  it('ranks a different family first for each audience', () => {
    const first = (aud) => rankLayouts(seed, { formatCode: 'instagram_square', photoCount: 1, sourceType: 'event', audienceStyle: aud })[0].family;
    expect(first('faculty')).toBe('A-editorial');
    expect(first('college')).toBe('B-fullbleed');
    expect(first('high_school')).toBe('C-typeled');
    expect(rankLayouts(seed, { formatCode: 'website_feature', photoCount: 3, sourceType: 'event', audienceStyle: 'college' })).toHaveLength(3);
  });

  it('maps wizard answers to source types, audience styles and goals (with defaults)', () => {
    expect(sourceTypeFor(seed, 'AI-related project').code).toBe('senior_design');
    expect(sourceTypeFor(seed, 'Lab or research opening').code).toBe('research_paper');
    expect(sourceTypeFor(seed, 'Course or major').code).toBe('course');
    expect(audienceFor(seed, 'Parents').code).toBe('college');
    expect(audienceFor(seed, 'Industry and alumni').code).toBe('faculty');
    expect(audienceFor(seed, undefined).code).toBe('college');
    expect(goalFor(seed, 'Get registrations').cta).toMatch(/link in bio/);
  });

  it('audience changes the style tokens, not the layout (same numbers as the Java tests)', () => {
    const l = layout('instagram_square', 'A-editorial', 1);
    const f = build(l, 'Event or talk', 'Faculty and staff', 'Raise awareness'), hs = build(l, 'Event or talk', 'High school students', 'Raise awareness');
    expect(f.elements).toHaveLength(hs.elements.length);
    expect(f.tokens.styles.headline.maxPx).toBe(Math.round(136 * 0.9));
    expect(hs.tokens.styles.headline.maxPx).toBe(Math.round(136 * 1.12));
    expect(hs.tokens.styles.headline.case).toBe('upper');
    expect(f.tokens.styles.headline.case).toBeUndefined();
    expect(el(hs, 'meta').items).toHaveLength(2);
  });

  it('goal sets the call to action and the emphasised detail; content type sets the eyebrow', () => {
    const l = layout('instagram_square', 'C-typeled', 1);
    expect(el(build(l, 'Event or talk', 'College students', 'Get registrations'), 'cta').text).toBe('Register · link in bio');
    const paper = build(l, 'Research paper', 'College students', 'Share a finding', { 'draft:headline': 'H', 'fact:Main finding': 'Kept 97% accuracy', 'fact:Authors': 'Dr. Ellis' });
    expect(el(paper, 'meta').items[0].key).toBe('keyFinding');
    expect(el(build(l, 'Industry-sponsored project', 'College students', 'Celebrate'), 'eyebrow').text).toBe('Industry Project');
  });

  it('flags low contrast and missing photos as blocking', () => {
    const doc = build(layout('instagram_square', 'A-editorial', 2), 'Event or talk', 'College students', 'Raise awareness', undefined, [1]);
    expect(isBlocked(liveChecks(doc))).toBe(true);   // photo 2 is empty
    const ok = build(layout('instagram_square', 'A-editorial', 1), 'Event or talk', 'College students', 'Raise awareness', undefined, [1]);
    expect(isBlocked(liveChecks(ok))).toBe(false);
    ok.elements.find((e) => e.id === 'headline').color = 'accent';
    expect(liveChecks(ok).some((c) => c.level === 'block' && /hard to read/.test(c.label))).toBe(true);
    expect(ratio('#FFFFFF', '#97002E')).toBeGreaterThan(4.5);
  });

  it('Add photo keeps edited text and photos; nudge stays on the grid and respects locks', () => {
    const one = build(layout('instagram_square', 'B-fullbleed', 1), 'Event or talk', 'College students', 'Raise awareness', undefined, [7]);
    Object.assign(el(one, 'headline'), { text: 'Mine', edited: true });
    const two = carryOver(build(layout('instagram_square', 'B-fullbleed', 2), 'Event or talk', 'College students', 'Raise awareness'), one);
    expect(el(two, 'headline').text).toBe('Mine');
    expect(el(two, 'photo').image.assetId).toBe(7);
    expect(el(two, 'photo2').image.assetId).toBeNull();
    const a = build(layout('instagram_square', 'A-editorial', 1), 'Event or talk', 'College students', 'Raise awareness');
    expect(el(nudge(a, 'headline', { dc: 99 }), 'headline').box.c).toBe(1);   // 11 wide on a 12-column grid
    expect(nudge(a, 'logo', { dc: 1 })).toBeNull();
    expect(nudge(build(layout('instagram_square', 'B-fullbleed', 1), 'Event or talk', 'College students', 'Raise awareness'), 'photo', { dc: 1 })).toBeNull();
  });
});
