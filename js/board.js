/* Formula D board: scenery picture + track art + a live layer for cars, highlights and debris.
   Used by the TV (camera follows the action) and the phones (pinch/drag to look around). */
const Board = (() => {
  const W = 1400, H = 1000, NS = 'http://www.w3.org/2000/svg';
  let trackSvgText = null, trackData = null;
  async function load(){
    if(!trackData){
      const [svg, json] = await Promise.all([fetch('assets/monaco-track.svg').then(r => r.text()), fetch('assets/monaco.json').then(r => r.json())]);
      trackSvgText = svg; trackData = json;
      trackData.byId = {}; trackData.spaces.forEach(s => trackData.byId[s.id] = s);
      trackData.pitIds = new Set(trackData.spaces.filter(s => s.pit).map(s => s.id));
    }
    return trackData;
  }
  const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for(const k in attrs) e.setAttribute(k, attrs[k]); if(parent) parent.appendChild(e); return e; };

  // top-down F1 car, nose pointing +x, about 22 x 9 board units
  function carShape(g, color, number){
    const dark = '#16181d';
    el('rect', { x:-10.5, y:-5.2, width:3.6, height:2.4, rx:.6, fill:dark }, g);   // rear wheels
    el('rect', { x:-10.5, y:2.8, width:3.6, height:2.4, rx:.6, fill:dark }, g);
    el('rect', { x:4.2, y:-5, width:3.2, height:2.2, rx:.6, fill:dark }, g);       // front wheels
    el('rect', { x:4.2, y:2.8, width:3.2, height:2.2, rx:.6, fill:dark }, g);
    el('rect', { x:-12, y:-4.4, width:2.2, height:8.8, rx:.5, fill:color, stroke:dark, 'stroke-width':.5 }, g);   // rear wing
    el('path', { d:'M-9.5,-2.6 C-6,-3.6 -2,-3.8 1,-2.2 L7.5,-1 L11.5,-.5 L11.5,.5 L7.5,1 L1,2.2 C-2,3.8 -6,3.6 -9.5,2.6 Z',
      fill:color, stroke:dark, 'stroke-width':.55 }, g);                                                           // body
    el('rect', { x:9.6, y:-4.6, width:1.8, height:9.2, rx:.5, fill:color, stroke:dark, 'stroke-width':.5 }, g);  // front wing
    el('ellipse', { cx:-1.2, cy:0, rx:2.1, ry:1.3, fill:dark }, g);                                                 // cockpit
    el('circle', { cx:-1.4, cy:0, r:.9, fill:'#f2f2f2' }, g);                                                       // helmet
    const t = el('text', { x:4.6, y:1.25, 'font-size':3.6, 'font-weight':900, 'text-anchor':'middle', fill: contrast(color),
      transform:'rotate(90 4.6 0)', 'font-family':'Inter,Arial,sans-serif' }, g);
    t.textContent = number;
  }
  function contrast(hex){
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111' : '#fff';
  }

  function create(host, opts = {}){
    host.classList.add('board');
    host.innerHTML = '';
    const view = document.createElement('div'); view.className = 'board-view'; host.appendChild(view);
    const world = document.createElement('div'); world.className = 'board-world'; view.appendChild(world);
    const img = document.createElement('img'); img.src = 'assets/monaco-bg.webp'; img.alt = ''; img.draggable = false; world.appendChild(img);
    const art = document.createElement('div'); art.className = 'board-art'; world.appendChild(art);
    const live = el('svg', { viewBox:`0 0 ${W} ${H}`, class:'board-live' }); world.appendChild(live);
    const lDebris = el('g', {}, live), lHi = el('g', {}, live), lCars = el('g', {}, live), lFx = el('g', {}, live);
    let S = 1, X = 0, Y = 0, target = null, raf = 0, userMoved = false;
    const carEls = {};
    let tapHandler = null;

    load().then(() => { art.innerHTML = trackSvgText; fit(); opts.onReady && opts.onReady(); });

    function apply(){ world.style.transform = `translate(${X}px,${Y}px) scale(${S})`; }
    function minScale(){ return Math.min(view.clientWidth / W, view.clientHeight / H); }
    function fit(){ S = minScale(); X = (view.clientWidth - W * S) / 2; Y = (view.clientHeight - H * S) / 2; apply(); }
    function clamp(){
      const vw = view.clientWidth, vh = view.clientHeight;
      if(W * S <= vw) X = (vw - W * S) / 2; else X = Math.min(0, Math.max(vw - W * S, X));
      if(H * S <= vh) Y = (vh - H * S) / 2; else Y = Math.min(0, Math.max(vh - H * S, Y));
    }
    // smooth camera: look at (x, y) in board units at zoom z (1 = whole board)
    function lookAt(x, y, z = 1, ms = 700){
      const s1 = minScale() * z, vw = view.clientWidth, vh = view.clientHeight;
      let tx = vw / 2 - x * s1, ty = vh / 2 - y * s1;
      const from = { S, X, Y }, t0 = performance.now();
      cancelAnimationFrame(raf);
      const step = t => {
        const k = Math.min(1, (t - t0) / ms), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        S = from.S + (s1 - from.S) * e; X = from.X + (tx - from.X) * e; Y = from.Y + (ty - from.Y) * e;
        clamp(); apply();
        if(k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    new ResizeObserver(() => { if(!userMoved) fit(); else { clamp(); apply(); } }).observe(view);

    // pan / pinch / wheel (phones and the host laptop)
    if(opts.interactive){
      const pts = new Map(); let pinch = null, moved = 0;
      const zoomAt = (px, py, k) => {
        const ns = Math.max(minScale(), Math.min(minScale() * 7, S * k));
        X = px - (px - X) * ns / S; Y = py - (py - Y) * ns / S; S = ns; clamp(); apply(); userMoved = true;
      };
      view.addEventListener('wheel', e => { e.preventDefault(); const r = view.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * .0015)); }, { passive:false });
      view.addEventListener('pointerdown', e => {
        pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; cancelAnimationFrame(raf);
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
          const bx = (e.clientX - r.left) / r.width * W, by = (e.clientY - r.top) / r.height * H;
          tapHandler(bx, by);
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
        const b = trackData.pit.boxes[car.box];
        const s = trackData.byId[car.space];
        return { x:b.center[0], y:b.center[1], h:(s ? s.h : -90) };
      }
      const s = trackData.byId[car.space];
      return s ? { x:s.c[0], y:s.c[1], h:s.h } : null;
    }

    function setCars(cars, players, opts2 = {}){
      if(!trackData) return;
      const seen = new Set();
      for(const p of players){
        const car = cars[p.pid];
        if(!car) continue;
        const pos = car.status === 'racing' ? carPos(car) : null;
        let g = carEls[p.pid];
        if(!pos){ if(g){ g.remove(); delete carEls[p.pid]; } continue; }
        seen.add(p.pid);
        const key = p.color + '|' + p.number;
        if(!g || g.dataset.key !== key){
          if(g) g.remove();
          g = el('g', { class:'car' }, lCars); g.dataset.key = key;
          el('ellipse', { rx:14, ry:8.5, class:'halo', fill:p.color, 'fill-opacity':.32, stroke:'#fff', 'stroke-width':1.3 }, g);
          const inner = el('g', {}, g); carShape(inner, p.color, p.number);
          carEls[p.pid] = g;
        }
        if(!g.dataset.anim){
          const h = car.spun ? pos.h + 180 : pos.h;
          g.setAttribute('transform', `translate(${pos.x} ${pos.y}) rotate(${h}) scale(1.12)`);
        }
        g.classList.toggle('active', opts2.active === p.pid);
        g.classList.toggle('me', opts2.me === p.pid);
      }
      for(const pid in carEls) if(!seen.has(pid)){ carEls[pid].remove(); delete carEls[pid]; }
    }

    // drive a car along a path of space ids
    function animate(pid, path, msPer = 150){
      return new Promise(res => {
        const g = carEls[pid];
        if(!g || !trackData || !path || path.length < 2) return res();
        g.dataset.anim = '1';
        const pts = path.map(id => trackData.byId[id]).filter(Boolean);
        const t0 = performance.now(), total = (pts.length - 1) * msPer;
        const step = t => {
          const k = Math.min(1, (t - t0) / total), f = k * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), u = f - i;
          const a = pts[i], b = pts[i + 1];
          const x = a.c[0] + (b.c[0] - a.c[0]) * u, y = a.c[1] + (b.c[1] - a.c[1]) * u;
          let dh = b.h - a.h; while(dh > 180) dh -= 360; while(dh < -180) dh += 360;
          g.setAttribute('transform', `translate(${x} ${y}) rotate(${a.h + dh * u}) scale(1.12)`);
          if(opts.follow) followTo(x, y);
          if(k < 1) requestAnimationFrame(step); else { delete g.dataset.anim; res(); }
        };
        requestAnimationFrame(step);
      });
    }
    let followZ = 1;
    function followTo(x, y){
      const s1 = minScale() * followZ, vw = view.clientWidth, vh = view.clientHeight;
      const tx = vw / 2 - x * s1, ty = vh / 2 - y * s1;
      S += (s1 - S) * .12; X += (tx - X) * .12; Y += (ty - Y) * .12; clamp(); apply();
    }
    function setFollowZoom(z){ followZ = z; }
    function setView(x, y, z){
      cancelAnimationFrame(raf);
      const s1 = minScale() * z; S = s1; X = view.clientWidth / 2 - x * s1; Y = view.clientHeight / 2 - y * s1; clamp(); apply();
    }

    // highlight spaces (move options). cls: 'opt' | 'warn' | 'bad' | 'sel' | 'reach'
    function highlight(list){
      lHi.innerHTML = '';
      if(!trackData) return;
      for(const h of list){
        const s = h.id === 'PIT' ? null : trackData.byId[h.id];
        if(h.id === 'PIT'){
          const b = trackData.pit.boxes[h.box || 0];
          el('circle', { cx:b.center[0], cy:b.center[1], r:9, class:'hi ' + h.cls }, lHi);
          continue;
        }
        if(!s) continue;
        el('polygon', { points:s.poly.map(p => p.join(',')).join(' '), class:'hi ' + h.cls }, lHi);
      }
    }
    function pathLine(path){
      lFx.innerHTML = '';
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
        el('circle', { r:5.2, fill:'#f7b500', stroke:'#1b1b1b', 'stroke-width':1 }, g);
        el('path', { d:'M-2.6,-2.6 L2.6,2.6 M2.6,-2.6 L-2.6,2.6', stroke:'#1b1b1b', 'stroke-width':1.4 }, g);
      }
    }
    function burst(spaceId, color = '#ffd23a'){
      const s = trackData && trackData.byId[spaceId]; if(!s) return;
      const c = el('circle', { cx:s.c[0], cy:s.c[1], r:4, fill:'none', stroke:color, 'stroke-width':3, class:'burst' }, lFx);
      setTimeout(() => c.remove(), 900);
    }
    function onTap(fn){ tapHandler = fn; }
    function center(spaceId, z = 2.4){ const s = trackData && trackData.byId[spaceId]; if(s){ userMoved = true; lookAt(s.c[0], s.c[1], z, 500); } }
    function reset(){ userMoved = false; lookAt(W / 2, H / 2, 1, 600); }

    return { fit, lookAt, setView, setCars, animate, highlight, pathLine, setDebris, burst, onTap, spaceAt, center, reset, setFollowZoom,
      get data(){ return trackData; }, carEls };
  }
  return { create, load, carShape, contrast, W, H };
})();
