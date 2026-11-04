import { Link } from 'react-router-dom';
import { SECTIONS } from '../api';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="cols">
          <div>
            <h2>Gannon CIS News</h2>
            <p>Computer and Information Science Department<br />Gannon University · Erie, Pennsylvania</p>
          </div>
          <div>
            <h2>Sections</h2>
            <ul>{SECTIONS.map((s) => <li key={s.slug}><Link to={`/${s.slug}`}>{s.label}</Link></li>)}</ul>
          </div>
          <div>
            <h2>Gannon University</h2>
            <ul>
              <li><a href="https://www.gannon.edu/" target="_blank" rel="noreferrer">gannon.edu</a></li>
              <li><a href="https://www.gannon.edu/" target="_blank" rel="noreferrer">Apply · Visit · Give</a></li>
            </ul>
          </div>
        </div>
        <p className="legal">Published by the Gannon University CIS Department. Every story is approved by the department before it appears here.</p>
      </div>
    </footer>
  );
}
