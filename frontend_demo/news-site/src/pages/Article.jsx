import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Graphic from '../components/Graphic';
import { SECTIONS, fmtDate, getPost } from '../api';

const linkify = (text) => {
  const m = text.match(/(https?:\/\/\S+|doi\.org\/\S+)/);
  if (!m) return text;
  const url = m[0].startsWith('http') ? m[0] : `https://${m[0]}`;
  return <>{text.slice(0, m.index)}<a href={url} target="_blank" rel="noreferrer">{m[0]}</a>{text.slice(m.index + m[0].length)}</>;
};

export default function Article() {
  const { slug } = useParams();
  const [post, setPost] = useState(undefined);
  const [error, setError] = useState('');

  useEffect(() => { getPost(slug).then(setPost).catch((e) => setError(e.message)); window.scrollTo({ top: 0 }); }, [slug]);

  if (error) return <div className="wrap section"><p className="empty">{error}</p></div>;
  if (post === undefined) return <div className="wrap section"><p>Loading…</p></div>;
  if (post === null) return <div className="wrap section"><h1 className="title-2">Story not found</h1><p style={{ marginTop: 12 }}><Link className="link-more" to="/">Back to CIS News</Link></p></div>;

  const section = SECTIONS.find((s) => s.slug === post.section);
  return (
    <article>
      <div className="article-top"><div className="wrap">
        <p className="crumb"><Link to="/">CIS News</Link> / <Link to={`/${section.slug}`}>{section.label}</Link></p>
        <span className="eyebrow">{post.contentType}</span>
        <h1>{post.headline}</h1>
        <p className="dek">{post.summary}</p>
        <div className="article-figure"><Graphic post={post} /></div>
      </div></div>
      <div className="wrap"><div className="article-body">
        <p className="byline">Published {fmtDate(post.publishedOn)} · Gannon University Computer and Information Science</p>
        {post.body.split(/\n\n+/).map((para, i) => <p key={i}>{para}</p>)}
        <p><strong>{linkify(post.cta)}</strong></p>
      </div></div>
    </article>
  );
}
