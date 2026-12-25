/* SCODE Party v3 screens: Scale It, Price Check, Higher or Lower, Reaction Rush, Sketch & Guess (TV and phone). */
'use strict';
/* ------------------------------------------------------------------ to-scale silhouettes */
const shapeSet = file => {
  let map = null, wait = null;
  function load(){ return wait || (wait = fetch(file).then(r => r.json()).then(a => { map = {}; a.forEach(x => map[x.id] = x); return map; }).catch(() => { wait = null; return null; })); }
  const get = id => map && map[id];
  /* an SVG whose box is exactly the real width x height at `k` pixels per metre */
  function svg(id, k, cls = '', style = ''){ const s = get(id); if(!s) return ''; const L = Math.max(s.w, s.h), a = s.w / L * s.u, b = s.h / L * s.u; return `<svg class="shp ${cls}" style="width:${(s.w * k).toFixed(2)}px;height:${(s.h * k).toFixed(2)}px;${style}" viewBox="0 0 ${a.toFixed(1)} ${b.toFixed(1)}" preserveAspectRatio="none"><path d="${s.p}" fill-rule="evenodd"/></svg>`; }
  const fit = (id, w, h, cls) => { const s = get(id); return s ? svg(id, Math.min(w / s.w, h / s.h), cls) : ''; };
  /* the target on its side if it's tall, with copies of the small thing laid end to end along it */
  function line(t, r, n){
    const T = get(t.id), Q = get(r.id); if(!T || !Q) return ''; const one = (s, along) => { const L = Math.max(s.w, s.h), q = L / s.u; return along ? { w:s.w, h:s.h, tf:`scale(${q})` } : { w:s.h, h:s.w, tf:`translate(0 ${s.w}) rotate(-90) scale(${q})` }; };
    const a = one(T, T.axis === 'w'), b = one(Q, Q.axis === 'w'), gap = a.w * .012, rowH = Math.max(b.h, a.w * .012), H = a.h + gap + rowH + a.w * .01, full = Math.floor(n + 1e-6), fr = n - full, id = 'u' + Math.random().toString(36).slice(2, 7);
    return `<svg class="lineup" viewBox="0 0 ${a.w} ${H}" style="aspect-ratio:${a.w}/${H}"><defs><g id="${id}"><path transform="${b.tf}" d="${Q.p}" fill-rule="evenodd"/></g><clipPath id="${id}c"><rect x="0" y="0" width="${b.w * fr}" height="${b.h}"/></clipPath></defs>
      <path class="big" transform="${a.tf}" d="${T.p}" fill-rule="evenodd"/>${Array.from({ length:full }, (_, i) => `<g class="lu" style="--i:${i / n}" transform="translate(${b.w * i} ${a.h + gap + rowH - b.h})"><use href="#${id}" class="${i % 2 ? 'odd' : ''}"/></g>`).join('')}
      ${fr > .06 ? `<g class="lu part" style="--i:1" transform="translate(${b.w * full} ${a.h + gap + rowH - b.h})"><g clip-path="url(#${id}c)"><use href="#${id}" class="${full % 2 ? 'odd' : ''}"/></g></g>` : ''}</svg>`;
  }
  return { load, get, svg, fit, line };
};
const Shapes = shapeSet('shapes.json?v=3.0');

