#!/usr/bin/env python3
"""Builds the pictures of the technical drawing on the Hardware page (chapter "Technische Details", src/_includes/drawing.njk, src/js/drawing.js):
src/drawing/<id>.webp (one sprite per part instance) and src/_data/drawing.json (where each sprite sits, the order of the parts, the steps).

Source, in the gamiq repository (default ../gamiq next to this repository):
  print/png/*.png   line art of every part instance at its place in the assembled unit, one camera for all (exported from Fusion, 2400 x 1800)
  print/stl/*.stl   the same parts, used for the tones of the areas and the position of the instances (the STL files share one coordinate system)

    python3 -I scripts/build-sprites.py [path to the gamiq repository]       (needs numpy and Pillow)

Sprite (RGBA, lossless, cropped): red = tone of the area (0 light, 1 middle, 2 dark, 3 LED dot, 255 none), green = coverage of the line, alpha 255 inside the part and on its lines.
The page colours both from the site tokens (drawing.js), so a highlight is the same sprite in the accent colour.
"""
import json, math, re, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

REPO = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2] / "gamiq"
PNG, STL = REPO / "print/png", REPO / "print/stl"
OUT = Path(__file__).resolve().parents[1] / "src/drawing"
DATA = Path(__file__).resolve().parents[1] / "src/_data/drawing.json"
TOKENS = Path(__file__).resolve().parents[1] / "src/css/tokens.css"

S = 0.75                              # sprite scale against the export (2400 x 1800)
CAN = (1800, 1350)
K, X0, Y0 = 4.22, 1199.33, 772.82     # camera of the export: px per mm and the pixel of the origin (fitted to the STL files, error < 0.6 px)
C30 = math.cos(math.radians(30))
LIGHT = np.array([0.5, -0.3, 0.8]); LIGHT /= np.linalg.norm(LIGHT)
LINE_GAIN = 1.7                       # the lines of the export are thin; at the size of the page they need a little more weight
DISPLAY = (128.0, -8.0, 6.0)          # half width, bottom, top of the LED panel (purchased part, same as _LED.png)


def project(p):
    p = np.asarray(p, dtype=np.float64)
    return np.stack([(X0 + K * (p[..., 0] + p[..., 1]) * C30) * S, (Y0 + K * ((p[..., 0] - p[..., 1]) * 0.5 - p[..., 2])) * S], -1)


def load_stl(name):
    b = (STL / f"{name}.stl").read_bytes()
    if b[:5] == b"solid" and b"facet" in b[:400]:
        v = np.array([[float(x) for x in m] for m in re.findall(rb"vertex\s+(\S+)\s+(\S+)\s+(\S+)", b)], dtype=np.float64)
        return v.reshape(-1, 3, 3)
    n = struct.unpack("<I", b[80:84])[0]
    d = np.frombuffer(b, dtype=np.dtype([("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")]), count=n, offset=84)
    return d["v"].astype(np.float64)


def rotz(v, steps):
    a = math.radians(90 * steps)
    c, s = round(math.cos(a)), round(math.sin(a))
    return v @ np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], dtype=np.float64).T


def box(h, z0, z1):
    c = [(x, y, z) for z in (z0, z1) for y in (-h, h) for x in (-h, h)]
    f = [(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)]
    tris = np.array([[c[i] for i in tri] for tri in f], dtype=np.float64)
    mid = np.array([0, 0, (z0 + z1) / 2])
    for t in tris:
        if np.cross(t[1] - t[0], t[2] - t[0]) @ (t.mean(axis=0) - mid) < 0:
            t[[1, 2]] = t[[2, 1]]
    return tris


