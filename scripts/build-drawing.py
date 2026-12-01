#!/usr/bin/env python3
"""Builds src/_data/drawing.json: the line drawing of a GAMiq unit for the Hardware page (chapter "Technische Details", src/_includes/drawing.njk).

Source: the printable parts in the gamiq repository (print/stl/*.stl, hardware revision 1.0), placed as in the assembly (the STL files share one coordinate system).
Result: isometric views with hidden lines removed (z buffer), one path per part kind and state. Needs numpy.

    python3 scripts/build-drawing.py ../gamiq/print/stl      # default path ../gamiq/print/stl, next to this repository

States (see STATES): 0 exploded, 1 frame closed, 2 assembled, 3 two units stacked. Exploded offsets are along the assembly axis z (the display looks towards +z).
The drawing is a schematic of the printed parts only: no display, no electronics, no screws, no hooks (D-rings are purchased parts).
"""
import json, math, struct, sys, re
from pathlib import Path
import numpy as np
import cv2

STL = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parents[2] / "gamiq/print/stl")
OUT = Path(__file__).resolve().parents[1] / "src/_data/drawing.json"
W, H = 1000, 540          # viewBox of the drawing
SS = 6                    # supersampling of the depth buffer
ELEV, AZ = math.radians(30), math.radians(-135)
CREASE = math.radians(32)  # edges between faces that turn by more than this are drawn
MIN_LEN = 2.5              # shortest line kept (viewBox units)
FILL_EPS = 0.55            # simplification of the shaded areas
RDP = 0.7                 # simplification (viewBox units)

# part kind -> (file, number per unit, rotation steps of the instances (90 degrees about z))
PARTS = {
    "back":    ("back_cover", [0]),
    "side":    ("side_no_hooks", [0, 2]),     # the file lies at +y: plain panels at +y and -y
    "hook":    ("side_hooks", [0, 2]),        # the file lies at +x: the two other sides carry the hooks
    "corner":  ("corner", [0, 1, 2, 3]),
    "cover":   ("corner_cover", [0, 1, 2, 3]),
    "bufu":    ("buffer_upper", [0, 1, 2, 3]),
    "bufl":    ("buffer_lower", [0, 1, 2, 3]),
    "foot":    ("foot", [0, 1, 2, 3]),
    "display": (None, [0]),
}

DISPLAY = (128.0, -8.0, 6.0)     # half width, bottom and top of the LED panel (purchased part, schematic)

# offsets along z per part kind and state; unit 2 of state 3 is shifted by STACK
OFFSET = {
    0: {"back": -75, "side": 0, "hook": 0, "corner": 0, "cover": 55, "bufu": 112, "bufl": -120, "foot": -170, "display": 0},
    1: {"back": 0, "side": 0, "hook": 0, "corner": 0, "cover": 55, "bufu": 112, "bufl": -120, "foot": -170, "display": 0},
    2: {k: 0 for k in PARTS},
    3: {k: 0 for k in PARTS},
}
STACK = 90.0


def load(name):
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
    R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], dtype=np.float64)
    return v @ R.T


def feature_edges(tris):
    """edges of a mesh: sharp ones (crease) and boundary ones, plus all edges with both face normals for silhouettes"""
    key = {}
    pts = tris.reshape(-1, 3)
    q = np.round(pts, 2)
    idx = {}
    ids = np.empty(len(pts), dtype=np.int64)
    for i, p in enumerate(map(tuple, q)):
        ids[i] = idx.setdefault(p, len(idx))
    ids = ids.reshape(-1, 3)
    nrm = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    ln = np.linalg.norm(nrm, axis=1)
    ok = ln > 1e-9
    nrm[ok] /= ln[ok, None]
    edges = {}
    for f in range(len(tris)):
        if not ok[f]:
            continue
        for a, b in ((0, 1), (1, 2), (2, 0)):
            i, j = ids[f, a], ids[f, b]
            e = (min(i, j), max(i, j))
            edges.setdefault(e, []).append((f, a, b))
    sharp, smooth = [], []
    for e, fs in edges.items():
        f, a, b = fs[0]
        p, r = tris[f, a], tris[f, b]
        if np.linalg.norm(p - r) < 1e-6:
            continue
        faces = tuple(sorted({x[0] for x in fs}))      # the triangles on this edge (their ids tell the picture buffer that the edge belongs to them)
        if len(fs) == 1:
            sharp.append((p, r, faces))
        elif len(fs) == 2:
            n1, n2 = nrm[fs[0][0]], nrm[fs[1][0]]
            ang = math.acos(max(-1, min(1, float(n1 @ n2))))
            if ang > CREASE:
                sharp.append((p, r, faces))
            elif ang > math.radians(4):
                smooth.append((p, r, n1, n2, faces))
        else:
            sharp.append((p, r, faces))
    return sharp, smooth


