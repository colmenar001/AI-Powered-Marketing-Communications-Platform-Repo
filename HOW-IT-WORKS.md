# How the CIS Content Studio demo works, click by click

Written for the team (private repo, collaborators only). It describes the Website channel with the Approver step,
as on `main` after PR #19 and the friendlier-error change (`b44ab5b`), plus the Caddy HTTPS setup and security checks added in PR #21. **It contains no passwords, API keys or 2FA secrets. Keep it that way.**
If PR #18 (auto-publish) is merged, sections 8 and 9 change; see section 16.
HTTPS (Caddy) is in section 11 and the security scans (Semgrep, Gitleaks, npm audit) are in section 12.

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
| HTTPS (local) | Caddy 2 reverse proxy with its own local certificate authority | `Caddyfile` (repo root) |
| Security checks | Semgrep (code), Gitleaks (secrets), `npm audit` (packages) | section 12 |

**Optional HTTPS layer.** With Caddy running, the browser talks to Caddy over HTTPS and Caddy forwards to the same
servers over plain HTTP on this Mac (section 11):

```
 Browser --HTTPS--> Caddy (:443) --HTTP--> Vite 5173 / 5174  and  Spring Boot 8080
 https://localhost        |  https://localhost      -> dashboard,  /api/* -> API
 https://news.localhost   |  https://news.localhost -> news site,  /api/public/* -> API
```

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
4. **Optional, for HTTPS:** start the frontends with `npm run dev -- --mode https` (they then call the HTTPS addresses),
   and start Caddy with `caddy run --config Caddyfile`. Check it is running with section 11.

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

## 11. HTTPS with Caddy

