"""Shapes traced from open data: animals from game-icons.net (CC BY 3.0) and Fluent Emoji (MIT), stretched to real
proportions; country outlines from Natural Earth (public domain) in an equal-area projection, so sizes are true."""
import json, os, cv2, numpy as np
from playwright.sync_api import sync_playwright
from sil_lib import *
SRC = os.environ.get('SIL_SRC', '/home/claude/sil')
O = {}
IC = {n: json.load(open(f'{SRC}/node_modules/@iconify-json/{f}/icons.json'))['icons'] for n, f in (('G', 'game-icons'), ('F', 'fluent-emoji-high-contrast'))}
# id: (src, icon, rotation, flip, solid, name, axis, dim, w, h)
T = [
 ('bison', 'G', 'bison', 0, 0, 0, 'Bison', 'w', 'long', 3.2, 1.9), ('camel', 'G', 'camel', 0, 0, 0, 'Camel', 'h', 'tall', 2.5, 2.3), ('cow', 'G', 'cow', 0, 0, 0, 'Cow', 'w', 'long', 2.4, 1.55),
 ('deer', 'G', 'deer', 0, 0, 0, 'Red deer (with antlers)', 'h', 'tall', 1.9, 2.1), ('elephant', 'G', 'elephant', 0, 0, 0, 'African elephant', 'h', 'tall', 4.2, 3.3),
 ('flamingo', 'G', 'flamingo', 0, 0, 0, 'Flamingo', 'h', 'tall', 1.05, 1.3), ('gorilla', 'G', 'gorilla', 0, 0, 0, 'Silverback gorilla (on all fours)', 'h', 'tall', 1.3, 1.35),
 ('hedgehog', 'F', 'hedgehog', 0, 0, 1, 'Hedgehog', 'w', 'long', .23, .155), ('heron', 'G', 'heron', 0, 0, 0, 'Great blue heron', 'h', 'tall', .9, 1.2), ('kangaroo', 'G', 'kangaroo', 0, 0, 0, 'Red kangaroo', 'h', 'tall', 1.5, 1.6),
 ('kiwi', 'G', 'kiwi-bird', 0, 0, 0, 'Kiwi bird', 'h', 'tall', .5, .38), ('mammoth', 'G', 'mammoth', 0, 0, 0, 'Woolly mammoth', 'h', 'tall', 4.0, 3.3), ('manta', 'G', 'manta-ray', 45, 0, 0, 'Giant manta ray', 'w', 'wide (wingtip to wingtip)', 5.0, 4.6),
 ('mouse', 'G', 'mouse', 42, 0, 0, 'House mouse (with tail)', 'w', 'long', .17, .05), ('octopus', 'G', 'octopus', 0, 0, 0, 'Giant Pacific octopus', 'w', 'wide (arms spread)', 4.3, 4.1),
 ('ostrich', 'G', 'ostrich', 0, 0, 0, 'Ostrich', 'h', 'tall', 2.2, 2.4), ('penguin', 'G', 'penguin', 0, 0, 0, 'Emperor penguin', 'h', 'tall', .78, 1.1), ('pig', 'G', 'pig', 0, 0, 0, 'Farm pig', 'w', 'long', 1.6, .95),
 ('polarbear', 'G', 'polar-bear', 0, 0, 0, 'Polar bear', 'w', 'long', 2.5, 1.5), ('rabbit', 'G', 'rabbit', 0, 0, 0, 'Cottontail rabbit', 'w', 'long', .4, .38), ('rooster', 'G', 'rooster', 0, 0, 0, 'Rooster', 'h', 'tall', .6, .65),
 ('scorpion', 'G', 'scorpion', -45, 0, 0, 'Emperor scorpion', 'w', 'long', .2, .12), ('seaturtle', 'G', 'sea-turtle', 30, 0, 0, 'Leatherback sea turtle', 'w', 'long', 1.9, 1.35), ('sheep', 'G', 'sheep', 0, 0, 0, 'Sheep', 'w', 'long', 1.4, 1.1),
 ('dog', 'G', 'sitting-dog', 0, 0, 0, 'Labrador (sitting)', 'h', 'tall', .62, .72), ('snail', 'G', 'snail', 0, 0, 0, 'Garden snail', 'w', 'long', .06, .052), ('squirrel', 'G', 'squirrel', 0, 0, 0, 'Grey squirrel (sitting)', 'h', 'tall', .25, .26),
 ('swan', 'G', 'swan', 0, 0, 0, 'Mute swan', 'w', 'long', 1.45, 1.1), ('tortoise', 'G', 'tortoise', 0, 0, 0, 'Galápagos tortoise', 'w', 'long', 1.5, .95), ('beaver', 'G', 'beaver', 0, 0, 0, 'Beaver', 'w', 'long (with tail)', 1.0, .75),
 ('duck', 'G', 'duck', 0, 0, 0, 'Mallard duck', 'w', 'long', .55, .5), ('dodo', 'G', 'dodo', 0, 0, 0, 'Dodo (extinct)', 'h', 'tall', .72, .75), ('dimetrodon', 'G', 'dimetrodon', 0, 0, 0, 'Dimetrodon', 'w', 'long', 3.2, 1.9),
 ('ant', 'G', 'ant', 0, 0, 0, 'Carpenter ant', 'h', 'long', .0105, .012), ('dragonfly', 'G', 'dragonfly', -45, 0, 0, 'Dragonfly', 'w', 'long', .075, .09), ('cat', 'F', 'black-cat', 0, 0, 1, 'House cat', 'w', 'long', .55, .48),
 ('mosquito', 'F', 'mosquito', 0, 0, 1, 'Mosquito', 'w', 'long', .009, .009), ('spider', 'F', 'spider', 0, 0, 1, 'Goliath birdeater (biggest spider)', 'w', 'wide (legs spread)', .28, .28), ('ladybug', 'F', 'lady-beetle', 0, 0, 1, 'Ladybug', 'h', 'long', .008, .0085),
 ('monarch', 'F', 'butterfly', 0, 0, 0, 'Monarch butterfly', 'w', 'wide (wings open)', .1, .08), ('lobster', 'F', 'lobster', 0, 0, 1, 'Lobster', 'h', 'long', .36, .5),
 ('gecko', 'G', 'gecko', -50, 0, 0, 'Leopard gecko', 'w', 'long', .22, .11)]
