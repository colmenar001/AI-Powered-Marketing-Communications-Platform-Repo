import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { fmtDate, getClubs, getEvents, getPosts } from '../api';
import { EventList } from '../components/Cards';

export const CATS = {
  tech: { label: 'Tech', color: '#97002E' }, academic: { label: 'Academic', color: '#1F3A5F' }, arts: { label: 'Arts', color: '#3B2A5E' },
  sports: { label: 'Sports', color: '#2E7D32' }, culture: { label: 'Culture', color: '#B26A00' }, service: { label: 'Service', color: '#00695C' }, other: { label: 'Other', color: '#5F6368' },
};
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export default function Clubs() {
  const [clubs, setClubs] = useState(null);
  const [events, setEvents] = useState([]);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [limit, setLimit] = useState(24);
  const [params, setParams] = useSearchParams();
  const focus = Number(params.get('club')) || null;

  useEffect(() => {
    getClubs().then(setClubs).catch((e) => { setError(e.message); setClubs([]); });
    getPosts().then(async (p) => setEvents(await getEvents(p))).catch(() => {});
  }, []);

  const upcoming = useMemo(() => events.filter((e) => e.date >= today()).sort((a, b) => a.date.localeCompare(b.date)), [events]);
  const clubEvents = upcoming.filter((e) => e.clubId);
  const eventsOf = (c) => upcoming.filter((e) => e.clubId === c.id);
  const all = clubs || [];
  const text = q.trim().toLowerCase();
  const shown = all.filter((c) => (cat === 'all' || c.category === cat)
    && (!text || `${c.name} ${c.description} ${c.meets || ''} ${c.location || ''}`.toLowerCase().includes(text))
    && (!focus || c.id === focus));
  const visible = shown.slice(0, limit);
  const counts = Object.fromEntries(Object.keys(CATS).map((k) => [k, all.filter((c) => c.category === k).length]));
  const focused = focus ? all.find((c) => c.id === focus) : null;

  if (clubs === null) return <div className="wrap section"><p>Loading clubs…</p></div>;
  return (
    <>
      <section className="ac-hero">
        <div className="wrap">
          <span className="eyebrow">Gannon University · Student life</span>
          <h1>Clubs <em>& Events</em></h1>
          <p>Find a club, see when it meets, and never miss what it has coming up. Every event here was approved before it was posted.</p>
        </div>
      </section>
      <div className="wrap cl">
        {error && <p className="empty">{error}</p>}
        {all.some((c) => c.source === 'sample') && <p className="ac-sample" role="note"><b>Sample clubs.</b> These are placeholders, not real clubs. Ask your club leader to share their details with the department.</p>}
        {all.length > 0 && !all.some((c) => c.source === 'sample') && <p className="ac-sample ac-official" role="note"><b>{all.length} student organizations.</b> Listed from <a href="https://engageu.gannon.edu/organizations" target="_blank" rel="noreferrer">Gannon's student organization directory</a>. Open a club's page there to read more or join.</p>}

        {clubEvents.length > 0 && !focus && (
          <section aria-labelledby="ce-title">
            <h2 id="ce-title" className="title-2">Coming up from <em>clubs</em></h2>
            <EventList events={clubEvents.slice(0, 4)} />
            <Link className="link-more" to="/events" style={{ display: 'inline-block', marginTop: 12 }}>All events →</Link>
          </section>
        )}

        <section aria-labelledby="dir-title">
          <h2 id="dir-title" className="title-2">Club <em>directory</em></h2>
          <div className="ac-tools">
            <div className="ac-cats" role="group" aria-label="Club category">
              <button type="button" aria-pressed={cat === 'all'} className={cat === 'all' ? 'on' : ''} style={{ '--c': '#97002E' }} onClick={() => { setCat('all'); setLimit(24); }}><i />All<small>{all.length}</small></button>
              {Object.entries(CATS).filter(([k]) => counts[k] > 0).map(([k, v]) => (
                <button key={k} type="button" aria-pressed={cat === k} className={cat === k ? 'on' : ''} style={{ '--c': v.color }} onClick={() => { setCat(k); setLimit(24); }}><i />{v.label}<small>{counts[k]}</small></button>
              ))}
            </div>
            <label className="search"><span className="sr-date">Search clubs</span><input type="search" placeholder="Search clubs" value={q} onChange={(e) => { setQ(e.target.value); setLimit(24); }} /></label>
          </div>
          {focused && <p className="cl-focus">Showing {focused.name}. <button type="button" onClick={() => setParams({})}>Show all clubs</button></p>}

          {all.length === 0 && !error && <p className="empty">No clubs have been added yet.</p>}
          {all.length > 0 && shown.length === 0 && <p className="empty">No clubs match. Try another word or category.</p>}
          <div className="cl-grid">
            {visible.map((c) => {
              const cc = CATS[c.category] || CATS.other, ev = eventsOf(c);
              return (
                <article key={c.id} className="cl-card" style={{ '--c': cc.color }} id={`club-${c.id}`}>
                  <span className="ac-chip">{cc.label}</span>
                  <h3>{c.name}</h3>
                  <p>{c.description}</p>
                  <dl>
                    {c.meets && <><dt>Meets</dt><dd>{c.meets}</dd></>}
                    {c.location && <><dt>Where</dt><dd>{c.location}</dd></>}
                    {c.contactEmail && <><dt>Contact</dt><dd><a href={`mailto:${c.contactEmail}`}>{c.contactEmail}</a></dd></>}
                  </dl>
                  <div className="cl-next">
                    {ev.length === 0 ? <span className="none">No events posted yet</span> : (
                      <>
                        <b>Next event</b>
                        {ev.slice(0, 2).map((e) => <span key={e.id}>{e.slug ? <Link to={`/news/${e.slug}`}>{e.title}</Link> : e.title} · {fmtDate(e.date)}</span>)}
                      </>
                    )}
                  </div>
                  {c.website && <a className="link-more" href={c.website} target="_blank" rel="noreferrer">More about this club →</a>}
                </article>
              );
            })}
          </div>
          {shown.length > visible.length && <p className="cl-more"><button type="button" className="btn ghost" onClick={() => setLimit((n) => n + 24)}>Show more clubs ({shown.length - visible.length} left)</button></p>}
        </section>

        <p className="ac-foot">Run a club? Ask a CIS faculty member to post your event through the Content Studio and pick your club, and it will show up here and on the events list.</p>
      </div>
    </>
  );
}
