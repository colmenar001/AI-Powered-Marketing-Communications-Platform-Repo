import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ACADEMIC_ICS_URL, getAcademicCalendar, getEvents, getPosts, USE_MOCK } from '../api';
import {
  CATEGORIES, addDays, byMonth, catOf, currentTerm, fmtRange, isPast, isRange, keyDates, lastDay, monthCells,
  parse, placeInTerms, postEvents, relative, termProgress, termsOf, todayIso,
} from '../academic';

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const monthLabel = (y, m) => new Date(y, m, 1, 12).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

function Chip({ cat, children }) {
  return <span className="ac-chip" style={{ '--c': cat.color }}>{children || cat.label}</span>;
}

function Detail({ e, onClose }) {
  if (!e) return <div className="ac-detail empty"><p>Select a date to see its details.</p></div>;
  const cat = catOf(e.category);
  return (
    <div className="ac-detail" style={{ '--c': cat.color }}>
      <div className="ac-detail-top"><Chip cat={cat} /><button type="button" className="ac-x" onClick={onClose} aria-label="Close details">×</button></div>
      <h3>{e.title}</h3>
      <p className="when">{fmtRange(e)}</p>
      <p className="rel">{relative(e)}</p>
      {e.description && <p>{e.description}</p>}
      {e.slug && <Link className="link-more" to={`/news/${e.slug}`}>Read the story →</Link>}
      {e.source === 'sample' && <p className="sample">Sample date. Confirm it with the registrar.</p>}
    </div>
  );
}

