# CIS Content Studio: dashboard

React + Vite + Material UI front end for the CIS 457 feasibility demo (website news channel).
Branding follows the Gannon University Social Media Toolkit: maroon `#98002E`, condensed headings, Arial body.

## Run it

```bash
cd dashboard
npm install
cp .env.example .env     # VITE_USE_MOCK=true to start
npm run dev              # http://localhost:5173
```

Demo sign-in while mock mode is on: `faculty@gannon.edu` or `approver@gannon.edu`, any password, any 6-digit code.

## The screens (Final System Design, Section 8)

Faculty: Home (paper suggestion + my requests) → 1 Channels → 2 Guided questions → 3 Template editor → 4 Upload and confirm key facts → 5 Creating posts → 6 Review (sentence-by-sentence fact check, automatic checks, System Trace) → 7 **Publish to CIS News**.
No Approver step on the Website channel: a draft that passes the fact-check publishes as soon as the faculty member clicks "Publish to CIS News" (SHA-256 fingerprint stored). The Review queue is hidden; the approve/send-back endpoints still exist but the dashboard doesn't call them.
Website is the live channel for the feasibility demo; Instagram, LinkedIn & X and Handshake show as "Coming next".

## Connect to the Spring Boot backend

Set `VITE_USE_MOCK=false` in `.env` and restart. Every call lives in `src/api/index.js`:

| Screen | Call |
| --- | --- |
| Sign in | `POST /api/auth/login`, `POST /api/auth/verify-2fa` |
| Home | `GET /api/requests`, `GET /api/suggestions` |
| Upload and confirm | `POST /api/requests` (multipart: `meta` JSON + `files`) → returns request with `files`, `privacy`, `facts`, `trace` |
| Creating posts | `POST /api/requests/{id}/generate` with confirmed `facts` → returns `article`, `sentences`, `checks`, `blocked`, `trace` |
| Review and publish | `GET /api/requests/{id}`, `PUT /api/requests/{id}/draft`, `POST /api/requests/{id}/submit` → returns the request with `status: Published`, `publishOn`, `fingerprint`, `trace` |
| Not used by the dashboard | `POST /api/requests/{id}/approve`, `/send-back`, `/publish` (left in place) |
| How it works | `GET /actuator/health` |

Shapes the screens expect:
- `article`: `{ headline, summary, body, cta, altText }`
- `sentences`: `[{ text, status: supported | unclear | contradicted | none, source, fix? }]`
- `checks`: `[{ level: ok | warn | block, label }]`
- `trace`: `[{ step, tech, ms, detail }]`
- `status`: `Draft`, `Needs review`, `In review`, `Sent back`, `Approved`, `Scheduled`, `Published`

`src/api/mock.js` is the reference: it returns exactly these shapes. The backend must allow CORS from `http://localhost:5173`; the dashboard sends the login token as `Authorization: Bearer <token>`.

## Gannon logo

The header loads the official logo from gannon.edu (`GU-logo.png`). To avoid depending on that site, save that file into `src/assets/` as `gannon-logo.png`; the app uses the local copy automatically. If neither loads, the name shows as text.

## Folder map

```
src/
  api/          client.js (axios), index.js (mock/live switch), mock.js (sample data)
  components/   Layout, BrandMark, TracePanel, FactCheckList, StatusChip, PageHeader
  pages/        Login, MyRequests, NewRequest, RequestDetail, Approvals, TechStack
  theme.js      Gannon colors and fonts
```

`npm run build:preview` makes one self-contained HTML file in `dist-preview/` for sharing a clickable preview.