[Caddy](https://caddyserver.com) is a **reverse proxy**: a program that stands in front of other servers, accepts the
browser's connection, and passes requests on. Ours does three jobs: it speaks **HTTPS** to the browser, it routes by
address, and it adds a few safety headers. The apps behind it are unchanged. Its whole configuration is the `Caddyfile`
at the repo root.

### What happens to one request

```
1. Browser opens https://localhost
2. TLS handshake: Caddy answers with a certificate for "localhost", signed by Caddy's own local certificate
   authority ("tls internal"). If your Mac trusts that authority (caddy trust), the padlock is clean.
3. Everything after that is encrypted: the URL path, headers, your password, the Bearer token, the JSON.
4. Caddy decrypts it and looks at the host and path:
     https://localhost       /api/*              -> Spring Boot  localhost:8080
     https://localhost       /actuator/health*   -> Spring Boot  localhost:8080
     https://localhost       anything else       -> dashboard    localhost:5173 (Vite)
     https://news.localhost  /api/public/*       -> Spring Boot  localhost:8080
     https://news.localhost  anything else       -> news site    localhost:5174 (Vite)
5. Caddy forwards it as plain HTTP on this Mac, gets the answer, adds headers
   (X-Content-Type-Options, X-Frame-Options, Referrer-Policy; removes the Server header),
   and sends it back to the browser encrypted.
```

- **Why the CORS list in the backend did not need to change.** In `--mode https` the dashboard calls `https://localhost/api/...`
  (its own address) and the news site calls `https://news.localhost/api/...`, so the browser treats each as same-origin.
  The files that set this are `frontend_demo/*/.env.https`. **There is one catch:** the browser still sends an
  `Origin: https://localhost` header, and Spring Boot only sees plain HTTP from Caddy, so it would call that
  header cross-origin and answer `403 Invalid CORS request`. The `Caddyfile` therefore removes the `Origin` header
  on requests to the backend (`header_up -Origin`, in the `(backend)` snippet). Without it, every sign-in from the
  HTTPS page fails with "Request failed with status code 403".
  **Trade-off:** this removes Spring's `Origin`-based 403 for every request that comes through Caddy, so the CORS allow-list no longer
  guards the HTTPS path. That is acceptable here because sign-in state is a bearer token in an `Authorization` header, not a cookie
  (`TokenFilter`, stateless sessions), so another website cannot attach your token, and Caddy adds no CORS response headers, so
  the browser still stops other sites from reading the answers. It would **not** be acceptable if the app ever moved to cookie sessions.
  Keep every route to the backend on the `(backend)` snippet. The cleaner long-term fix is `server.forward-headers-strategy: framework`
  in the backend, so Spring honours Caddy's `X-Forwarded-Proto` and `X-Forwarded-Host` and sees the request as same-origin (not yet tried).
- **The public site is fenced in.** On `news.localhost` only `/api/public/*` reaches the backend. A request to
  `/api/auth/login` or `/api/requests` there never gets to Spring Boot.
- **What HTTPS protects.** Passwords, the 2FA code, session tokens and article text are encrypted in transit.
  Without it, anyone on the same network path could read them. (On one laptop the risk is small; this is the habit and
  the evidence the design needs for a real deployment.)
- **What it does not do.** The hop from Caddy to the apps is plain HTTP, but it never leaves this Mac. The old plain
  ports (5173, 5174, 8080) stay open too. The certificate is a development certificate, not a public one.
- **The "Open CIS Content Studio" button** on the news home page follows `VITE_STUDIO_URL` (default `http://localhost:5173`;
  `news-site/.env.https` sets `https://localhost`), so in `--mode https` it stays on HTTPS.
- **Why there is no HSTS header.** Browsers apply HSTS per host and ignore the port, so it would force
  `http://localhost:5173` and `http://localhost:8080` to HTTPS and break the plain-HTTP demo.

### Trusting the local certificate authority (once)

Caddy creates its authority the first time it runs (`~/Library/Application Support/Caddy/pki/authorities/local/root.crt`).
Your Mac only trusts it after `caddy trust`, which needs your Mac password. **Run it in a normal Terminal window**:
it needs sudo access, so make sure to run it directly in a terminal where you can enter your password. Firefox has its own store (`brew install nss`, then `caddy trust` again). Until it is trusted,
everything works but the browser shows a certificate warning.

### How to know whether Caddy is running

| Check | Command | Caddy is up when... | If it is down |
|---|---|---|---|
| Process | `pgrep -l caddy` | prints a line such as `63546 caddy` | prints nothing |
| Ports | `lsof -iTCP:443 -sTCP:LISTEN -n -P` | shows `caddy` listening on `*:443` | no output (also `:80` and `127.0.0.1:2019`) |
| End to end | `curl -sk https://localhost/actuator/health` | `{"status":"UP",...}` | no output / `000` (Caddy down), or an error page `502` (Caddy up, **backend** down) |
| Admin API | `curl -s localhost:2019/config/` | prints the active config as JSON | connection refused |
| Browser | open `https://localhost` | the dashboard, with a padlock once trusted | "can't connect" (Caddy down) or `502 Bad Gateway` (an app behind it is down) |

`caddy validate --config Caddyfile` only checks that the file is correct. It does **not** tell you whether Caddy is running.
`-k` in the `curl` lines skips certificate trust, so the check works before `caddy trust`.

### Start, stop, reload

| Do this | Command (from the repo root) |
|---|---|
| Run in the foreground, with logs; Ctrl+C stops it | `caddy run --config Caddyfile` |
| Run in the background | `caddy start --config Caddyfile` |
| Stop a background Caddy | `caddy stop` |
| Apply edits to the `Caddyfile` without stopping | `caddy reload --config Caddyfile` |
| Check the file | `caddy validate --config Caddyfile` |

Caddy needs ports **80, 443 and 2019** on this Mac. If another program holds one, Caddy fails to start and says which.
Vite listens on IPv6 (`[::1]`) here, which is why the `Caddyfile` says `localhost:5173` and not `127.0.0.1:5173`.
Vite always prints its own `http://localhost:5173/` line; in `--mode https` it adds an `HTTPS: https://localhost` line.
Open the HTTPS one.

---

## 12. Security checks we run (Semgrep, Gitleaks, npm audit)

Three free tools, each looking at something different. None of them runs the app.

| Tool | Looks at | Command (repo root unless noted) | Result on 2026-11-04 |
|---|---|---|---|
| **Semgrep** (static analysis) | our own Java and React code, for risky patterns: SQL built from strings, hard-coded secrets, unsafe HTML, weak crypto | `semgrep scan --metrics=off --config p/java --config p/javascript --config p/react --config p/owasp-top-ten --config p/secrets --exclude node_modules --exclude target --exclude dist --exclude dist-preview --exclude uploads --exclude .vite backend_demo frontend_demo` | **0 findings**: 196 rules on 77 files (23 Java, 28 JSX) |
| **Gitleaks** (secret scan) | every commit on every branch, and the files on disk, for API keys, tokens and passwords | `gitleaks git --log-opts="--all" --redact --no-banner` and `gitleaks dir . --redact --no-banner --max-target-megabytes 5` | **0 leaks** in 28 commits and in the working folder |
| **npm audit** (dependency check) | the third-party JavaScript packages, against a database of known vulnerabilities | `cd frontend_demo/dashboard && npm audit` (and the same in `news-site`) | dashboard **6** (5 high, 1 moderate), news site **5** (4 high, 1 moderate), none critical |

### How to read each result

- **Semgrep** prints each finding with a rule name, a file and line, and a severity. Zero findings means none of the
  rules matched. It does **not** mean "secure". Open the file at the line, decide if it is real or a false alarm, fix it,
  and run again. To suppress a false alarm, put `// nosemgrep: <rule-id>` on the line, with a comment saying why.
- **Gitleaks** prints a `RuleID`, file, commit and a redacted secret (`--redact` keeps the real value off your screen
  and out of logs). If it ever finds a real key, **rotate the key first** (create a new one, revoke the old one), then
  deal with the git history. Deleting the file is not enough: the secret is still in the old commit.
- **npm audit** lists each vulnerable package, its severity, the version that fixes it, and whether the fix is a
  breaking (major version) jump. Check whether the package ships to the browser (`dependencies`) or only runs while
  developing (`devDependencies`). Do not run `npm audit fix --force` blindly; update one package at a time and re-run the demo.

### What the 2026-11-04 `npm audit` found

| Package | Used in | Kind | Severity | Fix |
|---|---|---|---|---|
| `axios` | dashboard | runtime (ships to the browser) | high | `axios@1.21.0` (same major version) |
| `react-router-dom` | both | runtime | high | `6.30.6` (same major version) |
| `vite` / `esbuild` | both | dev server only | high / moderate | `vite@5.4.21` (installed: 5.4.8, pinned exactly in `package.json`, so this is an upgrade) |

The `vite`/`esbuild` advisories mean any website can send requests to a **running dev server** and read the answer, so
avoid browsing untrusted sites while `npm run dev` is up. The built site does not contain Vite. Exploitability was not tested.

### How we know the scanners work

An empty result can also mean a broken scan, so each tool was tested against a planted problem: Semgrep flags a Java line
that builds SQL by string concatenation, and Gitleaks detects a correctly shaped fake Anthropic key in a scratch repo
(an earlier badly shaped fake was **not** detected, which is a reminder that these tools match known key formats).

### What none of these catch

The regex-based student-data filter, no real virus scan on uploads, the
logic risks in the PR #18 review, and vulnerabilities in the **Java** dependencies (Spring, PDFBox, Bouncy Castle). For
those: manual review and tests (section 13 lists what is still a stand-in), OWASP Dependency-Check (`mvn org.owasp:dependency-check-maven:check`), or
Semgrep's supply-chain scan after `semgrep login`. Run all three tools before a demo or a release.

---

## 13. What is real security and what is a demo stand-in

Real in this code:
- API key only on the server; browser never sees it.
- Argon2id password hashes; TOTP 2FA; session tokens are random and expire (8 h).
- Role checks enforced on the server (approve / send-back), not just hidden buttons; no self-approval.
- Student data is removed **before** any text goes to Claude, and the finished article is checked again.
- Document text is wrapped in `<document>` tags and the prompt tells the model never to follow instructions inside
  it (prompt-injection defence; `demo_files/injection-test.pdf` tests this). This lowers the risk, it does not remove it.
- Claude's output is parsed as JSON and validated, then **checked by non-AI code** before anyone can approve it.
- Rate limits protect the API bill. Every action is audit-logged. CORS only allows the two dashboard origins.
- With Caddy running, browser traffic is encrypted with TLS (section 11), and the public news host can only reach the read-only news API.
- Code, history and dependencies are scanned with Semgrep, Gitleaks and `npm audit` (section 12).

Stand-ins and limits (be honest about these in the demo):
- `scan_result = 'type-checked'` means the file's first bytes match its extension (a renamed .exe is rejected). **It is not a virus scan**; no malware engine runs (ClamAV would be the next step).
- The redactor is a set of regular expressions (student ID, email, phone, SSN, date of birth, GPA, grades), not a full PII engine. It does not find names. The design names Microsoft Presidio.
- Sessions, pending tokens and the AI rate-limit counters are stored in PostgreSQL (`auth_session`, `claude_call`), so a restart no longer signs people out or resets the limits. Session tokens are stored only as SHA-256 hashes. `POST /api/auth/logout` ends a session.
- Login lockout: 5 wrong passwords or 2FA codes within 15 minutes lock that email for 15 minutes (`LoginThrottle`). The lock itself is in memory, so a restart unlocks.
- CSRF protection is off. That is acceptable here because auth uses a bearer header, not cookies.
- No email, no social posting, no real header-image rendering; the template preview is drawn in the browser.
- PDF, DOCX, PPTX (one page per slide) and TXT are read. JPG/PNG upload as supporting files but no text is read from images (no OCR).
- HTTPS uses a **development certificate** from Caddy's local authority, only on this Mac. The plain ports 5173, 5174 and 8080 stay open but only on this Mac (the API binds to 127.0.0.1, set `SERVER_ADDRESS` to change it), and Caddy-to-app traffic is plain HTTP on localhost.
- `npm audit` after the 2026-11-18 fixes: axios, react-router-dom, vite 5.4.21 and esbuild (override to 0.25.12) are fixed. One high finding remains, `picomatch` via `vite-plugin-singlefile`; it only runs at build time, not in the shipped site.

---

## 14. Watching it happen yourself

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
- **Is Caddy running, and what is it forwarding?** Use the table in section 11 (`pgrep -l caddy`,
  `curl -sk https://localhost/actuator/health`). In the browser's Network tab, the requests go to `https://localhost/api/...`.

---

## 15. Errors you may see, and why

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
| `ERR_CONNECTION_REFUSED` on `https://localhost` | Caddy is not running (section 11) |
| `502 Bad Gateway` on `https://localhost` | Caddy is running but the dashboard (5173) or backend (8080) behind it is not |
| Certificate warning / `ERR_CERT_AUTHORITY_INVALID` | `caddy trust` has not been done on this Mac (run it in a normal Terminal) |
| Network errors, or "blocked: mixed content", on an HTTPS page | the frontend was started without `--mode https`, so it calls `http://localhost:8080` |
| "Request failed with status code 403" on sign-in at `https://localhost` | the backend rejected the browser's `Origin` header (`403 Invalid CORS request`, no JSON message, so the UI shows the generic text). Test it like a browser would: `curl -sk -o /dev/null -w "%{http_code}\n" -X POST https://localhost/api/auth/login -H "Origin: https://localhost" -H "Content-Type: application/json" -d '{}'`. **401** is healthy (the `Origin` header is removed before Spring sees it); **403** means it still reaches Spring, so run `caddy reload --config Caddyfile` from the repo root and test again. Also happens if an old tab still calls `http://localhost:8080`: hard-refresh it |

---

## 16. Differences if PR #18 ("auto-publish") is merged

PR #18 removes the Approver step for the Website channel: Submit would publish directly. The `In review` and
`Approved` screens, the review queue, and the fingerprint approval step would go away. Code review of that PR found
risks (no transaction around submit, an over-broad link pattern, yellow "unclear" sentences publishing unreviewed,
stranded in-review requests). Update sections 8 and 9 here when it lands.

---

## 17. Demo day checklist

- Run `mvn test` in `backend_demo/backend` (25 tests: fact checker, redactor, lockout, file reading, approval rules). The same tests, plus builds, `npm audit` and Gitleaks, run on every PR in `.github/workflows/ci.yml`.
- The backend now applies migration V2 on first start (adds `auth_session` and `claude_call`).
- PostgreSQL running (`pg_isready`), backend on 8080, dashboard 5173, news site 5174.
- Use `demo_files/sample-research-paper.pdf` with content type **Research paper**. The Messi biography does not fit that type.
- Start the backend with **Java 21** (`export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home`). This Mac has several JDKs.
- Internet access is required (Claude API). Allow about 5 to 15 seconds for each of the two Claude calls.
- Authenticator app holds a TOTP entry for each demo account; the phone and Mac clocks are correct.
- A run uses 2 Claude calls, so the 5-per-minute limit is fine unless you click repeatedly.
- Back up first: `pg_dump -U cis_studio -h localhost cis_studio > backup.sql` (keep the file out of git).
- **If presenting over HTTPS:** `caddy trust` done once in a normal Terminal; both frontends started with `npm run dev -- --mode https`;
  `caddy run --config Caddyfile` running; `curl -sk https://localhost/actuator/health` says UP; open `https://localhost`, not `http://localhost:5173`.
  Sign in again there, because sessions are per address.
- Before presenting, re-run the section 12 scans if the code or packages changed, and do not browse untrusted sites while `npm run dev` is up.

## 18. Glossary

- **Argon2id:** a password-hashing function designed to be slow and memory-heavy to resist guessing.
- **TOTP:** time-based one-time password; the 6-digit codes in an authenticator app.
- **Bearer token:** a secret string sent in the `Authorization` header to prove who you are.
- **Flyway:** applies versioned SQL files to the database and remembers which ran.
- **CORS:** the browser rule that only lets a page call an API from an allowed origin.
- **Multipart upload:** one HTTP request carrying both JSON and file bytes.
- **Prompt injection:** hiding instructions inside a document hoping the AI obeys them.
- **SHA-256 fingerprint:** a fixed-length summary of text; any change gives a different value.
- **JSON:** the text format Claude is asked to answer in, so our code can read it reliably.
- **Reverse proxy:** a server that accepts requests on behalf of other servers and forwards them (Caddy, here).
- **TLS / HTTPS:** the encryption layer that makes a web connection private; the padlock in the browser.
- **Certificate authority (CA):** the party that vouches for a certificate. Caddy runs a private one for this Mac, so the browser only trusts it after `caddy trust`.
- **Mixed content:** an HTTPS page calling an HTTP address; browsers block it.
- **SAST (static analysis):** reading source code for risky patterns without running it (Semgrep).
- **CVE / advisory:** a public record of a known vulnerability in a package; `npm audit` matches your packages against them.
