/* SCODE Wordy v2.0: the stadium TV and the phone controller. Powered by SCODE. */
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const store = { get(k, d){ try{ const v = localStorage.getItem('wordy:' + k); return v ? JSON.parse(v) : d; }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem('wordy:' + k, JSON.stringify(v)); }catch(e){} }, del(k){ try{ localStorage.removeItem('wordy:' + k); }catch(e){} } };
const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);
let S = null, role = null, code = null, me = null, clockOff = 0;
const P = pid => S && S.players.find(p => p.pid === pid);
const left = () => S && S.deadline ? Math.max(0, (S.deadline - (Date.now() + clockOff)) / 1000) : null;
const wait = ms => new Promise(r => setTimeout(r, ms));
const ord = n => n + (['st', 'nd', 'rd'][((n + 90) % 100 - 10) % 10 - 1] || 'th');

/* a paper/felt grain texture made once and shared by everything */
(function grain(){
  try{ const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), d = x.createImageData(128, 128);
    for(let i = 0; i < d.data.length; i += 4){ const v = 120 + Math.random() * 135; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 26; }
    x.putImageData(d, 0, 0); document.documentElement.style.setProperty('--grain', `url(${c.toDataURL()})`); }catch(e){}
})();

/* avatars: real photo when uploaded, emoji otherwise */
function av(p, cls = ''){
  if(!p) return '';
  const img = p.photo && Server.base ? `<img src="${Server.base}/photo/${S.code}/${p.pid}?v=${p.photo}" alt="" draggable="false">` : `<i>${p.avatar}</i>`;
  return `<span class="av ${p.photo ? 'hasph' : ''} ${cls}" style="--c:${p.color}">${img}</span>`;
}

/* ------------------------------------------------------------------ cards */
function cardHTML(c, cls = '', extra = ''){
  if(!c) return `<div class="card empty ${cls}"></div>`;
  const dbl = c.l.length > 1;
  return `<div class="card ${dbl ? 'dbl' : ''} ${c.p >= 10 ? 'hi' : ''} ${cls}" data-id="${c.id}" ${extra}><i>${c.p}</i><b>${dbl ? c.l.charAt(0) + '<s>' + c.l.slice(1).toLowerCase() + '</s>' : c.l}</b></div>`;
}
const backHTML = (cls = '') => `<div class="card back ${cls}"><span>W</span></div>`;

/* ------------------------------------------------------------------ server + socket */
const Server = { base:null, async find(){
  if(this.base) return this.base;
  try{ const r = await fetch('server.json?t=' + Date.now(), { cache:'no-store' }); const j = await r.json(); this.base = (j.server || '').replace(/\/$/, ''); }catch(e){}
  if(!this.base && /^(localhost|127\.)/.test(location.hostname)) this.base = 'http://localhost:8771';
  return this.base;
} };
const Net = (() => {
  let ws = null, ready = false, retry = 0, lastMsg = 0, queue = [];
  async function open(){
    if(ws && ws.readyState <= 1) return;
    const base = await Server.find(); if(!base){ setTimeout(open, 4000); return; }
    const sock = new WebSocket(base.replace(/^http/, 'ws') + '/ws'); ws = sock;
    sock.onopen = () => { if(ws !== sock) return; ready = true; retry = 0; lastMsg = Date.now(); identify(); queue.splice(0).forEach(send); };
    sock.onmessage = e => { if(ws !== sock) return; lastMsg = Date.now(); let m; try{ m = JSON.parse(e.data); }catch(x){ return; } if(m.t !== 'pong') onMessage(m); };
    sock.onclose = () => { if(ws !== sock) return; ready = false; setTimeout(open, Math.min(6000, 800 * ++retry)); };
  }
  function send(m){ if(ready && ws && ws.readyState === 1){ if(code && !m.code) m.code = code; ws.send(JSON.stringify(m)); } else queue.push(m); }
  function identify(){
    if(role === 'tv'){ const h = store.get('host'); if(h && h.code){ code = h.code; ws.send(JSON.stringify({ t:'host', code:h.code, key:h.key })); } else ws.send(JSON.stringify({ t:'create' })); }
    else if(role === 'phone'){ const s = store.get('seat'); if(s && s.code === code) ws.send(JSON.stringify({ t:'rejoin', code:s.code, pid:s.pid, key:s.key })); }
  }
  function revive(){ if(!ws || ws.readyState > 1 || (ready && Date.now() - lastMsg > 20000)){ const o = ws; ws = null; ready = false; try{ o && (o.onclose = null, o.close()); }catch(e){} open(); } }
  setInterval(() => { if(ready) try{ ws.send('{"t":"ping"}'); }catch(e){} revive(); }, 8000);
  document.addEventListener('visibilitychange', () => { if(!document.hidden) setTimeout(revive, 800); });
  addEventListener('online', () => setTimeout(revive, 500));
  return { open, send };
})();

function onMessage(m){
  if(m.t === 'state'){ const prev = S; S = m.s; clockOff = S.now - Date.now(); render(prev); }
  else if(m.t === 'hosting'){ code = m.code; store.set('host', { code:m.code, key:m.key }); }
  else if(m.t === 'joined'){ code = m.code; me = m.pid; store.set('seat', { code:m.code, pid:m.pid, key:m.key }); history.replaceState(null, '', '#play/' + m.code); }
  else if(m.t === 'checked'){ Object.assign(Dict.cache, m.res); Phone.refreshChecks(); }
  else if(m.t === 'hint') Phone.onHint(m);
  else if(m.t === 'kicked'){ store.del('seat'); me = null; S = null; toast('The host removed you.'); render(); }
  else if(m.t === 'error'){
    if(m.code === 'noroom' || m.code === 'nohost'){ if(role === 'tv'){ store.del('host'); Net.send({ t:'create' }); return; } store.del('seat'); me = null; }
    if(m.code === 'norejoin'){ store.del('seat'); me = null; render(); }
    toast(m.msg);
  }
}
function toast(msg, ms = 2800){ const t = $('#toast'); t.innerHTML = msg; t.hidden = false; t.classList.remove('in'); void t.offsetWidth; t.classList.add('in'); clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, ms); }
function render(prev){ if(role === 'tv') TV.render(prev); else if(role === 'phone') Phone.render(prev); }

const Dict = { cache:{}, pending:new Set(), t:null,
  ask(words){ words.forEach(w => { if(w && !(w in this.cache)) this.pending.add(w); }); clearTimeout(this.t);
    this.t = setTimeout(() => { if(this.pending.size){ Net.send({ t:'check', w:[...this.pending] }); this.pending.clear(); } }, 120); },
  ok(w){ return this.cache[w]; } };

