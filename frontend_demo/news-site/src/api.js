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

export const SECTION_INFO = {
  news: 'Everything the department has published, newest first.',
  events: 'Talks, hackathons, info sessions and deadlines in CIS.',
  research: 'Faculty and student research, in plain language.',
  'student-projects': 'What CIS students are building, from class projects to senior design.',
};

export const readMins = (post) => Math.max(1, Math.round(`${post.summary || ''} ${post.body || ''}`.split(/\s+/).filter(Boolean).length / 200));

export const sectionFor = (type = '') =>
  /research/i.test(type) ? 'research' : /event|talk/i.test(type) ? 'events' : /student/i.test(type) ? 'student-projects' : 'news';

const SAMPLE = [
  { id: 1, slug: 'smaller-ai-models-smarter-edge-devices', contentType: 'Research paper', template: 0, publishedOn: '2026-11-03', department: 'CIS',
    headline: 'Smaller AI models, smarter edge devices',
    summary: 'Dr. Jordan Ellis and two co-authors cut AI model size by 74% while keeping 97% of the original accuracy.',
    body: 'New research from Dr. Jordan Ellis of the Gannon University Computer and Information Science Department shows how compressed AI models can run on low-power edge devices.\n\nThe team cut model size by 74% while keeping 97% of the original accuracy. The paper was published in October 2026 in the Journal of Applied Edge Computing.\n\nThe work gives CIS students hands-on examples of efficient AI in the machine learning and embedded systems courses Dr. Ellis teaches.',
    cta: 'Read the full paper: doi.org/10.5555/jaec.2026.0412', altText: 'Research Spotlight graphic with a portrait of Dr. Jordan Ellis' },
  { id: 2, slug: 'new-this-spring-cis-480-applied-ai', contentType: 'New course', template: 3, publishedOn: '2026-11-02', department: 'CIS',
    headline: 'New this spring: CIS 480 Applied AI', summary: 'A project-based course where students build and test real AI tools.',
    body: 'CIS 480 Applied AI opens for registration this spring. Students work in teams to build and evaluate AI tools for real problems.', cta: 'See the course page', altText: 'New Course graphic' },
  { id: 3, slug: 'senior-design-team-builds-campus-parking-app', contentType: 'Student project', template: 6, publishedOn: '2026-10-30', department: 'CIS',
    headline: 'Senior design team builds a campus parking app', summary: 'Four CIS seniors built an app that shows open parking spots in real time.',
    body: 'A CIS senior design team built a mobile app that shows open campus parking spots in real time.', cta: 'See the project', altText: 'Student Project graphic' },
  { id: 4, slug: 'cybersecurity-club-places-first-regional-ctf', contentType: 'Achievement', template: 2, publishedOn: '2026-10-24', department: 'CIS',
    headline: 'Cybersecurity club places first at regional CTF', summary: 'Gannon students took first place out of 22 teams.',
    body: 'The Gannon cybersecurity club placed first at a regional capture-the-flag competition.', cta: 'Meet the club', altText: 'Achievement graphic' },
];

const SAMPLE_EVENTS = [
  { id: 'e1', title: 'Fall Hackathon', date: '2026-11-14', detail: 'Zurn Hall · 9:00 AM · Register on Handshake', clubId: 5, clubName: 'Gannon Hacks Cyber Club' },
  { id: 'e2', title: 'Guest talk: AI on the edge', date: '2026-11-20', detail: 'Waldron Center · 4:00 PM', clubId: 1, clubName: 'Association For Computing Machinery' },
  { id: 'e3', title: 'Undergraduate research info session', date: '2026-12-03', detail: 'Zurn 101 · 12:00 PM' },
  { id: 'e4', title: 'Intro to capture the flag', date: '2026-12-09', detail: 'Zurn Hall 214 · 7:00 PM · Bring a laptop', clubId: 3, clubName: 'Cyber Defense Club' },
  { id: 'e5', title: 'Spring kickoff and free pizza', date: '2027-01-14', detail: 'Zurn Hall 101 · 6:00 PM', clubId: 1, clubName: 'Association For Computing Machinery' },
  { id: 'e6', title: 'Code jam weekend', date: '2027-01-23', detail: 'Zurn Hall 105 · All day', clubId: 2, clubName: 'Gannon University Programming Club' },
  { id: 'e7', title: 'Robotics showcase', date: '2027-02-06', detail: 'Engineering Lab · 1:00 PM', clubId: 4, clubName: 'Gannon University Robotics Development Team' },
];

