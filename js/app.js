/* Formula D · SCODE — home, phone controller, host console and TV screen. */
(() => {
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const PARTS = [['tires','Tires'],['brakes','Brakes'],['gearbox','Gearbox'],['body','Body'],['engine','Engine'],['handling','Handling']];
const PART_COL = { tires:'#2f8fe0', brakes:'#26b5c9', gearbox:'#2fa65a', body:'#efc22e', engine:'#ff8a1f', handling:'#9b5de5', all:'#ffd23a' };
const CAR_COLORS = ['#2f8fe0','#e0453a','#2e9e57','#efc22e','#eef1f5','#ff8a1f','#9b5de5','#ff5fa2','#22c7c7','#3a3f4b'];
const GEARCOL = { 1:'#f2c200', 2:'#ff8a1f', 3:'#e3262e', 4:'#2e9e57', 5:'#8e44c9', 6:'#2f6fe0', black:'#16181d' };
const LAP_SPACES = 168;

let S = null;
let clockOffset = 0;   // server time − local time            // latest room state from the server
let role = null;         // 'home' | 'player' | 'host' | 'tv'
let roomCode = null;
let lastEv = 0;

document.getElementById('verText').textContent = GAME_NAME + ' ' + GAME_VERSION;

/* ------------------------------------------------------------------ helpers */
function toast(msg, info){
  const t = document.createElement('div'); t.className = 'toast' + (info ? ' info' : ''); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3400);
}
function player(pid){ return S && S.players.find(p => p.pid === pid); }
function photoUrl(p){ return p && p.photo && Server.base ? `${Server.base}/api/photo?room=${S.code}&pid=${p.pid}&v=${p.photo}` : ''; }
function phStyle(p){ const u = photoUrl(p); return `background-image:${u ? `url('${u}')` : 'none'};border-color:${p ? p.color : '#444'}`; }
function initials(p){ return p ? esc(p.number) : ''; }
function teamName(i){ return S && i != null && S.teams[i] ? S.teams[i].name : ''; }
function sheet(title, html){
  const root = $('#sheetRoot');
  root.innerHTML = `<div class="sheet"><div class="box"><div class="head"><h2 class="grow">${esc(title)}</h2><button class="btn sm" id="sheetClose">Close</button></div><div class="body">${html}</div></div></div>`;
  $('#sheetClose').onclick = () => root.innerHTML = '';
  root.firstChild.addEventListener('click', e => { if(e.target === root.firstChild) root.innerHTML = ''; });
}
function lapOf(car, laps){ return Math.max(1, Math.min(laps, car.crossings || 0)); }
function sortCars(st){
  const r = st.race; if(!r) return [];
  return st.players.filter(p => r.cars[p.pid]).sort((a, b) => {
    const A = r.cars[a.pid], B = r.cars[b.pid];
    const ka = A.status === 'out' ? -1e6 + (A.dist || 0) : (A.status === 'finished' ? 1e6 - A.rank : A.dist);
    const kb = B.status === 'out' ? -1e6 + (B.dist || 0) : (B.status === 'finished' ? 1e6 - B.rank : B.dist);
    return kb - ka;
  });
}
function wpText(car){ if(!car || !car.wp) return ''; if(car.wp.all != null) return `${car.wp.all} WP`; const tot = PARTS.reduce((a, [k]) => a + Math.max(0, car.wp[k]), 0); return `${tot} WP · tires ${Math.max(0, car.wp.tires)}`; }
function costText(cost){
  const e = Object.entries(cost || {}).filter(([, v]) => v);
  if(!e.length) return '';
  return e.map(([k, v]) => `−${v} ${k === 'all' ? 'WP' : k}`).join(', ');
}
function wpShort(car){ if(!car || !car.wp) return ''; if(car.wp.all != null) return `${car.wp.all} WP`; return `${PARTS.reduce((a, [k]) => a + Math.max(0, car.wp[k]), 0)} WP`; }
function setHash(h){ if(location.hash !== h) history.replaceState(null, '', h || location.pathname); }

/* ------------------------------------------------------------------ sounds (TV) */
const Sound = (() => {
  const files = { start:'start', crash:'crash', crash2:'crash2', cheer:'cheer', car:'car', radio:'radio', amb:'ambience', flyby:'flyby', crowd:'crowd' };
  const a = {}; let on = false;
  function unlock(){ on = true; for(const k in files){ a[k] = new Audio(`assets/sounds/${files[k]}.mp3`); a[k].preload = 'auto'; } a.amb.loop = true; a.amb.volume = .1; a.amb.play().catch(() => {}); }
  function play(k, vol = .8, max = 0){
    if(!on || !a[k]) return;
    try{ const s = a[k].cloneNode(); s.volume = Math.min(1, vol * .6); s.play().catch(() => {}); if(max) setTimeout(() => { s.pause(); }, max); }catch(e){}
  }
  let ctx = null;
  function tick(freq = 880){
    if(!on) return;
    try{ ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = freq; o.type = 'square'; g.gain.setValueAtTime(.06, ctx.currentTime); g.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + .09);
      o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + .1); }catch(e){}
  }
  return { unlock, play, tick, get on(){ return on; } };
})();
window.Sound = Sound;

