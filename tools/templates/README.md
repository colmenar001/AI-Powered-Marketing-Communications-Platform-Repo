# Template system seed (FR-3)

Faculty pick **channel → source type → audience** (plus goal and 0–3 photos) and the system generates an editable, on-brand graphic. Nothing is hard-coded: every rule is a database row, and one generic resolver combines them.

| Piece | Rows | Where it is used |
| --- | --- | --- |
| Channel formats | Website 1200×630 (12×6 grid), Instagram 1080×1080 (12×12); LinkedIn, Facebook, Story planned | canvas size, safe margins, grid |
| Source types | research paper, senior design, event, industry talk, course, major/minor, achievement | which text fills the slots |
| Audience styles | faculty, college, high school (Industry/alumni → faculty, Parents → college) | type scale, case, how many details, gold rule weight, which family is suggested first |
| Goals | share a finding, registrations, celebrate, recruit, awareness | Instagram call to action, which detail comes first |
| Brand kits | global (CIS) and a sample ENG kit | colors, fonts, department name, logos |
| Layouts | 3 families (Editorial, Full-bleed photo, Crimson type-led) × 0–3 photos × 2 formats = 24 | the arrangement on the grid |

## Regenerate after editing

Edit `layouts.py` (the 24 layouts) or `build_seed.py` (everything else), then from the repo root:

```
python3 tools/templates/build_seed.py
```

It rewrites three files from the same data:

- `backend_demo/backend/src/main/resources/db/migration/V16__template_seed.sql`
- `frontend_demo/dashboard/src/template-data/seed.json` (demo/mock mode)
- `backend_demo/backend/src/test/resources/template-seed.json` (backend tests)

V16 has already run on a database that is in use, so a changed seed needs a **new** migration (V17…) rather than an edit to V16. Admins can also change layouts, rules and the brand kit from the dashboard (Admin → Layouts, Brand kit).

## Code map

- Backend `…/studio/template/`: `TemplateResolver` (the generator), `DesignValidator` (rules), `DesignRenderer` (Java2D PNG, bundled Roboto Condensed), `TemplateService` (database, access, photos), `TemplateController` (faculty), `LayoutAdminController` (admin). Tests: `TemplateEngineTest` renders and checks all 2,520 combinations.
- Dashboard: `src/lib-template.js` mirrors the resolver and checks; `components/template/` (renderer, editor, picker); `components/admin/` (brand kit, layouts); `api/mockTemplates.js` (demo mode).
- Schema: `V15__template_system.sql`.

## Additions to the TEMPLATE_SYSTEM.md layout schema

`photoCount` on a layout; `shape: "line"` with `edge`, `length` and `fill.weight` (rules and gaps between photos); `align`/`valign` on text and logos; `styleOverrides` per layout; slot sources `brand:departmentName` and `cta`; `maxItems`/`maxItemChars` on the details element; logo `heightPx`; a default photo `focal` point; `nowrap` on one-line text styles.
