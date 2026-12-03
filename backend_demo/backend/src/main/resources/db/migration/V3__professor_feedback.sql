-- Professor feedback (2026-11): multiple departments, template management, audience-tailored posts,
-- personal-vs-official posting, and a department knowledge base for students and faculty.

-- ---------------------------------------------------------------- departments
CREATE TABLE department (
  id         BIGSERIAL PRIMARY KEY,
  code       TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- CIS must be id 1: every existing row below is assigned to it. The other two are examples an Admin can rename.
INSERT INTO department (code, name) VALUES
  ('CIS', 'Computer and Information Science'),
  ('ENG', 'Engineering'),
  ('BUS', 'Business');

ALTER TABLE app_user        ADD COLUMN department_id BIGINT NOT NULL DEFAULT 1 REFERENCES department(id);
ALTER TABLE content_request ADD COLUMN department_id BIGINT NOT NULL DEFAULT 1 REFERENCES department(id);

-- ---------------------------------------------------------------- audience and destination
-- audience: the one group this post is written for (a request is created per audience).
-- group_id: the first request of a set of sibling posts made from the same source.
-- destination: 'official' needs approval; 'personal' (a faculty member's own accounts) does not.
ALTER TABLE content_request ADD COLUMN audience    TEXT;
ALTER TABLE content_request ADD COLUMN group_id    BIGINT;
ALTER TABLE content_request ADD COLUMN destination TEXT NOT NULL DEFAULT 'official' CHECK (destination IN ('official', 'personal'));
UPDATE content_request SET group_id = id;

-- ---------------------------------------------------------------- template management
CREATE TABLE graphic_template (
  id            BIGSERIAL PRIMARY KEY,
  department_id BIGINT REFERENCES department(id),   -- NULL = available to every department
  name          TEXT NOT NULL,
  channel       TEXT NOT NULL DEFAULT 'website',
  width         INT NOT NULL DEFAULT 1200,
  height        INT NOT NULL DEFAULT 630,
  active        BOOLEAN NOT NULL DEFAULT TRUE,       -- retired templates stay so old posts still show their graphic
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- The ten templates that used to be hard-coded in the dashboard. Inserted in order, so ids are 1..10.
INSERT INTO graphic_template (name) VALUES
  ('Research Spotlight'), ('Event Announcement'), ('Achievement'), ('New Course'), ('Lab Opening'),
  ('Guest Speaker'), ('Student Project'), ('Deadline Reminder'), ('Quote Card'), ('Photo Feature');
-- content_request.template used to be a 0-based position in that list; it is now a template id.
UPDATE content_request SET template = template + 1;
ALTER TABLE content_request ALTER COLUMN template SET DEFAULT 1;

-- ---------------------------------------------------------------- knowledge base
ALTER TABLE kb_chunk ADD COLUMN department_id BIGINT NOT NULL DEFAULT 1 REFERENCES department(id);
ALTER TABLE kb_chunk ADD COLUMN audience TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('student', 'faculty', 'all'));
ALTER TABLE kb_chunk ADD COLUMN category TEXT NOT NULL DEFAULT 'General';
UPDATE kb_chunk SET category = 'Background';

-- Placeholder entries so every category the professor listed has something to show.
-- They are labelled as samples on purpose: replace each with the official text from the catalog or HR.
INSERT INTO kb_chunk (source, heading, text, audience, category) VALUES
 ('sample', 'Course prerequisites', 'SAMPLE ENTRY. Replace with the official prerequisite list from the course catalog, for example which course must be passed before CIS 480.', 'student', 'Course prerequisites'),
 ('sample', 'Course schedules', 'SAMPLE ENTRY. Replace with the semester course schedule: course, days, times, room and instructor.', 'student', 'Course schedules'),
 ('sample', 'Financial aid', 'SAMPLE ENTRY. Replace with the financial aid steps, deadlines and the office to contact.', 'student', 'Financial aid'),
 ('sample', 'Bachelor degree requirements', 'SAMPLE ENTRY. Replace with the credit hours and required courses for each CIS bachelor degree.', 'student', 'Bachelor degree requirements'),
 ('sample', 'Admission requirements', 'SAMPLE ENTRY. Replace with the admission requirements and application deadlines for prospective students.', 'student', 'Admission requirements'),
 ('sample', 'Promotion requirements', 'SAMPLE ENTRY. Replace with the faculty promotion and tenure criteria and the review timeline.', 'faculty', 'Promotion requirements'),
 ('sample', 'University policies', 'SAMPLE ENTRY. Replace with the university policies faculty must follow (academic integrity, grading, conduct).', 'faculty', 'University policies'),
 ('sample', 'HR benefits', 'SAMPLE ENTRY. Replace with the faculty HR benefits summary: health plans, retirement, leave.', 'faculty', 'HR benefits');
