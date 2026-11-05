# How the CIS Content Studio demo works, click by click

Written for the team (private repo, collaborators only). It describes the code on `main` at commit `b44ab5b`
(Website channel, with the Approver step). **It contains no passwords, API keys or 2FA secrets. Keep it that way.**
If PR #18 (auto-publish) is merged, sections 7 and 8 change; see section 13.

File and line references point at the real code so you can open it next to this page.

---

## 1. The big picture

```
 Browser tab 1                  Browser tab 2
 Dashboard (React)              CIS News site (React)
 http://localhost:5173          http://localhost:5174
        |                              |
        |  JSON / multipart over HTTP  |  GET only, no sign-in
        v                              v
 +--------------------------------------------------------+
 |  Spring Boot API   http://localhost:8080               |
 |  security filter -> controller -> RequestService       |
 +---+-------------------+--------------------+-----------+
     |                   |                    |
     v                   v                    v
 PostgreSQL 16      uploads/ folder      Claude API (HTTPS)
 localhost:5432     (original PDFs)      api.anthropic.com
 db: cis_studio     on this Mac          called ONLY by the server
```

| Piece | Technology | Where the code is |
|---|---|---|
| Dashboard (faculty and approver) | React + Vite + MUI | `frontend_demo/dashboard/src` |
| CIS News public site | React + Vite | `frontend_demo/news-site/src` |
| API server | Spring Boot 3.3.5, Java 21 | `backend_demo/backend/src/main/java/edu/gannon/cis/studio` |
| Database | PostgreSQL 16, schema by Flyway | `.../resources/db/migration/V1__init.sql` |
| PDF reading | Apache PDFBox 3.0.3 | `document/PdfReader.java` |
| Passwords | Argon2id (Spring Security + Bouncy Castle) | `config/SecurityConfig.java` |
| 2FA | TOTP, 6-digit codes (samstevens `totp` library) | `auth/AuthController.java` |
| AI | Claude Messages API, model from `application.yml` | `ai/ClaudeClient.java` |

Two ideas explain most of the design:

1. **The browser never talks to Claude or the database.** It only calls the Spring Boot API. The API key lives
   on the server (environment variable `ANTHROPIC_API_KEY`) and never reaches a browser.
2. **The AI writes, plain Java checks.** Claude produces the draft. The fact-checker is ordinary Java code with no AI,
   so a wrong date cannot be marked green by a model's mistake.

---

## 2. Starting everything

1. PostgreSQL runs as a background service (`brew services start postgresql@16`).
2. The backend starts (`mvn spring-boot:run` or equivalent). On start it:
   - connects to Postgres using `DB_URL`, `DB_USER`, `DB_PASSWORD` (defaults in `application.yml`);
   - runs **Flyway**: applies any migration in `db/migration` that has not run yet (creates the 11 tables, seeds 3
     knowledge-base passages). It remembers what ran in the `flyway_schema_history` table;
   - runs **UserSeeder**: creates the two demo accounts only if they don't exist yet (so changing a default password
     later does not change an existing account), and prints their 2FA setup keys to the console;
   - reads `ANTHROPIC_API_KEY`. If it is empty, the server starts but every Claude call fails with a clear message.
3. Each frontend starts with `npm run dev`. `VITE_USE_MOCK=false` makes it call the real API. With `true` it uses fake
   data from `src/api/mock.js` and never touches the backend.

---

## 3. Signing in (two steps)

**Step A: you type email and password and click Sign in.**

```
Browser                          Spring Boot                       PostgreSQL
  | POST /api/auth/login            |                                 |
  | {email, password}  ---------->  | email must end in @gannon.edu   |
  |                                 | SELECT password_hash  --------> |
  |                                 | <-------- Argon2id hash         |
  |                                 | encoder.matches(password, hash) |
  | <--- {twoFactorRequired,        | makes a random "pending token"  |
  |       pendingToken}             | (kept in memory, 5 min)         |
```

- The password is never stored, only its Argon2id hash. Argon2id is deliberately slow and memory-hungry, so guessing
  is expensive.
- A wrong email or password writes `SIGN_IN_FAILED` to `audit_log` and returns 401 with one generic message (it does
  not say which of the two was wrong).
- `auth/SessionStore.java` keeps pending and active sessions in a Java `ConcurrentHashMap` (memory, not the database).

