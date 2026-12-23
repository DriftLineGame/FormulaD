"""Tiny drawing kit for Scale It: every shape is drawn in REAL METRES (y up), so proportions are right by construction."""
import math
from shapely.geometry import Polygon, Point, LineString, box, MultiPolygon
from shapely.ops import unary_union
from shapely import affinity as A

def P(*pts): return Polygon(pts).buffer(0)
def R(x, y, w, h, r=0):
    if r: r = min(r, w/2.001, h/2.001); return box(x+r, y+r, x+w-r, y+h-r).buffer(r, quad_segs=6)
    return box(x, y, x+w, y+h)
def C(x, y, r): return Point(x, y).buffer(r, quad_segs=16)
def E(x, y, rx, ry, rot=0): return A.rotate(A.scale(Point(x, y).buffer(1, quad_segs=16), rx, ry), rot)
def L(w, *pts): return LineString(pts).buffer(w/2, quad_segs=4)
def LF(w, *pts): return LineString(pts).buffer(w/2, cap_style=2, join_style=2)
def spline(pts, closed=True, n=7):
    N = len(pts); out = []
    rng = range(N) if closed else range(N-1)
    for i in rng:
        g = (lambda k: pts[k % N]) if closed else (lambda k: pts[max(0, min(N-1, k))])
        p0, p1, p2, p3 = g(i-1), g(i), g(i+1), g(i+2)
        for j in range(n):
            t = j/n
            out.append(tuple(.5*((2*p1[a])+(-p0[a]+p2[a])*t+(2*p0[a]-5*p1[a]+4*p2[a]-p3[a])*t*t+(-p0[a]+3*p1[a]-3*p2[a]+p3[a])*t**3) for a in (0, 1)))
    if not closed: out.append(tuple(pts[-1]))
    return out
def S(*pts): return Polygon(spline(list(pts))).buffer(0)          # smooth closed blob
def SL(w, *pts): return LineString(spline(list(pts), False)).buffer(w/2, quad_segs=4)
def taper(w0, w1, *pts):                                             # a limb or tail that narrows
    c = spline(list(pts), False); n = len(c)-1
    b = lambda i: Point(c[i]).buffer((w0+(w1-w0)*i/n)/2, quad_segs=5)
    return unary_union([unary_union([b(i), b(i+1)]).convex_hull for i in range(n)])
def U(*s): return unary_union([x for x in s if x is not None])
def cut(a, *b): return a.difference(unary_union(b))
def mirror(s, x=0): return A.scale(s, -1, 1, origin=(x, 0))
def sym(s, x=0): return U(s, mirror(s, x))
def mv(s, x, y=0): return A.translate(s, x, y)
def rot(s, d, o='center'): return A.rotate(s, d, origin=o)
def sc(s, x, y=None, o=(0, 0)): return A.scale(s, x, y or x, origin=o)
def fit(s, w, h):                                                    # stretch to an exact real width and height
    a, b, c, d = s.bounds; return A.scale(A.translate(s, -a, -b), w/(c-a), h/(d-b), origin=(0, 0))

def to_path(geom, units=1000):
    """-> (path, w, h) with the longest side = units"""
    a, b, c, d = geom.bounds; W, H = c-a, d-b; k = units/max(W, H)
    geom = geom.simplify(max(W, H)*.0007)
    polys = geom.geoms if hasattr(geom, 'geoms') else [geom]
    out = []
    for p in polys:
        if p.geom_type != 'Polygon' or p.area*k*k < 1.5: continue
        for r in [p.exterior, *p.interiors]:
            q = [(round((x-a)*k), round((d-y)*k)) for x, y in r.coords[:-1]]
            q = [q[i] for i in range(len(q)) if q[i] != q[i-1]]
            if len(q) < 3: continue
            s = f"M{q[0][0]} {q[0][1]}"; px, py = q[0]
            for x, y in q[1:]:
                s += f"l{x-px} {y-py}".replace(" -", "-"); px, py = x, y
            out.append(s+"z")
    return "".join(out), W, H
