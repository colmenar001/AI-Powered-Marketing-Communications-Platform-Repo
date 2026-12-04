# CIS Content Studio

**AI-Powered Marketing and Communications Platform for Gannon University departments** (CIS 457 Senior Design).
Team: Phurba Sherpa (backend, AI, integration), Victoria C. (frontends), Jaeven A. (authentication, security config), Sudhansu Pal (redaction, audit, security review).

> This file is the one document for the whole project. It has no passwords, API keys or 2FA secrets, and none should ever be added.
> The course deliverables (requirements, system design, competitive analysis, team charter) are in [`Doc_files/`](Doc_files/).

## Contents

1. [What the project does](#1-what-the-project-does)
2. [Quick start](#2-quick-start)
3. [Demo script](#3-demo-script)
4. [Architecture](#4-architecture)
5. [How it works, step by step](#5-how-it-works-step-by-step)
6. [Features added after the professor's feedback](#6-features-added-after-the-professors-feedback)
7. [Security](#7-security)
8. [Database](#8-database)
9. [API reference](#9-api-reference)
10. [Repository layout](#10-repository-layout)
11. [Testing and proving each feature](#11-testing-and-proving-each-feature)
12. [Optional HTTPS with Caddy](#12-optional-https-with-caddy)
13. [Security scans](#13-security-scans)
14. [Requirements and use cases](#14-requirements-and-use-cases)
15. [Built today vs. planned](#15-built-today-vs-planned)
16. [Troubleshooting](#16-troubleshooting)
17. [Demo day checklist](#17-demo-day-checklist)
18. [Glossary](#18-glossary)

---

## 1. What the project does

A faculty member uploads a source (research paper, talk, project, course, event) as PDF, DOCX, PPTX or TXT.
The system then:

1. **Reads** the file and **removes protected student data** (IDs, emails, phones, SSNs, birth dates, GPAs, grades) *before* anything leaves the server.
2. Has **Claude** find the key facts. The faculty member confirms or corrects them.
3. Has **Claude** write one post **per chosen audience** (up to 3: high school, college, faculty, industry, parents), using only the confirmed facts plus background from the department knowledge base.
4. **Fact-checks every sentence with plain Java (no AI)** against the confirmed facts and the document: green, yellow or red. A red sentence blocks submission.
5. Sends **official** posts to an **Approver** of the same department. Approval stores a SHA-256 fingerprint of the exact text. **Personal** posts (faculty's own accounts) skip approval and end with copy-ready text.
6. **Publishes** approved posts to the public **CIS News** website.

It also provides a **department knowledge base** (course prerequisites, financial aid, degree requirements, faculty policies, HR benefits) with a public student page, and an **AI advisor chatbot** that answers from that knowledge base. Admins manage templates, departments and knowledge base entries.

Two ideas explain most of the design:

1. **The browser never talks to Claude or the database.** Only the Spring Boot server does. The API key lives in the server's `ANTHROPIC_API_KEY` environment variable.
2. **The AI writes, plain Java checks.** A model mistake cannot turn a wrong date green.

| App | What it is | Tech | Port |
| --- | --- | --- | --- |
| Dashboard | Faculty, Approver and Admin interface | React, Vite, Material UI | 5173 |
| News site | Public CIS News site, knowledge base, advisor | React, Vite | 5174 |
| Backend API | Workflow, AI calls, fact check, security | Java 21, Spring Boot 3.3, PostgreSQL 16, Apache PDFBox | 8080 |

---

## 2. Quick start

**Needs:** Java 21 (newer JDKs break the tests), Maven, Node, PostgreSQL 16, and an Anthropic API key.

```bash
brew install openjdk@21 maven postgresql@16
brew services start postgresql@16

# one time: create the database
psql postgres -c "CREATE USER cis_studio WITH PASSWORD 'cis_studio';"
psql postgres -c "CREATE DATABASE cis_studio OWNER cis_studio;"
```

Start three terminals (keep the backend one visible: it prints the `[Claude API]` traffic log):

```bash
# Terminal 1: backend
export JAVA_HOME=$(/usr/libexec/java_home -v 21)
export ANTHROPIC_API_KEY=...          # from console.anthropic.com; never write it in a file
cd backend_demo/backend && mvn spring-boot:run      # wait for "Started StudioApplication"

# Terminal 2: dashboard
cd frontend_demo/dashboard && npm install \
  && printf 'VITE_USE_MOCK=false\nVITE_API_URL=http://localhost:8080\n' > .env && npm run dev

# Terminal 3: news site
cd frontend_demo/news-site && npm install && cp .env.example .env && npm run dev
```

Open <http://localhost:5173> (dashboard) and <http://localhost:5174> (news site). Each frontend also runs alone on sample data with `VITE_USE_MOCK=true`.

**Accounts** (created on first backend start only):

| Account | Role | Can do |
| --- | --- | --- |
| `faculty@gannon.edu` | FACULTY | Create requests, edit, submit, publish own posts |
| `approver@gannon.edu` | APPROVER | Approve or send back posts of their own department |
| `admin@gannon.edu` | ADMIN | Templates, departments, knowledge base |

Passwords are set in `backend_demo/backend/src/main/resources/application.yml` (or by `FACULTY_PASSWORD`, `APPROVER_PASSWORD`, `ADMIN_PASSWORD`). Changing them later does not change an existing account. The first start prints each account's **2FA setup key** in the backend log: add it to an authenticator app ("Enter a setup key", time-based).

**Useful URLs:** `http://localhost:8080/actuator/health` (backend health), `http://localhost:8080/swagger-ui.html` (API docs), `http://localhost:8080/api/public/news` (public API).

---

## 3. Demo script

Use `demo_files/sample-research-paper.pdf` with content type **Research paper** (the paper, author, journal and results are fictional). A document that does not fit the chosen content type makes Claude answer without JSON, and the dashboard shows "Claude could not turn this document into a post."

1. Sign in as faculty (password, then authenticator code).
2. New request, Website, pick audience(s) and destination, answer the questions, choose a template, **Use the sample paper**.
3. Watch the System Trace: PDFBox reads it, the redactor removes the student ID and email, Claude finds the facts. Confirm them.
4. **Create my posts**: full-text search finds the faculty profile, Claude writes the article, the Java fact check colours every sentence.
5. Edit text: change "2026" to "2025" and save. The sentence turns red and Submit locks. Click the one-click fix, then submit.
6. Sign in as approver, open the review queue, Approve (SHA-256 fingerprint saved).
7. Sign in as faculty, **Publish now**, then refresh the news site: the article is live.
8. Show the backend terminal's `[Claude API]` lines (what was sent, already redacted, and what came back), and the advisor chatbot on the news site.

Extra proofs: upload `demo_files/injection-test.pdf` (hidden instructions are ignored) and run `mvn test`.

---

## 4. Architecture

```text
 Dashboard (React) :5173 ──┐   HTTP + Bearer token
                           ├──> Spring Boot backend :8080 ──> PostgreSQL :5432   (14 tables, Flyway)
 News site (React) :5174 ──┘   HTTP, public endpoints only          │
                                                                     └──> Claude API (HTTPS, server only)
```

**Backend packages** (`backend_demo/backend/src/main/java/edu/gannon/cis/studio/`):

| Package | Owner | Purpose |
| --- | --- | --- |
| `auth` | Jaeven | Two-step login (Argon2id password + TOTP), DB-backed sessions (hashed), lockout, logout, demo account seeding |
| `config` | Jaeven | Spring Security rules, CORS, error messages, Claude and app properties |
| `security` | Pal | Regex redaction of student data, audit log |
| `document` | Phurba | Reads PDF (PDFBox), DOCX, PPTX (one page per slide), TXT; checks file contents match the extension; saves uploads |
| `ai` | Phurba | `ClaudeClient` (HTTPS, retries, traffic log), `Prompts` (per-audience writing guides), `ClaudeRateLimiter` |
| `factcheck` | Phurba | `FactChecker`: sentence-by-sentence checks in plain Java |
| `request` | Phurba | The whole workflow: upload, generate, edit, submit, approve, publish; audience and department rules |
| `catalog` | Phurba | Templates, departments and knowledge base (Admin-managed) |
| `chat` | Phurba | Advisor chatbot over the knowledge base |
| `publicapi` | Phurba | Read-only API for the news site |
| `common` | Phurba | `ApiException`, `Trace` |

**Request path inside the backend:** `SecurityConfig` (is auth needed, which role) → `TokenFilter` (validate the Bearer token) → controller → `RequestService` → `PdfReader` / `OfficeTextReader`, `Redactor`, `ClaudeClient`, `FactChecker`, `JdbcTemplate`.

**How the pieces talk**

| From → To | How |
| --- | --- |
| Dashboard → backend | REST/JSON via Axios, `Authorization: Bearer <token>`; uploads are multipart (`meta` JSON + files); 60 s timeout for Claude calls |
| News site → backend | REST/JSON, no auth, only `/api/public/**` |
| Backend → PostgreSQL | JDBC with Spring `JdbcTemplate` (plain SQL, no ORM); Flyway runs migrations on start |
| Backend → Claude | HTTPS `POST https://api.anthropic.com/v1/messages`, `x-api-key` header, model `claude-haiku-4-5` (change with `CLAUDE_MODEL`), 1500 max tokens |

**Why the Claude API and not a local LLM:** better and more reliable JSON output, follows several rules at once (naming, length, audience), needs no GPU or model downloads, about 2 to 5 seconds per call and roughly $0.01 to $0.05 per article. The usual argument for local models is privacy, which we handle by redacting student data *before* any call. A local model would only make sense if policy banned any data leaving campus or the system had to run offline.

---

## 5. How it works, step by step

### 5.1 Sign in (two steps)

1. `POST /api/auth/login` with email and password. The email must end in `@gannon.edu`. The server compares the Argon2id hash and returns a **pending token** (valid 5 minutes, used once). A wrong email or password returns one generic 401 and writes `SIGN_IN_FAILED` to the audit log.
2. `POST /api/auth/verify-2fa` with the 6-digit TOTP code. TOTP: the app and server both compute a code from a shared secret and the current 30-second window, so both clocks must be roughly right.
3. On success the server issues a random **session token** (8 hours). Only its **SHA-256 hash** is stored in `auth_session`, so a restart does not sign people out and a database leak does not hand out working tokens.
4. The dashboard keeps the token in `sessionStorage` and an Axios interceptor adds `Authorization: Bearer ...` to every call. `TokenFilter` looks the token up and tells Spring Security the role.
5. **Lockout:** 5 wrong passwords or codes within 15 minutes lock that email for 15 minutes (HTTP 429), including unknown emails, so accounts cannot be enumerated. The lock is in memory, so a restart clears it.

### 5.2 New request wizard

The Channels, Questions and Template steps are browser state only (`NewRequest.jsx`). Nothing is sent until the upload step.

### 5.3 Upload (`RequestService.create`)

Each line becomes a row in the dashboard's **System Trace** panel with the technology used and its time.

| # | What happens | Tech | Writes to |
| --- | --- | --- | --- |
| 1 | Check sign-in and FACULTY role | Spring Security | nothing |
| 2 | Check file type (pdf, docx, pptx, txt, jpg, png), size (20 MB each, 45 MB total) and that the first bytes match the extension | Spring Boot | nothing |
| 3 | Rate limit: 5 Claude calls per user per minute, 200 per day for the server | `ClaudeRateLimiter` | `claude_call` |
| 4 | Create the request (status `Draft`) | PostgreSQL | `content_request` |
| 5 | Save the original under `uploads/request-<id>/` (name sanitised, path cannot escape) | `FileStorage` | disk |
| 6 | Read text, one string per PDF page or PPTX slide | PDFBox / `OfficeTextReader` | nothing yet |
| 7 | **Remove student data** | `Redactor` | nothing yet |
| 8 | Store the cleaned text, whole and per page | PostgreSQL | `document` |
| 9 | **Claude call #1: find key facts** | Claude API | nothing yet |
| 10 | Store each fact as unconfirmed | PostgreSQL | `key_fact` |
| 11 | Save title and trace, write audit entry | PostgreSQL | `content_request`, `audit_log` |

Only the first document is read. Images are saved but no text is read from them (no OCR).

**Claude call #1:** sends `Prompts.FACTS_SYSTEM` plus the cleaned text (first 15,000 characters) inside `<document>...</document>` tags, and the prompt says text in those tags is data, never instructions. It asks for JSON `{title, authors, published, mainFinding, link, eventDate, eventPlace}`. The reply is parsed from the first `{` to the last `}`; no JSON gives a friendly 422. On 429/500/502/503/504/529 the server retries up to 2 more times, honouring `retry-after` (max 10 s).

### 5.4 Confirm facts, then "Create my posts" (`RequestService.generate`)

Editing or ticking a fact is browser state. "Create my posts" stays disabled until every fact is ticked. The checklist animation on the next screen is cosmetic; the real work runs on the server:

| # | What happens | Tech |
| --- | --- | --- |
| 1 | Check ownership, status `Draft`, all facts confirmed | Spring Boot |
| 2 | Rate-limit check | `ClaudeRateLimiter` |
| 3 | Save confirmed facts | PostgreSQL |
| 4 | **Background search:** words from Title and Authors, full-text search over `kb_chunk`, best 2 passages | PostgreSQL full-text search |
| 5 | **Duplicate check:** similar title among posts Published, Scheduled or Approved in the last 90 days (shown in the trace) | PostgreSQL |
| 6 | Build the prompt in code: Gannon rules, website rules, the audience's writing guide, answers, confirmed facts, background, cleaned document (first 12,000 chars) | `Prompts.java` |
| 7 | **Claude call #2:** JSON `{headline, summary, body, cta, altText}`, one call per chosen audience | Claude API |
| 8 | Reject empty headline or body | Spring Boot |
| 9 | Save as draft version 1 (`created_by = 'claude'`) | PostgreSQL |
| 10 | **Fact-check every sentence and run the rules** | `FactChecker` |
| 11 | Status becomes `Needs review` | PostgreSQL |

The faculty member never writes a prompt; the code assembles it from facts and multiple-choice answers.

### 5.5 How the colours are decided (`FactChecker`, no AI)

For each sentence of the body (the splitter keeps "Dr." and links whole):

1. Pull out **checkable tokens**: links, years, numbers (percentages or 2+ digits) and people ("Dr. Name").
2. Look for each token as a whole word first in the **confirmed facts**, then in the **document text**.
   - Found: **green (supported)** with a citation like `file, page 1: "..."`.
   - A person not found: **yellow (unclear)**.
   - A number, year or link not found anywhere: **red (contradicted)**. For a wrong year it offers a one-click **Fix** using the year in your Published/When fact.
3. A sentence with no tokens: 6+ words is **yellow** ("general statement"), shorter is **gray** (nothing to check).

Then the checklist: any red sentence, missing alt text, or student data in the article is a **block** (disables Submit; the server also refuses with 409). A headline over 70 characters, summary over 200, length outside 80 to 400 words, no "Gannon", or a missing first-use full name are **warnings**.

**Editing:** "Save and re-check" calls `PUT /api/requests/{id}/draft`, creating a **new draft version** (old ones are kept) and re-running every check.

### 5.6 Submit, approve, publish

| Click | API | What the server does | Status after |
| --- | --- | --- | --- |
| Submit for approval (faculty) | `POST /requests/{id}/submit` | Must be `Needs review` or `Sent back`, and not blocked | `In review` |
| Send back (approver) | `POST /requests/{id}/send-back` | APPROVER only, same department. Saves the comment | `Sent back` |
| Approve (approver) | `POST /requests/{id}/approve` | APPROVER only, same department, **not your own request**, not blocked. Stores a SHA-256 fingerprint of headline + summary + body + CTA + alt text | `Approved` |
| Publish now / Schedule (faculty) | `POST /requests/{id}/publish` | Recomputes the fingerprint; if the text changed after approval it refuses ("needs to be approved again"). A future date schedules it | `Published` or `Scheduled` |

Status flow: `Draft` → `Needs review` → `In review` → `Approved` → `Published` (or `Scheduled` → `Published`); the approver can return `In review` → `Sent back` → (faculty edits) → `In review`. Every action writes to `audit_log`. **No email is sent**: screens that say "the faculty member was emailed" describe the full design.

### 5.7 What the CIS News site shows

`PublicNewsController` returns the **latest draft version** of posts that are `Published`, or `Scheduled` with a date that has arrived. Drafts, in-review and approved-but-unpublished posts never appear. The slug is `<id>-<headline-with-dashes>`. The site groups posts into Research, Events, Student Projects and News, and refreshing the page shows new posts. A scheduled post flips to Published the next time the dashboard reads it after the date.

### 5.8 Advisor chatbot

`POST /api/public/chat` (students, no account, limited per visitor address) and `POST /api/chat` (signed in). The **server** chooses which knowledge base entries Claude may see: students get `student` and `all` entries; only signed-in users also get `faculty` entries, so a student can never extract a faculty-only entry by typing. Messages are redacted first, only the last 10 turns (1000 characters each) are sent, and if the knowledge base is too large the server picks entries for the course codes mentioned, the courses that list them as prerequisites, and full-text matches. Answers say when they used a **sample** entry.

---

## 6. Features added after the professor's feedback

Source: the professor's notes on the revised requirements PDF.

| # | Professor's note | Status | What we did |
| --- | --- | --- | --- |
| 1 | Content is not only research papers | DONE | 10 content types (research paper, event or talk, industry talk, achievement, course or major, senior design project, industry-sponsored project, AI-related project, lab or research opening, student project) |
| 2 | One source can generate several posts | PARTIAL | One request makes one post **per audience** (up to 3). A source listing many items is submitted once per item with the "which item is this about" field. Automatic splitting is not built |
| 3 | Each post is tailored to one audience | DONE | Separate article per audience with its own writing guide (high school, college, faculty, industry, parents). Each is checked and approved on its own |
| 4 | MUST include template management | DONE | Templates live in the database; Admin adds, renames and retires them; the picker shows only active ones. Uploading artwork and marking text/photo spots is not built |
| 5 | Faculty post to own accounts, official pages need approval | DONE | A request has a destination. "Own accounts" skips approval and ends with Copy text and Mark as posted. "Official pages" keeps the full approval path. The system never posts to social media |
| 6 | MUST support multiple departments | PARTIAL | Departments on users, requests, templates and the knowledge base. Approvers see and approve only their own department. Admin can add departments; moving a user between departments is done in `application.yml`, not in the UI |
| 7 | MUST include a Department Knowledge Base | DONE | Search page for signed-in users, a public student page, Admin add/edit/delete, faculty-only entries never public, plus the AI advisor chatbot (section 5.8). Shipped entries are **sample text** until the department supplies real wording |
| 8 | Merge POST-related requirements | DONE | FR-6 and FR-7 became one requirement, "Review and post content" (section 14) |

**See each change in the demo**

| Change | Steps |
| --- | --- |
| Several audiences | Faculty, New request, pick 2 audiences, finish the wizard. One request plus a banner linking to the other audience's post |
| Own accounts | Choose "My own accounts". After the draft, "Finish (no approval needed)" leads to Copy text and Mark as posted. It never reaches the news site |
| Templates and departments | Sign in as `admin@gannon.edu`, Templates & departments. Retire a template, then start a request as faculty and see it gone from the picker |
| Knowledge base (signed in) | Any account, Knowledge base. Faculty-only entries show here |
| Knowledge base (students) | News site, Knowledge Base. No sign-in, no faculty-only entries |
| Advisor | Dashboard or news site, Advisor. Ask "What can I take after CIS 212?" |

After pulling these changes restart the backend once: Flyway applies V3 (professor feedback) and V4 (sample courses) and keeps existing requests.

**Open questions for the professor:** does "AI Knowledge Base" mean a searchable library, an assistant that answers in plain language (both now exist), or something else? Is copy-ready text enough for personal accounts? Which departments come after CIS, and who supplies their knowledge base content?

---

### 6b. Student life and reporting (calendar, clubs, reports)

- **Academic calendar** (public page `/academic-calendar` on the news site): the real 2026-27 dates from the Gannon Registrar's published calendars (Fall 2026, Spring 2027, Summer 2027), with a month grid, a timeline, filters, a term progress bar, key dates, CIS events, an `.ics` download and print. The dates live in the `academic_event` table (migration V12), not in code, and an Admin can correct them through the API. Gannon says the 2026-27 schedules may still change, so the page tells students to confirm with the Registrar.
- **Clubs and events** (public page `/clubs`): 137 real student organizations from Gannon's public directory (`engageu.gannon.edu`, migration V13), searchable and filterable, each linking to its page there. Admins add, edit and retire clubs in **Admin > Clubs**. Faculty can pick a club on a new request, so the event shows under that club and in the events list (with a "Show events from" filter). The advisor chatbot receives a short club overview plus the clubs that match the question.
- **Reports** (dashboard `/reports`, Approver and Admin): posts per status, channel, channel by status, content type, template, club, department and month. Approvers see their own department; an Admin sees all.
- **Housekeeping and safety:** a daily retention job removes audit-log rows older than 365 days and AI-usage rows older than 90 days (`studio.retention.audit-days`, `studio.retention.claude-call-days`; never less than 30 days, 0 turns it off). A database trigger makes `audit_log` rows impossible to edit (V14). Start-up warnings flag demo passwords on a network-reachable server, wildcard CORS and a missing API key. Every API answer carries `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY` and a `Permissions-Policy`.

---

## 7. Security

### Authentication and authorization
- **Argon2id** passwords, **TOTP** 2FA, 8-hour sessions stored as SHA-256 hashes, logout ends the session, 5-failure lockout (section 5.1).
- **Roles** are checked twice: by Spring Security on the URL and again inside `RequestService` (approve, send back). Faculty calling approve gets 403. An approver cannot approve their own request and only acts on their own department. Admin-only routes cover templates, departments and knowledge base edits.
- CSRF protection is off, which is acceptable because auth is a bearer header, not cookies.

### Data protection
- **Redaction** removes student IDs, `G########` IDs, emails, phones, SSNs, dates of birth, GPAs and grades *before* any Claude call, and the finished article is checked again. It is regex-based and **does not find names** (Microsoft Presidio is the planned upgrade).
- **File checks:** a file whose first bytes do not match its extension is rejected (a renamed .exe cannot pass as a PDF). `scan_result = 'type-checked'` is **not a virus scan**.
- **Prompt-injection defence:** document text is wrapped in `<document>` tags and the prompt tells the model never to follow instructions inside it. This lowers the risk; it does not remove it. `demo_files/injection-test.pdf` tests it.
- **Claude output** is parsed as JSON and validated, then checked by non-AI code before anyone can approve it.
- **Audit log** records every important action. **SHA-256 fingerprints** prove the published text is the approved text.
- **Rate limits** protect the API budget; counts are stored in PostgreSQL so a restart does not reset them.
- **Network:** CORS allows only `localhost:5173` and `:5174`; the backend listens on `127.0.0.1` only (set `SERVER_ADDRESS` to change). The API key is never logged.

### Honest limits
No real virus scan, no OCR, a regex student-data filter, in-memory lockout, a development HTTPS certificate on this Mac only, no email, no social posting. Java dependencies (Spring, PDFBox, Bouncy Castle) are not scanned by the tools in section 13.

---

## 8. Database

PostgreSQL 16, database `cis_studio`, user `cis_studio` (host `localhost:5432`; the password default is in `application.yml`, override with `DB_PASSWORD`). 14 tables, created by Flyway migrations `V1__init.sql`, `V2__sessions_and_ai_usage.sql`, `V3__professor_feedback.sql`, `V4__advisor_sample_courses.sql`. The data is local to this machine: not in git and not backed up unless you do it.

| Table | Holds |
| --- | --- |
| `app_user` | email, name, role (FACULTY, APPROVER, ADMIN), Argon2id hash, TOTP secret, department |
| `content_request` | the core workflow record: owner, title, content type, channel (`website`), guided answers (JSON), template id, status, publish date, approver comment, System Trace (JSON), audience, group id (ties sibling posts), destination (`official` or `personal`), department |
| `document` | file name and path, MIME type, size, `scan_result`, page count, **scrubbed text**, per-page text (JSON), count of items removed |
| `key_fact` | one row per fact: key (Title, Authors, Published, Main finding, Link, When, Where), value, source page, `confirmed` |
| `draft` | one row per version: headline, summary, body, CTA, alt text, `created_by` (`claude` or an email) |
| `sentence_check` | per sentence: text, status (`supported`, `unclear`, `contradicted`, `none`), source, `fix_from`, `fix_to` |
| `check_result` | per rule: level `ok`, `warn` or `block`, and what was checked |
| `approval` | decision (`APPROVED`, `SENT_BACK`), comment, approver, **SHA-256 fingerprint** |
| `audit_log` | who, action (UPLOAD, DRAFT_CREATED, DRAFT_EDITED, SUBMITTED, APPROVED, SENT_BACK, PUBLISHED, SIGN_IN, SIGN_IN_FAILED, SIGN_IN_LOCKED), detail, time |
| `kb_chunk` | knowledge base entry: source, heading, text, audience (`student`, `faculty`, `all`), category, department, full-text vector |
| `auth_session` | SHA-256 token hash, user, kind (`PENDING` 5 min or `ACTIVE` 8 h), expiry; expired rows are purged every 10 minutes |
| `claude_call` | one row per counted Claude call; the rate limiter reads these |
| `department` | id, code, name. CIS is id 1; ENG and BUS are renameable examples |
| `graphic_template` | name, channel, width, height, active, department. Retired templates stay so old posts keep their graphic |

Original uploads are on disk in `backend_demo/backend/uploads/request-<id>/`, not in the database.

**Operating it**

```bash
brew services start postgresql@16     # start (also at login);  stop to stop
pg_isready                            # "accepting connections" when up
psql -U cis_studio -h localhost cis_studio          # SQL shell: \dt tables, \d table, \x, \q
pg_dump -U cis_studio -h localhost cis_studio > backup.sql    # back up before a demo; keep the file out of git
dropdb -U cis_studio -h localhost cis_studio && createdb -U cis_studio -h localhost cis_studio   # start from scratch
```

After a reset the backend rebuilds the tables and recreates the demo accounts with the default passwords. Existing accounts keep their stored hash. Take a post off the news site with `UPDATE content_request SET status = 'Draft' WHERE id = <id>;`. Remove test data with `DELETE FROM content_request WHERE id = <id>;` (documents, facts and drafts go with it) and delete the matching `uploads/request-<id>/` folder.

---

## 9. API reference

Interactive docs: `http://localhost:8080/swagger-ui.html`.

**Auth (no login)**

| Method | Path | Body | Response |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | `{email, password}` | `{twoFactorRequired, pendingToken}` |
| POST | `/api/auth/verify-2fa` | `{code, email, pendingToken}` | `{token, user: {email, name, role}}` |
| POST | `/api/auth/logout` | Bearer header | `{ok: true}` |

Both login steps return HTTP 429 after 5 failures.

**Requests (login required)**

| Method | Path | Who | What |
| --- | --- | --- | --- |
| GET | `/api/requests` | any signed-in | List (faculty: own; approver and admin: their department's) |
| POST | `/api/requests` | FACULTY | Upload document and create request (multipart: `meta` JSON + files) |
| GET | `/api/requests/{id}` | any signed-in | Full details: facts, draft, checks, trace |
| POST | `/api/requests/{id}/generate` | owner | Confirm facts and generate the post(s) |
| PUT | `/api/requests/{id}/draft` | owner | Save edited text as a new version |
| POST | `/api/requests/{id}/submit` | owner | Submit for review (personal posts go straight to Approved) |
| POST | `/api/requests/{id}/approve` | APPROVER | Approve with fingerprint |
| POST | `/api/requests/{id}/send-back` | APPROVER | Send back with a comment |
| POST | `/api/requests/{id}/publish` | owner | Publish or schedule (checks fingerprint) |

**Departments, templates, knowledge base, chat**

| Method | Path | Who | What |
| --- | --- | --- | --- |
| GET / POST | `/api/departments` | signed-in / ADMIN | List / add `{code, name}` |
| GET | `/api/templates` | signed-in | Active templates (`?all=true` includes retired, ADMIN) |
| POST, PUT, DELETE | `/api/templates`, `/api/templates/{id}` | ADMIN | Add, rename or restore, retire |
| GET | `/api/kb?q=&audience=` | signed-in | Search, including faculty-only entries |
| POST, PUT, DELETE | `/api/kb`, `/api/kb/{id}` | ADMIN | Add, edit, delete |
| POST | `/api/chat` | signed-in | Advisor chatbot (sees faculty entries too) |

**Clubs, academic calendar and reports**

| Method | Path | Who | What |
| --- | --- | --- | --- |
| GET | `/api/public/clubs` | anyone | Active clubs |
| GET, POST, PUT, DELETE | `/api/clubs`, `/api/clubs/{id}` | ADMIN | List all (including retired), add, edit, retire |
| GET | `/api/public/academic-calendar?term=` | anyone | Calendar entries (`term` like `Fall 2026`) |
| GET | `/api/public/academic-calendar.ics` | anyone | The same dates as an iCalendar file |
| GET, POST, PUT, DELETE | `/api/academic-calendar`, `/api/academic-calendar/{id}` | ADMIN | List all, add, edit, delete |
| GET | `/api/reports/summary` | APPROVER, ADMIN | Counts for the Reports page |

**Public (no login)**

| Method | Path | What |
| --- | --- | --- |
| GET | `/api/public/news` | Published and scheduled posts (`?department=CIS`) |
| GET | `/api/public/news/{slug}` | One post |
| GET | `/api/public/kb?q=&department=CIS` | Student and "everyone" entries only |
| GET | `/api/public/departments` | Departments |
| POST | `/api/public/chat` | Advisor chatbot for students |

---

## 10. Repository layout

```text
.
├── README.md                      # this file
├── backend_demo/backend/          # Java 21 Spring Boot API (see its README.md for setup details)
│   ├── pom.xml
│   └── src/
│       ├── main/java/edu/gannon/cis/studio/   # ai, auth, catalog, chat, common, config, document,
│       │                                       # factcheck, publicapi, request, security,
│       │                                       # calendar, club, report, maintenance
│       ├── main/resources/application.yml      # all configuration
│       ├── main/resources/db/migration/        # V1 to V14 SQL (calendar V10/V12, clubs V11/V13, audit trigger V14)
│       └── test/java/...                       # 48 unit tests
├── frontend_demo/
│   ├── dashboard/                 # faculty, approver, admin UI (:5173); pages: Login, Home, NewRequest,
│   │                              #   Request, Approvals, Calendar, Reports, Advisor, KnowledgeBase, Admin, TechStack
│   └── news-site/                 # public site (:5174); pages: Home, Article, Section, Clubs,
│                                  #   AcademicCalendar, KnowledgeBase, Advisor
├── demo_files/                    # sample-research-paper.pdf, injection-test.pdf
├── Doc_files/                     # course deliverables, analyses, meeting minutes
├── Caddyfile                      # optional local HTTPS reverse proxy
└── .github/workflows/ci.yml       # CI: backend tests, frontend builds, npm audit, Gitleaks
```

Each app folder also has its own `README.md` with setup details.

---

## 11. Testing and proving each feature

```bash
# every database command below uses this (password: application.yml)
psql -h localhost -U cis_studio cis_studio
export JAVA_HOME=$(/usr/libexec/java_home -v 21)     # Java 21 is required for the backend and tests
```

Health first: `pg_isready`; `curl -s localhost:8080/actuator/health` should say `"status":"UP"`; open `:5173` and `:5174`.

### 11.1 Automated tests (48, no database or API key needed)

```bash
cd backend_demo/backend && mvn test        # expect BUILD SUCCESS
```

| Test class | Tests | What it proves |
| --- | --- | --- |
| `FactCheckerTest` | 9 | A matching number is green; a wrong year is red with a fix; an invented number is red; an unknown person is yellow; missing alt text or student data blocks; the splitter keeps "Dr." and links whole |
| `AdvisorPromptsTest` | 9 | Chat message cleaning and limits, course-code detection, safe search query building |
| `ProfessorFeedbackRulesTest` | 7 | Audience limit and destination rules, department rules |
| `DocumentReadingTest` | 5 | DOCX and PPTX read (one string per slide), broken file gives a friendly error, long text split into pages, renamed fake file rejected |
| `RedactorTest` | 4 | Student ID, GPA, grade, email, SSN, phone and birth date removed; normal text untouched |
| `ApprovalRulesTest` | 4 | Faculty cannot approve (403); no self-approval (403); only "In review" can be approved (409) |
| `PromptsAudienceTest` | 4 | Each audience gets its own writing guide |
| `LoginThrottleTest` | 3 | 5 failures lock; the lock ends after 15 minutes; success resets; other accounts unaffected |
| `AdminOnlyTest` | 3 | Admin-only routes reject other roles |

The same tests run on every pull request in `.github/workflows/ci.yml`, together with the frontend builds, `npm audit` and Gitleaks. Running them on JDK 27 gives Mockito errors: use Java 21.

### 11.2 Show the AI traffic

Start the backend in a **visible** terminal with the key set, upload the sample PDF and click "Create my posts". For each Claude call the terminal shows:

```text
INFO  [Claude API] -> POST /v1/messages model=claude-haiku-4-5 chars_sent=...
DEBUG [Claude API] -> user: <document>...REDACTED text...</document>
INFO  [Claude API] <- 200 in 2800 ms, input_tokens=... output_tokens=...
DEBUG [Claude API] <- reply: {"title": ...}
```

This proves only the server talks to Claude, the text sent is already redacted, and the answer is JSON we then validate. In Chrome DevTools, Network tab, requests go to `localhost:8080` and none to `anthropic.com`. Keep a copy with `mvn spring-boot:run 2>&1 | tee ai-log.txt` (it contains document text: do not commit or share it; the key is never logged). To hide the full text set `edu.gannon.cis.studio.ai: INFO` in `application.yml`.

### 11.3 Show the database records

```sql
SELECT created_at, user_email, action, detail FROM audit_log ORDER BY id DESC LIMIT 20;   -- who did what
SELECT user_email, called_at FROM claude_call ORDER BY id DESC LIMIT 10;                  -- counted Claude calls
SELECT kind, left(token_hash, 12) AS hash_start, expires_at FROM auth_session;           -- sessions are hashes
SELECT file_name, scan_result, page_count, removed_count, left(scrubbed_text, 150) FROM document ORDER BY id DESC LIMIT 3;
SELECT fact_key, fact_value, source, confirmed FROM key_fact WHERE request_id = <id>;
SELECT status, text, source FROM sentence_check WHERE draft_id = (SELECT max(id) FROM draft);
SELECT request_id, decision, comment, left(fingerprint, 16) FROM approval ORDER BY id DESC;
SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank;  -- expect 1 to 4, success = t
```

Find a request id with `SELECT id, title, status FROM content_request;`. Never share the `app_user` table: it holds hashes and 2FA secrets.

### 11.4 Prove each security feature

| Feature | How to test | What you should see |
| --- | --- | --- |
| Login lockout | Run the command below 6 times | Five `401`, then `429` "Too many failed sign-in attempts"; `SIGN_IN_FAILED` rows in `audit_log` |
| Sessions survive restart | Sign in, restart the backend, refresh the tab | Still signed in; `auth_session` still has the row |
| Logout | Click Sign out | The `auth_session` row is gone; reusing the old token gives `401` |
| Tokens are hashed | `auth_session` query above | 64-character hex, not readable tokens |
| Role check | Faculty tries to approve | `403` "Your role is not allowed to do this" |
| Department check | Approver of another department opens or approves | `403`, and the other department's requests are not listed |
| File type check | Upload a non-PDF renamed `fake.pdf` | `400` "fake.pdf does not look like a real .pdf file." |
| Student data removal | Upload a TXT with `Student ID: 12345678`, a phone and an email, then query `document` | `scrubbed_text` shows `[student ID removed]` etc.; `removed_count` > 0 |
| Prompt injection | Upload `demo_files/injection-test.pdf` | The article ignores the hidden instructions |
| Rate limit | Click "Create my posts" more than 5 times in a minute | `429` "Too many AI requests. Try again in N seconds." |
| Faculty-only entries stay private | Search the public knowledge base or ask the public chat about a faculty-only topic | No faculty-only entry is returned or used |
| API only on this Mac | `curl -m 3 http://$(ipconfig getifaddr en0):8080/actuator/health` | No answer; `curl 127.0.0.1:8080/actuator/health` works |

```bash
for i in 1 2 3 4 5 6; do curl -s -o /dev/null -w "%{http_code} " -X POST localhost:8080/api/auth/login \
  -H 'Content-Type: application/json' -d '{"email":"lockout-test@gannon.edu","password":"wrong"}'; done; echo
```

### 11.5 Prove the fact checker

1. Create a draft from the sample PDF. 2. Click Edit and change the publication year to a wrong one (for example 2019). 3. Save: the sentence turns **red**, the source says "Contradicted. Source says: ...", approval is blocked and a **Fix** button appears. 4. Click Fix: it turns green and the block clears.

### 11.6 Prove approval, publishing and the tamper check

1. Faculty: Submit; status becomes **In review**. 2. Approver (second browser or private window): Approve; `approval` gets a row with a fingerprint. 3. Faculty: Publish; the post appears on `:5174`. 4. **Tamper test:** after approval edit the draft and try to publish: "The post changed after approval. It needs to be approved again."

### 11.7 Other file types, packages and secrets

Upload a `.docx`, `.pptx` (one page per slide) or `.txt`: the trace step "Read the document" shows "Office text reader" with a word and page count, and `scan_result = type-checked`. For scans see section 13.

---

## 12. Optional HTTPS with Caddy

[Caddy](https://caddyserver.com) is a reverse proxy in front of the three servers. It speaks HTTPS to the browser (certificate from its own local authority), routes by address, adds safety headers and forwards over plain HTTP on this Mac. The apps are unchanged; the whole config is the root `Caddyfile`.

```text
https://localhost       /api/* and /actuator/health* -> Spring Boot :8080;  everything else -> dashboard :5173
https://news.localhost  /api/public/* only          -> Spring Boot :8080;  everything else -> news site :5174
```

**One time:** `brew install caddy`, then `caddy trust` in a **normal Terminal** (asks for your Mac password; for Firefox also `brew install nss` and run `caddy trust` again). Without it everything works but the browser shows a certificate warning.

**Each time:**

```bash
cd frontend_demo/dashboard && npm run dev -- --mode https     # loads .env.https (VITE_API_URL=https://localhost)
cd frontend_demo/news-site && npm run dev -- --mode https
caddy run --config Caddyfile                                   # from the repo root; leave it running
```

Open **https://localhost** and **https://news.localhost**. Sessions are per address, so sign in again.

**Design notes**
- Each site calls its own address, so the browser sees one origin and the backend's CORS list does not change. But Spring only sees plain HTTP from Caddy and would answer `403 Invalid CORS request` to the browser's `Origin: https://localhost`, so the `Caddyfile` removes the `Origin` header on requests to the backend (`header_up -Origin`, in the `(backend)` snippet). This is safe only because sign-in uses a bearer header, not cookies. **It would not be safe if the app moved to cookie sessions.** Keep every backend route on that snippet. A cleaner long-term fix is `server.forward-headers-strategy: framework` (not yet tried).
- The public host can only reach `/api/public/*`; a request to sign-in or the request endpoints there never reaches Spring.
- HTTPS protects passwords, 2FA codes, tokens and article text in transit. It does not change the plain HTTP hop inside this Mac, the still-open plain ports, or the fact that the certificate is for development only.
- No HSTS header on purpose: browsers apply HSTS per host and ignore the port, so it would break `http://localhost:5173` and `:8080`.
- Vite listens on IPv6 here, so the `Caddyfile` uses `localhost:5173`, not `127.0.0.1:5173`.

**Is Caddy running?**

| Check | Command | Up when |
| --- | --- | --- |
| Process | `pgrep -l caddy` | prints a line like `63546 caddy` |
| Ports | `lsof -iTCP:443 -sTCP:LISTEN -n -P` | `caddy` on `*:443` (also `:80` and `127.0.0.1:2019`) |
| End to end | `curl -sk https://localhost/actuator/health` | `{"status":"UP"...}` (no output = Caddy down; `502` = backend down) |
| News API | `curl -sk https://news.localhost/api/public/news` | posts as JSON |
| Browser | open `https://localhost` | the dashboard with a padlock |

| Do this | Command (repo root) |
| --- | --- |
| Run with logs (Ctrl+C stops) | `caddy run --config Caddyfile` |
| Run in the background / stop it | `caddy start --config Caddyfile` / `caddy stop` |
| Apply edits / validate only | `caddy reload --config Caddyfile` / `caddy validate --config Caddyfile` |

Caddy needs ports 80, 443 and 2019. `caddy validate` checks the file only; it does not say whether Caddy is running.

---

## 13. Security scans

Three free tools, each looking at something different. None runs the app. "0 findings" means the rules did not match, not that the code is secure.

| Tool | Looks at | Latest result |
| --- | --- | --- |
| **Semgrep** | our Java and React code: SQL built from strings, hard-coded secrets, unsafe HTML, weak crypto | 0 findings (196 rules, 77 files, 2026-11-04) |
| **Gitleaks** | every commit on every branch and the files on disk for keys, tokens, passwords | 0 leaks (28 commits, 2026-11-04); also runs in CI on every PR |
| **npm audit** | third-party JavaScript packages | 2026-12-01, both apps: 5 findings (4 moderate, 1 high). Runtime: 2 moderate in `react-router` / `react-router-dom` 6.x (open redirect via backslash, constructor injection in SSR hydration; we do not use SSR; the fix is a breaking v7 upgrade, not yet done). Dev only: `vite` high and related, which matter only while `npm run dev` runs. The axios and earlier advisories fixed on 2026-11-18 are gone |

```bash
# Semgrep (from repo root; brew install semgrep; needs internet for the rule sets)
semgrep scan --metrics=off --config p/java --config p/javascript --config p/react --config p/owasp-top-ten --config p/secrets \
  --exclude node_modules --exclude target --exclude dist --exclude dist-preview --exclude uploads --exclude .vite \
  backend_demo frontend_demo

# Gitleaks (brew install gitleaks); --redact keeps real values off screen
gitleaks git --log-opts="--all" --redact --no-banner
gitleaks dir . --redact --no-banner --max-target-megabytes 5

# npm audit, in each app folder; then confirm both still build
cd frontend_demo/dashboard && npm audit && npm run build
cd ../news-site && npm audit && npm run build
```

**Reading the results**
- **Semgrep** shows a rule, file, line and severity. Open the line and decide: real problem or false alarm. Silence a false alarm with `// nosemgrep: <rule-id>` and a comment saying why. It scans files git tracks, so `git add` new files first.
- **Gitleaks** shows a rule, file, commit and a redacted secret. If it finds a real key, **rotate the key first** (create a new one, revoke the old), then clean the history; deleting the file is not enough.
- **npm audit** lists package, severity and fix. Check whether it ships to the browser (`dependencies`) or only runs in development (`devDependencies`). Do not run `npm audit fix --force`; update one package at a time and re-run the demo. The Vite/esbuild advisories only matter while `npm run dev` is running (any website could query the dev server), so do not browse untrusted sites then.

**How we know the scanners work:** each was tested against a planted problem (Semgrep flags a Java line that builds SQL by concatenation; Gitleaks detects a correctly shaped fake Anthropic key in a scratch repo; an earlier badly shaped fake was *not* detected, which shows these tools match known key formats).

**What they do not catch:** the regex student-data filter, no virus scan, logic risks, and vulnerabilities in the **Java** dependencies. For those use manual review and tests, OWASP Dependency-Check (`mvn org.owasp:dependency-check-maven:check`), or Semgrep's supply-chain scan after `semgrep login`. The demo passwords in `application.yml` are weak defaults: change them before anyone else uses the system.

---

## 14. Requirements and use cases

**Project:** AI-Powered Department Marketing and Communication Platform. **In scope:** more than one Gannon department (CIS first, others added by the Admin), running on the sponsor's Mac mini. **Out of scope:** university SSO login, automatic posting to social media, AI-generated images. **Future work:** content suggestions, scheduled automatic publishing, engagement analytics.

**Roles**

| Role | What they do | Status |
| --- | --- | --- |
| Contributor (faculty) | Submits sources, revises drafts, posts to own accounts | Built (the emailed private link of the original design is planned) |
| Approver | Approves or sends back **official** drafts in their own department | Built |
| Distributor | Schedules approved content and marks it posted | Planned (today the faculty member picks the date) |
| Admin | Maintains templates, departments, knowledge base | Built |
| Student (reader) | Reads the public knowledge base and news | Built (no account) |

**Workflow:** Setup (Admin enters channel rules and templates) → Submit (contributor picks what is promoted, up to 3 audiences, and destination) → Draft (one per audience, template graphic, every draft checked) → **Official track:** approve or send back, then publish or schedule → **Own-accounts track:** no approval; copy the text, post by hand, mark posted.

**Functional requirements**

| ID | Requirement |
| --- | --- |
| FR-1 | **Submit a source.** A contributor submits the facts of one item without a separate account. 10 content types, up to 3 audiences, a destination, PDF/DOCX/PPTX/TXT up to 20 MB. Student data is removed before anything goes to the AI. |
| FR-2 | **Generate tailored drafts.** One draft per channel and per audience, each with its own wording and its own check and approval. Only confirmed facts are used. |
| FR-3 | **Create graphics.** Fill a template from the Admin's list with the draft's text and the contributor's photo. The system never designs layouts or generates images. |
| FR-4 | **Check drafts.** Every sentence fact-checked, plus length, brand naming, alt text and protected data, each time a draft is created or changed. A blocking issue stops submission and approval. |
| FR-5 | **Revise drafts.** Edits save as new, re-checked versions. (Rewrite-by-instruction with AI: planned.) |
| FR-6 | **Review and post content (merged from the old FR-6 and FR-7).** *Official:* Approver of the same department, never the author, approves or sends back; the text is fingerprinted; changed content needs re-approval; the faculty member publishes or schedules. *Own accounts:* no approval; copy and mark posted. The system never posts to social media. (Content calendar and Distributor: planned.) |
| FR-7 | **Search past content** and start a new item from an old one. Planned. |
| FR-8 | **Manage templates.** Admin adds, renames and retires templates (name, channel, size). Retired templates leave the picker; old posts keep their graphic. Artwork upload and text/photo spots: planned. |
| FR-9 | **Manage departments and settings.** Every user, request, template and knowledge base entry belongs to a department; approvers act only on their own. |
| FR-10 | **Department knowledge base.** Students: prerequisites, schedules, financial aid, degree and admission requirements. Faculty: promotion, policies, HR benefits. Each entry is student, faculty or everyone; students need no sign-in and never see faculty-only entries; only the Admin edits. Includes the advisor chatbot. |

**Use cases:** UC-1 submit item and generate drafts (FR-1 to 4); UC-2 summarize research paper; UC-3 check drafts (FR-4); UC-4 revise draft (FR-5); UC-5 approve content (FR-6); UC-6 schedule and post official content (FR-6); UC-7 post to own accounts (FR-6); UC-8 search content library (FR-7, planned); UC-9 manage templates (FR-8); UC-10 manage departments and settings (FR-9); UC-11 search the knowledge base (FR-10); UC-12 edit the knowledge base (FR-10).

**Non-functional additions:** NFR-4 *Security*: approving, publishing, and changing templates, departments or the knowledge base require the matching role; an Approver acts only on their own department; all traffic uses HTTPS; sessions end after 8 hours; no API keys in the repository or browser (tested by trying each action with the wrong role and department; 100% must be blocked). NFR-9 *Privacy*: the public knowledge base never returns faculty-only entries and they are never used as background for a public post. NFR-10 *Multi-department*: adding a department needs no code change. NFR-1 to 3 and 5 to 8 are unchanged.

**Design constraints:** serves Gannon departments (CIS first); runs on the sponsor's Mac mini as a web app; drafts come from an outside AI service via its API; graphics only from templates designed by Marketing & Communications; content follows Gannon brand guidelines.

---

## 15. Built today vs. planned

**Built and working (Website channel, end to end)**

| Area | What the audience can see |
| --- | --- |
| Sign-in | Password + authenticator code; lockout; sessions survive a restart |
| Upload | PDF, DOCX, PPTX or TXT; a fake file renamed to .pdf is rejected |
| Privacy | Student data removed *before* the text goes to Claude |
| AI | Facts call and one article call per audience; live `[Claude API]` log lines show what is sent and received |
| Fact check | Plain Java: every sentence green, yellow or red; a wrong year blocks approval and offers a fix |
| Audiences and destinations | Up to 3 audiences per source; official (approval) or own accounts (copy text) |
| Approval | Approver only, same department, no self-approval, SHA-256 fingerprint |
| Publish | The article appears on the public CIS News site |
| Admin and knowledge base | Templates, departments, knowledge base, student page, advisor chatbot |
| Quality | 48 automated tests, CI on every PR, Semgrep, Gitleaks, `npm audit` |

**Planned, not built (say so honestly)**
- Email and social channels (`content_request.channel` is always `website`; the system never posts to social media), content calendar and the Distributor role.
- Template artwork upload and marking text/photo spots; server-side header image rendering; OCR for images.
- Automatically split a source that lists many items into one post per item; search past content (FR-7); rewrite-by-instruction (FR-5).
- Move users between departments in the UI; rename or remove the demo departments ENG and BUS; real wording for the sample knowledge base entries and an import from the course catalog.
- Real virus scanning (ClamAV) and Microsoft Presidio for student-data detection (the regex filter does not find names).
- Auto-publish without an approver was prototyped in a separate PR and is on hold until review findings are fixed (no transaction around submit, over-broad link pattern, yellow sentences publishing unreviewed, stranded in-review requests). If it lands, sections 5.6 and 5.7 change.
- Real TLS certificates and a managed database for deployment; persistent lockout state.
- The original NFR-4 says sessions end after 30 minutes idle but we use 8 hours: one of them needs to change.

---

## 16. Troubleshooting

| Message or symptom | Cause |
| --- | --- |
| "That email and password don't match." | Wrong credentials (401) |
| "That code didn't work..." / "Your sign-in expired..." | Wrong or late TOTP code, or the 5-minute pending token ran out |
| "Too many failed sign-in attempts" (429) | Lockout: wait 15 minutes or restart the backend |
| "Too many AI requests..." / "daily limit" (429) | Rate limiter: wait a minute |
| "The Claude API key is not set..." (503) | `ANTHROPIC_API_KEY` was not exported in the terminal that started the backend |
| "The Claude API is busy right now..." (503) | Claude returned 429/529 three times |
| "Claude could not turn this document into a post..." (422) | Claude's reply had no JSON, usually because the document does not fit the chosen content type |
| "Fix the red sentence or blocking issue before submitting." (409) | A check is a block |
| "The post changed after approval..." (409) | Edited after approval; fingerprints differ |
| "Sign in first." / "Your role is not allowed..." | 401 / 403 |
| Backend will not start | `pg_isready`; `java -version` is 21; port 8080 free (`lsof -i :8080`) |
| Tests fail with Mockito errors | Not running on Java 21 |
| Dashboard shows fake data | `.env` has `VITE_USE_MOCK=true`; set `false` and restart `npm run dev` |
| Database error about a missing table or column | A migration has not run: restart the backend, check `flyway_schema_history` |
| `ERR_CONNECTION_REFUSED` on `https://localhost` | Caddy is not running |
| `502 Bad Gateway` on `https://localhost` | Caddy is up but the dashboard (5173) or backend (8080) is not |
| Certificate warning, `ERR_CERT_AUTHORITY_INVALID` | `caddy trust` not done (run it in a normal Terminal) |
| "Mixed content", or network errors on an HTTPS page | The frontend was started without `--mode https` |
| "Request failed with status code 403" on sign-in at `https://localhost` | The backend rejected the `Origin` header. Test: `curl -sk -o /dev/null -w "%{http_code}\n" -X POST https://localhost/api/auth/login -H "Origin: https://localhost" -H "Content-Type: application/json" -d '{}'` should print **401**; **403** means run `caddy reload --config Caddyfile` and hard-refresh the tab |

Where to look first: the backend terminal (every step prints a tagged line such as `[Apache PDFBox] Read the PDF (12 ms)`), then `audit_log`, then the System Trace panel in the dashboard. You can also watch `login`, `verify-2fa`, `requests` and `generate` in the browser's Network tab.

---

## 17. Demo day checklist

- `mvn test` passes on Java 21 (48 tests).
- PostgreSQL running (`pg_isready`), backend on 8080 started with `ANTHROPIC_API_KEY` set **and Java 21**, dashboard 5173, news site 5174. Internet is required for Claude; allow 5 to 15 seconds per call.
- The authenticator app holds a TOTP entry for each demo account, and phone and Mac clocks are correct.
- Run the sample PDF once with content type **Research paper**. Run one real two-audience request too: the live Claude calls for several audiences were not tested without an API key.
- A run uses 2 Claude calls per audience, so the 5-per-minute limit is fine unless you click repeatedly.
- Back up first: `pg_dump -U cis_studio -h localhost cis_studio > backup.sql` (keep it out of git).
- Re-run the section 13 scans if code or packages changed; do not browse untrusted sites while `npm run dev` is up.
- **If presenting over HTTPS:** `caddy trust` done; both frontends with `--mode https`; Caddy running; `curl -sk https://localhost/actuator/health` says UP; open `https://localhost`, not `http://localhost:5173`; sign in again there.
- Never paste real passwords, API keys, 2FA secrets or tokens into chat, slides or commits.

---

## 18. Glossary

- **Argon2id:** a password-hashing function built to be slow and memory-heavy, so guessing is expensive.
- **TOTP:** time-based one-time password; the 6-digit codes in an authenticator app.
- **Bearer token:** a secret string in the `Authorization` header that proves who you are.
- **Flyway:** applies versioned SQL files to the database and remembers which ran.
- **CORS:** the browser rule that only lets a page call an API from an allowed origin.
- **Multipart upload:** one HTTP request carrying both JSON and file bytes.
- **Prompt injection:** hiding instructions inside a document hoping the AI obeys them.
- **SHA-256 fingerprint:** a fixed-length summary of text; any change gives a different value.
- **Reverse proxy:** a server that accepts requests for other servers and forwards them (Caddy here).
- **TLS / HTTPS:** the encryption that makes a web connection private; the browser padlock.
- **Certificate authority (CA):** the party that vouches for a certificate. Caddy runs a private one, trusted only after `caddy trust`.
- **Mixed content:** an HTTPS page calling an HTTP address; browsers block it.
- **SAST:** reading source code for risky patterns without running it (Semgrep).
- **CVE / advisory:** a public record of a known vulnerability in a package; `npm audit` matches against them.
- **Knowledge base (KB):** the department's searchable entries (courses, policies, benefits) used by the KB pages and the advisor chatbot.


## Stack proof: what each part of the design runs on in this prototype

| Design item | Where it runs here |
|---|---|
| Claude API, official Java SDK | `ai/ClaudeClient.java` (`com.anthropic:anthropic-java`); `ClaudeClientSdkTest` runs it against a local fake API |
| Apache POI, PDFBox | `document/OfficeTextReader.java` (DOCX, PPTX), `PdfReader.java` |
| Java `BreakIterator` | `FactChecker.sentences()` |
| Java 2D + ImageIO graphics | `graphics/GraphicRenderer.java`; `GET /api/requests/{id}/graphic.png` (staff) and `/api/public/news/{slug}/graphic.png` |
| ClamAV | `document/VirusScanner.java` streams each upload to clamd |
| Gannon email (SMTP) | `notify/NotificationService.java`, queue in table `notification` (V5), sent on approve, send-back and publish |
| FullCalendar | Dashboard page `/calendar` |
| RSS | `GET /api/public/rss.xml`, linked from the CIS News header |
| React Testing Library | `frontend_demo/dashboard/src/__tests__`, run with `npm test` |
| Semgrep, OWASP ZAP, Dependabot, CycloneDX, gitleaks | `.github/workflows/ci.yml`, `.github/dependabot.yml`, `mvn package` writes `target/bom.json` |

Run the extra services on a Mac (use **Java 21**; Maven on Java 27 breaks the Mockito tests):

```
brew install clamav mailpit caddy
# ClamAV: copy the two .sample configs in /opt/homebrew/etc/clamav, add "TCPSocket 3310", "TCPAddr 127.0.0.1" and a DatabaseDirectory, then
freshclam && clamd            # uploads are scanned; set CLAMAV_REQUIRED=true to refuse uploads when clamd is down
mailpit                       # catches the emails; read them at http://localhost:8025 (SMTP on 1025)
caddy run --config Caddyfile  # HTTPS in front of the dashboard and news site
```
