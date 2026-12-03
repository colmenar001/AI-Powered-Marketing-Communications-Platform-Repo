// Reads published posts from the Spring Boot public API (read-only, no sign-in).
// Falls back to sample stories when VITE_USE_MOCK=true.
const API = import.meta.env.VITE_API_URL || 'http://localhost:8080';
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

export const SECTIONS = [
  { slug: 'news', label: 'News' },
  { slug: 'events', label: 'Events' },
  { slug: 'research', label: 'Research' },
  { slug: 'student-projects', label: 'Student Projects' },
];

export const sectionFor = (type = '') =>
  /research/i.test(type) ? 'research' : /event|talk/i.test(type) ? 'events' : /student/i.test(type) ? 'student-projects' : 'news';

const SAMPLE = [
  { id: 1, slug: 'smaller-ai-models-smarter-edge-devices', contentType: 'Research paper', template: 0, publishedOn: '2026-11-03',
    headline: 'Smaller AI models, smarter edge devices',
    summary: 'Dr. Jordan Ellis and two co-authors cut AI model size by 74% while keeping 97% of the original accuracy.',
    body: 'New research from Dr. Jordan Ellis of the Gannon University Computer and Information Science Department shows how compressed AI models can run on low-power edge devices.\n\nThe team cut model size by 74% while keeping 97% of the original accuracy. The paper was published in October 2026 in the Journal of Applied Edge Computing.\n\nThe work gives CIS students hands-on examples of efficient AI in the machine learning and embedded systems courses Dr. Ellis teaches.',
    cta: 'Read the full paper: doi.org/10.5555/jaec.2026.0412', altText: 'Research Spotlight graphic with a portrait of Dr. Jordan Ellis' },
  { id: 2, slug: 'new-this-spring-cis-480-applied-ai', contentType: 'New course', template: 3, publishedOn: '2026-11-02',
    headline: 'New this spring: CIS 480 Applied AI', summary: 'A project-based course where students build and test real AI tools.',
    body: 'CIS 480 Applied AI opens for registration this spring. Students work in teams to build and evaluate AI tools for real problems.', cta: 'See the course page', altText: 'New Course graphic' },
  { id: 3, slug: 'senior-design-team-builds-campus-parking-app', contentType: 'Student project', template: 6, publishedOn: '2026-10-30',
    headline: 'Senior design team builds a campus parking app', summary: 'Four CIS seniors built an app that shows open parking spots in real time.',
    body: 'A CIS senior design team built a mobile app that shows open campus parking spots in real time.', cta: 'See the project', altText: 'Student Project graphic' },
  { id: 4, slug: 'cybersecurity-club-places-first-regional-ctf', contentType: 'Achievement', template: 2, publishedOn: '2026-10-24',
    headline: 'Cybersecurity club places first at regional CTF', summary: 'Gannon students took first place out of 22 teams.',
    body: 'The Gannon cybersecurity club placed first at a regional capture-the-flag competition.', cta: 'Meet the club', altText: 'Achievement graphic' },
];

const SAMPLE_EVENTS = [
  { id: 'e1', title: 'Fall Hackathon', date: '2026-11-14', detail: 'Zurn Hall · 9:00 AM · Register on Handshake' },
  { id: 'e2', title: 'Guest talk: AI on the edge', date: '2026-11-20', detail: 'Waldron Center · 4:00 PM' },
  { id: 'e3', title: 'Undergraduate research info session', date: '2026-12-03', detail: 'Zurn 101 · 12:00 PM' },
];

// Knowledge base for students: only entries meant for students or everyone. Faculty-only entries are never returned here.
const SAMPLE_KB = ['Course prerequisites', 'Course schedules', 'Financial aid', 'Bachelor degree requirements', 'Admission requirements'].map((h, i) => ({
  id: i + 1, heading: h, category: h, audience: 'student', source: 'sample', text: `SAMPLE ENTRY. Replace with the official ${h.toLowerCase()} text.` }));

export async function getKb(q = '') {
  if (USE_MOCK) return SAMPLE_KB.filter((e) => `${e.heading} ${e.text}`.toLowerCase().includes(q.toLowerCase()));
  const r = await fetch(`${API}/api/public/kb${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`);
  if (!r.ok) throw new Error(`The knowledge base answered ${r.status}.`);
  return r.json();
}

const norm = (p) => ({ ...p, section: sectionFor(p.contentType) });

export async function getPosts() {
  if (USE_MOCK) return SAMPLE.map(norm);
  const r = await fetch(`${API}/api/public/news`);
  if (!r.ok) throw new Error(`The news service answered ${r.status}.`);
  return (await r.json()).map(norm);
}

export async function getPost(slug) {
  if (USE_MOCK) return norm(SAMPLE.find((p) => p.slug === slug) || SAMPLE[0]);
  const r = await fetch(`${API}/api/public/news/${encodeURIComponent(slug)}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`The news service answered ${r.status}.`);
  return norm(await r.json());
}

// Events: published posts of type "Event or talk" that carry an event date, plus samples in mock mode.
export async function getEvents(posts) {
  const fromPosts = posts.filter((p) => p.section === 'events' && p.eventDate)
    .map((p) => ({ id: p.slug, title: p.headline, date: p.eventDate, detail: p.eventPlace || '', slug: p.slug }));
  return USE_MOCK ? SAMPLE_EVENTS : fromPosts;
}

export const fmtDate = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

// Advisor chatbot for students. The server answers from the knowledge base only (no sign-in needed).
export async function askAdvisor(messages) {
  if (USE_MOCK) return 'Sample mode: start the backend and set VITE_USE_MOCK=false to talk to the real advisor.';
  const r = await fetch(`${API}/api/public/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages }) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.message || `The advisor answered ${r.status}.`);
  return data.reply;
}
