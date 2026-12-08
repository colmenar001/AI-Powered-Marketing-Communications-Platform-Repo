// Sample data shaped like the API contract. Used while VITE_USE_MOCK=true.
// Placeholder paper, names and dates come from the Final System Design mockups.

import { createTemplateMock } from './mockTemplates';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString();

export const SAMPLE_FILES = [
  { name: 'sample-research-paper.pdf', size: 5378, kind: 'pdf' },
];

const SAMPLE_FACTS = () => [
  { key: 'Title', value: 'Efficient Model Compression for Edge AI', confirmed: true, source: 'sample-research-paper.pdf p.1' },
  { key: 'Authors', value: 'Dr. Jordan Ellis and two co-authors', confirmed: true, source: 'sample-research-paper.pdf p.1' },
  { key: 'Published', value: 'October 2026, Journal of Applied Edge Computing', confirmed: false, source: 'sample-research-paper.pdf p.1' },
  { key: 'Main finding', value: 'Model size cut 74% with 97% of accuracy kept', confirmed: true, source: 'sample-research-paper.pdf p.6' },
  { key: 'Link', value: 'doi.org/10.5555/jaec.2026.0412', confirmed: true, source: 'sample-research-paper.pdf p.1' },
];

// The first draft deliberately contains one wrong year so the demo shows a red sentence.
const firstDraft = () => ({
  headline: 'Smaller AI models, smarter edge devices',
  summary: 'Dr. Jordan Ellis and two co-authors show how compressed AI models can run on low-power edge devices.',
  body:
    'New research from Dr. Jordan Ellis and two co-authors shows how compressed AI models can run on low-power edge devices. ' +
    'The team cut model size by 74% while keeping 97% of the original accuracy. ' +
    'The paper was published in 2025 in the Journal of Applied Edge Computing. ' +
    'This work could change how campuses use AI in the classroom.',
  cta: 'Read the full paper: doi.org/10.5555/jaec.2026.0412',
  altText: 'Portrait of Dr. Jordan Ellis on a Gannon maroon Research Spotlight graphic.',
});

// ---------- the check engine (simplified copy of what Spring Boot does) ----------
// Split into sentences without breaking on titles like "Dr." or on "doi.org".
const splitSentences = (t) =>
  t.replace(/\b(Dr|Mr|Ms|Mrs|Prof|St)\./g, '$1\u2024').replace(/\.(?=\S)/g, '\u2024')
    .split(/(?<=[.!?])\s+/).map((x) => x.replace(/\u2024/g, '.').trim()).filter(Boolean);
const MONTHS = /(January|February|March|April|May|June|July|August|September|October|November|December)/;

function checkSentence(text, facts) {
  const factText = facts.map((f) => f.value).join(' | ');
  const pub = facts.find((f) => f.key === 'Published')?.value || '';
  const cite = (k) => {
    const f = facts.find((x) => x.key === k);
    return f ? `${f.source}: "${f.value}"` : 'Confirmed key facts';
  };
  const years = text.match(/\b(19|20)\d{2}\b/g);
  if (years) {
    const ok = years.every((y) => pub.includes(y));
    return ok
      ? { status: 'supported', source: cite('Published') }
      : { status: 'contradicted', source: `Contradicted. Source says: "${pub}"`, fix: { from: years.find((y) => !pub.includes(y)), to: (pub.match(MONTHS)?.[0] ? `${pub.match(MONTHS)[0]} ` : '') + (pub.match(/\b(19|20)\d{2}\b/)?.[0] || '') } };
  }
  const nums = text.match(/\d+(\.\d+)?%/g);
  if (nums) {
    const ok = nums.every((n) => factText.includes(n));
    return ok ? { status: 'supported', source: cite('Main finding') } : { status: 'contradicted', source: `Contradicted. Source says: "${facts.find((f) => f.key === 'Main finding')?.value}"` };
  }
  if (/doi\.org\/\S+/.test(text)) {
    const doi = text.match(/doi\.org\/[^\s]+/)[0].replace(/[.,]$/, '');
    return factText.includes(doi) ? { status: 'supported', source: cite('Link') } : { status: 'contradicted', source: 'This link is not in your confirmed facts.' };
  }
  if (/Jordan Ellis|co-authors|Journal of Applied Edge Computing/.test(text)) return { status: 'supported', source: cite('Authors') };
  if (text.split(' ').length < 4) return { status: 'none', source: 'Nothing to check.' };
  return { status: 'unclear', source: 'General statement. No exact source sentence; allowed as a warning, the Approver decides.' };
}