def camera():
    u = np.array([math.cos(ELEV) * math.cos(AZ), math.cos(ELEV) * math.sin(AZ), math.sin(ELEV)])  # towards the camera
    right = np.cross([0, 0, 1], u)
    right /= np.linalg.norm(right)
    up = np.cross(u, right)
    return u, right, up


U, RIGHT, UP = camera()


def project(p):
    return np.stack([p @ RIGHT, -(p @ UP), p @ U], axis=-1)   # x, y (down), depth (larger = nearer)


LIGHT = np.array([-0.35, -0.55, 0.76])
LIGHT /= np.linalg.norm(LIGHT)
KINDS = list(PARTS)
INST_KEYS = [(k, r) for k, (fn, rots) in PARTS.items() for r in rots]      # every part instance: its shade labels in the picture buffer


def tones(tris):
    """shade class per triangle: 0 light, 1 middle, 2 dark (flat shading by the normal against a fixed light)"""
    n = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    ln = np.linalg.norm(n, axis=1)
    n = n / np.maximum(ln, 1e-12)[:, None]
    lam = n @ LIGHT
    t = np.where(lam > 0.55, 0, np.where(lam > 0.1, 1, 2))
    return np.where(n @ U > 0, t, 2)


def rasterise(inst, sc, ox, oy):
    """depth buffer, shade label per pixel and the id of the triangle seen (ids count on from instance to instance: bases[name])"""
    zb = np.full((H * SS, W * SS), -1e9, dtype=np.float32)
    lab = np.full((H * SS, W * SS), -1, dtype=np.int8)
    fid = np.full((H * SS, W * SS), -1, dtype=np.int32)
    bases, nxt = {}, 0
    for kind, nm, tris in inst:
        bases[nm] = nxt
        tn = tones(tris) + 3 * INST_KEYS.index((kind, int(re.match(r"[a-z]+(\d)u", nm).group(1))))
        P = project(tris.reshape(-1, 3)).reshape(-1, 3, 3)
        X = (P[:, :, 0] * sc + ox) * SS
        Y = (P[:, :, 1] * sc + oy) * SS
        D = P[:, :, 2]
        base = nxt
        nxt += len(P)
        for t in range(len(P)):
            x0, x1 = int(max(0, math.floor(X[t].min()))), int(min(W * SS - 1, math.ceil(X[t].max())))
            y0, y1 = int(max(0, math.floor(Y[t].min()))), int(min(H * SS - 1, math.ceil(Y[t].max())))
            if x1 < x0 or y1 < y0:
                continue
            det = (Y[t, 1] - Y[t, 2]) * (X[t, 0] - X[t, 2]) + (X[t, 2] - X[t, 1]) * (Y[t, 0] - Y[t, 2])
            if abs(det) < 1e-9:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
            l0 = ((Y[t, 1] - Y[t, 2]) * (gx - X[t, 2]) + (X[t, 2] - X[t, 1]) * (gy - Y[t, 2])) / det
            l1 = ((Y[t, 2] - Y[t, 0]) * (gx - X[t, 2]) + (X[t, 0] - X[t, 2]) * (gy - Y[t, 2])) / det
            l2 = 1 - l0 - l1
            m = (l0 >= -1e-4) & (l1 >= -1e-4) & (l2 >= -1e-4)
            if not m.any():
                continue
            z = l0 * D[t, 0] + l1 * D[t, 1] + l2 * D[t, 2]
            sub = zb[y0:y1 + 1, x0:x1 + 1]
            better = m & (z > sub)
            sub[better] = z[better]
            lab[y0:y1 + 1, x0:x1 + 1][better] = tn[t]
            fid[y0:y1 + 1, x0:x1 + 1][better] = base + t
    return zb, lab, fid, bases


def rdp(pts, eps):
    if len(pts) < 3:
        return pts
    a, b = np.array(pts[0]), np.array(pts[-1])
    ab = b - a
    n = np.linalg.norm(ab)
    d = np.array([abs(ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) / n if n else math.hypot(p[0] - a[0], p[1] - a[1]) for p in pts[1:-1]])
    i = int(d.argmax()) + 1
    if d[i - 1] > eps:
        return rdp(pts[:i + 1], eps)[:-1] + rdp(pts[i:], eps)
    return [pts[0], pts[-1]]


