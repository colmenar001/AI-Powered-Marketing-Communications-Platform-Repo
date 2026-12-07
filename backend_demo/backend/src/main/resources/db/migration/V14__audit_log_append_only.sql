-- The audit log is a record of who did what. Rows can be added and (by the retention job) removed when they are old,
-- but never edited, so nobody can quietly change history. Editing a row raises an error.
CREATE FUNCTION audit_log_no_update() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_log rows cannot be changed' USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_log_no_update BEFORE UPDATE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_no_update();
