import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { SECTIONS } from '../api';

// Official Gannon logo: save it as src/assets/gannon-logo.png to use a local copy;
// otherwise it loads from gannon.edu, and falls back to the name in text.
const local = Object.values(import.meta.glob('../assets/gannon-logo.{svg,png}', { eager: true, import: 'default' }))[0];
const REMOTE = 'https://www.gannon.edu/media/gannon-university/site-assets/images/GU-logo.png';

export default function Header() {
  const [open, setOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const { pathname } = useLocation();
  // "News" stays highlighted on every story section and on a story itself.
  const inNews = SECTIONS.some((s) => pathname === `/${s.slug}` || pathname.startsWith(`/${s.slug}/`));
  const newsClass = inNews ? 'active' : undefined;
  return (
    <header className="site-header">
      <a className="skip" href="#main">Skip to content</a>
      <div className="wrap">
        <Link to="/" className="brand" aria-label="Gannon CIS News home">
          {logoFailed
            ? <span className="wordmark">Gannon University</span>
            : <img src={local || REMOTE} alt="Gannon University" onError={() => setLogoFailed(true)} />}
          <span className="unit"><b>CIS News</b><span>Computer &amp; Information Science</span></span>
        </Link>
        <nav className="nav" aria-label="Sections">
          <NavLink to="/news" className={newsClass}>News</NavLink>
          <NavLink to="/clubs">Clubs</NavLink>
          <NavLink to="/academic-calendar">Calendar</NavLink>
          <NavLink to="/knowledge-base">Knowledge Base</NavLink>
        </nav>
        <button className="menu-btn" type="button" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen(!open)}>
          <span aria-hidden="true" />Menu
        </button>
      </div>
      {open && (
        <nav id="mobile-nav" className="mobile-nav" aria-label="Sections">
          <NavLink to="/news" className={newsClass} onClick={() => setOpen(false)}>News</NavLink>
          <NavLink to="/clubs" onClick={() => setOpen(false)}>Clubs</NavLink>
          <NavLink to="/academic-calendar" onClick={() => setOpen(false)}>Academic Calendar</NavLink>
          <NavLink to="/knowledge-base" onClick={() => setOpen(false)}>Knowledge Base</NavLink>
        </nav>
      )}
    </header>
  );
}
