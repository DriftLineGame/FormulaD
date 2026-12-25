/* SCODE Party: Scale It 2.0. Every country in the world, at its true size and shape. No numbers, no clues, until the reveal. */
'use strict';
const Lands = shapeSet('countries.json?v=6.2');
const Conts = shapeSet('continents.json?v=6.2');
const REGION = { world:['The whole world', '#1f7ae0'], africa:['Africa', '#f59b14'], asia:['Asia', '#ef4056'], europe:['Europe', '#4353ff'], namerica:['North America', '#0fa896'], samerica:['South America', '#ec4899'], oceania:['Oceania', '#8a45e6'] };
const G5 = (() => {
  const pic = (k, w, h) => k === 'world' ? ic('geo') : Conts.fit(k, w, h, 'cont'), count = k => k === 'world' ? 197 : (Conts.get(k) || {}).n || '';
  const the = c => (c.the ? 'the ' : '') + esc(c.name), The = c => { const t = the(c); return t[0].toUpperCase() + t.slice(1); }, note = c => c.note ? `<small class="gnote">${esc(c.note)}</small>` : '';
  const tiny = c => c.note ? ` <em>(${esc(c.note)})</em>` : '';
  const km = a => `${a < 10 ? a : a.toLocaleString('en-CA')} km²`, off = (v, r) => { const q = v / r; return Math.abs(Math.log10(q)) < .009 ? 'Spot on' : q >= 2 ? `${q.toFixed(1)}× too big` : q > 1 ? `${Math.max(1, Math.round((q - 1) * 100))}% too big` : q > .5 ? `${Math.max(1, Math.round((1 - q) * 100))}% too small` : `${(1 / q).toFixed(1)}× too small`; };
  const ready = (c, redo) => { if(Lands.get(c.tgt.id)) return true; Lands.load().then(m => { if(m && S.phase.startsWith('geo_')) redo(); }); return false; };
  /* the group picks where in the world */
  function where(st, x, r){
    const c = S.geo, VW = innerWidth; if(!Conts.get('asia')){ Conts.load().then(m => { if(m && /^geo_v/.test(S.phase)) x.redo(); }); }
    st.innerHTML = `<div class="votescr where ${r ? 'done' : ''}"><h1 class="shout">${r ? (c.tie ? 'It\'s a tie! Drawing…' : esc(REGION[c.region][0]) + '!') : 'Where in the world?'}</h1><p class="sub">${r ? '&nbsp;' : 'Vote on your phone. Most votes wins!'}</p>
      <div class="wheres">${Object.entries(REGION).map(([k, [n, col]], i) => { const who = r ? Object.keys(c.votes).filter(p => c.votes[p] === k && P(p)) : []; return `<div class="wcard sticker w-${k} ${r ? (c.tie ? (c.tied.includes(k) ? 'tied' : 'lose') : k === c.region ? 'win' : 'lose') : ''}" data-k="${k}" style="--c:${col};--i:${i}"><div class="wpic">${pic(k, VW * .15, VW * .078)}</div><b>${n}</b><small>${count(k)} countries</small>${who.length ? `<div class="wwho">${who.map(p => av(P(p))).join('')}</div>` : ''}</div>`; }).join('')}</div>
      ${r ? '<div class="qrow"></div>' : `<div class="qrow">${x.timerHtml()}<div id="who"></div></div>`}</div>`;
    if(!r){ x.update(st); return true; }
    const win = () => { const w = st.querySelector(`[data-k="${c.region}"]`); st.querySelectorAll('.wcard').forEach(e => { e.classList.remove('hot', 'tied'); e.classList.add(e === w ? 'win' : 'lose'); }); w.classList.remove('lose'); st.querySelector('h1').textContent = REGION[c.region][0] + '!'; FX.at(w, 'burst', { n:36 }); window.Stage && Stage.punch(); };
    if(!c.tie) x.later(600, win); else { const T = c.tied, n = 11 - (11 % T.length) + T.indexOf(c.region) + (T.length > 5 ? 0 : T.length); let t = 500; for(let i = 0; i <= n; i++){ t += 70 + i * i * 1.1; x.later(t, () => st.querySelectorAll('.wcard').forEach(e => e.classList.toggle('hot', e.dataset.k === T[i % T.length]))); } x.later(t + 350, win); }
    return true;
  }
  function tv(st, x){
    const ph = S.phase; if(!ph.startsWith('geo_')) return false; const { head, later, timerHtml, update, row } = x, c = S.geo, VW = innerWidth, VH = innerHeight; if(ph === 'geo_v' || ph === 'geo_vr') return where(st, x, ph === 'geo_vr');
    if(!ready(c, x.redo)){ st.innerHTML = `${head('')}<div class="qcard">Unrolling the map…</div>`; return true; }
    if(ph === 'geo_q'){
      const f = id => Lands.fit(id, VW * .23, VH * .3, id === c.ref.id ? 'c1 land' : 'c2 land');
      st.innerHTML = `${head('')}${kindBanner('geo', c.kind)}<h2 class="shout q">How big is ${the(c.tgt)}<br>next to ${the(c.ref)}?</h2>
        <div class="scene2 sticker geoq"><div class="so"><div class="sbox">${f(c.ref.id)}</div><b class="slb">${esc(c.ref.name)}</b>${note(c.ref)}</div><div class="vsx">VS</div><div class="so"><div class="sbox myst2">${f(c.tgt.id)}<em>?</em></div><b class="slb">${esc(c.tgt.name)}</b>${note(c.tgt)}</div><small class="nts">Not to scale!</small></div>
        <div class="qrow">${timerHtml()}<p class="sub">Stretch it to its real size on your phone!</p></div><div id="who"></div>`;
      update(st); return true;
    }
    const T = Lands.get(c.tgt.id), Q = Lands.get(c.ref.id), W = VW * .52, H = VH * .4, gap = VW * .035, k = Math.min(H / Math.max(T.h, Q.h), (W - gap) / (T.w + Q.w)), ids = Object.keys(c.guesses).filter(P), rows = ids.map(P).sort((a, b) => (c.pts[b.pid] || 0) - (c.pts[a.pid] || 0)), top = c.kind === 'double' ? 400 : 200;
    const tw = T.w * k, th = T.h * k, qw = Q.w * k, qh = Q.h * k, x0 = (W - tw - qw - gap) / 2, big = T.m > Q.m ? c.tgt : c.ref, sml = big === c.tgt ? c.ref : c.tgt, n = Math.max(c.ta, c.ra) / Math.min(c.ta, c.ra), whole = !/island|atoll/.test(c.tgt.note + c.ref.note);
    const fact = !whole ? '' : n < 1.12 ? 'They\'re almost exactly the same size!' : n < 2 ? `${The(big)} ${/s$/.test(big.name) && big.the ? 'are' : 'is'} only ${Math.round((n - 1) * 100)}% bigger than ${the(sml)}` : `You could fit ${the(sml)} into ${the(big)} <b>${n < 10 ? n.toFixed(1) : Math.round(n)} times</b>`;
    const pos = v => Math.max(1.5, Math.min(98.5, 50 + Math.log10(v / c.ratio) / .45 * 50)).toFixed(2) + '%', tick = [[.4, ''], [.5, 'half the size'], [.6, ''], [.7, ''], [.8, ''], [.9, ''], [1.1, ''], [1.25, ''], [1.5, ''], [1.75, ''], [2, 'twice the size'], [2.5, '']];
    st.innerHTML = `${head('')}<div class="srev"><div class="scene2 real sticker geor"><div class="geosc" style="width:${W}px;height:${H}px"><div class="gl ref" style="--x:${x0.toFixed(1)}px;--y:${(H - qh).toFixed(1)}px;--mx:${((W - qw) / 2).toFixed(1)}px;--my:${((H - qh) / 2).toFixed(1)}px;z-index:${Q.m < T.m ? 2 : 1}">${Lands.svg(Q.id, k, 'c1 land')}</div><div class="gl tgt" style="--x:${(x0 + qw + gap).toFixed(1)}px;--y:${(H - th).toFixed(1)}px;--mx:${((W - tw) / 2).toFixed(1)}px;--my:${((H - th) / 2).toFixed(1)}px;z-index:${Q.m < T.m ? 1 : 2}">${Lands.svg(T.id, k, 'c2 land')}</div></div>
        <div class="lcap"><b class="slb k1"><i></i>${esc(c.ref.name)}${tiny(c.ref)} · ${km(c.ra)}</b><b class="slb k2 truth"><i></i>${esc(c.tgt.name)}${tiny(c.tgt)} · <span>${km(c.ta)}</span></b></div></div><div class="wside"><div class="wpts">${rows.map(p => row(p, off(c.guesses[p.pid], c.ratio), c.pts[p.pid], c.pts[p.pid] >= top)).join('')}</div></div></div>
      <p class="gfact">${fact}</p><div class="ruler sticker geo"><div class="rulb">${tick.map(([v, t]) => `<span class="${t ? 'lg' : ''}" style="left:${pos(v * c.ratio)}">${t}</span>`).join('')}${ids.map((pid, i) => `<div class="rpin" style="left:${pos(c.guesses[pid])};animation-delay:${2.5 + i * .2}s">${av(P(pid))}</div>`).join('')}<div class="rtrue" style="left:50%"><b>PERFECT</b></div></div></div><small class="gsrc">True to scale. Sizes: UN and CIA World Factbook. Maps: Natural Earth, © OpenStreetMap contributors.</small>`;
    const sc = st.querySelector('.geosc'); later(500, () => sc.classList.add('on')); later(1700, () => { FX.at(sc.querySelector('.tgt svg'), 'ring', '#fffaf0', 18); st.querySelector('.truth').classList.add('on'); window.Stage && Stage.punch(); });
    later(3000 + ids.length * 200, () => { const t = st.querySelector('.rtrue'); t.classList.add('on'); FX.at(t, 'burst', { n:18, colors:['#19c37d', '#fffaf0', '#ffd23f'] }); }); rows.forEach((p, i) => later(3400 + ids.length * 200 + i * 130, () => x.show(p.pid)));
    if(rows.some(p => c.pts[p.pid] >= 200)) later(3800 + ids.length * 200, () => FX.cannons(50)); later(5600 + ids.length * 200, () => { sc.classList.add('stack'); st.querySelector('.gfact').classList.add('on'); }); return true;
  }
  function phone(pb, x){
    if(S.phase === 'geo_vr'){ const c = S.geo, mine = c.votes[me]; pb.innerHTML = `<div class="lookcard gnext"><div class="wpic ph" style="--c:${REGION[c.region][1]}">${pic(c.region, 150, 110)}</div><b>${REGION[c.region][0]}!</b><span>${c.tie ? 'It was a tie, so it was drawn at random.' : mine === c.region ? 'Your pick won!' : 'The group has spoken.'}</span></div>`; return true; }
    if(S.phase === 'geo_v'){
      if(!Conts.get('asia')) Conts.load().then(m => { if(m && S.phase === 'geo_v') x.redo(); });
      const y = S.you || {}; pb.innerHTML = `<h2 class="center wtitle">Where in the world?</h2><div class="wlist">${Object.entries(REGION).map(([k, [n, col]]) => `<button data-r="${k}" class="w-${k} ${y.region === k ? 'sel' : ''}" style="--c:${col}"><span class="wpic">${pic(k, 92, 58)}</span><span><b>${n}</b><small>${count(k)} countries</small></span></button>`).join('')}</div>`;
      pb.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { pb.querySelectorAll('[data-r]').forEach(e => e.classList.toggle('sel', e === b)); Net.send({ t:'region', r:b.dataset.r }); x.tap(); }); return true;
    }
    if(S.phase !== 'geo_q') return false; const y = S.you || {}, { look, tap, mem } = x, c = S.geo; if(!ready(c, x.redo)){ pb.innerHTML = look('Unrolling the map…', ''); return true; }
    const T = Lands.get(c.tgt.id), Q = Lands.get(c.ref.id); let lv = y.guess != null ? Math.log10(y.guess) : mem.gv != null ? mem.gv : c.start;
    pb.innerHTML = `${kindBanner('geo', c.kind)}<p class="qsmall">Make <u>${the(c.tgt)}</u> its real size next to ${the(c.ref)}</p><div class="pscene2 geop" id="psc"><div id="pin"><div id="a1">${Lands.svg(Q.id, 1, 'c1 land')}</div><div id="a2">${Lands.svg(T.id, 1, 'c2 land')}</div></div><div class="gkey"><span class="k1"><i></i>${esc(c.ref.name)}${tiny(c.ref)}</span><span class="k2"><i></i>${esc(c.tgt.name)}${tiny(c.tgt)}</span></div></div>
      <div class="rd geo"><button id="mn" aria-label="Smaller">−</button><div>Pinch the map<br>or slide the bar</div><button id="pl" aria-label="Bigger">+</button></div><div class="tapew"><canvas id="tape"></canvas><i></i></div><button class="btn big lock" id="go"></button>`;
    const box = document.getElementById('psc'), go = document.getElementById('go'), s1 = box.querySelector('#a1 svg'), s2 = box.querySelector('#a2 svg'), GW = box.clientWidth - 34, GH = box.clientHeight - 58, set = (s, w, h) => { s.style.width = Math.max(1.5, w) + 'px'; s.style.height = Math.max(1.5, h) + 'px'; };
    const on = v => { lv = mem.gv = v; const f = 10 ** v * Q.m / T.m, tw = T.w * f, th = T.h * f, k = Math.min(GH / Math.max(th, Q.h), (GW - 18) / (tw + Q.w)); set(s1, Q.w * k, Q.h * k); set(s2, tw * k, th * k); go.textContent = y.guess != null && Math.abs(Math.log10(y.guess) - v) < .002 ? '✓ Locked in' : 'Lock it in'; };
    const tp = G3.tape(document.getElementById('tape'), { v:lv, lo:c.lo, hi:c.hi, off:0, plain:1, on }), pts = new Map(); let span = 0;
    /* one finger slides, two fingers pinch */
    const gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }, up = e => { pts.delete(e.pointerId); span = 0; };
    box.addEventListener('pointerdown', e => { box.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x:e.clientX, y:e.clientY }); tp.stop(); if(pts.size === 2) span = gap(); });
    box.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if(!p) return; const dx = e.clientX - p.x; p.x = e.clientX; p.y = e.clientY; if(pts.size === 1) tp.nudge(dx / 420); else if(pts.size === 2 && span > 12){ const g = Math.max(12, gap()); tp.nudge(Math.log10(g / span)); span = g; } }); ['pointerup', 'pointercancel'].forEach(t => box.addEventListener(t, up));
    document.getElementById('mn').onclick = () => tp.nudge(-.015); document.getElementById('pl').onclick = () => tp.nudge(.015); go.onclick = () => { tp.stop(); Net.send({ t:'geo', v:10 ** lv }); tap(); }; return true;
  }
  return { tv, phone };
})();