# part kinds: file of the STL, instances (id, rotation steps about z of the STL, export file); the places are named as seen in the export:
# back = far (top) corner of the diamond, right, near (bottom), left.  The STL corner lies at (-,+) = far, rotation 1 = left, 2 = near, 3 = right.
KINDS = {
    "back":    ("back_cover",    [("back", 0, "back_cover")]),
    "side":    ("side_no_hooks", [("side-fr", 0, "side_no_hooks"), ("side-fl", 1, "_side_4")]),     # plain panels on the far sides
    "hook":    ("side_hooks",    [("hook-nr", 0, "side_hooks"), ("hook-nl", 3, "_side_3")]),         # panels with hooks on the near sides
    "corner":  ("corner",        [("corner-f", 0, "corner"), ("corner-l", 1, "_corner_4"), ("corner-n", 2, "_corner_3"), ("corner-r", 3, "_corner_2")]),
    "cover":   ("corner_cover",  [("cover-f", 0, "corner_cover"), ("cover-l", 1, "_corner_cover_4"), ("cover-n", 2, "_corner_cover_3"), ("cover-r", 3, "_corner_cover_2")]),
    "bufu":    ("buffer_upper",  [("bufu-f", 0, "buffer_upper"), ("bufu-l", 1, "_buffer_upper_4"), ("bufu-n", 2, "_buffer_upper_3"), ("bufu-r", 3, "_buffer_upper_2")]),
    "bufl":    ("buffer_lower",  [("bufl-f", 0, "buffer_lower"), ("bufl-l", 1, "_buffer_lower_4"), ("bufl-n", 2, "_buffer_lower_3"), ("bufl-r", 3, "_buffer_lower_2")]),
    "foot":    ("foot",          [("foot-r", 0, "foot"), ("foot-f", 1, "_foot_3"), ("foot-l", 2, "_foot_4"), ("foot-n", 3, "_foot_2")]),
    "display": (None,            [("display", 0, "_LED")]),
    "ring":    (None,            [("ring-nr", 0, "_hooks")]),     # D-rings (purchased) of the near right panel; the near left panel of the complete assembly (zsb/full.png) has none
}
MIRROR = set()
KEY = {"ring-nr": 96.0}      # order of drawing: just after the hook panel (key 94.5) they hang on

# offsets along z (mm) of the part kinds per state: 0 exploded, 1 frame closed, 2 assembled (the display and the rings come with step 3 and 6, see drawing.js); two units stacked: STACK apart
OFFSET = {
    0: {"back": -75, "cover": 55, "bufu": 112, "bufl": -120, "foot": -170},
    1: {"back": 0, "cover": 55, "bufu": 112, "bufl": -120, "foot": -170},
    2: {},
}
STACK = 90.0
LIFT = 70.0          # the display arrives from this height
SENSOR = [(30, -50), (52, -50), (52, -36), (30, -36)]      # controller board with the orientation sensor on the back cover (schematic position)


def tones(tris, size):
    """tone map of a part seen by the camera: 0 light, 1 middle, 2 dark, 255 nothing (painter's algorithm, back faces left out)"""
    img = Image.new("L", size, 255)
    dr = ImageDraw.Draw(img)
    n = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    ln = np.linalg.norm(n, axis=1)
    ok = ln > 1e-9
    n[ok] /= ln[ok, None]
    view = np.array([1.0, -1.0, 1.0]) / math.sqrt(3)
    keep = ok & (n @ view > 0.02)
    s = n @ LIGHT
    tone = np.where(s > 0.66, 0, np.where(s > 0.40, 1, 2))
    depth = (tris.mean(axis=1) @ np.array([1.0, -1.0, 1.0]))
    for i in np.argsort(depth):
        if keep[i]:
            dr.polygon([tuple(p) for p in project(tris[i])], fill=int(tone[i]))
    return np.array(img)


