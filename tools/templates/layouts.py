"""The 24 Release-1 layouts: families A/B/C x photoCount 0..3 x formats (instagram_square, website_feature).

Each function returns a `layout.definition` (TEMPLATE_SYSTEM.md §9.3) — slots and tokens only, no content.
The resolver (Java TemplateResolver, dashboard lib-template.js) turns a definition + content into a saved design.
Proposed schema additions used here (flagged for the hand-off):
  definition.photoCount; shape "line" (edge, length, fill.weight); text align/valign;
  slot sources "brand:departmentName" and "cta"; logo heightPx.
"""
import copy

FORMATS = {
    "instagram_square": {"code": "instagram_square", "width": 1080, "height": 1080, "cols": 12, "rows": 12,
                         "safe": {"top": 72, "right": 72, "bottom": 72, "left": 72}},
    "website_feature": {"code": "website_feature", "width": 1200, "height": 630, "cols": 12, "rows": 6,
                        "safe": {"top": 60, "right": 60, "bottom": 60, "left": 60}},
}
LOCKED = {"move": True, "resize": True, "delete": True}


def b(c, r, w, h): return {"c": c, "r": r, "w": w, "h": h}
def text(id, slot, box, style, color, **k): return {"id": id, "type": "text", "slot": slot, "box": box, "style": style, "color": color, **k}
def img(n, box, bleed=None, **k):
    e = {"id": f"photo{'' if n == 1 else n}", "type": "image", "slot": f"photo{'' if n == 1 else n}", "box": box, "fit": "cover",
         "focal": {"x": .5, "y": .4}, "locks": {"delete": False}}
    if bleed: e["bleed"] = bleed
    e.update(k); return e
def line(id, box, color, edge="top", bleed=None, **k):
    e = {"id": id, "type": "shape", "shape": "line", "edge": edge, "box": box, "fill": {"color": color, **k.pop("fill", {})},
         "locks": LOCKED, **k}
    if bleed: e["bleed"] = bleed
    return e
def rect(id, box, fill, bleed=None):
    e = {"id": id, "type": "shape", "shape": "rect", "box": box, "fill": fill, "locks": LOCKED}
    if bleed: e["bleed"] = bleed
    return e
def logo(box, variant, align, valign, h): return {"id": "logo", "type": "logo", "variant": variant, "box": box, "align": align,
                                                 "valign": valign, "heightPx": h, "locks": LOCKED}
def divider(id, box, color, edge="left", bleed=None):  # gap between photos, drawn in the background colour
    return line(id, box, color, edge, bleed, fill={"weight": 10})


def definition(family, fmt, n, background, elements):
    return {"schemaVersion": 1, "family": family, "format": fmt, "photoCount": n,
            "background": {"color": background}, "elements": elements}


# ------------------------------------------------------------------ Instagram 1080x1080, 12x12, cell 78
def ig_A(n):
    """Editorial Frame — off-white paper, framed photos, sentence-case crimson headline, hairline rules."""
    els = []
    if n == 0:
        els += [text("eyebrow", "eyebrow", b(0, 0, 4, 1), "eyebrow", "primary", valign="top"),
                text("dept", "brand:departmentName", b(4, 0, 8, 1), "dept", "inkMuted", valign="top", align="right"),
                line("rule", b(0, 1, 12, 1), "ink", fill={"opacity": .18}),
                line("ruleAccent", b(0, 1, 12, 1), "accent", length=.125, fill={"weight": 6}),
                text("headline", "headline", b(0, 2, 11, 5), "headlineXL", "primary", valign="middle"),
                line("rule2", b(0, 8, 12, 1), "ink", fill={"opacity": .18}),
                text("meta", "*details", b(0, 8, 7, 4), "metaList", "ink", valign="middle", labelColor="primary")]
    else:
        if n == 1: els += [img(1, b(0, 0, 12, 6))]
        if n == 2: els += [img(1, b(0, 0, 8, 6)), img(2, b(8, 0, 4, 6)), divider("gap1", b(8, 0, 4, 6), "paper")]
        if n == 3: els += [img(1, b(0, 0, 8, 6)), img(2, b(8, 0, 4, 3)), img(3, b(8, 3, 4, 3)),
                           divider("gap1", b(8, 0, 4, 6), "paper"), divider("gap2", b(8, 3, 4, 3), "paper", edge="top")]
        els += [text("eyebrow", "eyebrow", b(0, 6, 4, 1), "eyebrow", "primary", valign="middle"),
                text("dept", "brand:departmentName", b(4, 6, 8, 1), "dept", "inkMuted", valign="middle", align="right"),
                line("rule", b(0, 7, 12, 1), "ink", fill={"opacity": .18}),
                line("ruleAccent", b(0, 7, 12, 1), "accent", length=.125, fill={"weight": 6}),
                text("headline", "headline", b(0, 7, 11, 3), "headline", "primary", valign="middle"),
                text("meta", "*details", b(0, 10, 7, 2), "meta", "ink", valign="bottom")]
    els += [text("cta", "cta", b(7, 11, 4, 1), "cta", "primary", valign="bottom", align="right"),
            logo(b(11, 11, 1, 1), "onLight", "right", "bottom", 60)]
    return definition("A-editorial", "instagram_square", n, "paper", els)


