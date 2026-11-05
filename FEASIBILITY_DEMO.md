# CIS Content Studio: feasibility demo (CIS 457)

This page is the run-and-operate guide. `HOW-IT-WORKS.md` explains what happens behind every click, including HTTPS (section 11) and the security scans (section 12).

Three apps that run together on one laptop for the Website channel:

| Folder | What | Tech | Port | Owner |
| --- | --- | --- | --- | --- |
| `frontend_demo/dashboard/` | Faculty and Approver dashboard | React + Vite, Material UI | 5173 | Victoria |
| `frontend_demo/news-site/` | Public Gannon CIS News website | React + Vite, hand-coded CSS | 5174 | Victoria |
| `backend_demo/backend/` | REST API, workflow, fact-check, Claude calls | Java 21, Spring Boot, PostgreSQL, PDFBox, Claude API | 8080 | Phurba (security: Jaeven, Pal) |
| `demo_files/` | Sample research paper and prompt-injection test PDF | | | |
| `Caddyfile` | HTTPS in front of the three apps (local only) | Caddy 2 | 443 | |

## Run the whole system

```bash
# 0. PostgreSQL must be running (see "Accessing the database" below)
brew services start postgresql@16

# 1. Backend (see backend_demo/backend/README.md for one-time setup: Java 21, Maven, PostgreSQL, API key)
#    This Mac has several JDKs, so pin Java 21 first.
export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
cd backend_demo/backend && export ANTHROPIC_API_KEY=sk-ant-... && mvn spring-boot:run

# 2. Dashboard, connected to the backend
cd frontend_demo/dashboard && npm install && printf 'VITE_USE_MOCK=false\nVITE_API_URL=http://localhost:8080\n' > .env && npm run dev

# 3. CIS News website, connected to the backend
cd frontend_demo/news-site && npm install && cp .env.example .env && npm run dev
```

Open http://localhost:5173 (dashboard) and http://localhost:5174 (news site).
Each app also runs alone on sample data with `VITE_USE_MOCK=true`.
For HTTPS instead of plain HTTP, see "Running over HTTPS with Caddy" below.

## The demo path

1. Sign in as faculty@gannon.edu (password + authenticator code).
2. New request → Website → guided questions → template → **Use the sample paper**.
3. Watch the System Trace: PDFBox reads it, the redaction filter removes the student ID and email, Claude finds the key facts. Confirm them.
4. Create my posts: PostgreSQL full-text search finds the faculty profile, Claude writes the article, the Java fact-check colors every sentence.
5. Edit text: change "2026" to "2025" and save. The sentence turns red and Submit locks. Click "Use the date from my paper", then submit.
6. Sign in as approver@gannon.edu → Review queue → Approve (SHA-256 fingerprint).
7. Sign in as faculty again → Publish now → refresh the CIS News site: the article is live.

The sample paper and its author, journal and results are fictional.
Use `demo_files/sample-research-paper.pdf` with content type **Research paper**. A document that does not fit the chosen content type (for example a biography) makes Claude answer without JSON, and the dashboard shows "Claude could not turn this document into a post."

---

## Accessing the database

All data (requests, drafts, facts, approvals, audit log, accounts) is in one local PostgreSQL 16 database. It is on this machine only: it is not in git, not on GitHub, and not backed up anywhere unless you do it yourself.

| | |
| --- | --- |
| Host / port | `localhost` / `5432` |
| Database | `cis_studio` |
| User | `cis_studio` |
| Password | the demo default in `backend_demo/backend/src/main/resources/application.yml` (`DB_PASSWORD`). Override it with the `DB_PASSWORD` environment variable. Do not write the real password in this repo. |
| Server files | `/opt/homebrew/var/postgresql@16` (outside the repo) |
| Uploaded PDFs | `backend_demo/backend/uploads/request-<id>/` (on disk, not in the database) |

**Start, stop, check**

```bash
brew services start postgresql@16     # start (and start at login)
brew services stop postgresql@16      # stop
pg_isready                            # prints "accepting connections" when it is up
```

**Open a SQL shell**

```bash
psql -U cis_studio -h localhost cis_studio
```

Inside `psql`: `\dt` lists tables, `\d content_request` shows one table's columns, `\x` turns vertical output on and off, `\q` quits.
A graphical client (TablePlus, DBeaver, pgAdmin) works with the same host, port, database and user.

**Useful queries**

```sql
SELECT id, status, title, publish_on FROM content_request ORDER BY id;        -- every request and its status
SELECT * FROM audit_log ORDER BY id DESC LIMIT 10;                            -- who did what, newest first
SELECT version, created_by, headline FROM draft WHERE request_id = 4;         -- draft versions (claude vs an editor)
SELECT fact_key, fact_value, confirmed FROM key_fact WHERE request_id = 4;    -- the confirmed facts
SELECT status, text, source FROM sentence_check
  WHERE draft_id = (SELECT max(id) FROM draft);                               -- fact-check colour per sentence
SELECT email, role FROM app_user;                                             -- accounts (hashes and 2FA secrets are in the same table: never share them)
```

