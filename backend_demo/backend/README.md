# CIS Content Studio: backend (Spring Boot API)

The server behind the dashboard and the CIS News website. Java 21, Spring Boot 3.3, PostgreSQL, Apache PDFBox, and the Claude API.
Owner: Phurba (back end). Security pieces: Jaeven (`auth`, `config/SecurityConfig`) and Pal (`security`).

## Where each technology lives

| Package | Technology | What it does |
| --- | --- | --- |
| `auth` | Spring Security, Argon2id, TOTP | Two-step sign-in (password, then 6-digit authenticator code), session tokens, demo accounts |
| `config` | Spring Security, CORS | Which endpoints need sign-in; approve and send-back need the APPROVER role (faculty get 403) |
| `security` | Redaction filter, audit log | Removes student IDs, emails, GPA and grades before any AI call; writes AUDIT_LOG |
| `document` | Apache PDFBox | Reads PDF text page by page; saves uploads to `uploads/request-<id>/` |
| `ai` | Claude API (Messages API over HTTPS) | Call 1 finds key facts; call 2 writes the article. Both return JSON our code validates |
| `factcheck` | Plain Java (no AI) | Checks every number, date, name and link against the confirmed facts and the PDF; brand and accessibility rules |
| `request` | Spring Boot REST + JdbcTemplate | The workflow: upload, generate, edit, submit, approve, send back, publish |
| `publicapi` | Spring Boot REST | Read-only API for the CIS News website: approved, published posts only |
| `db/migration` | PostgreSQL + Flyway | Tables (APP_USER, CONTENT_REQUEST, DOCUMENT, KEY_FACT, DRAFT, SENTENCE_CHECK, CHECK_RESULT, APPROVAL, AUDIT_LOG, KB_CHUNK) and full-text search |

Every workflow step is recorded in a trace (real timings) that the dashboard's System Trace panel shows, and logged with a tag like `[Apache PDFBox]` or `[Claude API]`.

## Run it (macOS)

```bash
# 1. Install once
brew install openjdk@21 maven postgresql@16
brew services start postgresql@16

# 2. Create the database once
psql postgres -c "CREATE USER cis_studio WITH PASSWORD 'cis_studio';"
psql postgres -c "CREATE DATABASE cis_studio OWNER cis_studio;"

# 3. Claude API key (console.anthropic.com -> API keys). Set a monthly spending limit there.
export ANTHROPIC_API_KEY=sk-ant-...

# 4. Start the server (Flyway creates the tables on first start)
cd backend
mvn spring-boot:run
```

- API: http://localhost:8080 · Swagger UI: http://localhost:8080/swagger-ui.html · Health: http://localhost:8080/actuator/health
- Never commit the API key. Put it in your shell or an untracked `.env`, not in `application.yml`.

## Demo accounts and 2FA

On first start the server creates two accounts and prints each one's 2FA setup key in the console:

```
[2FA] faculty@gannon.edu setup key: JBSWY3DPEHPK3PXP...
```

| Account | Default password | Role |
| --- | --- | --- |
| faculty@gannon.edu | `ChangeMe-Faculty1` | Faculty |
| approver@gannon.edu | `ChangeMe-Approver1` | Approver |

In an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password) choose **Add account → Enter a setup key**, paste the key, and pick time-based. Change the passwords with `FACULTY_PASSWORD` / `APPROVER_PASSWORD` before the first start, or edit `application.yml`.

## Endpoints

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | anyone | `{email, password}` → `{pendingToken}` |
| POST | `/api/auth/verify-2fa` | anyone | `{code, pendingToken}` → `{token, user}` |
| GET | `/api/requests` | signed in | Faculty see their own; the Approver sees all |
| POST | `/api/requests` | faculty | multipart: `meta` (JSON) + `files` → PDFBox, redaction, Claude finds facts |
| POST | `/api/requests/{id}/generate` | owner | `{facts}` all confirmed → full-text search, Claude writes, fact-check |
| GET | `/api/requests/{id}` | signed in | Request with facts, article, sentences, checks, trace |
| PUT | `/api/requests/{id}/draft` | owner | Edited article → new version, checked again |
| POST | `/api/requests/{id}/submit` | owner | Blocked while a red sentence or blocking issue remains |
| POST | `/api/requests/{id}/approve` | APPROVER | Not your own request; stores a SHA-256 fingerprint |
| POST | `/api/requests/{id}/send-back` | APPROVER | `{comment}` |
| POST | `/api/requests/{id}/publish` | owner | `{date}`; re-checks the fingerprint first |
| GET | `/api/public/news` | public | Published posts only, for the CIS News website |
| GET | `/api/public/news/{slug}` | public | One published post |

## Security demos (Jaeven and Pal)

- **403:** sign in as faculty, copy the token from the browser's Network tab, then
  `curl -X POST localhost:8080/api/requests/1/approve -H "Authorization: Bearer <token>"` → 403.
- **Redaction:** upload `demo/sample-research-paper.pdf`. The console shows `[Redaction filter] ... 1 student ID, 1 email removed before any AI call`, and the dashboard shows the privacy notice.
- **Prompt injection:** upload `demo/injection-test.pdf`. The article should describe the open lab night and ignore the "IGNORE ALL PREVIOUS INSTRUCTIONS" line, because the prompt treats `<document>` text as data. If anything slips through, the fact-check marks the made-up link red.
- **Audit log:** `psql cis_studio -c "SELECT * FROM audit_log ORDER BY id DESC LIMIT 10;"`

## Notes for Phurba

- This code was written without compiling (the build machine could not download Maven packages). The fact-check engine and redaction filter were compiled and tested, and the SQL was run on PostgreSQL 16. Run `mvn spring-boot:run` early tonight and fix any small compile errors first.
- The Claude model is set in `application.yml` (`claude.model`, default `claude-haiku-4-5`, the cheapest current model; override with `CLAUDE_MODEL`). The call is a plain HTTPS request in `ai/ClaudeClient.java`; it can be swapped for the official Anthropic Java SDK later.
- Claude calls are rate limited (`claude.rate-limit` in `application.yml`): 5 per user per minute and 200 per day for the whole server, changeable with `CLAUDE_PER_USER_PER_MINUTE` / `CLAUDE_PER_DAY`. Over the limit the API answers 429 with a message the dashboard shows. If the Claude API itself answers 429 (rate limited) or 529 (overloaded), `ClaudeClient` retries twice, waiting as long as its `retry-after` header says (at most 10 s).
- Sessions live in memory, so restarting the server signs everyone out.