// Student clubs are data an Admin maintains. Sample mode shows the same placeholder clubs a fresh database starts with.
const SAMPLE_CLUBS = [
  { id: 1, name: "Association For Computing Machinery", category: 'tech', description: "Association for Computing Machinery is a national organization with a local chapter here at Gannon. We provide material and experience with computing machinery.", meets: null, location: null, contactEmail: null, website: "https://engageu.gannon.edu/organization/acm", source: 'official' },
  { id: 2, name: "Gannon University Programming Club", category: 'tech', description: "The CodeX is home to Gannon's best and brightest computer programmers. This club welcomes any new members who want to participate in coding projects, learn more, and have fun!", meets: null, location: null, contactEmail: null, website: "https://engageu.gannon.edu/organization/guprogramming", source: 'official' },
  { id: 3, name: "Cyber Defense Club", category: 'tech', description: "The club’s objectives are to further the knowledge and real-world experience of students in Gannon’s relatively new Cyber programs through events like guest speakers, workshops, projects, real-world cybersecurity exercises and simulations, and participat", meets: null, location: null, contactEmail: null, website: "https://engageu.gannon.edu/organization/cyberclub", source: 'official' },
  { id: 4, name: "Gannon University Robotics Development Team", category: 'tech', description: "STEM Outreach, Manufacturing, 3d Printing, 3d design, combat robotics, HAM radio.", meets: null, location: null, contactEmail: null, website: "https://engageu.gannon.edu/organization/gubotdev", source: 'official' },
  { id: 5, name: "Gannon Hacks Cyber Club", category: 'tech', description: "A hands-on cybersecurity club exploring open-source tools, red-team tactics, blue-team defense, and security of cloud infrastructure and networks. Join us to practice real-world skills through labs, workshops, and collaborative challenges.", meets: null, location: null, contactEmail: null, website: "https://engageu.gannon.edu/organization/gannonhackscyberclub", source: 'official' },
  { id: 6, name: "Women In Tech @Gannon", category: 'tech', description: "This is a place to be supportive community for women pursuing Computer Science and tech-related majors at Gannon University. Our mission is to empower women through shared experiences, mentorship, and professional growth.", meets: null, location: null, contactEmail: null, website: "https://engageu.gannon.edu/organization/women-in-tech", source: 'official' },
  { id: 7, name: "Gannon IEEE Club", category: 'tech', description: "Institute of Electrical and Electronics Engineers (IEEE) Region 2 Gannon University student branch.", meets: null, location: null, contactEmail: null, website: "https://engageu.gannon.edu/organization/ieee", source: 'official' },
  { id: 8, name: "Accounting, Economics, and Finance Club", category: 'academic', description: "This club benefits students with accounting, economics, and finance majors/minors by offering network opportunities, homework help, and provide motivation. This organization also allows students to meet their fellow classmates in a more social setting.", meets: null, location: null, contactEmail: null, website: "https://engageu.gannon.edu/organization/aef", source: 'official' },
  { id: 9, name: "Gannon Kpop Dance Group", category: 'sports', description: "Our dance group meets weekly at the Gannon Wellness Center for non-competitive dance practices open to all students. We focus on dances chosen by our members to improve our skills together.", meets: "Fridays, 6:15–9:00 PM", location: "Studio 1, Gannon Wellness Center", contactEmail: null, website: "https://engageu.gannon.edu/organization/kyuasa11195_gannon_kpop_dance_gr", source: 'official' },
  { id: 10, name: "African Student Organization", category: 'culture', description: "The African Student Organization (ASO) is a safe space to connect back to your African descent regardless of distance by meeting and interacting with students from different African countries.", meets: null, location: null, contactEmail: null, website: "https://engageu.gannon.edu/organization/aso", source: 'official' },
  { id: 11, name: "90.5 WERG", category: 'arts', description: "Named \"Best College Station in the Nation\" by the Intercollegiate Broadcasting System in 2014 and 2021! WERG is student-operated and broadcasts 24/7. You're welcome to join our creative staff.", meets: null, location: null, contactEmail: null, website: "https://engageu.gannon.edu/organization/werg", source: 'official' },
  { id: 12, name: "American Red Cross Club", category: 'service', description: "A Red Cross Club is an extension of a local Red Cross region or Service to the Armed Forces (SAF) Station where you’ll be able to serve the community with your friends.", meets: null, location: null, contactEmail: null, website: "https://engageu.gannon.edu/organization/americanredcross", source: 'official' },
  { id: 13, name: "Activities Programming Board", category: 'other', description: "APB is where students create the experiences that make campus feel alive!", meets: null, location: null, contactEmail: null, website: "https://engageu.gannon.edu/organization/apb", source: 'official' },
];
export async function getClubs() {
  if (USE_MOCK) return SAMPLE_CLUBS;
  const r = await fetch(`${API}/api/public/clubs`);
  if (!r.ok) throw new Error(`The clubs service answered ${r.status}.`);
  return r.json();
}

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
    .map((p) => ({ id: p.slug, title: p.headline, date: p.eventDate, detail: p.eventPlace || '', slug: p.slug, clubId: p.clubId || null, clubName: p.clubName || null }));
  return USE_MOCK ? SAMPLE_EVENTS : fromPosts;
}

