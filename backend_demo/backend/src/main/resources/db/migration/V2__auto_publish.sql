-- Website channel auto-publish: a draft that passes the fact-check is published when the
-- faculty member submits it, with no Approver step. The SHA-256 fingerprint is still stored
-- in APPROVAL as an automatic approval, which has no approver, so approver_id becomes optional.
-- Rows written by a real Approver (approve endpoint) still fill it in.
ALTER TABLE approval ALTER COLUMN approver_id DROP NOT NULL;