function runChecks(r) {
  const a = r.article;
  const sentences = splitSentences(a.body).map((text) => ({ text, ...checkSentence(text, r.facts) }));
  const red = sentences.filter((s) => s.status === 'contradicted').length;
  const yellow = sentences.filter((s) => s.status === 'unclear').length;
  const words = a.body.split(/\s+/).filter(Boolean).length;
  const checks = [
    { level: red ? 'block' : 'ok', label: red ? `Fact check: ${red} sentence${red > 1 ? 's' : ''} contradict your paper (blocking)` : 'Fact check: every factual sentence matches your paper' },
    ...(yellow ? [{ level: 'warn', label: `${yellow} general statement${yellow > 1 ? 's' : ''} for the Approver to judge` }] : []),
    { level: a.headline.length <= 70 ? 'ok' : 'warn', label: `Headline ${a.headline.length} / 70 characters` },
    { level: words >= 40 && words <= 600 ? 'ok' : 'warn', label: `Article length ${words} words (40 to 600)` },
    { level: /Dr\. Jordan Ellis/.test(a.body) ? 'ok' : 'warn', label: 'Gannon naming: full name and title on first mention' },
    { level: a.altText ? 'ok' : 'block', label: a.altText ? 'Alt text added to the header image' : 'Header image needs alt text' },
    { level: 'ok', label: 'Header image contrast 9.1 : 1 passes WCAG AA' },
    { level: 'ok', label: 'No student data found' },
  ];
  r.sentences = sentences;
  r.checks = checks;
  r.blocked = checks.some((c) => c.level === 'block');
  return r;
}

// ---------- catalog data: same shape as /api/departments, /api/templates and /api/kb ----------
const depts = [{ id: 1, code: 'CIS', name: 'Computer and Information Science' }, { id: 2, code: 'ENG', name: 'Engineering' }, { id: 3, code: 'BUS', name: 'Business' }];
const clubs = [
  { id: 1, name: "Association For Computing Machinery", category: 'tech', description: "Association for Computing Machinery is a national organization with a local chapter here at Gannon. We provide material and experience with computing machinery.", meets: null, location: null, contactEmail: '', website: "https://engageu.gannon.edu/organization/acm", source: 'official', active: true },
  { id: 2, name: "Gannon University Programming Club", category: 'tech', description: "The CodeX is home to Gannon's best and brightest computer programmers. This club welcomes any new members who want to participate in coding projects, learn more, and have fun!", meets: null, location: null, contactEmail: '', website: "https://engageu.gannon.edu/organization/guprogramming", source: 'official', active: true },
  { id: 3, name: "Cyber Defense Club", category: 'tech', description: "The club’s objectives are to further the knowledge and real-world experience of students in Gannon’s relatively new Cyber programs through events like guest speakers, workshops, projects, real-world cybersecurity exercises and simulations, and participat", meets: null, location: null, contactEmail: '', website: "https://engageu.gannon.edu/organization/cyberclub", source: 'official', active: true },
  { id: 4, name: "Gannon University Robotics Development Team", category: 'tech', description: "STEM Outreach, Manufacturing, 3d Printing, 3d design, combat robotics, HAM radio.", meets: null, location: null, contactEmail: '', website: "https://engageu.gannon.edu/organization/gubotdev", source: 'official', active: true },
];
// Demo mode only: a few sample templates as plain data, in the same shape /api/templates returns. With the real backend
// the templates come from the database, so an Admin can add as many as are needed.
const sampleTemplate = (id, name, channel, width, height, layout, extra = {}) => ({ id, name, channel, width, height, layout, active: true, bgColor: '#97002E', accentColor: '#FBAF3F', textColor: '#FFFFFF', footerText: 'Gannon University · Computer and Information Science', photoShape: 'circle', ...extra });
const templates = [
  sampleTemplate(1, 'Research Spotlight', 'website', 1200, 630, 'photo-right'),
  sampleTemplate(2, 'Event Announcement', 'website', 1200, 630, 'photo-left', { photoShape: 'square' }),
  sampleTemplate(3, 'Quote Card', 'website', 1200, 630, 'text-only', { bgColor: '#3A0F19' }),
  sampleTemplate(4, 'Instagram Spotlight', 'instagram', 1080, 1080, 'photo-top'),
  sampleTemplate(5, 'Instagram Quote', 'instagram', 1080, 1080, 'text-only', { bgColor: '#3A0F19' }),
];
const templateSpec = (id) => { const t = templates.find((x) => x.id === id); return t ? copy(t) : null; };
let nextKb = 20;
const kbSample = (id, heading, audience, category) => ({ id, heading, audience, category, department: 'CIS', source: 'sample', text: `SAMPLE ENTRY. Replace with the official ${heading.toLowerCase()} text.` });
const kbRows = [
  kbSample(1, 'Course prerequisites', 'student', 'Course prerequisites'), kbSample(2, 'Course schedules', 'student', 'Course schedules'),
  kbSample(3, 'Financial aid', 'student', 'Financial aid'), kbSample(4, 'Bachelor degree requirements', 'student', 'Bachelor degree requirements'),
  kbSample(5, 'Admission requirements', 'student', 'Admission requirements'), kbSample(6, 'Promotion requirements', 'faculty', 'Promotion requirements'),
  kbSample(7, 'University policies', 'faculty', 'University policies'), kbSample(8, 'HR benefits', 'faculty', 'HR benefits'),
];

