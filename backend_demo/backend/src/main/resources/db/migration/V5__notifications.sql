-- Emails waiting to be sent, so a failed email can be retried without losing the decision (design: NOTIFICATION).
CREATE TABLE notification (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES app_user(id),
  type        TEXT NOT NULL CHECK (type IN ('decision', 'scheduled', 'overdue')),
  request_id  BIGINT REFERENCES content_request(id) ON DELETE CASCADE,
  subject     TEXT NOT NULL,
  body        TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed')),
  attempts    INT NOT NULL DEFAULT 0,
  sent_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX notification_queue_idx ON notification (status) WHERE status = 'queued';