export default function AcademicCalendar() {
  const [raw, setRaw] = useState(null);
  const [posts, setPosts] = useState([]);
  const [error, setError] = useState('');
  const [term, setTerm] = useState('');
  const [view, setView] = useState('month');
  const [on, setOn] = useState(() => new Set(CATEGORIES.map((c) => c.id)));
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(null);
  const [cursor, setCursor] = useState(null);   // { y, m } of the month shown
  const today = todayIso();

  useEffect(() => {
    getAcademicCalendar().then(setRaw).catch((e) => { setError(e.message); setRaw([]); });
    getPosts().then(async (p) => setPosts(postEvents(await getEvents(p)))).catch(() => {});
  }, []);

  const terms = useMemo(() => termsOf(raw || []), [raw]);
  const all = useMemo(() => [...(raw || []), ...placeInTerms(posts, terms)], [raw, posts, terms]);
  useEffect(() => { if (terms.length && !term) setTerm(currentTerm(terms)); }, [terms, term]);
  const t = terms.find((x) => x.name === term);

  // Show the month that holds today (or the term's first month) whenever the term changes.
  useEffect(() => {
    if (!t) return;
    const d = parse(today >= t.start && today <= t.end ? today : t.classesStart);
    setCursor({ y: d.getFullYear(), m: d.getMonth() }); setSel(null);
  }, [t?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const inTerm = all.filter((e) => e.term === term);
  const term_q = q.trim().toLowerCase();
  const shown = inTerm.filter((e) => on.has(e.category) && (!term_q || `${e.title} ${e.description || ''}`.toLowerCase().includes(term_q)));
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c.id, inTerm.filter((e) => e.category === c.id).length]));
  const upcoming = keyDates(all.filter((e) => e.category !== 'event' || e.source !== 'cis'), today, 4);
  const prog = t ? termProgress(t, today) : null;
  const hasSample = (raw || []).some((e) => e.source === 'sample');

  const toggle = (id) => setOn((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n.size ? n : new Set(CATEGORIES.map((c) => c.id)); });
  const only = (id) => setOn(new Set([id]));

  // Month navigation stays inside the dates of the term.
  const first = t ? parse(t.start) : null, lastM = t ? parse(t.end) : null;
  const canPrev = cursor && first && (cursor.y > first.getFullYear() || (cursor.y === first.getFullYear() && cursor.m > first.getMonth()));
  const canNext = cursor && lastM && (cursor.y < lastM.getFullYear() || (cursor.y === lastM.getFullYear() && cursor.m < lastM.getMonth()));
  const go = (n) => { const d = new Date(cursor.y, cursor.m + n, 1, 12); setCursor({ y: d.getFullYear(), m: d.getMonth() }); setSel(null); };
  const cells = cursor ? monthCells(cursor.y, cursor.m, shown) : [];
  const monthKey = cursor ? `${cursor.y}-${String(cursor.m + 1).padStart(2, '0')}` : '';
  const monthList = shown.filter((e) => e.start.slice(0, 7) <= monthKey && lastDay(e).slice(0, 7) >= monthKey);

  if (raw === null) return <div className="wrap section"><p>Loading the academic calendar…</p></div>;

  return (
    <>
      <section className="ac-hero">
        <div className="wrap">
          <span className="eyebrow">Gannon University · Computer and Information Science</span>
          <h1>Academic <em>Calendar</em></h1>
          <p>Classes, deadlines, breaks, exams and events for the whole year, with CIS events added from the news.</p>
          <div className="ac-actions">
            <a className="btn gold" href={USE_MOCK ? '#' : ACADEMIC_ICS_URL} download={USE_MOCK ? undefined : 'gannon-cis-academic-calendar.ics'} onClick={USE_MOCK ? (e) => { e.preventDefault(); alert('Start the backend to download the .ics file.'); } : undefined}>Add to my calendar (.ics)</a>
            <button type="button" className="btn ghost" onClick={() => window.print()}>Print</button>
          </div>
        </div>
      </section>

      {error && <div className="wrap section"><p className="empty">{error}</p></div>}
      {!error && raw.length === 0 && <div className="wrap section"><p className="empty">No academic dates have been published yet.</p></div>}

      {raw.length > 0 && (
        <div className="wrap ac">
          {hasSample && <p className="ac-sample" role="note"><b>Sample dates.</b> These are placeholders, not the official calendar. Confirm every date with the Gannon registrar before you plan around it.</p>}

          {!hasSample && <p className="ac-sample ac-official" role="note"><b>Official dates.</b> Copied from the <a href="https://www.gannon.edu/academic-offerings/academic-calendars/" target="_blank" rel="noreferrer">Gannon University Registrar's calendars</a>. Gannon may still update its 2026-27 schedules, so confirm important dates with the Registrar.</p>}

          <div className="ac-terms" role="tablist" aria-label="Term">
            {terms.map((x) => (
              <button key={x.name} type="button" role="tab" aria-selected={x.name === term} className={x.name === term ? 'on' : ''} onClick={() => setTerm(x.name)}>
                <b>{x.name}</b><span>{parse(x.start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} to {parse(x.end).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
              </button>
            ))}
          </div>

          {t && prog && (
            <div className="ac-progress" aria-label={`${t.name} progress`}>
              <div className="ac-progress-top">
                <b>{t.name}</b>
                <span>{prog.state === 'during' ? `Week ${prog.week} of ${prog.weeks} · ${prog.daysLeft} days until the last day of classes` : prog.state === 'before' ? `Classes begin ${fmtRange({ start: t.classesStart })}` : 'Classes have ended for this term'}</span>
              </div>
              <div className="bar" role="progressbar" aria-valuenow={prog.pct} aria-valuemin="0" aria-valuemax="100"><i style={{ width: `${prog.pct}%` }} /></div>
            </div>
          )}

          {upcoming.length > 0 && (
            <section aria-labelledby="key-title" className="ac-key">
              <h2 id="key-title" className="title-2">Key <em>Dates</em></h2>
              <div className="ac-key-grid">
                {upcoming.map((e) => { const c = catOf(e.category); return (
                  <button type="button" key={e.id} className="ac-key-card" style={{ '--c': c.color }} onClick={() => { setTerm(e.term); setView('timeline'); setSel(e); }}>
                    <Chip cat={c} />
                    <strong>{e.title}</strong>
                    <span className="d">{fmtRange(e)}</span>
                    <span className="r">{relative(e, today)}</span>
                  </button>); })}
              </div>
            </section>
          )}

          <div className="ac-tools">
            <div className="ac-cats" role="group" aria-label="Show these kinds of dates">
              {CATEGORIES.map((c) => (
                <button key={c.id} type="button" aria-pressed={on.has(c.id)} className={on.has(c.id) ? 'on' : ''} style={{ '--c': c.color }} onClick={() => toggle(c.id)} onDoubleClick={() => only(c.id)} title={`${c.hint}. Double-click to show only this.`}>
                  <i />{c.label}<small>{counts[c.id]}</small>
                </button>
              ))}
            </div>
            <label className="search"><span className="sr-date">Search the calendar</span><input type="search" placeholder="Search dates" value={q} onChange={(e) => setQ(e.target.value)} /></label>
            <div className="ac-view" role="group" aria-label="View">
              <button type="button" aria-pressed={view === 'month'} className={view === 'month' ? 'on' : ''} onClick={() => setView('month')}>Month</button>
              <button type="button" aria-pressed={view === 'timeline'} className={view === 'timeline' ? 'on' : ''} onClick={() => setView('timeline')}>Timeline</button>
            </div>
          </div>

          {view === 'month' && cursor && (
            <div className="ac-month-wrap">
              <div className="ac-month">
                <div className="ac-month-head">
                  <h2>{monthLabel(cursor.y, cursor.m)}</h2>
                  <div><button type="button" onClick={() => go(-1)} disabled={!canPrev} aria-label="Previous month">‹</button><button type="button" onClick={() => { const d = parse(today); setCursor({ y: d.getFullYear(), m: d.getMonth() }); setSel(null); }}>Today</button><button type="button" onClick={() => go(1)} disabled={!canNext} aria-label="Next month">›</button></div>
                </div>
                <div className="ac-grid" role="grid" aria-label={monthLabel(cursor.y, cursor.m)}>
                  {DOW.map((d) => <div key={d} className="dow" role="columnheader">{d}</div>)}
                  {cells.map((c) => (
                    <div key={c.key} role="gridcell" className={`cell${c.inMonth ? '' : ' out'}${c.weekend ? ' we' : ''}${c.key === today ? ' today' : ''}`}>
                      <span className="n">{c.day}</span>
                      {c.events.slice(0, 3).map((e) => {
                        const cat = catOf(e.category), startDay = e.start === c.key, endDay = lastDay(e) === c.key;
                        return <button type="button" key={e.id} className={`pill${isRange(e) ? ' range' : ''}${startDay ? ' s' : ''}${endDay ? ' e' : ''}${sel?.id === e.id ? ' sel' : ''}`} style={{ '--c': cat.color }}
                          onClick={() => setSel(e)} title={`${e.title} · ${fmtRange(e)}`}><span>{startDay || c.day === 1 || parse(c.key).getDay() === 0 ? e.title : ' '}</span></button>;
                      })}
                      {c.events.length > 3 && <span className="more" title={c.events.slice(3).map((e) => e.title).join(', ')}>+{c.events.length - 3} more</span>}
                    </div>
                  ))}
                </div>
              </div>
              <aside className="ac-side">
                <Detail e={sel} onClose={() => setSel(null)} />
                <div className="ac-list">
                  <h3>In {parse(`${monthKey}-01`).toLocaleDateString('en-US', { month: 'long' })}</h3>
                  {monthList.length ? monthList.map((e) => { const c = catOf(e.category); return (
                    <button type="button" key={e.id} className={`row${sel?.id === e.id ? ' sel' : ''}${isPast(e, today) ? ' past' : ''}`} style={{ '--c': c.color }} onClick={() => setSel(e)}>
                      <span className="dot" /><span className="t">{e.title}</span><span className="d">{fmtRange(e).replace(/, \d{4}/g, '')}</span>
                    </button>); }) : <p className="muted">Nothing on the calendar this month.</p>}
                </div>
              </aside>
            </div>
          )}

          {view === 'timeline' && (
            <div className="ac-timeline">
              {byMonth(shown).length === 0 && <p className="empty">No dates match. Try another search or turn more categories on.</p>}
              {byMonth(shown).map((g) => (
                <section key={g.key} aria-label={g.label}>
                  <h2 className="month">{g.label}</h2>
                  {g.events.map((e, i) => {
                    const c = catOf(e.category), d = parse(e.start), prev = g.events[i - 1];
                    const showToday = today >= (prev ? lastDay(prev) : '0000') && today < e.start && today.slice(0, 7) === g.key;
                    return (
                      <div key={e.id}>
                        {showToday && <div className="today-line"><span>Today · {parse(today).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span></div>}
                        <article className={`item${isPast(e, today) ? ' past' : ''}${sel?.id === e.id ? ' sel' : ''}`} style={{ '--c': c.color }} onClick={() => setSel(e)}>
                          <div className="date" aria-hidden="true"><span>{d.toLocaleString('en-US', { month: 'short' })}</span><b>{d.getDate()}</b>{isRange(e) && <small>to {parse(lastDay(e)).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</small>}</div>
                          <div className="body">
                            <div className="top"><Chip cat={c} /><span className="rel">{relative(e, today)}</span></div>
                            <h3>{e.slug ? <Link to={`/news/${e.slug}`}>{e.title}</Link> : e.title}</h3>
                            <p className="when">{fmtRange(e)}</p>
                            {e.description && <p>{e.description}</p>}
                          </div>
                        </article>
                      </div>
                    );
                  })}
                </section>
              ))}
            </div>
          )}

          <p className="ac-foot">Add every date to Google, Apple or Outlook Calendar with <a href={USE_MOCK ? '#' : ACADEMIC_ICS_URL}>the .ics file</a>. New events published by CIS appear here on their date.</p>
        </div>
      )}
    </>
  );
}