// The academic calendar is data an Admin maintains. Sample mode shows the same placeholder dates a fresh database starts with.
const SAMPLE_ACADEMIC = [
  { id: 1, title: "Fall semester bill due", category: 'deadline', term: 'Fall 2026', start: '2026-08-19', end: null, description: "A $100 late fee is assessed after this date.", source: 'official' },
  { id: 2, title: "First-year student move-in day", category: 'event', term: 'Fall 2026', start: '2026-08-21', end: null, description: "Arrival day for first-year students.", source: 'official' },
  { id: 3, title: "Upperclassman move-in days", category: 'event', term: 'Fall 2026', start: '2026-08-22', end: '2026-08-23', description: "Move-in for returning students.", source: 'official' },
  { id: 4, title: "First day of the semester", category: 'classes', term: 'Fall 2026', start: '2026-08-26', end: null, description: "Fall classes begin on the Erie and Ruskin campuses.", source: 'official' },
  { id: 5, title: "100% tuition and fee refund for dropped courses", category: 'deadline', term: 'Fall 2026', start: '2026-08-26', end: '2026-09-02', description: "Includes 7 week, 9 week and 14 week courses. No refund for 7 or 9 week courses after Sept 2.", source: 'official' },
  { id: 6, title: "Last day to add or drop without advisor approval", category: 'deadline', term: 'Fall 2026', start: '2026-09-01', end: null, description: "Also the last day to add courses without the instructor's written approval. Students who have not paid their bill are de-registered after 4:00 PM, and re-registering costs a $150 fee.", source: 'official' },
  { id: 7, title: "Health insurance waiver and housing or meal plan changes", category: 'deadline', term: 'Fall 2026', start: '2026-09-02', end: null, description: "Last day to request a student health insurance waiver, and the final day to change or cancel housing and meal plans (0% housing refund after this day).", source: 'official' },
  { id: 8, title: "80% tuition refund for dropped courses", category: 'deadline', term: 'Fall 2026', start: '2026-09-03', end: '2026-09-06', description: "0% fee refund.", source: 'official' },
  { id: 9, title: "Labor Day: no classes", category: 'break', term: 'Fall 2026', start: '2026-09-07', end: null, description: null, source: 'official' },
  { id: 10, title: "60% tuition refund for dropped courses", category: 'deadline', term: 'Fall 2026', start: '2026-09-07', end: '2026-09-13', description: "0% fee refund.", source: 'official' },
  { id: 11, title: "Last day dropped courses are removed from the transcript", category: 'deadline', term: 'Fall 2026', start: '2026-09-08', end: null, description: "Also the last day to add full-semester courses, with the instructor's written approval.", source: 'official' },
  { id: 12, title: "40% tuition refund for dropped courses", category: 'deadline', term: 'Fall 2026', start: '2026-09-14', end: '2026-09-18', description: "0% fee refund. No tuition refund after September 18.", source: 'official' },
  { id: 13, title: "Four-week grades due", category: 'deadline', term: 'Fall 2026', start: '2026-09-22', end: null, description: "Faculty submit four-week grades in Self-Service by 4:00 PM.", source: 'official' },
  { id: 14, title: "Fall break: no classes", category: 'break', term: 'Fall 2026', start: '2026-10-14', end: '2026-10-18', description: "Residence halls close Oct 13 at 5:00 PM and reopen Oct 18 at 8:00 AM. Classes resume Oct 19.", source: 'official' },
  { id: 15, title: "Mid-semester grades due", category: 'deadline', term: 'Fall 2026', start: '2026-10-19', end: null, description: "Faculty submit mid-semester grades in Self-Service by 4:00 PM.", source: 'official' },
  { id: 16, title: "Last day to withdraw from a course or elect pass-fail", category: 'deadline', term: 'Fall 2026', start: '2026-11-02', end: null, description: "Also the last day to revert to a letter grade for courses taken pass-fail. Talk to your Dean about pass-fail.", source: 'official' },
  { id: 17, title: "Advising day", category: 'event', term: 'Fall 2026', start: '2026-11-10', end: null, description: "No classes from 8:00 AM to 4:30 PM. Evening classes at 4:30 PM or later are held.", source: 'official' },
  { id: 18, title: "Registration for next semester starts", category: 'event', term: 'Fall 2026', start: '2026-11-11', end: null, description: null, source: 'official' },
  { id: 19, title: "Thanksgiving vacation: no classes", category: 'break', term: 'Fall 2026', start: '2026-11-25', end: '2026-11-29', description: "Residence halls close Nov 24 at 5:00 PM and reopen Nov 29 at 8:00 AM. Classes resume Nov 30.", source: 'official' },
  { id: 20, title: "Commencement ceremony", category: 'event', term: 'Fall 2026', start: '2026-12-13', end: null, description: "Erie commencement.", source: 'official' },
  { id: 21, title: "Final exam week", category: 'exams', term: 'Fall 2026', start: '2026-12-14', end: '2026-12-18', description: "Residence halls close Dec 18 at 5:00 PM.", source: 'official' },
  { id: 22, title: "Final grades due", category: 'deadline', term: 'Fall 2026', start: '2026-12-20', end: null, description: "Faculty submit final grades in Self-Service by 4:00 PM.", source: 'official' },
  { id: 23, title: "Online Fall 1", category: 'classes', term: 'Fall 2026', start: '2026-08-24', end: '2026-10-10', description: "Online courses and programs.", source: 'official' },
  { id: 24, title: "Online Fall 2", category: 'classes', term: 'Fall 2026', start: '2026-10-19', end: '2026-12-05', description: "Online courses and programs.", source: 'official' },
  { id: 25, title: "Spring semester bill due", category: 'deadline', term: 'Spring 2027', start: '2027-01-04', end: null, description: "A $100 late fee is assessed after this date.", source: 'official' },
  { id: 26, title: "Residence halls open", category: 'event', term: 'Spring 2027', start: '2027-01-10', end: null, description: "Halls open at 8:00 AM; the dining hall opens at 4:30 PM.", source: 'official' },
  { id: 27, title: "First day of the semester", category: 'classes', term: 'Spring 2027', start: '2027-01-11', end: null, description: "Spring classes begin.", source: 'official' },
  { id: 28, title: "100% tuition and fee refund for dropped courses", category: 'deadline', term: 'Spring 2027', start: '2027-01-11', end: '2027-01-15', description: "Includes 7 week, 9 week and 14 week courses. No refund for 7 or 9 week courses after January 15.", source: 'official' },
  { id: 29, title: "Unpaid bills: de-registration", category: 'deadline', term: 'Spring 2027', start: '2027-01-14', end: null, description: "Students who have not paid their bill are de-registered after 4:00 PM. Re-registering needs written approval from the cashier's office and instructors, and costs a $150 fee.", source: 'official' },
  { id: 30, title: "Last day to add or drop without advisor approval", category: 'deadline', term: 'Spring 2027', start: '2027-01-15', end: null, description: "Also the last day to add courses without the instructor's written approval, to request a health insurance waiver, and to change or cancel meal plans.", source: 'official' },
  { id: 31, title: "80% tuition refund for dropped courses", category: 'deadline', term: 'Spring 2027', start: '2027-01-16', end: '2027-01-23', description: "0% fee refund.", source: 'official' },
  { id: 32, title: "Martin Luther King Day: no classes", category: 'break', term: 'Spring 2027', start: '2027-01-18', end: null, description: null, source: 'official' },
  { id: 33, title: "Last day dropped courses are removed from the transcript", category: 'deadline', term: 'Spring 2027', start: '2027-01-22', end: null, description: "Also the last day to add full-semester courses, with the instructor's written approval.", source: 'official' },
  { id: 34, title: "60% tuition refund for dropped courses", category: 'deadline', term: 'Spring 2027', start: '2027-01-24', end: '2027-01-31', description: "0% fee refund.", source: 'official' },
  { id: 35, title: "40% tuition refund for dropped courses", category: 'deadline', term: 'Spring 2027', start: '2027-02-01', end: '2027-02-05', description: "0% fee refund. No tuition refund after February 5.", source: 'official' },
  { id: 36, title: "Four-week grades due", category: 'deadline', term: 'Spring 2027', start: '2027-02-08', end: null, description: "Faculty submit four-week grades in Self-Service by 4:00 PM.", source: 'official' },
  { id: 37, title: "Spring break: no classes", category: 'break', term: 'Spring 2027', start: '2027-02-28', end: '2027-03-07', description: "Residence halls close Feb 26 at 5:00 PM and reopen Mar 7 at 8:00 AM. Classes resume Mar 8.", source: 'official' },
  { id: 38, title: "Mid-semester grades due", category: 'deadline', term: 'Spring 2027', start: '2027-03-08', end: null, description: "Faculty submit mid-semester grades in Self-Service by 4:00 PM.", source: 'official' },
  { id: 39, title: "Last day to withdraw from a course or elect pass-fail", category: 'deadline', term: 'Spring 2027', start: '2027-03-22', end: null, description: "Also the last day to revert to a letter grade for courses taken pass-fail. Talk to your Dean about pass-fail.", source: 'official' },
  { id: 40, title: "Easter vacation: no classes", category: 'break', term: 'Spring 2027', start: '2027-03-25', end: '2027-03-30', description: "Residence halls close Mar 24 at 5:00 PM and reopen Mar 30 at 8:00 AM. Classes resume Mar 31.", source: 'official' },
  { id: 41, title: "Advising day", category: 'event', term: 'Spring 2027', start: '2027-04-07', end: null, description: "No classes from 8:00 AM to 4:30 PM. Evening classes at 4:30 PM or later are held.", source: 'official' },
  { id: 42, title: "Registration for next semester starts", category: 'event', term: 'Spring 2027', start: '2027-04-08', end: null, description: null, source: 'official' },
  { id: 43, title: "Celebrate Gannon", category: 'event', term: 'Spring 2027', start: '2027-04-23', end: null, description: "No classes after 12:10 PM.", source: 'official' },
  { id: 44, title: "Final exam week", category: 'exams', term: 'Spring 2027', start: '2027-05-03', end: '2027-05-07', description: "Residence halls close May 7 at 5:00 PM.", source: 'official' },
  { id: 45, title: "Erie commencement ceremony", category: 'event', term: 'Spring 2027', start: '2027-05-08', end: null, description: null, source: 'official' },
  { id: 46, title: "Final grades due", category: 'deadline', term: 'Spring 2027', start: '2027-05-13', end: null, description: "Faculty submit final grades in Self-Service by 4:00 PM.", source: 'official' },
  { id: 47, title: "Ruskin commencement ceremony", category: 'event', term: 'Spring 2027', start: '2027-05-15', end: null, description: null, source: 'official' },
  { id: 48, title: "Online Spring 1", category: 'classes', term: 'Spring 2027', start: '2027-01-11', end: '2027-02-27', description: "Online courses and programs.", source: 'official' },
  { id: 49, title: "Online Spring 2", category: 'classes', term: 'Spring 2027', start: '2027-03-08', end: '2027-04-24', description: "Online courses and programs.", source: 'official' },
  { id: 50, title: "Summer A session", category: 'classes', term: 'Summer 2027', start: '2027-05-10', end: '2027-05-21', description: null, source: 'official' },
  { id: 51, title: "Summer B session", category: 'classes', term: 'Summer 2027', start: '2027-05-24', end: '2027-06-25', description: null, source: 'official' },
  { id: 52, title: "Memorial Day", category: 'break', term: 'Summer 2027', start: '2027-05-31', end: null, description: null, source: 'official' },
  { id: 53, title: "Juneteenth", category: 'break', term: 'Summer 2027', start: '2027-06-19', end: null, description: null, source: 'official' },
  { id: 54, title: "Summer C session", category: 'classes', term: 'Summer 2027', start: '2027-06-28', end: '2027-07-30', description: null, source: 'official' },
  { id: 55, title: "Independence Day", category: 'break', term: 'Summer 2027', start: '2027-07-04', end: '2027-07-05', description: null, source: 'official' },
  { id: 56, title: "Online Summer 1", category: 'classes', term: 'Summer 2027', start: '2027-05-10', end: '2027-06-26', description: "Online courses and programs.", source: 'official' },
  { id: 57, title: "Online Summer 2", category: 'classes', term: 'Summer 2027', start: '2027-06-28', end: '2027-08-14', description: "Online courses and programs.", source: 'official' },
];
export const ACADEMIC_ICS_URL = `${API}/api/public/academic-calendar.ics`;
export async function getAcademicCalendar() {
  if (USE_MOCK) return SAMPLE_ACADEMIC;
  const r = await fetch(`${API}/api/public/academic-calendar`);
  if (!r.ok) throw new Error(`The calendar service answered ${r.status}.`);
  return r.json();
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