/* ================================================================== the stadium (TV background renderer) */
const Arena = (() => {
  let cv, x, W, H, DPR, crowd = [], flashes = [], beams = [], tape = [], hypeUntil = 0, hypeRate = 0, focus = null, focusSm = null, tint = [60, 150, 255], t0 = performance.now();
  function init(canvas){
    cv = canvas; x = cv.getContext('2d'); size(); addEventListener('resize', size);
    beams = Array.from({ length:6 }, (_, i) => ({ fx:(i + .5) / 6, ph:Math.random() * 6.28, sp:.13 + Math.random() * .12, w:.05 + Math.random() * .03 }));
    requestAnimationFrame(frame);
  }
  function size(){
    DPR = Math.min(devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; x.setTransform(DPR, 0, 0, DPR, 0, 0);
    crowd = [];
    // three tiers of seats curving around the arena bowl
    for(let tier = 0; tier < 3; tier++){
      const rows = 7, top = H * (.06 + tier * .115), rowH = H * .015;
      for(let r = 0; r < rows; r++){
        const y0 = top + r * rowH, n = Math.floor(W / (5.2 - tier * .5));
        for(let k = 0; k < n; k++){
          const fx = k / n, curve = Math.pow((fx - .5) * 2, 2) * H * (.05 - tier * .012);
          const lum = 18 + Math.random() * 34 + tier * 4;
          crowd.push({ x:fx * W + (Math.random() - .5) * 3, y:y0 + curve + (Math.random() - .5) * 2, s:2.2 - tier * .35 + Math.random() * .9,
            c:`rgb(${lum * .55 | 0},${lum * .75 | 0},${lum * 1.25 | 0})`, b:Math.random() * 6.28 });
        }
      }
    }
  }
  function hype(sec = 3, rate = 70, rgb){ hypeUntil = performance.now() + sec * 1000; hypeRate = rate; tint = rgb || [60, 150, 255]; burst(40); }
  function burst(n){ for(let i = 0; i < n; i++){ const c = crowd[(Math.random() * crowd.length) | 0]; if(c) flashes.push({ x:c.x, y:c.y, t:performance.now(), d:90 + Math.random() * 120 }); } }
  function setFocus(px, py){ focus = px == null ? null : { x:px, y:py }; }
  function confetti(n = 220){
    const cols = ['#1f8bff', '#3fd5ff', '#ffffff', '#ffc94a', '#0a5bd6'];
    for(let i = 0; i < n; i++) tape.push({ x:Math.random() * W, y:-20 - Math.random() * H * .5, vx:(Math.random() - .5) * 60, vy:60 + Math.random() * 90, r:Math.random() * 6.28, vr:(Math.random() - .5) * 8,
      w:6 + Math.random() * 6, h:10 + Math.random() * 12, c:cols[i % cols.length], ph:Math.random() * 6.28 });
  }
  let last = performance.now();
  function frame(now){
    const t = (now - t0) / 1000, dt = Math.min(.05, (now - last) / 1000); last = now;
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#01050e'); g.addColorStop(.42, '#041027'); g.addColorStop(.43, '#061733'); g.addColorStop(1, '#020812');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    for(const c of crowd){ const bob = Math.sin(t * 2.2 + c.b) * .6; x.fillStyle = c.c; x.fillRect(c.x, c.y + bob, c.s, c.s * 1.35); }
    const hot = now < hypeUntil, rate = hot ? hypeRate : 5;
    if(Math.random() < rate * dt) burst(1 + (hot ? 2 : 0));
    flashes = flashes.filter(f => now - f.t < f.d);
    x.save(); x.globalCompositeOperation = 'lighter';
    for(const f of flashes){ const k = 1 - (now - f.t) / f.d, r = 9 * k + 2;
      const fg = x.createRadialGradient(f.x, f.y, 0, f.x, f.y, r * 3); fg.addColorStop(0, `rgba(255,255,255,${.95 * k})`); fg.addColorStop(.25, `rgba(200,225,255,${.35 * k})`); fg.addColorStop(1, 'rgba(200,225,255,0)');
      x.fillStyle = fg; x.fillRect(f.x - r * 3, f.y - r * 3, r * 6, r * 6);
      x.fillStyle = `rgba(255,255,255,${.6 * k})`; x.fillRect(f.x - r * 2.2, f.y - .5, r * 4.4, 1); x.fillRect(f.x - .5, f.y - r * 2.2, 1, r * 4.4); }
    if(focus){ focusSm = focusSm ? { x:focusSm.x + (focus.x - focusSm.x) * .06, y:focusSm.y + (focus.y - focusSm.y) * .06 } : { ...focus }; }
    const [tr, tg, tb] = tint;
    beams.forEach((b, i) => {
      const fx = b.fx * W, fy = -10;
      let tx = W / 2 + Math.sin(t * b.sp + b.ph) * W * .45, ty = H * (.62 + .18 * Math.sin(t * b.sp * 1.3 + b.ph * 2));
      if(focusSm && i % 3 === 1){ tx = focusSm.x + Math.sin(t * .8 + i) * 10; ty = focusSm.y; }
      const ang = Math.atan2(ty - fy, tx - fx), len = Math.hypot(tx - fx, ty - fy), half = len * (b.w + (hot ? .015 : 0));
      x.save(); x.translate(fx, fy); x.rotate(ang);
      const bg = x.createLinearGradient(0, 0, len, 0); const a = hot ? .17 : .085;
      bg.addColorStop(0, `rgba(${tr},${tg},${tb},${a * 1.6})`); bg.addColorStop(.7, `rgba(${tr},${tg},${tb},${a * .6})`); bg.addColorStop(1, `rgba(${tr},${tg},${tb},0)`);
      x.fillStyle = bg; x.beginPath(); x.moveTo(0, -3); x.lineTo(len, -half); x.lineTo(len, half); x.lineTo(0, 3); x.closePath(); x.fill(); x.restore();
      const pg = x.createRadialGradient(tx, ty, 0, tx, ty, half * 1.1); pg.addColorStop(0, `rgba(${tr},${tg},${tb},${hot ? .14 : .07})`); pg.addColorStop(1, `rgba(${tr},${tg},${tb},0)`);
      x.fillStyle = pg; x.beginPath(); x.ellipse(tx, ty, half * 1.1, half * .4, 0, 0, 7); x.fill();
      x.fillStyle = 'rgba(220,235,255,.9)'; x.beginPath(); x.arc(fx, 4, 3, 0, 7); x.fill();
    });
    x.restore();
    x.save(); x.globalCompositeOperation = 'lighter';
    for(let i = 0; i < 3; i++){ const hx = W * (.2 + .3 * i) + Math.sin(t * .05 + i * 2) * W * .1, hy = H * .45, hr = W * .35;
      const hg = x.createRadialGradient(hx, hy, 0, hx, hy, hr); hg.addColorStop(0, 'rgba(40,110,220,.045)'); hg.addColorStop(1, 'rgba(40,110,220,0)'); x.fillStyle = hg; x.fillRect(hx - hr, hy - hr, hr * 2, hr * 2); }
    x.restore();
    x.fillStyle = 'rgba(0,0,0,.75)'; x.fillRect(0, 0, W, 10); x.strokeStyle = 'rgba(120,150,200,.18)'; x.lineWidth = 1;
    for(let i = 0; i < W; i += 24){ x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 12, 10); x.lineTo(i + 24, 0); x.stroke(); }
    if(tape.length){
      for(const p of tape){ p.vy += 40 * dt; p.vy = Math.min(p.vy, 160); p.x += (p.vx + Math.sin(t * 3 + p.ph) * 40) * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.scale(1, Math.abs(Math.sin(t * 4 + p.ph)) * .8 + .2); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore(); }
      tape = tape.filter(p => p.y < H + 30);
    }
    requestAnimationFrame(frame);
  }
  return { init, hype, setFocus, confetti, burst };
})();

/* ------------------------------------------------------------------ boot */
function boot(){
  const h = location.hash.replace('#', '');
  setTimeout(() => $('#splash').classList.add('out'), 1300);
  setTimeout(() => $('#splash').remove(), 2000);
  if(h === 'tv'){ role = 'tv'; document.body.className = 'tv'; TV.build(); Server.find().then(() => Net.open()); }
  else if(h.startsWith('join/') || h.startsWith('play/')){ role = 'phone'; code = h.split('/')[1].toUpperCase(); document.body.className = 'phone'; const s = store.get('seat'); if(s && s.code === code) me = s.pid; Phone.render(); Server.find().then(() => Net.open()); }
  else home();
}
function home(){
  document.body.className = 'home';
  $('#app').innerHTML = `<div class="homecard"><div class="hfan">${['W', 'O', 'R', 'D', 'Y'].map((l, i) => cardHTML({ id:i, l, p:[10, 2, 5, 5, 4][i] }, 'fan' + i)).join('')}</div>
    <h1>SCODE <b>WORDY</b></h1><p>The card word game. The TV is the table. Your phone is your hand.</p>
    <form id="hj" class="hjoin"><input id="hc" maxlength="4" placeholder="ROOM CODE" autocomplete="off" autocapitalize="characters"><button class="btn">Join</button></form>
    <button class="btn ghost" id="htv">Host on this screen (TV / laptop)</button><small class="pow">Powered by SCODE</small></div>`;
  $('#hj').onsubmit = e => { e.preventDefault(); const c = $('#hc').value.trim().toUpperCase(); if(c.length === 4){ location.hash = 'join/' + c; location.reload(); } };
  $('#htv').onclick = () => { location.hash = 'tv'; location.reload(); };
}
setInterval(() => { if(role === 'tv') TV.tick(); else if(role === 'phone') Phone.tick(); }, 200);
['gesturestart', 'gesturechange'].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive:false }));
let lastTouch = 0; document.addEventListener('touchend', e => { const n = Date.now(); if(n - lastTouch < 320 && !e.target.closest('input')) e.preventDefault(); lastTouch = n; }, { passive:false });

