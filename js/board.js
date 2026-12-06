/* Formula D board: scenery picture + track art + a live layer for cars, highlights, debris and effects.
   The TV uses the camera (it always eases toward its target, so it can never get stuck);
   phones get pinch, drag and tap. */
const Board = (() => {
  const W = 1400, H = 1000, NS = 'http://www.w3.org/2000/svg';
  let trackSvgText = null, trackData = null;
  async function load(){
    if(!trackData){
      const [svg, json] = await Promise.all([fetch('assets/monaco-track.svg?v=b2.0').then(r => r.text()), fetch('assets/monaco.json?v=b2.0').then(r => r.json())]);
      trackSvgText = svg; trackData = json;
      trackData.byId = {}; trackData.spaces.forEach(s => trackData.byId[s.id] = s);
      trackData.drsSets = (trackData.drs || []).map(z => new Set(z.ids));
    }
    return trackData;
  }
  const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for(const k in attrs) e.setAttribute(k, attrs[k]); if(parent) parent.appendChild(e); return e; };
  function shade(hex, f){
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const t = f < 0 ? 0 : 255, p = Math.abs(f);
    r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }
  function contrast(hex){
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111' : '#fff';
  }
  // top-down F1 car, nose pointing +x, ~26 x 11 board units
  function carShape(g, color, number){
    const dark = '#121418', hi = shade(color, .35), lo = shade(color, -.35);
    el('ellipse', { cx:1.5, cy:2.2, rx:13.5, ry:6.2, fill:'#000', opacity:.32 }, g);                          // shadow
    for(const [x, y, w, h] of [[-11.2, -6.3, 4.6, 2.9], [-11.2, 3.4, 4.6, 2.9], [4.6, -6, 3.8, 2.6], [4.6, 3.4, 3.8, 2.6]])
      el('rect', { x, y, width:w, height:h, rx:.9, fill:dark, stroke:'#2a2d34', 'stroke-width':.4 }, g);       // tyres
    el('path', { d:'M-6,-1.2 L4.6,-4.6 M-6,1.2 L4.6,4.6 M-6,-1.2 L-9,-4.8 M-6,1.2 L-9,4.8', stroke:dark, 'stroke-width':.7 }, g);  // suspension
    el('rect', { x:-13.4, y:-5.2, width:2.6, height:10.4, rx:.6, fill:lo, stroke:dark, 'stroke-width':.5 }, g);  // rear wing
    el('path', { d:'M-10.5,-3 C-7,-4.6 -3,-4.4 -.5,-3.2 L3,-1.8 L8.5,-1.1 L13,-.55 L13,.55 L8.5,1.1 L3,1.8 L-.5,3.2 C-3,4.4 -7,4.6 -10.5,3 Z',
      fill:color, stroke:dark, 'stroke-width':.6 }, g);                                                           // body + sidepods
    el('path', { d:'M-9,-1.2 C-5,-2.2 0,-2 3,-1 L12,-.3 L12,.1 L3,.2 C0,.4 -5,.2 -9,-.2 Z', fill:hi, opacity:.55 }, g);  // highlight
    el('rect', { x:10.8, y:-5.6, width:2.2, height:11.2, rx:.6, fill:lo, stroke:dark, 'stroke-width':.5 }, g);   // front wing
    el('ellipse', { cx:-1.6, cy:0, rx:2.6, ry:1.55, fill:dark }, g);                                              // cockpit
    el('circle', { cx:-1.9, cy:0, r:1.05, fill:'#f4f4f4', stroke:'#999', 'stroke-width':.3 }, g);                 // helmet
    el('circle', { cx:-7, cy:0, r:2.7, fill:'#fff', stroke:dark, 'stroke-width':.5 }, g);                         // number roundel
    const t = el('text', { x:-7, y:1.25, 'font-size':3.5, 'font-weight':900, 'text-anchor':'middle', fill:'#111',
      transform:'rotate(90 -7 0)', 'font-family':'Inter,Arial,sans-serif' }, g);
    t.textContent = number;
  }

  function create(host, opts = {}){
    host.classList.add('board');
    host.innerHTML = '';
    const view = document.createElement('div'); view.className = 'board-view'; host.appendChild(view);
    const world = document.createElement('div'); world.className = 'board-world'; view.appendChild(world);
    const img = document.createElement('img'); img.src = 'assets/monaco-bg.webp?v=b2.0'; img.alt = ''; img.draggable = false; world.appendChild(img);
    const art = document.createElement('div'); art.className = 'board-art'; world.appendChild(art);
    const live = el('svg', { viewBox:`0 0 ${W} ${H}`, class:'board-live' }); world.appendChild(live);
    const lDebris = el('g', {}, live), lHi = el('g', {}, live), lSmoke = el('g', {}, live), lCars = el('g', {}, live), lFx = el('g', {}, live);
    let S = 1, X = 0, Y = 0, userMoved = false;
    const cam = { x:W / 2, y:H / 2, z:1, tx:W / 2, ty:H / 2, tz:1, k:.08 };
    const carEls = {};
    let tapHandler = null;

    load().then(() => { art.innerHTML = trackSvgText; fit(); opts.onReady && opts.onReady(); });

    function apply(){ world.style.transform = `translate(${X}px,${Y}px) scale(${S})`; }
    function minScale(){ return Math.min(view.clientWidth / W, view.clientHeight / H) || 1; }
    function fit(){ S = minScale(); X = (view.clientWidth - W * S) / 2; Y = (view.clientHeight - H * S) / 2; apply(); }
    function clamp(){
      const vw = view.clientWidth, vh = view.clientHeight;
      if(W * S <= vw) X = (vw - W * S) / 2; else X = Math.min(0, Math.max(vw - W * S, X));
      if(H * S <= vh) Y = (vh - H * S) / 2; else Y = Math.min(0, Math.max(vh - H * S, Y));
    }
    function place(x, y, z){
      S = minScale() * z; X = view.clientWidth / 2 - x * S; Y = view.clientHeight / 2 - y * S; clamp(); apply();
    }
    // camera (TV): one loop that always eases toward the target
    if(opts.camera){
      let lastCam = 0;
      const tick = () => {
        lastCam = performance.now();
        cam.x += (cam.tx - cam.x) * cam.k; cam.y += (cam.ty - cam.y) * cam.k; cam.z += (cam.tz - cam.z) * cam.k;
        place(cam.x, cam.y, cam.z);
      };
      const loop = () => { tick(); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
      setInterval(() => { if(performance.now() - lastCam > 50) tick(); }, 33);   // keeps following if frames pause
    }
    function camTo(x, y, z = cam.tz, speed = .08){ cam.tx = x; cam.ty = y; cam.tz = z; cam.k = speed; }
    function camSnap(x, y, z){ cam.x = cam.tx = x; cam.y = cam.ty = y; cam.z = cam.tz = z; place(x, y, z); }
    function lookAt(x, y, z = 1){ if(opts.camera) camTo(x, y, z); else place(x, y, z); }
    new ResizeObserver(() => { if(!userMoved && !opts.camera) fit(); else { clamp(); apply(); } }).observe(view);

    // pan / pinch / wheel (phones and the host laptop)
    if(opts.interactive){
      const pts = new Map(); let pinch = null, moved = 0;
      const zoomAt = (px, py, k) => {
        const ns = Math.max(minScale(), Math.min(minScale() * 7, S * k));
        X = px - (px - X) * ns / S; Y = py - (py - Y) * ns / S; S = ns; clamp(); apply(); userMoved = true;
      };
      view.addEventListener('wheel', e => { e.preventDefault(); const r = view.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * .0015)); }, { passive:false });
      view.addEventListener('pointerdown', e => {
        pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0;
        if(pts.size === 2){ const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
      });
      view.addEventListener('pointermove', e => {
        if(!pts.has(e.pointerId)) return;
        const p = pts.get(e.pointerId), dx = e.clientX - p[0], dy = e.clientY - p[1];
        pts.set(e.pointerId, [e.clientX, e.clientY]);
        if(pts.size === 1){ X += dx; Y += dy; moved += Math.abs(dx) + Math.abs(dy); clamp(); apply(); if(moved > 4) userMoved = true; }
        else if(pts.size === 2 && pinch){
          const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = view.getBoundingClientRect();
          zoomAt((a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top, d / pinch); pinch = d; moved += 99;
        }
      });
      const up = e => { pts.delete(e.pointerId); if(pts.size < 2) pinch = null; };
      view.addEventListener('pointerup', e => {
        up(e);
        if(moved < 8 && tapHandler){
          const r = live.getBoundingClientRect();
          tapHandler((e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H);
        }
      });
      view.addEventListener('pointercancel', up);
    }

    function spaceAt(bx, by){
      if(!trackData) return null;
      let best = null, bd = 1e9;
      for(const s of trackData.spaces){ const d = Math.hypot(s.c[0] - bx, s.c[1] - by); if(d < bd){ bd = d; best = s; } }
      return bd < 14 ? best : null;
    }
    function carPos(car){
      if(!trackData || !car.space) return null;
      if(car.inBox){
        const b = trackData.pit.boxes[car.box], s = trackData.byId[car.space];
        return { x:b.center[0], y:b.center[1], h:(s ? s.h : -90) };
      }
      const s = trackData.byId[car.space];
      return s ? { x:s.c[0], y:s.c[1], h:s.h } : null;
    }
    function setT(g, x, y, h){ g.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${h.toFixed(1)}) scale(.95)`); g._p = { x, y, h }; }

    function setCars(cars, players, o2 = {}){
      if(!trackData) return;
      const seen = new Set();
      for(const p of players){
        const car = cars[p.pid]; if(!car) continue;
        const pos = car.status === 'racing' ? carPos(car) : null;
        let g = carEls[p.pid];
        if(!pos){ if(g && !g._anim){ g.remove(); delete carEls[p.pid]; } continue; }
        seen.add(p.pid);
        const key = p.color + '|' + p.number;
        if(!g || g.dataset.key !== key){
          if(g) g.remove();
          g = el('g', { class:'car' }, lCars); g.dataset.key = key;
          el('ellipse', { rx:16, ry:9.5, class:'halo', fill:'none', stroke:p.color, 'stroke-width':2 }, g);
          const inner = el('g', { class:'body' }, g); carShape(inner, p.color, p.number);
          carEls[p.pid] = g;
        }
        if(!g._anim) setT(g, pos.x, pos.y, car.spun ? pos.h + 180 : pos.h);
        g.classList.toggle('active', o2.active === p.pid);
        g.classList.toggle('me', o2.me === p.pid);
      }
      for(const pid in carEls) if(!seen.has(pid) && !carEls[pid]._anim){ carEls[pid].remove(); delete carEls[pid]; }
    }
    function carXY(pid){ const g = carEls[pid]; return g && g._p ? g._p : null; }

    // drive a car along a path of space ids; resolves even if the browser pauses animation frames
    function animate(pid, path, msPer = 200, o3 = {}){
      return new Promise(res => {
        const g = carEls[pid];
        if(!g || !trackData || !path || path.length < 2) return res();
        const pts = path.map(id => trackData.byId[id]).filter(Boolean);
        if(pts.length < 2) return res();
        g._anim = true; lCars.appendChild(g);
        const t0 = performance.now(), total = (pts.length - 1) * msPer;
        let done = false, lastPuff = 0;
        const at = k => {
          const f = k * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), u = f - i;
          const a = pts[i], b = pts[i + 1];
          let dh = b.h - a.h; while(dh > 180) dh -= 360; while(dh < -180) dh += 360;
          return { x:a.c[0] + (b.c[0] - a.c[0]) * u, y:a.c[1] + (b.c[1] - a.c[1]) * u, h:a.h + dh * u, corner:a.corner != null || b.corner != null };
        };
        let iv = null;
        const finish = () => {
          if(done) return; done = true; clearInterval(iv);
          const p = at(1); setT(g, p.x, p.y, p.h); g._anim = false;
          if(o3.follow) camTo(p.x, p.y);
          res();
        };
        const step = now => {
          if(done) return;
          const k = Math.max(0, Math.min(1, (now - t0) / total));
          const p = at(k); setT(g, p.x, p.y, p.h);
          if(o3.follow) camTo(p.x, p.y, cam.tz, .14);
          if(now - lastPuff > (p.corner ? 70 : 140)){ lastPuff = now; puff(p.x, p.y, p.h, p.corner); }
          if(k >= 1) finish();
        };
        // frames come from requestAnimationFrame AND a timer, so the drive always plays even if the browser pauses frames
        let lastT = 0;
        const raf = now => { if(done) return; lastT = performance.now(); step(now); if(!done) requestAnimationFrame(raf); };
        requestAnimationFrame(raf);
        iv = setInterval(() => { const n = performance.now(); if(n - lastT > 40) step(n); }, 30);
        setTimeout(finish, total + 1500);
      });
    }
    function puff(x, y, h, big){
      const r = h * Math.PI / 180, bx = x - Math.cos(r) * 11, by = y - Math.sin(r) * 11;
      const c = el('circle', { cx:bx.toFixed(1), cy:by.toFixed(1), r:big ? 3.2 : 2, class:'smoke' + (big ? ' big' : '') }, lSmoke);
      setTimeout(() => c.remove(), 1300);
    }
    function spin(pid){
      const g = carEls[pid]; if(!g || !g._p) return Promise.resolve();
      const { x, y, h } = g._p;
      return new Promise(res => {
        const t0 = performance.now(); let done = false;
        const end = () => { if(done) return; done = true; setT(g, x, y, h + 180); res(); };
        const step = now => { if(done) return; const k = Math.min(1, (now - t0) / 1100); setT(g, x, y, h + 540 * (1 - Math.pow(1 - k, 3))); if(k % 1 < .99 && now - t0 < 1100){ puff(x, y, h + 540 * k, true); requestAnimationFrame(step); } else end(); };
        requestAnimationFrame(step); setTimeout(end, 1400);
      });
    }

    function highlight(list){
      lHi.innerHTML = '';
      if(!trackData) return;
      for(const h of list){
        if(h.id === 'PIT'){
          const b = trackData.pit.boxes[h.box || 0];
          el('circle', { cx:b.center[0], cy:b.center[1], r:9, class:'hi ' + h.cls }, lHi);
          continue;
        }
        const s = trackData.byId[h.id]; if(!s) continue;
        el('polygon', { points:s.poly.map(p => p.join(',')).join(' '), class:'hi ' + h.cls }, lHi);
      }
    }
    function pathLine(path){
      lFx.querySelectorAll('.pathline').forEach(x => x.remove());
      if(!path || !trackData) return;
      const pts = path.map(id => trackData.byId[id]).filter(Boolean).map(s => s.c.join(',')).join(' ');
      el('polyline', { points:pts, class:'pathline' }, lFx);
    }
    function setDebris(list){
      lDebris.innerHTML = '';
      if(!trackData) return;
      for(const id of list || []){
        const s = trackData.byId[id]; if(!s) continue;
        const g = el('g', { transform:`translate(${s.c[0]} ${s.c[1]})`, class:'debris' }, lDebris);
        for(let i = 0; i < 5; i++) el('rect', { x:-5 + Math.random() * 7, y:-4 + Math.random() * 6, width:2 + Math.random() * 2, height:1.2, fill:i % 2 ? '#2a2d34' : '#9aa0a8', transform:`rotate(${Math.random() * 180})` }, g);
        el('circle', { r:6.5, fill:'none', stroke:'#f7b500', 'stroke-width':1.2, 'stroke-dasharray':'2 2' }, g);
      }
    }
    // effects at a point: 'crash' (sparks + smoke), 'flash' (ring)
    function burst(x, y, kind = 'flash', color = '#ffd23a'){
      if(kind === 'crash'){
        for(let i = 0; i < 14; i++){
          const a = Math.random() * Math.PI * 2, d = 10 + Math.random() * 22;
          const s = el('line', { x1:x, y1:y, x2:x, y2:y, class:'spark', stroke:i % 3 ? '#ffd23a' : '#ff6a00' }, lFx);
          s.style.setProperty('--dx', (Math.cos(a) * d).toFixed(1) + 'px'); s.style.setProperty('--dy', (Math.sin(a) * d).toFixed(1) + 'px');
          setTimeout(() => s.remove(), 900);
        }
        for(let i = 0; i < 7; i++){
          const c = el('circle', { cx:(x + (Math.random() - .5) * 16).toFixed(1), cy:(y + (Math.random() - .5) * 16).toFixed(1), r:4, class:'smoke crash' }, lSmoke);
          setTimeout(() => c.remove(), 2200);
        }
      }
      const r = el('circle', { cx:x, cy:y, r:4, fill:'none', stroke:color, 'stroke-width':3, class:'burst' }, lFx);
      setTimeout(() => r.remove(), 900);
    }
    function shake(){ host.classList.remove('shake'); void host.offsetWidth; host.classList.add('shake'); }
    function onTap(fn){ tapHandler = fn; }
    function center(spaceId, z = 2.4){ const s = trackData && trackData.byId[spaceId]; if(s){ userMoved = true; lookAt(s.c[0], s.c[1], z); } }
    function reset(){ userMoved = false; if(opts.camera) camTo(W / 2, H / 2, 1, .06); else fit(); }
    function setView(x, y, z){ camSnap(x, y, z); }

    return { fit, lookAt, camTo, camSnap, setView, setCars, carXY, animate, spin, highlight, pathLine, setDebris, burst, shake, onTap,
      spaceAt, center, reset, get data(){ return trackData; }, get cam(){ return cam; }, carEls };
  }
  return { create, load, carShape, contrast, shade, W, H };
})();
