-- A faculty member's planned posts on the content calendar: ideas that have no request yet.
CREATE TABLE planned_post (
    id           BIGSERIAL PRIMARY KEY,
    owner_id     BIGINT NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    title        TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
    plan_date    DATE NOT NULL,
    channel      TEXT NOT NULL CHECK (channel IN ('website', 'instagram', 'both')),
    content_type TEXT NOT NULL CHECK (char_length(content_type) <= 60),
    note         TEXT CHECK (char_length(note) <= 500),
    request_id   BIGINT REFERENCES content_request(id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX planned_post_owner_idx ON planned_post (owner_id, plan_date);
