// Date logic for the academic calendar page. Plain functions with no React in them, so they are easy to check on their own.
// Dates are "YYYY-MM-DD" strings. They are read at noon local time so a time zone can never move a date to the next day.
export const CATEGORIES = [
  { id: 'classes', label: 'Semester dates', color: '#97002E', hint: 'Terms and sessions start and end' },
  { id: 'deadline', label: 'Deadlines', color: '#B26A00', hint: 'Add, drop, withdraw and grades' },
  { id: 'break', label: 'Breaks and holidays', color: '#2E7D32', hint: 'No classes' },
  { id: 'exams', label: 'Exams', color: '#1F3A5F', hint: 'Final exam weeks' },
  { id: 'event', label: 'Events', color: '#3B2A5E', hint: 'Registration, fairs, showcases, commencement' },
];
export const catOf = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[4];

export const parse = (iso) => new Date(`${iso}T12:00:00`);
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayIso = () => iso(new Date());
export const lastDay = (e) => e.end || e.start;
export const isRange = (e) => !!e.end && e.end !== e.start;
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const addDays = (isoStr, n) => { const d = parse(isoStr); d.setDate(d.getDate() + n); return iso(d); };

const MON = { month: 'short', day: 'numeric' };
export function fmtRange(e) {
  const a = parse(e.start), b = parse(lastDay(e));
  if (!isRange(e)) return a.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  const sameYear = a.getFullYear() === b.getFullYear();
  return `${a.toLocaleDateString('en-US', sameYear ? MON : { ...MON, year: 'numeric' })} to ${b.toLocaleDateString('en-US', { ...MON, year: 'numeric' })}`;
}

// "Today", "Tomorrow", "In 12 days", "3 days ago", or "Happening now" for a range that includes today.
export function relative(e, today = todayIso()) {
  if (e.start <= today && today <= lastDay(e) && isRange(e)) return 'Happening now';
  const n = daysBetween(today, e.start);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n > 1) return n < 60 ? `In ${n} days` : `In ${Math.round(n / 30)} months`;
  const past = daysBetween(lastDay(e), today);
  return past <= 0 ? 'Happening now' : past === 1 ? 'Yesterday' : `${past} days ago`;
}
export const isPast = (e, today = todayIso()) => lastDay(e) < today;

// Terms in the order they start. Each has the span of its dates, the class days, and its position in time.
export function termsOf(events) {
  const by = new Map();
  events.forEach((e) => { if (!by.has(e.term)) by.set(e.term, []); by.get(e.term).push(e); });
  return [...by.entries()].map(([name, list]) => {
    const start = list.reduce((m, e) => (e.start < m ? e.start : m), list[0].start);
    const end = list.reduce((m, e) => (lastDay(e) > m ? lastDay(e) : m), lastDay(list[0]));
    const begin = list.find((e) => e.category === 'classes' && /begin|first day/i.test(e.title));
    const finish = [...list].reverse().find((e) => e.category === 'classes' && /last day|ends/i.test(e.title));
    // When no row says the last day of classes, classes end the day before final exams begin.
    const exams = list.filter((e) => e.category === 'exams').sort((a, b) => a.start.localeCompare(b.start))[0];
    return { name, start, end, classesStart: begin?.start || start, classesEnd: finish ? lastDay(finish) : exams ? addDays(exams.start, -1) : end, count: list.length };
  }).sort((a, b) => a.start.localeCompare(b.start));
}

// The term to show first: the one that is running now, else the next one to start, else the last one.
export function currentTerm(terms, today = todayIso()) {
  return (terms.find((t) => t.start <= today && today <= t.end) || terms.find((t) => t.start > today) || terms[terms.length - 1] || {}).name;
}

// How far through the class days of a term we are, as 0 to 100, plus the week number of the term.
export function termProgress(t, today = todayIso()) {
  const total = Math.max(1, daysBetween(t.classesStart, t.classesEnd));
  const done = daysBetween(t.classesStart, today);
  const pct = Math.min(100, Math.max(0, Math.round((done / total) * 100)));
  const weeks = Math.ceil((total + 1) / 7);
  const state = today < t.classesStart ? 'before' : today > t.classesEnd ? 'after' : 'during';
  return { pct, state, week: state === 'during' ? Math.min(weeks, Math.floor(done / 7) + 1) : null, weeks, daysLeft: Math.max(0, daysBetween(today, t.classesEnd)) };
}

// The next few dates that need action: deadlines, exams and the start or end of classes. Breaks and general events are left out.
export function keyDates(events, today = todayIso(), n = 4) {
  return events.filter((e) => ['deadline', 'exams', 'classes'].includes(e.category) && !/refund|transcript|insurance|de-registration|^online /i.test(e.title) && lastDay(e) >= today).sort((a, b) => a.start.localeCompare(b.start)).slice(0, n);
}

// The 6-week grid for one month. Every cell lists the events that cover that day (a range appears on each of its days).
export function monthCells(year, month, events) {
  const first = new Date(year, month, 1, 12);
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(year, month, 1 - first.getDay() + i, 12);
    const key = iso(d);
    cells.push({ key, day: d.getDate(), inMonth: d.getMonth() === month, weekend: d.getDay() === 0 || d.getDay() === 6,
      events: events.filter((e) => e.start <= key && key <= lastDay(e)).sort((a, b) => a.category.localeCompare(b.category) || a.start.localeCompare(b.start)) });
  }
  while (cells.length > 28 && cells.slice(-7).every((c) => !c.inMonth)) cells.splice(-7, 7);   // drop a last row that is all next month
  return cells;
}

// Group events by month for the timeline, keeping the order of the dates.
export function byMonth(events) {
  const groups = [];
  [...events].sort((a, b) => a.start.localeCompare(b.start)).forEach((e) => {
    const key = e.start.slice(0, 7);
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) { g = { key, label: parse(e.start).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }), events: [] }; groups.push(g); }
    g.events.push(e);
  });
  return groups;
}

// Published CIS posts that have an event date, shown on the calendar as "Events" that link to their story.
export function postEvents(events) {
  return events.filter((e) => e.date).map((e) => ({ id: `post-${e.id}`, title: e.title, category: 'event', term: null, start: e.date, end: null, description: e.detail || '', source: 'cis', slug: e.slug }));
}
// Put each CIS event in the term whose dates contain it (events outside every term are dropped).
export function placeInTerms(extra, terms) {
  return extra.map((e) => ({ ...e, term: (terms.find((t) => t.start <= e.start && e.start <= t.end) || {}).name })).filter((e) => e.term);
}