GAP = 2.0          # a hidden piece of an edge shorter than this (viewBox units) between two visible pieces counts as visible: it is noise of the buffer
ADJ_TOL = 4.0      # mm: an edge is visible where a face next to it is seen, if it is not hidden by more than this


def close_gaps(vis, n):
    """short runs of False between True runs become True"""
    out = vis.copy()
    i, m = 0, len(vis)
    while i < m:
        if not vis[i]:
            j = i
            while j < m and not vis[j]:
                j += 1
            if i > 0 and j < m and j - i <= n:
                out[i:j] = True
            i = j
        else:
            i += 1
    return out


def visible_lines(segs, zb, fid, sc, ox, oy, tol):
    """segs: list of (p, r) or (p, r, faces) in world coordinates; returns line pieces (viewBox units) of the visible parts.
    An edge is visible where it is not behind the picture (depth with a tolerance) or where one of the triangles on the edge is seen at that
    pixel (then the edge cannot be behind its own surface, whatever the buffer says about the neighbours)."""
    out = []
    for sg in segs:
        p, r = sg[0], sg[1]
        faces = sg[2] if len(sg) > 2 else ()
        P, R = project(np.array([p, r]))
        L = float(np.hypot(*(R[:2] - P[:2]))) * sc
        if L < MIN_LEN * .6:
            continue
        n = max(2, int(L * SS / 1.5))
        t = np.linspace(0, 1, n)[:, None]
        pt = P + (R - P) * t
        sx = np.clip(((pt[:, 0] * sc + ox) * SS).astype(int), 0, W * SS - 1)
        sy = np.clip(((pt[:, 1] * sc + oy) * SS).astype(int), 0, H * SS - 1)
        # the neighbourhood (3 x 3) so that a line on the edge of a face is not cut by rounding
        z = np.full(n, -1e9, dtype=np.float32)
        adj = np.zeros(n, dtype=bool)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                yy, xx = np.clip(sy + dy, 0, H * SS - 1), np.clip(sx + dx, 0, W * SS - 1)
                z = np.maximum(z, zb[yy, xx])
                if faces:
                    adj |= np.isin(fid[yy, xx], faces)
        vis = (pt[:, 2] >= z - tol) | (adj & (pt[:, 2] >= z - ADJ_TOL))
        vis = close_gaps(vis, max(1, int(GAP * SS / 1.5)))
        run = []
        for i in range(n):
            if vis[i]:
                run.append(((pt[i, 0] * sc + ox), (pt[i, 1] * sc + oy)))
            if (not vis[i] or i == n - 1) and run:
                if len(run) > 1:
                    out.append((run[0], run[-1]))
                run = []
    return out


def chain(segs):
    """joins segments to polylines where end points meet, simplifies them, drops short ones"""
    pts = {}
    for k, (a, b) in enumerate(segs):
        for p in (a, b):
            pts.setdefault((round(p[0] * 4), round(p[1] * 4)), []).append(k)
    used = [False] * len(segs)
    lines = []
    for k in range(len(segs)):
        if used[k]:
            continue
        used[k] = True
        line = [segs[k][0], segs[k][1]]
        for end in (1, 0):
            while True:
                tail = line[-1] if end else line[0]
                nxt = None
                for j in pts.get((round(tail[0] * 4), round(tail[1] * 4)), []):
                    if not used[j]:
                        nxt = j
                        break
                if nxt is None:
                    break
                used[nxt] = True
                a, b = segs[nxt]
                far = b if (round(a[0] * 4), round(a[1] * 4)) == (round(tail[0] * 4), round(tail[1] * 4)) else a
                if end:
                    line.append(far)
                else:
                    line.insert(0, far)
        lines.append(line)
    res = []
    for line in lines:
        line = rdp(line, RDP)
        L = sum(math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]) for i in range(len(line) - 1))
        if L >= MIN_LEN:
            res.append(line)
    return res


def num(v):
    t = ("%.1f" % v).rstrip("0").rstrip(".")
    return "0" if t in ("-0", "") else t