/* ================================================================== TV */
const TV = (() => {
  let shown = '', lastSeq = 0, timers = [], animating = false, lastRoundShown = 0;
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  function build(){
    $('#app').innerHTML = `<canvas id="arena"></canvas><div class="led"><div class="ledtrack" id="ledtrack"></div></div>
      <div id="stage" class="stage"></div><div class="bug" id="bug"></div>
      <div class="hostbar" id="hostbar"></div><div class="tvmark"><img src="../assets/sc-logo.webp" alt=""><span>Powered by SCODE</span></div>`;
    Arena.init($('#arena'));
    led(['SCODE WORDY', 'MAKE WORDS · GO OUT · WIN', 'POWERED BY SCODE']);
  }
  function led(items){
    const t = $('#ledtrack'); if(!t) return;
    const s = items.map(x => `<span>${esc(x)}</span>`).join('<em>◆</em>');
    if(t.dataset.s === s) return; t.dataset.s = s;
    t.innerHTML = `<div>${s}<em>◆</em>${s}<em>◆</em></div><div>${s}<em>◆</em>${s}<em>◆</em></div>`;
  }
  function seatPos(i, n){
    const a = Math.PI / 2 + (i + .5) / n * Math.PI * 2;
    return { x:50 + Math.cos(a) * 39, y:57 + Math.sin(a) * 27 };
  }
  function hostbar(){
    const hb = $('#hostbar'); if(!S) return;
    const ph = S.phase;
    hb.innerHTML = (ph === 'round_end' ? `<button data-h="next">${S.round >= S.rounds ? 'Final results ▶' : 'Next round ▶'}</button>` : '')
      + (ph === 'challenge' || ph === 'chal_r' ? '<button data-h="next">Skip ▶</button>' : '')
      + (ph !== 'lobby' ? '<button data-h="lobby">New game</button>' : '');
    hb.querySelectorAll('button').forEach(b => b.onclick = () => { if(b.dataset.h === 'lobby' && !confirm('End this game and go back to the lobby?')) return; Net.send({ t:b.dataset.h }); });
  }
  function bug(){
    const b = $('#bug'); if(!S) return;
    if(S.phase === 'lobby'){ b.innerHTML = ''; return; }
    const lead = [...S.players].sort((a, c) => c.score - a.score)[0];
    b.innerHTML = `<div class="bg-logo"><img src="../assets/sc-logo.webp" alt=""><b>WORDY</b></div>
      <div class="bg-cell"><small>ROUND</small><b>${S.round}<span>/${S.rounds}</span></b></div>
      <div class="bg-cell"><small>CARDS</small><b>${S.size}</b></div>
      ${S.phase === 'play' || S.phase === 'challenge' || S.phase === 'chal_r' ? `<div class="bg-cell"><small>DECK</small><b>${S.deck}</b></div>` : ''}
      ${lead ? `<div class="bg-lead">${av(lead)}<div><small>LEADER</small><b>${esc(lead.name)} · ${lead.score}</b></div></div>` : ''}`;
  }
  function render(prev){
    if(!S) return;
    hostbar(); bug();
    document.body.dataset.ph = S.phase;
    const st = $('#stage');
    const key = ['play', 'challenge', 'chal_r'].includes(S.phase) ? 'table' + S.round : S.phase + S.round;
    if(key !== shown){ shown = key; timers.forEach(clearTimeout); timers = []; enter(st); }
    if(shown.startsWith('table')) table(st);
    else if(S.phase === 'lobby') lobbyUpdate();
    const sorted = [...S.players].sort((a, c) => c.score - a.score);
    led(S.phase === 'lobby' ? ['SCODE WORDY', `JOIN WITH CODE ${S.code}`, 'GRAB YOUR PHONE', 'POWERED BY SCODE']
      : [`ROUND ${S.round} OF ${S.rounds}`, `${S.size} CARDS EACH`, ...sorted.slice(0, 4).map((p, i) => `${i + 1}. ${p.name.toUpperCase()} ${p.score}`), 'SCODE WORDY']);
  }
  function stinger(title, sub, color){
    const s = document.createElement('div'); s.className = 'stinger'; s.style.setProperty('--c', color || '#1f8bff');
    s.innerHTML = `<div class="st-band"><div class="st-sheen"></div><b>${title}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`;
    document.body.appendChild(s); setTimeout(() => s.remove(), 3000);
  }
  function enter(st){
    const ph = S.phase;
    if(ph === 'lobby'){
      Arena.setFocus(null);
      const url = location.origin + location.pathname.replace(/index\.html$/, '') + '#join/' + S.code;
      st.className = 'stage lobby';
      st.innerHTML = `<div class="lob-l"><div class="logo"><div class="lfan">${['W', 'O', 'R', 'D', 'Y'].map((l, i) => cardHTML({ id:i, l, p:[10, 2, 5, 5, 4][i] }, 'fan' + i)).join('')}</div>
          <h1><small>SCODE</small>WORDY</h1></div>
          <div class="joinbox"><div class="qrwrap"><div id="qr" class="qr"></div></div><div class="jtext"><span>Grab your phone and join</span><b class="bigcode">${S.code}</b><small>${esc(url.replace(/^https?:\/\//, ''))}</small></div></div>
          <div class="settings" id="settings"></div></div>
        <div class="lob-r"><div class="lr-head"><h3>THE PLAYERS</h3><span id="pcount"></span></div><div class="plist" id="plist"></div><button class="btn big" id="startbtn">DEAL THE CARDS</button><p class="hint" id="lhint"></p></div>`;
      try{ new QRCode($('#qr'), { text:url, width:180, height:180, colorDark:'#061226', colorLight:'#ffffff' }); }catch(e){ $('#qr').textContent = S.code; }
      $('#startbtn').onclick = () => Net.send({ t:'start' });
      lobbyUpdate(); return;
    }
    if(['play', 'challenge', 'chal_r'].includes(ph)){
      st.className = 'stage tablestage';
      st.innerHTML = `<div class="court"><div class="felt"><div class="feltlogo">WORDY</div></div><div class="rim"></div></div><div id="seats"></div>
        <div class="tcenter"><div class="pile deckpile" id="deckpile"><div class="stack">${backHTML()}${backHTML()}${backHTML()}${backHTML()}</div><label>DRAW</label></div>
        <div class="pile discpile" id="discpile"><div id="disctop"></div><label>DISCARD</label></div></div>
        <div class="turnbar" id="turnbar"></div><div id="overlay"></div>`;
      table(st, true);
      dealAnim();
      return;
    }
    if(ph === 'round_end'){ st.className = 'stage reveal'; Arena.setFocus(null); reveal(st); return; }
    if(ph === 'game_over'){ st.className = 'stage final'; Arena.setFocus(innerWidth / 2, innerHeight * .55); finale(st); return; }
  }
  function lobbyUpdate(){
    const pl = $('#plist'); if(!pl) return;
    $('#pcount').textContent = `${S.players.length} / 8`;
    const sig = JSON.stringify(S.players.map(p => [p.pid, p.photo, p.avatar, p.color, p.online]));
    if(pl.dataset.sig !== sig){
      const n0 = +(pl.dataset.n || 0); pl.dataset.sig = sig; pl.dataset.n = S.players.length;
      pl.innerHTML = S.players.map(p => `<div class="prow ${p.online ? '' : 'off'}" style="--c:${p.color}">${av(p)}<b>${esc(p.name)}</b></div>`).join('') || '<p class="hint">Scan the code to join!</p>';
      if(S.players.length > n0) Arena.burst(25);
    }
    $('#startbtn').disabled = S.players.length < 2;
    $('#lhint').textContent = S.players.length < 2 ? 'Need at least 2 players.' : `${S.players.length} players ready. Deal when everyone's in!`;
    const s = S.settings, two = S.players.length === 2;
    const seg = (k, vals, lab) => `<div class="seg">${vals.map(v => `<button data-k="${k}" data-v="${v}" class="${s[k] === v ? 'on' : ''}">${lab(v)}</button>`).join('')}</div>`;
    $('#settings').innerHTML = `<div class="set"><span>Turn timer</span>${seg('timer', [0, 30, 60, 90], v => v ? v + 's' : 'Off')}</div>
      <div class="set"><span>Hints per round</span>${seg('hints', [0, 1, 2, 3, 4, 5], v => v)}</div>
      <div class="set ${two ? '' : 'dim'}"><span>2-player bonus</span>${seg('bonus', ['longest', 'most'], v => v === 'longest' ? 'Longest word' : 'Most words')}</div>
      <p class="setnote">ENABLE dictionary · 172,823 words · challenges on · 8 rounds, 3 → 10 cards</p>`;
    $('#settings').querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const v = b.dataset.k === 'bonus' ? b.dataset.v : +b.dataset.v; Net.send({ t:'settings', s:{ [b.dataset.k]:v } }); });
  }
  function table(st, first){
    const n = S.players.length;
    const seats = $('#seats');
    const sig = JSON.stringify([S.players.map(p => [p.pid, p.cards, p.score, p.photo, p.online, p.laid.length, p.laid.map(w => w.status).join()]), S.turn, S.out, S.last_left, S.dealer, S.phase]);
    if(seats.dataset.sig !== sig){
      seats.dataset.sig = sig;
      seats.innerHTML = S.players.map((p, i) => {
        const pos = seatPos(i, n), turn = S.turn === p.pid && S.phase === 'play', out = S.out === p.pid, last = S.out && S.last_left.includes(p.pid);
        const cnt = Math.min(p.cards, 11);
        const fan = Array.from({ length:cnt }, (_, k) => `<i style="--r:${((k - (cnt - 1) / 2) * 6).toFixed(1)}deg;--y:${(Math.abs(k - (cnt - 1) / 2) * .12).toFixed(2)}vw"></i>`).join('');
        return `<div class="seat ${turn ? 'turn' : ''} ${out ? 'isout' : ''} ${p.online ? '' : 'off'} ${pos.y < 50 ? 'top' : ''}" data-pid="${p.pid}" style="left:${pos.x}%;top:${pos.y}%;--c:${p.color}">
          <div class="fan">${fan}</div>
          <div class="pod">${av(p, 'big')}<div class="nameplate"><b>${esc(p.name)}</b><span><em>${p.score}</em> PTS · ${p.cards} CARDS</span></div>${S.dealer === p.pid ? '<em class="dealer">D</em>' : ''}
            ${turn ? '<div class="brackets"><i></i><i></i><i></i><i></i></div>' : ''}</div>
          ${turn ? `<div class="clock"><span>ON THE CLOCK</span>${S.deadline ? '<i class="ctime"><em id="ctime"></em></i>' : ''}</div>` : out ? '<div class="tag out">WENT OUT</div>' : last ? '<div class="tag last">LAST TURN</div>' : ''}
          ${p.laid.length ? `<div class="laid">${p.laid.map(w => `<div class="lword ${w.status}">${w.cards.map(c => cardHTML(c, 'mini')).join('')}</div>`).join('')}</div>` : ''}
        </div>`;
      }).join('');
    }
    const cur = document.querySelector('.seat.turn .pod');
    if(cur){ const r = cur.getBoundingClientRect(); Arena.setFocus(r.left + r.width / 2, r.top + r.height / 2); } else Arena.setFocus(innerWidth / 2, innerHeight * .55);
    const dt = $('#disctop');
    if(!animating && dt){ const k = S.discard ? S.discard.id + ':' + S.discard_n : ''; if(dt.dataset.k !== k){ dt.dataset.k = k; dt.innerHTML = S.discard ? cardHTML(S.discard, 'big') : ''; } }
    const curP = P(S.turn), tb = $('#turnbar');
    if(S.phase === 'play' && curP){
      const what = S.step === 'draw' ? 'DRAWING' : S.out ? 'LAST TURN' : 'BUILDING WORDS';
      const k = curP.pid + what;
      if(tb.dataset.k !== k){ tb.dataset.k = k; tb.innerHTML = `<div class="tb" style="--c:${curP.color}">${av(curP)}<b>${esc(curP.name)}</b><span>${what}</span></div>`; }
    } else { tb.innerHTML = ''; tb.dataset.k = ''; }
    $('#deckpile').classList.toggle('live', S.phase === 'play' && S.step === 'draw');
    $('#discpile').classList.toggle('live', S.phase === 'play' && S.step === 'draw');
    overlay();
    if(!first) playEvents();
  }
  async function dealAnim(){
    const ev = (S.events || []).find(e => e.k === 'deal' && e.round === S.round);
    const fresh = ev && S.events[S.events.length - 1].seq === ev.seq && lastRoundShown !== S.round;
    lastSeq = Math.max(lastSeq, ...(S.events || []).map(e => e.seq), 0);
    if(!fresh) return;
    lastRoundShown = S.round;
    animating = true;
    stinger(S.round === S.rounds ? 'FINAL ROUND' : `ROUND ${S.round}`, `${S.size} cards each`);
    Arena.hype(2.2, 40);
    const seats = [...document.querySelectorAll('.seat')], deck = $('#deckpile');
    seats.forEach(s => s.querySelector('.fan').style.opacity = 0);
    $('#disctop').innerHTML = '';
    await wait(1400);
    for(let r = 0; r < S.size; r++){
      for(const s of seats){ fly(deck, s.querySelector('.pod'), null, 420, 'deal'); await wait(Math.max(22, 140 / seats.length)); }
    }
    await wait(450);
    document.querySelectorAll('.seat .fan').forEach(f => { f.style.opacity = 1; f.classList.add('fanin'); });
    animating = false;
    const dt = $('#disctop'); if(dt){ dt.innerHTML = S.discard ? cardHTML(S.discard, 'big flipin') : ''; dt.dataset.k = S.discard ? S.discard.id + ':' + S.discard_n : ''; }
  }
  function playEvents(){
    for(const e of S.events || []){
      if(e.seq <= lastSeq) continue;
      lastSeq = e.seq;
      const seat = document.querySelector(`.seat[data-pid="${e.pid}"] .pod`);
      if(e.k === 'draw' && seat){
        fly(e.src === 'discard' ? $('#discpile') : $('#deckpile'), seat, e.card, 700, e.src === 'discard' ? 'face' : 'back');
      } else if(e.k === 'discard' && seat){
        fly(seat, $('#discpile'), e.card, 720, 'flip');
      } else if(e.k === 'out'){
        const p = P(e.pid); stinger(`${p ? esc(p.name).toUpperCase() : ''} IS OUT!`, 'Everyone else gets one last turn', p && p.color);
        Arena.hype(4, 110, [255, 214, 120]);
      } else if(e.k === 'challenge'){
        const p = P(e.pid); stinger('CHALLENGE!', `${p ? p.name : 'Someone'} challenges ${e.word.toUpperCase()}`, '#ff4d5e'); Arena.hype(2.5, 80, [255, 90, 100]);
      } else if(e.k === 'laid'){ Arena.burst(30); }
      else if(e.k === 'reshuffle') toast('The discard pile was shuffled back into the deck');
    }
  }
  function fly(fromEl, toEl, c, ms = 650, kind = 'back'){
    if(!fromEl || !toEl) return;
    const a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect();
    const el = document.createElement('div'); el.className = 'flyer ' + kind;
    el.innerHTML = `<div class="fl-in"><div class="fl-front">${c ? cardHTML(c, 'big') : backHTML('big')}</div><div class="fl-back">${backHTML('big')}</div></div>`;
    document.body.appendChild(el);
    const w = el.offsetWidth, h = el.offsetHeight, sc = kind === 'deal' ? .45 : 1;
    const x0 = a.left + a.width / 2 - w / 2, y0 = a.top + a.height / 2 - h / 2, x1 = b.left + b.width / 2 - w / 2, y1 = b.top + b.height / 2 - h / 2;
    const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - innerHeight * .12;
    const endScale = toEl.closest('.seat') ? .35 : 1;
    const spin = kind === 'flip' ? [180, 0] : kind === 'face' ? [0, 0] : [180, 180];
    el.animate([
      { transform:`translate(${x0}px,${y0}px) scale(${kind === 'flip' ? .35 : sc})` },
      { transform:`translate(${mx}px,${my}px) scale(${1.15 * (kind === 'deal' ? .6 : 1)})`, offset:.5 },
      { transform:`translate(${x1}px,${y1}px) scale(${kind === 'flip' ? 1 : endScale})` }], { duration:ms, easing:'cubic-bezier(.45,.05,.25,1)', fill:'forwards' });
    el.querySelector('.fl-in').animate([{ transform:`rotateY(${spin[0]}deg) rotateZ(-14deg)` }, { transform:`rotateY(${(spin[0] + spin[1]) / 2}deg) rotateZ(8deg)`, offset:.55 }, { transform:`rotateY(${spin[1]}deg) rotateZ(0deg)` }],
      { duration:ms, easing:'cubic-bezier(.45,.05,.25,1)', fill:'forwards' });
    setTimeout(() => el.remove(), ms + 30);
    if(toEl.closest && toEl.closest('#discpile')){ animating = true; setTimeout(() => { animating = false; const dt = $('#disctop'); if(dt){ dt.dataset.k = S.discard ? S.discard.id + ':' + S.discard_n : ''; dt.innerHTML = S.discard ? cardHTML(S.discard, 'big land') : ''; } }, ms); }
  }
  function overlay(){
    const o = $('#overlay'); if(!o) return;
    if(!S.chal){ if(o.innerHTML) o.innerHTML = ''; o.dataset.k = ''; return; }
    const c = S.chal, p = P(c.pid), k = S.phase + c.pid + c.words.length;
    const words = c.words.map(w => { const ch = P(w.challenger);
      return `<div class="cword" data-i="${w.i}">${w.cards.map((cd, j) => cardHTML(cd, '', `style="animation-delay:${j * .06}s"`)).join('')}<em>${w.pts} PTS</em>${ch ? `<div class="chstamp" style="--c:${ch.color}">${av(ch)} CHALLENGED</div>` : ''}<div class="scan"></div></div>`; }).join('');
    if(S.phase === 'challenge'){
      if(o.dataset.k === k){
        o.querySelectorAll('.cword').forEach(el => { const w = c.words.find(x => x.i === +el.dataset.i), ch = w && P(w.challenger);
          if(ch && !el.querySelector('.chstamp')) el.insertAdjacentHTML('beforeend', `<div class="chstamp" style="--c:${ch.color}">${av(ch)} CHALLENGED</div>`); });
        const r = o.querySelector('.resp'); if(r) r.innerHTML = respHTML(); return;
      }
      o.dataset.k = k;
      o.innerHTML = `<div class="review"><div class="rv-bar"><span>WORD REVIEW</span><b>${av(p)} ${esc(p ? p.name : '')} ${c.going_out ? 'WENT OUT WITH' : 'LAID DOWN'}</b></div>
        <div class="cwords">${words}</div><div class="chq"><span>CHALLENGE WINDOW</span><i class="cring"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/><circle id="cringarc" cx="20" cy="20" r="17"/></svg><em id="cringn"></em></i></div>
        <div class="resp">${respHTML()}</div></div>`;
      return;
    }
    if(S.phase === 'chal_r' && o.dataset.k !== k){
      o.dataset.k = k;
      o.innerHTML = `<div class="review"><div class="rv-bar"><span>WORD REVIEW</span><b>📖 CHECKING THE DICTIONARY</b></div><div class="cwords checking">${words}</div><div class="verdicts" id="verdicts"></div></div>`;
      (c.results || []).forEach((r, i) => later(1400 + i * 3000, () => {
        const loser = P(r.loser), idx = c.words.findIndex(w => w.word === r.word), el = o.querySelectorAll('.cword')[idx];
        if(el){ el.classList.add(r.valid ? 'ok' : 'bad'); el.querySelector('.scan') && el.querySelector('.scan').remove(); el.insertAdjacentHTML('beforeend', `<div class="verdict ${r.valid ? 'ok' : 'bad'}">${r.valid ? 'VALID WORD' : 'NOT A WORD'}</div>`); }
        $('#verdicts').insertAdjacentHTML('beforeend', `<p class="${r.valid ? 'ok' : 'bad'}">${av(loser)} <b>${esc(loser ? loser.name : '')}</b> loses <b>${r.pts}</b> points</p>`);
        Arena.hype(2.5, 90, r.valid ? [80, 230, 150] : [255, 90, 100]);
      }));
    }
  }
  function respHTML(){
    const c = S.chal; if(!c) return '';
    return S.players.filter(p => p.pid !== c.pid).map(p => `<span class="${c.responded.includes(p.pid) ? 'done' : ''}">${av(p)}</span>`).join('');
  }
  function reveal(st){
    const R = S.result, rows = S.players.map(p => ({ p, r:R.res[p.pid] })).filter(x => x.r).sort((a, b) => b.r.total - a.r.total);
    const prevScores = Object.fromEntries(S.players.map(p => [p.pid, p.score - (R.res[p.pid] ? R.res[p.pid].total : 0)]));
    const out = P(R.out);
    st.innerHTML = `<div class="rhead"><div class="rh-tag">ROUND ${S.round} OF ${S.rounds}</div><h1>ROUND RESULTS</h1>${out ? `<span>${av(out)} ${esc(out.name)} went out first</span>` : ''}</div>
      <div class="rrows">${rows.map(({ p, r }) => `<div class="rrow" style="--c:${p.color}">
        <div class="rwho">${av(p, 'big')}<b>${esc(p.name)}</b></div>
        <div class="rwords">${r.words.map(w => `<div class="lword ${w.status}">${w.cards.map(c => cardHTML(c, 'sm')).join('')}<em>${w.status === 'invalid' ? '✗' : '+' + w.pts}</em></div>`).join('') || '<span class="none">No words</span>'}
          ${r.unused.length ? `<div class="lword unused">${r.unused.map(c => cardHTML(c, 'sm')).join('')}<em>−${r.up}</em></div>` : ''}</div>
        <div class="rbadges">${r.bonus.map(b => `<span class="bonus">${b === 'longest' ? 'LONGEST WORD' : 'MOST WORDS'} +10</span>`).join('')}${r.pen ? `<span class="pen">CHALLENGE −${r.pen}</span>` : ''}</div>
        <div class="rtotal"><b data-to="${r.total}">0</b></div></div>`).join('')}</div>
      <div class="rscore" id="rscore"></div>`;
    const els = [...st.querySelectorAll('.rrow')].reverse();
    els.forEach((el, i) => later(500 + i * 1000, () => {
      el.classList.add('in'); Arena.burst(18);
      const b = el.querySelector('.rtotal b'), to = +b.dataset.to, t0 = performance.now();
      const step = t => { const k = Math.min(1, (t - t0) / 900); b.textContent = (to > 0 ? '+' : '') + Math.round(to * (1 - Math.pow(1 - k, 3))); if(k < 1) requestAnimationFrame(step); };
      setTimeout(() => requestAnimationFrame(step), 400);
    }));
    later(700 + els.length * 1000 + 500, () => {
      Arena.hype(3, 90);
      const order = [...S.players].sort((a, b) => b.score - a.score), prevOrder = [...S.players].sort((a, b) => prevScores[b.pid] - prevScores[a.pid]);
      $('#rscore').innerHTML = `<div class="ls-head">STANDINGS</div>${order.map((p, k) => { const was = prevOrder.findIndex(x => x.pid === p.pid), mv = S.round > 1 ? was - k : 0;
        return `<div class="srow ${k === 0 ? 'first' : ''}" style="--c:${p.color};animation-delay:${k * .09}s"><span class="rk">${k + 1}</span>${av(p)}<b>${esc(p.name)}</b><em class="${mv > 0 ? 'up' : mv < 0 ? 'down' : ''}">${mv > 0 ? '▲' + mv : mv < 0 ? '▼' + (-mv) : '–'}</em><span class="pts">${p.score}</span></div>`; }).join('')}`;
      $('#rscore').classList.add('in');
    });
  }
  function finale(st){
    const order = [...S.players].sort((a, b) => b.score - a.score);
    const pod = [1, 0, 2].map(k => order[k] ? `<div class="pod3 p${k + 1}" style="--c:${order[k].color}">${av(order[k], 'huge')}<b>${esc(order[k].name)}</b><span>${order[k].score} PTS</span><div class="blk"><em>${k + 1}</em></div></div>` : '').join('');
    st.innerHTML = `<div class="champ"><small>SCODE WORDY CHAMPION</small><h1>${esc(order[0] ? order[0].name : '')}</h1></div><div class="fgrid"><div class="pods">${pod}</div>
      <div class="awards">${(S.awards || []).map((a, i) => { const p = P(a.pid); return `<div class="award" style="--c:${p ? p.color : '#fff'};animation-delay:${2 + i * .35}s"><span>${a.icon}</span><div><small>${a.title}</small><b>${p ? esc(p.name) : ''}</b><em>${esc(a.detail)}</em></div>${av(p)}</div>`; }).join('')}</div></div>
      <div class="rest">${order.slice(3).map((p, k) => `<span>${k + 4}. ${esc(p.name)} · ${p.score}</span>`).join('')}</div>`;
    stinger('GAME OVER', `${order[0] ? order[0].name : ''} wins SCODE Wordy`, '#ffc94a');
    later(1400, () => { Arena.hype(8, 140, [255, 214, 120]); Arena.confetti(320); });
  }
  function tick(){
    const l = left();
    const ct = $('#ctime'); if(ct && l != null){ const tot = S.settings.timer || 60; ct.style.width = Math.min(100, l / tot * 100) + '%'; ct.parentElement.classList.toggle('hot', l < 8); }
    const cr = $('#cringn'); if(cr && l != null){ cr.textContent = Math.ceil(l); const arc = $('#cringarc'); if(arc) arc.style.strokeDashoffset = (106.8 * (1 - Math.min(1, l / 10))).toFixed(1); }
  }
  return { build, render, tick };
})();