// ---------- in-memory store ----------
let nextId = 30;
const daysAhead = (n) => new Date(Date.now() + n * 864e5).toISOString();
const store = [
  { requestId: 17, title: 'Cybersecurity club wins regional CTF', contentType: 'Achievement', channel: 'website', status: 'Published', owner: 'faculty@gannon.edu', updatedAt: daysAgo(6), publishOn: daysAgo(6).slice(0, 10), sample: true,
    facts: [], article: { headline: 'Gannon cybersecurity club places first at regional CTF', summary: 'Sample published article.', body: 'Sample article body.', cta: 'Meet the club.', altText: 'Club photo' }, trace: [] },
  { requestId: 18, title: 'New this spring: CIS 480 Applied AI', contentType: 'New course', channel: 'website', status: 'Published', owner: 'faculty@gannon.edu', updatedAt: daysAgo(2), publishOn: daysAgo(2).slice(0, 10), sample: true,
    facts: [], article: { headline: 'New this spring: CIS 480 Applied AI', summary: 'Sample published article.', body: 'Sample article body.', cta: 'See the course page.', altText: 'Course graphic' }, trace: [] },
  { requestId: 19, title: 'Senior design showcase', contentType: 'Event or talk', channel: 'website', status: 'In review', owner: 'faculty@gannon.edu', updatedAt: daysAgo(1), sample: true,
    facts: [{ key: 'When', value: 'December 3, 2026', confirmed: true, source: 'showcase-flyer.pdf p.1' }],
    article: { headline: 'Senior design teams show their work', summary: 'CIS seniors present their year-long projects on December 3, 2026.', body: 'CIS seniors present their year-long projects to faculty, families and employers. The showcase takes place on December 3, 2026.', cta: 'See the projects.', altText: 'Students presenting a poster' }, trace: [] },
  { requestId: 21, title: 'Fall hackathon recap', contentType: 'Event or talk', channel: 'website', status: 'Scheduled', owner: 'faculty@gannon.edu', updatedAt: daysAgo(1), publishOn: daysAhead(3).slice(0, 10), sample: true,
    facts: [], article: { headline: 'Fall hackathon recap', summary: 'Sample scheduled article.', body: 'Sample article body.', cta: 'See the photos.', altText: 'Hackathon' }, trace: [] },
  { requestId: 22, title: 'Meet our new robotics lab', contentType: 'Lab or research opening', channel: 'instagram', status: 'Scheduled', owner: 'faculty@gannon.edu', updatedAt: daysAgo(1), publishOn: daysAhead(3).slice(0, 10), sample: true,
    facts: [], article: { headline: 'Meet our new robotics lab', summary: 'Sample scheduled post.', body: 'Sample caption.', cta: '#GannonCIS #Robotics', altText: 'Lab' }, trace: [] },
  { requestId: 23, title: 'Guest talk: AI on the edge', contentType: 'Event or talk', channel: 'website', status: 'Scheduled', owner: 'faculty@gannon.edu', updatedAt: daysAgo(1), publishOn: daysAhead(9).slice(0, 10), sample: true,
    facts: [], article: { headline: 'Guest talk: AI on the edge', summary: 'Sample scheduled article.', body: 'Sample article body.', cta: 'Register.', altText: 'Talk' }, trace: [] },
  { requestId: 24, title: 'Spring registration opens', contentType: 'Course or major', channel: 'instagram', status: 'Scheduled', owner: 'faculty@gannon.edu', updatedAt: daysAgo(1), publishOn: daysAhead(16).slice(0, 10), sample: true,
    facts: [], article: { headline: 'Spring registration opens', summary: 'Sample scheduled post.', body: 'Sample caption.', cta: '#GannonCIS', altText: 'Registration' }, trace: [] },
];
store.forEach((r) => r.facts.length && runChecks(r));

