-- CIS Content Studio: tables used by the feasibility demo (Website channel).
-- Names follow the Final System Design ERD.

CREATE TABLE app_user (
  id            BIGSERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('FACULTY', 'APPROVER', 'ADMIN')),
  password_hash TEXT NOT NULL,            -- Argon2id
  totp_secret   TEXT NOT NULL,            -- for the authenticator app
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE content_request (
  id               BIGSERIAL PRIMARY KEY,
  owner_id         BIGINT NOT NULL REFERENCES app_user(id),
  title            TEXT,
  content_type     TEXT NOT NULL,
  channel          TEXT NOT NULL DEFAULT 'website',
  answers          TEXT NOT NULL DEFAULT '{}',   -- guided question answers (JSON)
  template         INT NOT NULL DEFAULT 0,
  graphic_headline TEXT,
  status           TEXT NOT NULL DEFAULT 'Draft',
  comment          TEXT,
  publish_on       DATE,
  last_trace       TEXT NOT NULL DEFAULT '[]',   -- System Trace shown in the dashboard (JSON)
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE document (
  id             BIGSERIAL PRIMARY KEY,
  request_id     BIGINT NOT NULL REFERENCES content_request(id) ON DELETE CASCADE,
  file_name      TEXT NOT NULL,
  file_path      TEXT NOT NULL,
  content_type   TEXT,
  size_bytes     BIGINT NOT NULL,
  scan_result    TEXT NOT NULL,
  page_count     INT,
  scrubbed_text  TEXT,                          -- text after student data was removed
  pages_json     TEXT,                          -- scrubbed text per page (JSON array), for citations
  removed_count  INT NOT NULL DEFAULT 0
);

CREATE TABLE key_fact (
  id          BIGSERIAL PRIMARY KEY,
  request_id  BIGINT NOT NULL REFERENCES content_request(id) ON DELETE CASCADE,
  position    INT NOT NULL,
  fact_key    TEXT NOT NULL,
  fact_value  TEXT NOT NULL,
  source      TEXT,
  confirmed   BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE draft (
  id          BIGSERIAL PRIMARY KEY,
  request_id  BIGINT NOT NULL REFERENCES content_request(id) ON DELETE CASCADE,
  version     INT NOT NULL,
  headline    TEXT NOT NULL,
  summary     TEXT NOT NULL,
  body        TEXT NOT NULL,
  cta         TEXT NOT NULL,
  alt_text    TEXT,
  created_by  TEXT NOT NULL,                    -- 'claude' or the editor's email
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (request_id, version)
);

CREATE TABLE sentence_check (
  id        BIGSERIAL PRIMARY KEY,
  draft_id  BIGINT NOT NULL REFERENCES draft(id) ON DELETE CASCADE,
  position  INT NOT NULL,
  text      TEXT NOT NULL,
  status    TEXT NOT NULL CHECK (status IN ('supported', 'unclear', 'contradicted', 'none')),
  source    TEXT,
  fix_from  TEXT,
  fix_to    TEXT
);

CREATE TABLE check_result (
  id        BIGSERIAL PRIMARY KEY,
  draft_id  BIGINT NOT NULL REFERENCES draft(id) ON DELETE CASCADE,
  level     TEXT NOT NULL CHECK (level IN ('ok', 'warn', 'block')),
  label     TEXT NOT NULL
);

CREATE TABLE approval (
  id           BIGSERIAL PRIMARY KEY,
  request_id   BIGINT NOT NULL REFERENCES content_request(id) ON DELETE CASCADE,
  draft_id     BIGINT REFERENCES draft(id),
  approver_id  BIGINT NOT NULL REFERENCES app_user(id),
  decision     TEXT NOT NULL CHECK (decision IN ('APPROVED', 'SENT_BACK')),
  comment      TEXT,
  fingerprint  TEXT,                            -- SHA-256 of the approved version
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  id          BIGSERIAL PRIMARY KEY,
  user_email  TEXT,
  action      TEXT NOT NULL,
  detail      TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Knowledge base passages, searched with PostgreSQL full-text search.
CREATE TABLE kb_chunk (
  id       BIGSERIAL PRIMARY KEY,
  source   TEXT NOT NULL,
  heading  TEXT,
  text     TEXT NOT NULL,
  tsv      TSVECTOR GENERATED ALWAYS AS (to_tsvector('english', coalesce(heading, '') || ' ' || text)) STORED
);
CREATE INDEX kb_chunk_tsv ON kb_chunk USING GIN (tsv);

INSERT INTO kb_chunk (source, heading, text) VALUES
 ('cis-faculty/jordan-ellis', 'Faculty profile: Dr. Jordan Ellis',
  'Dr. Jordan Ellis is an associate professor in the Gannon University Computer and Information Science Department. Dr. Ellis teaches machine learning and embedded systems and leads research on efficient AI for low-power edge devices.'),
 ('cis-programs/computer-science', 'Program page: Computer Science, B.S.',
  'The Computer Science program at Gannon University prepares students for careers in software engineering, artificial intelligence and cybersecurity through hands-on projects and undergraduate research.'),
 ('cis-news/senior-design-2026', 'Senior design showcase',
  'CIS seniors present their year-long senior design projects to faculty, families and employers each December.');
