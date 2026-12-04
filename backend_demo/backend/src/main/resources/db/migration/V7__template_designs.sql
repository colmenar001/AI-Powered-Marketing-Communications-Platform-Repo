-- Templates are data, not code: every template now stores its own design, so an Admin can add as many
-- different templates as needed without a code change. The renderer (server) and the preview (dashboard)
-- both read these columns.
ALTER TABLE graphic_template ADD COLUMN layout       TEXT NOT NULL DEFAULT 'photo-right' CHECK (layout IN ('photo-right', 'photo-left', 'photo-top', 'text-only'));
ALTER TABLE graphic_template ADD COLUMN bg_color     TEXT NOT NULL DEFAULT '#97002E' CHECK (bg_color ~ '^#[0-9A-Fa-f]{6}$');
ALTER TABLE graphic_template ADD COLUMN accent_color TEXT NOT NULL DEFAULT '#FBAF3F' CHECK (accent_color ~ '^#[0-9A-Fa-f]{6}$');
ALTER TABLE graphic_template ADD COLUMN text_color   TEXT NOT NULL DEFAULT '#FFFFFF' CHECK (text_color ~ '^#[0-9A-Fa-f]{6}$');
ALTER TABLE graphic_template ADD COLUMN footer_text  TEXT NOT NULL DEFAULT 'Gannon University · Computer and Information Science' CHECK (char_length(footer_text) <= 80);
ALTER TABLE graphic_template ADD COLUMN photo_shape  TEXT NOT NULL DEFAULT 'circle' CHECK (photo_shape IN ('circle', 'square'));

-- Square and tall templates (Instagram) default to the centered layout.
UPDATE graphic_template SET layout = 'photo-top' WHERE width <= height * 1.3;
-- The ten original Website templates used to differ only by name. Give them three real layouts in turn.
UPDATE graphic_template SET layout = CASE (id - 1) % 3 WHEN 0 THEN 'photo-right' WHEN 1 THEN 'photo-left' ELSE 'photo-top' END
 WHERE channel = 'website' AND id <= 10;
-- The seeded Instagram "Quote" template is text only.
UPDATE graphic_template SET layout = 'text-only' WHERE channel = 'instagram' AND name = 'Instagram Quote';