def smooth_contour(c, sigma=1.6):
    """takes the stair steps out of a traced contour: a closed curve of pixel corners, averaged with a Gaussian along the curve"""
    pts = c[:, 0].astype(np.float64)
    n = len(pts)
    if n < 12:
        return c
    r = max(2, int(3 * sigma))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    ext = np.concatenate([pts[-r:], pts, pts[:r]])
    out = np.stack([np.convolve(ext[:, 0], k, mode="valid"), np.convolve(ext[:, 1], k, mode="valid")], axis=1)
    return out.astype(np.float32).reshape(-1, 1, 2)


def path(lines, close=False):
    """SVG path data with relative line commands (one decimal), so the file stays small"""
    s = []
    for line in lines:
        x, y = round(line[0][0], 1), round(line[0][1], 1)
        d = "M" + num(x) + " " + num(y)
        parts = []
        for p in line[1:]:
            nx, ny = round(p[0], 1), round(p[1], 1)
            parts.append(num(nx - x) + " " + num(ny - y))
            x, y = nx, ny
        d += "l" + " ".join(parts).replace(" -", "-") if parts else ""
        s.append(d + ("z" if close else ""))
    return "".join(s)


def instances(state):
    """list of (kind, instance name, triangles) of a state"""
    res = []
    for unit in ([0, 1] if state == 3 else [0]):
        dz = STACK * unit
        for kind, (fn, rots) in PARTS.items():
            if kind == "display" and state < 2:
                continue
            tri = LOADED[kind]
            for r in rots:
                t = rotz(tri.reshape(-1, 3), r).reshape(-1, 3, 3)
                t = t + np.array([0, 0, OFFSET[state][kind] + dz])
                res.append((kind, f"{kind}{r}u{unit}", t))
    return res


SC = (1.0, 0.0, 0.0)
LAB0 = None
def box(h, z0, z1):
    c = [(x, y, z) for z in (z0, z1) for y in (-h, h) for x in (-h, h)]
    f = [(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)]
    tris = np.array([[c[i] for i in tri] for tri in f], dtype=np.float64)
    mid = np.array([0, 0, (z0 + z1) / 2])
    for t in tris:      # outward normals
        if np.cross(t[1] - t[0], t[2] - t[0]) @ (t.mean(axis=0) - mid) < 0:
            t[[1, 2]] = t[[2, 1]]
    return tris


LOADED = {k: load(v[0]) for k, v in PARTS.items() if v[0]}
LOADED["display"] = box(DISPLAY[0], DISPLAY[1], DISPLAY[2])
EDGES = {k: feature_edges(LOADED[k]) for k in PARTS}


RING = [(0, -17), (22, -17), (30, -9), (30, 9), (22, 17), (0, 17)]   # D-ring hook of a hook panel: outline in the horizontal plane (outward, along)