**Step B: you type the 6-digit code from the authenticator app.**

- `POST /api/auth/verify-2fa` with `{code, pendingToken}`.
- The pending token is **used once** (`takePending` removes it) and must be under 5 minutes old.
- The server reads that user's `totp_secret` from `app_user` and checks the code. TOTP = the app and the server both
  compute a 6-digit number from the shared secret and the current 30-second time window, so the code is never sent
  anywhere until you type it. Both clocks must be roughly in sync.
- On success the server creates a **session token** (32 random bytes, valid 8 hours) and returns it with your name and role.

**How the rest of the app knows who you are**

1. The dashboard saves the token and user in `sessionStorage` (cleared when you close the tab).
2. `api/client.js` is an axios interceptor that adds `Authorization: Bearer <token>` to every request.
3. On the server, `auth/TokenFilter.java` runs before every controller, looks the token up in memory, and tells Spring
   Security your role (`ROLE_FACULTY` or `ROLE_APPROVER`).
4. `config/SecurityConfig.java` decides what each role may call:
   - public: `/api/auth/**`, `/api/public/**`, `/actuator/health`, Swagger;
   - `POST /api/requests/*/approve` and `.../send-back`: APPROVER only (a faculty account gets 403);
   - everything else: any signed-in user.

Restarting the backend wipes all sessions (they are in memory), so everyone has to sign in again.

---

## 4. The wizard, steps 1 to 3 (nothing leaves the browser)

Steps **Channels**, **Questions** and **Template** are pure React state in `pages/NewRequest.jsx`. Clicking Continue
only changes `step` and stores your choices in variables (`answers`, `template`, `headline`). **No network call, no
database write.** Your choices travel to the server later, bundled into the upload in step 4.

---

## 5. Step 4, "Upload": what happens when you click "Use the sample paper"

**In the browser**
1. `sampleFiles()` downloads `public/sample/sample-research-paper.pdf` from the dashboard's own server.
2. `api.createRequest` builds a **multipart form**: a part named `meta` (JSON with answers, template, headline) and a
   part named `files` (the PDF bytes).
3. It sends `POST /api/requests` to the API (the 60 s axios timeout allows for the Claude call).

**On the server** (`RequestService.create`, in this order; each line becomes a row in the "System Trace" panel)