/* ================================================================== PHONE */
const Phone = (() => {
  let rows = [[]], active = 0, mode = null, sortMode = 0, hintIds = [], localOrder = null, dragging = null, dictOpen = false, dictLog = [], seenIds = null, outFx = false;
  const SORTS = ['A–Z', 'Vowels', 'Points'];
  const hand = () => (S && S.you ? S.you.hand : []);
  const byId = id => hand().find(c => c.id === id);
  function prune(){
    const ids = new Set(hand().map(c => c.id));
    rows = rows.map(r => r.filter(id => ids.has(id)));
    if(!rows.length) rows = [[]];
    if(active >= rows.length) active = rows.length - 1;
    hintIds = hintIds.filter(id => ids.has(id));
    if(localOrder){ localOrder = localOrder.filter(id => ids.has(id)); hand().forEach(c => { if(!localOrder.includes(c.id)) localOrder.push(c.id); }); }
  }
  const ordered = () => { const h = hand(); return localOrder ? localOrder.map(byId).filter(Boolean) : h; };
  const inRows = () => new Set(rows.flat());
  const word = r => r.map(id => (byId(id) || { l:'' }).l).join('').toLowerCase();
  const pts = r => r.reduce((t, id) => t + ((byId(id) || {}).p || 0), 0);

  function render(prev){
    const root = $('#app');
    if(!me || !S || !P(me)){
      if(root.dataset.v === 'join') return; root.dataset.v = 'join';
      root.innerHTML = `<div class="pjoin"><div class="hfan small">${['W', 'O', 'R', 'D', 'Y'].map((l, i) => cardHTML({ id:i, l, p:[10, 2, 5, 5, 4][i] }, 'fan' + i)).join('')}</div>
        <h1>SCODE <b>WORDY</b></h1><p>Room <b>${esc(code || '')}</b></p>
        <form id="jf"><input id="jn" maxlength="14" placeholder="Your name" autocomplete="off" enterkeyhint="go"><button class="btn big">JOIN THE TABLE</button></form><small class="pow">Powered by SCODE</small></div>`;
      $('#jf').onsubmit = e => { e.preventDefault(); const n = $('#jn').value.trim(); if(n) Net.send({ t:'join', code, name:n }); };
      return;
    }
    if(dragging) return;
    prune();
    const ph = S.phase;
    if(prev && prev.round !== S.round){ rows = [[]]; active = 0; localOrder = null; hintIds = []; mode = null; seenIds = null; outFx = false; }
    if(mode === 'pick' && !(S.you.myturn && S.step === 'discard')) mode = null;
    root.dataset.v = ph;
    const p = P(me);
    const ids = hand().map(c => c.id), fresh = seenIds ? ids.filter(i => !seenIds.includes(i)) : [];
    seenIds = ids;
    root.innerHTML = `<header class="ptop" style="--c:${p.color}">${av(p)}<div class="who"><b>${esc(p.name)}</b><span>${ph === 'lobby' ? 'IN THE LOBBY' : `ROUND ${S.round}/${S.rounds} · ${S.size} CARDS`}</span></div>
        <div class="pscore"><small>PTS</small><b>${p.score}</b></div><button class="dictbtn" id="dictbtn" aria-label="Dictionary">${dictIcon()}</button></header>
      <main id="pmain" class="pmain"></main>${dictOpen ? dictHTML() : ''}`;
    $('#dictbtn').onclick = () => { dictOpen = !dictOpen; render(); if(dictOpen) setTimeout(() => $('#dq') && $('#dq').focus(), 60); };
    if(dictOpen) bindDict();
    const m = $('#pmain');
    if(ph === 'lobby') return lobby(m, p);
    if(ph === 'round_end') return roundEnd(m, p);
    if(ph === 'game_over') return gameOver(m, p);
    play(m, p, fresh, prev);
  }
  const dictIcon = () => `<svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M4 21.5A2.5 2.5 0 0 1 6.5 19H20v3H6.5A2.5 2.5 0 0 1 4 21.5zM9 7h7M9 11h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
  function lobby(m, p){
    const taken = new Set(S.players.filter(q => q.pid !== me).map(q => q.avatar)), takenC = new Set(S.players.filter(q => q.pid !== me).map(q => q.color));
    m.innerHTML = `<div class="lobbyp">
      <label class="photo" style="--c:${p.color}">${av(p, 'xl')}<input type="file" accept="image/*" id="photoin"><span>${p.photo ? 'Change photo' : '📷 Add your photo'}</span></label>
      ${p.photo ? '<button class="linkbtn" id="photoclr">Remove photo</button>' : ''}
      <div class="lsec"><h3>OR PICK AN ICON</h3><div class="avgrid">${S.avatars.map(a => `<button data-a="${a}" class="${a === p.avatar ? 'sel' : ''}" ${taken.has(a) ? 'disabled' : ''}>${a}</button>`).join('')}</div></div>
      <div class="lsec"><h3>YOUR COLOUR</h3><div class="colgrid">${S.colors.map(c => `<button data-c="${c}" style="--c:${c}" class="${c === p.color ? 'sel' : ''}" ${takenC.has(c) ? 'disabled' : ''}></button>`).join('')}</div></div>
      <div class="howto"><h3>HOW TO PLAY</h3><ol><li>On your turn, <b>draw</b> from the deck or the discard, then <b>discard</b> one card.</li><li>Tap cards to <b>build words</b> anytime. Green means it's in the dictionary.</li><li>Every card but one in words? <b>Go out!</b> Everyone else gets one last turn.</li><li>Unused cards subtract. +10 for the longest word and for the most words.</li></ol></div>
      <div class="waitcard"><span class="dots"><i></i><i></i><i></i></span> Waiting for the host to deal</div></div>`;
    $('#photoin').onchange = e => { const f = e.target.files && e.target.files[0]; if(f) photo(f); };
    const pc = $('#photoclr'); if(pc) pc.onclick = e => { e.preventDefault(); Net.send({ t:'photo_clear' }); };
    m.querySelectorAll('[data-a]').forEach(b => b.onclick = () => Net.send({ t:'profile', avatar:b.dataset.a }));
    m.querySelectorAll('[data-c]').forEach(b => b.onclick = () => Net.send({ t:'profile', color:b.dataset.c }));
  }
  function photo(file){
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = 200;
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 200, 200);
      URL.revokeObjectURL(url);
      Net.send({ t:'photo', data:c.toDataURL('image/jpeg', .82) }); toast('📷 Photo added!');
    };
    img.onerror = () => toast('That photo didn\'t work. Try another.');
    img.src = url;
  }
  function play(m, p, fresh, prev){
    const y = S.you, myturn = y.myturn, step = S.step, cur = P(S.turn), last = !!S.out, used = inRows();
    let status, cls = '';
    if(S.phase === 'challenge'){ status = S.chal.pid === me ? 'WAITING FOR CHALLENGES…' : `${esc(P(S.chal.pid).name.toUpperCase())} LAID WORDS`; cls = 'warn'; }
    else if(S.phase === 'chal_r'){ status = 'CHECKING THE DICTIONARY…'; cls = 'warn'; }
    else if(myturn && step === 'draw'){ status = 'YOUR TURN · DRAW A CARD'; cls = 'go'; }
    else if(myturn && mode === 'pick'){ status = 'TAP A CARD TO DISCARD'; cls = 'go pick'; }
    else if(myturn){ status = last ? 'LAST TURN · LAY WORDS & DISCARD' : 'DISCARD OR GO OUT'; cls = 'go'; }
    else status = cur ? `${esc(cur.name.toUpperCase())}'S TURN` : '';
    const others = S.players.filter(q => q.pid !== me);
    const live = myturn && step === 'draw' && S.phase === 'play';
    m.innerHTML = `<div class="opps">${others.map(q => `<div class="opp ${S.turn === q.pid && S.phase === 'play' ? 'turn' : ''} ${S.out === q.pid ? 'isout' : ''}" style="--c:${q.color}">${av(q)}<div><b>${esc(q.name)}</b><span>${q.cards} cards · ${q.score}</span></div></div>`).join('')}</div>
      <div class="status ${cls}"><span>${status}</span>${S.deadline && S.phase === 'play' ? '<i class="ptime"><em id="ptime"></em></i>' : ''}</div>
      <div class="tablebar ${live ? 'live' : ''}">
        <button class="pdeck" id="pdeck" ${live ? '' : 'disabled'}><div class="pstack">${backHTML('pbig')}${backHTML('pbig')}</div><span>DRAW · ${S.deck}</span></button>
        <div class="tb-mid">${S.out ? `<b class="outflag">${esc((P(S.out) || {}).name || '')} WENT OUT</b>${last && S.last_left.includes(me) ? '<small>Your last turn!</small>' : ''}` : `<small>${live ? 'PICK ONE' : ''}</small>`}</div>
        <button class="pdisc" id="pdisc" ${live && S.discard ? '' : 'disabled'}>${S.discard ? cardHTML(S.discard, 'pbig') : '<div class="card empty pbig"></div>'}<span>TAKE DISCARD</span></button>
      </div>
      <section class="builder" id="builder">${rows.map((r, i) => rowHTML(r, i)).join('')}
      <div class="btools"><button id="addrow" ${rows[rows.length - 1].length ? '' : 'disabled'}><b>＋</b>Word</button><button id="hintbtn" ${y.hints > 0 ? '' : 'disabled'}><b>💡</b>Hint ${y.hints}</button><button id="sortbtn"><b>⇅</b>${SORTS[sortMode]}</button><button id="clearrows"><b>↺</b>Reset</button></div></section>
      <section class="tray"><div class="hand ${mode === 'pick' ? 'picking' : ''}" id="hand">${ordered().filter(c => !used.has(c.id)).map(c => cardHTML(c, 'h' + (hintIds.includes(c.id) ? ' hinted' : '') + (fresh.includes(c.id) ? ' arrive' : ''))).join('')}</div></section>
      <div class="actions" id="actions">${actionsHTML(myturn, step, last)}</div>
      ${S.phase === 'challenge' && S.chal.pid !== me ? chalHTML() : ''}${S.phase === 'chal_r' ? chalResHTML() : ''}`;
    bindPlay(myturn, step, last);
    refreshChecks();
    if(S.out === me && !outFx){ outFx = true; phoneStinger("YOU'RE OUT!", 'Everyone else gets one last turn'); }
    if(prev && prev.phase === 'play' && myturn && !(prev.you && prev.you.myturn)) buzz([18, 60, 18]);
  }
  function phoneStinger(t, s){
    const d = document.createElement('div'); d.className = 'pstinger'; d.innerHTML = `<div><b>${t}</b><span>${s}</span></div>`;
    document.body.appendChild(d); setTimeout(() => d.remove(), 2400); buzz([30, 50, 60]);
  }
  function rowHTML(r, i){
    const w = word(r), ok = r.length >= 2 ? Dict.ok(w) : undefined;
    return `<div class="wrow ${i === active ? 'active' : ''} ${r.length < 2 ? '' : ok === true ? 'good' : ok === false ? 'bad' : 'checking'}" data-row="${i}">
      <span class="wnum">${i + 1}</span>
      <div class="wcards">${r.length ? r.map(id => cardHTML(byId(id), 'w')).join('') : `<span class="wph">${i === active ? 'Tap cards below to spell a word' : 'Empty word'}</span>`}</div>
      <div class="wmeta">${r.length >= 2 ? `<b class="vchk"></b><span>${pts(r)}</span>` : ''}</div>
      ${rows.length > 1 || r.length ? `<button class="wdel" data-del="${i}" aria-label="Remove word">×</button>` : ''}</div>`;
  }
  function actionsHTML(myturn, step, last){
    if(S.phase !== 'play' || !myturn) return `<p class="idle">${S.phase === 'play' ? 'Organize your hand and test words while you wait' : ''}</p>`;
    if(step === 'draw') return `<p class="idle up">↑ Tap the <b>draw pile</b> or the <b>discard</b></p>`;
    if(mode === 'pick') return `<button class="btn ghost big" id="cancelpick">Cancel</button>`;
    const h = hand(), used = inRows(), leftover = h.filter(c => !used.has(c.id)), full = rows.filter(r => r.length);
    const canOut = !last && full.length && full.every(r => r.length >= 2) && leftover.length === 1;
    if(last) return `<button class="btn big" id="laybtn">${full.length ? `LAY ${full.length} WORD${full.length > 1 ? 'S' : ''} & DISCARD` : 'DISCARD (NO WORDS)'}</button>`;
    return `<button class="btn ghost big" id="discbtn">DISCARD</button><button class="btn big out ${canOut ? 'ready' : 'dim'}" id="outbtn">${canOut ? `GO OUT <span>discards ${leftover[0].l}</span>` : 'GO OUT'}</button>`;
  }
  function chalHTML(){
    const c = S.chal, mine = c.responded.includes(me), p = P(c.pid);
    return `<div class="sheet chalsheet"><div class="grab"></div><h3>${av(p)} ${esc(p.name)} ${c.going_out ? 'went out!' : 'laid words'}</h3><p class="muted">Think a word isn't real? Challenge it. If you're wrong, <b>you</b> lose its points. Check it in the dictionary first.</p>
      ${c.words.map(w => `<div class="cw"><div class="cwc">${w.cards.map(cd => cardHTML(cd, 'w')).join('')}</div><span class="cwp">${w.pts}</span>
        ${w.challenger ? `<em>${esc((P(w.challenger) || {}).name || '')} challenged</em>` : mine ? '' : `<button class="btn chbtn" data-ch="${w.i}">CHALLENGE</button>`}</div>`).join('')}
      ${mine ? '<div class="waitcard">✔ Got it. Waiting for the others…</div>' : '<button class="btn ghost big" id="passbtn">NO CHALLENGE</button>'}<div class="ptimer"><em id="ctime"></em></div></div>`;
  }
  function chalResHTML(){
    const r = (S.chal.results || []);
    return `<div class="sheet"><div class="grab"></div><h3>📖 The dictionary says…</h3>${r.map(x => { const l = P(x.loser); return `<p class="cres ${x.valid ? 'ok' : 'bad'}"><b>${esc(x.word.toUpperCase())}</b> ${x.valid ? 'is a word' : 'is not a word'}<span>${l ? esc(l.name) : ''} −${x.pts}</span></p>`; }).join('')}<p class="muted center">Watch the TV!</p></div>`;
  }
  function bindPlay(myturn, step, last){
    $('#pdeck').onclick = () => { Net.send({ t:'draw', src:'deck' }); buzz(); $('#pdeck').classList.add('tap'); };
    $('#pdisc').onclick = () => { Net.send({ t:'draw', src:'discard' }); buzz(); $('#pdisc').classList.add('tap'); };
    $('#addrow').onclick = () => { rows.push([]); active = rows.length - 1; render(); };
    $('#clearrows').onclick = () => { rows = [[]]; active = 0; render(); };
    $('#hintbtn').onclick = () => Net.send({ t:'hint' });
    $('#sortbtn').onclick = () => { sortMode = (sortMode + 1) % 3; applySort(); render(); };
    document.querySelectorAll('.wrow').forEach(el => el.addEventListener('click', e => {
      const cd = e.target.closest('.card'), del = e.target.closest('[data-del]'), i = +el.dataset.row;
      if(del){ rows.splice(+del.dataset.del, 1); if(!rows.length) rows = [[]]; active = Math.min(active, rows.length - 1); return render(); }
      if(cd){ rows[i] = rows[i].filter(x => x !== +cd.dataset.id); active = i; buzz(6); return render(); }
      active = i; render();
    }));
    $('#hand').querySelectorAll('.card').forEach(el => dragOrTap(el, () => {
      const id = +el.dataset.id;
      if(mode === 'pick'){
        mode = null;
        flyToDiscard(el);
        if(last){
          const words = rows.filter(r => r.length);
          if(words.some(r => r.length < 2)) return toast('Each word needs at least 2 cards');
          Net.send({ t:'lay', words, card:id });
        } else Net.send({ t:'discard', card:id });
        buzz(20); return;
      }
      rows[active].push(id); buzz(6); render();
    }));
    const disc = $('#discbtn'); if(disc) disc.onclick = () => { mode = 'pick'; render(); };
    const lay = $('#laybtn'); if(lay) lay.onclick = () => {
      const words = rows.filter(r => r.length);
      if(words.some(r => r.length < 2)) return toast('Each word needs at least 2 cards');
      const left = hand().filter(c => !inRows().has(c.id));
      if(left.length === 1){ Net.send({ t:'lay', words, card:left[0].id }); buzz(20); return; }
      mode = 'pick'; render();
    };
    const cp = $('#cancelpick'); if(cp) cp.onclick = () => { mode = null; render(); };
    const out = $('#outbtn'); if(out) out.onclick = () => {
      const h = hand(), used = inRows(), leftover = h.filter(c => !used.has(c.id)), full = rows.filter(r => r.length);
      if(!full.length) return toast('Build words with your cards first');
      if(full.some(r => r.length < 2)) return toast('Each word needs at least 2 cards');
      if(leftover.length !== 1) return toast(leftover.length ? `Put ${leftover.length - 1} more card${leftover.length > 2 ? 's' : ''} into words. Keep exactly 1 to discard.` : 'Keep exactly 1 card out of your words to discard');
      const bad = full.filter(r => Dict.ok(word(r)) === false);
      if(bad.length && !confirm(`Bluff? ${bad.map(r => word(r).toUpperCase()).join(', ')} isn't in the dictionary. Anyone can challenge it and you'd lose its points. Go out anyway?`)) return;
      Net.send({ t:'lay', words:full, card:leftover[0].id }); buzz(30);
    };
    document.querySelectorAll('[data-ch]').forEach(b => b.onclick = () => { Net.send({ t:'challenge', i:+b.dataset.ch }); buzz(30); });
    const pass = $('#passbtn'); if(pass) pass.onclick = () => Net.send({ t:'pass' });
  }
  function flyToDiscard(el){
    const a = el.getBoundingClientRect(), t = $('#pdisc'); if(!t) return; const b = t.getBoundingClientRect();
    const g = el.cloneNode(true); g.className += ' ghost'; document.body.appendChild(g);
    g.animate([{ transform:`translate(${a.left}px,${a.top}px)` }, { transform:`translate(${b.left + b.width / 2 - a.width / 2}px,${b.top + 6}px) rotate(12deg) scale(.9)` }], { duration:380, easing:'cubic-bezier(.4,0,.2,1)', fill:'forwards' });
    setTimeout(() => g.remove(), 400);
  }
  function dragOrTap(el, onTap){
    let sx, sy, moved = false, ghost = null, pid = null;
    el.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; moved = false; pid = e.pointerId; try{ el.setPointerCapture(pid); }catch(x){} });
    el.addEventListener('pointermove', e => {
      if(pid !== e.pointerId) return;
      if(!moved && Math.hypot(e.clientX - sx, e.clientY - sy) > 10){
        moved = true; dragging = true; el.classList.add('lifting');
        ghost = el.cloneNode(true); ghost.className += ' ghost'; document.body.appendChild(ghost); buzz(8);
      }
      if(moved && ghost){
        ghost.style.transform = `translate(${e.clientX - ghost.offsetWidth / 2}px, ${e.clientY - ghost.offsetHeight * .75}px) rotate(5deg) scale(1.15)`;
        const sibs = [...el.parentElement.children].filter(c => c !== el);
        const target = sibs.find(c => { const r = c.getBoundingClientRect(); return e.clientY < r.bottom && e.clientY > r.top && e.clientX < r.left + r.width / 2; });
        if(target) el.parentElement.insertBefore(el, target);
        else { const lastEl = sibs[sibs.length - 1], r = lastEl && lastEl.getBoundingClientRect(); if(r && (e.clientY > r.bottom || (e.clientY > r.top && e.clientX > r.right))) el.parentElement.appendChild(el); }
      }
    });
    const end = () => {
      if(pid === null) return; pid = null;
      if(moved){
        ghost && ghost.remove(); ghost = null; el.classList.remove('lifting');
        const vis = [...$('#hand').children].map(c => +c.dataset.id), used = [...inRows()];
        localOrder = vis.concat(used.filter(id => !vis.includes(id)));
        Net.send({ t:'order', ids:localOrder });
        dragging = false; setTimeout(render, 0);
      } else onTap();
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  function applySort(){
    const h = [...hand()];
    const f = [(a, b) => a.l.localeCompare(b.l), (a, b) => (VOWELS.has(b.l) - VOWELS.has(a.l)) || a.l.localeCompare(b.l), (a, b) => b.p - a.p || a.l.localeCompare(b.l)][sortMode];
    localOrder = h.sort(f).map(c => c.id);
    Net.send({ t:'order', ids:localOrder });
  }
  function refreshChecks(){
    if(!S || !S.you) return;
    Dict.ask(rows.filter(r => r.length >= 2).map(word));
    document.querySelectorAll('.wrow').forEach(el => {
      const r = rows[+el.dataset.row]; if(!r || r.length < 2) return;
      const ok = Dict.ok(word(r)), was = el.classList.contains('good');
      el.classList.toggle('good', ok === true); el.classList.toggle('bad', ok === false); el.classList.toggle('checking', ok === undefined);
      if(ok === true && !was){ el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); }
    });
    const ol = $('#dlog'); if(ol) ol.innerHTML = dictLogHTML();
  }
  function onHint(m){
    if(m.none) return toast(m.msg);
    hintIds = m.cards;
    toast(`💡 Try <b>${esc(m.word.toUpperCase())}</b> · ${m.pts} pts <button class="tbtn" id="usehint">Use it</button>`, 6000);
    setTimeout(() => { const u = $('#usehint'); if(u) u.onclick = () => { const set = new Set(m.cards); rows = rows.map(r => r.filter(id => !set.has(id))); if(rows[active].length){ rows.push([]); active = rows.length - 1; } rows[active] = [...m.cards]; hintIds = []; $('#toast').hidden = true; render(); }; }, 30);
    render();
  }
  function dictHTML(){
    return `<div class="sheet dict"><div class="grab"></div><div class="dhead"><h3>Dictionary</h3><button id="dclose">Done</button></div>
      <form id="df"><input id="dq" placeholder="Type a word to check" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="search"><button class="btn">Check</button></form>
      <ul id="dlog">${dictLogHTML()}</ul><p class="muted small">ENABLE word list · 172,823 words · no proper nouns, abbreviations, prefixes, suffixes or hyphenated words</p></div>`;
  }
  function dictLogHTML(){
    return dictLog.map(w => { const ok = Dict.ok(w); return `<li class="${ok === true ? 'ok' : ok === false ? 'bad' : ''}"><b>${esc(w.toUpperCase())}</b><span>${ok === true ? '✓ Allowed' : ok === false ? '✗ Not a word' : '…'}</span></li>`; }).join('') || '<li class="empty">Words you check show up here</li>';
  }
  function bindDict(){
    $('#dclose').onclick = () => { dictOpen = false; render(); };
    $('#df').onsubmit = e => { e.preventDefault(); const w = $('#dq').value.toLowerCase().replace(/[^a-z]/g, ''); if(!w) return;
      dictLog = [w, ...dictLog.filter(x => x !== w)].slice(0, 12); Dict.ask([w]); $('#dq').value = ''; $('#dlog').innerHTML = dictLogHTML(); };
  }
  function roundEnd(m, p){
    const r = S.result.res[me]; if(!r){ m.innerHTML = '<div class="lookcard"><b>Watch the TV!</b></div>'; return; }
    const rank = [...S.players].sort((a, b) => b.score - a.score).findIndex(x => x.pid === me) + 1;
    m.innerHTML = `<div class="rend"><div class="rcard" style="--c:${p.color}"><small>ROUND ${S.round} · YOU SCORED</small><b class="${r.total < 0 ? 'neg' : ''}">${r.total > 0 ? '+' : ''}${r.total}</b>
      <ul>${r.words.map(w => `<li class="${w.status}"><span>${esc(w.word.toUpperCase())}</span><em>${w.status === 'invalid' ? '✗ challenged' : '+' + w.pts}</em></li>`).join('')}
      ${r.unused.length ? `<li class="unused"><span>Unused: ${r.unused.map(c => c.l).join(' ')}</span><em>−${r.up}</em></li>` : ''}
      ${r.bonus.map(b => `<li class="bonus"><span>${b === 'longest' ? 'Longest word' : 'Most words'}</span><em>+10</em></li>`).join('')}
      ${r.pen ? `<li class="invalid"><span>Lost a challenge</span><em>−${r.pen}</em></li>` : ''}</ul>
      <div class="rk">You're <b>${ord(rank)}</b> with ${p.score} pts</div></div><p class="muted center">${S.round >= S.rounds ? 'Final results are coming…' : `Next round: ${S.size + 1} cards each`}</p></div>`;
  }
  function gameOver(m, p){
    const order = [...S.players].sort((a, b) => b.score - a.score), rank = order.findIndex(x => x.pid === me) + 1;
    const mine = (S.awards || []).filter(a => a.pid === me);
    m.innerHTML = `<div class="rend"><div class="rcard final" style="--c:${p.color}"><small>FINAL POSITION</small><b>${ord(rank)}</b><div class="rk">${p.score} points</div>
      ${mine.map(a => `<div class="maward">${a.icon} <b>${a.title}</b><span>${esc(a.detail)}</span></div>`).join('')}</div><p class="muted center">Thanks for playing SCODE Wordy!</p></div>`;
    if(rank === 1 && !outFx){ outFx = true; phoneStinger('YOU WIN!', 'SCODE Wordy champion'); }
  }
  function tick(){
    const l = left();
    const pt = $('#ptime'); if(pt && l != null){ pt.style.width = Math.min(100, l / (S.settings.timer || 60) * 100) + '%'; pt.parentElement.classList.toggle('hot', l < 8); }
    const ct = $('#ctime'); if(ct && l != null) ct.style.width = Math.min(100, l / 10 * 100) + '%';
  }
  function buzz(ms = 12){ try{ navigator.vibrate && navigator.vibrate(ms); }catch(e){} }
  return { render, tick, refreshChecks, onHint };
})();

boot();
