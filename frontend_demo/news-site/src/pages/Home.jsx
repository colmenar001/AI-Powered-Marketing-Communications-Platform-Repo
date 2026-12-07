import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Graphic from '../components/Graphic';
import { EventList, PostCard } from '../components/Cards';
import { SECTIONS, SECTION_INFO, fmtDate, getAcademicCalendar, getClubs, getEvents, getPosts, readMins } from '../api';
import { catOf, fmtRange, keyDates, relative } from '../academic';

export default function Home() {
  const [posts, setPosts] = useState(null);
  const [events, setEvents] = useState([]);
  const [error, setError] = useState('');
  const [academic, setAcademic] = useState([]);
  const [clubs, setClubs] = useState([]);
  const [feedNote, setFeedNote] = useState('');
  // A browser shows a feed as raw code (Safari refuses it), so the card copies the address instead of opening it.
  const copyFeed = () => {
    const url = `${import.meta.env.VITE_API_URL || 'http://localhost:8080'}/api/public/rss.xml`;
    const failed = () => setFeedNote(`Copy this address: ${url}`);
    if (!navigator.clipboard) { failed(); return; }
    navigator.clipboard.writeText(url).then(() => setFeedNote('Feed link copied ✓'), failed);
  };

  useEffect(() => {
    getAcademicCalendar().then(setAcademic).catch(() => {});
    getClubs().then(setClubs).catch(() => {});
    getPosts().then(async (p) => { setPosts(p); setEvents(await getEvents(p)); }).catch((e) => { setError(e.message); setPosts([]); });
  }, []);

  const lead = posts?.find((p) => p.section === 'research') || posts?.[0];
  const others = (posts || []).filter((p) => p !== lead);
  const featured = others.slice(0, 2);
  const latest = (posts || []).filter((p) => !featured.includes(p)).slice(0, 6);   // every story gets a card, so each one can be opened

  return (
    <>
      {lead ? (
        <section className="hero" aria-labelledby="lead-title">
          <div className="copy">
            <span className="eyebrow">{lead.section === 'research' ? 'Research Spotlight' : lead.contentType}</span>
            <h1 id="lead-title"><Link to={`/news/${lead.slug}`} className="plain">{lead.headline}</Link></h1>
            <p>{lead.summary}</p>
            <p className="hero-meta">{fmtDate(lead.publishedOn)} · {readMins(lead)} min read</p>
            <div className="hero-actions">
              <Link className="btn gold" to={`/news/${lead.slug}`}>Read the story</Link>
              <Link className="btn ghost" to="/news">Browse all news</Link>
            </div>
          </div>
          <div className="art">
            <span className="outline" aria-hidden="true">This is CIS.</span>
            <Link to={`/news/${lead.slug}`} className="art-link" aria-label={`Read: ${lead.headline}`}><Graphic post={lead} /></Link>
          </div>
        </section>
      ) : (
        <section className="hero"><div className="copy"><span className="eyebrow">Gannon CIS News</span><h1>{posts === null ? 'Loading the latest stories' : 'No stories published yet'}</h1>{error && <p>{error}</p>}</div><div className="art" /></section>
      )}

      {featured.length > 0 && (
        <section className="section">
          <div className="wrap">
            <div className="section-head"><h2 className="title-2">Top <em>Stories</em></h2><Link className="link-more" to="/news">All news →</Link></div>
            <div className="featured-grid">{featured.map((p) => <PostCard key={p.slug} post={p} featured />)}</div>
          </div>
        </section>
      )}

      <section className="section topics" aria-labelledby="topics-title">
        <div className="wrap">
          <div className="section-head"><h2 id="topics-title" className="title-2">Browse by <em>Topic</em></h2></div>
          <div className="topic-grid">
            {SECTIONS.map((s) => (
              <Link key={s.slug} to={`/${s.slug}`} className="topic">
                <h3>{s.label}</h3>
                <p>{SECTION_INFO[s.slug]}</p>
                <span className="link-more">Explore →</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap grid-home">
          <div>
            <div className="section-head"><h2 className="title-2">Latest <em>News</em></h2><Link className="link-more" to="/news">All news →</Link></div>
            {latest.length ? <div className="cards">{latest.map((p) => <PostCard key={p.slug} post={p} />)}</div> : <p className="empty">No stories yet. They appear here as soon as the department approves them.</p>}
          </div>
          <aside aria-labelledby="events-title">
            <div className="section-head"><h2 id="events-title" className="title-2">Upcoming <em>Events</em></h2></div>
            <EventList events={events} />
            <Link className="link-more" to="/events" style={{ display: 'inline-block', marginTop: 18 }}>All events →</Link>
            {clubs.length > 0 && (
              <div className="key-mini club-mini">
                <h3>Find your club</h3>
                <p>{clubs.length} student clubs, from coding to robotics. See when they meet and what they have coming up.</p>
                <Link className="link-more" to="/clubs">Browse all clubs →</Link>
              </div>
            )}
            {keyDates(academic, undefined, 3).length > 0 && (
              <div className="key-mini">
                <h3>Key academic dates</h3>
                {keyDates(academic, undefined, 3).map((e) => (
                  <Link key={e.id} to="/academic-calendar" className="km" style={{ '--c': catOf(e.category).color }}>
                    <i /><span><b>{e.title}</b><small>{fmtRange(e)} · {relative(e)}</small></span>
                  </Link>
                ))}
                <Link className="link-more" to="/academic-calendar">Full academic calendar →</Link>
              </div>
            )}
          </aside>
        </div>
      </section>

      <section className="section band" aria-labelledby="help-title">
        <div className="wrap">
          <div className="section-head"><h2 id="help-title" className="title-2">For <em>Students</em></h2></div>
          <div className="help-grid">
            <button type="button" className="help" onClick={() => window.dispatchEvent(new Event('open-advisor'))}><h3>Ask the Advisor</h3><p>Questions about courses, prerequisites, schedules or aid. Answers come only from the department's own knowledge base.</p><span className="link-more">Start a chat →</span></button>
            <Link to="/knowledge-base" className="help"><h3>Knowledge Base</h3><p>Read the same official entries the advisor uses: degree requirements, admissions, financial aid and more.</p><span className="link-more">Browse entries →</span></Link>
            <button type="button" className="help" onClick={copyFeed}><h3>Follow by RSS</h3><p>Copy the feed address into a reader such as Feedly to get each new CIS story.</p><span className="link-more" aria-live="polite">{feedNote || 'Copy feed link →'}</span></button>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap faculty-share">
          <h2 className="title-2">For CIS faculty and <em>staff</em></h2>
          <p>CIS faculty and staff can turn research, events, courses and student achievements into stories for this site. Every story is fact-checked against the source and approved by the department before it appears here.</p>
          <ul className="steps"><li>Upload a paper or flyer</li><li>Confirm the facts</li><li>Approver reviews</li><li>Story goes live</li></ul>
          <a className="btn" href={import.meta.env.VITE_STUDIO_URL || 'http://localhost:5173'}>Faculty sign-in</a>
          <p className="muted">Students with news to share? Tell your advisor or a CIS faculty member.</p>
        </div>
      </section>
    </>
  );
}
