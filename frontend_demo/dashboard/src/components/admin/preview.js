import { buildDesign, sampleContent } from '../../lib-template';

/** A sample design for an Admin preview: an Event post for college students, made from this layout and brand kit. */
export function previewDoc(layout, options, brand, contentType = 'Event or talk') {
  const format = options.formats.find((f) => f.code === layout.formatCode);
  const sourceType = options.sourceTypes.find((s) => s.contentTypes.some((c) => c.type === contentType)) || options.sourceTypes[0];
  const audience = options.audienceStyles.find((a) => a.code === 'college') || options.audienceStyles[0];
  const goal = options.goals.find((g) => g.code === 'registrations') || options.goals[0];
  return buildDesign({ format, layout: { id: layout.id, version: layout.version, family: layout.family, definition: layout.definition },
    sourceType, audience, goal, brand, content: sampleContent(sourceType, 'Hack the Lake returns'), contentType, photoAssetIds: [] });
}
