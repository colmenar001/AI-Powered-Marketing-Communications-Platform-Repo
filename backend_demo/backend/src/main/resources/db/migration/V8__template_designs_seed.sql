-- Real designs for the seeded templates. Each content type gets its own palette, layout and footer (all text and
-- footer colors pass WCAG AA), and a few more Instagram templates are added, including a 4:5 portrait one.
-- Templates are plain rows: the Admin can still edit, duplicate or retire any of these in the dashboard.
-- Updates match by name and only touch the seeded, unmodified rows (an Admin's own templates are left alone).
UPDATE graphic_template SET layout = 'photo-right', bg_color = '#97002E', accent_color = '#FBAF3F', text_color = '#FFFFFF', footer_text = 'Gannon University · CIS Research', photo_shape = 'circle'
 WHERE name = 'Research Spotlight' AND channel = 'website' AND department_id IS NULL;
UPDATE graphic_template SET layout = 'photo-left', bg_color = '#1F3A5F', accent_color = '#FBAF3F', text_color = '#FFFFFF', footer_text = 'Gannon CIS · Join us', photo_shape = 'square'
 WHERE name = 'Event Announcement' AND channel = 'website' AND department_id IS NULL;
UPDATE graphic_template SET layout = 'photo-right', bg_color = '#6E0021', accent_color = '#FBAF3F', text_color = '#FFFFFF', footer_text = 'Congratulations from Gannon CIS', photo_shape = 'circle'
 WHERE name = 'Achievement' AND channel = 'website' AND department_id IS NULL;
UPDATE graphic_template SET layout = 'photo-left', bg_color = '#0B5D6B', accent_color = '#FBAF3F', text_color = '#FFFFFF', footer_text = 'Gannon CIS · New course', photo_shape = 'square'
 WHERE name = 'New Course' AND channel = 'website' AND department_id IS NULL;
UPDATE graphic_template SET layout = 'photo-right', bg_color = '#212529', accent_color = '#4FD1C5', text_color = '#FFFFFF', footer_text = 'Gannon CIS · Labs and research opportunities', photo_shape = 'square'
 WHERE name = 'Lab Opening' AND channel = 'website' AND department_id IS NULL;
UPDATE graphic_template SET layout = 'photo-left', bg_color = '#3B2A5E', accent_color = '#FBAF3F', text_color = '#FFFFFF', footer_text = 'Gannon CIS · Guest Speaker Series', photo_shape = 'circle'
 WHERE name = 'Guest Speaker' AND channel = 'website' AND department_id IS NULL;
UPDATE graphic_template SET layout = 'photo-right', bg_color = '#FBAF3F', accent_color = '#97002E', text_color = '#3A0F19', footer_text = 'Gannon CIS · Student Projects', photo_shape = 'square'
 WHERE name = 'Student Project' AND channel = 'website' AND department_id IS NULL;
UPDATE graphic_template SET layout = 'text-only', bg_color = '#212529', accent_color = '#FBAF3F', text_color = '#FFFFFF', footer_text = 'Gannon CIS · Mark your calendar', photo_shape = 'circle'
 WHERE name = 'Deadline Reminder' AND channel = 'website' AND department_id IS NULL;
UPDATE graphic_template SET layout = 'text-only', bg_color = '#F6E6EB', accent_color = '#97002E', text_color = '#3A0F19', footer_text = 'Gannon CIS · In their words', photo_shape = 'circle'
 WHERE name = 'Quote Card' AND channel = 'website' AND department_id IS NULL;
UPDATE graphic_template SET layout = 'photo-left', bg_color = '#F1EEEA', accent_color = '#97002E', text_color = '#212529', footer_text = 'Gannon CIS · Photo feature', photo_shape = 'square'
 WHERE name = 'Photo Feature' AND channel = 'website' AND department_id IS NULL;
UPDATE graphic_template SET layout = 'photo-top', bg_color = '#97002E', accent_color = '#FBAF3F', text_color = '#FFFFFF', footer_text = 'Gannon University · CIS Research', photo_shape = 'circle'
 WHERE name = 'Instagram Spotlight' AND channel = 'instagram' AND department_id IS NULL;
UPDATE graphic_template SET layout = 'photo-top', bg_color = '#1F3A5F', accent_color = '#FBAF3F', text_color = '#FFFFFF', footer_text = 'Gannon CIS · Join us', photo_shape = 'square'
 WHERE name = 'Instagram Event' AND channel = 'instagram' AND department_id IS NULL;
UPDATE graphic_template SET layout = 'photo-top', bg_color = '#FBAF3F', accent_color = '#97002E', text_color = '#3A0F19', footer_text = 'Congratulations from Gannon CIS', photo_shape = 'circle'
 WHERE name = 'Instagram Achievement' AND channel = 'instagram' AND department_id IS NULL;
UPDATE graphic_template SET layout = 'text-only', bg_color = '#212529', accent_color = '#FBAF3F', text_color = '#FFFFFF', footer_text = 'Gannon CIS · In their words', photo_shape = 'circle'
 WHERE name = 'Instagram Quote' AND channel = 'instagram' AND department_id IS NULL;

INSERT INTO graphic_template (name, channel, width, height, layout, bg_color, accent_color, text_color, footer_text, photo_shape) VALUES
  ('Instagram Course', 'instagram', 1080, 1080, 'photo-top', '#0B5D6B', '#FBAF3F', '#FFFFFF', 'Gannon CIS · New course', 'square'),
  ('Instagram Lab', 'instagram', 1080, 1080, 'photo-top', '#212529', '#4FD1C5', '#FFFFFF', 'Gannon CIS · Labs and research', 'square'),
  ('Instagram Student Project', 'instagram', 1080, 1080, 'photo-top', '#F6E6EB', '#97002E', '#3A0F19', 'Gannon CIS · Student Projects', 'circle'),
  ('Instagram Deadline', 'instagram', 1080, 1080, 'text-only', '#6E0021', '#FBAF3F', '#FFFFFF', 'Gannon CIS · Mark your calendar', 'circle'),
  ('Instagram Portrait Spotlight', 'instagram', 1080, 1350, 'photo-top', '#3B2A5E', '#FBAF3F', '#FFFFFF', 'Gannon CIS · Faculty Spotlight', 'circle');