def label_regions(free):
    """connected areas of a boolean image (4-neighbourhood), by runs; returns the label image and the number of labels"""
    h, w = free.shape
    parent = [0]
    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a
    lab = np.zeros((h, w), dtype=np.int32)
    prev = []
    for y in range(h):
        row = free[y]
        d = np.diff(np.concatenate(([0], row.view(np.int8), [0])))
        starts, ends = np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]
        cur = []
        for a, b in zip(starts, ends):
            l = 0
            for pa, pb, pl in prev:
                if pb <= a:
                    continue
                if pa >= b:
                    break
                r = find(pl)
                if l == 0:
                    l = r
                elif r != l:
                    parent[max(l, r)] = min(l, r)
                    l = min(l, r)
            if l == 0:
                parent.append(len(parent))
                l = len(parent) - 1
            lab[y, a:b] = l
            cur.append((a, b, l))
        prev = cur
    roots = np.array([find(i) for i in range(len(parent))])
    return roots[lab], roots


def build_sprite(iid, kind, rot, stl_tris, png_name, extra_tone=None, line_in=None, tone_in=None, group=None, keep=None, force=None):
    """returns the sprite (RGBA image), its origin in the canvas and the centre of the part in mm"""
    if line_in is None:
        im = Image.open(PNG / f"{png_name}.png").convert("L")
        if iid in MIRROR:
            im = ImageOps.mirror(im)
        cov = (255 - np.asarray(im.resize(CAN, Image.BOX), dtype=np.float32)) / 255.0
        line = np.clip(cov * LINE_GAIN, 0, 1)
    else:
        line = line_in
    ink = line > 0.25
    # outside: the area around the part reaches the border through the gaps of the lines (a little closed first)
    closed = np.asarray(Image.fromarray((ink * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 0
    lab, roots = label_regions(~closed)
    outside_ids = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])).tolist()) - {0}
    out = np.isin(lab, list(outside_ids))
    inside = ~out
    inside = np.asarray(Image.fromarray((inside * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5))) > 0      # back to the extent of the lines
    inside |= ink
    if force is not None:
        inside |= force
    # tone: the STL seen by the camera; inside every area between lines the tone that most pixels have
    t = np.full(CAN[::-1], 255, dtype=np.uint8)
    if tone_in is not None:
        t = tone_in
    elif stl_tris is not None:
        t = tones(stl_tris, CAN)
    free = inside & ~ink
    reg, _ = label_regions(free)
    tone = t.copy()
    tone[~inside] = 255
    flat = reg.ravel()
    ids = np.unique(flat[flat > 0])
    cnt = np.zeros((reg.max() + 1, 4), dtype=np.int64)
    sel = (flat > 0)
    tv = np.where(tone.ravel() == 255, 3, tone.ravel())[sel]     # 3 = no STL tone here
    np.add.at(cnt, (flat[sel], tv), 1)
    best = cnt[:, :3].argmax(1)
    share = cnt[:, :3].max(1) / np.maximum(cnt[:, :3].sum(1), 1)
    good = (share >= 0.8) & (cnt[:, :3].sum(1) >= 6)
    out_tone = tone.copy()
    m = good[reg] & (reg > 0)
    out_tone[m] = best[reg][m].astype(np.uint8)
    out_tone[inside & (out_tone == 255)] = 1            # inside, no tone from the STL: middle
    if extra_tone is not None:
        out_tone = extra_tone(out_tone, inside)
    out_tone[~inside] = 255
    rgba = np.zeros(CAN[::-1] + (4,), dtype=np.uint8)
    rgba[..., 0] = out_tone
    rgba[..., 1] = (line * 255).astype(np.uint8)
    rgba[..., 3] = np.where(inside | ink, 255, 0)
    if group is not None:
        rgba[..., 2] = group
        if keep is not None:
            rgba[..., 3] = np.where(keep, rgba[..., 3], 0)
    ys, xs = np.nonzero(rgba[..., 3])
    box_ = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
    return Image.fromarray(rgba).crop(box_), box_[:2]


