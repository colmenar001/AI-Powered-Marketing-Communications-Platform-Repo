// The same Gannon Marketing template the dashboard uses (Website header, 1200 x 630).
const TEMPLATES = ['Research Spotlight', 'Event Announcement', 'Achievement', 'New Course', 'Lab Opening', 'Guest Speaker', 'Student Project', 'Deadline Reminder', 'Quote Card', 'Photo Feature'];

export default function Graphic({ post }) {
  return (
    <div className="graphic" role="img" aria-label={post.altText || post.headline}>
      <span className="k">{post.templateName || TEMPLATES[post.template ?? 0]}</span>
      <span className="h">{post.graphicHeadline || post.headline}</span>
      <span className="p" />
      <span className="b">Gannon University · Computer and Information Science</span>
    </div>
  );
}
