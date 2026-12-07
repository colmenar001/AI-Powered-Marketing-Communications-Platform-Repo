-- Template system (FR-3): faculty pick channel -> source type -> audience (-> goal, 0-3 photos) and the system
-- generates an editable, on-brand graphic. Nothing is hard-coded: formats, text slots, audience styles, goal rules,
-- brand kits and layouts are all rows here, and one generic resolver combines them (see studio/template/).
-- The old graphic_template path keeps working for existing requests until it is retired on purpose.
-- Safe on existing data: new tables and one new nullable column on content_request.
-- JSON columns follow the repo convention (TEXT read with Jackson) plus PostgreSQL 16's IS JSON check.

-- ---------------------------------------------------------------- reference data
CREATE TABLE channel_format (
  code    TEXT PRIMARY KEY,                                      -- website_feature, instagram_square, ...
  channel TEXT NOT NULL,                                         -- website | instagram | linkedin | facebook | story
  label   TEXT NOT NULL,
  width   INT  NOT NULL CHECK (width BETWEEN 100 AND 4000),
  height  INT  NOT NULL CHECK (height BETWEEN 100 AND 4000),
  grid    TEXT NOT NULL CHECK (grid IS JSON OBJECT),            -- {"cols":12,"rows":12,"safe":{"top":72,...}}
  active  BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE source_type (
  code          TEXT PRIMARY KEY,                                -- research_paper, event, ...
  label         TEXT NOT NULL,
  content_types TEXT NOT NULL CHECK (content_types IS JSON ARRAY), -- [{"type":"Event or talk","eyebrow":"Event"}]: wizard answers it maps from
  slots         TEXT NOT NULL CHECK (slots IS JSON ARRAY),       -- [{"key","label","kind","source","maxChars","priority","required"}]
  active        BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE audience_style (
  code         TEXT PRIMARY KEY,                                 -- faculty, college, high_school
  label        TEXT NOT NULL,
  audiences    TEXT NOT NULL CHECK (audiences IS JSON ARRAY),    -- wizard audience answers it maps from
  tokens       TEXT NOT NULL CHECK (tokens IS JSON OBJECT),      -- headlineScale, headlineCase, detailSlots, maxCharsFactor, accentWeight
  family_order TEXT NOT NULL DEFAULT '[]' CHECK (family_order IS JSON ARRAY),
  is_default   BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE UNIQUE INDEX audience_style_one_default ON audience_style (is_default) WHERE is_default;

CREATE TABLE goal_rule (
  code       TEXT PRIMARY KEY,                                   -- share_finding, registrations, ...
  label      TEXT NOT NULL,
  goals      TEXT NOT NULL CHECK (goals IS JSON ARRAY),          -- wizard goal answers it maps from
  cta        TEXT CHECK (cta IS NULL OR char_length(cta) <= 40), -- Instagram call to action ("link in bio": no clickable links)
  emphasis   TEXT,                                               -- slot key shown first in the details
  is_default BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE UNIQUE INDEX goal_rule_one_default ON goal_rule (is_default) WHERE is_default;

-- ---------------------------------------------------------------- images (faculty uploads, admin library, logos)
CREATE TABLE image_asset (
  id            BIGSERIAL PRIMARY KEY,
  department_id BIGINT REFERENCES department(id),
  kind          TEXT NOT NULL CHECK (kind IN ('upload', 'library', 'logo')),
  owner_id      BIGINT REFERENCES app_user(id),
  request_id    BIGINT REFERENCES content_request(id) ON DELETE SET NULL,
  file_path     TEXT NOT NULL,
  width         INT  NOT NULL CHECK (width > 0),
  height        INT  NOT NULL CHECK (height > 0),
  alt_text      TEXT,
  credit        TEXT,
  status        TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'retired')),
  approved_by   BIGINT REFERENCES app_user(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- brand kits (NULL department = global default)
CREATE TABLE brand_kit (
  id            BIGSERIAL PRIMARY KEY,
  department_id BIGINT REFERENCES department(id),
  tokens        TEXT NOT NULL CHECK (tokens IS JSON OBJECT),     -- colors, styles, departmentName, logos
  updated_by    BIGINT REFERENCES app_user(id),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX brand_kit_department_uq ON brand_kit (coalesce(department_id, 0));

-- ---------------------------------------------------------------- layouts and where they apply
CREATE TABLE layout (
  id            BIGSERIAL PRIMARY KEY,
  department_id BIGINT REFERENCES department(id),                -- NULL = every department
  name          TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
  format_code   TEXT NOT NULL REFERENCES channel_format(code),
  family        TEXT NOT NULL CHECK (char_length(family) BETWEEN 1 AND 40),
  photo_count   INT  NOT NULL CHECK (photo_count BETWEEN 0 AND 3),
  definition    TEXT NOT NULL CHECK (definition IS JSON OBJECT),
  version       INT  NOT NULL DEFAULT 1,
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'retired')),
  created_by    BIGINT REFERENCES app_user(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE layout_assignment (
  id             BIGSERIAL PRIMARY KEY,
  layout_id      BIGINT NOT NULL REFERENCES layout(id) ON DELETE CASCADE,
  source_type    TEXT REFERENCES source_type(code),              -- NULL = any source type
  audience_style TEXT REFERENCES audience_style(code),           -- NULL = any audience
  priority       INT  NOT NULL DEFAULT 100
);
CREATE UNIQUE INDEX layout_assignment_uq ON layout_assignment (layout_id, coalesce(source_type, ''), coalesce(audience_style, ''));

-- ---------------------------------------------------------------- the faculty member's saved design (one per request)
-- A full snapshot (tokens copied in), so a later layout or brand-kit edit never restyles a finished or approved post.
CREATE TABLE template_instance (
  id             BIGSERIAL PRIMARY KEY,
  request_id     BIGINT NOT NULL UNIQUE REFERENCES content_request(id) ON DELETE CASCADE,
  layout_id      BIGINT NOT NULL REFERENCES layout(id) ON DELETE RESTRICT,
  layout_version INT  NOT NULL,
  document       TEXT NOT NULL CHECK (document IS JSON OBJECT),
  checks         TEXT NOT NULL DEFAULT '[]' CHECK (checks IS JSON ARRAY),   -- same shape as check_result: [{"level","label"}]
  updated_by     TEXT NOT NULL,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE content_request ADD COLUMN layout_id BIGINT REFERENCES layout(id) ON DELETE RESTRICT;

-- ---------------------------------------------------------------- indexes on every foreign key (V9 convention)
CREATE INDEX image_asset_request_idx        ON image_asset (request_id);
CREATE INDEX image_asset_department_idx     ON image_asset (department_id);
CREATE INDEX image_asset_owner_idx          ON image_asset (owner_id);
CREATE INDEX layout_department_idx          ON layout (department_id);
CREATE INDEX layout_format_idx              ON layout (format_code, status);
CREATE INDEX layout_assignment_layout_idx   ON layout_assignment (layout_id);
CREATE INDEX template_instance_layout_idx   ON template_instance (layout_id);
CREATE INDEX content_request_layout_idx     ON content_request (layout_id);
