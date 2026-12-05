"""Builds the template-system seed data from one place.

Writes:
  backend_demo/backend/src/main/resources/db/migration/V16__template_seed.sql   (what Flyway loads)
  frontend_demo/dashboard/src/template-data/seed.json                          (what the dashboard's mock mode uses)
  backend_demo/backend/src/test/resources/template-seed.json                   (what the backend tests render)

Run from the repo root:  python3 tools/templates/build_seed.py
Nothing here is special-cased in code: the Java TemplateResolver and lib-template.js read these rows generically.
"""
import json
import pathlib
from layouts import BUILDERS, FORMATS, BRAND, FAMILY_STYLE

ROOT = pathlib.Path(__file__).resolve().parents[2]

# ---------------------------------------------------------------- channel formats (grid + safe area)
CHANNEL_FORMATS = [
    {"code": "website_feature", "channel": "website", "label": "Website feature image", "width": 1200, "height": 630,
     "grid": {"cols": 12, "rows": 6, "safe": FORMATS["website_feature"]["safe"]}, "active": True},
    {"code": "instagram_square", "channel": "instagram", "label": "Instagram square", "width": 1080, "height": 1080,
     "grid": {"cols": 12, "rows": 12, "safe": FORMATS["instagram_square"]["safe"]}, "active": True},
    # Planned, not active in Release 1.
    {"code": "linkedin_feed", "channel": "linkedin", "label": "LinkedIn feed", "width": 1200, "height": 627,
     "grid": {"cols": 12, "rows": 6, "safe": {"top": 60, "right": 60, "bottom": 60, "left": 60}}, "active": False},
    {"code": "facebook_feed", "channel": "facebook", "label": "Facebook feed", "width": 1200, "height": 630,
     "grid": {"cols": 12, "rows": 6, "safe": {"top": 60, "right": 60, "bottom": 60, "left": 60}}, "active": False},
    {"code": "story", "channel": "story", "label": "Story", "width": 1080, "height": 1920,
     "grid": {"cols": 12, "rows": 20, "safe": {"top": 250, "right": 72, "bottom": 250, "left": 72}}, "active": False},
]

# ---------------------------------------------------------------- source types and their text slots
# source: draft:<field> | fact:<key confirmed in step 3> | static:<text> | input (typed by the faculty member in the editor)
# priority: which detail slots survive when an audience style shows fewer details (1 = kept first)
def slot(key, label, kind, source, max_chars, priority=9, required=False):
    return {"key": key, "label": label, "kind": kind, "source": source, "maxChars": max_chars, "priority": priority, "required": required}