def trace(img, solid):
    cs, hi = cv2.findContours(img, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE); H = img.shape[0]
    sh, ho = [], []
    for c, h in zip(cs, hi[0]):
        if len(c) < 12 or cv2.contourArea(c) < 60: continue
        q = c[:, 0, :].astype(float); n = len(q); k = 9
        q = sum(np.roll(q, s, 0) for s in range(-(k//2), k//2+1))/k                # smooth the pixel steps
        poly = Polygon([(x, H-y) for x, y in q[::3]]).buffer(0)
        (sh if h[3] < 0 else ho).append(poly)
    g = unary_union(sh); return g if solid else g.difference(unary_union(ho))
def build():
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport=dict(width=1200, height=1200))
        for id_, src, icon, ro, fl, solid, name, axis, dim, w, h in T:
            vb = 512 if src == 'G' else 32
            pg.set_content(f'<body style="margin:0;background:#fff"><svg width="1200" height="1200" viewBox="0 0 {vb} {vb}" color="#000">{IC[src][icon]["body"]}</svg>')
            im = cv2.imdecode(np.frombuffer(pg.screenshot(), np.uint8), 0); im = cv2.copyMakeBorder((im < 128).astype(np.uint8)*255, 9, 9, 9, 9, cv2.BORDER_CONSTANT, value=0)
            g = trace(im, solid)
            if ro: g = rot(g, ro)
            if fl: g = mirror(g)
            O[id_] = (name, axis, dim, fit(g, w, h))
        b.close()
    for k, (name, axis, polys) in json.load(open(f'{SRC}/geo.json')).items():
        if k == 'earth':
            land = Polygon(); rings = [Polygon(r).buffer(0) for r in polys]
            for r in sorted(rings, key=lambda r: -r.area): land = land.symmetric_difference(r)
            disc = Point(0, 0).buffer(6371008, quad_segs=40); g = U(land.intersection(disc), cut(disc, Point(0, 0).buffer(6371008*.975, quad_segs=40)))
            O[k] = (name, 'w', 'wide', g); continue
        g = unary_union([Polygon(p[0], p[1:]).buffer(0) for p in polys]); big = max(q.area for q in (g.geoms if hasattr(g, 'geoms') else [g]))
        a, b_, c, d = g.bounds; lim = (max(c-a, d-b_)/1000)**2*6
        g = unary_union([q for q in (g.geoms if hasattr(g, 'geoms') else [g]) if q.area > lim])
        O[k] = (name, axis, 'across, west to east' if axis == 'w' else 'from north to south', g)
build()
# soaring birds, seen from below: real wingspans
def bird(span, body, chord, neck=.12, tail=.25, fingers=5, sweep=.1):
    s = span/2; w = [(0, chord*.45), (s*.3, chord*.55), (s*.55, chord*.62), (s*.8, chord*.35-sweep*s*.4)]
    tr = [(s*.75, -chord*.25-sweep*s*.3), (s*.45, -chord*.5), (s*.15, -chord*.45), (0, -chord*.4)]
    fg = [L(chord*.13, (s*.72, chord*(.25-.13*k)-sweep*s*.3), (s*(1-.05*k)-chord*.07, chord*(.42-.28*k)-sweep*s*.5)) for k in range(fingers)]
    return U(sym(U(P(*spline(w, False), *spline(tr, False)), *fg)), E(0, 0, body*.13, body*.4), E(0, body*.42, body*.085, body*neck), P((-.02*body, body*(.42+neck*.8)), (.02*body, body*(.42+neck*.8)), (0, body*(.5+neck))), P((-body*.08, -body*.25), (body*.08, -body*.25), (body*.2, -body*(.35+tail)), (-body*.2, -body*(.35+tail))))
_ew = [(0, .2), (.25, .25), (.5, .33), (.72, .3), (.8, .27)]; _et = [(.72, -.12), (.5, -.2), (.28, -.2), (.1, -.24), (0, -.24)]
O['eagle'] = ('Bald eagle (wings open)', 'w', 'wide (wingspan)', fit(U(sym(U(P(*spline(_ew, False), *spline(_et, False)), *[taper(.075, .035, (.7, .22-.075*k), (.86, .25-.1*k), (1.05-.035*k*k*.6, .24-.15*k)) for k in range(5)])), E(0, 0, .1, .33), E(0, .36, .062, .11), P((-.02, .45), (.02, .45), (0, .52)), S((-.06, -.25), (.06, -.25), (.17, -.5), (0, -.54), (-.17, -.5))), 2.1, .95))
O['albatross'] = ('Wandering albatross', 'w', 'wide (wingspan)', fit(bird(3.3, 1.1, .3, fingers=1, sweep=.18), 3.3, 1.15))
O['quetz'] = ('Quetzalcoatlus (biggest flyer ever)', 'w', 'wide (wingspan)', fit(U(sym(P(*spline([(0, .5), (1.4, .9), (2.4, 1.5), (3.6, 1.1), (5.25, -.6)], False), *spline([(3.2, .1), (1.8, -.5), (.6, -1.3), (0, -1.0)], False))), taper(.55, .28, (0, .4), (0, 2.4)), P((-.28, 2.3), (.28, 2.3), (.06, 5.0), (-.06, 5.0)), sym(taper(.2, .08, (.15, -.8), (.45, -2.0)))), 10.5, 5.9))
