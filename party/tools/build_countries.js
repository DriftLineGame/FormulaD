/* Builds party/countries.json: every country outline at its true size and shape (equal-area projection), for Scale It 2.0.
   Outlines: Natural Earth 1:10m (public domain); countries under ~3,000 km2 from OpenStreetMap (@geo-maps, © OpenStreetMap contributors, ODbL).
   Sizes: UN Demographic Yearbook 2025, Table 3 (un_areas.txt). Each outline is scaled so its area is exactly the published figure.
   npm i world-atlas topojson-client d3-geo world-countries @geo-maps/countries-land-50m;  NODE_PATH=node_modules node build_countries.js */
const topo = require('topojson-client'), d3 = require('d3-geo'), wc = require('world-countries'), fs = require('fs'), path = require('path');
const R = 6371.0072, atlas = require('world-atlas/countries-10m.json'), NE = topo.feature(atlas, atlas.objects.countries).features, OSM = JSON.parse(fs.readFileSync(require.resolve('@geo-maps/countries-land-50m/map.geo.json'))).features;
const UN = {}; fs.readFileSync(path.join(__dirname, 'un_areas.txt'), 'utf8').split('\n').filter(l => !l.startsWith('#')).join(' ').split(/\s+/).filter(Boolean).forEach(x => { const [a, b] = x.split('|'); UN[a] = +b; });
const osmId = f => f.properties.A3 || f.properties.iso_a3 || f.properties.id;
const polys = g => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map(p => { let a = d3.geoArea({ type:'Polygon', coordinates:p }); if(a > 6.28){ p = p.map(r => r.slice().reverse()); a = d3.geoArea({ type:'Polygon', coordinates:p }); } return { p, a:a * R * R, c:d3.geoCentroid({ type:'Polygon', coordinates:p }) }; });
const ne = n => NE.find(f => f.properties.name === n), box = (w, s, e, n) => ([x, y]) => x >= w && x <= e && y >= s && y <= n;
/* the part people think of when the country has land far away (and the part the UN figure is for) */
const KEEP = { FRA:box(-6, 41, 10, 52), NOR:box(4, 57, 32, 71.6), NLD:box(3, 50, 8, 54), PRT:box(-10, 36, -6, 43), ESP:box(-10, 35.8, 5, 44), ECU:box(-82, -6, -75, 2), CHL:box(-77, -57, -66, -17), CRI:box(-86.5, 8, -82, 12), COL:box(-79.6, -5, -66, 13), AUS:box(112, -44, 154.5, -9), NZL:box(166, -47.6, 179, -34), ZAF:box(16, -35, 33, -22), IND:p => box(74, 6, 98, 36)(p) && !(p[0] > 91.5 && p[1] < 16), BRA:box(-75, -34, -34.4, 6), JPN:box(128.4, 30.1, 146, 46), MUS:box(57, -21, 58, -19.8), GNQ:box(8, .5, 12, 4), FJI:p => p[1] < -14, SLB:box(155, -12.4, 162.9, -5), YEM:box(41, 12, 53.2, 19), PLW:box(134, 6.8, 135, 8.2) };
/* scattered island nations: only the main island or atoll can be drawn */
const MAIN = { KIR:[box(-158, 1.4, -157, 2.3), 'Kiritimati island only'], FSM:[box(158, 6.7, 158.5, 7.1), 'Pohnpei island only'], MHL:[box(170.9, 6.9, 171.5, 7.3), 'Majuro atoll only'], TUV:[box(179, -8.7, 179.3, -8.4), 'Funafuti atoll only'], TON:[box(-175.5, -21.4, -175.02, -21), 'Tongatapu island only'], SYC:[box(55.3, -4.85, 55.6, -4.5), 'Mahé island only'], MDV:[box(72.8, -.75, 73.6, -.4), 'Huvadhu atoll only'] };
const NOTE = { FRA:'in Europe', NOR:'mainland' };
const THE = 'BHS GMB NLD PHL USA GBR ARE MDV MHL SLB COM SYC COD COG CAF DOM'.split(' ');
const NAME = { USA:'United States', COD:'DR Congo', COG:'Republic of the Congo', CIV:'Ivory Coast', CPV:'Cape Verde', CZE:'Czechia', TUR:'Turkey', SWZ:'Eswatini', MMR:'Myanmar', TLS:'East Timor', PRK:'North Korea', KOR:'South Korea', STP:'São Tomé and Príncipe', FSM:'Micronesia', MKD:'North Macedonia', VAT:'Vatican City', BIH:'Bosnia and Herzegovina', PSE:'Palestine', UNK:'Kosovo' };
/* well-known shapes: the first rounds use these */
const EASY = 'CAN USA MEX BRA ARG CHL PER COL CUB GBR IRL FRA ESP PRT ITA DEU NLD BEL CHE AUT POL SWE NOR FIN DNK ISL GRC TUR UKR RUS CHN JPN KOR IND AUS NZL IDN PHL THA VNM MYS PAK IRN IRQ SAU EGY ZAF NGA KEN MAR DZA MDG ETH JAM KAZ MNG ISR NPL LKA'.split(' ');
const clipSouth = (p, lat) => { const out = []; for(const r of p){ const q = []; for(let i = 0; i < r.length - 1; i++){ const a = r[i], b = r[i + 1], ia = a[1] >= lat, ib = b[1] >= lat; if(ia) q.push(a); if(ia !== ib){ const t = (lat - a[1]) / (b[1] - a[1]); q.push([a[0] + (b[0] - a[0]) * t, lat]); } } if(q.length > 3){ q.push(q[0]); out.push(q); } } return out; };
function parts(id, num){
  const small = UN[id] < 3000 || ['MDV'].includes(id), o = small && OSM.find(f => osmId(f) === id); if(o) return polys(o.geometry);
  const g = NE.filter(f => f.id === num); let geo = g.map(f => f.geometry);
  if(id === 'UNK') geo = [ne('Kosovo').geometry]; if(!geo.length) throw id;
  const join = names => polys(topo.merge(atlas, atlas.objects.countries.geometries.filter(q => names.includes(q.properties.name))));
  if(id === 'SOM') return join(['Somalia', 'Somaliland']); if(id === 'CYP') return join(['Cyprus', 'N. Cyprus', 'Cyprus U.N. Buffer Zone', 'Dhekelia', 'Akrotiri']); if(id === 'KAZ') return join(['Kazakhstan', 'Baikonur']);
  if(id === 'UKR' || id === 'RUS'){                                      // Crimea belongs to Ukraine (UN General Assembly 68/262)
    const ru = polys(ne('Russia').geometry), cr = ru.findIndex(q => d3.geoContains({ type:'Polygon', coordinates:q.p }, [34.1, 44.95])); if(cr < 0 || ru[cr].a > 60000) throw 'crimea';
    if(id === 'RUS') return ru.filter((_, i) => i !== cr); return polys(ne('Ukraine').geometry).concat(ru[cr]); }
  if(id === 'MAR') return polys({ type:'Polygon', coordinates:clipSouth(polys(geo[0])[0].p, 27.6667) });
  return geo.flatMap(polys);
}
/* Douglas-Peucker on a closed ring */
function dp(pts, tol){ if(pts.length < 5) return pts; const keep = new Uint8Array(pts.length), st = [[0, pts.length - 1]]; let far = 0, fd = -1; pts.forEach((p, i) => { const d = (p[0] - pts[0][0]) ** 2 + (p[1] - pts[0][1]) ** 2; if(d > fd){ fd = d; far = i; } }); keep[0] = keep[far] = keep[pts.length - 1] = 1; const run = (a, b) => { const s = [[a, b]]; while(s.length){ const [i, j] = s.pop(); let m = -1, md = tol * tol; const [x1, y1] = pts[i], dx = pts[j][0] - x1, dy = pts[j][1] - y1, L = dx * dx + dy * dy || 1e-9; for(let k = i + 1; k < j; k++){ const t = Math.max(0, Math.min(1, ((pts[k][0] - x1) * dx + (pts[k][1] - y1) * dy) / L)), d = (pts[k][0] - x1 - t * dx) ** 2 + (pts[k][1] - y1 - t * dy) ** 2; if(d > md){ md = d; m = k; } } if(m > 0){ keep[m] = 1; s.push([i, m], [m, j]); } } }; run(0, far); run(far, pts.length - 1); return pts.filter((_, i) => keep[i]); }
const ringArea = r => { let a = 0; for(let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
const U = 1000, out = [], log = [];
const list = wc.filter(c => c.unMember || ['VAT', 'PSE', 'UNK', 'TWN'].includes(c.cca3));
Object.assign(UN, { SDN:1861484, SRB:77589, UNK:10887, TWN:35980 });      // CIA World Factbook: Sudan is blank in the UN table; Serbia and Kosovo are drawn separately; Taiwan isn't in it
for(const c of list){
  const id = c.cca3; let ps = parts(id, c.ccn3); const all = ps.reduce((s, q) => s + q.a, 0); if(KEEP[id]) ps = ps.filter(q => KEEP[id](q.c)); if(MAIN[id]) ps = ps.filter(q => MAIN[id][0](q.c)); const kept = ps.reduce((s, q) => s + q.a, 0); if(!kept) throw 'nothing left of ' + id;
  const whole = ['FRA', 'NOR', 'NLD'].includes(id) || kept / all > .9, km2 = whole ? UN[id] : kept;
  const geo = { type:'MultiPolygon', coordinates:ps.map(q => q.p) }, cen = d3.geoCentroid(geo), pr = d3.geoAzimuthalEqualArea().rotate([-cen[0], -cen[1]]).scale(R).translate([0, 0]).precision(0);
  let rings = ps.map(q => q.p.map(r => r.map(pr))); const flat = rings.flat(2), X = flat.map(p => p[0]), Y = flat.map(p => p[1]), mm = a => a.reduce((m, v) => [Math.min(m[0], v), Math.max(m[1], v)], [1e9, -1e9]), [x0, x1] = mm(X), [y0, y1] = mm(Y), L = Math.max(x1 - x0, y1 - y0), k = U / L;
  let d = '', drawn = 0; const minA = MAIN[id] || km2 < 2000 ? 1 : 7;
  rings.sort((a, b) => Math.abs(ringArea(b[0])) - Math.abs(ringArea(a[0]))).forEach((p, pi) => p.forEach((r, ri) => { const q = r.map(([x, y]) => [(x - x0) * k, (y - y0) * k]); if(Math.abs(ringArea(q)) < (ri ? 6000 : minA) && (pi || ri)) return; const s = dp(q, km2 < 3000 && ps.length > 30 ? .7 : 1).map(v => v.map(Math.round)).filter((v, i, a) => !i || v[0] !== a[i - 1][0] || v[1] !== a[i - 1][1]); if(s.length > 1 && s[0][0] === s[s.length - 1][0] && s[0][1] === s[s.length - 1][1]) s.pop(); if(s.length < 3) return; const A = Math.abs(ringArea(s)); drawn += ri ? -A : A; let [px, py] = s[0]; d += `M${px} ${py}l`; s.slice(1).forEach(([x, y], i) => { d += `${i ? ' ' : ''}${x - px} ${y - py}`; px = x; py = y; }); d += 'z'; }));
  const fix = Math.sqrt(km2 / (drawn / k / k)), w = (x1 - x0) * fix, h = (y1 - y0) * fix, name = NAME[id] || c.name.common;
  if(Math.abs(fix - 1) > .035) log.push(`${name}: map ${kept.toFixed(1)} -> ${km2.toFixed(1)} km2, stretched ${((fix - 1) * 100).toFixed(1)}%`);
  const reg = c.region === 'Americas' ? (c.subregion === 'South America' ? 'samerica' : 'namerica') : c.region.toLowerCase();
  out.push({ id, name, r:reg, the:THE.includes(id) ? 1 : 0, note:MAIN[id] ? MAIN[id][1] : NOTE[id] || '', easy:EASY.includes(id) ? 1 : 0, a:km2 >= 10 ? Math.round(km2) : +km2.toFixed(2), m:+Math.sqrt(km2).toPrecision(6), w:+w.toPrecision(6), h:+h.toPrecision(6), u:U, p:d });
}
out.sort((a, b) => b.a - a.a); fs.writeFileSync(path.join(__dirname, '..', 'countries.json'), JSON.stringify(out)); console.log(out.length, 'countries', (fs.statSync(path.join(__dirname, '..', 'countries.json')).size / 1024 | 0) + ' KB'); console.log(log.join('\n'));
/* continents.json: one simple silhouette per continent, for the group vote */
const A5 = require('world-atlas/countries-50m.json'), F5 = topo.feature(A5, A5.objects.countries).features, ids = r => new Set(list.filter(c => (c.region === 'Americas' ? (c.subregion === 'South America' ? 'samerica' : 'namerica') : c.region.toLowerCase()) === r && c.cca3 !== 'RUS').map(c => c.ccn3));
const EXTRA = { africa:['Somaliland', 'W. Sahara'], namerica:['Greenland'], europe:['Kosovo'], asia:['N. Cyprus'], samerica:['Falkland Is.'], oceania:['New Caledonia'] }, VIEW = { africa:() => true, asia:() => true, europe:box(-25, 34.5, 60, 72), namerica:box(-170, 7, -10, 84), samerica:box(-82, -57, -34, 14), oceania:box(112, -48, 180, 0) };
const clipLon = (p, lon, east) => { const f = q => p.length && clipSouth(q.map(r => r.map(([x, y]) => east ? [y, x < 0 ? x + 360 : x] : [y, -(x < 0 && x < -160 ? x + 360 : x)])), east ? lon : -lon).map(r => r.map(([y, x]) => [east ? x : -x, y])); return f(p); };
const conts = Object.keys(VIEW).map(r => {
  const S = ids(r), geo = topo.merge(A5, A5.objects.countries.geometries.filter(q => S.has(q.id) || EXTRA[r].includes(q.properties.name))); let ps = polys(geo).filter(q => VIEW[r](q.c)).map(q => q.p);
  if(r === 'samerica') ps.push(...polys(F5.find(f => f.properties.name === 'France').geometry).filter(q => q.c[0] < -50 && q.c[1] < 8).map(q => q.p));
  if(r === 'europe' || r === 'asia') ps.push(...polys(F5.find(f => f.properties.name === 'Russia').geometry).filter(q => r === 'asia' || VIEW.europe(q.c) || q.a > 5e6).map(q => clipLon(q.p, 60, r === 'asia')).filter(p => p.length));
  const cen = d3.geoCentroid({ type:'MultiPolygon', coordinates:ps }), pr = d3.geoAzimuthalEqualArea().rotate([-cen[0], r === 'europe' ? -52 : -cen[1]]).scale(R).translate([0, 0]).precision(0), rings = ps.map(p => pr(p[0][0]) && p[0].map(pr)), all = rings.flat(), X = all.map(p => p[0]), Y = all.map(p => p[1]), mm = a => a.reduce((m, v) => [Math.min(m[0], v), Math.max(m[1], v)], [1e9, -1e9]), [x0, x1] = mm(X), [y0, y1] = mm(Y), k = U / Math.max(x1 - x0, y1 - y0); let d = '';
  rings.forEach(q => { q = q.map(([x, y]) => [(x - x0) * k, (y - y0) * k]); if(Math.abs(ringArea(q)) < 60) return; const s = dp(q, 3).map(v => v.map(Math.round)); s.pop(); if(s.length < 3) return; let [px, py] = s[0]; d += `M${px} ${py}l`; s.slice(1).forEach(([x, y], i) => { d += `${i ? ' ' : ''}${x - px} ${y - py}`; px = x; py = y; }); d += 'z'; });
  return { id:r, n:out.filter(c => c.r === r).length, w:Math.round(x1 - x0), h:Math.round(y1 - y0), u:U, p:d }; });
fs.writeFileSync(path.join(__dirname, '..', 'continents.json'), JSON.stringify(conts)); console.log(conts.map(c => `${c.id} ${c.n}`).join(', '), JSON.stringify(conts).length);