def ig_B(n):
    """Full-bleed Photo — photo-led, charcoal scrim, crimson edge tag, big uppercase type."""
    els = []
    if n == 1:
        els += [img(1, b(0, 0, 12, 12), ["top", "right", "bottom", "left"])]
    if n == 2:
        els += [img(1, b(0, 0, 7, 7), ["top", "left"]), img(2, b(7, 0, 5, 7), ["top", "right"]),
                divider("gap1", b(7, 0, 5, 7), "ink", bleed=["top"])]
    if n == 3:
        els += [img(1, b(0, 0, 6, 7), ["top", "left"]), img(2, b(6, 0, 6, 4), ["top", "right"]), img(3, b(6, 4, 6, 3), ["right"]),
                divider("gap1", b(6, 0, 6, 7), "ink", bleed=["top"]), divider("gap2", b(6, 4, 6, 3), "ink", edge="top", bleed=["right"])]
    if n:
        els += [rect("fade", b(0, 3, 12, 3), {"color": "ink", "gradient": "to-top", "opacity": .82}, ["left", "right"]),
                rect("scrim", b(0, 6, 12, 6), {"color": "ink", "opacity": .82 if n == 1 else 1}, ["left", "right", "bottom"])]
        top = 6
    else:
        els += [line("band", b(0, 0, 12, 1), "primary", bleed=["top", "left", "right"], fill={"weight": 14})]
        top = 3
    hl_h = 3 if n else 5
    els += [rect("tag", b(0, top, 4, 1), {"color": "primary"}, ["left"]),
            text("eyebrow", "eyebrow", b(0, top, 4, 1), "eyebrow", "onPrimary", valign="middle"),
            text("dept", "brand:departmentName", b(4, top, 8, 1), "dept", "onDarkMuted", valign="middle", align="right"),
            text("headline", "headline", b(0, top + 1, 12, hl_h), "headlineXL" if not n else "headline", "onDark", valign="middle" if not n else "top"),
            line("ruleAccent", b(0, 10, 1, 1), "accent", fill={"weight": 6}),
            text("meta", "*details", b(0, 10, 12, 1), "metaInline", "onDark", valign="middle"),
            logo(b(0, 11, 6, 1), "onDark", "left", "bottom", 44),
            text("cta", "cta", b(6, 11, 6, 1), "cta", "accent", valign="bottom", align="right")]
    return definition("B-fullbleed", "instagram_square", n, "ink", els)


