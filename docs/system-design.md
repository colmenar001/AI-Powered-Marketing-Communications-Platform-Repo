# CIS Content Studio: System Design (as built)

This document describes what the code does today (branch `demo-import`, Flyway V1 to V18, including uncommitted work). Planned items appear only where they are marked as gaps.

**Sources.** `docs/requirements.md`, `docs/design-feedback.md` and an earlier `docs/system-design.md` did not exist in the repository, so these were used instead:

| Needed | Used |
| --- | --- |
| Requirements | `README.md` section 14 (10 FRs, the newest list, and the numbering the code comments use). Cross-checked in section 5.3 against `Doc_files/CIS 457 Requirements, Use Cases and Constraints.pdf` (12 FRs) |
| Design feedback | `Doc_files/AI_KnowledgeBaseMarketing_CIS457_Final_System_Design_Notes.pdf` (instructor's annotations) |
| Previous design | `Doc_files/CIS457_Final_System_Design (2).pdf` |

---

## 1. High-level architecture

```mermaid
flowchart TB
    subgraph users["People"]
        FAC["Faculty (contributor)"]
        APR["Approver"]
        ADM["Admin"]
        STU["Student / public reader"]
    end

    subgraph mac["One Mac (demo and sponsor's Mac mini)"]
        subgraph t1["Presentation tier"]
            DASH["Dashboard<br/>React + MUI, :5173"]
            NEWS["CIS News site<br/>React, :5174"]
        end
        subgraph t2["Application tier: Spring Boot, Java 21, :8080"]
            SEC["Security<br/>sign-in, 2FA, roles"]
            WF["Content workflow<br/>intake, draft, check, approve, publish"]
            TPL["Template engine<br/>layouts and PNG rendering"]
            REF["Reference content<br/>knowledge base, clubs, calendar"]
            ADV["Advisor chatbot"]
        end
        subgraph t3["Data tier"]
            DB[("PostgreSQL")]
            FS[("Upload folder")]
        end
    end

    subgraph ext["Supporting services"]
        CLAUDE["Claude API"]
        SMTP["SMTP server<br/>(Mailpit in the demo)"]
        AV["ClamAV (optional)"]
    end

    FAC --> DASH
    APR --> DASH
    ADM --> DASH
    STU --> NEWS
    DASH --> t2
    NEWS -->|"/api/public only"| t2
    t2 --> DB
    t2 --> FS
    WF --> CLAUDE
    ADV --> CLAUDE
    WF --> SMTP
    WF --> AV
```

* **Optional HTTPS.** Caddy (`Caddyfile`) serves `https://localhost` and `https://news.localhost` in front of the dev servers and the API. The API listens on loopback only.
* **Only the server calls Claude.** Post writing and fact extraction use `claude-haiku-4-5` (setting `claude.model`). The advisor uses `claude-haiku-5-5` with thinking off. Calls are limited to 5 per user per minute and 200 per day.
* **Not AI:** fact checking, student-data redaction, graphic rendering and search are plain Java and PostgreSQL full-text search.
* **The system never posts to social media.** "Publish" means the article appears on the CIS News site.
* **Planned in the old design but not built:** Presidio, Ollama, pgvector, Konva.js, OpenNLP, jsoup, publication tracker, gap alerts, style rules, consent records.

### 1.1 Context diagram

```mermaid
flowchart LR
    FAC["Faculty"]
    APR["Approver"]
    ADM["Admin"]
    STU["Student / public"]
    SYS(("0<br/>CIS Content<br/>Studio"))
    AI["Claude API"]
    MAIL["Email server"]
    AV["Virus scanner"]

    FAC -->|"source file, choices, confirmed facts, edits"| SYS
    SYS -->|"drafts, check results, graphic"| FAC
    APR -->|"approve or send back, comment"| SYS
    SYS -->|"drafts waiting, reports"| APR
    ADM -->|"layouts, brand kit, departments, knowledge base"| SYS
    SYS -->|"current settings, reports"| ADM
    STU -->|"searches, questions"| SYS
    SYS -->|"news, answers, clubs, calendar"| STU
    SYS -->|"redacted text, instructions"| AI
    AI -->|"facts, draft, answer"| SYS
    SYS -->|"decision and publish notices"| MAIL
    MAIL -->|"email"| FAC
    SYS -->|"uploaded bytes"| AV
    AV -->|"clean or infected"| SYS
```

---

## 2. Data dictionary

PostgreSQL has 28 tables: 27 application tables plus Flyway's history table. Notation: **PK** primary key, **FK** foreign key, **U** unique, **?** nullable (all other columns are required). `ts` means `timestamptz`.

### 2.1 People and security

**`department`**: a Gannon department. Users, requests, templates and knowledge base entries belong to one.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| code | text | U | Short code, e.g. `CIS` |
| name | text | | Full name, used in AI instructions |
| created_at | ts | | |

**`app_user`**: a staff account.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| email | text | U | Sign-in name and notification address |
| name | text | | Display name |
| role | text | | `FACULTY`, `APPROVER` or `ADMIN` (one per user) |
| password_hash | text | | Argon2id hash |
| totp_secret | text | | Authenticator-app secret (stored unencrypted) |
| department_id | bigint | FK department | |
| created_at | ts | | |

**`auth_session`**: sign-in state, so a restart does not sign people out.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| token_hash | text | PK | SHA-256 of the token; the token itself is never stored |
| user_id | bigint | FK app_user | |
| kind | text | | `PENDING` (password accepted, 5 minutes) or `ACTIVE` (8 hours) |
| expires_at | ts | | Expired rows are purged every 10 minutes |

Failed-login lockout is held in memory, not in a table.

**`audit_log`**: who did what. A trigger rejects updates. Rows older than 365 days are deleted nightly.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| user_email | text? | | Actor |
| action | text | | e.g. `UPLOAD`, `APPROVED`, `KB_UPDATED` |
| detail | text? | | Free text |
| created_at | ts | | |

**`claude_call`**: one row per AI call, used to enforce the rate limits. Kept 90 days.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| user_email | text | | User, or `public:<address>` for the public chatbot |
| called_at | ts | | |

### 2.2 Content workflow

**`content_request`**: one post, for one channel and one audience.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| owner_id | bigint | FK app_user | Faculty author |
| department_id | bigint | FK department | |
| title | text? | | Taken from the source document |
| content_type | text | | Research paper, event, achievement and so on |
| channel | text | | Column allows `website`, `instagram`, `linkedin`, `newsletter`; the code accepts only the first two |
| answers | text (JSON) | | Wizard choices: type, audience, goal, tone, destination, focus, club |
| audience | text? | | The single audience this post is written for |
| group_id | bigint? | | Links sibling posts made from one source for different audiences |
| destination | text | | `official` (needs approval) or `personal` (own accounts) |
| club_id | bigint? | FK club | |
| template | integer | FK graphic_template | Older template system |
| layout_id | bigint? | FK layout | Current template system |
| graphic_headline | text? | | Headline override for the graphic |
| status | text | | `Draft`, `Needs review`, `In review`, `Sent back`, `Approved`, `Scheduled`, `Published`, `Posted` |
| comment | text? | | Latest approver comment |
| publish_on | date? | | Scheduled date, publish date, or date marked posted. This is the calendar |
| last_trace | text (JSON) | | Steps of the last action, shown in the dashboard trace panel |
| created_at, updated_at | ts | | |

**`document`**: an uploaded file. The file is on disk; this row holds its details and redacted text.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| request_id | bigint | FK content_request | |
| file_name | text | | Original name |
| file_path | text | | Location under `uploads/request-<id>/` |
| content_type | text? | | MIME type |
| size_bytes | bigint | | Limit 20 MB |
| scan_result | text | | `clean` or `not-scanned` (infected files are rejected and never saved) |
| page_count | integer? | | Source document only |
| scrubbed_text | text? | | Text after redaction; this is what the AI sees |
| pages_json | text? | | Redacted text by page, so a check can cite a page |
| removed_count | integer | | Items of student data removed |

**`key_fact`**: facts extracted by Claude and confirmed by the faculty member. They are the only facts a draft may state.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| request_id | bigint | FK content_request | |
| position | integer | | Display order |
| fact_key | text | | Title, Authors, Published, Main finding, Link, When, Where |
| fact_value | text | | |
| source | text? | | File and page |
| confirmed | boolean | | |

**`draft`**: one version of a post's text. Every edit adds a row; nothing is overwritten.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| request_id | bigint | FK content_request | |
| version | integer | U with request_id | 1, 2, 3 and so on |
| headline | text | | Instagram: text on the graphic |
| summary | text | | Instagram: first caption line |
| body | text | | Article or caption |
| cta | text | | Call to action; Instagram: hashtags |
| alt_text | text? | | Image description |
| created_by | text | | **Who wrote it:** `claude`, or the editor's email |
| created_at | ts | | |

**`sentence_check`**: the verdict for each sentence of a draft body. **Why it is stored:** the author and approver see the same colours and the same evidence the system saw for that exact version, without re-running the check.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| draft_id | bigint | FK draft | |
| position | integer | | Sentence order |
| text | text | | The sentence |
| status | text | | `supported`, `unclear`, `contradicted`, `none` |
| source | text? | | Supporting fact or page, or the reason |
| fix_from, fix_to | text? | | Suggested correction (wrong years) |

**`check_result`**: the verdict for each rule on a draft (fact check, lengths, naming, alt text, student data). **Why it is stored:** any `block` row stops submit and approve on the server, and it records what was true when the version was saved.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| draft_id | bigint | FK draft | |
| level | text | | `ok`, `warn`, `block` |
| label | text | | Message shown to the user |

**`approval`**: each approver decision.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| request_id | bigint | FK content_request | |
| draft_id | bigint? | FK draft | Version reviewed |
| approver_id | bigint | FK app_user | Never the author |
| decision | text | | `APPROVED` or `SENT_BACK` |
| comment | text? | | |
| fingerprint | text? | | SHA-256 of the text and graphic design; re-checked at publish |
| created_at | ts | | |

**`notification`**: an email outbox. A failed send is retried up to 3 times.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| user_id | bigint | FK app_user | Recipient |
| request_id | bigint? | FK content_request | |
| type | text | | `decision`, `scheduled`; `overdue` is allowed but never created |
| subject, body | text | | |
| status | text | | `queued`, `sent`, `failed` |
| attempts | integer | | |
| sent_at | ts? | | |
| created_at | ts | | |

**`planned_post`**: a faculty member's planned post on the content calendar, before a request exists. Only its owner can see or change it.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| owner_id | bigint | FK app_user | |
| title | text | | 120 characters at most |
| plan_date | date | | Intended date |
| channel | text | | `website`, `instagram`, `both` |
| content_type | text | | Source type, used to prefill the request |
| note | text? | | 500 characters at most |
| request_id | bigint? | FK content_request | Set when a request is started from it |
| created_at | ts | | |

### 2.3 Templates and graphics

A template is **not an image file**. It is a `layout` row whose `definition` is JSON describing where text, photos, logo and shapes go. Colours and logos come from `brand_kit`. A finished graphic is a `template_instance` (the filled-in design), rendered to PNG when requested. Layouts and brand kits are data and are editable by the Admin.

**`channel_format`**: output sizes (website 1200×630, Instagram 1080×1080, LinkedIn 1200×627, Facebook 1200×630, story 1080×1920).

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| code | text | PK | e.g. `instagram_square` |
| channel | text | | |
| label | text | | |
| width, height | integer | | 100 to 4000 px |
| grid | text (JSON) | | Margins and grid |
| active | boolean | | |

**`source_type`**: kinds of source (7 seeded).

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| code | text | PK | |
| label | text | | |
| content_types | text (JSON) | | Wizard content types and their eyebrow text |
| slots | text (JSON) | | Text slots to fill |
| active | boolean | | |

**`audience_style`**: visual style per audience (3 seeded).

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| code | text | PK | |
| label | text | | |
| audiences | text (JSON) | | Audiences that map to this style |
| tokens | text (JSON) | | Style values |
| family_order | text (JSON) | | Preferred layout families |
| is_default | boolean | | |

**`goal_rule`**: how the post's goal changes the graphic (5 seeded).

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| code | text | PK | |
| label | text | | |
| goals | text (JSON) | | Wizard goals that match |
| cta | text? | | Button text, 40 characters at most |
| emphasis | text? | | What to emphasise |
| is_default | boolean | | |

**`layout`**: a template design (24 seeded).

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| department_id | bigint? | FK department | Null means shared |
| name | text | | |
| format_code | text | FK channel_format | |
| family | text | | Group of related designs |
| photo_count | integer | | 0 to 3 |
| definition | text (JSON) | | Elements and positions |
| version | integer | | Raised when the definition changes |
| status | text | | `draft`, `active`, `retired` |
| created_by | bigint? | FK app_user | |
| created_at, updated_at | ts | | |

**`layout_assignment`**: when a layout is suggested.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| layout_id | bigint | FK layout | |
| source_type | text? | FK source_type | Null means any |
| audience_style | text? | FK audience_style | Null means any |
| priority | integer | | Ranking among matches |

**`brand_kit`**: colours, logo references and department name used on graphics.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| department_id | bigint? | FK department | Null means the shared default |
| tokens | text (JSON) | | |
| updated_by | bigint? | FK app_user | |
| updated_at | ts | | |

**`image_asset`**: photos uploaded for a graphic, and logos.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| department_id | bigint? | FK department | |
| kind | text | | `upload`, `library`, `logo` |
| owner_id | bigint? | FK app_user | |
| request_id | bigint? | FK content_request | |
| file_path | text | | File on disk |
| width, height | integer | | |
| alt_text, credit | text? | | |
| status | text | | `pending`, `approved` (default), `retired` |
| approved_by | bigint? | FK app_user | |
| created_at | ts | | |

**`template_instance`**: the saved design for one request.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| request_id | bigint | FK content_request, U | One design per request |
| layout_id | bigint | FK layout | |
| layout_version | integer | | Version it was built from |
| document | text (JSON) | | Filled-in design, including the faculty member's edits |
| checks | text (JSON) | | Graphic checks; a blocking one stops submit and approve |
| updated_by | text | | |
| updated_at | ts | | |

**`graphic_template`**: the older, simpler template system. Still used by requests without a `layout_id`, by the news site's template names and by reports.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| department_id | bigint? | FK department | |
| name | text | | |
| channel | text | | |
| width, height | integer | | |
| layout | text | | `photo-right`, `photo-left`, `photo-top`, `text-only` |
| bg_color, accent_color, text_color | text | | Hex colours |
| footer_text | text | | 80 characters at most |
| photo_shape | text | | `circle` or `square` |
| active | boolean | | False means retired |
| created_at | ts | | |

### 2.4 Reference content

**`kb_chunk`**: one knowledge base entry. Some shipped entries are marked as sample text.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| department_id | bigint | FK department | |
| source | text | | Where it came from; `sample` is never used as background for a post |
| heading | text? | | |
| text | text | | |
| tsv | tsvector? | | Full-text search index |
| audience | text | | `student`, `faculty`, `all` |
| category | text | | |

**`club`**: student organisation directory.

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| name | text | | |
| category | text | | tech, academic, arts, sports, culture, service, other |
| description | text | | |
| meets, location, contact_email, website | text? | | |
| source | text | | `official` or `sample` |
| active | boolean | | |
| created_at | ts | | |

**`academic_event`**: university academic calendar (not the content calendar).

| Column | Type | Key | Meaning |
| --- | --- | --- | --- |
| id | bigint | PK | |
| title | text | | |
| category | text | | classes, deadline, break, exams, event |
| term | text | | |
| start_date | date | | |
| end_date | date? | | |
| description | text? | | |
| source | text | | `official` or `sample` |
| active | boolean | | |
| created_at | ts | | |

**`flyway_schema_history`** is maintained by Flyway to record which migrations have run. The application does not read it.

### 2.5 What is not stored

* **Social media accounts or passwords.** None are collected. People post by hand, so there is nothing to enter each time.
* **Approved and published calendar entries.** The calendar reads `content_request.publish_on`; only planned ideas have their own table (`planned_post`).
* **Channel writing rules.** They are in `ai/Prompts.java`, not in the database.
* **Rendered graphics.** PNGs are produced on request.

---

## 3. Data flow diagrams

Rectangles are people or outside systems, circles are processes, cylinders are data stores.

| Store | Tables |
| --- | --- |
| D1 Accounts | app_user, auth_session, department |
| D2 Requests | content_request, document, key_fact, planned_post |
| D3 Drafts and checks | draft, sentence_check, check_result |
| D4 Decisions | approval, notification |
| D5 Templates | layout, layout_assignment, channel_format, source_type, audience_style, goal_rule, brand_kit, graphic_template |
| D6 Designs | template_instance, image_asset |
| D7 Reference | kb_chunk, club, academic_event |
| D8 Logs | audit_log, claude_call |

### 3.1 Level 1

Audit and rate-limit writes to D8 happen in most processes and are shown in Level 2 only.

```mermaid
flowchart TB
    FAC["Faculty"]
    APR["Approver"]
    ADM["Admin"]
    STU["Student / public"]

    P1(("1.0<br/>Sign in"))
    P2(("2.0<br/>Take in<br/>source"))
    P3(("3.0<br/>Write<br/>draft"))
    P4(("4.0<br/>Check<br/>draft"))
    P5(("5.0<br/>Build<br/>graphic"))
    P6(("6.0<br/>Review and<br/>publish"))
    P7(("7.0<br/>Manage<br/>content"))
    P8(("8.0<br/>Inform<br/>readers"))

    D1[("D1 Accounts")]
    D2[("D2 Requests")]
    D3[("D3 Drafts and checks")]
    D4[("D4 Decisions")]
    D5[("D5 Templates")]
    D6[("D6 Designs")]
    D7[("D7 Reference")]

    FAC -->|"password, code"| P1
    APR -->|"password, code"| P1
    ADM -->|"password, code"| P1
    P1 <--> D1
    P1 -->|"signed-in role"| P2

    FAC -->|"file, choices"| P2
    P2 -->|"request, redacted text, facts"| D2
    FAC -->|"confirmed facts"| P3
    D2 --> P3
    D7 -->|"background"| P3
    P3 -->|"new draft version"| P4
    FAC -->|"edited text"| P4
    D2 -->|"facts, pages"| P4
    P4 -->|"draft and verdicts"| D3
    P3 -->|"draft ready"| P5
    D5 --> P5
    FAC -->|"photos, design edits"| P5
    P5 -->|"design and graphic checks"| D6
    P4 -->|"results"| FAC

    FAC -->|"submit, publish date"| P6
    APR -->|"decision, comment"| P6
    D3 -->|"text, blocking checks"| P6
    D6 -->|"design, blocking checks"| P6
    P6 -->|"status, publish date"| D2
    P6 -->|"approval, email"| D4
    P6 -->|"email"| FAC

    ADM -->|"templates, brand"| P7
    ADM -->|"knowledge base, clubs, calendar"| P7
    ADM -->|"departments"| P7
    P7 --> D5
    P7 --> D7
    P7 --> D1

    STU -->|"search, question"| P8
    D2 -->|"published posts"| P8
    D3 --> P8
    D7 --> P8
    P8 -->|"news, answers"| STU
```

### 3.2 Level 2: 1.0 Sign in

```mermaid
flowchart LR
    U["Staff user"]
    P11(("1.1<br/>Verify<br/>password"))
    P12(("1.2<br/>Verify 2FA<br/>code"))
    P13(("1.3<br/>Authorise<br/>each call"))
    D1[("D1 Accounts")]

    U -->|"email, password"| P11
    D1 -->|"Argon2id hash"| P11
    P11 -->|"pending session"| D1
    P11 -->|"pending token"| U
    U -->|"pending token, TOTP code"| P12
    D1 -->|"TOTP secret"| P12
    P12 -->|"active session"| D1
    P12 -->|"session token"| U
    U -->|"request with token"| P13
    D1 -->|"user, role"| P13
    P13 -->|"allow or refuse"| U
```

### 3.3 Level 2: 2.0 Take in source

```mermaid
flowchart TB
    FAC["Faculty"]
    AV["ClamAV"]
    AI["Claude API"]
    P21(("2.1<br/>Validate and<br/>scan files"))
    P22(("2.2<br/>Save request<br/>and files"))
    P23(("2.3<br/>Read and<br/>redact text"))
    P24(("2.4<br/>Extract key<br/>facts"))
    D2[("D2 Requests")]
    D8[("D8 Logs")]

    FAC -->|"files, choices"| P21
    P21 <--> AV
    P21 -->|"rejection"| FAC
    P21 -->|"rate-limit check"| D8
    P21 -->|"accepted files"| P22
    P22 -->|"content_request"| D2
    P22 -->|"source file"| P23
    P23 -->|"document, redacted text"| D2
    P23 -->|"redacted text"| P24
    P24 <-->|"text / facts as JSON"| AI
    P24 -->|"unconfirmed key_fact"| D2
    P24 -->|"audit entry"| D8
    P24 -->|"facts to confirm"| FAC
```

### 3.4 Level 2: 3.0 Write draft

```mermaid
flowchart TB
    FAC["Faculty"]
    AI["Claude API<br/>(writes the draft)"]
    P31(("3.1<br/>Save confirmed<br/>facts"))
    P32(("3.2<br/>Find background<br/>and duplicates"))
    P33(("3.3<br/>Build<br/>instructions"))
    P34(("3.4<br/>Generate one draft<br/>per audience"))
    P35(("3.5<br/>Create one request<br/>per audience"))
    D2[("D2 Requests")]
    D7[("D7 Reference")]
    D8[("D8 Logs")]
    P4(("4.0<br/>Check<br/>draft"))

    FAC -->|"confirmed facts"| P31
    P31 --> D2
    P31 --> P32
    D7 -->|"knowledge base passages"| P32
    D2 -->|"recent similar posts"| P32
    P32 --> P33
    D2 -->|"choices, redacted text"| P33
    P33 -->|"channel rules and facts"| P34
    P34 -->|"rate-limit check"| D8
    P34 <-->|"prompt / draft as JSON"| AI
    P34 --> P35
    P35 -->|"sibling requests"| D2
    P35 -->|"draft, author = claude"| P4
    P35 -->|"audit entry"| D8
```

### 3.5 Level 2: 4.0 Check draft

The checker is `FactChecker`, a rule engine in Java. No AI takes part.

```mermaid
flowchart TB
    IN3(("3.0<br/>Write<br/>draft"))
    FAC["Faculty (edits)"]
    P41(("4.1<br/>Save new<br/>version"))
    P42(("4.2<br/>Check each<br/>sentence"))
    P43(("4.3<br/>Check student<br/>data"))
    P44(("4.4<br/>Check length, naming,<br/>alt text"))
    P45(("4.5<br/>Record<br/>verdicts"))
    D2[("D2 Requests")]
    D3[("D3 Drafts and checks")]

    IN3 -->|"AI draft"| P41
    FAC -->|"edited text"| P41
    P41 -->|"draft"| D3
    P41 --> P42
    D2 -->|"confirmed facts, source pages"| P42
    P41 --> P43
    P41 --> P44
    P42 --> P45
    P43 --> P45
    P44 --> P45
    P45 -->|"sentence_check, check_result"| D3
    P45 -->|"colours, warnings, blocks"| FAC
```

### 3.6 Level 2: 5.0 Build graphic

```mermaid
flowchart TB
    FAC["Faculty"]
    P51(("5.1<br/>Suggest<br/>layouts"))
    P52(("5.2<br/>Fill the<br/>design"))
    P53(("5.3<br/>Save edits<br/>and photos"))
    P54(("5.4<br/>Check<br/>design"))
    P55(("5.5<br/>Render<br/>PNG"))
    D2[("D2 Requests")]
    D3[("D3 Drafts")]
    D5[("D5 Templates")]
    D6[("D6 Designs")]

    FAC -->|"channel, type, audience, goal"| P51
    D5 --> P51
    P51 -->|"ranked previews"| FAC
    FAC -->|"chosen layout"| P51
    P51 -->|"layout_id"| D2
    D2 --> P52
    D3 -->|"headline"| P52
    D5 -->|"layout, brand kit"| P52
    P52 --> P54
    FAC -->|"edits, photos"| P53
    P53 -->|"image_asset"| D6
    P53 --> P54
    P54 -->|"template_instance with checks"| D6
    D6 --> P55
    P55 -->|"graphic"| FAC
```

### 3.7 Level 2: 6.0 Review and publish

```mermaid
flowchart TB
    FAC["Faculty"]
    APR["Approver"]
    MAIL["Email server"]
    P61(("6.1<br/>Submit"))
    P62(("6.2<br/>Approve or<br/>send back"))
    P63(("6.3<br/>Publish or<br/>schedule"))
    P64(("6.4<br/>Mark own-account<br/>post"))
    P65(("6.5<br/>Send<br/>email"))
    D2[("D2 Requests")]
    D3[("D3 Drafts and checks")]
    D4[("D4 Decisions")]
    D6[("D6 Designs")]

    FAC -->|"submit"| P61
    D3 -->|"blocking checks"| P61
    D6 -->|"blocking checks"| P61
    P61 -->|"In review, or Approved if personal"| D2
    APR -->|"decision, comment"| P62
    D3 --> P62
    D6 --> P62
    P62 -->|"approval and fingerprint"| D4
    P62 -->|"status"| D2
    P62 -->|"notice"| P65
    FAC -->|"publish date"| P63
    D4 -->|"approved fingerprint"| P63
    D3 --> P63
    D6 --> P63
    P63 -->|"Published or Scheduled"| D2
    P63 -->|"notice"| P65
    FAC -->|"mark posted"| P64
    P64 -->|"Posted, date"| D2
    P65 <-->|"queue and status"| D4
    P65 --> MAIL
```

### 3.8 Level 2: 7.0 Manage content

```mermaid
flowchart LR
    ADM["Admin"]
    P71(("7.1<br/>Manage layouts<br/>and brand kit"))
    P72(("7.2<br/>Manage older<br/>templates"))
    P73(("7.3<br/>Manage knowledge base,<br/>clubs, calendar"))
    P74(("7.4<br/>Add<br/>departments"))
    D1[("D1 Accounts")]
    D5[("D5 Templates")]
    D6[("D6 Designs")]
    D7[("D7 Reference")]
    D8[("D8 Logs")]

    ADM --> P71
    ADM --> P72
    ADM --> P73
    ADM --> P74
    P71 --> D5
    P71 -->|"logos"| D6
    P72 --> D5
    P73 --> D7
    P74 --> D1
    P71 --> D8
    P73 --> D8
```

### 3.9 Level 2: 8.0 Inform readers

Reports for approvers and admins are also read-only queries over D2.

```mermaid
flowchart TB
    STU["Student / public"]
    AI["Claude API"]
    P81(("8.1<br/>Serve news<br/>and RSS"))
    P82(("8.2<br/>Serve knowledge base,<br/>clubs, calendar"))
    P83(("8.3<br/>Redact the<br/>question"))
    P84(("8.4<br/>Answer from<br/>reference content"))
    D2[("D2 Requests")]
    D3[("D3 Drafts")]
    D7[("D7 Reference")]
    D8[("D8 Logs")]

    STU --> P81
    D2 -->|"published, date reached"| P81
    D3 -->|"latest version"| P81
    P81 --> STU
    STU -->|"search"| P82
    D7 -->|"no faculty-only entries"| P82
    P82 --> STU
    STU -->|"question"| P83
    P83 --> P84
    D7 --> P84
    P84 -->|"rate-limit check"| D8
    P84 <-->|"prompt / answer"| AI
    P84 --> STU
```

---

## 4. FR to table map

**W** written, **R** read.

| FR | Requirement | Tables | Status |
| --- | --- | --- | --- |
| FR-1 | Submit a source | W content_request, document, key_fact, claude_call, audit_log; R app_user, department, club, layout, graphic_template | Partial |
| FR-2 | Generate tailored drafts | W draft, content_request, key_fact; R document, kb_chunk, department, claude_call | Partial |
| FR-3 | Create graphics | W template_instance, image_asset; R layout, layout_assignment, channel_format, source_type, audience_style, goal_rule, brand_kit, graphic_template | Covered |
| FR-4 | Check drafts | W sentence_check, check_result, template_instance; R draft, key_fact, document | Covered |
| FR-5 | Revise drafts | W draft, sentence_check, check_result, audit_log | Partial |
| FR-6 | Review and post | W approval, content_request, notification, planned_post, audit_log; R draft, check_result, template_instance, app_user | Partial |
| FR-7 | Search past content | None used for this | **Not covered** |
| FR-8 | Manage templates | W layout, layout_assignment, brand_kit, image_asset, graphic_template, audit_log | Covered |
| FR-9 | Manage departments and settings | W department; R app_user and every `department_id` | Partial |
| FR-10 | Department knowledge base | W kb_chunk, claude_call, audit_log; R club | Covered |

Sign-in (`app_user`, `auth_session`) supports all of them. `academic_event`, `club` management and the reports page are extras with no FR.

---

## 5. Requirements the code does not cover

### 5.1 Not covered

* **FR-7, search past content and start a new item from an old one.** There is no library, search or "reuse" action. The request list and calendar are not searchable by keyword or date.

### 5.2 Partly covered

| FR | Missing |
| --- | --- |
| FR-1 | A contributor must have an account, password and 2FA; there is no account-free submission or emailed private link. A file is required, so facts cannot be typed or pasted alone |
| FR-2 | Only Website and Instagram. One channel per request; no LinkedIn or email newsletter |
| FR-5 | No rewrite by instruction ("Rewrite with a different angle" only shows a message). Old versions are stored but cannot be viewed |
| FR-6 | No Distributor role (the faculty member publishes). The content calendar shows planned ideas and dated posts: no gap or overdue warnings |
| FR-9 | Departments can be added but not renamed or removed. Users cannot be moved or managed in the app. Channel rules and settings are in code or `application.yml` |

### 5.3 Against the 12-FR course requirements PDF

| PDF FR | Requirement | Status |
| --- | --- | --- |
| FR-1 | Submission form, no account | Partial: account required |
| FR-2 | Drafts for website, newsletter, Instagram, LinkedIn from one submission | Partial: website or Instagram, one at a time |
| FR-3 | Brand rules stored separately per channel | **Not covered as stored data:** rules are text in `Prompts.java`; no table or admin screen |
| FR-4 | Template-based visuals | Covered |
| FR-5 | Brand, fact and privacy check | Mostly covered. Warnings cannot be dismissed with a reason; tone is not checked; website length rules are also applied to Instagram |
| FR-6 | Edit and regenerate with instructions | Partial: edit only |
| FR-7 | Research summary from paper or abstract | Mostly covered: upload PDF, DOCX, PPTX or TXT; no paste box |
| FR-8 | Approve or send back; only approved content exportable; email contributor | Partial: copy and graphic download are available before approval. Personal posts skip approval |
| FR-9 | Content calendar with gaps | Partial: planned ideas can be added, but gaps are not highlighted |
| FR-10 | Export and mark as posted | Partial: website posts are published, Instagram posts can be exported, but an official Instagram post cannot be marked as posted in the dashboard |
| FR-11 | Searchable content library | **Not covered** |
| FR-12 | Admin page for department info, channel rules, templates | Partial: no channel-rule editing |

### 5.4 Related behaviour worth knowing

* If Claude is unavailable, the upload or generate step fails with an error. There is no "Waiting for draft" state, and the AI timeout is 90 seconds against a 30-second target.
* Sessions last 8 hours; the PDF requires a 30-minute idle timeout.
* Redaction is pattern-based and does not detect names. It covers uploaded text and chat messages, but **not** facts the faculty member edits or the "focus" field before they go to Claude.
* ClamAV is optional by default, so files may be stored as `not-scanned`.
* Daily backup is a manual `pg_dump` command, not a scheduled job.
* Source types, audience styles, goal rules and channel formats are database rows with no admin screen.

---

## 6. Response to the design feedback

| Comment | Where addressed |
| --- | --- |
| Revise against the new requirements | Sections 4 and 5 |
| Higher-level architecture | Section 1 |
| Context diagram | Section 1.1 |
| ERD missing details | Section 2 |
| Why store sentence checks and check results? | `sentence_check`, `check_result` in 2.2 |
| Channel credentials | Section 2.5: none stored or needed |
| What a template consists of; why separate from graphics | Start of section 2.3 |
| Posted date | `content_request.publish_on` |
| Knowledge base | `kb_chunk`, processes 7.3 and 8.0 |
| Gaps | Section 5 (a calendar "gaps" view is still not built) |
| Level 1 processes connected, less detail | Section 3.1 |
| Who writes and who checks the draft | Claude or the faculty member writes (3.4, `draft.created_by`); the Java rule engine checks (3.5) |
| More Level 2 processes | Sections 3.2 to 3.9 |
| Multiple templates per category and audience | `layout`, `layout_assignment`, `audience_style` |
| Threat model; CIS macOS Benchmark | **Not addressed here.** Outside this update |
