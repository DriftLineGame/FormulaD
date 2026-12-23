/* SCODE Party effects: one canvas, custom paper-cut pieces that flip in 3D, streamers, shock rings, comic pop text. TV and phones share it. */
'use strict';
const FX = (() => {
  const INK = '#16131f', COL = ['#ffd23f', '#ff5a4e', '#38c6ff', '#19c37d', '#ff8a1f', '#fffaf0', '#ff5fa2'];
  let cv = null, g = null, W = 0, H = 0, U = 1, on = false, last = 0, P = [];
  const R = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];
  function init(){
    if(cv) return; cv = document.createElement('canvas'); cv.id = 'fx'; document.body.appendChild(cv); g = cv.getContext('2d');
    const fit = () => { const d = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); U = Math.min(W, H * 1.78) / 100; if(document.body.classList.contains('phone')) U = W / 42; g.lineJoin = g.lineCap = 'round'; };
    fit(); addEventListener('resize', fit);
  }
  function go(){ init(); if(!on){ on = true; last = performance.now(); requestAnimationFrame(tick); } }
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SHAPES = {
    rect(s){ g.rect(-s * .5, -s * .8, s, s * 1.6); }, dot(s){ g.arc(0, 0, s * .6, 0, 7); }, tri(s){ g.moveTo(0, -s * .8); g.lineTo(s * .8, s * .6); g.lineTo(-s * .8, s * .6); g.closePath(); },
    star(s){ for(let i = 0; i < 10; i++){ const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * .45 : s; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); },
    bolt(s){ [[.2, -1], [-.7, .15], [-.1, .15], [-.3, 1], [.7, -.25], [.1, -.25]].forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0] * s, p[1] * s)); g.closePath(); },
    squig(s){ g.moveTo(-s, 0); g.bezierCurveTo(-s * .5, -s, 0, s, s * .4, 0); g.bezierCurveTo(s * .6, -s * .5, s * .9, -s * .3, s, 0); },
  }, KEYS = Object.keys(SHAPES);
  function piece(p){ return Object.assign({ k:'p', shape:pick(KEYS), c:pick(COL), s:R(.95, 1.95) * U, r:R(0, 6.3), vr:R(-6, 6), f:R(0, 6.3), vf:R(4, 11), t:0, life:R(1.8, 3.2), gr:62 * U, dr:.985 }, p); }
  /* pieces explode from a point */
  function burst(x, y, o = {}){
    if(calm()) return; go(); const n = o.n || 34, pw = (o.power || 1) * 62 * U;
    for(let i = 0; i < n; i++){ const a = o.dir != null ? o.dir + R(-(o.spread || .5), o.spread || .5) : R(0, 6.3), v = R(.35, 1) * pw; P.push(piece({ x, y, vx:Math.cos(a) * v, vy:Math.sin(a) * v - pw * (o.dir != null ? 0 : .3), c:o.colors ? pick(o.colors) : pick(COL) })); }
    if(o.ring !== false) ring(x, y, o.color || '#fffaf0', o.r || 16);
  }
  /* two confetti cannons from the bottom corners, with paper streamers */
  function cannons(n = 60){ if(calm()) return; go(); [[-2 * U, H, -1.05], [W + 2 * U, H, -Math.PI + 1.05]].forEach(([x, y, d], k) => { setTimeout(() => { burst(x, y, { n:n / 2, dir:d, spread:.34, power:2.0, ring:false }); for(let i = 0; i < 2; i++) stream(x, y, d + R(-.3, .3)); }, k * 160); }); }
  function rain(n = 90, secs = 1.6){ if(calm()) return; go(); for(let i = 0; i < n; i++) setTimeout(() => { P.push(piece({ x:R(0, W), y:-3 * U, vx:R(-6, 6) * U, vy:R(8, 22) * U, gr:14 * U, life:R(3, 5), dr:.992 })); }, R(0, secs * 1000)); }
  function stream(x, y, d){ const v = R(85, 125) * U; P.push({ k:'s', x, y, vx:Math.cos(d) * v, vy:Math.sin(d) * v, c:pick(COL), t:0, life:3.4, tail:[], ph:R(0, 6), w:R(.38, .6) * U }); }
  function ring(x, y, c = '#fffaf0', r = 16){ if(calm()) return; go(); P.push({ k:'r', x, y, c, R:r * U, t:0, life:.55 }); }
  /* ink-outlined comic text that pops letter by letter, then floats off */
  function text(x, y, str, o = {}){ go(); P.push({ k:'t', x, y, str:String(str), c:o.color || '#ffd23f', s:(o.size || 5) * U, t:0, life:o.life || 1.7, rot:o.rot != null ? o.rot : R(-.09, .09), rise:o.rise == null ? 7 * U : o.rise * U }); }
  /* radial comic speed lines behind a big moment */
  function speed(c = 'rgba(255,255,255,.5)', x = W / 2, y = H / 2, life = .8){ if(calm()) return; go(); x = x || innerWidth / 2; y = y || innerHeight / 2; P.unshift({ k:'l', x, y, c, t:0, life, L:Array.from({ length:46 }, (_, i) => [i / 46 * 6.283 + R(-.05, .05), R(.32, .55), R(.012, .04)]) }); }
  function splat(x, y, c = INK, r = 14){ if(calm()) return; go(); const n = 13; P.push({ k:'i', x, y, c, t:0, life:.9, L:Array.from({ length:n }, (_, i) => [i / n * 6.283, R(.55, 1.15) * r * U]), D:Array.from({ length:8 }, () => [R(0, 6.3), R(1.1, 1.9) * r * U, R(.6, 1.6) * U]) }); }
  const pop = t => t < .5 ? 1.35 * Math.sin(t * Math.PI) * (1 - t * .3) + t * .05 : 1 + .16 * Math.exp(-(t - .5) * 7) * Math.cos((t - .5) * 16);
  function tick(now){
    const dt = Math.max(0, Math.min(.04, (now - last) / 1000)); last = now; g.clearRect(0, 0, W, H);
    P = P.filter(p => (p.t += dt) < p.life && p.y < H + 30 * U);
    for(const p of P){
      const k = p.t / p.life;
      if(p.k === 'p'){
        const d = Math.pow(p.dr, dt * 60); p.vx *= d; p.vy = p.vy * d + p.gr * dt; p.x += p.vx * dt + Math.sin(p.t * 5 + p.f) * U * .12; p.y += p.vy * dt; p.r += p.vr * dt; p.f += p.vf * dt;
        g.save(); g.translate(p.x, p.y); g.rotate(p.r); const f = Math.cos(p.f); g.scale(1, Math.abs(f) < .12 ? .12 : f); g.globalAlpha = k > .85 ? (1 - k) / .15 : 1; g.beginPath(); SHAPES[p.shape](p.s);
        if(p.shape === 'squig'){ g.lineCap = 'round'; g.strokeStyle = f < 0 ? shade(p.c) : p.c; g.lineWidth = p.s * .34; g.stroke(); }
        else { g.fillStyle = f < 0 ? shade(p.c) : p.c; g.fill(); const gl = Math.max(0, 1 - Math.abs(Math.abs(f) - .82) * 7); if(gl > 0){ g.fillStyle = `rgba(255,255,255,${(.75 * gl).toFixed(2)})`; g.fill(); } }
        g.restore();
      } else if(p.k === 's'){
        p.vx *= Math.pow(.965, dt * 60); p.vy = p.vy * Math.pow(.965, dt * 60) + 34 * U * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.tail.unshift([p.x, p.y]); if(p.tail.length > 34) p.tail.pop();
        if(p.tail.length > 2){ const line = (w, c) => { g.beginPath(); p.tail.forEach(([x, y], i) => { const o = Math.sin(i * .55 + p.ph + p.t * 5) * U * Math.min(1.3, i * .12); g[i ? 'lineTo' : 'moveTo'](x + o, y + Math.cos(i * .4 + p.ph) * U * .5 + i * p.t * .25 * U * .3); }); g.lineWidth = w; g.strokeStyle = c; g.stroke(); }; g.globalAlpha = k > .8 ? (1 - k) / .2 : 1; line(p.w, shade(p.c)); line(p.w * .55, p.c); g.globalAlpha = 1; }
      } else if(p.k === 'r'){
        const e = 1 - Math.pow(1 - k, 3), r = p.R * e, w = p.R * .3 * (1 - k); g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.lineWidth = w; g.strokeStyle = p.c; g.stroke();
      } else if(p.k === 'l'){
        const D = Math.hypot(W, H), e = 1 - Math.pow(1 - k, 2); g.fillStyle = p.c; g.globalAlpha = k > .6 ? (1 - k) / .4 : 1; for(const [a, r, w] of p.L){ const q = D * (r * .5 + e * .25); g.beginPath(); g.moveTo(p.x + Math.cos(a) * q, p.y + Math.sin(a) * q); g.lineTo(p.x + Math.cos(a - w) * D, p.y + Math.sin(a - w) * D); g.lineTo(p.x + Math.cos(a + w) * D, p.y + Math.sin(a + w) * D); g.fill(); } g.globalAlpha = 1;
      } else if(p.k === 'i'){
        const e = Math.min(1, p.t * 9), q = e * (1 + .06 * Math.sin(p.t * 30) * (1 - k)); g.globalAlpha = k > .6 ? (1 - k) / .4 : 1; g.fillStyle = p.c; g.beginPath(); const n = p.L.length; for(let i = 0; i <= n; i++){ const [a, r] = p.L[i % n], [b, s] = p.L[(i + 1) % n], m = (a + (i === n - 1 ? 6.283 : b)) / 2; const x = p.x + Math.cos(a) * r * q, y = p.y + Math.sin(a) * r * q; if(!i) g.moveTo(x, y); else g.quadraticCurveTo(p.x + Math.cos(a - .24) * r * .5 * q, p.y + Math.sin(a - .24) * r * .5 * q, x, y); } g.fill(); for(const [a, r, s] of p.D){ g.beginPath(); g.arc(p.x + Math.cos(a) * r * e, p.y + Math.sin(a) * r * e, s, 0, 7); g.fill(); } g.globalAlpha = 1;
      } else if(p.k === 't'){
        g.save(); g.translate(p.x, p.y - p.rise * k * k); g.rotate(p.rot); g.globalAlpha = k > .8 ? (1 - k) / .2 : 1; g.font = `900 ${p.s}px Rubik, "Arial Rounded MT Bold", system-ui, sans-serif`; g.textBaseline = 'middle'; const ws = [...p.str].map(c => g.measureText(c).width), tot = ws.reduce((a, b) => a + b, 0); let x = -tot / 2;
        [...p.str].forEach((c, i) => { const q = Math.max(0, Math.min(1.6, (p.t - i * .035) / .26)), z = q <= 0 ? 0 : pop(q); g.save(); g.translate(x + ws[i] / 2, 0); g.scale(z, z); g.textAlign = 'center'; g.lineWidth = p.s * .26; g.strokeStyle = INK; g.strokeText(c, p.s * .05, p.s * .07); g.fillStyle = p.c; g.fillText(c, 0, 0); g.restore(); x += ws[i]; }); g.restore();
      }
    }
    if(P.length) requestAnimationFrame(tick); else { on = false; g.clearRect(0, 0, W, H); }
  }
  const sh = {}; function shade(c){ return sh[c] || (sh[c] = '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * .72).toString(16).padStart(2, '0')).join('')); }
  const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const at = (el, fn, ...a) => { if(!el) return; const [x, y] = mid(el); FX[fn](x, y, ...a); };
  return { init, burst, cannons, rain, ring, text, speed, splat, at };
})();