def ig_C(n):
    """Crimson Type-led — solid crimson field, oversized type, photos cropped into the edge."""
    els = [text("dept", "brand:departmentName", b(0, 0, 7, 1), "dept", "onPrimaryMuted", valign="top"),
           logo(b(7, 0, 5, 1), "onDark", "right", "top", 40)]
    if n in (0, 3):
        hl = b(0, 2, 12, 4) if n == 0 else b(0, 2, 12, 3)
        meta_r = 7 if n == 0 else 5
        els += [text("eyebrow", "eyebrow", b(0, 1, 4, 1), "eyebrow", "accent", valign="bottom"),
                text("headline", "headline", hl, "headlineXL" if n == 0 else "headline", "onPrimary", valign="middle"),
                line("rule", b(0, meta_r, 12, 1), "onPrimary", fill={"opacity": .35}),
                text("meta", "*details", b(0, meta_r, 12, 2), "metaColumns", "onPrimary", valign="middle", labelColor="accent")]
        if n == 0:
            els += [text("cta", "cta", b(0, 11, 6, 1), "cta", "onPrimary", valign="bottom")]
        else:
            els += [text("cta", "cta", b(0, 7, 12, 1), "cta", "onPrimary", valign="middle"),
                    img(1, b(0, 8, 4, 4), ["left", "bottom"]), img(2, b(4, 8, 4, 4), ["bottom"]), img(3, b(8, 8, 4, 4), ["right", "bottom"]),
                    divider("gap1", b(4, 8, 4, 4), "primary", bleed=["bottom"]), divider("gap2", b(8, 8, 4, 4), "primary", bleed=["bottom"])]
    else:
        els += [text("eyebrow", "eyebrow", b(0, 1, 4, 1), "eyebrow", "accent", valign="bottom"),
                text("headline", "headline", b(0, 2, 12, 4), "headline", "onPrimary", valign="middle"),
                line("rule", b(0, 7, 12, 1), "onPrimary", fill={"opacity": .35}),
                text("meta", "*details", b(0, 7, 5, 4), "metaList", "onPrimary", valign="middle", labelColor="accent"),
                text("cta", "cta", b(0, 11, 5, 1), "cta", "onPrimary", valign="bottom")]
        if n == 1: els += [img(1, b(6, 7, 6, 5), ["right", "bottom"])]
        if n == 2: els += [img(1, b(6, 7, 3, 5), ["bottom"]), img(2, b(9, 7, 3, 5), ["right", "bottom"]),
                           divider("gap1", b(9, 7, 3, 5), "primary", bleed=["bottom"])]
    return definition("C-typeled", "instagram_square", n, "primary", els)


# ------------------------------------------------------------------ Website 1200x630, 12x6, cell 90x85 (no CTA: the article has its own button)
def web_A(n):
    els = []
    if n == 0:
        els += [text("eyebrow", "eyebrow", b(0, 0, 4, 1), "eyebrow", "primary", valign="middle"),
                text("dept", "brand:departmentName", b(4, 0, 8, 1), "dept", "inkMuted", valign="middle", align="right"),
                line("rule", b(0, 1, 12, 1), "ink", fill={"opacity": .18}),
                line("ruleAccent", b(0, 1, 12, 1), "accent", length=.1, fill={"weight": 6}),
                text("headline", "headline", b(0, 1, 11, 3), "headlineWeb", "primary", valign="middle"),
                text("meta", "*details", b(0, 4, 9, 2), "metaColumns", "ink", valign="bottom", labelColor="primary"),
                logo(b(11, 5, 1, 1), "onLight", "right", "bottom", 60)]
    else:
        if n == 1: els += [img(1, b(6, 0, 6, 6))]
        if n == 2: els += [img(1, b(6, 0, 3, 6)), img(2, b(9, 0, 3, 6)), divider("gap1", b(9, 0, 3, 6), "paper")]
        if n == 3: els += [img(1, b(6, 0, 3, 6)), img(2, b(9, 0, 3, 3)), img(3, b(9, 3, 3, 3)),
                           divider("gap1", b(9, 0, 3, 6), "paper"), divider("gap2", b(9, 3, 3, 3), "paper", edge="top")]
        els += [text("eyebrow", "eyebrow", b(0, 0, 5, 1), "eyebrow", "primary", valign="middle"),
                line("rule", b(0, 1, 5, 1), "ink", fill={"opacity": .18}),
                line("ruleAccent", b(0, 1, 5, 1), "accent", length=.2, fill={"weight": 6}),
                text("headline", "headline", b(0, 1, 5, 2), "headlineWebSplit", "primary", valign="middle"),
                text("meta", "*details", b(0, 3, 5, 2), "metaWeb", "ink", valign="middle"),
                logo(b(0, 5, 1, 1), "onLight", "left", "bottom", 56),
                text("dept", "brand:departmentName", b(1, 5, 4, 1), "deptSm", "inkMuted", valign="middle")]
    return definition("A-editorial", "website_feature", n, "paper", els)