**One-off command without opening a shell:** `psql -U cis_studio -h localhost cis_studio -c '\dt'`

**Back up and restore** (do this before a demo; keep the file out of git)

```bash
pg_dump -U cis_studio -h localhost cis_studio > backup.sql
psql -U cis_studio -h localhost cis_studio < backup.sql    # restore into an empty database
```

**Take a post off CIS News:** `UPDATE content_request SET status = 'Draft' WHERE id = 4;`

**Start from scratch** (deletes everything; the backend rebuilds the tables on its next start and recreates the two demo accounts with the default passwords from `application.yml`):

```bash
dropdb -U cis_studio -h localhost cis_studio && createdb -U cis_studio -h localhost cis_studio
```

If a login stops working after a reset, remember that existing accounts keep their stored password hash; the defaults only apply when an account is created.

---

## Running over HTTPS with Caddy

[Caddy](https://caddyserver.com) sits in front of the three apps and serves them over HTTPS with certificates from its own local certificate authority. The apps themselves are unchanged.

```
https://localhost       -> dashboard (Vite :5173);  /api/* and /actuator/health -> Spring Boot :8080
https://news.localhost  -> CIS News (Vite :5174);   /api/public/* only            -> Spring Boot :8080
```

Each site sends its API calls to its own address, so the browser sees one origin per app and the backend's CORS list does not need to change. Spring Boot only sees plain HTTP from Caddy, though, so it would reject the browser's `Origin: https://localhost` header with `403 Invalid CORS request`; the `Caddyfile` removes that header on requests to the backend (`header_up -Origin`). This is safe here because sign-in uses a bearer token in a header, not cookies; keep every backend route on the `(backend)` snippet, and see `HOW-IT-WORKS.md` section 11 for the trade-off and the cleaner long-term fix. The public news host can only reach the read-only news API; a request to sign-in or the request endpoints on that host never reaches the backend.

**One-time setup**

```bash
brew install caddy
caddy trust          # installs Caddy's local root certificate in the macOS keychain (asks for your Mac password)
# Firefox uses its own certificate store: brew install nss, then run `caddy trust` again.
```

Without `caddy trust` everything works but the browser shows a certificate warning, because the certificate comes from a local authority only your Mac knows.

**Each time**

```bash
# 1. PostgreSQL and the backend as above (http://localhost:8080 keeps working too)
# 2. Start the two frontends in "https" mode, so they call the HTTPS addresses instead of http://localhost:8080
cd frontend_demo/dashboard && npm run dev -- --mode https
cd frontend_demo/news-site && npm run dev -- --mode https
# 3. Start Caddy from the repo root (leave it running)
caddy run --config Caddyfile
```

Open **https://localhost** (dashboard) and **https://news.localhost** (news site).

- `--mode https` loads `.env.https` in each frontend (`VITE_API_URL=https://localhost` and `https://news.localhost`). Without it an HTTPS page would try to call `http://localhost:8080` and the browser would block it as mixed content.
- Validate the config any time: `caddy validate --config Caddyfile`. Reload after edits: `caddy reload --config Caddyfile`. Stop: Ctrl+C, or `caddy stop`.
- Tokens are stored per address, so sign in again on `https://localhost` (a session from `http://localhost:5173` does not carry over).
- The "Open CIS Content Studio" button on the news home page follows `VITE_STUDIO_URL`. It defaults to `http://localhost:5173`, and `news-site/.env.https` sets it to `https://localhost`, so in `--mode https` the button stays on HTTPS.
- The plain ports (5173, 5174, 8080) are still open on this Mac. To make the backend reachable only through Caddy, start it with `SERVER_ADDRESS=127.0.0.1`.
- No `Strict-Transport-Security` header is sent on purpose: browsers apply HSTS per host and ignore the port, so it would force `http://localhost:5173` and `:8080` to HTTPS and break the plain-HTTP demo.
- Caddy's local certificate is for development only. A real deployment would use a real domain, where Caddy gets a public certificate automatically.

### How to tell whether Caddy is running

| Check | Command | Caddy is up when... | If it is down |
| --- | --- | --- | --- |
| Process | `pgrep -l caddy` | prints a line like `63546 caddy` | prints nothing |
| Ports | `lsof -iTCP:443 -sTCP:LISTEN -n -P` | shows `caddy` on `*:443` (it also holds `:80` and `127.0.0.1:2019`) | no output |
| End to end | `curl -sk https://localhost/actuator/health` | `{"status":"UP",...}` | no output or `000`: Caddy is down. An error page / `502`: Caddy is up but the **backend** is down |
| News API | `curl -sk https://news.localhost/api/public/news` | the published posts as JSON | same as above |
| Admin API | `curl -s localhost:2019/config/` | prints Caddy's active config as JSON | connection refused |
| Browser | open `https://localhost` | the dashboard (with a padlock once `caddy trust` is done) | "can't connect" = Caddy down; `502 Bad Gateway` = an app behind it is down |

`curl -k` skips certificate trust, so these checks work before `caddy trust`. `caddy validate --config Caddyfile` only checks that the file is valid; it does **not** tell you whether Caddy is running.

### Start, stop, reload

| Do this | Command (from the repo root) |
| --- | --- |
| Run in the foreground with logs (Ctrl+C stops it) | `caddy run --config Caddyfile` |
| Run in the background | `caddy start --config Caddyfile` |
| Stop a background Caddy | `caddy stop` |
| Apply `Caddyfile` edits without stopping | `caddy reload --config Caddyfile` |

Caddy needs ports 80, 443 and 2019 on this Mac. If another program holds one, Caddy fails to start and names it. If you close the terminal that ran `caddy run`, Caddy stops; use `caddy start` to keep it running in the background.

### If something is wrong

| What you see | Cause and fix |
| --- | --- |
| `ERR_CONNECTION_REFUSED` on `https://localhost` | Caddy is not running. `caddy run --config Caddyfile` |
| `502 Bad Gateway` | Caddy is up, but the dashboard (5173) or backend (8080) is not. Start it. Vite listens on IPv6 here, which is why the `Caddyfile` uses `localhost:5173`, not `127.0.0.1:5173` |
| Certificate warning, `ERR_CERT_AUTHORITY_INVALID` | `caddy trust` is not done. Run it in a **normal Terminal window**: through Claude Code's `!` prompt it fails with "failed to execute sudo", because there is no terminal for the password |
| Sign-in fails with "Request failed with status code 403" on `https://localhost` | the backend rejected the browser's `Origin` header (`403 Invalid CORS request`; the UI shows only the generic text). Test it like a browser: `curl -sk -o /dev/null -w "%{http_code}\n" -X POST https://localhost/api/auth/login -H "Origin: https://localhost" -H "Content-Type: application/json" -d '{}'` should print **401**; 403 means the running Caddy lacks the fix, so run `caddy reload --config Caddyfile` from the repo root after pulling. Then hard-refresh the tab. Also happens if the page still calls `http://localhost:8080` (old tab, or frontend started without `--mode https`) |
| Page loads but sign-in or data fails, "mixed content" in the browser console | the frontend was started without `--mode https`, so it calls `http://localhost:8080`. Restart it with `npm run dev -- --mode https` |
| Signed in on `http://localhost:5173` but logged out on `https://localhost` | normal: sessions are stored per address, so sign in again |

---

## Security scan (Semgrep)

[Semgrep](https://semgrep.dev) is a static analysis tool: it reads the source code and flags risky patterns (SQL built from strings, hard-coded secrets, unsafe HTML, and so on). It does not run the app.

**Run it** (from the repo root; `--metrics=off` stops it sending usage data):

```bash
semgrep scan --metrics=off \
  --config p/java --config p/javascript --config p/react --config p/owasp-top-ten --config p/secrets \
  --exclude node_modules --exclude target --exclude dist --exclude dist-preview --exclude uploads --exclude .vite \
  backend_demo frontend_demo
```

Add `--json -o semgrep-result.json` for a machine-readable report. Semgrep scans the files git tracks, so commit or `git add` new files first.

**Install / update:** `brew install semgrep` (already installed on this Mac), `brew upgrade semgrep`. Check with `semgrep --version`. The rule sets are downloaded from the Semgrep registry each run, so it needs internet.

**How to read the output**
- Each finding shows a **rule name**, the **file and line**, and a **severity** (INFO, WARNING, ERROR). The last line says how many rules ran on how many files.
- **0 findings** means no rule matched. It does not mean the code is secure.
- Open the file at that line and decide: real problem (fix it) or false alarm. To silence a false alarm, put `// nosemgrep: <rule-id>` on that line with a comment saying why.
- Run it again after fixing. Run it before every demo and before merging a big PR.
- If it prints "need more rules?", that is only an offer to `semgrep login` for extra free rules.

**Check the scanner still works** (an empty result can mean a broken scan): create a scratch `Bad.java` that builds SQL by string concatenation, run `semgrep scan --metrics=off --config p/java <folder>`, and confirm it reports `formatted-sql-string`. Delete the scratch file after.


**Result of the last run (2026-11-04, `main` at `b44ab5b`)**

| | |
| --- | --- |
| Rule sets | `p/java`, `p/javascript`, `p/react`, `p/owasp-top-ten`, `p/secrets` (196 rules applied) |
| Files scanned | 77: 23 Java, 28 JSX, 7 JS, plus SQL, YAML, HTML, CSS, JSON and Markdown |
| Findings | **0** |
| Sanity check | the same rules do flag a deliberately bad Java line (SQL built by string concatenation), so the empty result is not a broken scan |

What this does and does not tell you:
- It means none of the 196 known patterns matched. The backend uses parameterised queries (`?` placeholders) throughout, which is why the SQL rules stay quiet.
- It is not a penetration test and it cannot see design problems. Examples it will not catch: no login lockout, sessions held in memory, a regex-based student-data filter, no real virus scan on uploads, and the logic risks found in the PR #18 review (auto-publish with no human gate).
- `semgrep login` unlocks more free registry rules; rerun after significant changes and before the final presentation.
- The `.vite/` cache folders and `node_modules` are excluded on purpose.

---

## Dependency audit (`npm audit`) and secret scan (Gitleaks)

Semgrep reads our own code. These two cover what it does not: vulnerable third-party packages, and secrets committed to git.

### Secret scan: Gitleaks (2026-11-04)

```bash
brew install gitleaks
gitleaks git --log-opts="--all" --redact --no-banner    # every commit on every branch; --redact hides any secret it prints
gitleaks dir . --redact --no-banner --max-target-megabytes 5   # the files on disk now, including uncommitted ones
```

| | |
| --- | --- |
| Git history | all 28 commits on all branches (also checked one commit at a time, because Gitleaks' own "commits scanned" counter said 10): **no leaks** |
| Working folder | 4.4 MB scanned, including uncommitted edits and untracked files: **no leaks** |
| Sanity check | a planted fake Anthropic key in a scratch repo **was** detected, so the clean result is real |

Notes: the API key is read from the `ANTHROPIC_API_KEY` environment variable and never written to a file. The demo passwords in `application.yml` are not flagged by Gitleaks, but they are still weak defaults in a repo: change them before anyone else uses the system. Re-run the scan before every release, and if it ever finds a real key, **rotate the key first**, then clean the history.

### Dependency audit: `npm audit` (2026-11-04)

```bash
cd frontend_demo/dashboard && npm audit
cd frontend_demo/news-site && npm audit
```

| App | Total | Moderate | High | Critical |
| --- | --- | --- | --- | --- |
| dashboard | 6 | 1 | 5 | 0 |
| news-site | 5 | 1 | 4 | 0 |

The direct packages behind them:

| Package | Used in | Kind | Severity | What the advisories describe | Fix |
| --- | --- | --- | --- | --- | --- |
| `axios` (1.0.0 to 1.19.0) | dashboard | runtime (shipped to the browser) | high | SSRF and credential leakage via crafted URLs, `NO_PROXY` bypass, DoS on oversized data, prototype-pollution gadgets, header injection | `axios@1.21.0` (same major version) |
| `react-router-dom` (up to 6.30.2) | both | runtime | high | advisories in `react-router` / `@remix-run/router` | `react-router-dom@6.30.6` (same major version) |
| `vite` / `esbuild` (installed: vite 5.4.8; the advisories cover several vite ranges, up to 6.4.3) | both | dev server only, not in the built site | high / moderate | any website can send requests to the **dev server** and read the response; `server.fs.deny` bypasses | `vite@5.4.21` |

What this means for the demo (not verified by exploiting anything):
- The Vite/esbuild issues only matter **while `npm run dev` is running**. Do not browse untrusted sites while a dev server is up, or run the built site from a static host for the presentation.
- The axios advisories mostly involve attacker-controlled URLs or response data; the dashboard only calls one fixed API address. The risk is low here, but the fix is cheap.
- `npm audit fix --force` is **not** recommended: it makes breaking jumps. Update the three packages above one at a time, then re-run the demo path end to end.

The apps pin **exact** versions in `package.json` (`axios 1.7.7`, `react-router-dom 6.26.2`, `vite 5.4.8`), so these fixes are upgrades to newer patch/minor releases, not downgrades, and npm calls them "outside the stated range" only because of the exact pin.

Suggested follow-up (after the demo, or on a branch tested first), one package at a time: `npm install --save-exact vite@5.4.21` in both apps, `npm install --save-exact react-router-dom@6.30.6` in both, `npm install --save-exact axios@1.21.0` in the dashboard. Run `npm audit` again and click through the demo path after each.

Not covered by any of these tools: the Java dependencies (Spring, PDFBox, Bouncy Castle). Add OWASP Dependency-Check for those (`mvn org.owasp:dependency-check-maven:check`) or `semgrep login` for Semgrep's supply-chain scan.
