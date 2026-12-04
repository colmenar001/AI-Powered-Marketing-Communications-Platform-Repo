-- Completes the schema: indexes for every lookup the app makes, and constraints that stop bad data at the database
-- instead of relying only on the application. Safe on existing data: it adds no columns and rewrites no rows.

-- ---------------------------------------------------------------- indexes
-- Foreign keys are not indexed automatically in PostgreSQL. Without these, opening a request, deleting one (the
-- cascade) and every join scan the whole child table, and that gets slower as posts pile up.
CREATE INDEX IF NOT EXISTS app_user_department_idx         ON app_user (department_id);
CREATE INDEX IF NOT EXISTS auth_session_user_idx           ON auth_session (user_id);
CREATE INDEX IF NOT EXISTS document_request_idx            ON document (request_id);
CREATE INDEX IF NOT EXISTS key_fact_request_idx            ON key_fact (request_id, position);
CREATE INDEX IF NOT EXISTS sentence_check_draft_idx        ON sentence_check (draft_id, position);
CREATE INDEX IF NOT EXISTS check_result_draft_idx          ON check_result (draft_id);
CREATE INDEX IF NOT EXISTS approval_request_idx            ON approval (request_id, created_at DESC);
CREATE INDEX IF NOT EXISTS approval_draft_idx              ON approval (draft_id);
CREATE INDEX IF NOT EXISTS approval_approver_idx           ON approval (approver_id);
CREATE INDEX IF NOT EXISTS notification_request_idx        ON notification (request_id);
CREATE INDEX IF NOT EXISTS notification_user_idx           ON notification (user_id);
CREATE INDEX IF NOT EXISTS kb_chunk_department_idx         ON kb_chunk (department_id);
CREATE INDEX IF NOT EXISTS graphic_template_department_idx ON graphic_template (department_id);

-- The queries behind each screen.
CREATE INDEX IF NOT EXISTS content_request_owner_idx       ON content_request (owner_id, updated_at DESC);          -- "My requests"
CREATE INDEX IF NOT EXISTS content_request_queue_idx       ON content_request (department_id, status, updated_at DESC); -- approver queue
CREATE INDEX IF NOT EXISTS content_request_template_idx    ON content_request (template);                           -- "is this template in use?"
CREATE INDEX IF NOT EXISTS content_request_published_idx   ON content_request (publish_on DESC) WHERE status = 'Published';  -- public news site
CREATE INDEX IF NOT EXISTS content_request_scheduled_idx   ON content_request (publish_on) WHERE status = 'Scheduled';       -- publishes scheduled posts when due
CREATE INDEX IF NOT EXISTS audit_log_time_idx              ON audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_user_idx              ON audit_log (user_email, created_at DESC);

-- ---------------------------------------------------------------- integrity
-- A request can only be in a state the workflow can produce (these are all the statuses the code ever sets).
ALTER TABLE content_request ADD CONSTRAINT content_request_status_check
  CHECK (status IN ('Draft', 'Needs review', 'In review', 'Sent back', 'Approved', 'Scheduled', 'Published', 'Posted'));
ALTER TABLE content_request ADD CONSTRAINT content_request_channel_check
  CHECK (channel IN ('website', 'instagram', 'linkedin', 'newsletter'));
-- A request always points at a real template. Templates are retired, never deleted, so old posts keep their graphic.
ALTER TABLE content_request ADD CONSTRAINT content_request_template_fkey
  FOREIGN KEY (template) REFERENCES graphic_template (id) ON DELETE RESTRICT;

-- The Admin form already enforces these; now the database does too.
ALTER TABLE graphic_template ADD CONSTRAINT graphic_template_channel_check
  CHECK (channel IN ('website', 'instagram', 'linkedin', 'newsletter'));
ALTER TABLE graphic_template ADD CONSTRAINT graphic_template_size_check
  CHECK (width BETWEEN 100 AND 4000 AND height BETWEEN 100 AND 4000);
ALTER TABLE graphic_template ADD CONSTRAINT graphic_template_name_check
  CHECK (char_length(btrim(name)) > 0);

-- Refresh the planner's statistics for our tables so the new indexes are used from the first query.
-- (Plain ANALYZE would also try Postgres's own system tables and print permission warnings.)
ANALYZE content_request;
ANALYZE draft;
ANALYZE key_fact;
ANALYZE sentence_check;
ANALYZE document;
ANALYZE approval;
ANALYZE graphic_template;
ANALYZE audit_log;