def web_B(n):
    els = []
    if n == 1:
        els += [img(1, b(0, 0, 12, 6), ["top", "right", "bottom", "left"]),
                rect("panel", b(0, 0, 7, 6), {"color": "ink", "opacity": .86}, ["top", "left", "bottom"])]
    if n == 2:
        els += [img(1, b(7, 0, 5, 3), ["top", "right"]), img(2, b(7, 3, 5, 3), ["right", "bottom"]),
                divider("gap1", b(7, 3, 5, 3), "ink", edge="top", bleed=["right"])]
    if n == 3:
        els += [img(1, b(7, 0, 5, 3), ["top", "right"]), img(2, b(7, 3, 3, 3), ["bottom"]), img(3, b(10, 3, 2, 3), ["right", "bottom"]),
                divider("gap1", b(7, 3, 5, 3), "ink", edge="top", bleed=["right"]), divider("gap2", b(10, 3, 2, 3), "ink", bleed=["bottom"])]
    if n == 0:
        els += [line("band", b(0, 0, 12, 1), "primary", bleed=["top", "left", "right"], fill={"weight": 12})]
    w = 12 if n == 0 else 6
    els += [rect("tag", b(0, 0, 3, 1), {"color": "primary"}, ["left"]),
            text("eyebrow", "eyebrow", b(0, 0, 3, 1), "eyebrow", "onPrimary", valign="middle"),
            text("headline", "headline", b(0, 1, w if n == 0 else 6, 3), "headlineWeb" if n == 0 else "headlineWebSplit", "onDark", valign="middle"),
            line("ruleAccent", b(0, 4, 1, 1), "accent", fill={"weight": 6}) if n == 0 else line("rule", b(0, 4, 6, 1), "onDark", fill={"opacity": .3}),
            text("meta", "*details", b(0, 4, w, 1), "metaColumnsWeb" if n else "metaInline", "onDark", valign="middle", labelColor="accent"),
            logo(b(0, 5, 5, 1), "onDark", "left", "bottom", 40)]
    if n == 0:
        els += [text("dept", "brand:departmentName", b(6, 5, 6, 1), "dept", "onDarkMuted", valign="bottom", align="right")]
    return definition("B-fullbleed", "website_feature", n, "ink", els)


def web_C(n):
    w = 12 if n == 0 else 7
    els = [text("eyebrow", "eyebrow", b(0, 0, 3, 1), "eyebrow", "accent", valign="middle"),
           text("dept", "brand:departmentName", b(3, 0, w - 3, 1), "dept" if n == 0 else "deptSm", "onPrimaryMuted", valign="middle", align="right" if n == 0 else "left"),
           text("headline", "headline", b(0, 1, w, 3), "headlineWeb" if n == 0 else "headlineWebSplit", "onPrimary", valign="middle"),
           line("rule", b(0, 4, w, 1), "onPrimary", fill={"opacity": .35}),
           text("meta", "*details", b(0, 4, w, 1), "metaColumnsWeb", "onPrimary", valign="middle", labelColor="accent"),
           logo(b(0, 5, 5, 1), "onDark", "left", "bottom", 40)]
    if n == 1: els += [img(1, b(8, 0, 4, 6), ["top", "right", "bottom"])]
    if n == 2: els += [img(1, b(8, 0, 4, 3), ["top", "right"]), img(2, b(8, 3, 4, 3), ["right", "bottom"]),
                       divider("gap1", b(8, 3, 4, 3), "primary", edge="top", bleed=["right"])]
    if n == 3: els += [img(1, b(8, 0, 4, 3), ["top", "right"]), img(2, b(8, 3, 2, 3), ["bottom"]), img(3, b(10, 3, 2, 3), ["right", "bottom"]),
                       divider("gap1", b(8, 3, 4, 3), "primary", edge="top", bleed=["right"]), divider("gap2", b(10, 3, 2, 3), "primary", bleed=["bottom"])]
    return definition("C-typeled", "website_feature", n, "primary", els)


