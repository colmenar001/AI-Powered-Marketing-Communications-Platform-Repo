# Gannon CIS News: public website

Hand-coded React + Vite site (no UI library) that matches gannon.edu and the CIS Content Studio dashboard.
It reads only approved, published posts from the backend's read-only API. No sign-in.

```bash
cd news-site
npm install
cp .env.example .env   # VITE_USE_MOCK=false reads from http://localhost:8080
npm run dev            # http://localhost:5174
```

Set `VITE_USE_MOCK=true` to show sample stories without the backend.

- Pages: Home (Research Spotlight, Latest News, Upcoming Events), News, Events, Research, Student Projects, and article pages.
- Data: `src/api.js` calls `GET /api/public/news` and `GET /api/public/news/{slug}`. Events come from published posts with a "When" fact.
- Look: `src/styles.css` has the color and font tokens (maroon `#97002E`, gold `#FBAF3F`, Roboto Condensed for Univers 67).
- Logo: loads from gannon.edu; save `GU-logo.png` as `src/assets/gannon-logo.png` to use a local copy.
