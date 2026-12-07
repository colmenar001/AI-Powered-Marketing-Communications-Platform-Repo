import { useState } from 'react';
import { USE_MOCK } from '../api';

const API = import.meta.env.VITE_API_URL || 'http://localhost:8080';

// The picture for a post is the PNG the server draws from the post's template (its own size, layout, colors,
// footer text and the contributor's photo), so any template an Admin adds shows up here with no change to this site.
// Without a server (sample mode) or if the image cannot load, a plain drawing with the post's own words is shown.
// `drawn` forces the plain drawing, for the "your work belongs here" call-out that is not a real post.
export default function Graphic({ post, drawn = false }) {
  const [failed, setFailed] = useState(false);
  if (!drawn && !USE_MOCK && post.slug && !failed) {
    return (
      <img className="graphic graphic-img" src={`${API}/api/public/news/${encodeURIComponent(post.slug)}/graphic.png`}
        alt={post.altText || post.headline} onError={() => setFailed(true)} />
    );
  }
  return (
    <div className="graphic" role="img" aria-label={post.altText || post.headline}>
      <span className="k">{post.templateName || ''}</span>
      <span className="h">{post.graphicHeadline || post.headline}</span>
      <span className="p" />
      <span className="b">Gannon University · Computer and Information Science</span>
    </div>
  );
}