def led_dots(out_tone, inside):
    """the LED matrix: 64 x 64 dots on the top face of the display (tone 3)"""
    h = DISPLAY[0]
    n = 64
    pitch = 2 * h / n
    im = Image.fromarray(out_tone)
    dr = ImageDraw.Draw(im)
    r = pitch * 0.34
    for i in range(n):
        for j in range(n):
            x, y = -h + (i + 0.5) * pitch, -h + (j + 0.5) * pitch
            pts = [project([x + r * math.cos(a), y + r * math.sin(a), DISPLAY[2]]) for a in np.linspace(0, 2 * math.pi, 9)[:-1]]
            dr.polygon([tuple(p) for p in pts], fill=3)
    res = np.array(im)
    res[~inside] = 255
    return res


GROUPS = {"display": 1, "bufu": 2, "bufl": 3, "cover": 4}      # parts that get a highlight in the assembled picture (blue channel of assembled.webp)


def zbuffer(parts):
    """the assembled unit seen by the camera, every pixel from the nearest triangle: tone map (255 nothing) and group map (0 other, see GROUPS); parts = [(group, triangles)]"""
    w, h = CAN
    depth = np.full((h, w), -1e18)
    tone = np.full((h, w), 255, dtype=np.uint8)
    grp = np.zeros((h, w), dtype=np.uint8)
    view = np.array([1.0, -1.0, 1.0]) / math.sqrt(3)
    for g, tris in parts:
        n = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
        ln = np.linalg.norm(n, axis=1)
        ok = ln > 1e-9
        n[ok] /= ln[ok, None]
        sh = n @ LIGHT
        tn = np.where(sh > 0.66, 0, np.where(sh > 0.40, 1, 2))
        pr = project(tris)
        dp = tris @ np.array([1.0, -1.0, 1.0])
        for i in np.nonzero(ok & (n @ view > 0.02))[0]:
            (ax, ay), (bx, by), (cx, cy) = pr[i]
            x0, x1 = max(int(math.floor(min(ax, bx, cx))), 0), min(int(math.ceil(max(ax, bx, cx))) + 1, w)
            y0, y1 = max(int(math.floor(min(ay, by, cy))), 0), min(int(math.ceil(max(ay, by, cy))) + 1, h)
            if x1 <= x0 or y1 <= y0:
                continue
            den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(den) < 1e-9:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
            l1 = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / den
            l2 = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / den
            l3 = 1 - l1 - l2
            eps = -0.02
            m = (l1 >= eps) & (l2 >= eps) & (l3 >= eps)
            d = l1 * dp[i][0] + l2 * dp[i][1] + l3 * dp[i][2]
            sub = depth[y0:y1, x0:x1]
            up = m & (d > sub)
            sub[up] = d[up]
            tone[y0:y1, x0:x1][up] = tn[i]
            grp[y0:y1, x0:x1][up] = g
    return tone, grp


