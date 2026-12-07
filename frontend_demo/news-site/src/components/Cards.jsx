import { Link } from 'react-router-dom';
import Graphic from './Graphic';
import { fmtDate, readMins } from '../api';

export function PostCard({ post, featured = false }) {
  return (
    <Link className={`card${featured ? ' featured' : ''}`} to={`/news/${post.slug}`}>
      <div className="thumb"><Graphic post={post} /></div>
      <div className="card-body">
        <span className="chip">{post.contentType}</span>
        <h3>{post.headline}</h3>
        <p>{post.summary}</p>
        <span className="meta"><time dateTime={post.publishedOn}>{fmtDate(post.publishedOn)}</time> · {readMins(post)} min read</span>
        <span className="readmore">Read story →</span>
      </div>
    </Link>
  );
}

export function EventList({ events }) {
  if (!events.length) return <p className="empty">No upcoming events right now. Check back soon.</p>;
  return (
    <div className="events">
      {events.map((e) => {
        const d = new Date(`${e.date}T12:00:00`);
        return (
          <div className="event" key={e.id}>
            <div className="date" aria-hidden="true"><span>{d.toLocaleString('en-US', { month: 'short' })}</span><b>{d.getDate()}</b></div>
            <div>
              <h3>{e.slug ? <Link to={`/news/${e.slug}`}>{e.title}</Link> : e.title}</h3>
              {e.clubName && <Link className="club-tag" to={`/clubs?club=${e.clubId}`}>{e.clubName}</Link>}
              <p><span className="sr-date">{d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })} · </span>{e.detail}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
