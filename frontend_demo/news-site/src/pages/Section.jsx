import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EventList, PostCard } from '../components/Cards';
import { SECTIONS, SECTION_INFO, getEvents, getPosts } from '../api';

export default function Section() {
  const { section } = useParams();
  const meta = SECTIONS.find((s) => s.slug === section) || SECTIONS[0];
  const [posts, setPosts] = useState(null);
  const [events, setEvents] = useState([]);
  const [clubFilter, setClubFilter] = useState('');
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('new');

  useEffect(() => {
    setPosts(null); setQ('');
    getPosts().then(async (all) => {
      setPosts(meta.slug === 'news' ? all : all.filter((p) => p.section === meta.slug));
      setEvents(await getEvents(all));
    }).catch((e) => { setError(e.message); setPosts([]); });
  }, [meta.slug]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = (posts || []).filter((p) => !term || `${p.headline} ${p.summary} ${p.contentType}`.toLowerCase().includes(term));
    return [...list].sort((a, b) => (sort === 'new' ? b.publishedOn.localeCompare(a.publishedOn) : a.publishedOn.localeCompare(b.publishedOn)));
  }, [posts, q, sort]);

  return (
    <>
      <div className="article-top"><div className="wrap" style={{ paddingBottom: 28 }}>
        <p className="crumb"><Link to="/">CIS News</Link> / {meta.label}</p>
        <span className="eyebrow">Gannon CIS News</span>
        <h1 className="title-2" style={{ marginTop: 8 }}>{meta.slug === 'news' ? <>All <em>News</em></> : <><em>{meta.label}</em></>}</h1>
        <p className="dek" style={{ marginBottom: 20 }}>{SECTION_INFO[meta.slug]}</p>
        <nav className="pills" aria-label="Sections">
          {SECTIONS.map((s) => <Link key={s.slug} to={`/${s.slug}`} className={s.slug === meta.slug ? 'on' : ''} aria-current={s.slug === meta.slug ? 'page' : undefined}>{s.slug === 'news' ? 'All' : s.label}</Link>)}
        </nav>
      </div></div>
      <section className="section"><div className="wrap">
        {error && <p className="empty">{error}</p>}
        {meta.slug === 'events' && <div className="events-box"><h2 className="title-2">Upcoming <em>Events</em></h2>{[...new Set(events.filter((e) => e.clubName).map((e) => e.clubName))].length > 0 && (
          <label className="club-filter">Show events from <select value={clubFilter} onChange={(e) => setClubFilter(e.target.value)}>
            <option value="">all clubs and departments</option>
            {[...new Set(events.filter((e) => e.clubName).map((e) => e.clubName))].sort().map((n) => <option key={n} value={n}>{n}</option>)}
          </select></label>
        )}<EventList events={clubFilter ? events.filter((e) => e.clubName === clubFilter) : events} /></div>}
        <div className="toolbar">
          <label className="search"><span className="sr-date">Search stories</span><input type="search" placeholder="Search stories" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <label className="sort"><span>Sort</span>
            <select value={sort} onChange={(e) => setSort(e.target.value)}><option value="new">Newest first</option><option value="old">Oldest first</option></select>
          </label>
          <span className="count" aria-live="polite">{posts === null ? '' : `${shown.length} ${shown.length === 1 ? 'story' : 'stories'}`}</span>
        </div>
        {posts === null ? <p>Loading…</p> : shown.length ? <div className="cards">{shown.map((p) => <PostCard key={p.slug} post={p} />)}</div> : <p className="empty">{q ? `No stories match “${q}”.` : `No ${meta.label.toLowerCase()} stories yet.`}</p>}
      </div></section>
    </>
  );
}