const find = (id) => {
  const r = store.find((x) => x.requestId === Number(id));
  if (!r) throw { status: 404, message: 'Request not found.' };
  return r;
};
const copy = (r) => JSON.parse(JSON.stringify(r));

// Template system (FR-3) in demo mode: same shapes as TemplateController / LayoutAdminController.
const tm = createTemplateMock({ find, wait });

async function sha256(text) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch { return '3f9a7c21e04bd85a6c1f92e7a40d3b15e8c6f0a29d7b4e1c5a8f3d6b2e9c0714'; }
}

const planned = [];   // calendar to-do items made in this session

export const mock = {
  async login(email, password) {
    await wait(350);
    if (!/@gannon\.edu$/i.test(email)) throw { status: 401, message: 'Use your Gannon email address.' };
    if (!password) throw { status: 401, message: 'Enter your password.' };
    return { twoFactorRequired: true, pendingToken: 'pending-demo' };
  },
  async verify2fa(code, email) {
    await wait(350);
    if (!/^\d{6}$/.test(code)) throw { status: 401, message: 'Enter the 6-digit code from your authenticator app.' };
    const approver = /^approver/i.test(email);
    const admin = /^admin/i.test(email);
    return { token: 'demo-token', user: { email, role: admin ? 'ADMIN' : approver ? 'APPROVER' : 'FACULTY', name: admin ? 'Studio Admin' : approver ? 'Department Approver' : 'Dr. Jordan Ellis' } };
  },
  async saveToDownloads() { throw new Error('The server saves the files; start the backend (VITE_USE_MOCK=false).'); },
  async graphicPng() { throw new Error('The server renders the PNG; start the backend (VITE_USE_MOCK=false).'); },
  async listRequests() {
    await wait(200);
    return store.map(copy).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },
  async suggestions() {
    await wait(200);
    return [{ id: 'p1', title: 'Efficient Model Compression for Edge AI', who: 'Dr. Jordan Ellis', found: 'Crossref', date: 'October 2026' }];
  },
  async getRequest(id) { await wait(150); return copy(find(id)); },

  // Step 4: upload files -> scan, extract text, scrub student data, find key facts
  discardRequest: async () => {},
  async createRequest({ answers, channels, template, headline, files, owner, layoutId }) {
    await wait(1400);
    const r = {
      requestId: nextId++, title: 'Efficient Model Compression for Edge AI', contentType: answers.type, channel: channels[0],
      answers, template, templateName: templateSpec(template)?.name, templateSpec: templateSpec(template), graphicHeadline: headline, owner, status: 'Draft', updatedAt: now(), layoutId: layoutId || null,
      department: 'CIS', destination: answers.destination === 'My own accounts' ? 'personal' : 'official', siblings: [],
      files: (files?.length ? files : SAMPLE_FILES).map((f) => ({ name: f.name, size: f.size, scan: 'clean' })),
      privacy: { removed: 2, note: '1 student ID and 1 student email were found in the acknowledgments and removed before anything was sent to the AI.' },
      facts: SAMPLE_FACTS(),
      trace: [
        { step: 'Check sign-in and role', tech: 'Spring Security', ms: 8, detail: 'Faculty role, 2FA verified' },
        { step: 'Save request and files', tech: 'PostgreSQL', ms: 15, detail: 'CONTENT_REQUEST, REQUEST_CHANNEL, DOCUMENT, uploads/' },
        { step: 'Read the PDF', tech: 'Apache PDFBox', ms: 118, detail: '812 words from 2 pages' },
        { step: 'Remove student data', tech: 'Redaction filter', ms: 6, detail: '1 student ID, 1 email removed before any AI call' },
        { step: 'Find key facts', tech: 'Fact extractor', ms: 34, detail: '5 facts saved to KEY_FACT for you to confirm' },
      ],
    };
    // Photos for the graphic (0 to 3) become image assets, like image_asset rows on the server.
    r.photoAssets = (files || []).filter((f) => /\.(jpe?g|png)$/i.test(f.name || '')).map((f) => tm.addAsset(f, r.requestId));
    store.push(r);
    return copy(r);
  },

  // Step 5-6: confirmed facts -> background search -> Claude -> checks
  async generate(id, facts) {
    await wait(2600);
    const r = find(id);
    r.facts = facts;
    r.article = firstDraft();
    r.article.headline = r.graphicHeadline || r.article.headline;
    if (r.channel === 'instagram') {   // Instagram: summary = first caption line, body = caption, cta = hashtags
      r.article.summary = r.article.summary.slice(0, 125);
      r.article.cta = '#GannonUniversity #CIS #AI #Research #EdgeComputing';
    }
    r.version = 1;
    r.status = 'Needs review';
    r.updatedAt = now();
    r.trace = [
      { step: 'Find background', tech: 'PostgreSQL full-text search', ms: 22, detail: 'Faculty profile and program page' },
      { step: 'Check for duplicates', tech: 'PostgreSQL', ms: 9, detail: 'No similar post in the last 90 days' },
      { step: 'Build AI instructions', tech: 'Spring Boot', ms: 4, detail: 'Brand rules + Website rules + answers + confirmed facts' },
      { step: 'Write the article', tech: 'Claude API', ms: 6240, detail: 'claude-haiku-4-5, JSON reply validated' },
      { step: 'Check every sentence', tech: 'Fact-check engine', ms: 41, detail: 'Numbers, dates, names, links vs. your facts' },
      { step: 'Brand and accessibility rules', tech: 'Check engine', ms: 12, detail: 'Naming, length, alt text, contrast' },
      { step: 'Save draft version 1', tech: 'PostgreSQL', ms: 11, detail: 'DRAFT, SENTENCE_CHECK, CHECK_RESULT' },
    ];
    // One post per audience: the first uses this request, each other audience gets its own copy.
    const audiences = [].concat(r.answers?.audience || []).slice(0, 3);
    r.audience = audiences[0] || null;
    const sibs = audiences.slice(1).map((aud) => {
      const c = copy(r); c.requestId = nextId++; c.audience = aud; c.answers = { ...r.answers, audience: [aud] }; c.siblings = [];
      store.push(c); return c;
    });
    r.answers = { ...r.answers, audience: audiences.slice(0, 1) };
    r.siblings = sibs.map((c) => ({ requestId: c.requestId, audience: c.audience, status: c.status }));
    sibs.forEach((c) => { c.siblings = [r, ...sibs.filter((x) => x !== c)].map((x) => ({ requestId: x.requestId, audience: x.audience, status: x.status })); });
    runChecks(r); sibs.forEach(runChecks);
    // Each audience's post gets its own generated design (same layout, styled for that audience).
    [r, ...sibs].forEach((x) => { if (tm.ensureDesign(x)) x.blocked = x.blocked || x.graphicChecks.some((c) => c.level === 'block'); });
    return copy(r);
  },

  async saveDraft(id, article) {
    await wait(600);
    const r = find(id);
    r.article = article;
    r.version = (r.version || 1) + 1;
    r.updatedAt = now();
    r.trace = [
      { step: `Save draft version ${r.version}`, tech: 'PostgreSQL', ms: 10, detail: 'DRAFT, EDIT_HISTORY' },
      { step: 'Re-check changed sentences', tech: 'Fact-check engine', ms: 33, detail: 'Only the edited sentences' },
    ];
    runChecks(r);
    if (tm.ensureDesign(r)) r.blocked = r.blocked || r.graphicChecks.some((c) => c.level === 'block');
    return copy(r);
  },

  async submit(id) {
    await wait(500);
    const r = find(id);
    if (r.blocked) throw { status: 409, message: 'Fix the red sentence or blocking issue before submitting.' };
    // Posts for a faculty member's own accounts need no approval; official pages always do.
    r.status = r.destination === 'personal' ? 'Approved' : 'In review';
    if (r.destination === 'personal') r.comment = 'For your own accounts: no approval needed.';
    r.updatedAt = now();
    return copy(r);
  },

  async approve(id, role, comment) {
    await wait(600);
    if (role !== 'APPROVER') throw { status: 403, message: 'Only the Approver can approve. (403 Forbidden)' };
    const r = find(id);
    if (r.blocked) throw { status: 409, message: 'Approval blocked: a claim contradicts the source.' };
    r.status = 'Approved';
    r.comment = comment;
    r.fingerprint = await sha256(JSON.stringify(r.article));
    r.updatedAt = now();
    r.trace = [
      { step: 'Check approver role', tech: 'Spring Security', ms: 7, detail: 'APPROVER, not the submitter' },
      { step: 'Fingerprint approved version', tech: 'SHA-256', ms: 2, detail: `${r.fingerprint.slice(0, 16)}…` },
      { step: 'Save approval', tech: 'PostgreSQL', ms: 10, detail: 'APPROVAL, AUDIT_LOG' },
      { step: 'Email the faculty member', tech: 'Gannon email', ms: 120, detail: 'Your Website post was approved' },
    ];
    return copy(r);
  },

  async sendBack(id, comment) {
    await wait(400);
    const r = find(id);
    r.status = 'Sent back';
    r.comment = comment || 'Please revise.';
    r.updatedAt = now();
    return copy(r);
  },

  async publish(id, date) {
    await wait(700);
    const r = find(id);
    if (r.destination === 'personal') { r.status = 'Posted'; r.publishOn = new Date().toISOString().slice(0, 10); r.updatedAt = now(); return copy(r); }
    const today = new Date().toISOString().slice(0, 10);
    r.publishOn = date;
    r.status = date <= today ? 'Published' : 'Scheduled';
    r.updatedAt = now();
    r.trace = [
      { step: 'Re-check approval fingerprint', tech: 'SHA-256', ms: 2, detail: 'Matches the approved version' },
      { step: r.status === 'Published' ? 'Publish to CIS News' : 'Schedule for CIS News', tech: 'PostgreSQL', ms: 9, detail: `SITE_POST, ${date}` },
      { step: 'Serve on the public site', tech: 'Public news API', ms: 5, detail: 'GET /api/public/news' },
    ];
    return copy(r);
  },

  // ---------- departments, templates and knowledge base (in memory) ----------
  async listDepartments() { await wait(100); return depts.map(copy); },
  async addDepartment(code, name) {
    await wait(200);
    if (!/^[A-Za-z0-9]{2,10}$/.test(code || '')) throw { status: 400, message: 'The department code must be 2 to 10 letters or digits.' };
    if (depts.some((d) => d.code === code.toUpperCase())) throw { status: 409, message: `A department with the code ${code.toUpperCase()} already exists.` };
    const d = { id: depts.length + 1, code: code.toUpperCase(), name }; depts.push(d); return copy(d);
  },
  async reportSummary() {
    await wait(150);
    const count = (key) => Object.entries(store.reduce((m, r) => { const k = key(r); m[k] = (m[k] || 0) + 1; return m; }, {})).map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
    const statuses = ['Draft', 'Needs review', 'In review', 'Sent back', 'Approved', 'Scheduled', 'Published', 'Posted'];
    const combos = store.reduce((m, r) => { const k = `${r.channel || 'website'}|${r.status}`; m[k] = (m[k] || 0) + 1; return m; }, {});
    return {
      scope: 'All departments', total: store.length,
      byStatus: statuses.map((label) => ({ label, count: store.filter((r) => r.status === label).length })),
      byChannel: count((r) => r.channel || 'website'),
      channelByStatus: Object.entries(combos).map(([k, count]) => ({ channel: k.split('|')[0], status: k.split('|')[1], count })),
      byType: count((r) => r.contentType),
      topTemplates: count((r) => r.templateName || templates.find((t) => t.id === r.template)?.name || 'Not chosen').slice(0, 5),
      topClubs: [], byDepartment: [{ label: 'CIS', count: store.length }], publishedByMonth: [],
      waitingForReview: store.filter((r) => ['Needs review', 'In review'].includes(r.status)).length,
      sentBack: store.filter((r) => r.status === 'Sent back').length,
    };
  },
  async listPlanned() { await wait(100); return planned.filter((p) => !p.done).map(copy); },
  async addPlanned(p) { await wait(100); const row = { ...p, id: Math.max(0, ...planned.map((x) => x.id)) + 1, requestId: null }; planned.push(row); return copy(row); },
  async updatePlanned(id, p) { await wait(100); const row = planned.find((x) => x.id === id); Object.assign(row, p); return copy(row); },
  async deletePlanned(id) { await wait(100); planned.splice(planned.findIndex((x) => x.id === id), 1); },
  async linkPlanned(id, requestId, channel) {
    const row = planned.find((x) => x.id === id);
    if (row?.channel === 'both') row.channel = channel === 'instagram' ? 'website' : 'instagram';
    else if (row) row.requestId = requestId;
  },
  async listClubs() { await wait(100); return clubs.filter((c) => c.active).map(copy); },
  async adminClubs() { await wait(100); return clubs.map(copy); },
  async addClub(c) {
    await wait(200);
    if (!c.name?.trim() || c.name.trim().length < 2) throw { status: 400, message: 'Enter the club name (2 to 80 characters).' };
    if (!c.description?.trim()) throw { status: 400, message: 'Describe the club in 1 to 500 characters.' };
    if (clubs.some((x) => x.name.toLowerCase() === c.name.trim().toLowerCase())) throw { status: 409, message: `A club named ${c.name.trim()} already exists.` };
    const n = { source: 'official', active: true, website: null, ...c, name: c.name.trim(), id: Math.max(0, ...clubs.map((x) => x.id)) + 1 }; clubs.push(n); return copy(n);
  },
  async updateClub(id, c) { await wait(150); Object.assign(clubs.find((x) => x.id === id), c); return copy(clubs.find((x) => x.id === id)); },
  async retireClub(id) { await wait(150); clubs.find((x) => x.id === id).active = false; return { id, active: false }; },
  async listTemplates(all) { await wait(100); return templates.filter((t) => all || t.active).map(copy); },
  async addTemplate(t) {
    await wait(200);
    if (!t.name?.trim()) throw { status: 400, message: 'Enter a template name (up to 60 characters).' };
    const n = sampleTemplate(Math.max(0, ...templates.map((x) => x.id)) + 1, t.name.trim(), t.channel || 'website', t.width || 1200, t.height || 630, t.layout || 'photo-right',
      { bgColor: t.bgColor, accentColor: t.accentColor, textColor: t.textColor, footerText: t.footerText, photoShape: t.photoShape });
    templates.push(n); return copy(n);
  },
  async updateTemplate(id, t) { await wait(150); const x = templates.find((y) => y.id === id); Object.assign(x, t); return copy(x); },
  async retireTemplate(id) { await wait(150); templates.find((y) => y.id === id).active = false; return { id, active: false }; },
  async chat() { await wait(600); return 'Sample mode: start the backend and set VITE_USE_MOCK=false to talk to the real advisor.'; },
  async listKb({ q, audience } = {}) {
    await wait(150);
    const words = (q || '').toLowerCase().split(/\s+/).filter(Boolean);
    return kbRows.filter((e) => (!audience || audience === 'all' || e.audience === 'all' || e.audience === audience)
      && words.every((w) => `${e.heading} ${e.text} ${e.category}`.toLowerCase().includes(w))).map(copy);
  },
  async addKb(e) { await wait(200); const n = { id: nextKb++, department: 'CIS', source: 'admin', ...e }; kbRows.push(n); return copy(n); },
  async updateKb(id, e) { await wait(200); const x = kbRows.find((y) => y.id === id); Object.assign(x, e); return copy(x); },
  async deleteKb(id) { await wait(150); kbRows.splice(kbRows.findIndex((y) => y.id === id), 1); return { id, deleted: true }; },

  async health() { await wait(250); return { api: 'UP', database: 'UP', claude: 'UP', mode: 'mock' }; },

  // ---------- template system (FR-3) ----------
  ...tm.api,
};
