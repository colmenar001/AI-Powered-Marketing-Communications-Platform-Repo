-- Spring 2027 dates from the department. The calendar now ends at Erie commencement, May 8, 2027.
-- Later entries are retired, not deleted, so an Admin can switch them back on.
UPDATE academic_event SET active = FALSE WHERE start_date > DATE '2027-05-08';

UPDATE academic_event SET title = 'First day of classes' WHERE term = 'Spring 2027' AND title = 'First day of the semester';
UPDATE academic_event SET start_date = DATE '2027-03-01', end_date = DATE '2027-03-07',
    description = 'No classes. Classes resume March 8.' WHERE term = 'Spring 2027' AND title = 'Spring break: no classes';

INSERT INTO academic_event (title, category, term, start_date, end_date, description) VALUES
    ('Winter break: no classes', 'break', 'Spring 2027', DATE '2026-12-19', DATE '2027-01-10', 'Classes begin January 11, 2027.'),
    ('Classes resume after spring break', 'classes', 'Spring 2027', DATE '2027-03-08', NULL, NULL),
    ('Classes resume after Easter break', 'classes', 'Spring 2027', DATE '2027-03-31', NULL, NULL);
