# CIS Content Studio — Full System Architecture Guide

**Author:** Phurba (Backend Lead)
**For:** Team Members — Victoria, Jaeven, Pal
**Last Updated:** November 12, 2026

> Related docs: `HOW-IT-WORKS.md` (click-by-click, HTTPS, security scans) and `FEASIBILITY_DEMO.md` (quick start). Never put passwords, API keys or 2FA secrets in any of these files.

---

## Table of Contents

1. [What This Project Is](#1-what-this-project-is)
2. [System Architecture — How the Pieces Connect](#2-system-architecture--how-the-pieces-connect)
3. [Component Breakdown](#3-component-breakdown)
4. [How Components Talk to Each Other (Technical Connections)](#4-how-components-talk-to-each-other-technical-connections)
5. [What We Store in the Database](#5-what-we-store-in-the-database)
6. [End-to-End System Workflow](#6-end-to-end-system-workflow)
7. [Claude API vs Local LLM — Why We Use Claude API](#7-claude-api-vs-local-llm--why-we-use-claude-api)
8. [Security Architecture](#8-security-architecture)
9. [How to Run the System](#9-how-to-run-the-system)
10. [API Endpoints Reference](#10-api-endpoints-reference)
11. [File Structure Reference](#11-file-structure-reference)

Also in section 9: HTTPS with Caddy, the Claude rate limit, how to watch the AI traffic (9b), and the security checks (9c).

---

## 1. What This Project Is

An **AI-powered content management system** for Gannon University's CIS department. It helps faculty turn research papers (PDFs) into polished news articles for the department website — with AI-assisted writing, automated fact-checking, an approval workflow, and built-in security.

**Three apps run together on one machine:**

| App | What It Does | Tech | Port |
|-----|-------------|------|------|
| Dashboard | Faculty & Approver interface | React + Vite + Material UI | 5173 |
| News Site | Public-facing CIS News website | React + Vite + CSS | 5174 |
| Backend API | REST API, workflow, AI, fact-check | Java 21, Spring Boot, PostgreSQL | 8080 |

---

## 2. System Architecture — How the Pieces Connect

```text
 ┌──────────────────────────┐       ┌──────────────────────────┐
 │   DASHBOARD (React)      │       │   NEWS SITE (React)      │
 │   localhost:5173          │       │   localhost:5174          │
 │                          │       │                          │
 │   - Faculty uploads PDF  │       │   - Public reads articles│
 │   - Approver reviews     │       │   - No login needed      │
 │   - System Trace panel   │       │   - Search published news│
 └────────────┬─────────────┘       └────────────┬─────────────┘
              │                                  │
              │  HTTP + Bearer Token             │  HTTP (no auth)
              │  (Axios calls)                   │  (Axios calls)
              │                                  │
              ▼                                  ▼
 ┌─────────────────────────────────────────────────────────────┐
 │              SPRING BOOT BACKEND (Java 21)                  │
 │              localhost:8080                                  │
 │                                                             │
 │  ┌─────────┐ ┌──────────┐ ┌───────────┐ ┌───────────────┐  │
 │  │  Auth   │ │ Request  │ │ FactCheck │ │  Public API   │  │
 │  │ Module  │ │ Workflow │ │  Engine   │ │   Module      │  │
 │  │(2FA,   │ │(upload,  │ │(sentence  │ │(serves news   │  │
 │  │tokens) │ │generate, │ │by sentence│ │to public site)│  │
 │  │        │ │approve)  │ │checking)  │ │               │  │
 │  └─────────┘ └────┬─────┘ └───────────┘ └───────────────┘  │
 │                   │                                         │
 │  ┌────────────┐  ┌┴──────────┐  ┌──────────────┐           │
 │  │  Redactor  │→ │  Claude   │  │  PdfReader   │           │
 │  │ (removes   │  │  Client   │  │ (Apache      │           │
 │  │ student    │  │ (HTTPS    │  │  PDFBox)     │           │
 │  │ PII data)  │  │  calls)   │  │              │           │
 │  └────────────┘  └─────┬─────┘  └──────────────┘           │
 └─────────────────────────┼───────────────────────────────────┘
              │            │
              ▼            ▼
 ┌────────────────┐  ┌───────────────────────┐
 │  PostgreSQL    │  │  Anthropic Claude API  │
 │  Database      │  │  (External Cloud)      │
 │  Port 5432     │  │                        │
 │                │  │  api.anthropic.com     │
 │  10 tables     │  │  claude-haiku-4-5      │
 │  storing all   │  │                        │
 │  app data      │  │  Two AI calls:         │
 │                │  │  1. Extract facts      │
 └────────────────┘  │  2. Write article      │
                     └───────────────────────┘
```

### How Data Flows Through the System

```text
Faculty uploads PDF
       │
       ▼
[PdfReader] ── Apache PDFBox reads text page by page
       │
       ▼
[Redactor] ── Strips student IDs, emails, GPAs, grades
       │
       ▼
[ClaudeClient] ── AI Call #1: Extract key facts (title, authors, findings)
       │
       ▼
[PostgreSQL] ── Saves request, document, and extracted facts
       │
       ▼
Faculty confirms/corrects facts in Dashboard
       │
       ▼
[PostgreSQL full-text search] ── Finds background info from KB_CHUNK table
       │
       ▼
[ClaudeClient] ── AI Call #2: Writes the article using facts + background
       │
       ▼
[FactChecker] ── Checks every sentence against source (green/yellow/red)
       │
       ▼
[PostgreSQL] ── Saves draft, sentence checks, validation results
       │
       ▼
Faculty reviews, edits, submits
       │
       ▼
Approver reviews, approves (SHA-256 fingerprint created)
       │
       ▼
Faculty publishes → article appears on News Site
```

---

## 3. Component Breakdown

### A. Dashboard (Victoria)

**Location:** `frontend_demo/dashboard/`
**What it does:** The main interface for faculty and approvers.

- **Faculty** can: create a new request, upload PDFs, confirm facts, generate articles, edit text, submit for review, publish
- **Approver** can: see all pending requests, approve or send back with comments
- **System Trace panel** shows real-time steps: which technology handled each step and how long it took
- **Fact-check colors:** green (supported), yellow (unclear), red (contradicted), gray (no claim)

**Key files:**

- `src/api/index.js` — all API calls to the backend
- `src/api/mock.js` — sample data for offline development
- `src/pages/` — Login, MyRequests, NewRequest, RequestDetail, Approvals

**Environment (.env):**

```ini
VITE_USE_MOCK=false          # true = use sample data, false = call real backend
VITE_API_URL=http://localhost:8080
```

### B. News Site (Victoria)

**Location:** `frontend_demo/news-site/`
**What it does:** Public-facing read-only website showing published articles.

- No login required
- Fetches only published/scheduled posts from the backend
- Gannon branding (maroon #97002E, gold #FBAF3F)

**Key files:**

- `src/api.js` — fetches from `/api/public/news`

### C. Backend API (Phurba, Security: Jaeven & Pal)

**Location:** `backend_demo/backend/`
**What it does:** The brain of the system. Handles everything: auth, file processing, AI calls, fact-checking, workflow, and serving data.

**Java packages and what each one does:**

| Package | Owner | Technology | Purpose |
|---------|-------|-----------|---------|
| `auth` | Jaeven | Spring Security, Argon2id, TOTP | Two-step login (password + 6-digit authenticator code), session tokens |
| `config` | Jaeven | Spring Security, CORS | Which endpoints need login; approve/send-back need APPROVER role |
| `security` | Pal | Regex-based redaction, audit log | Removes student IDs/emails/GPA before AI calls; writes AUDIT_LOG |
| `document` | Phurba | Apache PDFBox | Reads PDF text page by page; saves uploads to `uploads/request-<id>/` |
| `ai` | Phurba | Claude API (HTTPS) | Call 1: extract facts from PDF. Call 2: write article. Both return JSON |
| `factcheck` | Phurba | Plain Java (no AI) | Checks every number, date, name, link against confirmed facts and PDF |
| `request` | Phurba | Spring Boot REST + JdbcTemplate | The full workflow: upload → generate → edit → submit → approve → publish |
| `publicapi` | Phurba | Spring Boot REST | Read-only API for the news site: only published posts |
| `common` | Phurba | Java | Shared utilities: ApiException, Trace |
| `db/migration` | Phurba | PostgreSQL + Flyway | Database schema and full-text search setup |

---

## 4. How Components Talk to Each Other (Technical Connections)

### Dashboard → Backend

- **Protocol:** HTTP REST calls using Axios
- **Authentication:** After login, every request includes `Authorization: Bearer <token>` header
- **CORS:** Backend only accepts requests from `localhost:5173` and `localhost:5174` (set in `SecurityConfig.java`)
- **Data format:** JSON (request bodies and responses)
- **File uploads:** Multipart form data (PDF files + JSON metadata)

### News Site → Backend

- **Protocol:** HTTP REST calls using Axios
- **Authentication:** None required — public endpoints
- **Endpoints used:** `GET /api/public/news` and `GET /api/public/news/{slug}`

### Backend → PostgreSQL Database

- **Protocol:** JDBC (Java Database Connectivity)
- **Library:** Spring JdbcTemplate (plain SQL queries, no ORM like Hibernate)
- **Connection:** `jdbc:postgresql://localhost:5432/cis_studio`
- **Credentials:** user `cis_studio`, password `cis_studio`
- **Migrations:** Flyway runs `V1__init.sql` automatically on startup to create all tables

### Backend → Claude API (Anthropic)

- **Protocol:** HTTPS POST request
- **URL:** `https://api.anthropic.com/v1/messages`
- **Authentication:** `x-api-key` header with the `ANTHROPIC_API_KEY` environment variable
- **Model:** `claude-haiku-4-5` (configurable in `application.yml`)
- **Max tokens:** 1500 per call
- **Response format:** JSON — our code validates it and extracts the content

### Backend Internal Flow

```text
Request comes in from Dashboard
       │
       ▼
SecurityConfig.java ── checks if endpoint needs auth, checks role
       │
       ▼
TokenFilter.java ── validates the Bearer token from the header
       │
       ▼
RequestController.java ── routes to the right method
       │
       ▼
RequestService.java ── business logic (the main workflow file)
       │
       ├──→ PdfReader.java ── extracts text from PDF using PDFBox
       ├──→ Redactor.java ── strips PII before sending to AI
       ├──→ ClaudeClient.java ── calls Claude API over HTTPS
       ├──→ FactChecker.java ── validates sentences against facts
       └──→ JdbcTemplate ── reads/writes PostgreSQL
```

---

## 5. What We Store in the Database

**Database name:** `cis_studio`
**10 tables total.** Here is every table and what each column means:

### Table 1: `APP_USER` — User Accounts

| Column | Type | What It Stores |
|--------|------|---------------|
| id | BIGINT | Auto-generated user ID |
| email | VARCHAR (unique) | Login email (e.g., `faculty@gannon.edu`) |
| name | VARCHAR | Display name (e.g., Dr. Jordan Ellis) |
| role | VARCHAR | FACULTY, APPROVER, or ADMIN |
| password_hash | VARCHAR | Argon2id-hashed password (never stored in plain text) |
| totp_secret | VARCHAR | Secret key for 2FA authenticator app |
| created_at | TIMESTAMP | When the account was created |

### Table 2: `CONTENT_REQUEST` — The Core Workflow Record

| Column | Type | What It Stores |
|--------|------|---------------|
| id | BIGINT | Auto-generated request ID |
| owner_id | BIGINT | FK to APP_USER — who created this request |
| title | VARCHAR | Title of the content request |
| content_type | VARCHAR | Type of content being created |
| channel | VARCHAR | Always 'website' in current version |
| answers | JSON | Faculty's answers to guided questions |
| template | VARCHAR | Selected template |
| status | VARCHAR | Current state: Draft, Needs review, In review, Approved, Sent back, Published, Scheduled |
| publish_on | DATE | When to publish (null = not scheduled) |
| comment | TEXT | Approver's comment if sent back |
| last_trace | JSON | System Trace steps (shown in dashboard) — records each step, technology used, and timing in ms |
| created_at | TIMESTAMP | When request was created |
| updated_at | TIMESTAMP | Last modification time |

### Table 3: `DOCUMENT` — Uploaded PDF Files

| Column | Type | What It Stores |
|--------|------|---------------|
| id | BIGINT | Auto-generated document ID |
| request_id | BIGINT | FK to CONTENT_REQUEST |
| file_name | VARCHAR | Original file name (e.g., research-paper.pdf) |
| file_path | VARCHAR | Server path (e.g., uploads/request-1/research-paper.pdf) |
| content_type | VARCHAR | MIME type (application/pdf) |
| size_bytes | BIGINT | File size |
| scan_result | VARCHAR | Malware scan result (placeholder) |
| page_count | INT | Number of pages in the PDF |
| scrubbed_text | TEXT | Full PDF text AFTER redaction (PII removed) |
| pages_json | JSON | Array of text per page (page 1 text, page 2 text, etc.) |
| removed_count | INT | How many PII items were removed (e.g., "2 items removed") |

### Table 4: `KEY_FACT` — Facts Extracted from PDF by Claude

| Column | Type | What It Stores |
|--------|------|---------------|
| id | BIGINT | Auto-generated fact ID |
| request_id | BIGINT | FK to CONTENT_REQUEST |
| position | INT | Order of the fact (1, 2, 3...) |
| fact_key | VARCHAR | What kind of fact: Title, Authors, Published, Main finding, Link, When, Where |
| fact_value | TEXT | The actual value Claude extracted from the PDF |
| source | VARCHAR | Where in the PDF this was found (e.g., "page 1") |
| confirmed | BOOLEAN | Has the faculty confirmed this fact is correct? |

### Table 5: `DRAFT` — Generated Article Versions

| Column | Type | What It Stores |
|--------|------|---------------|
| id | BIGINT | Auto-generated draft ID |
| request_id | BIGINT | FK to CONTENT_REQUEST |
| version | INT | Auto-incrementing version number (1, 2, 3...) |
| headline | VARCHAR | Article headline (max 70 chars for website) |
| summary | TEXT | Short summary / subheading |
| body | TEXT | Full article body (120-250 words for website) |
| cta | VARCHAR | Call-to-action text (e.g., "Read the full paper") |
| alt_text | VARCHAR | Alt text for the article image (accessibility) |
| created_by | VARCHAR | Who created this version: 'claude' or user's email |
| created_at | TIMESTAMP | When this version was created |

### Table 6: `SENTENCE_CHECK` — Fact-Check Results Per Sentence

| Column | Type | What It Stores |
|--------|------|---------------|
| id | BIGINT | Auto-generated ID |
| draft_id | BIGINT | FK to DRAFT |
| position | INT | Sentence number in the article (1, 2, 3...) |
| text | TEXT | The actual sentence text |
| status | VARCHAR | `supported` (green), `unclear` (yellow), `contradicted` (red), `none` (gray) |
| source | VARCHAR | Which fact or PDF section supports/contradicts this |
| fix_from | TEXT | If contradicted: what the wrong text says |
| fix_to | TEXT | If contradicted: what it should say (auto-correction suggestion) |

### Table 7: `CHECK_RESULT` — Validation Rules

| Column | Type | What It Stores |
|--------|------|---------------|
| id | BIGINT | Auto-generated ID |
| draft_id | BIGINT | FK to DRAFT |
| level | VARCHAR | `ok` (passed), `warn` (warning), `block` (blocks submission) |
| label | TEXT | What was checked: "Headline ≤ 70 chars", "Body 120-250 words", "No student data found", etc. |

### Table 8: `APPROVAL` — Approver Decisions

| Column | Type | What It Stores |
|--------|------|---------------|
| id | BIGINT | Auto-generated ID |
| request_id | BIGINT | FK to CONTENT_REQUEST |
| draft_id | BIGINT | FK to DRAFT — which version was approved |
| approver_id | BIGINT | FK to APP_USER — who approved |
| decision | VARCHAR | `APPROVED` or `SENT_BACK` |
| comment | TEXT | Approver's feedback (required for send-back) |
| fingerprint | VARCHAR | SHA-256 hash of the draft content (proof it wasn't changed after approval) |
| created_at | TIMESTAMP | When the decision was made |

### Table 9: `AUDIT_LOG` — Security Trail

| Column | Type | What It Stores |
|--------|------|---------------|
| id | BIGINT | Auto-generated ID |
| user_email | VARCHAR | Who performed the action |
| action | VARCHAR | What happened: UPLOAD, DRAFT_CREATED, DRAFT_EDITED, SUBMITTED, APPROVED, SENT_BACK, PUBLISHED, SIGN_IN_FAILED |
| detail | TEXT | Extra info (e.g., "request 5", "2 student IDs removed") |
| created_at | TIMESTAMP | When it happened |

### Table 10: `KB_CHUNK` — Knowledge Base for Background Context

| Column | Type | What It Stores |
|--------|------|---------------|
| id | BIGINT | Auto-generated ID |
| source | VARCHAR | Where this info came from (e.g., "CIS Faculty Profiles") |
| heading | VARCHAR | Section heading |
| text | TEXT | The actual content passage |
| tsv | TSVECTOR | PostgreSQL full-text search vector (auto-generated for fast searching) |

**Pre-loaded with 3 passages:** faculty profiles, academic programs, department events. When generating an article, the system searches this table for relevant background info to give Claude more context.

---

## 6. End-to-End System Workflow

Here is exactly what happens at each step, which technology handles it, and where data is stored:

### Step 1: Faculty Logs In

```text
Faculty enters email + password
       │
       ▼
POST /api/auth/login
       │
       ▼
AuthController → checks password against Argon2id hash in APP_USER table
       │
       ▼
Returns {pendingToken} → Dashboard shows 2FA code input
       │
       ▼
Faculty enters 6-digit code from authenticator app
       │
       ▼
POST /api/auth/verify-2fa
       │
       ▼
AuthController → validates TOTP code against totp_secret in APP_USER
       │
       ▼
Creates session in memory (SessionStore.java) → Returns {token, user}
       │
       ▼
Dashboard stores token, uses it in all future requests as:
Authorization: Bearer <token>
```

### Step 2: Faculty Creates New Request + Uploads PDF

```text
Faculty fills guided questions → selects template → uploads PDF
       │
       ▼
POST /api/requests (multipart: meta JSON + PDF file)
       │
       ▼
RequestService.create():
  1. Check role = FACULTY
  2. Validate file (must be PDF, max 20MB)
  3. Save file to uploads/request-{id}/ on disk
  4. PdfReader reads PDF page by page (Apache PDFBox)
  5. Redactor removes student IDs, emails, GPAs, grades
     └── Logged: "1 student ID, 1 email removed before any AI call"
  6. ClaudeClient Call #1: Extract key facts
     └── Sends scrubbed text in <document> tags
     └── Claude returns JSON: {title, authors, published, mainFinding, link, eventDate, eventPlace}
  7. Save to database:
     └── CONTENT_REQUEST (new row, status = "Draft")
     └── DOCUMENT (file info + scrubbed text + page count)
     └── KEY_FACT (one row per extracted fact)
  8. Record System Trace (timing for each step)
```

### Step 3: Faculty Confirms Facts

```text
Dashboard shows extracted facts (title, authors, findings, etc.)
Faculty reviews each one → marks as confirmed or corrects the value
       │
       ▼
KEY_FACT.confirmed = true for each fact
```

### Step 4: Generate Article

```text
Faculty clicks "Create my posts" with confirmed facts
       │
       ▼
POST /api/requests/{id}/generate  {facts: [{key, value, confirmed, source}]}
       │
       ▼
RequestService.generate():
  1. Save confirmed facts to KEY_FACT table
  2. PostgreSQL full-text search on KB_CHUNK table
     └── Finds background passages matching title/authors
     └── Example: finds faculty profile for the paper's author
  3. Build AI instructions:
     └── Gannon naming rules (full name on first mention)
     └── Website constraints (headline ≤70 chars, body 120-250 words)
     └── Confirmed facts + background passages + document text
  4. ClaudeClient Call #2: Write article
     └── Claude returns JSON: {headline, summary, body, cta, altText}
  5. FactChecker validates every sentence:
     └── Compares each sentence against confirmed facts + PDF text
     └── Colors: green (supported), yellow (unclear), red (contradicted), gray (no claim)
  6. Check rules: headline length, word count, author names, student data, alt text
  7. Save to database:
     └── DRAFT (new version)
     └── SENTENCE_CHECK (one row per sentence with color status)
     └── CHECK_RESULT (one row per validation rule)
  8. Record System Trace
```

### Step 5: Faculty Reviews and Edits

```text
Dashboard shows article with color-coded sentences
       │
       ▼
Faculty can edit text → PUT /api/requests/{id}/draft
       │
       ▼
New DRAFT version saved, fact-check re-runs
Red sentences block submission
Yellow sentences = approver's judgment
```

### Step 6: Faculty Submits for Review

```text
POST /api/requests/{id}/submit
       │
       ▼
RequestService.submit():
  1. Check: no red sentences or blocking issues remain
  2. Status changes: "Needs review" → "In review"
  3. Audit log: SUBMITTED
```

### Step 7: Approver Reviews

```text
Approver logs in → sees all "In review" requests
       │
       ├── APPROVE: POST /api/requests/{id}/approve
       │     1. Verify approver isn't the owner (can't approve your own)
       │     2. Compute SHA-256 fingerprint of the draft
       │     3. Save to APPROVAL table with fingerprint
       │     4. Status: "In review" → "Approved"
       │     5. Audit log: APPROVED
       │
       └── SEND BACK: POST /api/requests/{id}/send-back
             1. Save comment to APPROVAL table
             2. Status: "In review" → "Sent back"
             3. Faculty sees the comment and can revise
```

### Step 8: Faculty Publishes

```text
POST /api/requests/{id}/publish  {date: "2026-11-15"}
       │
       ▼
RequestService.publish():
  1. Re-compute SHA-256 fingerprint of current draft
  2. Compare against the approved fingerprint in APPROVAL table
     └── If mismatch: "The post changed after approval. Needs re-approval."
  3. If date is today or past → status = "Published"
     If date is future → status = "Scheduled"
  4. Audit log: PUBLISHED
       │
       ▼
Article now appears on News Site via GET /api/public/news
```

---

## 7. Claude API vs Local LLM — Why We Use Claude API

### What is a Local LLM?

A **local LLM** (like Llama, Mistral, or Phi running through Ollama) runs entirely on your own computer or server. The AI model file lives on your machine, and all processing happens locally — no data leaves your network.

### What is the Claude API?

The **Claude API** is a cloud service by Anthropic. You send text to `api.anthropic.com` over HTTPS, Claude processes it on Anthropic's servers, and sends back the result. You pay per token (input/output).

### Why We Chose Claude API (Not Local)

| Factor | Claude API (What We Use) | Local LLM (What We Don't Use) |
|--------|--------------------------|-------------------------------|
| **Output quality** | State-of-the-art. Reliable, accurate, follows complex instructions | Smaller models hallucinate more, miss instructions |
| **JSON reliability** | Consistently returns valid JSON with all required fields | Local models often break JSON format or skip fields |
| **Complex rules** | Follows Gannon naming rules, word count limits, channel constraints in one call | Smaller models can't handle multiple constraints simultaneously |
| **Infrastructure** | Zero hardware needed — just an API key | Requires a GPU server ($2,000+) or runs extremely slow on CPU |
| **Setup** | One environment variable: `ANTHROPIC_API_KEY` | Install Ollama, download 4-8GB model files, configure GPU drivers |
| **Maintenance** | Anthropic handles updates, scaling, uptime | You manage model updates, storage, GPU compatibility |
| **Speed** | ~2-5 seconds per call | 10-60+ seconds on CPU, 3-10 seconds with a good GPU |
| **Cost** | ~$0.01-0.05 per article generated | Free after hardware purchase, but hardware is expensive |

### Privacy — How We Handle the "Data Leaves Your Network" Concern

The main argument for a local LLM is: "data stays on your machine." But we solve this differently:

1. **The Redactor runs BEFORE any data goes to Claude.** It strips:
   - Student IDs (patterns like G12345678)
   - Email addresses
   - GPAs (e.g., 3.85)
   - Grades (A, B+, etc.)

2. So what Claude actually sees is: `"[student ID removed] presented research on neural networks..."` — no sensitive data ever leaves our system.

3. This gives us **cloud-quality AI with local-level privacy**.

### Where a Local LLM Could Make Sense (But Doesn't for Us)

- If university policy absolutely banned ANY data from leaving campus — but our redactor handles this
- If we needed to run offline (no internet) — but this is a web platform
- If we were making thousands of calls per day and cost was a concern — but we make ~2 calls per article

### How Claude Is Called in Our Code

**File:** `backend_demo/backend/src/main/java/edu/gannon/cis/studio/ai/ClaudeClient.java`

```json
Our code sends:
  POST https://api.anthropic.com/v1/messages
  Headers:
    x-api-key: <ANTHROPIC_API_KEY>
    anthropic-version: 2023-06-01
    Content-Type: application/json
  Body:
    {
      "model": "claude-haiku-4-5",
      "max_tokens": 1500,
      "system": "<system prompt with instructions>",
      "messages": [{"role": "user", "content": "<document>PDF text here</document>"}]
    }

Claude responds:
    {
      "content": [{"text": "{\"title\": \"...\", \"authors\": \"...\", ...}"}],
      "usage": {"output_tokens": 350}
    }
```

**Two AI calls happen per article:**

| Call | When | Input | Output |
|------|------|-------|--------|
| **#1: Extract Facts** | After PDF upload | Scrubbed PDF text in `<document>` tags | JSON: `{title, authors, published, mainFinding, link, eventDate, eventPlace}` |
| **#2: Write Article** | After facts confirmed | Confirmed facts + background from KB + document text + guided answers | JSON: `{headline, summary, body, cta, altText}` |

---

## 8. Security Architecture

### Authentication (Jaeven)

- **Two-step login:** Password (Argon2id hash) + TOTP 6-digit code
- **Sessions:** Stored in memory (restarting server signs everyone out)
- **Token:** Passed as `Authorization: Bearer <token>` on every request

### Authorization (Jaeven)

- **Role-based access control** via Spring Security:
  - `FACULTY` — can create/edit/submit/publish their own requests
  - `APPROVER` — can approve/send-back any request, sees all requests
  - Faculty calling approve endpoint → gets HTTP 403 Forbidden

### Data Protection (Pal)

- **Redaction filter** — removes student PII before any AI call
- **Audit logging** — every action recorded in AUDIT_LOG table
- **SHA-256 fingerprints** — proves approved content wasn't modified before publishing
- **Prompt injection protection** — PDF text is wrapped in `<document>` tags and treated as data, not instructions

### CORS

- Only `localhost:5173` and `localhost:5174` can call the backend
- Prevents unauthorized websites from making API calls

---

## 9. How to Run the System

### Prerequisites (Install Once)

```bash
brew install openjdk@21 maven postgresql@16
brew services start postgresql@16
```

### Create Database (Once)

```bash
psql postgres -c "CREATE USER cis_studio WITH PASSWORD 'cis_studio';"
psql postgres -c "CREATE DATABASE cis_studio OWNER cis_studio;"
```

### Start Everything (3 Terminals)

**Terminal 1 — Backend:**

```bash
cd backend_demo/backend
export ANTHROPIC_API_KEY=sk-ant-...    # get from console.anthropic.com
mvn spring-boot:run
```

Wait for: `Started StudioApplication`

On first start the console also prints the 2FA setup keys for the two demo accounts (see "Login Credentials" below).

**Terminal 2 — Dashboard:**

```bash
cd frontend_demo/dashboard
npm install
printf 'VITE_USE_MOCK=false\nVITE_API_URL=http://localhost:8080\n' > .env
npm run dev
```

**Terminal 3 — News Site:**

```bash
cd frontend_demo/news-site
npm install
printf 'VITE_USE_MOCK=false\nVITE_API_URL=http://localhost:8080\n' > .env
npm run dev
```

### Login Credentials

| Account | Password | Role |
|---------|----------|------|
| `faculty@gannon.edu` | ChangeMe-Faculty1 | FACULTY |
| `approver@gannon.edu` | ChangeMe-Approver1 | APPROVER |

**2FA:** On first backend start, the console prints setup keys. Add them to your authenticator app (Google Authenticator, Microsoft Authenticator, etc.) using "Enter a setup key" → Time-based.

### Useful URLs

| URL | What |
|-----|------|
| `http://localhost:5173` | Dashboard (login here) |
| `http://localhost:5174` | News Site (public) |
| `http://localhost:8080/actuator/health` | Backend health check |
| `http://localhost:8080/swagger-ui.html` | API documentation |
| `https://localhost` / `https://news.localhost` | Same apps over HTTPS (only when Caddy is running, see below) |

### Optional: HTTPS with Caddy

Caddy is a reverse proxy that puts HTTPS in front of the three servers. Start the frontends with `npm run dev -- --mode https`, then from the repo root run `caddy run --config Caddyfile`. Run `caddy trust` once in a normal Terminal to remove the browser certificate warning. Full details (routing, how to check it is running, the `Origin` header trade-off) are in `HOW-IT-WORKS.md` section 11 and `FEASIBILITY_DEMO.md`.

### Claude rate limit

To protect the API budget, each user can trigger at most 5 Claude calls per minute and the whole server 200 per day (`ClaudeRateLimiter.java`, settings under `claude.rate-limit` in `application.yml`). Upload and "Create my posts" each count as one call. If you hit the limit, wait a minute.

---

## 9b. Seeing the AI Traffic (for demos and debugging)

Only the backend talks to the Claude API; the browser never does. To watch that traffic live, run the backend in a visible terminal. `ClaudeClient.java` logs every call:

```text
INFO  [Claude API] -> POST /v1/messages model=claude-haiku-4-5 chars_sent=14820
DEBUG [Claude API] -> system: ...            (the instructions we send)
DEBUG [Claude API] -> user: <document>...    (the REDACTED PDF text)
INFO  [Claude API] <- 200 in 2800 ms, input_tokens=... output_tokens=...
DEBUG [Claude API] <- reply: {"title": ...}  (Claude's JSON answer)
```

- The API key is **never** logged. The `DEBUG` lines contain document text, so do not paste or commit this output.
- To hide the full text and keep only the short `->` / `<-` lines, set `edu.gannon.cis.studio.ai: INFO` in `application.yml`.
- **Browser side:** Chrome DevTools, Network tab. You will see `POST /api/requests` and `/generate` going to our server, and no request to `anthropic.com`.
- **Stored history:** `psql cis_studio -c "SELECT * FROM audit_log ORDER BY id DESC LIMIT 20;"` shows who did what and when.

**Demo order:** draw the flow (Browser -> Spring Boot -> Claude), upload the sample PDF, point at the log lines, show the facts that came back, then show the colour-coded fact check and the `audit_log` rows. Use `demo_files/injection-test.pdf` to show the prompt-injection defence.

---

## 9c. Security Checks We Run

| Tool | Checks | Result (2026-11-04) |
|------|--------|---------------------|
| Semgrep | Our Java/React code for risky patterns | 0 findings |
| Gitleaks | All commits and files for leaked keys | 0 leaks |
| npm audit | Third-party JavaScript packages | Dashboard 6, news site 5 (none critical) |

Commands and how to read the results are in `HOW-IT-WORKS.md` section 12. "0 findings" does not mean "secure", only that those rules did not match.

---

## 10. API Endpoints Reference

### Auth (No login required)

| Method | Path | Body | Response |
|--------|------|------|----------|
| POST | `/api/auth/login` | `{email, password}` | `{twoFactorRequired, pendingToken}` |
| POST | `/api/auth/verify-2fa` | `{code, email, pendingToken}` | `{token, user: {email, name, role}}` |

### Requests (Login required)

| Method | Path | Who | What It Does |
|--------|------|-----|-------------|
| GET | `/api/requests` | Any logged-in | List requests (faculty sees own; approver sees all) |
| POST | `/api/requests` | FACULTY | Upload PDF + create request (multipart: meta JSON + files) |
| GET | `/api/requests/{id}` | Any logged-in | Get full request details (facts, draft, checks, trace) |
| POST | `/api/requests/{id}/generate` | Owner | Confirm facts + generate article |
| PUT | `/api/requests/{id}/draft` | Owner | Save edited article (creates new version) |
| POST | `/api/requests/{id}/submit` | Owner | Submit for approver review |
| POST | `/api/requests/{id}/approve` | APPROVER only | Approve with SHA-256 fingerprint |
| POST | `/api/requests/{id}/send-back` | APPROVER only | Send back with comment |
| POST | `/api/requests/{id}/publish` | Owner | Publish (checks fingerprint first) |

### Public (No login required)

| Method | Path | What It Does |
|--------|------|-------------|
| GET | `/api/public/news` | All published/scheduled posts |
| GET | `/api/public/news/{slug}` | Single post by slug |

---

## 11. File Structure Reference

```text
AI-Powered-Marketing-Communications-Platform-Repo/
│
├── backend_demo/backend/
│   ├── pom.xml                              # Maven dependencies
│   ├── src/main/java/edu/gannon/cis/studio/
│   │   ├── StudioApplication.java           # Main entry point
│   │   ├── ai/
│   │   │   ├── ClaudeClient.java            # HTTPS calls to Claude API (+ traffic log)
│   │   │   ├── ClaudeRateLimiter.java       # 5/min per user, 200/day per server
│   │   │   └── Prompts.java                 # System prompts for AI calls
│   │   ├── auth/
│   │   │   ├── AuthController.java          # Login + 2FA endpoints
│   │   │   ├── Session.java                 # User session record
│   │   │   ├── SessionStore.java            # In-memory session storage
│   │   │   ├── TokenFilter.java             # Validates Bearer tokens
│   │   │   └── UserSeeder.java              # Creates demo accounts on startup
│   │   ├── config/
│   │   │   ├── SecurityConfig.java          # Spring Security rules + CORS
│   │   │   ├── ErrorHandler.java            # Turns errors into friendly messages
│   │   │   ├── ClaudeProperties.java        # Claude API config (key, model, tokens)
│   │   │   └── StudioProperties.java        # App config (upload dir, CORS origins)
│   │   ├── security/
│   │   │   ├── Redactor.java                # Strips student PII from text
│   │   │   └── AuditLog.java                # Writes to AUDIT_LOG table
│   │   ├── document/
│   │   │   ├── PdfReader.java               # Apache PDFBox: reads PDF pages
│   │   │   └── FileStorage.java             # Saves uploaded files to disk
│   │   ├── factcheck/
│   │   │   └── FactChecker.java             # Sentence-by-sentence validation
│   │   ├── request/
│   │   │   ├── RequestController.java       # REST endpoints for workflow
│   │   │   └── RequestService.java          # Core business logic (THE main file)
│   │   ├── publicapi/
│   │   │   └── PublicNewsController.java    # Public news API for news site
│   │   └── common/
│   │       ├── ApiException.java            # Custom HTTP error responses
│   │       └── Trace.java                   # System Trace builder
│   └── src/main/resources/
│       ├── application.yml                  # All configuration
│       └── db/migration/
│           └── V1__init.sql                 # Database schema (all 10 tables)
│
├── frontend_demo/
│   ├── dashboard/                           # Faculty + Approver UI (port 5173)
│   │   ├── src/api/index.js                 # API client (all backend calls)
│   │   ├── src/api/mock.js                  # Mock data for offline dev
│   │   ├── src/pages/                       # Login, MyRequests, NewRequest, etc.
│   │   └── src/components/                  # TracePanel, FactCheckList, etc.
│   │
│   └── news-site/                           # Public news website (port 5174)
│       ├── src/api.js                       # Fetches published posts
│       └── src/styles.css                   # Gannon branding
│
├── demo_files/                              # Sample PDFs for testing
│   ├── sample-research-paper.pdf
│   └── injection-test.pdf                   # Tests prompt injection defense
│
├── Doc_files/                               # Design documents, analyses, meeting minutes
│
├── Caddyfile                                # Optional HTTPS reverse proxy config
├── HOW-IT-WORKS.md                          # Click-by-click walkthrough, HTTPS, security scans
├── FEASIBILITY_DEMO.md                      # Quick-start guide
├── README-Phurba.md                         # This file
└── .gitignore
```

---

## Questions?

If anything is unclear, reach out to:

- **Backend / Workflow / AI:** Phurba
- **Frontend / Dashboard / News Site:** Victoria
- **Auth / Security Config:** Jaeven
- **Redaction / Audit:** Pal
