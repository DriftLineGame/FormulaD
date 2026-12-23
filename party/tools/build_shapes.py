"""Builds ../shapes.json for Scale It: every outline with its real width and height in metres. Run: python build_shapes.py"""
import json
from sil_lib import to_path
import sil_draw, sil_things, sil_traced
CATS = dict(vehicle='car pickup schoolbus ddbus semi f1 kart motorbike bicycle loco b737 b747 a380 cessna heli balloon canoe sailboat titanic cruise container carrier sub ferry',
 space='saturnv shuttle falcon9 starship iss hubble jwst sun jupiter saturn mars moon pluto neptune mercury cometnuc earth',
 building='eiffel cntower burj empire liberty bigben pyramid needle pisa goldengate towerbridge taj arch londoneye windmill house lighthouse stonehenge christ operahouse hoover petronas phonepole redwood sequoia',
 sport='rink soccer nba tennis cfl pool billiard pingtable hockeynet hoop puck hstick skateboard snowboard surfboard tennisracket bat golfball tennisball baseball basketball soccerball bowling bowlpin football discgolf basket')
cat = {i: c for c, l in CATS.items() for i in l.split()}
FINE = {'goldengate': 2600, 'canada': 1500, 'iss': 1400, 'londoneye': 1400}
out = []
for mod, dflt in ((sil_draw, 'animal'), (sil_things, 'thing'), (sil_traced, None)):
    for k, (name, axis, dim, geom) in mod.O.items():
        p, w, h = to_path(geom, FINE.get(k, 1000)); m = w if axis == 'w' else h
        c = cat.get(k) or dflt or ('animal' if k in {t[0] for t in sil_traced.T} | {'eagle', 'albatross', 'quetz'} else 'place')
        out.append(dict(id=k, name=name, cat=c, axis=axis, dim=dim, m=float(f'{m:.6g}'), w=float(f'{w:.6g}'), h=float(f'{h:.6g}'), u=FINE.get(k, 1000), p=p))
assert len({o['id'] for o in out}) == len(out)
json.dump(out, open('../shapes.json', 'w'), separators=(',', ':'), ensure_ascii=False)
from collections import Counter
print(len(out), 'shapes', Counter(o['cat'] for o in out))