HEADLINE = slot("headline", "Headline", "text", "draft:headline", 70, 0, True)
SOURCE_TYPES = [
    {"code": "research_paper", "label": "Research paper",
     "contentTypes": [{"type": "Research paper", "eyebrow": "Research"}, {"type": "Lab or research opening", "eyebrow": "Research opening"}],
     "slots": [HEADLINE, slot("eyebrow", "Eyebrow", "text", "static:Research", 24, 0),
               slot("keyFinding", "Key finding", "text", "fact:Main finding", 140, 1),
               slot("authors", "Authors", "person", "fact:Authors", 80, 2),
               slot("title", "Paper", "text", "fact:Title", 120, 3),
               slot("published", "Published", "date", "fact:Published", 40, 4)]},
    {"code": "senior_design", "label": "Senior design project",
     "contentTypes": [{"type": "Senior design project", "eyebrow": "Senior Design"}, {"type": "Student project", "eyebrow": "Student Project"},
                      {"type": "Industry-sponsored project", "eyebrow": "Industry Project"}, {"type": "AI-related project", "eyebrow": "AI Project"}],
     "slots": [HEADLINE, slot("eyebrow", "Eyebrow", "text", "static:Senior Design", 24, 0),
               slot("projectName", "Project", "text", "fact:Title", 80, 1),
               slot("team", "Team", "person", "fact:Authors", 90, 2),
               slot("sponsor", "Sponsor", "text", "input", 50, 3)]},
    {"code": "event", "label": "Event or talk",
     "contentTypes": [{"type": "Event or talk", "eyebrow": "Event"}],
     "slots": [HEADLINE, slot("eyebrow", "Eyebrow", "text", "static:Event", 24, 0),
               slot("date", "Date", "date", "fact:When", 40, 1, True),
               slot("time", "Time", "time", "input", 30, 3),
               slot("location", "Where", "place", "fact:Where", 50, 2)]},
    {"code": "industry_talk", "label": "Industry talk",
     "contentTypes": [{"type": "Industry talk", "eyebrow": "Industry Talk"}],
     "slots": [HEADLINE, slot("eyebrow", "Eyebrow", "text", "static:Industry Talk", 24, 0),
               slot("speaker", "Speaker", "person", "fact:Authors", 60, 1),
               slot("company", "Company", "text", "input", 50, 4),
               slot("date", "Date", "date", "fact:When", 40, 2),
               slot("time", "Time", "time", "input", 30, 5),
               slot("location", "Where", "place", "fact:Where", 50, 3)]},
    {"code": "course", "label": "Course",
     "contentTypes": [{"type": "Course", "eyebrow": "Course"}, {"type": "Course or major", "eyebrow": "Course"}],
     "slots": [HEADLINE, slot("eyebrow", "Eyebrow", "text", "static:Course", 24, 0),
               slot("courseCode", "Course", "text", "input", 20, 1),
               slot("courseTitle", "Title", "text", "fact:Title", 80, 2),
               slot("term", "Term", "text", "input", 30, 3)]},
    {"code": "major_minor", "label": "Major or minor",
     "contentTypes": [{"type": "Major or minor", "eyebrow": "Program"}],
     "slots": [HEADLINE, slot("eyebrow", "Eyebrow", "text", "static:Program", 24, 0),
               slot("programName", "Program", "text", "fact:Title", 80, 1),
               slot("degree", "Degree", "text", "input", 40, 2),
               slot("highlight", "Highlight", "text", "draft:summary", 120, 3)]},
    {"code": "achievement", "label": "Achievement",
     "contentTypes": [{"type": "Achievement", "eyebrow": "Achievement"}],
     "slots": [HEADLINE, slot("eyebrow", "Eyebrow", "text", "static:Achievement", 24, 0),
               slot("person", "Who", "person", "fact:Authors", 80, 1),
               slot("award", "Award", "text", "fact:Title", 90, 2),
               slot("date", "Date", "date", "fact:Published", 40, 3)]},
]

# ---------------------------------------------------------------- audience styles (tokens, not layouts)
# headlineScale multiplies the headline maxPx; headlineCase upper|sentence|null (null keeps the family's own);
# detailSlots = how many detail slots show; maxCharsFactor scales each slot's maxChars; accentWeight = gold rule thickness.
AUDIENCE_STYLES = [
    {"code": "faculty", "label": "Faculty (editorial, restrained)", "audiences": ["Faculty and staff", "Industry and alumni"],
     "tokens": {"headlineScale": 0.9, "headlineCase": None, "detailSlots": 3, "maxCharsFactor": 1.0, "accentWeight": 4},
     "familyOrder": ["A-editorial", "C-typeled", "B-fullbleed"]},
    {"code": "college", "label": "College students (modern, confident)", "audiences": ["College students", "Parents"],
     "tokens": {"headlineScale": 1.0, "headlineCase": None, "detailSlots": 3, "maxCharsFactor": 0.85, "accentWeight": 6},
     "familyOrder": ["B-fullbleed", "C-typeled", "A-editorial"]},
    {"code": "high_school", "label": "High school students (bold, energetic)", "audiences": ["High school students"],
     "tokens": {"headlineScale": 1.12, "headlineCase": "upper", "detailSlots": 2, "maxCharsFactor": 0.7, "accentWeight": 10},
     "familyOrder": ["C-typeled", "B-fullbleed", "A-editorial"]},
]
DEFAULT_AUDIENCE = "college"

