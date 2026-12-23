/* SCODE Party 3D props: every shape built in code, with a toon look and ink outlines. Used by the TV stage and to render the game icons. */
import * as T from './vendor/three.module.min.js';
export { T };
const INK = 0x16131f;
let ramp = null;
function toonRamp(){ if(ramp) return ramp; const d = new Uint8Array([105, 175, 240, 255]); ramp = new T.DataTexture(d, 4, 1, T.RedFormat); ramp.minFilter = ramp.magFilter = T.NearestFilter; ramp.needsUpdate = true; return ramp; }
const mats = {};
/* two looks from the same props: toon with ink outlines (in the game) and glossy studio vinyl (the showcase) */
let GLOSS = false; const gm = {};
export const gloss = on => { GLOSS = on; };
export function mat(c){ const k = String(c); if(GLOSS) return gm[k] || (gm[k] = new T.MeshStandardMaterial({ color:c, roughness:.3, metalness:0 })); return mats[k] || (mats[k] = new T.MeshToonMaterial({ color:c, gradientMap:toonRamp() })); }
const inkMat = new T.MeshBasicMaterial({ color:INK, side:T.BackSide });
/* weld vertices so the outline shell has no gaps */
function shell(geo, w){
  const p = geo.attributes.position, idx = geo.index, map = new Map(), pos = [], out = [], n = idx ? idx.count : p.count;
  for(let i = 0; i < n; i++){ const k = idx ? idx.getX(i) : i, x = p.getX(k), y = p.getY(k), z = p.getZ(k), key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`; let v = map.get(key); if(v === undefined){ v = pos.length / 3; map.set(key, v); pos.push(x, y, z); } out.push(v); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(out); g.computeVertexNormals();
  const a = g.attributes.position, m = g.attributes.normal; for(let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) + m.getX(i) * w, a.getY(i) + m.getY(i) * w, a.getZ(i) + m.getZ(i) * w);
  return g;
}
/* smooth curved surfaces, keep real corners crisp */
export function creased(geo, deg = 42){
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = p.count, F = new Float32Array(n * 3), out = new Float32Array(n * 3), map = new Map(), c = Math.cos(deg * Math.PI / 180), a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3();
  for(let i = 0; i < n; i += 3){ a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); d.fromBufferAttribute(p, i + 2).sub(a); b.cross(d); for(let j = 0; j < 3; j++){ const v = i + j; F[v * 3] = b.x; F[v * 3 + 1] = b.y; F[v * 3 + 2] = b.z; const k = `${Math.round(p.getX(v) * 2e3)},${Math.round(p.getY(v) * 2e3)},${Math.round(p.getZ(v) * 2e3)}`; (map.get(k) || map.set(k, []).get(k)).push(v); } }
  const L = i => Math.hypot(F[i * 3], F[i * 3 + 1], F[i * 3 + 2]) || 1e-9;
  for(const vs of map.values()) for(const v of vs){ let x = 0, y = 0, z = 0; const lv = L(v); for(const w of vs){ const dot = F[v * 3] * F[w * 3] + F[v * 3 + 1] * F[w * 3 + 1] + F[v * 3 + 2] * F[w * 3 + 2]; if(dot > c * lv * L(w)){ x += F[w * 3]; y += F[w * 3 + 1]; z += F[w * 3 + 2]; } } const l = Math.hypot(x, y, z) || 1; out[v * 3] = x / l; out[v * 3 + 1] = y / l; out[v * 3 + 2] = z / l; }
  g.setAttribute('normal', new T.BufferAttribute(out, 3)); return g;
}
export function mesh(geo, color, line = .055){ if(GLOSS){ const m = new T.Mesh(geo.type === 'SphereGeometry' || geo.type === 'TorusGeometry' ? geo : creased(geo), mat(color)); m.castShadow = m.receiveShadow = true; const q = new T.Group(); q.add(m); return q; } const g = new T.Group(); g.add(new T.Mesh(geo, mat(color))); if(line) g.add(new T.Mesh(shell(geo, line), inkMat)); return g; }
export const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
export const grp = (...a) => { const g = new T.Group(); a.forEach(x => g.add(x)); return g; };
export function poly(pts, holes){ const s = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1]))); if(holes) s.holes.push(...holes); return s; }
export function ext(shape, d = .4, b = .07, seg = 3){ if(GLOSS && b > .02) seg = 6; const g = new T.ExtrudeGeometry(shape, { depth:d, bevelEnabled:b > 0, bevelSize:b, bevelThickness:b, bevelSegments:seg, curveSegments:20 }); g.translate(0, 0, -d / 2); return g; }
const circle = (x, y, r) => { const p = new T.Path(); p.absarc(x, y, r, 0, Math.PI * 2, true); return p; };
export function rbox(w, h, r){ const s = new T.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
export function tube(pts, r0, r1, seg = 40){                      // a tube whose thickness changes along the way
  const c = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), g = new T.TubeGeometry(c, seg, 1, 14, false), p = g.attributes.position;
  for(let i = 0; i <= seg; i++){ const o = c.getPointAt(i / seg), f = typeof r0 === 'function' ? r0(i / seg) : r0 + (r1 - r0) * i / seg; for(let j = 0; j <= 14; j++){ const k = i * 15 + j; p.setXYZ(k, o.x + (p.getX(k) - o.x) * f, o.y + (p.getY(k) - o.y) * f, o.z + (p.getZ(k) - o.z) * f); } }
  g.computeVertexNormals(); return g;
}
export const starShape = (n = 5, R = 1, r = .48) => poly(Array.from({ length:n * 2 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r : R; return [Math.cos(a) * q, Math.sin(a) * q]; }));
export const wedge = (a, b, r) => { const s = new T.Shape(); s.moveTo(0, 0); s.absarc(0, 0, r, a, b, false); s.lineTo(0, 0); return s; };
export const PROPS = {
  wave(){
    const g = new T.Group(), cols = [0x4fc3f7, 0xffd23f, 0xff8a1f, 0xff3b4e, 0xff8a1f, 0xffd23f, 0x4fc3f7], w = [.19, .09, .09, .09, .09, .09, .36]; let a = Math.PI;
    const base = new T.Shape(); base.absarc(0, 0, 1.45, 0, Math.PI, false); base.lineTo(1.45, 0); g.add(at(mesh(ext(base, .34, .08), 0xfffaf0, .06), 0, -.6));
    cols.forEach((c, i) => { const b = a - w[i] * Math.PI; g.add(at(mesh(ext(wedge(b, a, 1.24), .1, .01, 1), c, 0), 0, -.52, .26)); a = b; });
    g.add(at(mesh(ext(poly([[-.12, 0], [0, 1.25], [.12, 0]]), .1, .03), 0x2459ff, .035), 0, -.5, .42, 0, 0, .52)); g.add(at(mesh(new T.CylinderGeometry(.25, .25, .3, 28), 0xffd23f, .05), 0, -.5, .45, Math.PI / 2)); return g;
  },
  hot(){ return grp(mesh(tube([[-.9, .95, 0], [-.35, .75, .05], [.3, .2, .1], [.55, -.55, .05], [.25, -1.25, 0]], t => t < .12 ? .3 + t * 1.6 : .5 * Math.pow(1 - (t - .12) / .88, .55) + .02), 0xff3b2e), at(mesh(new T.SphereGeometry(.4, 20, 14).scale(1, .55, 1), 0x19c37d), -.92, 1.0, 0, 0, 0, .9), mesh(tube([[-1.0, 1.05, 0], [-1.2, 1.3, 0], [-1.1, 1.55, 0]], .1, .13, 12), 0x12a063)); },
  scale(){
    const g = grp(mesh(ext(rbox(.85, 3, .1), .22, .06), 0xffd23f)); for(let i = 0; i < 9; i++) g.add(at(mesh(new T.BoxGeometry(i % 2 ? .22 : .4, .07, .06), INK, 0), -.4 + (i % 2 ? .11 : .2), -1.2 + i * .3, .19));
    const ar = poly([[-.3, 0], [0, .42], [.3, 0], [.12, 0], [.12, -.5], [-.12, -.5], [-.12, 0]]); g.add(at(mesh(ext(ar, .2, .04), 0xff5fa2), .95, .85)); g.add(at(mesh(ext(ar, .2, .04), 0xff5fa2), .95, -.75, 0, 0, 0, Math.PI)); g.position.x = -.25; return grp(at(grp(g), 0, 0, 0, 0, 0, -.35));
  },
  price(){
    const tag = poly([[-1.0, -1.05], [1.0, -1.05], [1.0, .55], [.38, 1.2], [-.38, 1.2], [-1.0, .55]], [circle(0, .72, .2)]), g = grp(mesh(ext(tag, .26, .08), 0xffd23f));
    g.add(at(mesh(tube([[.36, .24, 0], [.0, .4, 0], [-.36, .2, 0], [0, 0, 0], [.36, -.2, 0], [0, -.4, 0], [-.36, -.24, 0]], .1, .1, 40), 0x19a866, .03), 0, -.32, .24)); g.add(at(mesh(new T.CapsuleGeometry(.07, .95, 6, 12), 0x19a866, .03), 0, -.32, .24)); g.add(mesh(tube([[0, .72, .1], [.1, 1.3, .3], [.55, 1.55, .1], [.75, 1.3, -.1]], .05, .05, 24), 0xff3b4e, .035)); return grp(at(g, 0, -.1, 0, 0, 0, .28));
  },
  hilo(){ const a = poly([[-.62, .1], [0, 1.0], [.62, .1], [.27, .1], [.27, -1.0], [-.27, -1.0], [-.27, .1]]); return grp(at(mesh(ext(a, .34, .08), 0x19c37d), -.68, .22, .05), at(mesh(ext(a, .34, .08), 0xff3b4e), .68, -.22, -.05, 0, 0, Math.PI)); },
  rush(){ return mesh(ext(poly([[.25, 1.55], [-.95, -.18], [-.12, -.18], [-.42, -1.55], [.95, .32], [.1, .32], [.62, 1.55]]), .42, .08), 0xffd23f, .065); },
  sketch(){ const g = grp(at(mesh(new T.CylinderGeometry(.34, .34, 1.9, 6), 0xffb21a), 0, .1), at(mesh(new T.CylinderGeometry(.34, .1, .55, 6), 0xffe6c2), 0, -1.13), at(mesh(new T.ConeGeometry(.13, .24, 6), INK, .03), 0, -1.5, 0, Math.PI), at(mesh(new T.CylinderGeometry(.36, .36, .22, 6), 0xc9d3e0), 0, 1.15), at(mesh(new T.CylinderGeometry(.33, .33, .36, 20), 0xff7aa8), 0, 1.44)); return grp(at(g, 0, 0, 0, .25, .3, -.6), mesh(tube([[-1.35, -1.25, .2], [-.9, -1.45, .2], [-.5, -1.15, .2], [-.95, -1.0, .2], [-.75, -1.4, .2]], .07, .07, 40), 0xff3b4e, .03)); },
  fib(){ const s = (x) => grp(at(mesh(new T.SphereGeometry(.27, 20, 16), 0xffffff, .045), x, .38, .82), at(mesh(new T.SphereGeometry(.12, 14, 12), INK, 0), x + .04, .38, 1.04)); const g = grp(mesh(new T.SphereGeometry(1.05, 32, 24).scale(1, 1.06, .95), 0xffc48a), s(-.38), s(.38), at(mesh(new T.CapsuleGeometry(.17, 1.5, 8, 18), 0xff9a5c), .25, .02, 1.55, Math.PI / 2, 0, -.22), at(mesh(new T.CylinderGeometry(.62, .72, .75, 28), 0x2459ff), 0, 1.28), at(mesh(new T.CylinderGeometry(1.05, 1.05, .12, 28), 0x2459ff), 0, .95), mesh(tube([[-.36, -.42, .86], [0, -.56, .92], [.36, -.36, .88]], .05, .05, 16), INK, 0)); return grp(at(g, 0, -.2, 0, .1, -.75)); },
  mlt(){
    const f = new T.Shape(); f.moveTo(-1.0, -.72); f.lineTo(-1.0, .5); f.quadraticCurveTo(-.7, .62, -.5, .95); f.quadraticCurveTo(-.35, 1.35, -.1, 1.3); f.quadraticCurveTo(.12, 1.22, .02, .85); f.lineTo(-.08, .5); f.lineTo(1.2, .5); f.quadraticCurveTo(1.5, .48, 1.5, .24); f.quadraticCurveTo(1.5, 0, 1.2, -.02); f.lineTo(.62, -.02); f.quadraticCurveTo(.82, -.1, .76, -.28); f.quadraticCurveTo(.8, -.46, .62, -.5); f.quadraticCurveTo(.6, -.78, .36, -.8); f.lineTo(-.55, -.8); f.quadraticCurveTo(-.8, -.8, -1.0, -.72);
    const ln = (y, x) => at(mesh(new T.CapsuleGeometry(.03, .42, 4, 8), INK, 0), x, y, .36, 0, 0, Math.PI / 2);
    return grp(mesh(ext(f, .46, .1), 0xffd23f), ln(-.04, .32), ln(-.4, .28), at(mesh(ext(rbox(.5, 1.6, .12), .6, .08), 0x2459ff), -1.28, -.1));
  },
  quip(){ const b = f => { const s = new T.Shape(); s.moveTo(-.9, .1); s.quadraticCurveTo(-.95, .85, -.1, .85); s.quadraticCurveTo(.95, .85, .95, .1); s.quadraticCurveTo(.95, -.6, .1, -.6); s.lineTo(-.25, -.6); s.lineTo(-.75, -1.05); s.lineTo(-.62, -.48); s.quadraticCurveTo(-.88, -.3, -.9, .1); return s; }; const dots = (c) => grp(...[-.42, 0, .42].map(x => at(mesh(new T.SphereGeometry(.13, 14, 12), c, 0), x, .12, .3))); const a = grp(mesh(ext(b(), .3, .09), 0xffd23f), dots(INK)), c = grp(mesh(ext(b(), .3, .09), 0xff5fa2)); c.scale.x = -1; const d = dots(0xffffff); return grp(at(a, -.38, .42, .2), at(grp(c, d), .42, -.42, -.35)); },
  imp(){ return grp(at(grp(mesh(new T.TorusGeometry(.82, .17, 18, 44), 0xffd23f), at(new T.Mesh(new T.CircleGeometry(.8, 36), new T.MeshBasicMaterial({ color:0xbdf3ff, transparent:true, opacity:.75, side:T.DoubleSide })), 0, 0, 0), at(mesh(new T.CapsuleGeometry(.055, .5, 6, 10), 0xffffff, 0), -.3, .3, .05, 0, 0, -.75), at(mesh(new T.CylinderGeometry(.17, .22, 1.25, 18), 0xff3b4e), 0, -1.62), at(mesh(new T.CylinderGeometry(.14, .14, .2, 18), 0xc9d3e0), 0, -.98)), -.25, .45, 0, 0, 0, .72)); },
  trophy(){ const p = [[0, 0], [.62, 0], [.62, .16], [.22, .3], [.17, .75], [.5, 1.0], [.82, 1.55], [.9, 2.2], [.76, 2.2], [.68, 1.6], [0, 1.3]].map(q => new T.Vector2(...q)); const h = s => at(mesh(tube([[.8, 2.0, 0], [1.35, 1.95, 0], [1.3, 1.35, 0], [.68, 1.2, 0]], .09, .09, 30), 0xffc21a), 0, 0); const a = h(), b = h(); b.scale.x = -1; const st = mesh(ext(starShape(), .12, .03), 0xfffaf0, .04); st.scale.setScalar(.36); return grp(at(grp(mesh(new T.LatheGeometry(p, 40), 0xffd23f), a, b, at(st, 0, 1.75, .85), at(mesh(new T.CylinderGeometry(.75, .82, .3, 32), 0x2459ff), 0, -.15)), 0, -1.05)); },
  star(){ return mesh(ext(starShape(), .3, .1), 0xffd23f); }, heart(){ const s = new T.Shape(); s.moveTo(0, -.9); s.bezierCurveTo(-1.6, .1, -.9, 1.25, 0, .5); s.bezierCurveTo(.9, 1.25, 1.6, .1, 0, -.9); return mesh(ext(s, .3, .12), 0xff3b5e); },
  ring(){ return mesh(new T.TorusGeometry(.7, .28, 16, 36), 0x38c6ff); }, cube(){ const g = grp(mesh(ext(rbox(1.2, 1.2, .2), 1.0, .1), 0xfffaf0)); [[-.3, .3], [.3, -.3], [0, 0]].forEach(p => g.add(at(mesh(new T.SphereGeometry(.13, 12, 10).scale(1, 1, .4), INK, 0), p[0], p[1], .61))); g.add(at(mesh(new T.SphereGeometry(.17, 12, 10).scale(1, .4, 1), 0xff3b4e, 0), 0, .72, 0)); [[-.3, .3], [.3, .3], [-.3, -.3], [.3, -.3]].forEach(p => g.add(at(mesh(new T.SphereGeometry(.13, 12, 10).scale(.4, 1, 1), INK, 0), .72, p[0], p[1]))); return g; },
  coin(){ const s = mesh(ext(starShape(), .06, .02), 0xffb21a, 0); s.scale.setScalar(.5); const t = s.clone(); return grp(at(mesh(new T.CylinderGeometry(.85, .85, .2, 36), 0xffd23f), 0, 0, 0, Math.PI / 2), at(s, 0, 0, .13), at(t, 0, 0, -.13)); },
  pill(){ return mesh(new T.CapsuleGeometry(.36, .9, 8, 20), 0xff5fa2); }, plus(){ return mesh(ext(poly([[-.28, -.85], [.28, -.85], [.28, -.28], [.85, -.28], [.85, .28], [.28, .28], [.28, .85], [-.28, .85], [-.28, .28], [-.85, .28], [-.85, -.28], [-.28, -.28]]), .34, .09), 0x19c37d); },
  spring(){ const p = []; for(let i = 0; i <= 60; i++) p.push([Math.cos(i * .55) * .5, -1 + i / 30, Math.sin(i * .55) * .5]); return mesh(tube(p, .1, .1, 160), 0xff8a1f, .04); },
};
export function lights(scene){ scene.add(new T.HemisphereLight(0xffffff, 0xb9c4ff, 1.5)); const d = new T.DirectionalLight(0xffffff, 2.2); d.position.set(3, 5, 6); scene.add(d); return d; }
