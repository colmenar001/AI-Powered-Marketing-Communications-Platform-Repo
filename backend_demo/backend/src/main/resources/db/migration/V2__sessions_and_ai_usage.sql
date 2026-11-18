-- Sign-in state and AI usage now survive a server restart.
-- Tokens are stored as SHA-256 hashes, so a database leak does not hand out working sessions.

CREATE TABLE auth_session (
  token_hash TEXT PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('PENDING', 'ACTIVE')),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX auth_session_expires_idx ON auth_session (expires_at);

CREATE TABLE claude_call (
  id         BIGSERIAL PRIMARY KEY,
  user_email TEXT NOT NULL,
  called_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX claude_call_time_idx ON claude_call (called_at);