def build_assembled(stl):
    """one picture of the assembled unit: the line art of the complete assembly (zsb/full.png, hooks left out), the display (from its own export, where it is seen) and the tones
    of the STL files seen with a depth buffer. The parts overlap in the camera's view in a way that no order of drawing can show, so the assembled steps use this one picture."""
    parts = []
    for kind, (fn, items) in KINDS.items():
        if kind == "ring":
            continue
        for iid, rot, png in items:
            tris = box(DISPLAY[0], DISPLAY[1], DISPLAY[2]) if kind == "display" else rotz(stl[kind].reshape(-1, 3), rot).reshape(-1, 3, 3)
            parts.append((GROUPS.get(kind, 0) or 0, tris))
    tone, grp = zbuffer(parts)
    full = Image.open(REPO / "print/zsb/full.png").convert("L")
    line = np.clip((255 - np.asarray(full.resize(CAN, Image.BOX), dtype=np.float32)) / 255.0 * LINE_GAIN, 0, 1)
    led = np.clip((255 - np.asarray(Image.open(PNG / "_LED.png").convert("L").resize(CAN, Image.BOX), dtype=np.float32)) / 255.0 * LINE_GAIN, 0, 1)
    shown = np.asarray(Image.fromarray(((grp == GROUPS["display"]) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 0
    line = np.maximum(line, np.where(shown, led, 0))
    # the D-rings come with their own pictures (step 6): out of this one
    ring = np.zeros(CAN[::-1], dtype=bool)
    for iid, rot, png in KINDS["ring"][1]:
        a = np.asarray(Image.open(OUT / f"{iid}.webp").convert("RGBA"))[..., 3] > 0
        meta = next(i for i in INSTS if i["id"] == iid)
        ring[meta["y"]:meta["y"] + a.shape[0], meta["x"]:meta["x"] + a.shape[1]] |= a
    # where a ring hung in front of the panel, the panel shows (as the depth buffer has it) with its lower edge
    cov = tone != 255
    edge = cov & ~(np.asarray(Image.fromarray((cov * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))) > 0)
    line[ring] = 0
    line[ring & edge] = 0.9
    force = ring & cov
    spr, (ox, oy) = build_sprite("assembled", "assembled", 0, None, None, led_dots_assembled(grp), line_in=line, tone_in=tone, group=grp, keep=None, force=force)
    return spr, ox, oy


def led_dots_assembled(grp):
    """the LED dots of the display, only where it is seen"""
    def f(out_tone, inside):
        dots = led_dots(np.full_like(out_tone, 255), np.ones_like(inside, dtype=bool))
        res = out_tone.copy()
        m = (dots == 3) & (grp == GROUPS["display"])
        res[m] = 3
        return res
    return f


def tokens():
    css = TOKENS.read_text()
    def col(n):
        h = re.search(r"--" + n + r":\s*#([0-9a-fA-F]{6})", css).group(1)
        return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float64)
    return {n: col(n) for n in ("bg", "text", "muted", "accent")}


def palette(tk, accent):
    """the colours of a sprite: three tones, the LED dot, the line; the same maths as drawing.js (and the .dsheet colours of site.css)"""
    mix = lambda a, b, f: a * f + b * (1 - f)
    if accent:
        return [mix(tk["accent"], tk["bg"], f) for f in (0.80, 0.54, 0.30)] + [tk["accent"]], mix(tk["accent"], tk["text"], 0.4), 1.0
    return [mix(tk["muted"], tk["bg"], f) for f in (0.46, 0.27, 0.11)] + [mix(tk["muted"], tk["bg"], 0.55)], tk["muted"], 0.9


def render(insts, units, scene, tk, hl=(), asm=None):
    """a static picture: units = list of z shifts (mm) of the units, drawn from the lowest to the highest; every part at its assembled place plus its offset"""
    x0, y0, w, h = scene
    img = np.zeros((h, w, 4), dtype=np.float64)
    for dz, off, only in units:
        items = [i for i in insts if only(i)]
        if not off and asm:
            items = [asm] + [i for i in items if i["kind"] == "ring"]
        for i in sorted(items, key=lambda i: i["key"] + off.get(i["kind"], 0) + dz):
            z = off.get(i["kind"], 0) + dz
            a = np.asarray(Image.open(OUT / f"{i['id']}.webp").convert("RGBA"))
            tones, line, lw = palette(tk, i["kind"] in hl)
            rgb = np.zeros(a.shape[:2] + (3,))
            for n in range(4):
                rgb[a[..., 0] == n] = tones[n]
            rgb[a[..., 0] == 255] = tones[1]
            g = a[..., 1:2] / 255.0 * lw
            rgb = rgb * (1 - g) + line * g
            x, y = i["x"] - x0, int(round(i["y"] - y0 - z * K * S))
            hh, ww = a.shape[:2]
            ya, yb, xa, xb = max(y, 0), min(y + hh, h), max(x, 0), min(x + ww, w)
            if yb <= ya or xb <= xa:
                continue
            m = a[ya - y:yb - y, xa - x:xb - x, 3] > 0
            sub = img[ya:yb, xa:xb]
            sub[m, :3] = rgb[ya - y:yb - y, xa - x:xb - x][m]
            sub[m, 3] = 255
    return Image.fromarray(img.astype(np.uint8), "RGBA")


INSTS = []


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.webp"):
        old.unlink()
    global INSTS
    insts = INSTS = []
    stl = {k: (load_stl(v[0]) if v[0] else (box(DISPLAY[0], DISPLAY[1], DISPLAY[2]) if k == "display" else None)) for k, v in KINDS.items()}
    for kind, (fn, items) in KINDS.items():
        for iid, rot, png in items:
            tris = None if stl[kind] is None else rotz(stl[kind].reshape(-1, 3), rot).reshape(-1, 3, 3)
            spr, (ox, oy) = build_sprite(iid, kind, rot, tris, png, led_dots if kind == "display" else None)
            spr.save(OUT / f"{iid}.webp", lossless=True, exact=True, quality=100, method=6)
            if tris is not None:
                c = tris.reshape(-1, 3)
                mid = (c.min(0) + c.max(0)) / 2
                key = float(mid[0] - mid[1] + mid[2])      # nearness to the viewer: along the view direction (1, -1, 1) of the camera
            else:
                key = 0.0
            insts.append({"id": iid, "kind": kind, "rot": rot, "x": ox, "y": oy, "w": spr.size[0], "h": spr.size[1], "key": round(KEY.get(iid, key), 1)})
            print(iid, spr.size, (OUT / f"{iid}.webp").stat().st_size, "bytes", file=sys.stderr)
    spr, ox, oy = build_assembled(stl)
    spr.save(OUT / "assembled.webp", lossless=True, exact=True, quality=100, method=6)
    assembled = {"x": ox, "y": oy, "w": spr.size[0], "h": spr.size[1]}
    print("assembled", spr.size, (OUT / "assembled.webp").stat().st_size, "bytes", file=sys.stderr)
    # the scene: the box around every picture of every state (exploded, assembled, stacked), so that the steps never move the picture
    k = K * S
    xs0, ys0, xs1, ys1 = [], [], [], []
    def add(i, z):
        xs0.append(i["x"]); xs1.append(i["x"] + i["w"]); ys0.append(i["y"] - z * k); ys1.append(i["y"] + i["h"] - z * k)
    for i in insts:
        if i["kind"] in ("display", "ring"):
            continue
        for st in (0, 1, 2):
            add(i, OFFSET[st].get(i["kind"], 0))
        for dz in (-STACK / 2, STACK / 2):
            add(i, dz)
    pad = 14
    sx, sy = int(min(xs0)) - pad, int(min(ys0)) - pad
    scene = (sx, sy, int(max(xs1)) + pad - sx, int(max(ys1)) + pad - sy)
    tk = tokens()
    real = lambda i: i["kind"] != "ring"
    plain = lambda i: i["kind"] not in ("display", "ring")
    render(insts, [(0, OFFSET[0], plain)], scene, tk).save(OUT / "exploded.webp", lossless=True, exact=True, method=6)
    render(insts, [(-STACK / 2, {}, real), (STACK / 2, {}, real)], scene, tk, asm=dict(assembled, id="assembled", kind="assembled", key=-1e9)).save(OUT / "static.webp", lossless=True, exact=True, method=6)
    sensor = [[round(float(v), 1) for v in project([x, y, -49.0])] for x, y in SENSOR]
    data = {"canvas": list(CAN), "k": round(k, 4), "scene": list(scene), "offsets": [OFFSET[0], OFFSET[1], OFFSET[2]], "stack": STACK, "lift": LIFT, "sensor": sensor, "sensorXY": [list(q) for q in SENSOR], "assembled": assembled, "instances": insts}
    DATA.write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print("scene", scene, "data", DATA.stat().st_size, "bytes", "exploded", (OUT / "exploded.webp").stat().st_size, "static", (OUT / "static.webp").stat().st_size, file=sys.stderr)


if __name__ == "__main__":
    main()
