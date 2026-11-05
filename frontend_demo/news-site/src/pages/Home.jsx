import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Graphic from '../components/Graphic';
import { EventList, PostCard } from '../components/Cards';
import { getEvents, getPosts } from '../api';

export default function Home() {
  const [posts, setPosts] = useState(null);
  const [events, setEvents] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    getPosts().then(async (p) => { setPosts(p); setEvents(await getEvents(p)); }).catch((e) => { setError(e.message); setPosts([]); });
  }, []);

  const lead = posts?.find((p) => p.section === 'research') || posts?.[0];
  const rest = (posts || []).filter((p) => p !== lead).slice(0, 4);

  return (
    <>
      {lead ? (
        <section className="hero" aria-labelledby="lead-title">
          <div className="copy">
            <span className="eyebrow">{lead.section === 'research' ? 'Research Spotlight' : lead.contentType}</span>
            <h1 id="lead-title">{lead.headline}</h1>
            <p>{lead.summary}</p>
            <div><Link className="btn gold" to={`/news/${lead.slug}`}>Read the story</Link></div>
          </div>
          <div className="art">
            <span className="outline" aria-hidden="true">This is CIS.</span>
            <Graphic post={lead} />
          </div>
        </section>
      ) : (
        <section className="hero"><div className="copy"><span className="eyebrow">Gannon CIS News</span><h1>{posts === null ? 'Loading the latest stories' : 'No stories published yet'}</h1>{error && <p>{error}</p>}</div><div className="art" /></section>
      )}

      <section className="section">
        <div className="wrap grid-home">
          <div>
            <div className="section-head">
              <h2 className="title-2">Latest <em>News</em></h2>
              <Link className="link-more" to="/news">All news</Link>
            </div>
            {rest.length ? <div className="cards">{rest.map((p) => <PostCard key={p.slug} post={p} />)}</div> : <p className="empty">More stories appear here as the department approves them.</p>}
          </div>
          <aside aria-labelledby="events-title">
            <div className="section-head"><h2 id="events-title" className="title-2">Upcoming <em>Events</em></h2></div>
            <EventList events={events} />
          </aside>
        </div>
      </section>

      <section className="section band">
        <div className="wrap split">
          <div className="frame">{lead && <Graphic post={{ ...lead, template: 6, headline: 'Your work belongs here' }} />}</div>
          <div>
            <h2 className="title-2">Share your CIS <em>Story</em></h2>
            <p>CIS faculty and staff submit research, events, courses and student achievements through CIS Content Studio. Every story is fact-checked and approved before it appears here.</p>
            <a className="btn" href={import.meta.env.VITE_STUDIO_URL || 'http://localhost:5173'}>Open CIS Content Studio</a>
          </div>
        </div>
      </section>
    </>
  );
}