# ---------------------------------------------------------------- goals (CTA + which detail is emphasised)
GOALS = [
    {"code": "share_finding", "label": "Share a finding", "goals": ["Share a finding"], "cta": "Read more · link in bio", "emphasis": "keyFinding"},
    {"code": "registrations", "label": "Get registrations", "goals": ["Get registrations"], "cta": "Register · link in bio", "emphasis": "date"},
    {"code": "celebrate", "label": "Celebrate", "goals": ["Celebrate"], "cta": "Join us in celebrating", "emphasis": "person"},
    {"code": "recruit", "label": "Recruit students", "goals": ["Recruit students"], "cta": "Learn more · link in bio", "emphasis": "programName"},
    {"code": "awareness", "label": "Raise awareness", "goals": ["Raise awareness"], "cta": "Learn more · link in bio", "emphasis": None},
]
DEFAULT_GOAL = "awareness"

# ---------------------------------------------------------------- brand kits
BRAND_TOKENS = dict(BRAND)
BRAND_TOKENS["departmentName"] = "Computer & Information Science"
BRAND_TOKENS["logos"] = {"onDark": "builtin:gu-lockup", "onLight": "builtin:gu-mark"}
BRAND_KITS = [
    {"departmentId": None, "tokens": BRAND_TOKENS},  # global default = CIS
    {"departmentId": 2, "tokens": {**BRAND_TOKENS, "departmentName": "Engineering"}},  # sample second department (ENG)
]

# ---------------------------------------------------------------- layouts
FAMILY_NAMES = {"A-editorial": "Editorial Frame", "B-fullbleed": "Full-bleed Photo", "C-typeled": "Crimson Type-led"}
FORMAT_SHORT = {"instagram_square": "Instagram", "website_feature": "Website"}
DETAIL_LIMITS = {  # how many items and how long each may be, per details style (keeps long text out of one-line rows)
    "metaInline": (3, 34), "metaColumns": (3, 30), "metaColumnsWeb": (3, 30), "meta": (3, 60), "metaWeb": (3, 60), "metaList": (3, 110)}


def finish(defn):
    """Turns a builder's output into the stored layout.definition (TEMPLATE_SYSTEM.md §9.3 + the approved additions)."""
    d = {"schemaVersion": 1, "family": defn["family"], "photoCount": defn["photoCount"], "background": defn["background"],
         "styleOverrides": {}, "elements": []}
    for k, over in FAMILY_STYLE.get(defn["family"], {}).items():
        d["styleOverrides"][k] = {kk: vv for kk, vv in over.items()}
    for e in defn["elements"]:
        e = dict(e)
        if e.get("slot") == "*details":
            mi, mc = DETAIL_LIMITS[e["style"]]
            e["maxItems"], e["maxItemChars"] = mi, mc
        if e["type"] == "logo":
            e["locks"] = {"move": True, "resize": True, "delete": True}
        if e.get("slot") == "headline":
            e["locks"] = {**e.get("locks", {}), "delete": True}   # every graphic keeps its headline
        d["elements"].append(e)
    return d


def layouts():
    out, lid = [], 0
    for fmt in ("instagram_square", "website_feature"):
        for fam in ("A", "B", "C"):
            for n in range(4):
                lid += 1
                defn = finish(BUILDERS[(fam, fmt)](n))
                name = f"{FAMILY_NAMES[defn['family']]} · {FORMAT_SHORT[fmt]} · {n} photo{'s' if n != 1 else ''}"
                out.append({"id": lid, "name": name, "formatCode": fmt, "family": defn["family"], "photoCount": n,
                            "definition": defn, "status": "active"})
    return out


def assignments(rows):
    """Every layout serves every source type; each audience ranks the families its own way."""
    out = []
    for l in rows:
        out.append({"layoutId": l["id"], "sourceType": None, "audienceStyle": None, "priority": 100})
        for a in AUDIENCE_STYLES:
            out.append({"layoutId": l["id"], "sourceType": None, "audienceStyle": a["code"],
                        "priority": 10 * (a["familyOrder"].index(l["family"]) + 1)})
    return out


def q(v):  # SQL literal
    if v is None: return "NULL"
    if isinstance(v, bool): return "TRUE" if v else "FALSE"
    if isinstance(v, (int, float)): return str(v)
    if not isinstance(v, str): v = json.dumps(v, ensure_ascii=False, separators=(",", ":"))
    return "'" + v.replace("'", "''") + "'"


