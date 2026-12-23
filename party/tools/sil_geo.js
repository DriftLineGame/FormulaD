// run next to: npm i world-atlas topojson-client d3-geo  (writes geo.json)
const fs=require('fs'),topo=require('topojson-client'),d3=require('d3-geo');
const w=JSON.parse(fs.readFileSync('node_modules/world-atlas/countries-50m.json')), fc=topo.feature(w,w.objects.countries).features;
const R=6371008.8, by=n=>{const f=fc.find(f=>f.properties.name===n); if(!f) throw n; return f;};
const polys=f=>f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
const area=p=>d3.geoArea({type:'Polygon',coordinates:p}), cen=p=>d3.geoCentroid({type:'Polygon',coordinates:p});
const big=(n,k)=>polys(by(n)).slice().sort((a,b)=>area(b)-area(a)).slice(0,k), inb=(n,x0,x1,y0,y1)=>polys(by(n)).filter(p=>{const c=cen(p);return c[0]>=x0&&c[0]<=x1&&c[1]>=y0&&c[1]<=y1});
const D={ canada:['Canada',polys(by('Canada')),'w'], usa:['USA (lower 48 states)',inb('United States of America',-126,-66,24,50),'w'], alaska:['Alaska',inb('United States of America',-180,-130,50,72),'w'], australia:['Australia',big('Australia',4),'w'],
 brazil:['Brazil',big('Brazil',2),'w'], greenland:['Greenland',big('Greenland',6),'h'], iceland:['Iceland',big('Iceland',1),'w'], ireland:['Ireland (whole island)','IRL','h'], gb:['Great Britain (the island)',big('United Kingdom',1),'h'],
 italy:['Italy',big('Italy',4),'h'], japan:['Japan (main islands)',inb('Japan',129,146,30.9,46),'h'], nz:['New Zealand',inb('New Zealand',165,179,-48,-34),'h'], madagascar:['Madagascar',big('Madagascar',1),'h'],
 india:['India',big('India',1),'h'], china:['China',big('China',3),'w'], france:['France (mainland)',inb('France',-6,8,43.5,52),'h'], vanisle:['Vancouver Island',inb('Canada',-127,-124.5,48.9,50.6),'w'], newfoundland:['Newfoundland (the island)',inb('Canada',-58,-54,48,50),'w'],
 cuba:['Cuba',big('Cuba',2),'w'], srilanka:['Sri Lanka',big('Sri Lanka',1),'h'], hawaii:['Hawaii\'s Big Island',inb('United States of America',-156.2,-154.6,18.8,20.4),'h'], southafrica:['South Africa',big('South Africa',1),'w'], mexico:['Mexico',big('Mexico',3),'w'], egypt:['Egypt',big('Egypt',1),'h'],
 norway:['Norway (mainland)',inb('Norway',4,32,57,71.5),'h'], chile:['Chile',big('Chile',20).filter(p=>cen(p)[0]>-80),'h'], taiwan:['Taiwan',big('Taiwan',1),'h'], argentina:['Argentina',big('Argentina',2),'h'], spain:['Spain (mainland)',big('Spain',1),'w'], germany:['Germany',big('Germany',1),'h'],
 jamaica:['Jamaica',big('Jamaica',1),'w'], switzerland:['Switzerland',big('Switzerland',1),'w'], egypt2:null, haidagwaii:['Haida Gwaii (BC)',inb('Canada',-133.5,-131,51.8,54.3),'h'] };
const africa=['Algeria','Angola','Benin','Botswana','Burkina Faso','Burundi','Cameroon','Central African Rep.','Chad','Congo','Dem. Rep. Congo',"Côte d'Ivoire",'Djibouti','Egypt','Eq. Guinea','Eritrea','Ethiopia','Gabon','Gambia','Ghana','Guinea','Guinea-Bissau','Kenya','Lesotho','Liberia','Libya','Malawi','Mali','Mauritania','Morocco','Mozambique','Namibia','Niger','Nigeria','Rwanda','Senegal','Sierra Leone','Somalia','Somaliland','South Africa','S. Sudan','Sudan','eSwatini','Tanzania','Togo','Tunisia','Uganda','W. Sahara','Zambia','Zimbabwe'];
const merge=ns=>topo.merge(w,w.objects.countries.geometries.filter(g=>ns.includes(g.properties.name))).coordinates;
D.africa=['Africa (the continent)',merge(africa).sort((a,b)=>area(b)-area(a)).slice(0,1),'h']; D.ireland[1]=merge(['Ireland','N. Ireland']).concat([]).slice(0,99);
D.ireland[1]=(()=>{const g=topo.merge(w,w.objects.countries.geometries.filter(g=>['Ireland','United Kingdom'].includes(g.properties.name))).coordinates; return g.filter(p=>{const c=cen(p);return c[0]<-6.5&&c[0]>-9.5&&c[1]>52&&c[1]<54.5&&area(p)*R*R>1e10})})();
const out={};
for(const [k,v] of Object.entries(D)){ if(!v) continue; const geo={type:'MultiPolygon',coordinates:v[1]}; if(!v[1].length){console.log('EMPTY',k);continue}
  const c=k==='antarctica'?[0,-90]:d3.geoCentroid(geo), pr=d3.geoAzimuthalEqualArea().rotate([-c[0],-c[1]]).scale(R).translate([0,0]).precision(0);
  out[k]=[v[0],v[2],v[1].map(p=>p.map(r=>r.map(q=>{const [x,y]=pr(q);return[Math.round(x),Math.round(-y)]})))]; }
// Earth globe seen over North America
const land=topo.feature(w,w.objects.land), er=6371008.8, pr=d3.geoOrthographic().rotate([100,-35]).scale(er).translate([0,0]).clipAngle(90).precision(.5);
const E=[]; const path=d3.geoPath(pr)({type:'FeatureCollection',features:[land.type==='FeatureCollection'?land.features[0]:land]});
for(const s of path.split('M').slice(1)) E.push(s.replace('Z','').split('L').map(q=>q.split(',').map(Number)).map(([x,y])=>[Math.round(x),Math.round(-y)]));
out.earth=['Earth','w',E.filter(r=>r.length>3)];
fs.writeFileSync('geo.json',JSON.stringify(out));