/* ------------------------------------------------------------------ no accidental page zoom (iPhone ignores user-scalable=no) */
['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive:false }));
document.addEventListener('touchmove', e => { if(e.touches.length > 1 && !(e.target.closest && e.target.closest('#pBoard, .board'))) e.preventDefault(); }, { passive:false });
let lastTouchEnd = 0;
document.addEventListener('touchend', e => { const n = Date.now(); if(n - lastTouchEnd < 320 && !(e.target.closest && e.target.closest('input, textarea'))) e.preventDefault(); lastTouchEnd = n; }, { passive:false });

/* ------------------------------------------------------------------ network */
const Net = (() => {
  let ws = null, ready = false, retry = 0, queue = [];
  function url(){ return Server.base.replace(/^http/, 'ws') + '/ws'; }
  let opening = false;
  async function open(){
    if(opening || (ws && ws.readyState <= 1)) return;
    opening = true;
    if(!Server.base && !(await Server.connect())){ opening = false; setTimeout(open, 5000); return; }
    opening = false;
    if(!Server.base && !(await Server.connect())){ setTimeout(open, 5000); return; }
    try{ ws = new WebSocket(url()); }catch(e){ return setTimeout(open, 3000); }
    const me = ws;
    ws.onopen = () => { if(ws !== me) return; ready = true; retry = 0; lastMsg = Date.now(); identify(); queue.splice(0).forEach(send); };
    ws.onmessage = e => { if(ws !== me) return; lastMsg = Date.now(); let m; try{ m = JSON.parse(e.data); }catch(x){ return; } if(m.t === 'pong') return; onMessage(m); };
    ws.onclose = () => { if(ws !== me) return; ready = false; setTimeout(() => { if(Server.base) open(); else Server.connect().then(open); }, Math.min(8000, 1000 * ++retry)); };
  }
  // keep-alive: phones that sleep can leave a dead connection that never closes. Ping, and reconnect at once if it's gone quiet.
  let lastMsg = Date.now();
  function revive(){
    if(!ws) return open();
    if(ws.readyState !== 1 || Date.now() - lastMsg > 20000){
      const old = ws; ws = null; ready = false;
      try{ old.onclose = old.onmessage = old.onopen = null; old.close(); }catch(e){}
      retry = 0; open();
    }
  }
  setInterval(() => { if(ready && ws && ws.readyState === 1){ try{ ws.send('{"t":"ping"}'); }catch(e){} } revive(); }, 8000);
  document.addEventListener('visibilitychange', () => { if(!document.hidden){ if(ready && ws && ws.readyState === 1) ws.send('{"t":"ping"}'); setTimeout(revive, 1500); } });
  window.addEventListener('online', () => setTimeout(revive, 500));
  window.addEventListener('pageshow', () => setTimeout(revive, 500));
  function send(m){ if(ready && ws.readyState === 1){ if(roomCode && !m.code) m.code = roomCode; ws.send(JSON.stringify(m)); } else queue.push(m); }
  function identify(){
    if(role === 'host'){
      const h = store.get('host', null);
      if(h && h.code === roomCode) ws.send(JSON.stringify({ t:'host', code:h.code, key:h.key }));
    } else if(role === 'tv'){
      ws.send(JSON.stringify({ t:'watch', code:roomCode }));
    } else if(role === 'player'){
      const c = store.get('seat', null);
      if(c && c.code === roomCode) ws.send(JSON.stringify({ t:'rejoin', code:c.code, pid:c.pid, key:c.key }));
    }
  }
  return { open, send, get ready(){ return ready; } };
})();

function onMessage(m){
  if(m.t === 'state'){ S = m.s; clockOffset = S.now - Date.now(); render(); }
  else if(m.t === 'hosting'){ roomCode = m.code; store.set('host', { code:m.code, key:m.key }); setHash('#host/' + m.code); }
  else if(m.t === 'joined'){ roomCode = m.code; store.set('seat', { code:m.code, pid:m.pid, key:m.key }); setHash('#play/' + m.code); Phone.me = m.pid; }
  else if(m.t === 'error'){
    if(m.code === 'norejoin'){ store.remove('seat'); Phone.me = null; render(); }
    if(m.code === 'tvbusy' && role === 'player'){ Phone.unroll(); }
    if(m.code === 'noroom' && role !== 'host'){ store.remove('seat'); }
    if(m.code === 'noroom' && role === 'host'){ store.remove('host'); roomCode = null; S = null; setHash('#host'); render(); }
    toast(m.msg);
  }
  else if(m.t === 'closed'){ toast(m.msg, true); store.remove('seat'); S = null; if(role === 'player'){ Phone.me = null; go('home'); } else render(); }
  else if(m.t === 'radio'){ Phone.radioReply(m); }
  else if(m.t === 'steps'){ Phone.stepsReply(m); }
  else if(m.t === 'tv'){ if(role === 'player') Phone.tvUpdate(m.seen); }
  else if(m.t === 'react'){ if(role === 'tv') TV.react(m); }
  else if(m.t === 'team'){ Phone.teamMsg(m.msg); }
  else if(m.t === 'teamlog'){ Phone.teamLog(m.msgs || []); }
  else if(m.t === 'kicked'){ toast('The host removed you from this room.'); store.remove('seat'); Phone.me = null; S = null; go('home'); }
}

/* ------------------------------------------------------------------ dice widget */
function dieShape(kind){
  const shapes = {
    1:'<polygon points="50,6 94,86 6,86" />',
    2:'<rect x="10" y="10" width="80" height="80" rx="14"/>',
    3:'<polygon points="50,4 94,50 50,96 6,50"/>',
    4:'<polygon points="50,4 93,35 77,90 23,90 7,35"/>',
    5:'<polygon points="50,3 91,26 91,74 50,97 9,74 9,26"/>',
    6:'<circle cx="50" cy="50" r="45"/>',
    black:'<polygon points="50,3 91,26 91,74 50,97 9,74 9,26"/>',
  };
  return shapes[kind] || shapes.black;
}
function makeDie(kind, value = '?'){
  const d = document.createElement('div');
  const col = GEARCOL[kind] || GEARCOL.black;
  d.className = 'die' + (kind === 1 || kind === 'yel' ? ' dark' : '');
  d.style.setProperty('--c', col);
  d.innerHTML = `<svg viewBox="0 0 100 100"><g fill="${col}" stroke="rgba(255,255,255,.35)" stroke-width="2.5">${dieShape(kind)}</g></svg><b>${esc(value)}</b>`;
  d.set = v => { d.querySelector('b').textContent = v; };
  d.land = v => { d.classList.remove('tumble'); d.set(v); d.classList.remove('landed'); void d.offsetWidth; d.classList.add('landed'); };
  d.tumble = (lo = 1, hi = 20) => {
    d.classList.add('tumble');
    clearInterval(d._t);
    d._t = setInterval(() => { if(!d.classList.contains('tumble')) return clearInterval(d._t); d.set(lo + Math.floor(Math.random() * (hi - lo + 1))); }, 70);
  };
  return d;
}
// hold-and-shake / flick / tap. onRoll(entropy) fires once.

/* ------------------------------------------------------------------ routing */
function go(view){
  for(const id of ['home','phone','host','tv']) $('#' + id).hidden = id !== view;
  if(view === 'home'){ role = 'home'; setHash(''); renderHome(); }
}
function route(){
  const h = location.hash.replace(/^#/, '');
  const [r, code] = h.split('/');
  if(r === 'tv' && code){ role = 'tv'; roomCode = code.toUpperCase(); go('tv'); TV.boot(); }
  else if(r === 'host'){ role = 'host'; const hs = store.get('host', null); roomCode = code ? code.toUpperCase() : (hs && hs.code) || null; go('host'); Host.render(); }
  else if((r === 'play' || r === 'join') && code){
    const seat = store.get('seat', null);
    roomCode = code.toUpperCase();
    if(seat && seat.code === roomCode){ role = 'player'; Phone.me = seat.pid; go('phone'); Phone.render(); }
    else { go('home'); $('#joinCode').value = roomCode; setTimeout(() => $('#joinName').focus(), 1500); }
  }
  else go('home');
  Net.open();
}
function render(){
  if(role === 'player') Phone.render();
  else if(role === 'host') Host.render();
  else if(role === 'tv') TV.render();
}

/* ------------------------------------------------------------------ home */
function renderHome(){
  $('#joinName').value = store.get('name', '');
}
$('#joinBtn').onclick = () => {
  const code = $('#joinCode').value.trim().toUpperCase(), name = $('#joinName').value.trim();
  if(code.length !== 4) return toast('Room codes are 4 letters. It\'s on the TV.');
  if(!name) return toast('Add your driver name.');
  store.set('name', name);
  roomCode = code; role = 'player'; Phone.me = null;
  go('phone'); Phone.render();
  Net.send({ t:'join', code, name });
};
$('#joinCode').addEventListener('input', e => e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''));
$('#hostBtn').onclick = () => { location.hash = '#host'; };
$('#homeRules').onclick = () => sheet('Learn the rules', Rules.learn({ mode:'advanced', laps:1, pits:0, timer:30 }));
addEventListener('hashchange', () => { if(!location.hash.startsWith('#' + (role === 'player' ? 'play' : role))) route(); });


/* =================================================================== PHONE */
const REACTS = ['🔥', '😂', '😱', '👏', '😭', '😡', '🏎️', '💨', '👀', '🙏', '💀', '🎉'];
const Phone = (() => {
  let me = null, built = null, board = null, tab = 'drive', sel = null, plan = null, myEv = 0, revealUntil = 0, revealRoll = null;
  let radioLog = [], radioBusy = false, radioLeft = null, lastKey = '', rolling = false;
  let teamLog = [], teamUnread = 0, radioMode = 'eng', teamDraft = '';
  let route = null, routeKey = '', routeNext = [], routeOpt = null, routeBusy = false, lookUntil = 0, lookEv = 0, lookGear = 'black', showQuick = false;
  function myCar(){ return S && S.race && S.race.cars[me]; }

  function render(){
    const root = $('#phone');
    if(!S || !me || !player(me)){
      built = null;
      root.innerHTML = `<div class="wrap stack" style="margin-top:20vh;text-align:center"><h2>Joining ${esc(roomCode || '')}…</h2><p class="muted">Hang on a second.</p><button class="btn ghost" id="backHome">Back</button></div>`;
      $('#backHome').onclick = () => { store.remove('seat'); go('home'); };
      return;
    }
    if(!S.race) return lobby(root);
    raceView(root);
  }

  /* ---------- lobby: name, number, colour or team, photo, car build */
  function lobby(root){
    const p = player(me), st = S.settings;
    const sig = JSON.stringify([S.players, S.teams, st]);
    if(built === 'lobby' && root.dataset.sig === sig) return;
    built = 'lobby'; board = null; root.dataset.sig = sig; radioLog = []; plan = null;
    const takenC = new Set(S.players.filter(q => q.pid !== me).map(q => q.color.toLowerCase()));
    const b = p.build || { tires:4, brakes:3, gearbox:3, body:3, engine:4, handling:3 };
    root.innerHTML = `
    <div class="ptop"><span class="numchip big" style="background:${p.color};color:${Board.contrast(p.color)}">${esc(p.number)}</span>
      <div class="grow"><b>${esc(p.name)}</b><span class="muted small">Room ${esc(S.code)}</span></div><span class="pill on">You're in</span></div>
    <div class="scroll grow"><div class="wrap stack">
      <div class="card stack">
        <div class="photo-pick"><div class="ph" style="${phStyle(p)}">${p.photo ? '' : 'No photo'}</div>
          <div class="stack grow"><label class="btn sm" style="width:max-content">Add a profile photo<input type="file" accept="image/*" id="photoIn" hidden></label>
          <span class="muted small">Shown on the TV for this race only, then deleted.</span></div></div>
        <div class="row"><div class="grow"><label class="label" for="pName">Name</label><input id="pName" maxlength="16" value="${esc(p.name)}"></div>
          <div style="width:96px"><label class="label" for="pNum">Car number</label><input id="pNum" type="number" min="1" max="99" inputmode="numeric" value="${esc(p.number)}"></div></div>
        ${st.teams ? `<div><span class="label">Team (2 drivers each)</span><div class="teams">${S.teams.map((t, i) => {
            const n = S.players.filter(q => q.team === i).length, mine = p.team === i;
            return `<button data-team="${i}" class="${mine ? 'sel' : ''}" ${!mine && n >= 2 ? 'disabled' : ''}><span class="sw" style="background:${t.color}"></span><b class="grow">${esc(t.name)}</b><span class="muted small">${n}/2</span></button>`; }).join('')}</div></div>`
          : `<div><span class="label">Car colour</span><div class="palette">${CAR_COLORS.map(c => `<button data-col="${c}" style="background:${c}" class="${c.toLowerCase() === p.color.toLowerCase() ? 'sel' : ''}" ${takenC.has(c.toLowerCase()) ? 'disabled' : ''} aria-label="Colour ${c}"></button>`).join('')}</div></div>`}
      </div>
      ${st.buildCar ? `<div class="card stack"><h3>Build your car <span class="opt-tag">Optional rule</span></h3>
        <p class="muted small">Share 20 WP over six parts. Tires 1–14, the rest 1–7.</p>
        <div class="build" id="build">${PARTS.map(([k, n]) => `<div class="part"><span>${n}</span><div class="wp"><div class="bar"><i style="width:${b[k] / (k === 'tires' ? 14 : 7) * 100}%;background:${PART_COL[k]}"></i></div></div><button data-d="-1" data-k="${k}">−</button><b>${b[k]}</b><button data-d="1" data-k="${k}">+</button></div>`).join('')}</div>
        <div class="row"><b id="buildSum"></b><span class="grow"></span><button class="btn sm go" id="buildSave">Use this car</button></div>
        <span class="muted small">${p.build ? 'Saved. You can still change it.' : 'Not saved yet: you\'ll drive the standard car.'}</span></div>` : ''}
      <div class="card stack"><h3>This race</h3>
        <div class="row"><span class="pill">${st.mode === 'advanced' ? 'Advanced rules' : 'Beginner rules'}</span><span class="pill">${st.laps} lap${st.laps > 1 ? 's' : ''}</span>${st.drs ? '<span class="pill on">DRS</span>' : ''}${st.radio ? '<span class="pill on">Team radio</span>' : ''}<span class="pill">${st.timer ? st.timer + 's timer' : 'No timer'}</span></div>
        <ul class="small" style="padding-left:18px;display:grid;gap:4px;color:var(--ink2)">${Rules.custom(st)}</ul>
        <div class="row"><button class="btn sm" id="lRules">Learn the rules</button><button class="btn sm" id="lCheat">Cheat sheet</button></div></div>
      <div class="card"><span class="label">Drivers (${S.players.length}/10)</span><div class="plist">${S.players.map(q => `<div class="prow"><span class="numchip" style="background:${q.color};color:${Board.contrast(q.color)}">${esc(q.number)}</span><span class="nm">${esc(q.name)}${q.bot ? ' (bot)' : ''}</span>${st.teams ? `<span class="muted small">${esc(teamName(q.team))}</span>` : ''}</div>`).join('')}</div></div>
      <button class="btn ghost" id="leave">Leave room</button>
    </div></div>`;
    $('#pName').onchange = e => Net.send({ t:'profile', name:e.target.value.trim() });
    $('#pNum').onchange = e => Net.send({ t:'profile', number:parseInt(e.target.value, 10) });
    root.querySelectorAll('[data-col]').forEach(bn => bn.onclick = () => Net.send({ t:'profile', color:bn.dataset.col }));
    root.querySelectorAll('[data-team]').forEach(bn => bn.onclick = () => Net.send({ t:'profile', team:+bn.dataset.team }));
    $('#photoIn').onchange = e => sendPhoto(e.target.files[0]);
    $('#lRules').onclick = () => sheet('Learn the rules', Rules.learn(st));
    $('#lCheat').onclick = () => sheet('Cheat sheet', Rules.cheat(st));
    $('#leave').onclick = () => { store.remove('seat'); me = null; location.hash = ''; location.reload(); };
    if(st.buildCar){
      const cur = { ...b }, lim = k => k === 'tires' ? [1, 14] : [1, 7];
      const upd = () => {
        const sum = Object.values(cur).reduce((a, v) => a + v, 0);
        $('#buildSum').textContent = `${sum} / 20 WP`; $('#buildSum').style.color = sum === 20 ? '#1d7a43' : '#b3261e';
        $('#buildSave').disabled = sum !== 20;
        $('#build').querySelectorAll('.part').forEach((row, i) => { const k = PARTS[i][0]; row.querySelector('b').textContent = cur[k]; row.querySelector('i').style.width = cur[k] / lim(k)[1] * 100 + '%'; });
      };
      $('#build').onclick = e => { const bn = e.target.closest('button'); if(!bn) return; const k = bn.dataset.k, v = cur[k] + +bn.dataset.d; if(v >= lim(k)[0] && v <= lim(k)[1]){ cur[k] = v; upd(); } };
      $('#buildSave').onclick = () => { Net.send({ t:'profile', build:cur }); toast('Car saved.', true); };
      upd();
    }
  }
  function sendPhoto(file){
    if(!file) return;
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const c = document.createElement('canvas'), n = 320, s = Math.min(img.width, img.height);
      c.width = c.height = n;
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, n, n);
      Net.send({ t:'photo', data:c.toDataURL('image/jpeg', .82) });
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  /* ---------- race: three tabs */
  function raceView(root){
    const r = S.race;
    if(built !== 'race'){
      built = 'race'; sel = null; lastKey = '';
      myEv = r.events.length ? r.events[r.events.length - 1].id : 0;
      root.innerHTML = `
        <div class="ptop" id="pTop"></div>
        <div class="ptabs" id="pTabs"></div>
        <div class="pbody">
          <div class="pane" id="paneDrive"><div class="statstrip" id="statStrip"></div><div class="mapwrap"><div id="pBoard"></div>
              <div class="mapbtns"><button id="mMe" aria-label="Find my car">◎</button><button id="mAll" aria-label="Whole track">⤢</button></div>
              <div class="cornerchip" id="cornerChip"></div></div>
            <div class="dock" id="dock"></div></div>
          <div class="pane scroll" id="paneEng" hidden></div>
          <div class="pane" id="paneRadio" hidden></div>
        </div>`;
      board = Board.create($('#pBoard'), { interactive:true, onReady:() => { refresh(); const c = myCar(); if(c && c.space) board.center(c.space, 3.2); } });
      board.onTap((x, y) => tapBoard(x, y));
      $('#mMe').onclick = () => { const c = myCar(); if(c && c.space) board.center(c.space, 3.4); };
      $('#mAll').onclick = () => board.reset();
    }
    refresh();
  }
  function setTab(t){ if(t === 'eng') t = 'drive'; tab = t; ['drive', 'eng', 'radio'].forEach(x => { $('#pane' + { drive:'Drive', eng:'Eng', radio:'Radio' }[x]).hidden = x !== t; }); tabs(); if(t === 'radio') radioPane(); }
  function tabs(){
    const r = S.race, mine = r.pending && r.pending.pid === me;
    const list = [['drive', mine ? 'Drive · your turn' : 'Drive'], ['radio', teamOn() ? 'Radio · team' : 'Radio · react']];
    $('#pTabs').innerHTML = list.map(([k, n]) => `<button data-tab="${k}" class="${tab === k ? 'sel' : ''}${k === 'drive' && mine && tab !== 'drive' ? ' ping' : ''}">${n}${k === 'radio' && teamUnread ? `<i class="badge">${teamUnread}</i>` : ''}</button>`).join('');
    $('#pTabs').querySelectorAll('button').forEach(b => b.onclick = () => setTab(b.dataset.tab));
  }

  function refresh(){
    if(!board || !board.data || !S || !S.race) return;
    const r = S.race, p = player(me), c = myCar();
    board.setCars(r.cars, S.players, { me, active:r.current });
    board.setDebris(r.debris);
    for(const e of r.events){
      if(e.id <= myEv) continue;
      myEv = e.id;
      if(e.pid !== me) continue;
      if(e.kind === 'roll' || e.kind === 'start_roll'){ rolling = false; lookAtTV(e.id, e.kind === 'roll' ? e.gear : 'black'); }
      if(e.kind === 'grid_roll') rolling = false;
      if(e.kind === 'wear') toast(`−${e.n} ${e.part === 'all' ? 'WP' : e.part} (${e.why})`);
      if(e.kind === 'out') toast('You\'re out of the race: ' + e.why);
      if(e.kind === 'spin') toast('You spun! Drive off in 1st gear.');
      if(e.kind === 'finish') toast(`You finished P${e.rank}!`, true);
      if(e.kind === 'timeout') toast('Time ran out, so your move was made for you.');
      if(e.kind === 'turn'){ try{ navigator.vibrate && navigator.vibrate([60, 60, 60]); }catch(x){} }
    }
    const order = sortCars(S), pos = order.findIndex(q => q.pid === me) + 1;
    const status = c && c.status === 'finished' ? `Finished P${c.rank}` : c && c.status === 'out' ? 'Out' : `P${pos}<small>/${order.length}</small>`;
    $('#pTop').innerHTML = `<span class="numchip big" style="background:${p.color};color:${Board.contrast(p.color)}">${esc(p.number)}</span>
      <div class="grow"><b>${esc(p.name)}</b><span class="muted small">Lap ${c ? lapOf(c, r.laps) : 1} of ${r.laps}${c && c.gear ? ` · gear ${c.gear}` : ''}</span></div>
      <div class="bigpos">${status}</div><button class="rulesbtn" id="pRules" aria-label="Cheat sheet and rules"><b>?</b><span>Rules</span></button>`;
    $('#pRules').onclick = () => rulesSheet();
    tabs();
    cornerChip(c);
    statStrip(c);
    dock();
    if(tab === 'radio') radioPane();
  }
  // car stats right on the Drive screen (no extra menu)
  function statStrip(c){
    const el = $('#statStrip'); if(!el) return;
    if(!c){ el.innerHTML = ''; return; }
    const r = S.race, order = sortCars(S), idx = order.findIndex(q => q.pid === me);
    const gap = (a, b) => Math.max(0, Math.round((a.dist - b.dist) * LAP_SPACES));
    const ahead = idx > 0 ? order[idx - 1] : null, behind = idx + 1 < order.length ? order[idx + 1] : null;
    const parts = c.wp.all != null ? [['all', 'WP']] : PARTS;
    const short = { tires:'Tire', brakes:'Brake', gearbox:'Gear', body:'Body', engine:'Eng', handling:'Hand', all:'WP' };
    const wp = parts.map(([k]) => { const v = Math.max(0, c.wp[k]), m = c.wpStart[k] || 1, low = v <= 1;
      return `<div class="wpc${low ? ' low' : ''}"><small>${short[k]}</small><b>${v}</b><i><u style="width:${v / m * 100}%;background:${low ? '#e3262e' : PART_COL[k]}"></u></i></div>`; }).join('');
    const ah = ahead && r.cars[ahead.pid] && r.cars[ahead.pid].status === 'racing' ? `▲ ${esc(ahead.name)} +${gap(r.cars[ahead.pid], c)}` : (idx === 0 ? 'Leading' : '');
    const bh = behind && r.cars[behind.pid] && c.status === 'racing' ? `▼ ${esc(behind.name)} −${gap(c, r.cars[behind.pid])}` : '';
    el.innerHTML = `<div class="wprow${parts.length === 1 ? ' one' : ''}">${wp}</div><div class="gaps"><span>${ah}</span><span>${bh}</span></div>`;
  }
  // after you roll: the whole phone turns the colour of the die until the TV has shown the number
  function lookAtTV(evId, gear){
    lookEv = evId; lookGear = gear; lookUntil = Date.now() + (S.tvWatching ? 9000 : 1800);
    lastKey = ''; dock(); paintLook();
    setTimeout(() => { if(lookEv === evId){ lookUntil = 0; paintLook(); lastKey = ''; dock(); } }, lookUntil - Date.now() + 50);
  }
  function looking(){ return lookUntil > Date.now() && !(S.tvSeen >= lookEv); }
  function paintLook(){
    let ov = $('#lookTV');
    if(!looking()){ if(ov){ ov.classList.add('out'); setTimeout(() => ov.remove(), 300); } return; }
    if(ov) return;
    const col = GEARCOL[lookGear] || '#2b2e36';
    ov = document.createElement('div'); ov.id = 'lookTV'; ov.className = 'looktv'; ov.style.setProperty('--c', col);
    ov.innerHTML = `<div class="lt-die"><svg viewBox="0 0 100 100"><g fill="rgba(255,255,255,.18)" stroke="rgba(255,255,255,.85)" stroke-width="3">${dieShape(lookGear)}</g></svg></div><b>LOOK AT<br>THE TV</b><span>Your roll is on the big screen</span>`;
    document.body.appendChild(ov);
    try{ navigator.vibrate && navigator.vibrate([30, 50, 30, 50, 30]); }catch(e){}
  }
  function tvUpdate(seen){
    if(!S) return; S.tvSeen = seen;
    if(lookEv && seen >= lookEv && lookUntil){ lookUntil = 0; paintLook(); lastKey = ''; dock(); }
    else if(S.race && S.race.pending && S.race.pending.pid === me){ lastKey = ''; dock(); }
  }
  function tvBusy(){ const r = S.race; return S.tvWatching && r.events.length && S.tvSeen < r.events[r.events.length - 1].id; }

  function nextCorner(space){
    const d = board.data; let cur = d.byId[space], n = 0;
    if(cur.corner != null) return { k:cur.corner, n:0 };
    while(cur.corner == null && n < 300){ cur = d.byId[cur.next[0]]; n++; }
    return { k:cur.corner, n };
  }
  function cornerChip(c){
    const el = $('#cornerChip'); if(!el) return;
    if(!c || c.status !== 'racing' || !c.space){ el.innerHTML = ''; return; }
    if(c.inBox){ el.innerHTML = '<b>In the pits</b>'; return; }
    const d = board.data, { k, n } = nextCorner(c.space), cn = d.corners[k];
    const have = c.stopCorner === k ? c.stops : 0;
    el.innerHTML = n === 0 ? `<span class="stopdisc">${cn.stops}</span><div><b>${esc(cn.name)}</b><span>${have}/${cn.stops} stops${have >= cn.stops ? ' · clear to exit' : ''}</span></div>`
      : `<span class="stopdisc">${cn.stops}</span><div><b>${n} to ${esc(cn.name)}</b><span>${cn.stops} stop${cn.stops > 1 ? 's' : ''} needed</span></div>`;
  }

  function timerRing(){
    if(!S.deadline) return '';
    const left = Math.max(0, S.deadline - S.now), total = (S.settings.timer || 30) * 1000;
    return `<div class="timerbar"><i style="transform:scaleX(${left / total});transition:transform ${left}ms linear"></i></div>`;
  }
  function kickTimer(){ const i = $('#dock .timerbar i'); if(i) requestAnimationFrame(() => requestAnimationFrame(() => { i.style.transform = 'scaleX(0)'; })); }

  // the die: tap once to roll
  function dieButton(kind, lo, hi, label, onRoll){
    const blk = !GEARCOL[kind] || kind === 'black';
    return { html:`<button class="tapdie${blk ? ' black' : ''}" id="tapDie" style="--c:${blk ? '#3a3f4b' : GEARCOL[kind]}"><span class="dshape"><svg viewBox="0 0 100 100"><g fill="${blk ? '#23262e' : GEARCOL[kind]}" stroke="${blk ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.4)'}" stroke-width="3">${dieShape(kind)}</g></svg><b>${rolling ? '…' : '?'}</b></span><span class="dlabel">${label}</span></button>`,
      bind(){ const b = $('#tapDie'); if(!b) return; b.onclick = () => { if(rolling) return; rolling = true; b.classList.add('rolling'); b.querySelector('b').textContent = '…'; try{ navigator.vibrate && navigator.vibrate(25); }catch(e){} onRoll(Math.random().toString(36).slice(2) + performance.now()); }; } };
  }

  function dock(){
    const r = S.race, c = myCar(), pend = r.pending, dk = $('#dock'); if(!dk) return;
    const mine = pend && pend.pid === me, phase = r.phase;
    const revealing = looking(), busy = mine && tvBusy();
    const key = JSON.stringify([phase, pend && pend.pid, pend && pend.phase, pend && pend.selected, pend && pend.roll, pend && pend.drs, r.gridTied, r.gridRolls && r.gridRolls[me], c && c.status, S.deadline, r.round, r.turn, revealing, plan, rolling, busy, route && route.join(), routeOpt && routeOpt.to, routeNext.join(), showQuick]);
    if(key === lastKey) return;
    lastKey = key;
    if(!(mine && (phase === 'move' || phase === 'slip'))){ if(route){ board.highlight([]); board.pathLine(null); } sel = null; route = null; routeKey = ''; routeNext = []; routeOpt = null; }

    if(phase === 'done'){
      const res = r.results || [];
      dk.innerHTML = `<h3>Race over</h3><div class="plist">${res.map((pid, i) => { const q = player(pid), cc = r.cars[pid]; return `<div class="prow"><b style="width:26px">${i + 1}</b><span class="numchip" style="background:${q.color};color:${Board.contrast(q.color)}">${esc(q.number)}</span><span class="nm">${esc(q.name)}</span><span class="muted small">${cc.status === 'out' ? 'Out' : ''}${S.settings.teams ? ` · ${cc.points} pts` : ''}</span></div>`; }).join('')}</div>`;
      return;
    }
    if(c && c.status !== 'racing'){
      dk.innerHTML = `<div class="${c.status === 'finished' ? 'okbox' : 'warnbox'}">${c.status === 'finished' ? `You finished P${c.rank}. Watch the others on the TV.` : 'You\'re out of the race. Cheer the others on!'}</div>`;
      return;
    }
    if(phase === 'intro'){
      const pos = r.order.indexOf(me) + 1, left = S.introUntil ? Math.max(0, Math.round((S.introUntil - S.now) / 1000)) : 0;
      dk.innerHTML = `<div class="okbox">You qualified P${pos} of ${r.order.length}.</div><p class="muted">Watch the TV: results, then a tour of the track. Lights out in about ${left} s.</p>`;
      return;
    }
    if(phase === 'grid'){
      const need = r.gridTied.includes(me) && r.gridRolls[me] == null;
      if(need){
        const d = dieButton('black', 1, 20, r.gridTied.length < S.players.length ? 'Tie! Tap to roll again' : 'Tap to roll for the grid', ent => Net.send({ t:'roll', entropy:ent }));
        dk.innerHTML = `${timerRing()}<div class="diezone">${d.html}<p class="hint">Highest roll takes pole.</p></div>`; d.bind();
      } else dk.innerHTML = `<div class="diezone"><div class="rolled">${r.gridRolls[me] ?? '…'}</div><p class="hint">Your grid roll. Waiting for the others.</p></div>`;
      return kickTimer();
    }
    if(revealing){
      dk.innerHTML = `<div class="diezone"><div class="lookup"><b>Look at the TV!</b></div></div>`;
      return;
    }
    if(busy && (phase === 'gear' || phase === 'start' || phase === 'roll')){
      // your turn, but the TV is still showing the car before you: plan, but no rolling yet
      const choices = phase === 'gear' ? pend.choices : [];
      dk.innerHTML = `<div class="tvwait"><span class="spinner"></span><div><b>You're up next!</b><span>Watch the TV: the last car is still moving.</span></div></div>
        ${phase === 'gear' ? `<div class="gearrow">${[1,2,3,4,5,6].map(g => { const x = choices.find(y => y.g === g); return `<button class="gchip${g === pend.selected ? ' sel' : ''}" style="--c:${GEARCOL[g]}" data-g="${g}" ${x ? '' : 'disabled'}><b>${g}</b><small>${x ? x.range.join('–') : ''}</small></button>`; }).join('')}</div>` : ''}`;
      dk.querySelectorAll('[data-g]').forEach(b => b.onclick = () => Net.send({ t:'gear', g:+b.dataset.g }));
      if(phase === 'gear') showReach(pend.selected);
      return;
    }
    if(!mine){
      const cur = player(r.current);
      const choices = c ? gearsFrom(c) : [];
      if(plan && !choices.includes(plan)) plan = null;
      dk.innerHTML = `<div class="waitrow"><span class="numchip" style="background:${cur ? cur.color : '#444'};color:${cur ? Board.contrast(cur.color) : '#fff'}">${cur ? esc(cur.number) : ''}</span><b class="grow">${cur ? esc(cur.name) : '…'} is driving</b><span class="pill">Round ${r.round}</span></div>
        <div><span class="label">Plan your next gear</span><div class="gearrow">${[1,2,3,4,5,6].map(g => `<button class="gchip${plan === g ? ' sel' : ''}" style="--c:${GEARCOL[g]}" data-g="${g}" ${choices.includes(g) ? '' : 'disabled'}><b>${g}</b><small>${Rules.GEARS[g - 1].range}</small></button>`).join('')}</div>
        <p class="hint">${plan ? `Gear ${plan} is loaded for your turn. The blue spaces show where it can reach.` : 'Tap a gear to see where it reaches. It loads automatically on your turn.'}</p></div>`;
      dk.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { plan = plan === +b.dataset.g ? null : +b.dataset.g; lastKey = ''; dock(); });
      showReach(plan);
      return;
    }
    if(phase === 'start'){
      const d = dieButton('black', 1, 20, 'Tap to roll your start', ent => Net.send({ t:'roll', entropy:ent }));
      dk.innerHTML = `${timerRing()}<div class="diezone">${d.html}<p class="hint">1 = stall · ${S.settings.mode === 'advanced' ? '20' : '17–20'} = great start (+4)</p></div>`; d.bind();
      return kickTimer();
    }
    if(phase === 'gear' || phase === 'roll'){
      const choices = phase === 'gear' ? pend.choices : [{ g:1, cost:{}, range:[1, 2] }];
      if(phase === 'gear' && plan && plan !== pend.selected && choices.some(x => x.g === plan)){ const pl = plan; plan = null; Net.send({ t:'gear', g:pl }); }
      const selG = phase === 'gear' ? pend.selected : 1;
      const ch = choices.find(x => x.g === selG) || choices[0];
      const cost = costText(ch.cost);
      const drs = phase === 'gear' && pend.drs ? pend.drs : null;
      const d = dieButton(selG, ch.range[0], ch.range[1], `Tap to roll gear ${selG}`, ent => Net.send({ t:'roll', entropy:ent, g:selG }));
      dk.innerHTML = `${timerRing()}
        <div class="gearrow">${[1,2,3,4,5,6].map(g => { const x = choices.find(y => y.g === g);
          return `<button class="gchip${g === selG ? ' sel' : ''}${g === c.gear ? ' cur' : ''}" style="--c:${GEARCOL[g]}" data-g="${g}" ${x ? '' : 'disabled'}><b>${g}</b><small>${x ? x.range.join('–') : ''}</small>${x && costText(x.cost) ? '<i class="cost">WP</i>' : ''}</button>`; }).join('')}</div>
        ${cost ? `<div class="warnbox">Dropping to gear ${selG} skips gears: ${esc(cost)}</div>` : ''}
        ${drs ? drsSwitch(drs) : ''}
        <div class="diezone">${d.html}</div>`;
      if(phase === 'gear') dk.querySelectorAll('[data-g]').forEach(b => b.onclick = () => Net.send({ t:'gear', g:+b.dataset.g }));
      const sw = $('#drsSw'); if(sw) sw.onclick = () => { if(!drs.available) return toast(drsWhy(drs)); Net.send({ t:'drs', on:!drs.on }); try{ navigator.vibrate && navigator.vibrate(40); }catch(e){} };
      d.bind();
      showReach(selG);
      return kickTimer();
    }
    if(phase === 'move' || phase === 'slip'){ showOptions(); return kickTimer(); }
    dk.innerHTML = '<p class="muted">…</p>';
  }
  function gearsFrom(c){
    const top = Math.min(6, (c.gear || 0) + 1, c.maxGear || 6), low = Math.max(1, (c.gear || 1) - 4);
    const out = []; for(let g = 1; g <= top; g++) if(g >= low) out.push(g);
    return c.forceFirst ? [1] : out;
  }
  function drsWhy(d){
    if(d.zone == null) return 'DRS works when your move starts inside a green DRS zone (tunnel straight or start straight).';
    return 'No DRS when you\'re leading the race.';
  }
  function drsSwitch(d){
    const state = d.on ? 'on' : d.available ? 'ready' : 'off';
    return `<button class="drs ${state}" id="drsSw" aria-pressed="${d.on}">
      <span class="led"></span><span class="lever"><i></i></span>
      <span class="dtxt"><b>${d.available && !d.on ? 'DRS AVAILABLE' : d.on ? 'DRS OPEN' : 'DRS'}</b><small>${d.on ? `+${d.bonus} spaces on this roll` : d.available ? `Tap to open: +${d.bonus} spaces` : d.zone == null ? 'Start in a DRS zone' : 'Leader: no DRS'}</small></span>
      <svg class="wingmini" viewBox="0 0 60 30"><rect x="2" y="4" width="4" height="22" rx="1" fill="#555"/><rect x="54" y="4" width="4" height="22" rx="1" fill="#555"/>
        <rect x="8" y="18" width="44" height="4" rx="2" fill="currentColor"/><rect class="flap" x="8" y="10" width="44" height="3.4" rx="1.7" fill="currentColor"/></svg></button>`;
  }

  function showReach(g){
    const c = myCar(), d = board.data;
    if(!g || !c || !c.space || !d || c.inBox){ board.highlight([]); return; }
    const [lo, hi] = Rules.GEARS[g - 1].range.split('–').map(Number);
    const out = new Map(); let frontier = new Set([c.space]);
    for(let i = 1; i <= hi; i++){
      const nx = new Set();
      for(const id of frontier) for(const n of d.byId[id].next){ if(!d.byId[n].pit || d.byId[id].pit) nx.add(n); }
      if(i >= lo) nx.forEach(n => out.set(n, 1));
      frontier = nx;
    }
    board.highlight([...out.keys()].map(id => ({ id, cls:'reach' })));
  }

  function optClass(o){ return o.elim ? 'bad' : (o.penalty || Object.keys(o.brake || {}).length) ? 'warn' : 'opt'; }
  function optName(o, roll){
    if(o.to === 'PIT') return 'Pit stop';
    const lane = laneName(o.to);
    return (o.steps === roll ? 'Full move' : `Stop after ${o.steps}`) + ` · ${lane}`;
  }
  // ---------- move: tap your own route, space by space (only legal next spaces light up)
  function showOptions(){
    const r = S.race, pend = r.pending, dk = $('#dock'), opts = pend.options, c = myCar();
    const key = String(r.turn) + '|' + pend.phase + '|' + pend.roll + '|' + r.round;
    if(routeKey !== key){
      routeKey = key; routeOpt = null; routeNext = []; showQuick = false;
      route = [opts.length && opts[0].path && opts[0].path.length ? opts[0].path[0] : c.space];
      askSteps(); board.center(route[0], 3.2);
    }
    paintRoute();
    const N = pend.roll, used = route.length - 1, o = routeOpt;
    const head = pend.phase === 'slip'
      ? `<div class="routehead slip"><span class="rollnum">+3</span><div><b>Slipstream!</b><span>Tap up to 3 more spaces, or skip.</span></div></div>`
      : `<div class="routehead"><span class="rollnum">${N}</span><div><b>${pend.great_start ? 'Great start! ' : ''}${used} of ${N} spaces</b><span>${used === 0 ? 'Tap the glowing spaces to drive, one at a time.' : routeNext.length ? 'Keep tapping, or tap a space on your route to go back.' : 'Route done. Confirm it.'}</span></div></div>`;
    const lines = [];
    if(o){
      if(Object.keys(o.brake || {}).length) lines.push(['bad', `Braking ${costText(o.brake)}`]);
      if(o.penalty) lines.push(['bad', `Overshoot −${o.penalty} ${S.settings.mode === 'advanced' ? 'tire ' : ''}WP`]);
      if(o.spin) lines.push(['bad', 'You spin out']);
      if(o.collide) lines.push(['warn', `Collision risk: next to ${o.collide} car${o.collide > 1 ? 's' : ''}`]);
      if(o.debris) lines.push(['warn', `Debris on ${o.debris} space${o.debris > 1 ? 's' : ''}`]);
      if(o.slipNext) lines.push(['good', 'Slipstream after this (+3)']);
      if(o.finish) lines.push(['good', 'You cross the finish line!']);
      if(o.to === 'PIT') lines.push(['good', 'Into the pits']);
    }
    // the big button only confirms a finished route; stopping short (braking) is a separate, deliberate button
    const done = o && (!routeNext.length || o.finish || o.to === 'PIT');
    const canConfirm = !!done, label = !done ? (routeNext.length ? `Tap ${N - used} more space${N - used === 1 ? '' : 's'}` : 'No legal route here') : o.elim ? 'Confirm (you\'re OUT)' : o.to === 'PIT' ? 'Confirm: pit stop' : o.steps < N && !o.finish ? 'Brake and stop here' : 'Confirm move';
    const brakeBtn = o && !done && used > 0 ? `<button class="btn sm" id="rBrake">Stop here instead (${o.elim ? 'OUT' : costText(o.brake) || 'no cost'})</button>` : '';
    dk.innerHTML = `${timerRing()}${head}
      ${lines.length ? `<div class="routeinfo">${lines.map(([k, t]) => `<span class="ri ${k}">${esc(t)}</span>`).join('')}</div>` : (o && !o.elim ? '<div class="routeinfo"><span class="ri good">Clean move, no wear</span></div>' : '')}
      <div class="routebtns"><button class="btn ghost" id="rUndo" ${used ? '' : 'disabled'}>↶ Undo</button><button class="btn ${o && o.elim ? 'red' : 'go'} grow" id="rGo" ${canConfirm ? '' : 'disabled'}>${label}</button></div>
      ${brakeBtn}
      ${pend.phase === 'slip' ? '<button class="btn" id="skipSlip">No slipstream</button>' : ''}
      <button class="linkbtn" id="rQuick">${showQuick ? 'Hide suggested moves' : 'Suggested moves'}</button>
      ${showQuick ? `<div class="optlist">${opts.slice(0, 4).map((q, i) => `<button class="opt ${optClass(q)}" data-i="${i}"><b>${esc(optName(q, N))}</b><span>${optSummary(q) || 'No wear'}</span></button>`).join('')}</div>` : ''}`;
    $('#rUndo').onclick = () => { if(route.length > 1){ route.pop(); askSteps(); } };
    $('#rGo').onclick = () => { if(!routeOpt) return; Net.send({ t:'move', path:route.slice() }); try{ navigator.vibrate && navigator.vibrate(30); }catch(e){} routeOpt = null; routeNext = []; board.highlight([]); };
    $('#rQuick').onclick = () => { showQuick = !showQuick; lastKey = ''; dock(); };
    const rb = $('#rBrake'); if(rb) rb.onclick = () => { if(routeOpt){ Net.send({ t:'move', path:route.slice() }); routeOpt = null; routeNext = []; board.highlight([]); } };
    dk.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const q = opts[+b.dataset.i]; route = q.path.slice(); askSteps(); });
    const sk = $('#skipSlip'); if(sk) sk.onclick = () => Net.send({ t:'move', to:'SKIP' });
  }
  function askSteps(){
    routeBusy = true; routeOpt = null; routeNext = [];
    Net.send({ t:'steps', path:route.slice() });
    lastKey = ''; dock();
  }
  function stepsReply(m){
    if(!route || JSON.stringify(m.path) !== JSON.stringify(route)) return;     // an old answer
    routeBusy = false; routeNext = m.next || []; routeOpt = m.opt || null;
    lastKey = ''; dock();
  }
  function paintRoute(){
    if(!route || !board.data) return;
    const hs = routeNext.map(id => ({ id, cls:board.data.byId[id] && board.data.byId[id].pit ? 'next pitnext' : 'next' }));
    route.slice(1).forEach(id => hs.push({ id, cls:'onroute' }));
    if(routeOpt && routeOpt.to !== 'PIT') hs.push({ id:route[route.length - 1], cls:routeOpt.elim ? 'bad' : 'routeend' });
    board.highlight(hs);
    board.pathLine(route.length > 1 ? route : null);
  }
  function pick(o){ route = o.path.slice(); askSteps(); }
  function optSummary(o){
    const b = [];
    if(o.elim) b.push('OUT');
    if(Object.keys(o.brake || {}).length) b.push('brake ' + costText(o.brake));
    if(o.penalty) b.push(`overshoot −${o.penalty}`);
    if(o.collide) b.push('collision risk');
    if(o.slip) b.push('slipstream');
    if(o.finish) b.push('finish!');
    return b.join(' · ');
  }
  function laneName(id){ const s = board.data.byId[id]; return s ? (s.pit ? 'pit lane' : ['left lane', 'middle', 'right lane'][s.lane + 1]) : ''; }
  function pick(o){ sel = o; board.pathLine(o.path); lastKey = ''; dock(); }
  function tapBoard(x, y){
    const r = S && S.race; if(!r || !route) return;
    const pend = r.pending;
    if(!(pend && pend.pid === me && (r.phase === 'move' || r.phase === 'slip'))) return;
    if(tab !== 'drive') setTab('drive');
    const s = board.spaceAt(x, y);
    // the pit box area counts as the pit lane entry
    const pitNext = routeNext.find(id => board.data.byId[id] && board.data.byId[id].pit);
    if(pitNext){ const b = board.data.pit.boxes[myCar().box]; if((!s || board.data.byId[s.id].pit) && b && Math.hypot(b.center[0] - x, b.center[1] - y) < 60){ route.push(pitNext); return askSteps(); } }
    if(!s) return;
    if(routeNext.includes(s.id)){ route.push(s.id); try{ navigator.vibrate && navigator.vibrate(12); }catch(e){} return askSteps(); }
    const at = route.indexOf(s.id);
    if(at >= 0 && at < route.length - 1){ route = route.slice(0, at + 1); return askSteps(); }
    const o = pend.options.find(q => q.to === s.id);
    if(o){ route = o.path.slice(); return askSteps(); }
    toast('Tap one of the glowing spaces next to your route.');
  }

  /* ---------- engineer tab */
  function engineer(){
    const pane = $('#paneEng'); if(!pane || !S.race || !board.data) return;
    const r = S.race, c = myCar(); if(!c) return;
    const order = sortCars(S), idx = order.findIndex(q => q.pid === me);
    const gap = (a, b) => Math.max(0, Math.round((a.dist - b.dist) * LAP_SPACES));
    const ahead = idx > 0 ? order[idx - 1] : null, behind = idx + 1 < order.length ? order[idx + 1] : null, lead = order[0];
    const parts = c.wp.all != null ? [['all', 'Wear points']] : PARTS;
    let cornerHtml = '';
    if(c.space && !c.inBox){
      const { k, n } = nextCorner(c.space), cn = board.data.corners[k];
      const have = c.stopCorner === k ? c.stops : 0;
      cornerHtml = `<div class="ecard"><h4>Next corner</h4><div class="estat"><span class="stopdisc">${cn.stops}</span><div><b>${esc(cn.name)}</b><span class="muted">${n ? `${n} spaces away (your lane)` : `You're in it: ${have}/${cn.stops} stops`}</span></div></div>
        <div class="lanes">${['-1', '0', '1'].map((l, i) => `<div><small>${['Left', 'Middle', 'Right'][i]}</small><b>${cn.lanes[l]}</b></div>`).join('')}</div><span class="muted small">Spaces inside the corner per lane.</span></div>`;
    }
    const gears = gearsFrom(c);
    pane.innerHTML = `<div class="wrap stack">
      <div class="ecard"><h4>Race</h4><div class="egrid">
        <div><small>Position</small><b>P${idx + 1}<i>/${order.length}</i></b></div><div><small>Lap</small><b>${lapOf(c, r.laps)}<i>/${r.laps}</i></b></div>
        <div><small>Car ahead</small><b>${ahead && r.cars[ahead.pid].status === 'racing' ? '+' + gap(r.cars[ahead.pid], c) : '–'}</b><span>${ahead ? esc(ahead.name) : 'You lead'}</span></div>
        <div><small>Car behind</small><b>${behind ? '−' + gap(c, r.cars[behind.pid]) : '–'}</b><span>${behind ? esc(behind.name) : 'Nobody'}</span></div>
        <div><small>Leader</small><b>${lead && lead.pid !== me && r.cars[lead.pid].status === 'racing' ? '+' + gap(r.cars[lead.pid], c) : '–'}</b><span>${lead ? esc(lead.name) : ''}</span></div>
        <div><small>Pit stops</small><b>${c.pits}<i>/${r.maxPits}</i></b></div></div></div>
      ${cornerHtml}
      <div class="ecard"><h4>Car health</h4>${parts.map(([k, n]) => { const v = Math.max(0, c.wp[k]), m = c.wpStart[k] || 1;
        return `<div class="hbar"><span>${n}</span><div><i style="width:${v / m * 100}%;background:${v <= 1 ? '#e3262e' : PART_COL[k]}"></i></div><b>${v}/${m}</b></div>`; }).join('')}</div>
      <div class="ecard"><h4>Gear reach from here</h4><div class="gearreach">${gears.map(g => `<div style="--c:${GEARCOL[g]}"><b>${g}</b><span>${Rules.GEARS[g - 1].range}</span></div>`).join('')}</div>
        <span class="muted small">Gears you can pick next turn and how far each die rolls.</span></div>
      ${S.settings.drs ? `<div class="ecard"><h4>DRS</h4><b>${r.drsArmed && r.drsArmed[me] ? 'Armed for this lap' : 'Not armed'}</b><p class="muted small">Armed when you start a turn in the tunnel DRS zone with the car ahead in it too. Then use it in that zone and on the start straight. The leader never gets DRS. Body damage: −1 space each.</p></div>` : ''}
    </div>`;
  }

  /* ---------- radio tab: engineer + teammate chat */
  function teamOn(){ const p = player(me); return !!(S && S.settings.teams && p && p.team != null); }
  function mate(){ const p = player(me); return p ? S.players.find(q => q.pid !== me && q.team === p.team) : null; }
  function rulesSheet(){
    const st = S.settings;
    sheet('Cheat sheet', `<div class="tabs" id="rsTabs"><button class="sel" data-r="cheat">Cheat sheet</button><button data-r="learn">Full rules</button><button data-r="race">This race</button></div><div id="rsBody" style="margin-top:12px">${Rules.cheat(st)}</div>`);
    const body = $('#rsBody');
    document.querySelectorAll('#rsTabs button').forEach(b => b.onclick = () => {
      document.querySelectorAll('#rsTabs button').forEach(x => x.classList.toggle('sel', x === b));
      body.innerHTML = b.dataset.r === 'cheat' ? Rules.cheat(st) : b.dataset.r === 'learn' ? Rules.learn(st) : `<ul class="small" style="padding-left:18px;display:grid;gap:6px">${Rules.custom(st)}</ul>`;
    });
  }
  function radioPane(){
    const pane = $('#paneRadio'); if(!pane || !S.race) return;
    const eng = !!S.settings.radio, team = teamOn();
    if(!eng) radioMode = 'team'; else if(!team) radioMode = 'eng';
    const reacts = `<div class="reactbar">${REACTS.map(e => `<button data-r="${e}" aria-label="React ${e}">${e}</button>`).join('')}</div>`;
    if(!eng && !team){
      if(pane.dataset.sig === 'react') return;
      pane.dataset.sig = 'react';
      pane.innerHTML = `${reacts}<p class="muted small" style="padding:14px">Tap an emoji to send it to the TV. Everyone sees it float up.</p>`;
      bindReacts(pane); return;
    }
    if(radioMode === 'team'){ teamUnread = 0; tabs(); }
    const r = S.race, per = S.settings.radioPerLap, used = (r.radioUsed || {})[me] || 0;
    const left = per ? Math.max(0, per - used) : null;
    const qs = r.radioQ || [], tm = mate();
    const sig = JSON.stringify([radioMode, radioLog.length, left, radioBusy, teamLog.length, tm && tm.name]);
    if(pane.dataset.sig === sig) return;
    const inp = $('#teamIn'); if(inp) teamDraft = inp.value;
    pane.dataset.sig = sig;
    const switcher = eng && team ? `<div class="rswitch"><button data-m="eng" class="${radioMode === 'eng' ? 'sel' : ''}">Engineer</button><button data-m="team" class="${radioMode === 'team' ? 'sel' : ''}">Teammate${tm ? ' · ' + esc(tm.name) : ''}</button></div>` : '';
    if(radioMode === 'eng'){
      pane.innerHTML = `${switcher}<div class="radiohead"><div><b>Team radio</b><span class="muted small">Your engineer answers with your exact numbers.</span></div><span class="pill ${left === 0 ? 'red' : 'on'}">${left == null ? 'Unlimited' : `${left} call${left === 1 ? '' : 's'} left this lap`}</span></div>
        <div class="radiolog scroll" id="radioLog">${radioLog.map(m => `<div class="bubble ${m.who}">${m.lines.map(l => `<p>${esc(l)}</p>`).join('')}</div>`).join('') || '<p class="muted small" style="padding:12px">Pick a message below. Calls reset every lap.</p>'}${radioBusy ? '<div class="bubble eng typing"><p>…</p></div>' : ''}</div>
        <div class="radioqs">${qs.map(([id, txt]) => `<button data-q="${id}" ${left === 0 || radioBusy ? 'disabled' : ''}>${esc(txt)}</button>`).join('')}</div>`;
      pane.querySelectorAll('[data-q]').forEach(b => b.onclick = () => {
        radioLog.push({ who:'me', lines:[b.textContent] }); radioBusy = true; radioPane();
        Net.send({ t:'radio', q:b.dataset.q });
        setTimeout(() => { if(radioBusy){ radioBusy = false; radioPane(); } }, 6000);
      });
    } else {
      const quick = ['Let me past', 'I\'ll hold them up', 'Pitting this lap', 'Go for it!', 'Watch your tires', 'Block the inside'];
      pane.innerHTML = `${switcher}<div class="radiohead"><div><b>Team chat${tm ? ' with ' + esc(tm.name) : ''}</b><span class="muted small">Private: only your teammate sees this.</span></div></div>
        <div class="radiolog scroll" id="radioLog">${teamLog.map(m => `<div class="bubble ${m.pid === me ? 'me' : 'mate'}">${m.pid === me ? '' : `<em>${esc(m.name)}</em>`}<p>${esc(m.text)}</p></div>`).join('') || `<p class="muted small" style="padding:12px">${tm ? `Plan with ${esc(tm.name)}: who leads, who blocks, when to pit.` : 'No teammate yet.'}</p>`}</div>
        <div class="radioqs quick">${quick.map(q => `<button data-quick="${esc(q)}" ${tm ? '' : 'disabled'}>${esc(q)}</button>`).join('')}</div>
        <form class="chatbar" id="teamForm"><input id="teamIn" maxlength="200" placeholder="${tm ? 'Message ' + esc(tm.name) + '…' : 'No teammate yet'}" autocomplete="off" ${tm ? '' : 'disabled'}><button class="btn go" ${tm ? '' : 'disabled'}>Send</button></form>`;
      const inp2 = $('#teamIn'); inp2.value = teamDraft;
      const sendTxt = t => { t = t.trim(); if(!t) return; Net.send({ t:'team', text:t }); teamDraft = ''; inp2.value = ''; };
      $('#teamForm').onsubmit = e => { e.preventDefault(); sendTxt(inp2.value); };
      pane.querySelectorAll('[data-quick]').forEach(b => b.onclick = () => sendTxt(b.dataset.quick));
    }
    pane.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { radioMode = b.dataset.m; radioPane(); });
    pane.insertAdjacentHTML('afterbegin', reacts); bindReacts(pane);
    const lg = $('#radioLog'); if(lg) lg.scrollTop = lg.scrollHeight;
  }
  let reactAt = 0;
  function bindReacts(pane){
    pane.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
      if(Date.now() - reactAt < 1100) return; reactAt = Date.now();
      Net.send({ t:'react', e:b.dataset.r }); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
      try{ navigator.vibrate && navigator.vibrate(15); }catch(e){}
    });
  }
  function radioReply(m){
    radioBusy = false;
    radioLog.push({ who:'eng', lines:m.lines || [] });
    radioLog = radioLog.slice(-30);
    if(tab === 'radio' && radioMode === 'eng') radioPane(); else toast('Radio: your engineer replied.', true);
    try{ navigator.vibrate && navigator.vibrate([30, 40, 30]); }catch(e){}
  }
  function teamMsg(m){
    if(!m || teamLog.some(x => x.id === m.id)) return;
    teamLog.push(m); teamLog = teamLog.slice(-60);
    const viewing = tab === 'radio' && radioMode === 'team' && !document.hidden;
    if(m.pid !== me && !viewing){ teamUnread++; teamAlert(m); }
    if(built === 'race'){ tabs(); if(tab === 'radio') radioPane(); }
  }
  function teamLog_(list){ teamLog = list.slice(-60); if(built === 'race' && tab === 'radio') radioPane(); }
  function teamAlert(m){
    document.querySelectorAll('.teamalert').forEach(x => x.remove());
    const p = player(m.pid);
    const a = document.createElement('div'); a.className = 'teamalert';
    a.innerHTML = `<span class="numchip" style="background:${p ? p.color : '#888'};color:${p ? Board.contrast(p.color) : '#fff'}">${p ? esc(p.number) : ''}</span><div class="grow"><small>Teammate · ${esc(m.name)}</small><b>${esc(m.text)}</b></div><button class="btn sm go">Reply</button>`;
    a.querySelector('button').onclick = e => { e.stopPropagation(); a.remove(); radioMode = 'team'; if(built === 'race') setTab('radio'); };
    a.onclick = () => a.remove();
    document.body.appendChild(a);
    try{ navigator.vibrate && navigator.vibrate([80, 60, 80]); }catch(e){}
    try{ Sound.play('radio', .5); }catch(e){}
    setTimeout(() => a.remove(), 7000);
  }

  return { render, radioReply, teamMsg, teamLog:teamLog_, stepsReply, tvUpdate, unroll(){ rolling = false; lastKey = ''; if(built === 'race') dock(); }, get me(){ return me; }, set me(v){ me = v; built = null; teamLog = []; teamUnread = 0; } };
})();

/* =================================================================== HOST */
const Host = (() => {
  let built = null, board = null;
  const defaults = () => ({ mode:'beginner', laps:1, pits:0, timer:30, teams:false, buildCar:false, longRepair:true, drs:false, radio:true, radioPerLap:3, ...store.get('lastSettings', {}) });
  function render(){
    const root = $('#host');
    if(!roomCode){ built = null; return setup(root); }
    if(!S){ root.innerHTML = `<div class="wrap" style="margin-top:20vh;text-align:center"><h2>Reconnecting to room ${esc(roomCode)}…</h2><p class="muted">If this takes long, the server may be offline.</p><button class="btn" id="hNew">Make a new room</button></div>`;
      $('#hNew').onclick = () => { store.remove('host'); roomCode = null; setHash('#host'); render(); }; return; }
    console_(root);
  }
  function setForm(s){
    return `<div class="setgrid">
      <div><label class="label" for="sMode">Rules</label><select id="sMode"><option value="beginner" ${s.mode === 'beginner' ? 'selected' : ''}>Beginner</option><option value="advanced" ${s.mode === 'advanced' ? 'selected' : ''}>Advanced</option></select></div>
      <div><label class="label" for="sLaps">Laps</label><select id="sLaps">${[1,2,3,4,5,6,7,8,9,10].map(n => `<option ${s.laps === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div><label class="label" for="sPits">Pit stops per car</label><select id="sPits">${[0,1,2,3,4,5,6,7,8,9].map(n => `<option ${s.pits === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div><label class="label" for="sTimer">Turn timer</label><select id="sTimer">${[[0,'Off'],[20,'20 s'],[30,'30 s'],[45,'45 s'],[60,'60 s'],[90,'90 s']].map(([v, n]) => `<option value="${v}" ${s.timer === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    </div>
    <label class="toggle">Team race (teams of 2) <span class="opt-tag">Optional</span><input type="checkbox" id="sTeams" ${s.teams ? 'checked' : ''}></label>
    <label class="toggle">Build your own car (advanced) <span class="opt-tag">Optional</span><input type="checkbox" id="sBuild" ${s.buildCar ? 'checked' : ''}></label>
    <label class="toggle">Long-race repairs (+1 WP per lap past 3) <span class="custom-tag">Custom</span><input type="checkbox" id="sLong" ${s.longRepair !== false ? 'checked' : ''}></label>
    <label class="toggle">DRS (advanced only) <span class="custom-tag">Add-on</span><input type="checkbox" id="sDrs" ${s.drs ? 'checked' : ''}></label>
    <div class="toggle">Team radio <span class="custom-tag">Add-on</span><span class="grow"></span><select id="sRadioN" style="width:auto">${[[-1,'Off'],[1,'1 call / lap'],[2,'2 calls / lap'],[3,'3 calls / lap'],[5,'5 calls / lap'],[0,'Unlimited']].map(([v, n]) => `<option value="${v}" ${(s.radio === false ? -1 : s.radioPerLap) === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`;
  }
  function readForm(){
    return { mode:$('#sMode').value, laps:+$('#sLaps').value, pits:+$('#sPits').value, timer:+$('#sTimer').value,
      teams:$('#sTeams').checked, buildCar:$('#sBuild').checked, longRepair:$('#sLong').checked, drs:$('#sDrs').checked,
      radio:+$('#sRadioN').value !== -1, radioPerLap:Math.max(0, +$('#sRadioN').value) };
  }
  function setup(root){
    const s = defaults();
    root.innerHTML = `<div class="scroll" style="height:100%"><div class="wrap stack">
      <div class="row"><h1 class="grow">Host a race</h1><button class="btn ghost sm" id="hHome">Home</button></div>
      <p class="muted">Pick the rules, make the room, then open the TV window on the TV. Everyone, including you, joins on their phone with the room code.</p>
      <div class="card stack">${setForm(s)}</div>
      <button class="btn go" id="hCreate">Make the room</button>
      <div class="row small"><span class="pill" id="serverPill">${Server.online ? 'Servers online' : 'Connecting…'}</span></div>
    </div></div>`;
    $('#sLaps').onchange = () => { $('#sPits').value = Math.max(0, +$('#sLaps').value - 1); };
    $('#hHome').onclick = () => { location.hash = ''; };
    $('#hCreate').onclick = () => { const st = readForm(); store.set('lastSettings', st); Net.send({ t:'create', settings:st }); };
  }
  function console_(root){
    const r = S.race;
    if(built !== 'console'){
      built = 'console';
      root.innerHTML = `<div class="layout"><div class="main"><div id="hBoard"></div></div><div class="side" id="hSide"></div></div>`;
      board = Board.create($('#hBoard'), { interactive:true, onReady:() => side() });
    }
    side();
  }
  function side(){
    const r = S.race, el = $('#hSide'); if(!el) return;
    if(board && board.data && r){ board.setCars(r.cars, S.players, { active:r.current }); board.setDebris(r.debris); }
    const tvUrl = location.pathname + '#tv/' + S.code;
    const st = S.settings;
    const cur = r && player(r.current);
    const focusId = document.activeElement && document.activeElement.id;
    el.innerHTML = `
      <div class="row"><div class="grow"><span class="label">Room code</span><div style="font-size:34px;font-weight:900;letter-spacing:.12em">${esc(S.code)}</div></div><a class="btn go" href="${tvUrl}" target="fdtv" rel="noopener">Open TV window</a></div>
      <p class="muted small">Drag the TV window onto the TV and press F11 for full screen. Join on your own phone too: you drive from there.</p>
      ${r ? `<div class="card stack"><div class="row"><b class="grow">${r.phase === 'done' ? 'Race finished' : r.phase === 'grid' ? 'Rolling for the grid' : r.phase === 'intro' ? 'Qualifying results and track tour' : `Round ${r.round}: ${cur ? esc(cur.name) : ''}`}</b><span class="pill">${st.mode} · ${r.laps} lap${r.laps > 1 ? 's' : ''}</span></div>
          ${r.phase === 'intro' ? '<button class="btn sm go" id="hSkip">Skip the intro and start</button>' : ''}
          <div class="row"><button class="btn sm" id="hUndo" ${S.canUndo ? '' : 'disabled'}>Undo last move</button><button class="btn sm" id="hRestart">New race (same drivers)</button></div></div>` : ''}
      <div class="card stack"><div class="row"><b class="grow">Drivers (${S.players.length}/10)</b>${!r ? '<button class="btn sm" id="hBot">Add a bot</button>' : ''}</div>
        <div class="plist">${S.players.map(p => { const c = r && r.cars[p.pid];
          return `<div class="prow"><span class="dot ${p.online || p.bot ? 'on' : ''}"></span><span class="numchip" style="background:${p.color};color:${Board.contrast(p.color)}">${esc(p.number)}</span><span class="nm">${esc(p.name)}${p.bot ? ' <span class="muted small">bot</span>' : ''}</span>
          ${c ? `<span class="muted small">${c.status === 'racing' ? esc(wpText(c)) : c.status === 'finished' ? 'P' + c.rank : 'Out'}</span>` : ''}
          ${st.teams && !r ? `<select data-assign="${p.pid}"><option value="">No team</option>${S.teams.map((t, i) => `<option value="${i}" ${p.team === i ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>` : ''}
          ${(!r || !p.bot) ? `<button class="btn sm ghost" data-kick="${p.pid}" title="${r ? 'Hand this car to a bot' : 'Remove'}">${r ? 'Bot' : '✕'}</button>` : ''}</div>`; }).join('') || '<p class="muted small">Nobody yet. Share the code.</p>'}</div>
        ${!r ? `<button class="btn go" id="hStart" ${S.players.length < 2 ? 'disabled' : ''}>Start the race</button>` : ''}</div>
      ${st.teams ? `<div class="card stack"><b>Teams</b>${S.teams.map((t, i) => `<div class="teamedit"><input type="color" value="${t.color}" data-tcol="${i}" aria-label="Team colour"><input value="${esc(t.name)}" data-tname="${i}" maxlength="16" aria-label="Team name"></div>`).join('')}</div>` : ''}
      ${!r ? `<div class="card stack"><b>Rules</b>${setForm(st)}</div>` : ''}
      <div class="card stack"><b>House rules shown to players</b><ul class="small" style="padding-left:18px;display:grid;gap:4px">${Rules.custom(st)}</ul></div>
      <button class="btn ghost" id="hEnd">End room</button>
      <div class="credits"><img src="assets/sdg-logo.png" alt=""><div>Formula D © Éric Randall &amp; Laurent Lavaur · Asmodee · Schulz Design Group<br><b>Made and powered by SCODE</b> · ${esc(S.version)}</div></div>`;
    const on = (id, fn) => { const x = $('#' + id); if(x) x.onclick = fn; };
    on('hBot', () => Net.send({ t:'addbot' }));
    on('hStart', () => Net.send({ t:'start' }));
    on('hUndo', () => Net.send({ t:'undo' }));
    on('hSkip', () => Net.send({ t:'skipintro' }));
    on('hRestart', () => { if(confirmBox('Start a new race with the same drivers?')) Net.send({ t:'restart' }); });
    on('hEnd', () => { if(confirmBox('End the room for everyone?')){ Net.send({ t:'end' }); store.remove('host'); roomCode = null; S = null; setHash('#host'); built = null; render(); } });
    el.querySelectorAll('[data-kick]').forEach(b => b.onclick = () => Net.send({ t:'kick', pid:b.dataset.kick }));
    el.querySelectorAll('[data-assign]').forEach(s => s.onchange = () => Net.send({ t:'assign', pid:s.dataset.assign, team:s.value === '' ? null : +s.value }));
    el.querySelectorAll('[data-tname]').forEach(i => i.onchange = () => Net.send({ t:'team', index:+i.dataset.tname, name:i.value }));
    el.querySelectorAll('[data-tcol]').forEach(i => i.onchange = () => Net.send({ t:'team', index:+i.dataset.tcol, color:i.value }));
    if($('#sMode')){
      const push = () => { const s2 = readForm(); store.set('lastSettings', s2); Net.send({ t:'settings', settings:s2 }); };
      ['sMode','sPits','sTimer','sTeams','sBuild','sLong','sDrs','sRadioN'].forEach(id => $('#' + id).onchange = push);
      $('#sLaps').onchange = () => { $('#sPits').value = Math.max(0, +$('#sLaps').value - 1); push(); };
    }
    if(focusId && $('#' + focusId)) $('#' + focusId).focus();
  }
  // in-page confirm (some in-app browsers block window.confirm)
  function confirmBox(msg){ try{ const r = window.confirm(msg); return r === undefined ? true : r; }catch(e){ return true; } }
  return { render };
})();


/* =================================================================== TV */
const TV = (() => {
  let board = null, mode = null, queue = [], busy = false, seen = 0, lastState = null, car3d = null, alt = 0;
  let shown = null, activePid = null, flyStarted = false, recvAt = Date.now(), busySince = 0, gen = 0, movesSince3D = 9;
  const stats = {}; const stat = pid => stats[pid] || (stats[pid] = { passes:0, lost:0, longest:0, spins:0, stalls:0, drs:0, great:0 });
  let prevRank = {}, arrows = {};
  const wait = ms => new Promise(r => setTimeout(r, ms));

  function boot(){
    const root = $('#tv');
    root.innerHTML = `<div class="center"><div><h1>Formula D</h1><p class="muted">Connecting to room ${esc(roomCode)}…</p></div></div>`;
    setInterval(() => { alt = Math.floor(Date.now() / 60000) % 2; if(mode === 'race') tower(); }, 5000);
    setInterval(() => islandTimer(), 250);
    // watchdog: never let the playback get stuck
    setInterval(() => { if(busy && Date.now() - busySince > 25000){ gen++; busy = false; queue.length = 0; shown = null; syncCars(); ack(); } }, 2000);
  }
  function soundGate(root){
    if(Sound.on) return;
    const g = document.createElement('div'); g.className = 'soundgate';
    g.innerHTML = `<button class="btn go" style="font-size:1.6vw;padding:1.2vw 2.4vw">Click to start the TV (with sound)</button>`;
    g.onclick = () => { Sound.unlock(); g.remove(); try{ document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}); }catch(e){} };
    root.appendChild(g);
  }
  function ack(){ if(lastState && lastState.race) Net.send({ t:'tvdone', ev:seen }); }

  function render(){
    recvAt = Date.now();
    const root = $('#tv');
    lastState = S;
    if(!S.race){ if(mode !== 'lobby'){ mode = 'lobby'; seen = 0; queue = []; flyStarted = false; lobbyBuild(root); } lobbyUpdate(); return; }
    if(mode !== 'race'){
      mode = 'race'; car3d = null; flyStarted = false;
      root.innerHTML = `<div class="tvgrid"><div class="stage" id="stage"><div id="tvBoard"></div><div class="island" id="island" hidden></div><div class="vignette"></div></div>
        <div class="tower"><div class="thead"><img src="assets/fd-logo.jpg" alt=""><div><b id="tvRound"></b><span id="tvLap"></span></div></div>
          <div class="trows" id="trows"></div><div class="log" id="tvLog"></div>
          <div class="credits tvcred"><img src="assets/sdg-logo.png" alt=""><div>Formula D © Éric Randall &amp; Laurent Lavaur · Asmodee · Schulz Design Group<br><b>Made and powered by SCODE</b> · ${esc(S.version)}</div></div></div></div>`;
      soundGate(root);
      board = Board.create($('#tvBoard'), { camera:true, onReady:() => { shown = null; syncCars(); pump(); } });
      S.race.events.filter(e => e.kind !== 'turn').slice(-6).forEach(e => logEv(e));
      seen = S.race.events.length ? S.race.events[S.race.events.length - 1].id : 0;
      shown = null; ack();
    }
    for(const e of S.race.events){ if(e.id > seen){ seen = e.id; queue.push(e); } }
    const r = S.race;
    $('#tvRound').textContent = r.phase === 'grid' ? 'Qualifying' : r.phase === 'intro' ? 'Grid set' : r.phase === 'done' ? 'Finished' : `Round ${r.round}`;
    const lead = sortCars(S)[0]; $('#tvLap').textContent = lead && r.cars[lead.pid] ? `Lap ${lapOf(r.cars[lead.pid], r.laps)} / ${r.laps}` : '';
    tower(); gridOverlay(); intro();
    if(!busy) pump();
  }

  /* ---------- car positions follow the events, not the latest state */
  function resetShown(){
    shown = {};
    const cars = lastState.race.cars;
    for(const pid in cars) shown[pid] = { space:cars[pid].space, inBox:cars[pid].inBox, status:cars[pid].status, spun:cars[pid].spun };
  }
  function displayCars(){
    const cars = lastState.race.cars, out = {};
    for(const pid in cars) out[pid] = { ...cars[pid], ...(shown && shown[pid] ? shown[pid] : {}) };
    return out;
  }
  function syncCars(){
    if(!(board && board.data && lastState && lastState.race)) return;
    if(!shown || (!busy && !queue.length)) resetShown();
    board.setCars(displayCars(), lastState.players, { active:activePid });
    board.setDebris(lastState.race.debris);
  }
  function followActive(z = 1.9){
    const p = activePid && board.carXY(activePid);
    if(p) board.camTo(p.x, p.y, z, .06);
  }
  // running order from what the TV is showing (for overtakes)
  function shownOrder(){
    const r = lastState.race, d = board.data;
    return Object.keys(shown || {}).filter(pid => shown[pid].status === 'racing' && shown[pid].space).map(pid => {
      const s = d.byId[shown[pid].space]; return { pid, v:(r.cars[pid].crossings || 0) + (s ? s.prog : 0) };
    }).sort((a, b) => b.v - a.v).map(x => x.pid);
  }

  /* ---------- lobby */
  function lobbyBuild(root){
    const joinUrl = location.origin + location.pathname + '#join/' + S.code;
    root.innerHTML = `<div class="lobby"><div class="left">
        <img class="logo" src="assets/fd-logo.jpg" alt="Formula D">
        <div class="joinbox"><div class="qr" id="qr"></div><div><div style="font-weight:800;font-size:1.3vw">Scan, or go to the site and enter</div><div class="code">${esc(S.code)}</div><div class="url">${esc(joinUrl)}</div></div></div>
        <div class="rules" id="lRules"></div>
      </div>
      <div class="right"><div class="car3d" id="car3d"></div><div class="drivers" id="drivers"></div>
        <div class="foot"><img src="assets/sdg-logo.png" alt=""><span>Formula D © Éric Randall &amp; Laurent Lavaur · Asmodee · Schulz Design Group · <b style="color:var(--ink)">Made and powered by SCODE</b> · ${esc(S.version)}</span></div></div></div>`;
    soundGate(root);
    try{ new QRCode($('#qr'), { text:joinUrl, width:512, height:512, correctLevel:QRCode.CorrectLevel.M }); }catch(e){ $('#qr').textContent = 'QR unavailable'; }
    const start3d = () => { if(!$('#car3d')) return; if(window.THREE) car3d = Car3D($('#car3d')); else setTimeout(start3d, 300); };
    start3d();
  }
  function lobbyUpdate(){
    const st = S.settings, rl = $('#lRules'); if(!rl) return;
    rl.innerHTML = `<div style="font-weight:900;font-size:1.6vw;color:var(--ink)">${st.mode === 'advanced' ? 'Advanced rules' : 'Beginner rules'} · ${st.laps} lap${st.laps > 1 ? 's' : ''} · Monaco${st.drs ? ' · DRS' : ''}</div><ul style="padding-left:1.4vw;display:grid;gap:.3vw">${Rules.custom(st)}</ul>`;
    $('#drivers').innerHTML = S.players.map(p => `<div class="dcard" style="border-color:${p.color}"><div class="ph" style="${phStyle(p)}">${p.photo ? '' : initials(p)}</div><div><b>${esc(p.name)}</b><span>#${esc(p.number)}${st.teams && p.team != null ? ' · ' + esc(teamName(p.team)) : ''}${p.bot ? ' · bot' : ''}</span></div></div>`).join('')
      || '<div class="muted" style="font-size:1.3vw">Waiting for drivers…</div>';
    if(car3d) car3d.colors(S.players.map(p => p.color));
  }

  /* ---------- qualifying shake, results, fly-over */
  function gridOverlay(){
    const r = lastState.race, stage = $('#stage'); if(!stage) return;
    let ov = $('#gridOv');
    if(r.phase !== 'grid'){ if(ov) ov.remove(); return; }
    if(!ov){ ov = document.createElement('div'); ov.id = 'gridOv'; ov.className = 'gridroll'; stage.appendChild(ov); }
    ov.innerHTML = `<div style="display:grid;gap:2vw;justify-items:center"><h1 style="font-size:3vw">Qualifying</h1><p class="muted" style="font-size:1.3vw">Everyone rolls the black die on their phone. Highest roll takes pole.${r.gridTied.length < lastState.players.length ? ' Ties roll again!' : ''}</p>
      <div class="gl">${lastState.players.map(p => { const v = r.gridRolls[p.pid]; const waiting = r.gridTied.includes(p.pid) && v == null;
        return `<div class="gc" style="border-color:${p.color}"><div class="die${waiting ? ' tumble' : ' landed'}"><svg viewBox="0 0 100 100"><g fill="#1a1c22" stroke="rgba(255,255,255,.35)" stroke-width="2.5">${dieShape('black')}</g></svg><b>${v ?? '?'}</b></div><b>${esc(p.name)}</b><span class="muted" style="font-size:.9vw">${waiting ? 'rolling…' : r.gridTied.includes(p.pid) ? '' : 'locked in'}</span></div>`; }).join('')}</div></div>`;
  }
  function intro(){
    const r = lastState.race, stage = $('#stage'); if(!stage) return;
    let q = $('#qualiOv');
    if(r.phase !== 'intro' || !lastState.introUntil){ if(q) q.remove(); const t = $('#flyTag'); if(t) t.remove(); return; }
    const startLocal = lastState.introStart - clockOffset, endLocal = lastState.introUntil - clockOffset;
    const flyAt = startLocal + Math.max(3000, endLocal - startLocal - 14000);
    if(Date.now() < flyAt){
      if(!q){
        q = document.createElement('div'); q.id = 'qualiOv'; q.className = 'quali'; stage.appendChild(q);
        const rolls = (r.events.find(e => e.kind === 'grid') || {}).rolls || {};
        const order = r.order.map(pid => player(pid)).filter(Boolean);
        q.innerHTML = `<div><h1>Qualifying results</h1><div class="qlist">${order.map((p, i) => `<div class="qrow" style="border-color:${p.color};animation-delay:${i * .25}s"><span class="p">P${i + 1}</span><div class="ph" style="${phStyle(p)}">${p.photo ? '' : initials(p)}</div><b>${esc(p.name)}</b><span>rolled ${rolls[p.pid] ?? '–'}</span></div>`).join('')}</div><div class="count" id="qCount"></div></div>`;
        const tick = () => { const c = $('#qCount'); if(!c) return; const left = Math.max(0, Math.ceil((flyAt - Date.now()) / 1000)); c.textContent = `Track tour in ${left}s`; if(left > 0) setTimeout(tick, 500); else intro(); };
        tick();
      }
      return;
    }
    if(q) q.remove();
    if(!flyStarted){ flyStarted = true; flyover(Math.max(4000, endLocal - Date.now() - 2500)); }
  }
  function flyover(ms){
    const d = board && board.data; if(!d) return;
    const tag = document.createElement('div'); tag.id = 'flyTag'; tag.className = 'flytag'; tag.textContent = 'Monaco · track tour';
    $('#stage').appendChild(tag);
    const pts = d.spaces.filter(s => s.lane === 0).sort((a, b) => a.i - b.i);
    const fin = pts.findIndex(s => s.id === d.finish);
    const loop = pts.slice(fin).concat(pts.slice(0, fin + 1)).map(s => s.c);
    const t0 = performance.now(); let done = false;
    const end = () => { if(done) return; done = true; tag.remove(); board.reset(); };
    const step = t => {
      if(done) return;
      const k = Math.max(0, Math.min(1, (t - t0) / ms));
      const f = k * (loop.length - 1), i = Math.floor(f), u = f - i;
      const a = loop[i], b = loop[Math.min(loop.length - 1, i + 1)];
      board.setView(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, 2.6 - 1.2 * Math.max(0, (k - .85) / .15));
      if(k < 1) requestAnimationFrame(step); else end();
    };
    requestAnimationFrame(step); setTimeout(end, ms + 500);
  }

  /* ---------- timing tower */
  function tower(){
    const st = lastState; if(!st || !st.race) return;
    const r = st.race, order = sortCars(st), el = $('#trows'); if(!el) return;
    const lead = order[0] && r.cars[order[0].pid];
    const nowT = Date.now();
    if(r.phase !== 'intro' && r.phase !== 'grid') order.forEach((p, i) => { const was = prevRank[p.pid]; if(was != null && was !== i) arrows[p.pid] = { d:was - i, until:nowT + 9000 }; prevRank[p.pid] = i; });
    el.innerHTML = order.slice(0, 10).map((p, i) => {
      const c = r.cars[p.pid];
      const ar = arrows[p.pid] && arrows[p.pid].until > nowT ? arrows[p.pid] : null;
      let gap = '';
      if(c.status === 'finished') gap = 'FIN';
      else if(c.status === 'out') gap = 'OUT';
      else if(i === 0) gap = 'Leader';
      else { const ref = alt ? r.cars[order[i - 1].pid] : lead; gap = '+' + Math.max(0, Math.round(((ref.status === 'finished' ? c.dist + .001 : ref.dist) - c.dist) * LAP_SPACES)) + (alt ? ' ▲' : ''); }
      const drs = st.settings.drs && r.drsArmed && r.drsArmed[p.pid] && c.status === 'racing';
      return `<div class="trow${r.current === p.pid ? ' active' : ''}${c.status !== 'racing' ? ' ' + c.status : ''}">
        <span class="tp">${i + 1}${ar ? `<i class="parr ${ar.d > 0 ? 'up' : 'down'}">${ar.d > 0 ? '▲' : '▼'}${Math.abs(ar.d)}</i>` : ''}</span><span class="tc" style="background:${p.color}"></span>
        <div class="ph" style="${phStyle(p)}">${p.photo ? '' : initials(p)}</div>
        <div class="tn"><b>${esc(p.name)}</b><span>${c.status === 'racing' ? esc(wpShort(c)) : ''}${drs ? ' <em>DRS</em>' : ''}</span></div>
        <span class="tg">${gap}</span>${c.gear ? `<span class="tgear" style="background:${GEARCOL[c.gear]};color:${c.gear === 1 ? '#141414' : '#fff'}">${c.gear}</span>` : '<span class="tgear"></span>'}</div>`;
    }).join('');
  }

  /* ---------- island (active driver) */
  function island(p, text){
    const el = $('#island'); if(!el) return;
    if(!p){ el.hidden = true; return; }
    el.hidden = false;
    el.style.setProperty('--c', p.color);
    el.innerHTML = `<div class="ph" style="${phStyle(p)}">${p.photo ? '' : initials(p)}</div><div><div class="t1">${esc(p.name)}</div><div class="t2">${esc(text || '')}</div></div><span class="timer" id="isTimer"></span>`;
    islandTimer();
  }
  function islandTimer(){
    const t = $('#isTimer'); if(!t || !lastState) return;
    if(!lastState.deadline){ t.textContent = ''; return; }
    t.textContent = Math.max(0, Math.ceil((lastState.deadline - (lastState.now + (Date.now() - recvAt))) / 1000)) + 's';
  }
  function phaseText(r){
    return { start:'Start: rolling the black die', gear:'Choosing a gear', roll:'Rolling 1st gear', move:`Rolled ${r.pending && r.pending.roll}: choosing a space`, slip:'Slipstream: 3 more spaces?' }[r.phase] || '';
  }

  /* ---------- playback: one event at a time, so everyone can follow */
  async function pump(){
    if(busy || !board || !board.data) return;
    busy = true; busySince = Date.now();
    const my = gen;
    try{
      while(queue.length && my === gen){ const e = queue.shift(); busySince = Date.now(); await play(e); if(my !== gen) return; ack(); }
    }catch(err){ ErrorReport.report(err, 'tv'); }
    if(my !== gen) return;        // the watchdog took over
    busy = false;
    syncCars(); ack();
    const r = lastState && lastState.race;
    if(r && !['done', 'grid', 'intro'].includes(r.phase)){
      activePid = r.current; syncCars();
      const p = player(r.current); if(p) island(p, phaseText(r));
      followActive();
    } else island(null);
  }

  async function play(e){
    const p = e.pid ? player(e.pid) : null;
    const quick = queue.length > 60;
    const stage = $('#stage');
    switch(e.kind){
      case 'grid':
        logEv(e);
        if(shown) e.order.forEach((pid, i) => { const g = board.data.grid.find(x => x.pos === i + 1); if(g && shown[pid]) shown[pid].space = g.space; });
        syncCars(); board.reset(); break;
      case 'lights_out':
        Sound.play('start', .9); await lights(); break;
      case 'turn':
        activePid = e.pid; syncCars();
        if(!p || quick) break;
        followActive();
        island(p, 'Up next');
        await driverCard(p, e.pid); break;
      case 'gear': logEv(e); if(p) island(p, `Gear ${e.gear}`); break;
      case 'drs_open':
        if(e.pid) stat(e.pid).drs++;
        logEv(e); if(p && !quick) await FX.drs(stage, { color:p.color, name:p.name, bonus:e.bonus }); break;
      case 'drs_close': break;
      case 'drs_detect': logEv(e); if(p && !quick) await banner(`DRS enabled · ${p.name}`, 'green', 1800); break;
      case 'roll':
        if(p){
          island(p, `Gear ${e.gear}`);
          if(!quick) await FX.dice(stage, { kind:e.gear, value:e.roll, label:`${p.name} · gear ${e.gear}`, sub:e.drs ? `+${e.drs} DRS = ${e.roll + e.drs} spaces` : 'spaces' });
          island(p, `Rolled ${e.roll}${e.drs ? ` +${e.drs} DRS` : ''}`); logEv(e);
        }
        break;
      case 'start_roll':
        if(p){
          if(!quick) await FX.dice(stage, { kind:'black', value:e.roll, label:`${p.name} · start`, sub:e.result === 'stall' ? 'STALLED!' : e.result === 'great' ? 'GREAT START! +4' : 'clean getaway' });
          logEv(e);
          if(e.result === 'stall') stat(e.pid).stalls++; if(e.result === 'great') stat(e.pid).great++;
          if(!quick && e.result === 'stall') await banner(`${p.name} stalls on the grid!`, 'bad');
          if(!quick && e.result === 'great') await banner(`${p.name} rockets off the line!`, 'good');
        }
        break;
      case 'move': await moveEv(e, p, quick); break;
      case 'collision_roll':
        if(p){
          const at = board.carXY(e.pid);
          if(!quick){
            if(at) board.camTo(at.x, at.y, 2.6, .1);
            await FX.dice(stage, { kind:'black', value:e.roll, label:`${p.name} · collision check`, sub:e.hit ? 'CONTACT!' : 'no contact' });
          }
          if(e.hit){ Sound.play('crash', .8); if(at) board.burst(at.x, at.y, 'crash'); board.shake(); if(!quick) await banner(`CONTACT! ${p.name} loses 1 ${lastState.settings.mode === 'advanced' ? 'body ' : ''}WP`, 'bad', 2200, true); }
          logEv(e);
        }
        break;
      case 'engine_roll':
        if(p){ if(!quick) await FX.dice(stage, { kind:'black', value:e.roll, label:`${p.name} · engine check`, sub:e.hit ? 'ENGINE DAMAGE' : 'engine holds' }); logEv(e); }
        break;
      case 'debris_roll':
        if(p){ if(!quick) await FX.dice(stage, { kind:'black', value:e.roll, label:`${p.name} · debris`, sub:e.hit ? 'HIT THE DEBRIS' : 'clean through' }); logEv(e); }
        break;
      case 'engine_strain': logEv(e); if(!quick) await banner('Engine strain! Every car in 5th and 6th checks its engine', 'bad'); break;
      case 'overshoot': {
        logEv(e);
        const at = board.carXY(e.pid);
        if(at){ board.camTo(at.x, at.y, 3, .12); board.burst(at.x, at.y, 'flash', '#e3262e'); }
        if(!quick) await banner(e.elim ? `${p ? p.name : ''} overshoots ${e.corner} and is OUT!` : e.n === 1 ? `${p ? p.name : ''} overshoots ${e.corner} by ONE space!` : `${p ? p.name : ''} overshoots ${e.corner} by ${e.n}!`, 'bad', 2600, true);
        break;
      }
      case 'spin':
        logEv(e); if(shown && shown[e.pid]) shown[e.pid].spun = true; if(e.pid) stat(e.pid).spins++;
        Sound.play('crash2', .5); await board.spin(e.pid);
        if(!quick && p) await FX.spinout(stage, { color:p.color, number:p.number, name:p.name });
        break;
      case 'out': {
        const at = board.carXY(e.pid);
        Sound.play('crash2', .9); if(at){ board.burst(at.x, at.y, 'crash'); board.camTo(at.x, at.y, 2.6, .1); } board.shake();
        logEv(e); if(!quick && p) await FX.crash(stage, { color:p.color, number:p.number, name:p.name, why:e.why || '' });
        if(shown && shown[e.pid]) shown[e.pid].status = 'out'; syncCars(); break;
      }
      case 'pit':
        logEv(e);
        if(shown && shown[e.pid]){ shown[e.pid].inBox = true; shown[e.pid].space = lastState.race.cars[e.pid].space; } syncCars();
        if(!quick){ await banner(`${p ? p.name : ''} dives into the pits`, 'good', 1800); if(e.roll && p) await FX.dice(stage, { kind:'black', value:e.roll, label:`${p.name} · pit crew`, sub:e.result === 'quick' ? `quick stop: out for ${e.spaces}` : 'slow stop: waits a round' }); }
        break;
      case 'slip_offer': logEv(e); if(!quick && p) await banner(`${p.name} catches the slipstream!`, 'good', 1600); break;
      case 'finish':
        Sound.play('cheer', .9); logEv(e); if(shown && shown[e.pid]) shown[e.pid].status = 'finished'; syncCars();
        if(!quick && p && e.rank === 1) await FX.win(stage, { color:p.color, number:p.number, name:p.name });
        else if(!quick) await banner(`${p ? p.name : ''} finishes P${e.rank}`, 'win', 2400);
        break;
      case 'race_over': logEv(e); if(!$('#tv .results')) results(); break;
      case 'undo': logEv(e); queue.length = 0; shown = null; syncCars(); board.reset(); break;
      case 'wear': logEv(e); if(e.pid) stat(e.pid).lost += e.n || 0; break;
      case 'round': case 'timeout': logEv(e); break;
      default: break;
    }
  }

  async function moveEv(e, p, quick){
    if(!p) return;
    const before = shown ? shownOrder() : [];
    syncCars();
    const steps = Math.max(1, e.steps);
    const per = quick ? 15 : Math.max(190, Math.min(360, 6500 / steps));
    if(!quick){ const s0 = board.data.byId[e.path[0]]; if(s0) board.camTo(s0.c[0], s0.c[1], steps > 14 ? 1.7 : 2.1, .08); await wait(450); }
    if(shown && shown[e.pid]) shown[e.pid].spun = false;       // a spun car turns back round as it drives off
    if(e.pid) stat(e.pid).longest = Math.max(stat(e.pid).longest, steps);
    Sound.play('car', steps >= 10 ? .6 : .35, Math.min(7000, steps * per + 400));
    await board.animate(e.pid, e.path, per, { follow:!quick });
    if(shown && shown[e.pid] && e.path && e.path.length){ shown[e.pid].space = e.path[e.path.length - 1]; shown[e.pid].inBox = false; }
    syncCars(); logEv(e);
    movesSince3D++;
    if(quick) return;
    // drama: overtakes, the lead, and parking right in front of a corner
    const after = shownOrder();
    const was = before.indexOf(e.pid), now = after.indexOf(e.pid);
    if(was > 0 && now >= 0 && now < was){
      const passed = before.slice(now, was).filter(x => x !== e.pid).map(x => player(x)).filter(Boolean);
      if(passed.length){
        stat(e.pid).passes += passed.length;
        const names = passed.length > 2 ? `${passed.length} cars` : passed.map(x => x.name).join(' and ');
        const lead = now === 0;
        // 3D replay for the big moments only, so a 10-car race keeps moving: a new leader (after the start),
        // or a pass when no replay has played for the last few moves. Everything else gets a quick banner.
        const big = (e.round || 1) >= 2 && (lead || movesSince3D >= 5);
        Sound.play('crowd', lead ? .8 : .45);
        if(big){
          movesSince3D = 0;
          await FX.overtake($('#stage'), { a:{ color:p.color, number:p.number }, b:{ color:passed[0].color, number:passed[0].number },
            text:lead ? 'INTO THE LEAD!' : 'OVERTAKE!', sub:`${p.name} passes ${names}` });
        } else {
          await banner(lead ? `${p.name} takes the lead!` : `${p.name} passes ${names}`, lead ? 'win' : 'good', 1400);
        }
      }
    }
    const end = board.data.byId[e.path[e.path.length - 1]];
    if(end && end.corner == null && !end.pit){
      const nx = board.data.byId[end.next[0]];
      if(nx && nx.corner != null && Math.random() < .5){ await banner(`${p.name} parks it right before ${board.data.corners[nx.corner].name}!`, 'warn', 1300); }
    }
    await wait(600);
  }

  async function lights(){
    const stage = $('#stage'); if(!stage) return;
    const L = document.createElement('div'); L.className = 'lights';
    L.innerHTML = `<div class="lrow">${[0,1,2,3,4].map(() => '<span><i></i><i></i></span>').join('')}</div><b>LIGHTS OUT</b>`;
    stage.appendChild(L);
    for(let i = 0; i < 5; i++){ await wait(600); L.querySelectorAll('span')[i].classList.add('on'); }
    await wait(900); L.classList.add('go'); await wait(1500); L.remove();
  }
  async function driverCard(p, pid){
    const stage = $('#stage'); if(!stage) return;
    const c = lastState.race.cars[pid] || {};
    const order = sortCars(lastState), pos = order.findIndex(q => q.pid === pid) + 1;
    const team = lastState.settings.teams && p.team != null ? teamName(p.team) : '';
    const d = document.createElement('div'); d.className = 'drivercard';
    d.innerHTML = `<div class="dc" style="--c:${p.color}"><div class="photo" style="background-image:${photoUrl(p) ? `url('${photoUrl(p)}')` : 'none'}">${photoUrl(p) ? '' : esc(p.number)}</div>
      <div class="info"><span class="pos">P${pos}</span><div><div class="nm">${esc(p.name)}</div><div class="meta">#${esc(p.number)}${team ? ' · ' + esc(team) : ''} · gear ${c.gear || '–'} · ${esc(wpShort(c.wp ? c : { wp:{ all:'' } }))}</div></div></div></div>`;
    stage.appendChild(d);
    if(Math.random() < .3) Sound.play('radio', .45);
    await wait((lastState.players || []).length > 6 ? 1150 : 1700);      // shorter with a big grid, so rounds keep moving
    d.classList.add('out'); await wait(300); d.remove();
  }
  async function banner(text, cls, ms = 2400, big = false){
    const stage = $('#stage'); if(!stage) return;
    const b = document.createElement('div'); b.className = 'banner ' + (cls || '') + (big ? ' big' : ''); b.innerHTML = `<span>${esc(text)}</span>`; stage.appendChild(b);
    if(big){ const f = document.createElement('div'); f.className = 'flash ' + (cls || ''); stage.appendChild(f); setTimeout(() => f.remove(), 700); }
    await wait(ms); b.classList.add('out'); await wait(250); b.remove();
  }
  function logEv(e){
    const L = $('#tvLog'); if(!L) return;
    const p = e.pid ? player(e.pid) : null, n = p ? `<b>${esc(p.name)}</b>` : '';
    let txt = '', cls = '';
    switch(e.kind){
      case 'grid': txt = 'Grid set'; cls = 'good'; break;
      case 'round': txt = `Round ${e.n}`; break;
      case 'gear': txt = `${n} ${e.gear > e.old ? 'shifts up' : e.gear < e.old ? 'shifts down' : 'holds'} to ${e.gear}`; break;
      case 'roll': txt = `${n} rolls ${e.roll}${e.drs ? ` +${e.drs} DRS` : ''} in gear ${e.gear}`; break;
      case 'start_roll': txt = `${n} start: ${e.roll} (${e.result === 'stall' ? 'stalled' : e.result === 'great' ? 'great start' : 'normal'})`; cls = e.result === 'stall' ? 'bad' : e.result === 'great' ? 'good' : ''; break;
      case 'move': txt = e.pit_exit ? `${n} leaves the pits` : `${n} moves ${e.steps}${e.slip ? ' in the slipstream' : ''}`; break;
      case 'wear': txt = `${n} −${e.n} ${e.part === 'all' ? 'WP' : e.part} (${esc(e.why)})`; cls = 'bad'; break;
      case 'collision_roll': if(!e.hit) return; txt = `${n} collides`; cls = 'bad'; break;
      case 'engine_roll': if(!e.hit) return; txt = `${n} engine damage`; cls = 'bad'; break;
      case 'debris_roll': if(!e.hit) return; txt = `${n} hits debris`; cls = 'bad'; break;
      case 'engine_strain': txt = `${n} strains the engine`; cls = 'bad'; break;
      case 'overshoot': txt = `${n} overshoots ${esc(e.corner)}${e.elim ? ', out' : ` by ${e.n}`}`; cls = 'bad'; break;
      case 'spin': txt = `${n} spins`; cls = 'bad'; break;
      case 'out': txt = `${n} is out (${esc(e.why)})`; cls = 'bad'; break;
      case 'pit': txt = `${n} pits`; cls = 'good'; break;
      case 'slip_offer': txt = `${n} slipstreams`; cls = 'good'; break;
      case 'drs_detect': txt = `${n} DRS enabled`; cls = 'drs'; break;
      case 'drs_open': txt = `${n} opens DRS +${e.bonus}`; cls = 'drs'; break;
      case 'finish': txt = `${n} finishes P${e.rank}`; cls = 'good'; break;
      case 'race_over': txt = 'Race over'; cls = 'good'; break;
      case 'timeout': txt = `${n} ran out of time`; break;
      case 'undo': txt = 'The host undid the last move'; break;
      default: return;
    }
    const it = document.createElement('div'); it.className = 'item ' + cls;
    it.innerHTML = `<span class="sw" style="background:${p ? p.color : '#444'}"></span><span>${txt}</span>`;
    L.prepend(it);
    while(L.children.length > 6) L.lastChild.remove();
  }
  function results(){
    const st = lastState, r = st.race, root = $('#tv'); if(!root || !r.results) return;
    const ov = document.createElement('div'); ov.className = 'results';
    const pod = [1, 0, 2].map(i => { const pid = r.results[i]; if(!pid) return ''; const p = player(pid);
      return `<div class="pod"><div class="ph" style="${phStyle(p)}">${p.photo ? '' : initials(p)}</div><b style="font-size:1.4vw">${esc(p.name)}</b><div class="blk" style="height:${[12, 16, 9][i === 0 ? 1 : i === 1 ? 0 : 2]}vw">${i + 1}</div></div>`; }).join('');
    const teams = st.settings.teams && r.teamResults ? `<table>${r.teamResults.map(([t, pts], i) => `<tr><td>${i + 1}</td><td><b style="color:${st.teams[t].color}">${esc(st.teams[t].name)}</b></td><td>${pts} pts</td></tr>`).join('')}</table>` : '';
    ov.innerHTML = `<div class="resgrid"><div style="display:grid;gap:2vw;justify-items:center"><h1 style="font-size:3.4vw">Race results</h1><div class="podium">${pod}</div></div>
      <div style="display:grid;gap:2vw;align-content:center"><table>${r.results.map((pid, i) => { const p = player(pid), c = r.cars[pid]; return `<tr><td>${i + 1}</td><td><b>${esc(p.name)}</b></td><td class="muted">${c.status === 'out' ? 'Out' : 'Finished'}</td>${st.settings.teams ? `<td>${c.points} pts</td>` : ''}</tr>`; }).join('')}</table>${teams ? '<h2 style="font-size:1.6vw">Teams</h2>' + teams : ''}</div></div>
      <div class="credits" style="position:absolute;left:2vw;bottom:1.5vw;font-size:.9vw"><img src="assets/sdg-logo.png" alt="" style="width:2.6vw;height:2.6vw"><div>Formula D © Éric Randall &amp; Laurent Lavaur · Asmodee · Schulz Design Group<br><b>Made and powered by SCODE</b></div></div>`;
    const aw = awards(r);
    if(aw.length){ const a = document.createElement('div'); a.className = 'awards'; a.innerHTML = `<h2>Race awards</h2><div class="awrow">${aw.map(x => `<div class="aw" style="--c:${x.p.color}"><span class="ai">${x.icon}</span><b>${esc(x.title)}</b><span class="an">${esc(x.p.name)}</span><small>${esc(x.why)}</small></div>`).join('')}</div>`; ov.appendChild(a); }
    root.appendChild(ov);
    Sound.play('cheer', .7);
  }
  function awards(r){
    const out = [], pids = Object.keys(r.cars).filter(pid => player(pid));
    const best = (f, min = 1) => { let b = null, v = min - 1; for(const pid of pids){ const x = f(stat(pid)); if(x > v){ v = x; b = pid; } } return b ? [player(b), v] : null; };
    let a;
    if((a = best(s => s.passes))) out.push({ icon:'🏎️', title:'Overtake King', p:a[0], why:`${a[1]} car${a[1] > 1 ? 's' : ''} passed` });
    if((a = best(s => s.lost, 2))) out.push({ icon:'💥', title:'Demolition Derby', p:a[0], why:`${a[1]} WP lost` });
    if((a = best(s => s.longest, 10))) out.push({ icon:'🚀', title:'Rocket Ship', p:a[0], why:`${a[1]} spaces in one move` });
    if((a = best(s => s.spins + s.stalls))) out.push({ icon:'🍌', title:'Banana Peel', p:a[0], why:'spins and stalls' });
    if(out.length < 4 && (a = best(s => s.drs))) out.push({ icon:'💨', title:'DRS Merchant', p:a[0], why:`DRS opened ${a[1]}×` });
    if(out.length < 4 && (a = best(s => s.great))) out.push({ icon:'⚡', title:'Lightning Start', p:a[0], why:'great start' });
    return out.slice(0, 4);
  }
  // emoji reactions from phones: float up from a corner and fade, like Kahoot
  function react(m){
    const host = $('#stage') || document.body, p = player(m.pid);
    const el = document.createElement('div'); el.className = 'reactfly';
    const left = Math.random() < .5;
    el.style.left = left ? (2 + Math.random() * 14) + '%' : 'auto'; el.style.right = left ? 'auto' : (2 + Math.random() * 14) + '%';
    el.style.setProperty('--dx', ((Math.random() - .5) * 8).toFixed(1) + 'vw');
    el.innerHTML = `<span>${esc(m.e)}</span>${p ? `<small style="background:${p.color};color:${Board.contrast(p.color)}">${esc(p.name)}</small>` : ''}`;
    host.appendChild(el); setTimeout(() => el.remove(), 3600);
  }
  // big countdown with ticking in the last 10 seconds of a human's turn
  let lastTick = -1;
  function countdown(){
    const st = lastState, stage = $('#stage'); if(!stage) return;
    let el = $('#cdown');
    const left = st && st.deadline && st.race && st.race.phase !== 'done' ? Math.ceil((st.deadline - (st.now + (Date.now() - recvAt))) / 1000) : null;
    if(left == null || left > 15 || left < 0 || busy){ if(el) el.remove(); lastTick = -1; return; }
    if(!el){ el = document.createElement('div'); el.id = 'cdown'; el.className = 'cdown'; stage.appendChild(el); }
    el.classList.toggle('hot', left <= 5);
    el.innerHTML = `<b>${left}</b><span>${left <= 5 ? 'HURRY!' : 'seconds'}</span>`;
    if(left <= 10 && left !== lastTick){ lastTick = left; Sound.tick(left <= 3 ? 1320 : 880); }
  }
  setInterval(countdown, 250);

  /* ---------- 3D car for the lobby */
  function Car3D(host){
    const T = window.THREE, w = host.clientWidth, h = host.clientHeight;
    const rnd = new T.WebGLRenderer({ antialias:true, alpha:true }); rnd.setPixelRatio(Math.min(2, devicePixelRatio)); rnd.setSize(w, h); host.appendChild(rnd.domElement);
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, w / h, .1, 100); cam.position.set(0, 2.6, 7.4); cam.lookAt(0, .2, 0);
    scene.add(new T.HemisphereLight(0xffffff, 0x202030, 1.1));
    const sun = new T.DirectionalLight(0xffffff, 1.1); sun.position.set(4, 6, 3); scene.add(sun);
    const car = new T.Group(); scene.add(car);
    const paint = new T.MeshStandardMaterial({ color:0xffd23a, metalness:.4, roughness:.35 });
    const black = new T.MeshStandardMaterial({ color:0x15161a, roughness:.6 });
    const box = (x, y, z, w2, h2, d2, m) => { const b = new T.Mesh(new T.BoxGeometry(w2, h2, d2), m); b.position.set(x, y, z); car.add(b); return b; };
    box(0, .35, 0, 3.2, .32, .7, paint); box(1.9, .3, 0, 1.0, .18, .32, paint);
    box(-.3, .42, .58, 1.5, .26, .42, paint); box(-.3, .42, -.58, 1.5, .26, .42, paint);
    box(2.45, .14, 0, .34, .06, 1.9, paint); box(-1.9, .95, 0, .4, .07, 1.6, paint); box(-1.9, .7, 0, .12, .5, .12, black);
    box(-.1, .62, 0, .55, .2, .4, black);
    const helmet = new T.Mesh(new T.SphereGeometry(.17, 16, 12), new T.MeshStandardMaterial({ color:0xffffff, roughness:.3 })); helmet.position.set(-.1, .78, 0); car.add(helmet);
    const wheelG = new T.CylinderGeometry(.36, .36, .34, 24);
    [[1.45, .9], [1.45, -.9], [-1.35, .92], [-1.35, -.92]].forEach(([x, z]) => { const wh = new T.Mesh(wheelG, black); wh.rotation.x = Math.PI / 2; wh.position.set(x, .36, z); car.add(wh); });
    const floor = new T.Mesh(new T.CircleGeometry(3.2, 48), new T.MeshBasicMaterial({ color:0x000000, transparent:true, opacity:.35 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
    let cols = ['#ffd23a'], ci = 0, last = 0;
    const loop = t => {
      if(!host.isConnected){ rnd.dispose(); return; }
      car.rotation.y = t * .0005;
      if(t - last > 3000 && cols.length){ last = t; ci = (ci + 1) % cols.length; paint.color.set(cols[ci]); }
      rnd.render(scene, cam); requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    return { colors(c){ cols = c.length ? c : ['#ffd23a']; } };
  }

  return { boot, render, react };
})();

/* ------------------------------------------------------------------ start */
Server.onStatus(on => { if(on && !Net.ready && role !== 'home') Net.open(); });
Server.connect().then(() => route());
if(!location.hash) go('home');
})();