def ring_segments(dz):
    segs = []
    for r in PARTS["hook"][1]:
        for yc in (-72, 72):
            pts = [rotz(np.array([[139 + a, yc + b, -57 + dz]]), r)[0] for a, b in RING]
            pts.append(pts[0] + 0)
            segs += [(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]
            # mounting plate on the outside of the side panel, with the ring's two stems
            plate = [rotz(np.array([[139, yc + b, z + dz]]), r)[0] for b, z in ((-17, -46), (17, -46), (17, -58), (-17, -58))]
            plate.append(plate[0] + 0)
            segs += [(plate[i], plate[i + 1]) for i in range(len(plate) - 1)]
            for b in (-17, 17):
                segs.append((rotz(np.array([[139, yc + b, -57 + dz]]), r)[0], rotz(np.array([[139, yc + b, -52 + dz]]), r)[0]))
    return segs


# points that the leader lines of the page aim at: name -> (part kind, point in assembly coordinates)
ANCHORS = {
    "back": ("back", (-60, 40, -49)),             # floor of the back cover
    "sensor": ("back", (41, -43, -49)),            # controller board with the orientation sensor (schematic position)
    "hookside": ("hook", (-139, 0, -25)),          # hook panel on the near left
    "ring": ("hook", (-158, -72, -57)),
    "side": ("side", (-70, -139, -36)),
    "corner": ("corner", (-136, 136, -30)),
    "cover": ("cover", (-136, 136, -25)),
    "bufu": ("bufu", (-136, 136, 5)),
    "bufl": ("bufl", (-136, 136, -47)),
    "foot": ("foot", (-110, 110, -70)),
    "display": ("display", (-100, 80, 6)),
    "rcorner": ("corner", (136, -136, -30)),
    "joint": ("bufu", (136, -136, 15)),            # where two stacked units meet (the upper unit's foot on the lower unit's damper)
    "rcover": ("cover", (136, -136, -25)),         # the corner on the right: for the stack
    "rbufu": ("bufu", (136, -136, 5)),
    "rbufl": ("bufl", (136, -136, -47)),
    "rfoot": ("foot", (110, -110, -70)),
}


def anchor_points(state):
    res = {}
    for name, (kind, p) in ANCHORS.items():
        q = np.array(p, dtype=np.float64) + [0, 0, OFFSET[state][kind]]
        P = project(q)
        res[name] = [round(float(P[0]) * SC[0] + SC[1], 1), round(float(P[1]) * SC[0] + SC[2], 1)]
    return res


def build_state(state, sc, ox, oy, only=None):
    """only: draw just this kind (alone, for the free pictures of the moving parts)"""
    inst = [x for x in instances(state) if only is None or x[0] == only]
    zb, lab, fid, bases = rasterise(inst, sc, ox, oy)
    global LAB0
    if state == 0:
        LAB0 = lab
    out = {}
    for kind, name, t in inst:
        r = int(re.match(r"[a-z]+(\d)u", name).group(1))
        unit = int(name[-1])
        dz = OFFSET[state][kind] + STACK * unit
        sharp, smooth = EDGES[kind]
        base = bases[name]
        segs = [(rotz(p[None], r)[0] + [0, 0, dz], rotz(q[None], r)[0] + [0, 0, dz], tuple(base + f for f in fs)) for p, q, fs in sharp]
        for p, q, n1, n2, fs in smooth:
            n1r, n2r = rotz(n1[None], r)[0], rotz(n2[None], r)[0]
            if (n1r @ U > 0) != (n2r @ U > 0):      # silhouette of a curved face
                segs.append((rotz(p[None], r)[0] + [0, 0, dz], rotz(q[None], r)[0] + [0, 0, dz], tuple(base + f for f in fs)))
        if kind == "foot" and state == 2 and only is None:      # under the back cover: only the outline, as hidden lines
            xy = project(t.reshape(-1, 3))[:, :2] * sc + [ox, oy]
            hull = cv2.convexHull(xy.astype(np.float32))[:, 0]
            vis = [(tuple(hull[i]), tuple(hull[(i + 1) % len(hull)])) for i in range(len(hull))]
        else:
            vis = visible_lines(segs, zb, fid, sc, ox, oy, tol=1.6)
        out[(kind, r)] = vis
    # B. the borders of the regions as lines where no line is yet (rounded corners have no edge of their own): the outline of every part
    #    instance, minus what lies within 1.5 units of a line that is there
    lm = np.zeros((H * SS, W * SS), dtype=np.uint8)
    thick = int(3 * SS)
    for vis in out.values():
        for a, b in vis:
            cv2.line(lm, (int(a[0] * SS), int(a[1] * SS)), (int(b[0] * SS), int(b[1] * SS)), 1, thick)
    for (k, r) in list(out.keys()):
        m = np.isin(lab, [3 * INST_KEYS.index((k, r)) + t for t in range(3)]).astype(np.uint8)
        cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        for c in cs:
            if cv2.contourArea(c) < 40 * SS * SS * 0.25:
                continue
            pts = smooth_contour(c)[:, 0]
            keep = np.array([lm[min(H * SS - 1, int(y)), min(W * SS - 1, int(x))] == 0 for x, y in pts])
            n = len(pts)
            if keep.all():
                runs = [list(range(n)) + [0]]
            else:
                start = int(np.argmin(keep))            # start at a point that is not kept, so no run wraps around
                order = [(start + i) % n for i in range(n)]
                runs, cur = [], []
                for i in order:
                    if keep[i]:
                        cur.append(i)
                    elif cur:
                        runs.append(cur)
                        cur = []
                if cur:
                    runs.append(cur)
            for run in runs:
                if len(run) < int(MIN_LEN * SS):
                    continue
                pl = [(float(pts[i][0]) / SS, float(pts[i][1]) / SS) for i in run]
                segs_b = [(pl[i], pl[i + 1]) for i in range(len(pl) - 1)]
                out[(k, r)].extend(segs_b)
                for a, b in segs_b:
                    cv2.line(lm, (int(a[0] * SS), int(a[1] * SS)), (int(b[0] * SS), int(b[1] * SS)), 1, thick)
    if state == 2 and only is None:
        segs = ring_segments(0)
        out[("ring", 0)] = visible_lines(segs, zb, fid, sc, ox, oy, tol=3.0)
    res = {}
    for (k, r), vis in out.items():
        if k == "ring":
            e = {"i": 0, "d": round(float(np.mean([(np.array(a) + np.array(b)) / 2 @ U for a, b in segs])), 1), "l": path(chain(vis)), "f": ["", "", ""]}
            res.setdefault(k, []).append(e)
            continue
        fills = []
        for tn in range(3):
            m = (lab == tn + 3 * INST_KEYS.index((k, r))).astype(np.uint8)
            cs, _ = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
            lines = []
            for c in cs:
                if cv2.contourArea(c) < 40 * SS * SS * 0.25:
                    continue
                c = cv2.approxPolyDP(smooth_contour(c), FILL_EPS * SS, True)
                if len(c) < 3:
                    continue
                lines.append([(float(x) / SS, float(y) / SS) for x, y in c[:, 0]])
            fills.append(path(lines, True))
        l = path(chain(vis))
        if not l and not any(fills):
            continue
        d = float((rotz(LOADED[k].reshape(-1, 3), r).mean(axis=0)) @ U)       # depth of the part at its assembled place, for the order while it moves
        res.setdefault(k, []).append({"i": r, "d": round(d, 1), "l": l, "f": fills})
    return res


def main():
    # scale and offset: fit the exploded state (the largest) into the viewBox, shared by all states
    allp = np.concatenate([t.reshape(-1, 3) for _, _, t in instances(0)])
    P = project(allp)
    sc = min((W * 0.50) / (P[:, 0].max() - P[:, 0].min()), (H * 0.94) / (P[:, 1].max() - P[:, 1].min()))
    ox = W * 0.5 - (P[:, 0].max() + P[:, 0].min()) / 2 * sc
    oy = H * 0.5 - (P[:, 1].max() + P[:, 1].min()) / 2 * sc
    global SC
    SC = (sc, ox, oy)
    res = {"viewBox": [W, H], "scale": round(sc, 4), "stackDy": round(STACK * UP[2] * sc, 1), "pxmm": round(UP[2] * sc, 4), "uz": round(float(U[2]), 4), "offsets": [OFFSET[0], OFFSET[1], OFFSET[2]], "states": [], "anchors": []}
    for s in (0, 1, 2):
        st = build_state(s, sc, ox, oy)
        res["states"].append(st)
        res["anchors"].append(anchor_points(s))
        if s == 0:      # a point on the visible part of the back cover, at its left corner, so that the label line ends on it
            m = np.isin(LAB0, [3 * INST_KEYS.index(("back", 0)) + t for t in range(3)])
            ys, xs = np.nonzero(m)
            x0 = xs.min()
            y0 = int(np.median(ys[xs <= x0 + 6]))
            x1 = x0 + 6 * SS
            while not m[y0, x1] and x1 < x0 + 60 * SS:
                x1 += 1
            res["anchors"][0]["back"] = [round(x1 / SS, 1), round(y0 / SS, 1)]
        print("state", s, {k: len(v) for k, v in st.items()}, sum(len(x['l']) + sum(map(len, x['f'])) for v in st.values() for x in v), "bytes", file=sys.stderr)
    # the moving parts alone (nothing in front of them), at their assembled place: used while they move between the states
    res["free"] = {k: build_state(2, sc, ox, oy, only=k)[k] for k in ("back", "bufl", "foot", "bufu", "cover", "display")}
    res["display"] = [[round(float(project(np.array([x, y, DISPLAY[2]]))[0]) * sc + ox, 1), round(float(project(np.array([x, y, DISPLAY[2]]))[1]) * sc + oy, 1)] for x, y in ((-128, -128), (128, -128), (128, 128), (-128, 128))]
    res["sensor"] = [[round(float(project(np.array([x, y, -49.0]))[0]) * sc + ox, 1), round(float(project(np.array([x, y, -49.0]))[1]) * sc + oy, 1)] for x, y in ((30, -50), (52, -50), (52, -36), (30, -36))]
    res["axes"] = [[round(float(project(np.array(v))[0]) * sc, 3), round(float(project(np.array(v))[1]) * sc, 3)] for v in ([1, 0, 0], [0, 1, 0])]
    OUT.write_text(json.dumps(res, separators=(",", ":")) + "\n")
    print("written", OUT, OUT.stat().st_size, "bytes", file=sys.stderr)


if __name__ == "__main__":
    main()