| # | What happens | Tech | Writes to |
|---|---|---|---|
| 1 | Check sign-in and that your role is FACULTY | Spring Security | nothing |
| 2 | Check file type (pdf, docx, pptx, txt, jpg, png) and size (20 MB each, 45 MB total) | Spring Boot | nothing |
| 3 | **Rate limit**: at most 5 Claude-triggering calls per user per minute and 200 per day, whole server | `ClaudeRateLimiter` (memory) | nothing |
| 4 | Create the request row | PostgreSQL | `content_request` (status `Draft`) |
| 5 | Save the original file under `uploads/request-<id>/` (name sanitised, path checked so it can't escape the folder) | `FileStorage` | disk |
| 6 | Read the PDF text, one string per page | Apache PDFBox | nothing yet |
| 7 | **Remove student data** from the text: student IDs, `G########` IDs, email addresses, GPAs, "grade: A" | `Redactor` (regular expressions) | nothing yet |
| 8 | Store the cleaned text (whole, and per page for citations) | PostgreSQL | `document` |
| 9 | **Claude call #1: find the key facts** (see below) | Claude API | nothing yet |
| 10 | Store each fact as unconfirmed | PostgreSQL | `key_fact` (`confirmed = false`) |
| 11 | Save the title and the trace, write the audit entry | PostgreSQL | `content_request`, `audit_log` (`UPLOAD`) |

Only the **first PDF** is actually read. Other files (for example a photo) are saved to disk and listed, but not read.

**Claude call #1 in detail**
- Sent: a system prompt (`Prompts.FACTS_SYSTEM`) plus the **already-cleaned** text (first 15,000 characters) inside
  `<document>...</document>` tags. The prompt says text inside those tags is data, never instructions.
- Over HTTPS: `POST https://api.anthropic.com/v1/messages` with headers `x-api-key` and `anthropic-version`.
  Body: model, `max_tokens` (1500), system, messages.
- Asked for: only a JSON object with `title, authors, published, mainFinding, link, eventDate, eventPlace`
  (null when the document doesn't say).
- Back: Claude's text. `ClaudeClient.parseJson` takes everything from the first `{` to the last `}` (so it tolerates
  ```` ```json ```` fences) and parses it. If there is no JSON, you get the friendly 422 message.
- If Claude answers 429/500/502/503/504/529, the server retries up to 2 more times, waiting for the `retry-after`
  header (capped at 10 s).
- Each fact's "source" (for example `sample-research-paper.pdf p.1`) is found by searching the page text for the
  first 30 characters of the value.

The server then returns the whole request (`dto()`), and the dashboard shows the facts with checkboxes plus the
privacy note ("N items of student data were removed before anything was sent to the AI").

---

## 6. Step 4 continued: "Confirm the key facts", then "Create my posts"

- Editing a fact or ticking a box is browser state only. "Create my posts" stays disabled until every fact is ticked.
- Clicking **Create my posts** moves to step 5 and immediately sends `POST /api/requests/{id}/generate` with the
  (possibly edited) facts.

**The checklist animation on step 5 is cosmetic.** `NewRequest.jsx` ticks a line every 420 ms with a timer, while the
real work happens on the server. When the server answers, the page jumps to the review screen.

**What the server does** (`RequestService.generate`)

| # | What happens | Tech | Writes to |
|---|---|---|---|
| 1 | Check you own the request, it is still a `Draft`, and every fact is confirmed | Spring Boot | nothing |
| 2 | Rate-limit check (second Claude call of the run) | `ClaudeRateLimiter` | nothing |
| 3 | Replace the facts with your confirmed versions | PostgreSQL | `key_fact` (`confirmed = true`) |
| 4 | **Find background**: take words from Title and Authors and run a full-text search over the knowledge base (`kb_chunk`), best 2 passages | PostgreSQL full-text search | nothing |
| 5 | **Duplicate check**: similar title among posts Published/Scheduled/Approved in the last 90 days | PostgreSQL full-text search | nothing (shown in the trace only) |
| 6 | Build the AI instructions from code: Gannon rules + Website rules + your answers + confirmed facts + background + the cleaned document (first 12,000 chars) | `Prompts.java` | nothing |
| 7 | **Claude call #2: write the article** as JSON `{headline, summary, body, cta, altText}` | Claude API | nothing yet |
| 8 | Reject the reply if headline or body is empty | Spring Boot | nothing |
| 9 | Save it as draft version 1 (`created_by = 'claude'`) | PostgreSQL | `draft` |
| 10 | **Fact-check every sentence and run the rules** (section 7) | `FactChecker` | `sentence_check`, `check_result` |
| 11 | Status becomes `Needs review`; audit entry | PostgreSQL | `content_request`, `audit_log` (`DRAFT_CREATED`) |

The faculty member never writes a prompt. The prompt is assembled by our code from the facts and the multiple-choice
answers. The "only state facts from CONFIRMED FACTS" rule is in the prompt, and the fact-checker then enforces it.

---

## 7. The review screen: how the colours are decided

`factcheck/FactChecker.java` has no AI. For each sentence of the article body:

1. Split into sentences (it avoids breaking on "Dr." and on dots inside links or numbers).
2. Pull out the **checkable tokens**: links (`doi.org...`, `www...`), years (19xx/20xx), numbers (percentages, or 2+
   digit numbers), and people ("Dr. Name").
3. For each token, look for it as a whole word/number, first in your **confirmed facts**, then in the **PDF text**.
   - found: **green (supported)**, with a citation like `file, page 1: "...the sentence..."`;
   - a person not found: **yellow (unclear)**;
   - a number/year/link not found anywhere: **red (contradicted)**. For a wrong year it offers a one-click **Fix**
     using the year in your Published/When fact.
4. A sentence with no tokens: 6+ words is **yellow** ("general statement"), shorter is **gray** (nothing to check).

Then the checks list: any red sentence = **block**; missing alt text = block; student data found in the article =
block; headline over 70 characters, summary over 200, length outside 80 to 400 words, no "Gannon", missing first-use
full name = warnings. **A block disables the Submit button** (and the server also refuses it with a 409).

**Editing:** "Edit text" then "Save and re-check" calls `PUT /api/requests/{id}/draft`. That creates a **new draft
version** (version 2, 3, ...), keeps the old ones, and re-runs the whole check (the on-screen note says "only changed
sentences", but the code re-checks everything).

---

## 8. Submit, approve, publish

| Click | API call | What the server does | Status after |
|---|---|---|---|
| **Submit for approval** (faculty) | `POST /requests/{id}/submit` | Must be `Needs review` or `Sent back`, and not blocked | `In review` |
| **Send back** (approver) | `POST /requests/{id}/send-back` | Role must be APPROVER. Saves the comment | `Sent back` |
| **Approve** (approver) | `POST /requests/{id}/approve` | Role must be APPROVER; **cannot approve your own request**; refuses if blocked; computes a **SHA-256 fingerprint** of headline + summary + body + CTA + alt text; saves it | `Approved` |
| **Publish now / Schedule** (faculty) | `POST /requests/{id}/publish` | Recomputes the fingerprint and compares to the approved one; if the text changed after approval it refuses ("needs to be approved again") | `Published`, or `Scheduled` if the date is in the future |

The fingerprint is what makes "approved" mean something: it is a one-way summary of the exact approved text. Change
one character afterwards and the fingerprints differ.

Every action writes a row to `audit_log` (who, what, when).

**No emails are sent.** The screens say "the faculty member was emailed", and the Approved page shows a mock email,
but there is no mail code in the backend. That text describes the full design.

---

## 9. What appears on the CIS News site

`PublicNewsController` (no sign-in, GET only):

```sql
SELECT ... FROM content_request r
JOIN draft d ON d.request_id = r.id AND d.version = (latest version)
WHERE r.status IN ('Published','Scheduled') AND r.publish_on <= current_date
```

- Only the **latest draft version** of posts that are Published, or Scheduled with a date that has arrived.
  Drafts, in-review and approved-but-unpublished posts never appear.
- The slug is `<id>-<headline-with-dashes>`; the story page looks up the id before the first dash.
- Event posts also expose `When` and `Where` facts so the Events page can list them.
- The news site (`news-site/src/api.js`) calls `GET /api/public/news` when the page loads, groups posts into sections
  (Research, Events, Student Projects, News) by content type, and shows them. **Refresh the page to see a new post.**
- If a post is Scheduled, the dashboard flips it to Published the next time it reads that request after the date.

---

## 10. Where the data lives

| Table | Written when | Holds |
|---|---|---|
| `app_user` | backend start | email, name, role, Argon2id hash, TOTP secret |
| `content_request` | upload; every status change | title, content type, answers (JSON), status, publish date, System Trace (JSON) |
| `document` | upload | file name/path, cleaned text, per-page text, count of removed items |
| `key_fact` | upload, then confirm | one row per fact, with source page and `confirmed` flag |
| `draft` | Create, every save | one row per version (who wrote it: `claude` or an email) |
| `sentence_check` | each draft version | the colour, source and fix for each sentence |
| `check_result` | each draft version | the checklist (ok / warn / block) |
| `approval` | approve, send back | decision, comment, SHA-256 fingerprint, approver |
| `audit_log` | every important action | who, what, when |
| `kb_chunk` | seeded by Flyway | knowledge-base passages for the background search |

Status flow: `Draft` -> `Needs review` -> `In review` -> `Approved` -> `Published` (or `Scheduled` -> `Published`);
the approver can return `In review` -> `Sent back` -> (faculty edits) -> `In review`.

Original PDFs are on disk in `backend_demo/backend/uploads/request-<id>/`, not in the database.

---

## 11. What is real security and what is a demo stand-in

Real in this code:
- API key only on the server; browser never sees it.
- Argon2id password hashes; TOTP 2FA; session tokens are random and expire (8 h).
- Role checks enforced on the server (approve / send-back), not just hidden buttons; no self-approval.
- Student data is removed **before** any text goes to Claude, and the finished article is checked again.
- Document text is wrapped in `<document>` tags and the prompt tells the model never to follow instructions inside
  it (prompt-injection defence; `demo_files/injection-test.pdf` tests this). This lowers the risk, it does not remove it.
- Claude's output is parsed as JSON and validated, then **checked by non-AI code** before anyone can approve it.
- Rate limits protect the API bill. Every action is audit-logged. CORS only allows the two dashboard origins.

Stand-ins and limits (be honest about these in the demo):
- `scan_result = 'checked'` is a **label, not a virus scan**. No malware scanner runs.
- The redactor is a handful of regular expressions, not a full PII engine (the design names Microsoft Presidio).
- Sessions, pending tokens and rate-limit counters are **in memory**: a restart signs everyone out and resets limits.
- No login lockout: wrong passwords are logged but not blocked after N tries.
- CSRF protection is off. That is acceptable here because auth uses a bearer header, not cookies.
- No email, no social posting, no real header-image rendering; the template preview is drawn in the browser.
- Only PDFs are read; DOCX/PPTX/TXT/images upload but are not read.

---

## 12. Watching it happen yourself

- **Backend console:** every step prints a tagged line, for example `[Apache PDFBox] Read the PDF (12 ms): ...`,
  `[Claude API] Find key facts (2310 ms): ...`. The dashboard's "System Trace" panel shows the same list with real timings.
- **Browser:** DevTools -> Network tab. Click through and watch `login`, `verify-2fa`, `requests`, `generate`...
  Check the `Authorization: Bearer` header and the JSON responses.
- **Database:** `psql -U cis_studio -h localhost cis_studio`, then for example:
  - `SELECT id,status,title,publish_on FROM content_request ORDER BY id;`
  - `SELECT * FROM audit_log ORDER BY id DESC LIMIT 10;`
  - `SELECT version, created_by, headline FROM draft WHERE request_id = 4;`
  - `SELECT status, text, source FROM sentence_check WHERE draft_id = (SELECT max(id) FROM draft);`
- **Public API directly:** open `http://localhost:8080/api/public/news` in a browser.

---

## 13. Errors you may see, and why

| Message | Cause |
|---|---|
| "That email and password don't match." | wrong credentials (401) |
| "That code didn't work..." / "Your sign-in expired..." | wrong/late TOTP code, or the 5-minute pending token ran out |
| "Too many AI requests. Try again in N seconds." / "daily limit" | rate limiter (429) |
| "The Claude API key is not set..." | `ANTHROPIC_API_KEY` missing when the backend started (503) |
| "The Claude API is busy right now..." | Claude returned 429/529 three times (503) |
| "Claude could not turn this document into a post..." | Claude's reply had no JSON, usually because the document doesn't fit the chosen content type (422) |
| "Fix the red sentence or blocking issue before submitting." | a check is a block (409) |
| "The post changed after approval..." | edited after approval, fingerprints differ (409) |
| "Sign in first." / "Your role is not allowed..." | 401 / 403 |

---

## 14. Differences if PR #18 ("auto-publish") is merged

PR #18 removes the Approver step for the Website channel: Submit would publish directly. The `In review` and
`Approved` screens, the review queue, and the fingerprint approval step would go away. Code review of that PR found
risks (no transaction around submit, an over-broad link pattern, yellow "unclear" sentences publishing unreviewed,
stranded in-review requests). Update sections 8 and 9 here when it lands.

---

## 15. Demo day checklist

- PostgreSQL running (`pg_isready`), backend on 8080, dashboard 5173, news site 5174.
- Use `demo_files/sample-research-paper.pdf` with content type **Research paper**. The Messi biography does not fit that type.
- Start the backend with **Java 21** (`export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home`). This Mac has several JDKs.
- Internet access is required (Claude API). Allow about 5 to 15 seconds for each of the two Claude calls.
- Authenticator app holds a TOTP entry for each demo account; the phone and Mac clocks are correct.
- A run uses 2 Claude calls, so the 5-per-minute limit is fine unless you click repeatedly.
- Back up first: `pg_dump -U cis_studio -h localhost cis_studio > backup.sql` (keep the file out of git).

## 16. Glossary

- **Argon2id:** a password-hashing function designed to be slow and memory-heavy to resist guessing.
- **TOTP:** time-based one-time password; the 6-digit codes in an authenticator app.
- **Bearer token:** a secret string sent in the `Authorization` header to prove who you are.
- **Flyway:** applies versioned SQL files to the database and remembers which ran.
- **CORS:** the browser rule that only lets a page call an API from an allowed origin.
- **Multipart upload:** one HTTP request carrying both JSON and file bytes.
- **Prompt injection:** hiding instructions inside a document hoping the AI obeys them.
- **SHA-256 fingerprint:** a fixed-length summary of text; any change gives a different value.
- **JSON:** the text format Claude is asked to answer in, so our code can read it reliably.
