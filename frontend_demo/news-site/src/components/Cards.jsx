import { Link } from 'react-router-dom';
import Graphic from './Graphic';
import { fmtDate } from '../api';

export function PostCard({ post }) {
  return (
    <Link className="card" to={`/news/${post.slug}`}>
      <Graphic post={post} />
      <span className="eyebrow">{post.contentType}</span>
      <h3>{post.headline}</h3>
      <p>{post.summary}</p>
      <span className="meta">{fmtDate(post.publishedOn)}</span>
    </Link>
  );
}

export function EventList({ events }) {
  if (!events.length) return <p className="empty">No upcoming events right now.</p>;
  return (
    <div className="events">
      {events.map((e) => {
        const d = new Date(`${e.date}T12:00:00`);
        return (
          <div className="event" key={e.id}>
            <div className="date" aria-hidden="true"><span>{d.toLocaleString('en-US', { month: 'short' })}</span><b>{d.getDate()}</b></div>
            <div>
              <h3>{e.slug ? <Link to={`/news/${e.slug}`}>{e.title}</Link> : e.title}</h3>
              <p><span className="sr-date">{d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })} · </span>{e.detail}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