BUILDERS = {("A", "instagram_square"): ig_A, ("B", "instagram_square"): ig_B, ("C", "instagram_square"): ig_C,
            ("A", "website_feature"): web_A, ("B", "website_feature"): web_B, ("C", "website_feature"): web_C}

# ------------------------------------------------------------------ tokens (global brand kit stand-ins)
BRAND = {
    "colors": {"primary": "#97002E", "accent": "#FBAF3F", "ink": "#1B1B1F", "paper": "#F7F5F2", "onPrimary": "#FFFFFF",
               "onDark": "#FFFFFF", "onDarkMuted": "#D6D6DA", "onPrimaryMuted": "#F3DCE2", "inkMuted": "#55555C"},
    "spacing": {"rule": 3},
    "styles": {
        "eyebrow": {"nowrap": True, "weight": 700, "case": "upper", "tracking": 0.18, "minPx": 20, "maxPx": 26, "lineHeight": 1},
        "dept": {"nowrap": True, "weight": 500, "case": "upper", "tracking": 0.14, "minPx": 18, "maxPx": 24, "lineHeight": 1},
        "deptSm": {"nowrap": True, "weight": 500, "case": "upper", "tracking": 0.1, "minPx": 14, "maxPx": 18, "lineHeight": 1},
        "headline": {"weight": 800, "case": "upper", "minPx": 54, "maxPx": 136, "lineHeight": 0.94},
        "headlineXL": {"weight": 800, "case": "upper", "minPx": 64, "maxPx": 176, "lineHeight": 0.9},
        "headlineWeb": {"weight": 800, "case": "upper", "minPx": 48, "maxPx": 120, "lineHeight": 0.92},
        "headlineWebSplit": {"weight": 800, "case": "upper", "minPx": 44, "maxPx": 84, "lineHeight": 0.94},
        "meta": {"weight": 400, "minPx": 24, "maxPx": 34, "lineHeight": 1.3, "joiner": "<br>"},
        "metaWeb": {"weight": 400, "minPx": 20, "maxPx": 28, "lineHeight": 1.3, "joiner": "<br>"},
        "metaInline": {"weight": 400, "minPx": 22, "maxPx": 32, "lineHeight": 1.2, "joiner": "&nbsp;&nbsp;·&nbsp;&nbsp;"},
        "label": {"nowrap": True, "weight": 700, "case": "upper", "tracking": 0.16, "px": 19, "lineHeight": 1},
        "labelSm": {"nowrap": True, "weight": 700, "case": "upper", "tracking": 0.16, "px": 15, "lineHeight": 1},
        "metaList": {"weight": 400, "minPx": 24, "maxPx": 34, "lineHeight": 1.15, "labelled": True, "labelStyle": "label", "gap": 0.55},
        "metaColumns": {"weight": 400, "minPx": 22, "maxPx": 34, "lineHeight": 1.15, "labelled": True, "columns": True, "labelStyle": "label"},
        "metaColumnsWeb": {"weight": 400, "minPx": 18, "maxPx": 26, "lineHeight": 1.15, "labelled": True, "columns": True, "labelStyle": "labelSm"},
        "cta": {"nowrap": True, "weight": 700, "case": "upper", "tracking": 0.12, "minPx": 18, "maxPx": 24, "lineHeight": 1},
    }}
# Family A is the restrained one: sentence case, semibold (an audience style can still override).
FAMILY_STYLE = {"A-editorial": {k: {"case": None, "weight": 600, "lineHeight": 1.0} for k in
                                ("headline", "headlineXL", "headlineWeb", "headlineWebSplit")}}
