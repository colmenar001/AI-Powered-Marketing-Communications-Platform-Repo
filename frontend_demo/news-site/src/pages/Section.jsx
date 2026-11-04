import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { EventList, PostCard } from '../components/Cards';
import { SECTIONS, getEvents, getPosts } from '../api';

export default function Section() {
  const { section } = useParams();
  const meta = SECTIONS.find((s) => s.slug === section) || SECTIONS[0];
  const [posts, setPosts] = useState(null);
  const [events, setEvents] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    setPosts(null);
    getPosts().then(async (all) => {
      setPosts(meta.slug === 'news' ? all : all.filter((p) => p.section === meta.slug));
      setEvents(await getEvents(all));
    }).catch((e) => { setError(e.message); setPosts([]); });
  }, [meta.slug]);

  return (
    <>
      <div className="article-top"><div className="wrap" style={{ paddingBottom: 32 }}>
        <span className="eyebrow">Gannon CIS News</span>
        <h1 className="title-2" style={{ marginTop: 8 }}>{meta.slug === 'news' ? <>All <em>News</em></> : <><em>{meta.label}</em></>}</h1>
      </div></div>
      <section className="section"><div className="wrap">
        {error && <p className="empty">{error}</p>}
        {meta.slug === 'events' && <div style={{ maxWidth: 640, marginBottom: 40 }}><EventList events={events} /></div>}
        {posts === null ? <p>Loading…</p> : posts.length ? <div className="cards">{posts.map((p) => <PostCard key={p.slug} post={p} />)}</div> : <p className="empty">No {meta.label.toLowerCase()} stories yet.</p>}
      </div></section>
    </>
  );
}
