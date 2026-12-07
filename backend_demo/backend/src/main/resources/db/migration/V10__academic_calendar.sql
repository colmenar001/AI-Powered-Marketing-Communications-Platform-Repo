-- The academic calendar: terms, deadlines, breaks, exams and university events. Like templates, it is data an Admin
-- maintains in the dashboard, and the public news site reads it, so no date is hard-coded in either program.
CREATE TABLE academic_event (
  id          BIGSERIAL PRIMARY KEY,
  title       TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  category    TEXT NOT NULL CHECK (category IN ('classes', 'deadline', 'break', 'exams', 'event')),
  term        TEXT NOT NULL CHECK (char_length(btrim(term)) BETWEEN 1 AND 40),
  start_date  DATE NOT NULL,
  end_date    DATE,
  description TEXT CHECK (char_length(description) <= 500),
  source      TEXT NOT NULL DEFAULT 'official' CHECK (source IN ('official', 'sample')),   -- 'sample' = placeholder, shown with a notice
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date IS NULL OR end_date >= start_date)
);
CREATE INDEX academic_event_start_idx ON academic_event (start_date);
CREATE INDEX academic_event_term_idx  ON academic_event (term, start_date);

-- Placeholder dates for 2026-27 so every screen has something to show. They are NOT the official calendar: they are
-- marked 'sample' and the public page says so. Replace them with the registrar's dates (Admin > Academic calendar).
INSERT INTO academic_event (title, category, term, start_date, end_date, description, source) VALUES
  ('Fall classes begin', 'classes', 'Fall 2026', '2026-08-24', NULL, 'The first day of fall classes.', 'sample'),
  ('Last day to add or drop a course', 'deadline', 'Fall 2026', '2026-08-28', NULL, 'After this date a dropped course may appear on your record.', 'sample'),
  ('Labor Day: no classes', 'break', 'Fall 2026', '2026-09-07', NULL, 'The university is closed.', 'sample'),
  ('Fall break: no classes', 'break', 'Fall 2026', '2026-10-12', '2026-10-13', 'A short break in the middle of the fall term.', 'sample'),
  ('Midterm grades due', 'deadline', 'Fall 2026', '2026-10-16', NULL, 'Faculty submit midterm grades.', 'sample'),
  ('Advising week for spring registration', 'event', 'Fall 2026', '2026-10-19', '2026-10-23', 'Meet your advisor to plan your spring schedule.', 'sample'),
  ('Last day to withdraw from a course', 'deadline', 'Fall 2026', '2026-10-30', NULL, 'A withdrawal shows as a W instead of a grade.', 'sample'),
  ('Spring registration opens', 'event', 'Fall 2026', '2026-11-02', NULL, 'Register for spring courses.', 'sample'),
  ('Thanksgiving break: no classes', 'break', 'Fall 2026', '2026-11-25', '2026-11-29', 'Classes resume the following Monday.', 'sample'),
  ('Last day of fall classes', 'classes', 'Fall 2026', '2026-12-04', NULL, 'The final regular class day.', 'sample'),
  ('Fall final exams', 'exams', 'Fall 2026', '2026-12-07', '2026-12-11', 'Check your course syllabus for your exam time and room.', 'sample'),
  ('Winter break', 'break', 'Fall 2026', '2026-12-12', '2027-01-10', 'The university is on its winter schedule.', 'sample'),
  ('Final grades due', 'deadline', 'Fall 2026', '2026-12-15', NULL, 'Faculty submit final fall grades.', 'sample'),
  ('Spring classes begin', 'classes', 'Spring 2027', '2027-01-11', NULL, 'The first day of spring classes.', 'sample'),
  ('Martin Luther King Jr. Day: no classes', 'break', 'Spring 2027', '2027-01-18', NULL, 'The university is closed.', 'sample'),
  ('Last day to add or drop a course', 'deadline', 'Spring 2027', '2027-01-22', NULL, 'After this date a dropped course may appear on your record.', 'sample'),
  ('Internship and career fair', 'event', 'Spring 2027', '2027-02-17', NULL, 'Meet employers hiring CIS students and graduates.', 'sample'),
  ('Midterm grades due', 'deadline', 'Spring 2027', '2027-03-05', NULL, 'Faculty submit midterm grades.', 'sample'),
  ('Spring break: no classes', 'break', 'Spring 2027', '2027-03-08', '2027-03-12', 'Classes resume the following Monday.', 'sample'),
  ('Easter break: no classes', 'break', 'Spring 2027', '2027-03-26', '2027-03-29', 'Classes resume Tuesday.', 'sample'),
  ('Last day to withdraw from a course', 'deadline', 'Spring 2027', '2027-04-02', NULL, 'A withdrawal shows as a W instead of a grade.', 'sample'),
  ('Fall 2027 registration opens', 'event', 'Spring 2027', '2027-04-05', NULL, 'Register for fall courses.', 'sample'),
  ('CIS Senior Design Showcase', 'event', 'Spring 2027', '2027-04-23', NULL, 'Senior teams present their year-long projects.', 'sample'),
  ('Last day of spring classes', 'classes', 'Spring 2027', '2027-04-30', NULL, 'The final regular class day.', 'sample'),
  ('Spring final exams', 'exams', 'Spring 2027', '2027-05-03', '2027-05-07', 'Check your course syllabus for your exam time and room.', 'sample'),
  ('Commencement', 'event', 'Spring 2027', '2027-05-08', NULL, 'Congratulations to the graduating class.', 'sample'),
  ('Final grades due', 'deadline', 'Spring 2027', '2027-05-11', NULL, 'Faculty submit final spring grades.', 'sample'),
  ('Summer session I begins', 'classes', 'Summer 2027', '2027-05-17', NULL, 'The first summer session starts.', 'sample'),
  ('Memorial Day: no classes', 'break', 'Summer 2027', '2027-05-31', NULL, 'The university is closed.', 'sample'),
  ('Summer session I ends', 'classes', 'Summer 2027', '2027-06-25', NULL, 'The first summer session ends.', 'sample'),
  ('Summer session II begins', 'classes', 'Summer 2027', '2027-06-28', NULL, 'The second summer session starts.', 'sample'),
  ('Independence Day observed: no classes', 'break', 'Summer 2027', '2027-07-05', NULL, 'The university is closed.', 'sample'),
  ('Summer session II ends', 'classes', 'Summer 2027', '2027-08-06', NULL, 'The second summer session ends.', 'sample');
