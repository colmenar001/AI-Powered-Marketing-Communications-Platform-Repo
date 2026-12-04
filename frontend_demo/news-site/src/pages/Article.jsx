import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Graphic from '../components/Graphic';
import { PostCard } from '../components/Cards';
import { SECTIONS, fmtDate, getPost, getPosts, readMins } from '../api';

const linkify = (text) => {
  const m = text.match(/(https?:\/\/\S+|doi\.org\/\S+)/);
  if (!m) return text;
  const url = m[0].startsWith('http') ? m[0] : `https://${m[0]}`;
  return <>{text.slice(0, m.index)}<a href={url} target="_blank" rel="noreferrer">{m[0]}</a>{text.slice(m.index + m[0].length)}</>;
};

export default function Article() {
  const { slug } = useParams();
  const [post, setPost] = useState(undefined);
  const [all, setAll] = useState([]);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setPost(undefined); setCopied(false);
    getPost(slug).then(setPost).catch((e) => setError(e.message));
    getPosts().then(setAll).catch(() => {});
    window.scrollTo({ top: 0 });
  }, [slug]);

  if (error) return <div className="wrap section"><p className="empty">{error}</p></div>;
  if (post === undefined) return <div className="wrap section"><p>Loading…</p></div>;
  if (post === null) return <div className="wrap section"><h1 className="title-2">Story not found</h1><p style={{ marginTop: 12 }}><Link className="link-more" to="/">Back to CIS News</Link></p></div>;

  const section = SECTIONS.find((s) => s.slug === post.section) || SECTIONS[0];
  const url = typeof window !== 'undefined' ? window.location.href : '';
  const idx = all.findIndex((p) => p.slug === post.slug);
  const newer = idx > 0 ? all[idx - 1] : null, older = idx >= 0 && idx < all.length - 1 ? all[idx + 1] : null;
  const related = all.filter((p) => p.slug !== post.slug).sort((a, b) => (b.section === post.section) - (a.section === post.section)).slice(0, 3);
  const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { window.prompt('Copy this link', url); } };
  const facts = [
    ['Published', fmtDate(post.publishedOn)], ['Type', post.contentType], ['Section', section.label],
    ['Reading time', `${readMins(post)} min`], ...(post.department ? [['Department', post.department]] : []),
    ...(post.eventDate ? [['Event date', fmtDate(post.eventDate)]] : []), ...(post.eventPlace ? [['Where', post.eventPlace]] : []),
  ];

  return (
    <article>
      <div className="article-top"><div className="wrap">
        <p className="crumb"><Link to="/">CIS News</Link> / <Link to={`/${section.slug}`}>{section.label}</Link></p>
        <span className="chip">{post.contentType}</span>
        <h1>{post.headline}</h1>
        <p className="dek">{post.summary}</p>
        <p className="byline-top">{fmtDate(post.publishedOn)} · {readMins(post)} min read · Gannon CIS</p>
        <div className="article-figure"><Graphic post={post} /></div>
      </div></div>
      <div className="wrap article-layout">
        <div className="article-body">
          {post.body.split(/\n\n+/).map((para, i) => <p key={i} className={i === 0 ? 'lead' : undefined}>{para}</p>)}
          {post.cta && <p className="cta-box"><strong>{linkify(post.cta)}</strong></p>}
          <div className="share" aria-label="Share this story">
            <span>Share</span>
            <button type="button" className="btn small" onClick={copy}>{copied ? 'Link copied' : 'Copy link'}</button>
            <a className="btn small" href={`mailto:?subject=${encodeURIComponent(post.headline)}&body=${encodeURIComponent(url)}`}>Email</a>
            <a className="btn small" href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer">LinkedIn</a>
          </div>
        </div>
        <aside className="facts" aria-label="Story details">
          <h2>Key facts</h2>
          <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <p className="verified">Fact-checked against the source document and approved by the department.</p>
        </aside>
      </div>
      {(newer || older) && (
        <nav className="wrap prevnext" aria-label="More stories">
          {older ? <Link to={`/news/${older.slug}`}><small>← Older</small><span>{older.headline}</span></Link> : <span />}
          {newer ? <Link to={`/news/${newer.slug}`} className="r"><small>Newer →</small><span>{newer.headline}</span></Link> : <span />}
        </nav>
      )}
      {related.length > 0 && (
        <section className="section band"><div className="wrap">
          <div className="section-head"><h2 className="title-2">More from <em>CIS</em></h2><Link className="link-more" to="/news">All news →</Link></div>
          <div className="cards">{related.map((p) => <PostCard key={p.slug} post={p} />)}</div>
        </div></section>
      )}
    </article>
  );
}