/* ------------------------------------------------------------------ helpers shared by TV and phones */
const G3 = (() => {
  const MINI = {
    tap:['Tap Attack', 'Tap the big button as fast as you can!', '#ff3b4e'], stop:['Perfect Stop', 'Stop the clock at the exact time. It goes dark!', '#2459ff'], light:['Quick Draw', 'Tap the instant it turns GREEN. Too early and you\'re out!', '#19c37d'],
    memory:['Memory Lights', 'Repeat the pattern. It grows every time!', '#ff8a1f'], odd:['Odd One Out', 'One tile is a slightly different colour. Find it, fast!', '#ff5fa2'], stroop:['Colour Trap', 'Tap the colour of the INK. Ignore the word!', '#12b5a3'], crowd:['Head Count', 'Look at the TV. How many are there?', '#ffb800'] };
  const PEN = ['#16131f', '#ff3b4e', '#ff8a1f', '#ffd23f', '#19c37d', '#38c6ff', '#2459ff', '#ff5fa2', '#8b5a2b', '#9aa3b2'], WHITE = 15;
  const pxOf = m => { const t = (S.deadline || 0) - (Date.now() + clockOff); return t; };
  const t0 = () => S.deadline - (S.rush.secs + 1.5) * 1000 - clockOff;            // when this mini-game started, on this device's clock
  function rnd(seed){ return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function val(cat, v){ return cat === 'size' ? fmtM(v) : cat === 'price' ? fmt$(v) : cat === 'year' ? String(v) : `${v >= 1000 ? Math.round(v).toLocaleString('en-CA') : v} km/h`; }
  function rushVal(k, v){ return k === 'stop' ? (v / 1000).toFixed(2) + ' s off' : k === 'light' ? (v >= 9999 ? 'Too early!' : v + ' ms') : k === 'tap' ? v + ' taps' : k === 'memory' ? 'Level ' + v : k === 'crowd' ? v : v + ' right'; }
  /* ---- drawings ---- */
  function paint(cv, strokes, upto = 1){
    const g = cv.getContext('2d'), k = cv.width / 1000; g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.lineCap = g.lineJoin = 'round';
    const total = strokes.reduce((a, s) => a + s[2].length, 0); let left = total * upto;
    for(const [c, w, p] of strokes){ if(left <= 0) break; const n = Math.min(p.length, Math.ceil(left / 2) * 2); left -= p.length; g.strokeStyle = g.fillStyle = c === WHITE ? '#fff' : PEN[c] || PEN[0]; g.lineWidth = w * k;
      if(n <= 2){ g.beginPath(); g.arc(p[0] * k, p[1] * k, w * k / 2, 0, 7); g.fill(); continue; }
      g.beginPath(); g.moveTo(p[0] * k, p[1] * k); for(let i = 2; i < n - 2; i += 2) g.quadraticCurveTo(p[i] * k, p[i + 1] * k, (p[i] + p[i + 2]) / 2 * k, (p[i + 1] + p[i + 3]) / 2 * k); g.lineTo(p[n - 2] * k, p[n - 1] * k); g.stroke(); }
  }
  const artCache = {};
  async function art(pid){ const v = ((S.sketch || S.ms || {}).drawn || {})[pid] || 0, key = S.code + pid + v + S.game + (S.played || []).length; if(artCache[key]) return artCache[key]; try{ const r = await fetch(`${Server.base}/draw/${S.code}/${pid}?v=${key.slice(-8)}`); return artCache[key] = await r.json(); }catch(e){ return []; } }
  async function replay(cv, pid, ms){ const s = await art(pid); if(!cv.isConnected) return; if(!ms){ paint(cv, s); return; } const a = performance.now(), step = t => { if(!cv.isConnected) return; const k = Math.min(1, (t - a) / ms); paint(cv, s, k); if(k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
  /* odometer: digits spin and lock from the right */
  function odo(str){ let d = 0; const n = [...str].filter(c => /\d/.test(c)).length; return `<span class="odo">${[...str].map(c => /\d/.test(c) ? `<span class="od" style="--n:${+c + 20};--t:${(1.1 + (n - ++d) * .28).toFixed(2)}s"><i>${Array.from({ length:30 }, (_, i) => `<b>${i % 10}</b>`).join('')}</i></span>` : `<span class="oc">${c}</span>`).join('')}</span>`; }

  /* ================================================================== TV */
  function tv(st, x){
    const ph = S.phase, { head, later, timerHtml, update, row } = x;
    if(ph.startsWith('scale_')){
      const c = S.scale, r = ph === 'scale_r', many = c.kind === 'many';
      if(!Shapes.get(c.tgt.id)){ st.innerHTML = `${head('')}<div class="qcard">Loading the pictures…</div>`; Shapes.load().then(() => { if(S.phase === ph) x.redo(); }); return true; }
      const refLbl = `${esc(c.ref.name)} · ${fmtM(c.ref.m)} ${esc(c.ref.dim)}`, VW = innerWidth, VH = innerHeight;
      if(!r){
        st.innerHTML = `${head('')}${kindBanner('scale', c.kind)}<h2 class="shout q">${many ? `How many of these, end to end,<br>to match ONE ${esc(c.tgt.name)}?` : `How big is the ${esc(c.tgt.name)}<br>next to the ${esc(c.ref.name)}?`}</h2>
          <div class="scene2 sticker"><div class="so"><div class="sbox">${Shapes.fit(c.ref.id, VW * .22, VH * .27, 'c1')}</div><b class="slb">${refLbl}</b></div><div class="vsx">${many ? '×?' : 'VS'}</div>
            <div class="so"><div class="sbox myst2">${Shapes.fit(c.tgt.id, VW * .22, VH * .27, 'c2')}<em>?</em></div><b class="slb">${esc(c.tgt.name)}</b></div><small class="nts">Not to scale yet!</small></div>
          <div class="qrow">${timerHtml()}<p class="sub">${many ? 'Type your guess on your phone!' : 'Stretch it to its real size on your phone!'}</p></div><div id="who"></div>`;
        update(st); return true;
      }
      const ids = Object.keys(c.guesses).filter(P), rows = ids.map(P).sort((a, b) => (c.pts[b.pid] || 0) - (c.pts[a.pid] || 0)), top = c.kind === 'double' ? 400 : 200;
      const list = `<div class="wpts">${rows.map(p => row(p, many ? `${c.guesses[p.pid]}×` : fmtM(c.guesses[p.pid] * c.ref.m), c.pts[p.pid], c.pts[p.pid] >= top)).join('')}</div>`;
      if(many){
        const n = c.ratio, nice = n < 10 ? n.toFixed(1) : Math.round(n);
        st.innerHTML = `${head('')}<div class="srev"><div class="scene2 real sticker"><div class="lwrap">${Shapes.line(c.tgt, c.ref, n)}</div><div class="lcap"><b class="slb">${esc(c.tgt.name)} · ${fmtM(c.m)} ${esc(c.tgt.dim)}</b><span class="bign" id="bign">0</span><b class="slb">${refLbl}</b></div></div><div class="wside">${list}</div></div>`;
        const el = $('#bign'), a = performance.now() + 900, T = 2600, step = t => { if(!el.isConnected) return; const k = Math.max(0, Math.min(1, (t - a) / T)); el.textContent = '× ' + (k >= 1 ? nice : Math.floor(n * k)); if(k < 1) requestAnimationFrame(step); else { el.classList.add('done'); FX.at(el, 'burst', { n:26 }); } }; requestAnimationFrame(step);
        rows.forEach((p, k) => later(3900 + k * 140, () => x.show(p.pid))); if(rows.some(p => c.pts[p.pid] >= 200)) later(4200, () => FX.cannons(50)); return true;
      }
      const T = c.tgt, Q = c.ref, W = VW * .5, H = VH * .37, gap = VW * .04, k = Math.min(H / Math.max(T.h, Q.h), (W - gap) / (T.w + Q.w)), tiny = s => Math.max(s.w, s.h) * k < 16;
      const lo = c.lo, hi = c.hi, pos = v => ((Math.log10(v) - lo) / (hi - lo) * 100).toFixed(2) + '%', ticks = [];
      for(let e = Math.floor(lo + Math.log10(Q.m)) - 1; e <= hi + Math.log10(Q.m) + 1; e++) [1, 2, 5].forEach(d => { const v = d * 10 ** e / Q.m, q = Math.log10(v); if(q > lo + .04 && q < hi - .04) ticks.push(`<span style="left:${pos(v)}">${fmtM(d * 10 ** e)}</span>`); });
      const bar = [1, 2, 5].flatMap(d => [-9, -8, -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(e => d * 10 ** e)).filter(m => m * k < VW * .13).sort((a, b) => b - a)[0];
      st.innerHTML = `${head('')}<div class="srev"><div class="scene2 real sticker"><div class="gridp" style="--g:${(bar * k).toFixed(1)}px"></div><div class="truew" style="gap:${gap}px"><div class="so"><div class="sbox2">${tiny(Q) ? '<em class="tinyt">So tiny!</em>' : ''}${Shapes.svg(Q.id, k, 'c1')}</div></div><div class="so"><div class="sbox2 grow2">${tiny(T) ? '<em class="tinyt">So tiny!</em>' : ''}${Shapes.svg(T.id, k, 'c2')}</div></div></div>
          <div class="lcap"><b class="slb">${refLbl}</b><b class="slb truth">${esc(T.name)} · <span>${fmtM(c.m)}</span> ${esc(T.dim)}</b></div><div class="sbar" style="width:${(bar * k).toFixed(1)}px"><i></i><small>${fmtM(bar)}</small></div></div><div class="wside">${list}</div></div>
        <div class="ruler sticker"><div class="rulb">${ticks.join('')}${ids.map((pid, i) => `<div class="rpin" style="left:${pos(c.guesses[pid])};animation-delay:${2.5 + i * .2}s">${av(P(pid))}</div>`).join('')}<div class="rtrue" style="left:${pos(c.ratio)}"><b>REAL</b></div></div></div>`;
      later(500, () => { const g = st.querySelector('.grow2'); g && g.classList.add('on'); }); later(1700, () => { const g = st.querySelector('.grow2 svg'); FX.at(g, 'ring', '#fffaf0', 18); st.querySelector('.lcap .truth').classList.add('on'); window.Stage && Stage.punch(); });
      later(3000 + ids.length * 200, () => { const t = st.querySelector('.rtrue'); if(t){ t.classList.add('on'); FX.at(t, 'burst', { n:18, colors:['#19c37d', '#fffaf0', '#ffd23f'] }); } }); rows.forEach((p, i) => later(3400 + ids.length * 200 + i * 130, () => x.show(p.pid)));
      if(rows.some(p => c.pts[p.pid] >= 200)) later(3800 + ids.length * 200, () => FX.cannons(50)); return true;
    }
    if(ph.startsWith('price_')){
      const c = S.price, r = ph === 'price_r', cart = c.kind === 'cart';
      const card = i => `<div class="prod sticker"><div class="pshelf"><i></i><span class="pemo">${emo7(i.e)}</span></div><b>${esc(i.name)}</b><small>${esc(i.detail)}</small>${r && cart ? `<em class="ptagm">${fmt$(i.p)}</em>` : ''}</div>`;
      const box = `<div class="pwrap3 ${cart ? 'cart' : ''}">${c.items.map(card).join(cart ? '<span class="pplus">+</span>' : '')}<div class="tag3 ${r ? 'rev' : ''}"><i></i>${r ? odo(fmt$(c.price)) : '<b>$???</b>'}</div></div>`;
      if(!r){ st.innerHTML = `${head('')}${kindBanner('price', c.kind)}<div class="pgame ${cart ? 'col' : ''}">${box}<div class="pside"><h2 class="shout q">${cart ? 'What\'s the TOTAL for all three?' : 'What does it cost?'}</h2><div class="qrow">${timerHtml()}<p class="sub">Canadian dollars. Type it on your phone!</p></div><div id="who"></div></div></div>`; update(st); return true; }
      const rows = Object.keys(c.guesses).map(P).filter(Boolean).sort((a, b) => Math.abs(c.guesses[a.pid] - c.price) - Math.abs(c.guesses[b.pid] - c.price)), top = c.kind === 'double' ? 400 : 200, digits = fmt$(c.price).replace(/\D/g, '').length, tR = 1100 + digits * 280 + 500, src = [...new Set(c.items.map(i => i.src).filter(Boolean))];
      st.innerHTML = `${head('')}<div class="pgame">${box}<div class="pside"><div class="plist2">${rows.map(p => { const v = c.guesses[p.pid], over = v > c.price, best = c.res.best.includes(p.pid); return row(p, fmt$(v) + (over ? ' · OVER' : ''), c.res.pts[p.pid], c.res.pts[p.pid] >= top, `${over ? 'over' : ''} ${best ? 'best' : ''}`, best ? '<em class="cw">CLOSEST WITHOUT GOING OVER</em>' : ''); }).join('')}</div>${src.length ? `<small class="est"><b>Source:</b> ${src.map(esc).join(' · ')}</small>` : ''}</div></div>`;
      later(tR - 300, () => { const t = st.querySelector('.tag3'); t && t.classList.add('done'); FX.at(t, 'burst', { n:30, colors:['#19c37d', '#ffd23f', '#fffaf0'] }); window.Stage && Stage.punch(); });
      rows.forEach((p, k) => later(tR + (rows.length - 1 - k) * 260, () => { x.show(p.pid); if(c.res.best.includes(p.pid)) FX.at(st.querySelector(`.wrow[data-pid="${p.pid}"]`), 'ring', '#ffd23f', 12); }));
      if(rows.some(p => c.res.pts[p.pid] >= 200)) later(tR + rows.length * 260 + 200, () => FX.cannons(50)); return true;
    }
    if(ph.startsWith('hilo_')){
      const h = S.hilo, r = ph === 'hilo_r', draw = c => c.shape && Shapes.get(c.shape) ? Shapes.fit(c.shape, innerWidth * .2, innerHeight * .24, 'c1') : `<span class="pemo">${emo7(c.e)}</span>`;
      if(h.cat === 'size' && !Shapes.get(h.a.shape)){ Shapes.load().then(() => { if(S.phase === ph) x.redo(); }); }
      const good = r && h.res.right === 'hi', others = S.players.filter(p => !p.late && !p.gone);
      st.innerHTML = `${head('')}<h2 class="shout q">${h.q[0]}</h2><div class="hl ${h.chain ? 'chain' : ''} ${r ? 'rev' : ''}"><div class="hcard sticker A"><div class="hpic">${draw(h.a)}</div><b>${esc(h.a.name)}</b><small>${esc(h.a.sub)}</small><div class="hval">${val(h.cat, h.a.v)}</div></div>
          <div class="hmid"><span class="vsx">${r ? `<img src="icons/hilo.webp" alt="">` : 'OR'}</span></div>
          <div class="hcard sticker B ${r ? (good ? 'up' : 'dn') : ''}"><div class="hpic">${draw(h.b)}</div><b>${esc(h.b.name)}</b><small>${esc(h.b.sub)}</small><div class="hval ${r ? '' : 'q'}">${r ? `<span class="hv2">${val(h.cat, h.b.v)}</span>` : '? ? ?'}</div>${r ? `<div class="hstamp ${good ? 'up' : 'dn'}">${good ? h.q[1] : h.q[2]}!</div>` : ''}</div></div>
        <div class="hrow2">${r ? '' : timerHtml()}${r && h.cat === 'price' && h.a.src ? `<small class="est hsrc"><b>Sources:</b> ${[...new Set([h.a.src, h.b.src])].map(esc).join(' · ')}</small>` : ''}<div class="crew" id="crew">${others.map(p => { const out = r ? !h.alive.includes(p.pid) && !h.res.out.includes(p.pid) : !h.alive.includes(p.pid); return `<div class="cm ${out ? 'ghosty' : ''}" data-c="${p.pid}">${av(p, 'cmv', out ? 'sad' : 'ok')}<b>${esc(p.name)}</b><span class="lock"></span></div>`; }).join('')}</div></div>${r ? '<div id="hnote"></div>' : ''}`;
      if(!r){ update(st); return true; }
      later(900, () => { const b = st.querySelector('.hcard.B'); b.classList.add('flip'); FX.at(b, 'ring', good ? '#19c37d' : '#ff3b4e', 24); window.Stage && Stage.punch(); });
      later(2000, () => { others.forEach(p => { const el = st.querySelector(`[data-c="${p.pid}"]`); if(!el) return; const ok = h.res.ok.includes(p.pid); el.classList.add(h.res.out.includes(p.pid) ? 'drop' : ok ? 'yay' : 'nope'); if(ok && h.res.pts[p.pid]) { const q = el.getBoundingClientRect(); FX.text(q.left + q.width / 2, q.top - 10, '+' + h.res.pts[p.pid], { size:2.4 }); } if(h.res.back.includes(p.pid)) el.classList.add('back'); }); });
      const L = h.res.last && P(h.res.last), n = $('#hnote'); later(3300, () => { if(!n.isConnected) return; n.innerHTML = L ? `<div class="callx">${av(L, '', 'happy')} LAST ONE STANDING: ${esc(L.name)}! <b>+150</b> Everyone's back in!</div>` : h.res.note === 'saved' ? '<div class="callx">Everybody missed, so everybody\'s SAVED!</div>' : h.res.back.length ? `<div class="callx">${h.res.back.map(p => av(P(p), '', 'happy')).join('')} Back from the dead!</div>` : ''; if(L) FX.cannons(70); });
      return true;
    }
    if(ph.startsWith('rush_')){
      const u = S.rush, m = MINI[u.mini], pl = S.players.filter(p => !p.late && !p.gone);
      if(ph === 'rush_i'){ st.innerHTML = `${head('')}${u.kind === 'double' ? '<div class="twist">FINAL ROUND: DOUBLE POINTS</div>' : ''}<div class="rushi" style="--c:${m[2]}"><small>GET READY FOR</small><h1>${m[0]}</h1><p>${m[1]}${u.mini === 'stop' ? ` Target: <b>${u.cfg.target.toFixed(1)} seconds</b>` : ''}</p><div class="rcd" id="rcd"></div></div>`; [3, 2, 1].forEach((n, i) => later(2300 + i * 950, () => { const e = $('#rcd'); if(e){ e.innerHTML = `<span>${n}</span>`; FX.speed('rgba(255,255,255,.28)', 0, 0, .5); } })); return true; }
      if(ph === 'rush_p'){
        const race = ['tap', 'odd', 'stroop'].includes(u.mini);
        const body = race ? `<div class="lanes">${pl.map(p => `<div class="lane" data-l="${p.pid}" style="--c:${p.color}"><i></i><span class="runner">${av(p, '', 'happy')}<em>0</em></span><b>${esc(p.name)}</b></div>`).join('')}<div class="finish"></div></div>`
          : u.mini === 'stop' ? `<div class="bigclock" id="bclk">0.00</div><p class="sub big">Stop at <b>${u.cfg.target.toFixed(1)}</b> seconds!</p>`
          : u.mini === 'light' ? `<div class="lamp" id="lamp"><i></i><i></i><i></i></div><p class="sub big" id="lampt">Wait for it…</p>`
          : u.mini === 'crowd' ? `<div class="crowd sticker" id="crowd"></div><p class="sub big" id="crt">Count them, quick!</p>` : `<div class="pads demo">${[0, 1, 2, 3].map(i => `<i class="pad p${i}"></i>`).join('')}</div><p class="sub big">Follow the lights on your phone!</p>`;
        st.innerHTML = `<div class="rhead"><b style="--c:${m[2]}">${m[0]}</b>${timerHtml()}</div>${body}<div id="who"></div>`; if(!race) update(st);
        const start = t0(), alive = () => S.phase === 'rush_p' && st.querySelector('.rhead');
        if(race){ const bots = u.bots || {}, tick = () => { if(!alive()) return; const k = Math.min(1, (Date.now() - start) / (u.secs * 1000)); Object.entries(bots).forEach(([p, v]) => live(p, Math.floor(v * Math.max(0, k)))); setTimeout(tick, 220); }; tick(); }
        if(u.mini === 'stop'){ const e = $('#bclk'), f = () => { if(!alive()) return; const s = (Date.now() - start) / 1000; if(s < 2) e.textContent = Math.max(0, s).toFixed(2); else { e.textContent = '?.??'; e.classList.add('dark'); } requestAnimationFrame(f); }; f(); }
        if(u.mini === 'light'){ const L = $('#lamp').children, f = () => { if(!alive()) return; const s = (Date.now() - start) / 1000, go = s >= u.cfg.delay; L[0].className = go ? '' : 'on r'; L[2].className = go ? 'on g' : ''; if(go){ $('#lampt').textContent = 'GO!'; FX.speed('rgba(255,255,255,.4)'); return; } requestAnimationFrame(f); }; f(); }
        if(u.mini === 'crowd'){ const q = rnd(u.cfg.seed), box = $('#crowd'), cols = 13, rowsN = 8, cells = Array.from({ length:cols * rowsN }, (_, i) => i).map(i => [q(), i]).sort((a, b) => a[0] - b[0]).slice(0, u.cfg.n); box.innerHTML = cells.map(([, i]) => `<span style="left:${((i % cols + .5 + (q() - .5) * .45) / cols * 100).toFixed(1)}%;top:${((Math.floor(i / cols) + .5 + (q() - .5) * .4) / rowsN * 100).toFixed(1)}%;--r:${((q() - .5) * 60).toFixed(0)}deg">${u.cfg.e}</span>`).join(''); const hide = 4200 - (Date.now() - start); if(hide <= 0) box.classList.add('gone'); else later(hide, () => { box.classList.add('gone'); $('#crt').textContent = 'How many were there?'; }); }
        return true;
      }
      const res = u.res, list = res.order.map(P).filter(Boolean), low = Math.max(1, ...list.map(p => u.mini === 'crowd' ? Math.abs(res.vals[p.pid] - u.cfg.n) : Math.min(res.vals[p.pid], u.mini === 'light' ? 1200 : 1e9)));
      st.innerHTML = `${head('')}<h2 class="shout q">${m[0]}${u.mini === 'crowd' ? `: there were ${u.cfg.n}!` : ''}</h2><div class="plist2 rushres">${list.map((p, i) => row(p, rushVal(u.mini, res.vals[p.pid]), res.pts[p.pid], i === 0 && res.pts[p.pid] > 0)).join('') || '<p class="sub">Nobody played!</p>'}</div>`;
      list.forEach((p, k) => later(500 + (list.length - 1 - k) * 330, () => { x.show(p.pid); if(!k && res.pts[p.pid]){ FX.at(st.querySelector(`.wrow[data-pid="${p.pid}"]`), 'burst', { n:30 }); FX.cannons(40); } })); return true;
    }
    if(ph.startsWith('sketch_')){
      const k = S.sketch, A = P(k.art);
      if(ph === 'sketch_d'){ st.innerHTML = `${head('Draw your secret prompt!')}<div class="easel"><img src="icons/sketch.webp" alt=""></div><p class="sub">Everyone has a different one. Don't write words on it. No peeking!</p>${timerHtml()}<div id="who"></div>`; update(st); return true; }
      const frame = `<div class="frame"><canvas id="artc" width="900" height="900"></canvas><div class="plaque">${av(A)}<b>by ${esc(A ? A.name : '')}</b></div></div>`;
      if(ph === 'sketch_w'){ st.innerHTML = `${head('')}<div class="gal">${frame}<div class="pside"><h2 class="shout q">What is this masterpiece called?</h2><p class="sub">Write a fake title that sounds real. Fool everyone!</p>${timerHtml()}<div id="who"></div></div></div>`; replay($('#artc'), k.art, 3800); update(st); return true; }
      if(ph === 'sketch_v'){ st.innerHTML = `${head('')}<div class="gal">${frame}<div class="pside"><h2 class="shout q">Which title is REAL?</h2><div class="topts">${k.opts.map((o, i) => `<div class="fopt" style="animation-delay:${i * .1}s">${esc(o.text)}</div>`).join('')}</div>${timerHtml()}<div id="who"></div></div></div>`; replay($('#artc'), k.art); update(st); return true; }
      st.innerHTML = `${head('')}<div class="gal">${frame}<div class="pside" id="sstage"></div></div>`; replay($('#artc'), k.art); const box = $('#sstage');
      k.reveal.forEach((i, n) => later(400 + n * 2800, () => { const o = k.opts.find(q => q.i === i), T = o.truth; if(!box.isConnected) return;
        box.innerHTML = `<div class="fbig ${T ? 'truth' : ''}"><p>${esc(o.text)}</p><div class="fpick">${o.pickers.map((pid, j) => `<span style="animation-delay:${.3 + j * .12}s">${av(P(pid), '', T ? 'happy' : 'sad')}</span>`).join('') || '<em>Nobody got it!</em>'}</div><div class="stamp" style="animation-delay:1.1s">${T ? `THE REAL TITLE! <small>+200 each · artist +${75 * o.pickers.length}</small>` : `FAKE by ${o.authors.map(a => esc((P(a) || {}).name || '?')).join(' & ') || 'SCODE'} <small>+${100 * o.pickers.length}</small>`}</div></div>`;
        later(1150, () => { if(T){ FX.at(box, 'burst', { n:40 }); FX.cannons(50); } else FX.at(box, 'splat', '#16131f', 9); }); }));
      return true;
    }
    return false;
  }
  /* live race numbers from the phones */
  function live(pid, v){ const l = document.querySelector(`.lane[data-l="${pid}"]`); if(!l) return; l.dataset.v = v; const all = [...document.querySelectorAll('.lane')], base = S.rush && S.rush.mini === 'tap' ? 45 : 12, top = Math.max(base, ...all.map(e => +e.dataset.v || 0)); all.forEach(e => e.style.setProperty('--p', ((+e.dataset.v || 0) / top).toFixed(3))); const em = l.querySelector('em'); if(em.textContent !== String(v)){ em.textContent = v; } }
  function who(ph){ return ph === 'scale_q' ? S.scale.done : ph === 'geo_q' ? S.geo.done : ph === 'geo_v' ? S.geo.voted : ph === 'price_q' ? S.price.done : ph === 'rush_p' ? S.rush.done : ph === 'sketch_d' ? S.sketch.ready : ph === 'sketch_w' ? S.sketch.done.concat(S.sketch.art) : ph === 'sketch_v' ? S.sketch.voted.concat(S.sketch.art) : null; }

  /* ================================================================== PHONE */
  const buzz = n => { try{ navigator.vibrate && navigator.vibrate(n); }catch(e){} };
  function keypad(pb, o){                                  // o: {val, dec, pre, unit, max, onchange}
    let v = o.val || ''; const disp = pb.querySelector('.kdisp'), pad = pb.querySelector('.keypad');
    pad.innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', o.dec ? '.' : '', '0', 'del'].map(k => k ? `<button type="button" data-k="${k}">${k === 'del' ? '<svg viewBox="0 0 32 24"><path d="M10 3h18v18H10L2 12z M15 8l8 8M23 8l-8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>' : k}</button>` : '<span></span>').join('');
    const show = () => { const [a, b] = v.split('.'); disp.innerHTML = `<small>${o.unit || ''}</small><b>${o.pre || ''}${v ? Number(a || 0).toLocaleString('en-CA') + (v.includes('.') ? '.' + b : '') : '<i>0</i>'}</b>`; o.onchange(v); };
    pad.querySelectorAll('[data-k]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); const k = b.dataset.k; b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 110); buzz(6);
      if(k === 'del') v = v.slice(0, -1); else if(k === '.'){ if(!v.includes('.')) v = (v || '0') + '.'; } else if(v.replace('.', '').length < (o.max || 9) && !(v.includes('.') && v.split('.')[1].length >= 2)) v = (v === '0' ? '' : v) + k; show(); }));
    show();
  }
  /* a tape measure you flick sideways: the value sits under the pointer */
  function tape(cv, o){
    let v = o.v, vel = 0, drag = null, raf = 0; const g = cv.getContext('2d'), d = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight, D = 330; cv.width = W * d; cv.height = H * d;
    const bare = () => { g.fillStyle = '#ffd23f'; g.fillRect(0, 0, W, H); g.fillStyle = '#ffe27a'; g.fillRect(0, 0, W, H * .16); g.fillStyle = '#16131f'; for(let i = Math.floor((v - W / D) * 40); i <= (v + W / D) * 40; i++){ const x = W / 2 + (v - i / 40) * D; g.fillRect(x - 1, 0, 2, i % 4 ? H * .2 : H * .36); } g.font = '800 14px Rubik, system-ui'; g.textAlign = 'left'; g.fillText('◀ smaller', 14, H * .76); g.textAlign = 'right'; g.fillText('bigger ▶', W - 14, H * .76); };   // no numbers: nothing to read off
    const draw = () => { g.setTransform(d, 0, 0, d, 0, 0); if(o.plain) return bare(); g.fillStyle = '#ffd23f'; g.fillRect(0, 0, W, H); g.fillStyle = '#ffe27a'; g.fillRect(0, 0, W, H * .16); g.textAlign = 'center';
      const L = v + o.off; for(let e = Math.floor(L - 1.2); e <= L + 1.2; e++) for(let n = 10; n < 100; n += (n < 20 ? 1 : n < 50 ? 2 : 5)){ const x = W / 2 + (e + Math.log10(n / 10) - L) * D; if(x < -40 || x > W + 40) continue; const big = [10, 20, 50].includes(n), half = n % 10 === 0 || n === 15; g.fillStyle = '#16131f'; g.fillRect(x - (big ? 1.7 : 1), 0, big ? 3.4 : 2, big ? H * .42 : half ? H * .32 : H * .2); if(big || n === 30){ g.font = `800 ${n === 30 ? 11 : 14}px Rubik, system-ui`; g.fillText(fmtM(n / 10 * 10 ** e), x, H * .74); } } };
    const set = n => { const b = Math.max(o.lo, Math.min(o.hi, n)); if(b !== n) vel = 0; if(Math.round(b * 30) !== Math.round(v * 30)) buzz(3); v = b; draw(); o.on(v); };
    const spin = () => { if(Math.abs(vel) < .0004 || !cv.isConnected) return; set(v + vel); vel *= .93; raf = requestAnimationFrame(spin); };
    const hook = el => { el.addEventListener('pointerdown', e => { cancelAnimationFrame(raf); vel = 0; drag = { x:e.clientX }; el.setPointerCapture(e.pointerId); }); el.addEventListener('pointermove', e => { if(!drag) return; const dx = (el === cv ? (o.plain ? e.clientX - drag.x : drag.x - e.clientX) : (e.clientX - drag.x) * .8) / D; drag.x = e.clientX; vel = dx * .8 + vel * .2; set(v + dx); }); ['pointerup', 'pointercancel'].forEach(t => el.addEventListener(t, () => { drag = null; spin(); })); };
    hook(cv); if(o.scene) hook(o.scene); draw(); o.on(v); return { nudge(n){ vel = 0; set(v + n); }, stop(){ vel = 0; cancelAnimationFrame(raf); drag = null; } };
  }
  function phone(pb, x){
    const ph = S.phase, y = S.you || {}, { look, tap, mem } = x;
    if(ph === 'scale_q'){
      const c = S.scale; if(!Shapes.get(c.tgt.id)){ pb.innerHTML = look('Loading…', ''); Shapes.load().then(() => x.redo()); return true; }
      if(c.kind === 'many'){
        pb.innerHTML = `${kindBanner('scale', c.kind)}<div class="mq"><div>${Shapes.fit(c.ref.id, 90, 70, 'c1')}<small>${esc(c.ref.name)}<br>${fmtM(c.ref.m)} ${esc(c.ref.dim)}</small></div><b>× ?</b><div>${Shapes.fit(c.tgt.id, 90, 70, 'c2')}<small>${esc(c.tgt.name)}<br>end to end</small></div></div><div class="kdisp"></div><div class="keypad"></div><button class="btn big lock" id="go"></button>`;
        keypad(pb, { val:y.guess != null ? String(y.guess) : mem.many || '', unit:'HOW MANY?', max:4, onchange:v => { mem.many = v; $('#go').textContent = y.guess != null && String(y.guess) === v ? '✓ Locked in' : 'Lock it in'; $('#go').disabled = !+v; } }); $('#go').onclick = () => { Net.send({ t:'scale', v:+mem.many }); tap(); }; return true;
      }
      const T = Shapes.get(c.tgt.id), Q = Shapes.get(c.ref.id); let lv = y.guess != null ? Math.log10(y.guess) : mem.sv != null ? mem.sv : (c.lo + c.hi) / 2;
      pb.innerHTML = `${kindBanner('scale', c.kind)}<p class="qsmall">Make the <u>${esc(c.tgt.name)}</u> its real size</p><div class="pscene2" id="psc"><div id="pin"></div><small class="pl">${esc(c.ref.name)}: ${fmtM(c.ref.m)} ${esc(c.ref.dim)}</small></div>
        <div class="rd"><button id="mn" aria-label="Smaller">−</button><div id="rd"></div><button id="pl" aria-label="Bigger">+</button></div><div class="tapew"><canvas id="tape"></canvas><i></i></div><button class="btn big lock" id="go"></button>`;
      const box = $('#psc'), pin = $('#pin'), GW = box.clientWidth - 34, GH = box.clientHeight - 44; pin.innerHTML = `<div id="a1">${Shapes.svg(Q.id, 1, 'c1')}</div><div id="a2">${Shapes.svg(T.id, 1, 'c2')}</div>`; const s1 = pin.querySelector('#a1 svg'), s2 = pin.querySelector('#a2 svg');
      const on = n => { lv = mem.sv = n; const f = 10 ** n * Q.m / T.m, tw = T.w * f, th = T.h * f, k = Math.min(GH / Math.max(th, Q.h), (GW - 14) / (tw + Q.w)); s1.style.width = Math.max(2, Q.w * k) + 'px'; s1.style.height = Math.max(2, Q.h * k) + 'px'; s2.style.width = Math.max(2, tw * k) + 'px'; s2.style.height = Math.max(2, th * k) + 'px';
        const r = 10 ** n; $('#rd').innerHTML = `<b>${fmtM(r * Q.m)}</b><small>${esc(c.tgt.dim)}</small>`; const same = y.guess != null && Math.abs(Math.log10(y.guess) - n) < .002; $('#go').textContent = same ? '✓ Locked in' : 'Lock it in'; };
      const tp = tape($('#tape'), { v:lv, lo:c.lo, hi:c.hi, off:Math.log10(Q.m), scene:box, on }); $('#mn').onclick = () => tp.nudge(-.02); $('#pl').onclick = () => tp.nudge(.02);
      $('#go').onclick = () => { tp.stop(); Net.send({ t:'scale', v:10 ** lv }); tap(); }; return true;
    }
    if(ph === 'price_q'){
      const c = S.price; pb.innerHTML = `${kindBanner('price', c.kind)}<div class="pitems ${c.items.length > 1 ? 'three' : ''}">${c.items.map(i => `<div><span>${i.e}</span><b>${esc(i.name)}</b>${c.items.length > 1 ? '' : `<small>${esc(i.detail)}</small>`}</div>`).join('')}</div><div class="kdisp"></div><div class="keypad"></div><button class="btn big lock" id="go"></button>`;
      keypad(pb, { val:y.guess != null ? String(y.guess) : mem.pv || '', dec:true, pre:'$', unit:c.kind === 'cart' ? 'TOTAL CAD' : 'CAD', onchange:v => { mem.pv = v; $('#go').textContent = y.guess != null && y.guess === +v ? '✓ Locked in' : 'Lock in my price'; $('#go').disabled = !(parseFloat(v) >= 0); } }); $('#go').onclick = () => { Net.send({ t:'price', v:parseFloat(mem.pv) }); tap(); }; return true;
    }
    if(ph === 'hilo_q'){
      const h = S.hilo; pb.innerHTML = `<div class="hst ${y.alive ? 'in' : 'out'}">${y.alive ? 'You\'re still IN' : y.ghost ? 'Ghost: one more right and you\'re back!' : 'Ghost: get 2 in a row to come back'}</div><p class="qbig2">Is <u>${esc(h.b.name)}</u></p>
        <button class="hbtn up ${y.pick === 'hi' ? 'sel' : ''}" data-p="hi"><svg viewBox="0 0 40 40"><path d="M20 4L37 24H27V36H13V24H3Z"/></svg><b>${h.q[1]}</b></button><button class="hbtn dn ${y.pick === 'lo' ? 'sel' : ''}" data-p="lo"><svg viewBox="0 0 40 40"><path d="M20 36L3 16H13V4H27V16H37Z"/></svg><b>${h.q[2]}</b></button><p class="qbig2 sm">than <u>${esc(h.a.name)}</u> (${val(h.cat, h.a.v)})?</p>`;
      pb.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { Net.send({ t:'pick', v:b.dataset.p }); pb.querySelectorAll('[data-p]').forEach(q => q.classList.toggle('sel', q === b)); FX.at(b, 'ring', '#fffaf0', 14); tap(); }); return true;
    }
    if(ph === 'rush_i'){ const u = S.rush, m = MINI[u.mini]; pb.innerHTML = `<div class="rmi" style="--c:${m[2]}"><small>GET READY</small><h2>${m[0]}</h2><p>${m[1]}</p>${u.mini === 'stop' ? `<b>${u.cfg.target.toFixed(1)} s</b>` : ''}</div>`; return true; }
    if(ph === 'rush_p'){ if(y.done){ pb.innerHTML = look('Done!', 'Look at the TV'); return true; } mini(pb, x); return true; }
    if(ph === 'sketch_d'){ if(!y.prompt){ pb.innerHTML = look('Everyone\'s drawing', 'You\'ll guess next!'); return true; } if(y.ready){ pb.innerHTML = look('Beautiful!', 'Waiting for the other artists…'); return true; } easel(pb, x, y.prompt); return true; }
    if(ph === 'sketch_w' || ph === 'sketch_v'){
      if(y.artist){ pb.innerHTML = look('That\'s YOUR art!', ph === 'sketch_w' ? 'Everyone\'s making up fake titles. Keep a straight face!' : 'You get +75 for everyone who picks the real title.'); return true; }
      const mk = `<div class="mart"><canvas id="mc" width="360" height="360"></canvas></div>`;
      if(ph === 'sketch_w'){
        if(y.title){ pb.innerHTML = `${mk}<div class="mine"><small>YOUR FAKE TITLE</small><b>${esc(y.title)}</b></div>`; replay($('#mc'), S.sketch.art); return true; }
        pb.innerHTML = `${mk}<p class="qsmall">Make up a title that sounds real</p><form id="tf" class="stack"><input id="ti" maxlength="50" autocomplete="off" placeholder="A fake title…" value="${esc(mem.ti || '')}"><button class="btn big lock">Send it</button></form>`; replay($('#mc'), S.sketch.art, 2500); const ti = $('#ti'); ti.oninput = () => mem.ti = ti.value; $('#tf').onsubmit = e => { e.preventDefault(); const v = ti.value.trim(); if(v){ ti.blur(); Net.send({ t:'title', text:v }); tap(); } }; return true;
      }
      pb.innerHTML = `<p class="qsmall">Which title is REAL?</p><div class="vlist">${S.sketch.opts.map(o => { const m = (y.mine || []).includes(o.i); return `<button data-i="${o.i}" class="${y.voted === o.i ? 'sel' : ''}" ${m ? 'disabled' : ''}><b>${esc(o.text)}</b>${m ? '<small>yours</small>' : ''}</button>`; }).join('')}</div>`; pb.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { Net.send({ t:'vote', i:+b.dataset.i }); tap(); }); return true;
    }
    return false;
  }
  /* ---- the drawing easel ---- */
  function easel(pb, x, prompt){
    const m = x.mem; if(m.skFor !== prompt){ m.skFor = prompt; m.sk = []; } let col = m.skc || 0, w = m.skw || 14, cur = null, save = 0;
    pb.innerHTML = `<div class="dprompt"><small>DRAW THIS</small><b>${esc(prompt)}</b></div><div class="canv"><canvas id="dc" width="900" height="900"></canvas></div>
      <div class="pens">${PEN.map((c, i) => `<button data-c="${i}" style="--c:${c}"></button>`).join('')}<button data-c="15" class="era" aria-label="Eraser"><svg viewBox="0 0 24 24"><path d="M8 20h13M4 15l9-10 7 6-8 9H8z" fill="#ff9ec7" stroke="#16131f" stroke-width="2.4" stroke-linejoin="round"/></svg></button></div>
      <div class="dtools">${[6, 14, 34].map(n => `<button data-w="${n}"><i style="width:${6 + n * .55}px;height:${6 + n * .55}px"></i></button>`).join('')}<button id="un">Undo</button><button id="cl">Clear</button><button class="btn lock" id="go">Done</button></div>`;
    const cv = $('#dc'), g = cv.getContext('2d'), mark = () => { pb.querySelectorAll('[data-c]').forEach(b => b.classList.toggle('sel', +b.dataset.c === col)); pb.querySelectorAll('[data-w]').forEach(b => b.classList.toggle('sel', +b.dataset.w === w)); }, send = done => { clearTimeout(save); Net.send({ t:'draw', s:m.sk, done:done ? 1 : 0 }); }, later = () => { clearTimeout(save); save = setTimeout(() => { if(S && S.phase === 'sketch_d') send(); }, 700); };
    paint(cv, m.sk); mark(); pb.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { col = m.skc = +b.dataset.c; mark(); buzz(6); }); pb.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { w = m.skw = +b.dataset.w; mark(); buzz(6); });
    const at = e => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 1000), Math.round((e.clientY - r.top) / r.height * 1000)]; };
    cv.addEventListener('pointerdown', e => { if(cur) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); cur = [col, col === 15 ? w * 2 : w, at(e)]; cur.id = e.pointerId; m.sk.push(cur); paint(cv, m.sk); });
    cv.addEventListener('pointermove', e => { if(!cur || e.pointerId !== cur.id) return; const p = cur[2], evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; for(const q of evs.length ? evs : [e]){ const [a, b] = at(q), n = p.length; if(Math.hypot(a - p[n - 2], b - p[n - 1]) < 5 || n > 2800) continue; p.push(a, b); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = cur[0] === 15 ? '#fff' : PEN[cur[0]]; g.lineWidth = cur[1] * .9; g.beginPath(); g.moveTo(p[n - 2] * .9, p[n - 1] * .9); g.lineTo(a * .9, b * .9); g.stroke(); } });
    ['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, e => { if(!cur || e.pointerId !== cur.id) return; delete cur.id; cur = null; later(); }));
    $('#un').onclick = () => { m.sk.pop(); paint(cv, m.sk); later(); buzz(8); }; $('#cl').onclick = () => { m.sk = []; paint(cv, m.sk); later(); buzz(8); }; $('#go').onclick = () => { if(!m.sk.length) return toast('Draw something first!'); send(true); x.tap(); };
  }
  /* ---- Reaction Rush mini-games ---- */
  function mini(pb, x){
    const u = S.rush, k = u.mini, start = t0(), end = start + u.secs * 1000, m = MINI[k]; if(x.mem.mini === S.round && pb.querySelector('.mg')) return; x.mem.mini = S.round;
    let sent = false, n = 0, lastLive = 0, lt = 0; const send = v => { if(sent) return; sent = true; Net.send({ t:'rush', v }); buzz(25); }, on = () => S && S.phase === 'rush_p' && !sent && pb.querySelector('.mg'), livev = () => { const w = 180 - (Date.now() - lastLive), fire = () => { lt = 0; lastLive = Date.now(); if(on()) Net.send({ t:'rl', v:n }); }; if(w <= 0) fire(); else if(!lt) lt = setTimeout(fire, w); };
    const q = rnd(u.cfg.seed || 1), bump = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };
    const timed = () => { const f = () => { if(!on()) return; if(Date.now() >= end){ send(n); pb.innerHTML = x.look(n + '!', 'Look at the TV'); return; } setTimeout(f, 60); }; f(); };
    if(k === 'tap'){ pb.innerHTML = `<div class="mg"><div class="cnt" id="cnt">0</div><button class="tapbtn" id="tb"><span>TAP!</span></button></div>`; const b = $('#tb'); b.addEventListener('pointerdown', e => { e.preventDefault(); if(!on()) return; n++; $('#cnt').textContent = n; bump(b, 'hit'); if(n % 3 === 0) FX.burst(e.clientX, e.clientY, { n:4, power:.5, ring:false }); livev(n); }); timed(); return; }
    if(k === 'stop'){ pb.innerHTML = `<div class="mg"><small class="tg">TARGET ${u.cfg.target.toFixed(1)} s</small><div class="cnt clock" id="ck">0.00</div><button class="tapbtn blue" id="tb"><span>STOP</span></button></div>`; const e = $('#ck'), f = () => { if(!on()) return; const s = (Date.now() - start) / 1000; e.textContent = s < 2 ? Math.max(0, s).toFixed(2) : '?.??'; e.classList.toggle('dark', s >= 2); requestAnimationFrame(f); }; f(); $('#tb').addEventListener('pointerdown', ev => { ev.preventDefault(); const s = (Date.now() - start) / 1000; if(s < .6 || sent) return; send(Math.abs(s - u.cfg.target) * 1000); pb.innerHTML = x.look(s.toFixed(2) + ' s', `Target was ${u.cfg.target.toFixed(1)}`); }); return; }
    if(k === 'light'){ pb.innerHTML = `<button class="mg full red" id="lt"><span>WAIT…</span></button>`; const b = $('#lt'); let g = 0; const f = () => { if(!on()) return; if(Date.now() - start >= u.cfg.delay * 1000){ b.className = 'mg full green'; b.innerHTML = '<span>TAP!</span>'; g = performance.now(); return; } requestAnimationFrame(f); }; f(); b.addEventListener('pointerdown', e => { e.preventDefault(); if(sent) return; if(!g){ send(9999); pb.innerHTML = x.look('Too early!', 'Patience, cowboy.'); return; } const r = Math.max(60, Math.round(performance.now() - g)); send(r); FX.burst(e.clientX, e.clientY, { n:24 }); pb.innerHTML = x.look(r + ' ms', r < 260 ? 'Lightning fast!' : 'Look at the TV'); }); return; }
    if(k === 'memory'){
      pb.innerHTML = `<div class="mg"><div class="cnt sm" id="cnt">Watch…</div><div class="pads">${[0, 1, 2, 3].map(i => `<button class="pad p${i}" data-i="${i}"></button>`).join('')}</div></div>`; const seq = [], pads = [...pb.querySelectorAll('.pad')]; let pos = -1, best = 0; const lit = i => { pads[i].classList.add('lit'); setTimeout(() => pads[i] && pads[i].classList.remove('lit'), 230); };
      const over = () => { send(best); pb.innerHTML = x.look('Level ' + best, 'Look at the TV'); }, play = () => { if(!on()) return; pos = -1; $('#cnt').textContent = 'Watch…'; seq.push(Math.floor(q() * 4)); const gap = Math.max(260, 460 - seq.length * 20); seq.forEach((i, j) => setTimeout(() => on() && lit(i), 380 + j * gap)); setTimeout(() => { if(on()){ pos = 0; $('#cnt').textContent = 'Your turn!'; } }, 420 + seq.length * gap); };
      pads.forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); if(pos < 0 || !on()) return; const i = +b.dataset.i; lit(i); buzz(8); if(seq[pos] !== i) return over(); if(++pos === seq.length){ best = seq.length; $('#cnt').textContent = 'Level ' + best + '!'; pos = -1; setTimeout(play, 420); } })); play(); const f = () => { if(!on()) return; if(Date.now() >= end) return over(); setTimeout(f, 100); }; f(); return;
    }
    if(k === 'odd'){
      pb.innerHTML = `<div class="mg"><div class="cnt sm" id="cnt">0</div><div class="oddg" id="og"></div></div>`; const make = () => { const s = Math.min(5, 3 + Math.floor(n / 3)), hue = Math.floor(q() * 360), d = Math.max(7, 24 - n * 1.5), o = Math.floor(q() * s * s), up = q() < .5 ? 1 : -1, g = $('#og'); g.style.setProperty('--s', s); g.innerHTML = Array.from({ length:s * s }, (_, i) => `<button style="background:hsl(${hue} 78% ${i === o ? 54 + up * d : 54}%)" data-o="${i === o ? 1 : ''}"></button>`).join(''); g.querySelectorAll('button').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); if(!on()) return; if(b.dataset.o){ n++; FX.burst(e.clientX, e.clientY, { n:7, power:.55, ring:false }); $('#cnt').textContent = n; livev(n); make(); } else { n = Math.max(0, n - 1); $('#cnt').textContent = n; bump(g, 'shake'); buzz(40); } })); }; make(); timed(); return;
    }
    if(k === 'stroop'){
      const C = [['RED', '#ff3b4e'], ['BLUE', '#2459ff'], ['GREEN', '#19a866'], ['YELLOW', '#f5b800']]; pb.innerHTML = `<div class="mg"><div class="cnt sm" id="cnt">0</div><div class="word" id="wd"></div><div class="cols">${C.map((c, i) => `<button data-i="${i}" style="background:${c[1]}"></button>`).join('')}</div></div>`; let ink = 0; const make = () => { const w = Math.floor(q() * 4); ink = q() < .75 ? (w + 1 + Math.floor(q() * 3)) % 4 : w; const e = $('#wd'); e.textContent = C[w][0]; e.style.color = C[ink][1]; bump(e, 'pop'); }; make(); pb.querySelectorAll('.cols button').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); if(!on()) return; if(+b.dataset.i === ink){ n++; FX.burst(e.clientX, e.clientY, { n:6, power:.5, ring:false }); } else { n = Math.max(0, n - 1); bump($('#wd'), 'shake'); buzz(40); } $('#cnt').textContent = n; livev(n); make(); })); timed(); return;
    }
    if(k === 'crowd'){ pb.innerHTML = `<div class="mg"><p class="qsmall">How many <span class="pemo s">${u.cfg.e}</span> on the TV?</p><div class="kdisp"></div><div class="keypad"></div><button class="btn big lock" id="go">Lock it in</button></div>`; keypad(pb, { val:x.mem.cv || '', unit:'I SAW', max:3, onchange:v => { x.mem.cv = v; $('#go').disabled = !+v; } }); $('#go').onclick = () => { send(+x.mem.cv); pb.innerHTML = x.look(x.mem.cv, 'Look at the TV'); }; }
  }
  return { tv, phone, tape, live, who, replay, paint, easel, MINI, rushVal, val };
})();
