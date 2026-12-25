/* SCODE Party v6: Caption This and Meme Deck. Your own photos are the game. (TV and phone, plus the pocket meme editor) */
Object.assign(GAMES, {
  cap:{ name:'Caption This', color:'#c23fd0', bg:'#c23fd0', blurb:'Show a photo. Everyone fakes the caption. Find the real one.', rules:['One player puts a photo from their phone up on the TV.', 'They write the REAL caption. Everybody else writes a fake one.', 'Vote for the caption you think is real. Fool people with yours for extra points.'] },
  meme:{ name:'Meme Deck', color:'#dd8a00', bg:'#dd8a00', blurb:'Make memes from your photos, then play them like cards.', rules:['Everyone makes two memes on their phone: pick a photo, add text, shapes and stickers.', 'A card shows up on the TV. Play the meme from your hand that fits it best.', 'The judge picks the winner. The crowd favourite gets bonus points too.'] } });
const G6 = (() => {
  const $ = s => document.querySelector(s), nm = pid => esc((P(pid) || {}).name || '?'), pic = id => `${Server.base}/pic/${S.code}/${id}`, live = p => !p.late && !p.gone, ppl = () => S.players.filter(live), AB = 'ABCDEFGHIJKL';
  const buzz = n => { try{ navigator.vibrate && navigator.vibrate(n); }catch(e){} };
  const snap = (id, c = '') => `<figure class="snap6 ${c}"><i></i><img src="${pic(id)}" alt=""></figure>`, words = t => t.split(' ').map((w, i) => `<span style="animation-delay:${(.12 + i * .07).toFixed(2)}s">${esc(w)}</span>`).join(' '), sz = t => t.length > 60 ? 'xs' : t.length > 34 ? 'sm' : '';

  /* ================================================================== TV */
  function tv(st, x){
    const ph = S.phase, { head, later, timerHtml, update } = x;
    const points = pts => { const l = ppl().filter(p => pts[p.pid]).sort((a, b) => pts[b.pid] - pts[a.pid]); return `<div class="pts6">${l.map((p, i) => `<span style="--c:${p.color};animation-delay:${i * .12}s">${av(p, '', 'happy')}<b>${esc(p.name)}</b><em>+${pts[p.pid]}</em></span>`).join('')}</div>`; };
    if(ph.startsWith('cap_')){
      const c = S.cap, o = P(c.owner), on = o ? esc(o.name) : 'Somebody';
      if(ph === 'cap_p'){ st.innerHTML = `${head('')}<div class="pick6"><figure class="snap6 wait"><i></i><div class="ph6">${o ? av(o, 'huge', 'smug') : ''}<span></span></div></figure><div><h2 class="shout">${on} is picking a photo…</h2><p class="sub big">Hurry them up. <b>Spam the emojis!</b></p>${timerHtml()}</div></div>`; return true; }
      if(ph === 'cap_x'){ st.innerHTML = `${head('')}${o ? av(o, 'huge', 'sad') : ''}<h2 class="shout">${on} got shy!</h2><p class="sub big">No photo this time. Next!</p>`; return true; }
      if(ph === 'cap_w'){ st.innerHTML = `${head('')}<div class="pair6">${snap(c.pic, 'dev')}<div class="side6"><h2 class="shout">Caption this!</h2><p class="sub big">${on} is writing the <b>real</b> one.<br>Everyone else: fake it.</p>${timerHtml()}</div></div><div id="who"></div>`; update(st); return true; }
      if(ph === 'cap_s'){
        st.innerHTML = `<div class="cine6"><div class="bk6" style="background-image:url('${pic(c.pic)}')"></div>${snap(c.pic, 'cin')}<div class="low6" id="low6"></div><div class="dots6">${c.opts.map(() => '<i></i>').join('')}</div></div>`;
        c.opts.forEach((q, i) => later(1100 + i * 2500, () => { const l = $('#low6'); if(!l) return; l.innerHTML = `<div class="cap6 ${sz(q.text)}" style="--h:${(i * 47 + 285) % 360}"><p>${words(q.text)}</p></div>`; st.querySelectorAll('.dots6 i').forEach((d, k) => d.classList.toggle('on', k <= i)); const s = st.querySelector('.snap6'); s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); Snd.play('whoosh', { g:.7 }); })); return true;
      }
      const card = (q, r) => `<div class="opt6 ${sz(q.text)}" data-o="${q.i}"><em>${AB[q.i]}</em><p>${esc(q.text)}</p><div class="pk6"></div>${r ? '<strong></strong>' : ''}</div>`, many = c.opts.length > 6 ? 'two' : '';
      if(ph === 'cap_v'){ st.innerHTML = `${head('')}<div class="pair6 v">${snap(c.pic, 'sm')}<div class="side6"><h2 class="shout">Which one did ${on} write?</h2><div class="opts6 ${many}">${c.opts.map(q => card(q)).join('')}</div></div></div><div class="foot6">${timerHtml()}<div id="who"></div></div>`; st.querySelectorAll('.opt6').forEach((e, i) => e.style.animationDelay = i * .08 + 's'); update(st); return true; }
      const r = c.res; st.innerHTML = `${head('')}<div class="pair6 v">${snap(c.pic, 'sm')}<div class="side6"><h2 class="shout" id="rt6">Let's see…</h2><div class="opts6 ${many}">${c.opts.map(q => card(q, 1)).join('')}</div></div></div><div class="foot6" id="ft6"></div>`;
      r.order.forEach((i, k) => later(1200 + k * 2600, () => { const q = c.opts.find(z => z.i === i), e = st.querySelector(`[data-o="${i}"]`); if(!e) return; st.querySelectorAll('.opt6.now').forEach(z => z.classList.remove('now')); e.classList.add('now'); e.querySelector('.pk6').innerHTML = q.pickers.map((p, n) => `<span style="animation-delay:${n * .1}s">${av(P(p), 'tiny', q.real ? 'happy' : 'shock')}</span>`).join('');
        later(1150, () => { e.classList.add(q.real ? 'real' : 'fake'); e.querySelector('strong').innerHTML = q.real ? 'THE REAL ONE' : `FAKE by ${q.by.map(nm).join(' & ')}`; if(q.real){ $('#rt6').textContent = q.pickers.length ? `${q.pickers.length} got it right!` : 'Nobody got it!'; FX.at(e, 'burst', { n:46 }); window.Stage && Stage.punch(); if(q.pickers.length) FX.cannons(60); }  }); }));
      later(1200 + r.order.length * 2600, () => { const f = $('#ft6'); if(f) f.innerHTML = points(r.pts); st.querySelectorAll('.opt6:not(.real):not(.fake)').forEach(e => { const q = c.opts.find(z => z.i === +e.dataset.o); e.classList.add('fake', 'q'); e.querySelector('strong').innerHTML = `FAKE by ${q.by.map(nm).join(' & ')}`; }); }); return true;
    }
    if(ph.startsWith('meme_')){
      const m = S.meme, j = P(m.judge), jn = j ? esc(j.name) : 'The judge';
      if(ph === 'meme_m'){ st.innerHTML = `${head('')}<h2 class="shout">Make ${m.need} memes!</h2><p class="sub big">Pick a photo on your phone. Add words, shapes and stickers.</p><div class="bench6" id="bn6"></div>${timerHtml()}`; bench(); return true; }
      const card = (c = '') => `<div class="mc6 ${c}"><small>MEME DECK</small><p>${esc(m.card)}</p></div>`;
      if(ph === 'meme_c'){ st.innerHTML = `${head('')}<div class="deal6">${card('in')}<div class="jd6"><small>THE JUDGE</small>${j ? av(j, 'huge', 'smug') : ''}<b>${jn}</b></div></div><p class="sub big">Play the meme that fits. Impress ${jn}!</p>${timerHtml()}<div id="who"></div>`; update(st); return true; }
      if(ph === 'meme_s'){
        st.innerHTML = `<div class="cine6 mm">${card('top')}<div class="big6" id="big6"></div><div class="thumb6">${m.opts.map(q => `<div data-t="${q.i}"></div>`).join('')}</div></div>`; m.opts.forEach(q => { new Image().src = pic(q.id); });
        m.opts.forEach((q, i) => later(1000 + i * 2600, () => { const b = $('#big6'); if(!b) return; if(i){ const p = m.opts[i - 1]; st.querySelector(`[data-t="${p.i}"]`).innerHTML = `<img src="${pic(p.id)}">`; } b.innerHTML = `<img src="${pic(q.id)}" class="${i % 2 ? 'r' : 'l'}">`; FX.speed('rgba(255,255,255,.22)'); window.Stage && Stage.punch(); Snd.play('hit2', { g:.55 }); })); return true;
      }
      if(ph === 'meme_j'){ st.innerHTML = `${card('strip')}<div class="grid6 n${m.opts.length}">${m.opts.map((q, i) => `<div class="g6c" style="animation-delay:${i * .09}s"><em>${AB[q.i]}</em><img src="${pic(q.id)}" alt=""></div>`).join('')}</div><div class="foot6"><p class="sub"><b>${jn}</b> picks the winner. Everyone else votes for the crowd favourite.</p>${timerHtml()}<div id="who"></div></div>`; update(st); return true; }
      const r = m.res, w = m.opts.find(q => q.i === r.win), cf = m.opts.filter(q => r.crowd.includes(q.i)), same = cf.length === 1 && cf[0].i === r.win;
      st.innerHTML = `${card('strip')}<div class="fin6"><div class="win6" id="wn6"><div class="q6">?</div></div><div class="inf6" id="if6"><h2 class="shout">${jn} picks…</h2></div></div><div class="foot6" id="ft6"></div>`;
      later(2300, () => { const e = $('#wn6'); if(!e) return; e.innerHTML = `<img src="${pic(w.id)}" alt=""><strong>WINNER</strong>`; e.classList.add('on'); FX.at(e, 'burst', { n:60 }); FX.cannons(100); window.Stage && Stage.punch(); $('#if6').innerHTML = `<h2 class="shout">${w.by.map(nm).join(' & ')} wins!</h2><p class="sub big">${w.maker && !w.by.includes(w.maker) ? `Meme made by ${nm(w.maker)}` : 'Played their own masterpiece'}</p>${same ? '<div class="cf6 both"><b>Crowd favourite too!</b></div>' : ''}`; });
      later(4300, () => { const e = $('#if6'); if(e && cf.length && !same) e.insertAdjacentHTML('beforeend', `<div class="cf6"><div>${cf.slice(0, 2).map(q => `<img src="${pic(q.id)}">`).join('')}</div><b>Crowd favourite</b><span>${cf.map(q => q.by.map(nm).join(' & ')).join(', ')}</span></div>`); const f = $('#ft6'); if(f) f.innerHTML = points(r.pts); }); return true;
    }
    return false;
  }
  function bench(){ const e = $('#bn6'); if(!e || !S.meme || !S.meme.made) return; const m = S.meme, sig = JSON.stringify(m.made) + S.players.length; if(e.dataset.s === sig) return; const old = JSON.parse(e.dataset.m || '{}'); e.dataset.s = sig; e.dataset.m = JSON.stringify(m.made); e.innerHTML = ppl().filter(p => !p.bot).map(p => { const n = m.made[p.pid] || 0; return `<div class="bn6 ${n >= m.need ? 'ok' : ''}" style="--c:${p.color}">${av(p, '', n >= m.need ? 'happy' : 'ok')}<b>${esc(p.name)}</b><div>${Array.from({ length:m.need }, (_, i) => `<i class="${i < n ? 'on' : ''} ${i < n && i >= (old[p.pid] || 0) ? 'new' : ''}"></i>`).join('')}</div></div>`; }).join(''); }
  function who(ph){ if(ph === 'meme_m'){ bench(); return null; } return ph === 'cap_w' ? S.cap.done : ph === 'cap_v' ? S.cap.done.concat(S.cap.owner) : ph === 'meme_c' ? S.meme.done.concat(S.meme.judge) : ph === 'meme_j' ? S.meme.done : null; }
  function sounds(ph, at, drum, later){
    if(ph === 'cap_p' || ph === 'meme_c' || ph === 'meme_m' || ph === 'cap_w'){ at(60, 'whoosh'); return true; } if(ph === 'cap_x'){ at(200, 'sad'); return true; } if(ph === 'cap_s' || ph === 'meme_s') return true;
    if(ph === 'cap_r'){ const r = S.cap.res; r.order.forEach((i, k) => { const q = S.cap.opts.find(z => z.i === i), t = 1200 + k * 2600; at(t, 'whoosh', { g:.7 }); if(q.real){ later(t, () => drum(1150, 'tada')); at(t + 1350, q.pickers.length ? 'cheer' : 'gasp'); } else at(t + 1150, q.pickers.length > 1 ? 'laugh' : 'boing', { g:.8 }); }); return true; }
    if(ph === 'meme_r'){ drum(2300, 'tada'); at(2500, 'cheer'); at(4300, 'clap', { g:.6 }); return true; } return false;
  }
  const reveal = ph => ph === 'cap_r' ? 1400 + S.cap.res.order.length * 2600 : ph === 'meme_r' ? 2600 : 0;

  /* ================================================================== photos and uploads */
  function open(file){ return new Promise((ok, no) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 3000); }; i.onerror = () => { URL.revokeObjectURL(u); no(); }; i.src = u; }); }
  function shrink(img, max, lo = .7, hi = 1.6){                    // cover-crop only the extreme shapes
    let w = img.naturalWidth, h = img.naturalHeight, r = w / h, R = Math.max(lo, Math.min(hi, r)), sw = r > R ? h * R : w, sh = r < R ? w / R : h, k = Math.min(1, max / Math.max(sw, sh)), c = document.createElement('canvas'); c.width = Math.round(sw * k); c.height = Math.round(sh * k); c.getContext('2d').drawImage(img, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, c.width, c.height); return c;
  }
  const jpeg = async c => { for(const q of [.82, .7, .55, .4]){ const b = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); if(b && b.size < 420000) return b; } return new Promise(r => c.toBlob(r, 'image/jpeg', .3)); };
  async function upload(c){
    const seat = store.get('seat') || {}, n = Math.random().toString(36).slice(2, 12), b = new Blob([await jpeg(c)], { type:'text/plain' });
    for(let i = 0; i < 5; i++){ try{ const a = new AbortController(), t = setTimeout(() => a.abort(), 25000), r = await fetch(`${Server.base}/pic/${S.code}/${me}?k=${seat.key}&n=${n}`, { method:'POST', body:b, signal:a.signal }); clearTimeout(t); if(r.ok) return true; if(r.status === 409){ toast('Too late for that one!'); return false; } if(r.status === 415 || r.status === 403) break; }catch(e){} await new Promise(r => setTimeout(r, 700 * (i + 1))); }
    toast('That didn\'t send. Try again.'); return false;
  }
  const pickBtn = (t, id = 'pf6') => `<label class="btn big file6">${t}<input type="file" accept="image/*" id="${id}"></label>`;

  /* ================================================================== the pocket meme editor */
  const COL = ['#ffffff', '#ffd23f', '#ff3b4e', '#2f8bff', '#19c37d', '#111111'], EMO = ['😂', '💀', '🔥', '😎', '😭', '👀', '❤️', '💯']; let E = null, sending = false;
  document.fonts && document.fonts.load && document.fonts.load('40px Anton').catch(() => {});
  function draw(g, W, H, sel){
    g.clearRect(0, 0, W, H); g.drawImage(E.img, 0, 0, W, H);
    E.els.forEach((e, i) => { g.save(); g.translate(e.x, e.y); g.rotate(e.r); g.scale(e.z, e.z); g.lineJoin = g.lineCap = 'round'; const edge = e.c === '#111111' ? '#ffffff' : '#111111';
      if(e.k === 'text'){ const T = (e.s || '').toUpperCase(); let f = 92, L; for(;;){ g.font = `${f}px Anton, Impact, sans-serif`; L = []; let l = ''; T.split(/\s+/).forEach(w => { const t = l ? l + ' ' + w : w; if(l && g.measureText(t).width > W * .93){ L.push(l); l = w; } else l = t; }); if(l) L.push(l); if((L.length <= 2 && L.every(q => g.measureText(q).width <= W * .95)) || f <= 34) break; f -= 5; }
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = f * .17; g.strokeStyle = edge; g.fillStyle = e.c; const lh = f * 1.14, dy = e.top === 1 ? 0 : e.top === -1 ? -(L.length - 1) * lh : -(L.length - 1) * lh / 2; L.forEach((q, n) => { g.strokeText(q, 0, dy + n * lh); g.fillText(q, 0, dy + n * lh); }); e.b = [Math.max(60, ...L.map(q => g.measureText(q).width / 2)), Math.max(1, L.length) * lh / 2, dy + (L.length - 1) * lh / 2]; }
      else if(e.k === 'emo'){ g.font = '130px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e.s, 0, 8); e.b = [74, 74, 0]; }
      else if(e.k === 'bar'){ g.fillStyle = e.c; g.fillRect(-150, -32, 300, 64); e.b = [150, 40, 0]; }
      else { const p = new Path2D(); if(e.k === 'circ') p.ellipse(0, 0, 105, 105, 0, 0, 7); if(e.k === 'box') p.rect(-110, -85, 220, 170); if(e.k === 'arr'){ p.moveTo(-120, 0); p.lineTo(105, 0); p.moveTo(40, -58); p.lineTo(110, 0); p.lineTo(40, 58); } g.strokeStyle = edge; g.lineWidth = 27; g.stroke(p); g.strokeStyle = e.c; g.lineWidth = 17; g.stroke(p); e.b = e.k === 'arr' ? [125, 65, 0] : [115, e.k === 'box' ? 92 : 112, 0]; }
      if(sel && i === E.sel && !(e.k === 'text' && !e.s)){ g.setLineDash([14, 11]); g.lineWidth = 4 / e.z; g.strokeStyle = '#fff'; g.shadowColor = '#000'; g.shadowBlur = 6; g.strokeRect(-e.b[0] - 12, e.b[2] - e.b[1] - 8, e.b[0] * 2 + 24, e.b[1] * 2 + 16); } g.restore(); });
  }
  function start(img){ const c = shrink(img, 860, .72, 1.45); E = { img:c, els:[{ k:'text', s:'', x:c.width / 2, y:66, z:1, r:0, c:'#ffffff', top:1 }, { k:'text', s:'', x:c.width / 2, y:c.height - 66, z:1, r:0, c:'#ffffff', top:-1 }], sel:0 }; }
  function editor(pb, n, need, redo){
    pb.innerHTML = `<p class="qsmall">Meme ${n} of ${need}</p><div class="ed6"><canvas id="cv6" width="${E.img.width}" height="${E.img.height}"></canvas></div>
      <div class="tx6"><input id="t0" maxlength="60" autocomplete="off" placeholder="Top text" value="${esc(E.els[0].s)}"><input id="t1" maxlength="60" autocomplete="off" placeholder="Bottom text" value="${esc(E.els[1].s)}"></div>
      <div class="tl6"><button data-add="circ" aria-label="Circle"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg></button><button data-add="box" aria-label="Box"><svg viewBox="0 0 24 24"><path d="M4 6h16v12H4z"/></svg></button><button data-add="arr" aria-label="Arrow"><svg viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6"/></svg></button><button data-add="bar" aria-label="Black bar"><svg viewBox="0 0 24 24"><path d="M3 9h18v6H3z" fill="currentColor"/></svg></button><button data-add="text" aria-label="More text"><b>Aa</b></button><button data-em aria-label="Stickers">😂</button></div>
      <div class="em6" id="em6" hidden>${EMO.map(e => `<button data-e="${e}">${e}</button>`).join('')}</div>
      <div class="cl6">${COL.map(c => `<button data-c="${c}" style="background:${c}" aria-label="Colour"></button>`).join('')}<span></span><button data-z="-1" class="s6">−</button><button data-z="1" class="s6">+</button><button data-rot class="s6" aria-label="Turn">⟳</button><button data-del class="s6 x" aria-label="Delete">✕</button></div>
      <button class="btn big" id="ok6">${n < need ? 'Done! Next meme' : 'Finish my memes'}</button><button class="linkbtn" id="no6">Pick a different photo</button>`;
    const cv = $('#cv6'), g = cv.getContext('2d'), W = cv.width, H = cv.height; let q = 0; const paint = () => { if(q) return; q = requestAnimationFrame(() => { q = 0; if(E && cv.isConnected) draw(g, W, H, true); }); }; paint(); setTimeout(paint, 500);
    const cur = () => E.els[E.sel], add = o => { E.els.push(Object.assign({ x:W / 2, y:H / 2, z:1, r:0, c:o.k === 'bar' ? '#111111' : o.k === 'text' ? '#ffffff' : '#ff3b4e' }, o)); E.sel = E.els.length - 1; paint(); buzz(10); };
    [0, 1].forEach(i => { const t = $('#t' + i); t.oninput = () => { E.els[i].s = t.value; E.sel = i; paint(); }; t.onfocus = () => { E.sel = i; paint(); }; t.onkeydown = e => { if(e.key === 'Enter') t.blur(); }; });
    pb.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { if(b.dataset.add !== 'text') return add({ k:b.dataset.add }); const s = prompt('More text'); if(s && s.trim()) add({ k:'text', s:s.trim().slice(0, 60) }); });
    pb.querySelector('[data-em]').onclick = () => { $('#em6').hidden = !$('#em6').hidden; }; pb.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { add({ k:'emo', s:b.dataset.e }); $('#em6').hidden = true; });
    pb.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { cur().c = b.dataset.c; paint(); }); pb.querySelectorAll('[data-z]').forEach(b => b.onclick = () => { const e = cur(); e.z = Math.max(.35, Math.min(3.2, e.z * (b.dataset.z > 0 ? 1.18 : .85))); paint(); }); pb.querySelector('[data-rot]').onclick = () => { cur().r += Math.PI / 12; paint(); };
    pb.querySelector('[data-del]').onclick = () => { if(E.sel < 2){ E.els[E.sel].s = ''; $('#t' + E.sel).value = ''; } else { E.els.splice(E.sel, 1); E.sel = Math.min(E.sel, E.els.length - 1); } paint(); };
    /* one finger drags, two fingers resize and turn */
    const pt = new Map(), at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; }; let g0 = null;
    const hit = ([x, y]) => { for(let i = E.els.length - 1; i >= 0; i--){ const e = E.els[i]; if(!e.b || (e.k === 'text' && !e.s)) continue; const a = -e.r, dx = x - e.x, dy = y - e.y, u = (dx * Math.cos(a) - dy * Math.sin(a)) / e.z, v = (dx * Math.sin(a) + dy * Math.cos(a)) / e.z - e.b[2]; if(Math.abs(u) < e.b[0] + 26 && Math.abs(v) < e.b[1] + 26) return i; } return -1; };
    const two = () => { const [a, b] = [...pt.values()]; return { d:Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, a:Math.atan2(b[1] - a[1], b[0] - a[0]) }; };
    cv.onpointerdown = e => { e.preventDefault(); if(document.activeElement && document.activeElement.blur) document.activeElement.blur(); try{ cv.setPointerCapture(e.pointerId); }catch(x){} const p = at(e); pt.set(e.pointerId, p); if(pt.size === 1){ const i = hit(p); if(i < 0){ g0 = null; return; } E.sel = i; const c = cur(); g0 = { p, x:c.x, y:c.y }; } else if(pt.size === 2){ const c = cur(); g0 = { t:two(), z:c.z, r:c.r }; } paint(); };
    cv.onpointermove = e => { if(!pt.has(e.pointerId)) return; const p = at(e); pt.set(e.pointerId, p); if(!g0) return; const c = cur(); if(pt.size >= 2 && g0.t){ const t = two(); c.z = Math.max(.35, Math.min(3.2, g0.z * t.d / g0.t.d)); c.r = g0.r + t.a - g0.t.a; } else if(g0.p){ c.x = Math.max(0, Math.min(W, g0.x + p[0] - g0.p[0])); c.y = Math.max(0, Math.min(H, g0.y + p[1] - g0.p[1])); } paint(); };
    cv.onpointerup = cv.onpointercancel = e => { pt.delete(e.pointerId); g0 = null; };
    $('#no6').onclick = () => { E = null; redo(); }; $('#ok6').onclick = () => finish(redo);
  }
  async function finish(redo){
    if(!E || sending) return; sending = true; const b = $('#ok6'); if(b){ b.disabled = true; b.textContent = 'Sending…'; } const c = document.createElement('canvas'); c.width = E.img.width; c.height = E.img.height; draw(c.getContext('2d'), c.width, c.height, false); const ok = await upload(c); sending = false; if(ok){ E = null; buzz([20, 30, 20]); } if(!S) return; if(ok && S.phase === 'meme_m'){ FX.burst(innerWidth / 2, innerHeight * .4, { n:26 }); } redo();
  }

  /* ================================================================== PHONE */
  let auto = -1;
  function phone(pb, x){
    const ph = S.phase, y = S.you || {}, { look, tap, mem, redo } = x;
    if(ph !== 'meme_m' && !ph.startsWith('meme_') && E) E = null;
    if(ph === 'cap_p'){
      const o = P(S.cap.owner); if(S.cap.owner !== me){ pb.innerHTML = `<div class="spam6">${o ? av(o, 'mega', 'smug') : ''}<h2>${nm(S.cap.owner)} is picking a photo</h2><p>Hurry them up!</p><div>${S.reactions.map(e => `<button data-r="${e}">${Chars.sticker(e)}</button>`).join('')}</div></div>`; pb.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { Net.send({ t:'react', e:b.dataset.r }); b.classList.remove('fly'); void b.offsetWidth; b.classList.add('fly'); buzz(10); }); return true; }
      if(sending){ pb.innerHTML = look('Sending your photo…', 'It pops up on the TV in a second.'); return true; }
      pb.innerHTML = `<div class="start6"><h2>Your turn!</h2><p>Pick a photo everyone can see on the TV. Funny ones work best.</p>${pickBtn('Choose a photo')}</div>`;
      $('#pf6').onchange = async e => { const f = e.target.files && e.target.files[0]; if(!f) return; sending = true; redo(); try{ const ok = await upload(shrink(await open(f), 1280, .5, 2)); sending = false; if(!ok) redo(); }catch(er){ sending = false; toast('That photo didn\'t work. Try another.'); redo(); } }; return true;
    }
    if(ph === 'cap_x'){ pb.innerHTML = look('No photo!', 'On to the next player.'); return true; }
    if(ph === 'cap_w'){
      const own = S.cap.owner === me; if(y.cap && !mem.re){ pb.innerHTML = look('Locked in!', `“${esc(y.cap)}”`) + '<button class="linkbtn" id="re6">Change it</button>'; $('#re6').onclick = () => { mem.re = 1; mem.c = y.cap; redo(); }; return true; }
      pb.innerHTML = `<div class="pp6"><img src="${pic(S.cap.pic)}" alt=""></div><p class="qsmall">${own ? 'Write the REAL caption' : `Fake it! What would ${nm(S.cap.owner)} say?`}</p><form id="f6" class="stack"><textarea id="t6" maxlength="90" rows="2" placeholder="${own ? 'The true story of this photo…' : 'Something they might really write…'}">${esc(mem.c || '')}</textarea><button class="btn big lock">Lock it in</button></form>`; $('#t6').oninput = e => mem.c = e.target.value; $('#f6').onsubmit = e => { e.preventDefault(); const v = $('#t6').value.trim(); if(v){ mem.re = 0; $('#t6').blur(); tap(); Net.send({ t:'cap', text:v }); if(v === y.cap) redo(); } }; return true;
    }
    if(ph === 'cap_s' || ph === 'meme_s'){ pb.innerHTML = look('Eyes on the TV!', ph === 'cap_s' ? 'One of these captions is real.' : 'React with the emojis!'); return true; }
    if(ph === 'cap_v'){
      if(S.cap.owner === me){ pb.innerHTML = look('Poker face!', 'They\'re trying to find your caption.'); return true; }
      pb.innerHTML = `<p class="qsmall">Which caption is ${nm(S.cap.owner)}'s?</p><div class="vlist">${S.cap.opts.map(o => { const mine = (y.mine || []).includes(o.i); return `<button data-i="${o.i}" class="${y.voted === o.i ? 'sel' : ''}" ${mine ? 'disabled' : ''}><b>${AB[o.i]}. ${esc(o.text)}</b>${mine ? '<small>yours</small>' : ''}</button>`; }).join('')}</div>`; pb.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { Net.send({ t:'vote', i:+b.dataset.i }); tap(); }); return true;
    }
    if(ph === 'meme_m'){
      const need = S.meme.need, n = (y.made || []).length + 1; if(n > need){ E = null; pb.innerHTML = `<div class="start6"><h2>Memes ready!</h2><p>Watch the TV while the others finish.</p><div class="mine6">${y.made.map(i => `<img src="${pic(i)}">`).join('')}</div></div>`; return true; }
      if(E){ editor(pb, n, need, redo); return true; }
      pb.innerHTML = `<div class="start6"><small>MEME ${n} OF ${need}</small><h2>${n > 1 ? 'One more!' : 'Make a meme'}</h2><p>Pick any photo: family, pets, that awful selfie. Then add your words.</p>${pickBtn('Choose a photo')}</div>`;
      $('#pf6').onchange = async e => { const f = e.target.files && e.target.files[0]; if(!f) return; try{ start(await open(f)); redo(); }catch(er){ toast('That photo didn\'t work. Try another.'); } }; return true;
    }
    if(ph === 'meme_c'){
      if(S.meme.judge === me){ pb.innerHTML = look('You\'re the judge!', 'They\'re all trying to impress you. Watch the TV.'); return true; }
      let pick = mem.pk || y.played; pb.innerHTML = `<p class="qsmall">${esc(S.meme.card)}</p><div class="hand6">${(y.hand || []).map(i => `<button data-id="${i}" class="${pick === i ? 'sel' : ''}"><img src="${pic(i)}" alt=""></button>`).join('')}</div><button class="btn big play6" id="pl6" ${pick && pick !== y.played ? '' : 'disabled'}>${y.played && pick === y.played ? '✓ Played' : pick ? 'Play this meme' : 'Tap a meme'}</button>`;
      pb.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { pick = mem.pk = b.dataset.id; pb.querySelectorAll('[data-id]').forEach(q => q.classList.toggle('sel', q === b)); const p = $('#pl6'); p.disabled = pick === y.played; p.textContent = pick === y.played ? '✓ Played' : 'Play this meme'; buzz(8); }); $('#pl6').onclick = () => { if(!pick) return; Net.send({ t:'play', id:pick }); tap(); }; return true;
    }
    if(ph === 'meme_j'){
      const jd = S.meme.judge === me; pb.innerHTML = `<p class="qsmall">${esc(S.meme.card)}</p><p class="center jt6">${jd ? 'You\'re the judge. Pick the BEST match!' : 'Vote for the crowd favourite'}</p><div class="hand6">${S.meme.opts.map(o => { const mine = (y.mine || []).includes(o.i); return `<button data-i="${o.i}" class="${y.voted === o.i ? 'sel' : ''}" ${mine ? 'disabled' : ''}><img src="${pic(o.id)}" alt=""><em>${AB[o.i]}</em>${mine ? '<small>yours</small>' : ''}</button>`; }).join('')}</div>`; pb.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { Net.send({ t:'vote', i:+b.dataset.i }); tap(); }); return true;
    }
    return false;
  }
  /* time's up: a meme that's still open gets sent as it is, and a tapped card gets played */
  setInterval(() => { if(role !== 'phone' || !S || !S.deadline || S.paused || auto === S.ep || Date.now() + clockOff < S.deadline - 200) return; if(S.phase === 'meme_m' && E && !sending){ auto = S.ep; if(E.els.some(e => e.k !== 'text' || e.s)) finish(() => {}); } if(S.phase === 'meme_c'){ auto = S.ep; const b = $('#pl6'); if(b && !b.disabled) b.click(); } }, 100);
  return { tv, phone, who, sounds, reveal, KEYS:['cap', 'meme'], _ed:() => E };
})();
