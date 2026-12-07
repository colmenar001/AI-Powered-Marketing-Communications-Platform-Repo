-- Student clubs: a list the Admin maintains (like templates), shown on the public Clubs page and used by the advisor chatbot.
-- A request can name the club it is for, so the club's page can list its upcoming events.
CREATE TABLE club (
  id            BIGSERIAL PRIMARY KEY,
  name          TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  category      TEXT NOT NULL CHECK (category IN ('tech', 'academic', 'arts', 'sports', 'culture', 'service', 'other')),
  description   TEXT NOT NULL CHECK (char_length(btrim(description)) BETWEEN 1 AND 500),
  meets         TEXT CHECK (char_length(meets) <= 120),
  location      TEXT CHECK (char_length(location) <= 120),
  contact_email TEXT CHECK (char_length(contact_email) <= 120),
  website       TEXT CHECK (char_length(website) <= 200),
  source        TEXT NOT NULL DEFAULT 'official' CHECK (source IN ('official', 'sample')),
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX club_name_unique ON club (lower(btrim(name)));
CREATE INDEX club_category_idx ON club (category) WHERE active;

ALTER TABLE content_request ADD COLUMN club_id BIGINT REFERENCES club (id) ON DELETE SET NULL;
CREATE INDEX content_request_club_idx ON content_request (club_id) WHERE club_id IS NOT NULL;

-- Placeholder clubs so the pages have something to show. They are NOT real Gannon clubs: they are marked 'sample' and the
-- public page says so. Replace them in the dashboard (Admin > Clubs).
INSERT INTO club (name, category, description, meets, location, contact_email, source) VALUES
  ('ACM Student Chapter','tech','Coding nights, career talks and programming contests for every skill level.','Thursdays 6:00 PM','Zurn Hall 101','acm@example.edu', 'sample'),
  ('Cybersecurity Club','tech','Capture-the-flag practice, security workshops and visits from industry speakers.','Wednesdays 7:00 PM','Zurn Hall 214','cyber@example.edu', 'sample'),
  ('Robotics Club','tech','Build and program robots and compete in regional robotics events.','Mondays 5:30 PM','Engineering Lab','robotics@example.edu', 'sample'),
  ('Women in Computing','academic','A community for women in computing: mentoring, study groups and networking.','Alternate Tuesdays 12:00 PM','Zurn Hall 120','wic@example.edu', 'sample'),
  ('Game Development Club','arts','Make small games together, share feedback and join game jams.','Fridays 4:00 PM','Zurn Hall 105','gamedev@example.edu', 'sample'),
  ('Data Science Society','academic','Data projects, Kaggle practice and talks about careers in data and AI.','Tuesdays 6:30 PM','Zurn Hall 110','datasci@example.edu', 'sample'),
  ('Esports Club','sports','Casual and competitive play in popular team games. All levels welcome.','Saturdays 2:00 PM','Student Union Game Room','esports@example.edu', 'sample'),
  ('Entrepreneurship Club','academic','Pitch ideas, meet founders and turn class projects into start-ups.','Thursdays 5:00 PM','Business Building 12','entre@example.edu', 'sample'),
  ('Tech for Good','service','Volunteer teams that build free websites and apps for local non-profits.','Alternate Sundays 3:00 PM','Library Study Room 3','techgood@example.edu', 'sample'),
  ('International Students Association','culture','Cultural nights, food festivals and a welcoming space for students from everywhere.','Fridays 5:00 PM','Student Union 2nd floor','isa@example.edu', 'sample');