def sql(rows, assigns):
    L = ["-- Template system seed data (FR-3). GENERATED by tools/templates/build_seed.py: edit that file and re-run it,",
         "-- do not edit this file by hand. Everything here is a row an Admin can edit or retire; nothing is hard-coded.",
         "-- 24 layouts = 3 families (Editorial, Full-bleed, Crimson type-led) x 0-3 photos x 2 formats (Instagram, Website).", ""]
    L.append("INSERT INTO channel_format (code, channel, label, width, height, grid, active) VALUES")
    L.append(",\n".join(f"  ({q(f['code'])}, {q(f['channel'])}, {q(f['label'])}, {f['width']}, {f['height']}, {q(f['grid'])}, {q(f['active'])})" for f in CHANNEL_FORMATS) + ";\n")
    L.append("INSERT INTO source_type (code, label, content_types, slots) VALUES")
    L.append(",\n".join(f"  ({q(s['code'])}, {q(s['label'])}, {q(s['contentTypes'])}, {q(s['slots'])})" for s in SOURCE_TYPES) + ";\n")
    L.append("INSERT INTO audience_style (code, label, audiences, tokens, family_order, is_default) VALUES")
    L.append(",\n".join(f"  ({q(a['code'])}, {q(a['label'])}, {q(a['audiences'])}, {q(a['tokens'])}, {q(a['familyOrder'])}, {q(a['code'] == DEFAULT_AUDIENCE)})" for a in AUDIENCE_STYLES) + ";\n")
    L.append("INSERT INTO goal_rule (code, label, goals, cta, emphasis, is_default) VALUES")
    L.append(",\n".join(f"  ({q(g['code'])}, {q(g['label'])}, {q(g['goals'])}, {q(g['cta'])}, {q(g['emphasis'])}, {q(g['code'] == DEFAULT_GOAL)})" for g in GOALS) + ";\n")
    L.append("INSERT INTO brand_kit (department_id, tokens) VALUES")
    L.append(",\n".join(f"  ({q(b['departmentId'])}, {q(b['tokens'])})" for b in BRAND_KITS) + ";\n")
    L.append("INSERT INTO layout (id, name, format_code, family, photo_count, definition, status) VALUES")
    L.append(",\n".join(f"  ({l['id']}, {q(l['name'])}, {q(l['formatCode'])}, {q(l['family'])}, {l['photoCount']}, {q(l['definition'])}, 'active')" for l in rows) + ";")
    L.append("SELECT setval('layout_id_seq', (SELECT max(id) FROM layout));\n")
    L.append("INSERT INTO layout_assignment (layout_id, source_type, audience_style, priority) VALUES")
    L.append(",\n".join(f"  ({a['layoutId']}, {q(a['sourceType'])}, {q(a['audienceStyle'])}, {a['priority']})" for a in assigns) + ";")
    return "\n".join(L) + "\n"


if __name__ == "__main__":
    rows = layouts()
    assigns = assignments(rows)
    (ROOT / "backend_demo/backend/src/main/resources/db/migration/V16__template_seed.sql").write_text(sql(rows, assigns))
    out = ROOT / "frontend_demo/dashboard/src/template-data"
    out.mkdir(parents=True, exist_ok=True)
    seed = {"formats": CHANNEL_FORMATS, "sourceTypes": SOURCE_TYPES,
            "audienceStyles": [{**a, "isDefault": a["code"] == DEFAULT_AUDIENCE} for a in AUDIENCE_STYLES],
            "goals": [{**g, "isDefault": g["code"] == DEFAULT_GOAL} for g in GOALS],
            "brandKits": BRAND_KITS, "layouts": rows, "assignments": assigns}
    (out / "seed.json").write_text(json.dumps(seed, ensure_ascii=False, indent=1))
    # The backend tests generate and render every combination from the same seed.
    test_res = ROOT / "backend_demo/backend/src/test/resources"
    test_res.mkdir(parents=True, exist_ok=True)
    (test_res / "template-seed.json").write_text(json.dumps(seed, ensure_ascii=False))
    print(f"{len(rows)} layouts, {len(assigns)} assignments, {len(SOURCE_TYPES)} source types written")
