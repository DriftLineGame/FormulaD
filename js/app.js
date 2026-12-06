/* Formula D · SCODE — home, phone controller, host console and TV screen. */
(() => {
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const PARTS = [['tires','Tires'],['brakes','Brakes'],['gearbox','Gearbox'],['body','Body'],['engine','Engine'],['handling','Handling']];
const PART_COL = { tires:'#2f8fe0', brakes:'#26b5c9', gearbox:'#2fa65a', body:'#efc22e', engine:'#ff8a1f', handling:'#9b5de5', all:'#ffd23a' };
const CAR_COLORS = ['#2f8fe0','#e0453a','#2e9e57','#efc22e','#eef1f5','#ff8a1f','#9b5de5','#ff5fa2','#22c7c7','#3a3f4b'];
const GEARCOL = { 1:'#f2c200', 2:'#ff8a1f', 3:'#e3262e', 4:'#2e9e57', 5:'#8e44c9', 6:'#2f6fe0', black:'#16181d' };
const LAP_SPACES = 167;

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
  const files = { start:'start', dice:'dice', black:'black', crash:'crash', crash2:'crash2', cheer:'cheer', car:'car', radio:'radio', amb:'ambience' };
  const a = {}; let on = false;
  function unlock(){ on = true; for(const k in files){ a[k] = new Audio(`assets/sounds/${files[k]}.mp3`); a[k].preload = 'auto'; } a.amb.loop = true; a.amb.volume = .1; a.amb.play().catch(() => {}); }
  function play(k, vol = .8, max = 0){
    if(!on || !a[k]) return;
    try{ const s = a[k].cloneNode(); s.volume = Math.min(1, vol * .6); s.play().catch(() => {}); if(max) setTimeout(() => { s.pause(); }, max); }catch(e){}
  }
  return { unlock, play, get on(){ return on; } };
})();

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
    ws.onopen = () => { ready = true; retry = 0; identify(); queue.splice(0).forEach(send); };
    ws.onmessage = e => { let m; try{ m = JSON.parse(e.data); }catch(x){ return; } onMessage(m); };
    ws.onclose = () => { ready = false; setTimeout(() => { if(Server.base) open(); else Server.connect().then(open); }, Math.min(8000, 1000 * ++retry)); };
  }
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
    if(m.code === 'noroom' && role !== 'host'){ store.remove('seat'); }
    if(m.code === 'noroom' && role === 'host'){ store.remove('host'); roomCode = null; S = null; setHash('#host'); render(); }
    toast(m.msg);
  }
  else if(m.t === 'closed'){ toast(m.msg, true); store.remove('seat'); S = null; if(role === 'player'){ Phone.me = null; go('home'); } else render(); }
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
let motionAsked = false;
function armDie(d, lo, hi, onRoll){
  let down = 0, sx = 0, sy = 0, ent = [], fired = false, shakeTimer = 0, shaking = false;
  const fire = () => {
    if(fired) return; fired = true;
    removeEventListener('devicemotion', motion);
    d.tumble(lo, hi);
    try{ navigator.vibrate && navigator.vibrate(30); }catch(e){}
    onRoll(ent.join('|').slice(0, 190) + '|' + performance.now());
  };
  const motion = e => {
    const a = e.accelerationIncludingGravity || e.acceleration; if(!a) return;
    const m = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
    ent.push(Math.round(m * 100));
    if(ent.length > 60) ent.shift();
    if(m > 22){ shaking = true; d.tumble(lo, hi); clearTimeout(shakeTimer); shakeTimer = setTimeout(() => { if(shaking && !down) fire(); }, 450); }
  };
  addEventListener('devicemotion', motion);
  d.addEventListener('pointerdown', e => {
    if(fired) return;
    if(!motionAsked && window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === 'function'){
      motionAsked = true; DeviceMotionEvent.requestPermission().catch(() => {});
    }
    down = performance.now(); sx = e.clientX; sy = e.clientY; d.tumble(lo, hi); d.setPointerCapture(e.pointerId);
  });
  d.addEventListener('pointermove', e => { if(down){ ent.push(e.clientX ^ e.clientY); d.style.transform = `translate(${(e.clientX - sx) * .3}px,${(e.clientY - sy) * .3}px)`; } });
  d.addEventListener('pointerup', e => { if(!down) return; d.style.transform = ''; ent.push(performance.now() - down, e.clientX - sx, e.clientY - sy); down = 0; fire(); });
  d.cleanup = () => removeEventListener('devicemotion', motion);
  return d;
}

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
const Phone = (() => {
  let me = null, built = null, board = null, die = null, dieKey = null, sel = null, previewGear = null, lastPhase = null, myEv = 0;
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
    if(built !== 'lobby' || root.dataset.sig !== JSON.stringify([S.players, S.teams, st])){
      built = 'lobby'; board = null;
      root.dataset.sig = JSON.stringify([S.players, S.teams, st]);
      const takenC = new Set(S.players.filter(q => q.pid !== me).map(q => q.color.toLowerCase()));
      const b = p.build || { tires:4, brakes:3, gearbox:3, body:3, engine:4, handling:3 };
      root.innerHTML = `
      <div class="top" style="display:flex;align-items:center;gap:10px;padding:10px 14px;background:var(--panel);border-bottom:1px solid var(--line)">
        <span class="numchip" style="background:${p.color};color:${Board.contrast(p.color)}">${esc(p.number)}</span>
        <b class="grow">${esc(p.name)}</b><span class="pill yel">Room ${esc(S.code)}</span>
      </div>
      <div class="scroll grow"><div class="wrap stack">
        <div class="okbox">You're in. Set up your driver while everyone joins. The race starts when the host is ready.</div>
        <div class="card stack">
          <div class="photo-pick"><div class="ph" style="${phStyle(p)}">${p.photo ? '' : 'No photo'}</div>
            <div class="stack grow"><label class="btn sm" style="width:max-content">Add a profile photo<input type="file" accept="image/*" id="photoIn" hidden></label>
            <span class="muted small">Shown on the TV for this race only, then deleted.</span></div></div>
          <div class="row"><div class="grow"><label class="label" for="pName">Name</label><input id="pName" maxlength="16" value="${esc(p.name)}"></div>
            <div style="width:96px"><label class="label" for="pNum">Car number</label><input id="pNum" type="number" min="1" max="99" inputmode="numeric" value="${esc(p.number)}"></div></div>
          ${st.teams ? `<div><span class="label">Team (2 drivers each)</span><div class="teams">${S.teams.map((t, i) => {
              const n = S.players.filter(q => q.team === i).length, mine = p.team === i;
              return `<button data-team="${i}" class="${mine ? 'sel' : ''}" ${!mine && n >= 2 ? 'disabled' : ''}><span class="sw" style="background:${t.color}"></span><b class="grow">${esc(t.name)}</b><span class="muted small">${n}/2</span></button>`; }).join('')}</div>
              <p class="muted small" style="margin-top:6px">Your car takes your team's colour. The host can change teams.</p></div>`
            : `<div><span class="label">Car colour</span><div class="palette">${CAR_COLORS.map(c => `<button data-col="${c}" style="background:${c}" class="${c.toLowerCase() === p.color.toLowerCase() ? 'sel' : ''}" ${takenC.has(c.toLowerCase()) ? 'disabled' : ''} aria-label="Colour ${c}"></button>`).join('')}</div></div>`}
        </div>
        ${st.buildCar ? `<div class="card stack"><h3>Build your car <span class="opt-tag">Optional rule</span></h3>
          <p class="muted small">Share 20 WP over six parts. Tires 1–14, the rest 1–7.</p>
          <div class="build" id="build">${PARTS.map(([k, n]) => `<div class="part"><span>${n}</span><div class="wp"><div class="bar"><i style="width:${b[k] / (k === 'tires' ? 14 : 7) * 100}%;background:${PART_COL[k]}"></i></div></div><button data-d="-1" data-k="${k}">−</button><b>${b[k]}</b><button data-d="1" data-k="${k}">+</button></div>`).join('')}</div>
          <div class="row"><b id="buildSum"></b><span class="grow"></span><button class="btn sm go" id="buildSave">Use this car</button></div>
          <span class="muted small" id="buildState">${p.build ? 'Saved. You can still change it.' : 'Not saved yet: you\'ll drive the standard car.'}</span></div>` : ''}
        <div class="card stack"><h3>Race settings</h3>
          <div class="row"><span class="pill">${st.mode === 'advanced' ? 'Advanced rules' : 'Beginner rules'}</span><span class="pill">${st.laps} lap${st.laps > 1 ? 's' : ''}</span><span class="pill">${st.pits} pit stop${st.pits === 1 ? '' : 's'}</span><span class="pill">${st.timer ? st.timer + 's timer' : 'No timer'}</span></div>
          <ul class="small" style="padding-left:18px;display:grid;gap:4px;color:#d7dbe2">${Rules.custom(st)}</ul>
          <div class="row"><button class="btn sm" id="lRules">Learn the rules</button><button class="btn sm" id="lCheat">Cheat sheet</button></div></div>
        <div class="card"><span class="label">Drivers (${S.players.length}/10)</span><div class="plist">${S.players.map(q => `<div class="prow"><span class="numchip" style="background:${q.color};color:${Board.contrast(q.color)}">${esc(q.number)}</span><span class="nm">${esc(q.name)}${q.bot ? ' (bot)' : ''}</span>${S.settings.teams ? `<span class="muted small">${esc(teamName(q.team))}</span>` : ''}</div>`).join('')}</div></div>
        <button class="btn ghost" id="leave">Leave room</button>
      </div></div>`;
      root.style.display = 'flex';
      $('#pName').onchange = e => Net.send({ t:'profile', name:e.target.value.trim() });
      $('#pNum').onchange = e => Net.send({ t:'profile', number:parseInt(e.target.value, 10) });
      root.querySelectorAll('[data-col]').forEach(bn => bn.onclick = () => Net.send({ t:'profile', color:bn.dataset.col }));
      root.querySelectorAll('[data-team]').forEach(bn => bn.onclick = () => Net.send({ t:'profile', team:+bn.dataset.team }));
      $('#photoIn').onchange = e => sendPhoto(e.target.files[0]);
      $('#lRules').onclick = () => sheet('Learn the rules', Rules.learn(st));
      $('#lCheat').onclick = () => sheet('Cheat sheet', Rules.cheat(st));
      $('#leave').onclick = () => { store.remove('seat'); me = null; location.hash = ''; location.reload(); };
      if(st.buildCar){
        const cur = { ...b };
        const lim = k => k === 'tires' ? [1, 14] : [1, 7];
        const upd = () => {
          const sum = Object.values(cur).reduce((a, v) => a + v, 0);
          $('#buildSum').textContent = `${sum} / 20 WP`;
          $('#buildSum').style.color = sum === 20 ? '#7be09c' : '#ffb3ae';
          $('#buildSave').disabled = sum !== 20;
          $('#build').querySelectorAll('.part').forEach((row, i) => {
            const k = PARTS[i][0]; row.querySelector('b').textContent = cur[k];
            row.querySelector('i').style.width = cur[k] / lim(k)[1] * 100 + '%';
          });
        };
        $('#build').onclick = e => {
          const bn = e.target.closest('button'); if(!bn) return;
          const k = bn.dataset.k, v = cur[k] + +bn.dataset.d;
          if(v >= lim(k)[0] && v <= lim(k)[1]){ cur[k] = v; upd(); }
        };
        $('#buildSave').onclick = () => { Net.send({ t:'profile', build:cur }); toast('Car saved.', true); };
        upd();
      }
    }
  }

  function sendPhoto(file){
    if(!file) return;
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const c = document.createElement('canvas'), n = 320, s = Math.min(img.width, img.height);
      c.width = c.height = n;
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, n, n);
      const data = c.toDataURL('image/jpeg', .82);
      Net.send({ t:'photo', data });
      try{ store.set('photo', data.length < 60000 ? data : null); }catch(e){}
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  /* ---------- race view */
  function raceView(root){
    const r = S.race;
    if(built !== 'race'){
      built = 'race'; die = null; dieKey = null; sel = null; myEv = r.events.length ? r.events[r.events.length - 1].id : 0;
      root.innerHTML = `
        <div class="top"><span class="me-chip" id="meChip"></span><span class="grow"></span><span class="pill" id="posPill"></span><span class="pill" id="lapPill"></span></div>
        <div class="mapwrap"><div id="pBoard"></div>
          <div class="hud" id="hud"></div>
          <div class="mapbtns"><button id="mMe" aria-label="Find my car">◎</button><button id="mAll" aria-label="Whole track">⤢</button><button id="mRules" aria-label="Rules">?</button><button id="mCheat" aria-label="Cheat sheet">≡</button></div>
        </div>
        <div class="dock" id="dock"></div>`;
      root.style.display = 'flex';
      board = Board.create($('#pBoard'), { interactive:true, onReady:() => { refresh(); const c = myCar(); if(c && c.space) board.center(c.space, 2.2); } });
      board.onTap((x, y) => tapBoard(x, y));
      $('#mMe').onclick = () => { const c = myCar(); if(c && c.space) board.center(c.space, 2.6); };
      $('#mAll').onclick = () => board.reset();
      $('#mRules').onclick = () => sheet('Learn the rules', Rules.learn(S.settings));
      $('#mCheat').onclick = () => sheet('Cheat sheet', Rules.cheat(S.settings));
    }
    refresh();
  }

  function refresh(){
    if(!board || !board.data || !S || !S.race) return;
    const r = S.race, p = player(me), c = myCar();
    board.setCars(r.cars, S.players, { me, active:r.current });
    board.setDebris(r.debris);
    // my notices
    for(const e of r.events){
      if(e.id <= myEv) continue;
      myEv = e.id;
      if(e.pid !== me) continue;
      if(e.kind === 'wear') toast(`−${e.n} ${e.part === 'all' ? 'WP' : e.part} (${e.why})`);
      if(e.kind === 'out') toast('You\'re out of the race: ' + e.why);
      if(e.kind === 'spin') toast('You spun! Drive off in 1st gear.');
      if(e.kind === 'finish') toast(`You finished P${e.rank}!`, true);
      if(e.kind === 'timeout') toast('Time ran out, so your move was made for you.');
      if((e.kind === 'roll' || e.kind === 'start_roll' || e.kind === 'grid_roll') && die && die.isConnected) die.land(e.roll);
    }
    $('#meChip').innerHTML = `<span class="numchip" style="background:${p.color};color:${Board.contrast(p.color)}">${esc(p.number)}</span>${esc(p.name)}`;
    const order = sortCars(S), pos = order.findIndex(q => q.pid === me) + 1;
    $('#posPill').textContent = c && c.status === 'finished' ? `Finished P${c.rank}` : c && c.status === 'out' ? 'Out' : `P${pos} of ${order.length}`;
    $('#lapPill').textContent = `Lap ${c ? lapOf(c, r.laps) : 1}/${r.laps}`;
    hud(c);
    dock();
  }

  function cornerInfo(c){
    const d = board.data; if(!d || !c || !c.space) return '';
    const sp = d.byId[c.space];
    if(c.inBox) return '<b>In the pits</b><br>Leave in 4th or lower';
    if(sp.corner != null){
      const k = d.corners[sp.corner];
      const have = c.stopCorner === sp.corner ? c.stops : 0;
      return `<b>${esc(k.name)}</b><br>Stops ${have}/${k.stops}${have >= k.stops ? ' · free to exit' : ''}`;
    }
    let cur = sp, n = 0;
    while(cur.corner == null && n < 300){ cur = d.byId[cur.next[0]]; n++; }
    const k = d.corners[cur.corner];
    return `<b>${n} space${n === 1 ? '' : 's'}</b> to ${esc(k.name)}<br>${k.stops} stop${k.stops > 1 ? 's' : ''} needed`;
  }
  function hud(c){
    if(!c) return;
    const parts = c.wp.all != null ? [['all', 'WP']] : PARTS;
    const short = { tires:'Tire', brakes:'Brk', gearbox:'Box', body:'Body', engine:'Eng', handling:'Hdl', all:'WP' };
    const chips = parts.map(([k]) => {
      const v = Math.max(0, c.wp[k]), max = c.wpStart[k] || 1;
      return `<div class="wpchip"><b>${v}</b>${short[k]}<i style="background:${v <= 1 ? '#e3262e' : PART_COL[k]};opacity:${.35 + .65 * v / max}"></i></div>`;
    }).join('');
    const g = c.gear ? `<div class="wpchip"><b style="color:${GEARCOL[c.gear]}">${c.gear}</b>Gear</div>` : '';
    $('#hud').innerHTML = `<div class="hudbox"><div class="wpchips">${g}${chips}</div></div><div class="hudbox">${cornerInfo(c)}</div>`;
  }

  function timerBar(){
    if(!S.deadline) return '';
    const left = Math.max(0, S.deadline - S.now), total = (S.settings.timer || 30) * 1000;
    return `<div class="timerbar"><i style="transform:scaleX(${left / total});transition:transform ${left}ms linear" data-left="${left}"></i></div>`;
  }
  function kickTimer(){
    const i = $('#dock .timerbar i'); if(!i) return;
    requestAnimationFrame(() => requestAnimationFrame(() => { i.style.transform = 'scaleX(0)'; }));
  }

  function dock(){
    const r = S.race, c = myCar(), pend = r.pending, dk = $('#dock');
    const mine = pend && pend.pid === me;
    const phase = r.phase;
    const key = JSON.stringify([phase, pend && pend.pid, pend && pend.phase, pend && pend.selected, pend && pend.roll, r.gridTied, r.gridRolls && r.gridRolls[me], c && c.status, S.deadline, r.round, r.turn]);
    if(dk.dataset.key === key) return;
    dk.dataset.key = key;
    if(!(mine && (phase === 'move' || phase === 'slip'))){ board.highlight([]); board.pathLine(null); sel = null; }

    if(phase === 'done'){
      const res = r.results || [];
      dk.innerHTML = `<h3>Race over</h3>${res.map((pid, i) => { const q = player(pid), cc = r.cars[pid]; return `<div class="prow"><b style="width:26px">${i + 1}</b><span class="numchip" style="background:${q.color};color:${Board.contrast(q.color)}">${esc(q.number)}</span><span class="nm">${esc(q.name)}</span><span class="muted small">${cc.status === 'out' ? 'Out' : ''}${S.settings.teams ? ` · ${cc.points} pts` : ''}</span></div>`; }).join('')}<p class="muted small">The host can start a new race.</p>`;
      return;
    }
    if(c && c.status !== 'racing'){
      dk.innerHTML = `<div class="${c.status === 'finished' ? 'okbox' : 'warnbox'}">${c.status === 'finished' ? `You finished P${c.rank}. Watch the others on the TV.` : 'You\'re out of the race. Cheer the others on!'}</div>`;
      return;
    }
    if(phase === 'grid'){
      const need = r.gridTied.includes(me) && r.gridRolls[me] == null;
      if(need){
        dk.innerHTML = `${timerBar()}<div class="diezone"><div id="dieSlot"></div><div class="hint"><b>Grid:</b> hold the black die and shake your phone, or flick it. Highest roll takes pole.${r.gridTied.length < S.players.length ? '<br>It\'s a tie, so shake again!' : ''}</div></div>`;
        putDie('black', 1, 20, ent => Net.send({ t:'roll', entropy:ent }));
      } else {
        dk.innerHTML = `<div class="diezone"><div id="dieSlot"></div><div class="hint">You rolled <b>${r.gridRolls[me] ?? '…'}</b>. Waiting for the others.</div></div>`;
        putDie('black', 1, 20, null, r.gridRolls[me] ?? '?');
      }
      return kickTimer();
    }
    if(phase === 'intro'){
      const pos = r.order.indexOf(me) + 1, left = S.introUntil ? Math.max(0, Math.round((S.introUntil - S.now) / 1000)) : 0;
      dk.innerHTML = `<div class="okbox">You qualified P${pos} of ${r.order.length}.</div><p class="muted">Watch the TV: qualifying results, then a tour of the track. The race starts in about ${left} seconds.</p>`;
      return;
    }
    if(!mine){
      const cur = player(r.current);
      dk.innerHTML = `<div class="row"><span class="numchip" style="background:${cur ? cur.color : '#444'};color:${cur ? Board.contrast(cur.color) : '#fff'}">${cur ? esc(cur.number) : ''}</span><b class="grow">${cur ? esc(cur.name) : '…'} is driving</b><span class="pill">Round ${r.round}</span></div>
        <div><span class="label">Plan your next gear: tap one to see how far it reaches</span><div class="row" id="gearPrev">${[1,2,3,4,5,6].map(g => `<button class="btn sm${previewGear === g ? ' go' : ''}" data-g="${g}" ${c && (g > Math.min(6, (c.gear || 0) + 1, c.maxGear)) ? 'disabled' : ''}>${g}</button>`).join('')}</div></div>`;
      dk.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { previewGear = previewGear === +b.dataset.g ? null : +b.dataset.g; dk.dataset.key = ''; showReach(previewGear); dock(); });
      showReach(previewGear);
      return;
    }
    previewGear = null;
    if(phase === 'start'){
      dk.innerHTML = `${timerBar()}<div class="diezone"><div id="dieSlot"></div><div class="hint"><b>Start!</b> Shake the black die to see how you get away.<br>1 = stall · ${S.settings.mode === 'advanced' ? '20' : '17–20'} = great start</div></div>`;
      putDie('black', 1, 20, ent => Net.send({ t:'roll', entropy:ent }));
      return kickTimer();
    }
    if(phase === 'gear' || phase === 'roll'){
      const choices = phase === 'gear' ? pend.choices : [{ g:1, cost:{}, range:[1, 2] }];
      const selG = phase === 'gear' ? pend.selected : 1;
      const ch = choices.find(x => x.g === selG) || choices[0];
      const cost = costText(ch.cost);
      dk.innerHTML = `${timerBar()}
        <div class="gearbox">${[1,2,3,4,5,6].map(g => { const x = choices.find(y => y.g === g); const cs = x && costText(x.cost);
          return `<button class="slot g${g}${g === selG ? ' sel' : ''}${g === c.gear ? ' cur' : ''}" data-g="${g}" ${x ? '' : 'disabled'}>${g}<small>${x ? x.range.join('–') : ''}</small>${cs ? '<span class="cost">WP</span>' : ''}</button>`; }).join('')}</div>
        ${cost ? `<div class="warnbox">Dropping to ${selG} skips gears: ${esc(cost)}</div>` : ''}
        <div class="diezone"><div id="dieSlot"></div><div class="hint">Gear ${selG}: ${ch.range[0]}–${ch.range[1]} spaces. Hold and shake, or flick the die.</div></div>`;
      dk.querySelectorAll('.slot').forEach(b => b.onclick = () => { if(phase === 'gear'){ Net.send({ t:'gear', g:+b.dataset.g }); } });
      putDie(selG, ch.range[0], ch.range[1], ent => Net.send({ t:'roll', entropy:ent, g:selG }));
      showReach(selG);
      return kickTimer();
    }
    if(phase === 'move' || phase === 'slip'){
      showOptions();
      return kickTimer();
    }
    dk.innerHTML = '<p class="muted">…</p>';
  }

  function putDie(kind, lo, hi, onRoll, value = '?'){
    const slot = $('#dieSlot'); if(!slot) return;
    const k = JSON.stringify([kind, lo, hi, !!onRoll]);
    if(die && dieKey === k && die.isConnected){ return; }
    die = makeDie(kind, value); dieKey = k;
    slot.replaceWith(die); die.id = 'dieSlot';
    if(onRoll) armDie(die, lo, hi, onRoll);
  }

  // spaces a gear could reach from my car, straight ahead in each lane (planning aid)
  function showReach(g){
    const c = myCar(), d = board.data;
    if(!g || !c || !c.space || !d){ if(!(S.race.pending && S.race.pending.pid === me && (S.race.phase === 'move' || S.race.phase === 'slip'))) board.highlight([]); return; }
    const [lo, hi] = Rules.GEARS[g - 1].range.split('–').map(Number);
    const out = new Map();
    let frontier = new Set([c.space]);
    for(let i = 1; i <= hi; i++){
      const nx = new Set();
      for(const id of frontier) for(const n of d.byId[id].next){ if(!d.byId[n].pit || d.byId[id].pit) nx.add(n); }
      if(i >= lo) nx.forEach(n => out.set(n, 1));
      frontier = nx;
    }
    board.highlight([...out.keys()].map(id => ({ id, cls:'reach' })));
  }

  function optClass(o){ return o.elim ? 'bad' : (o.penalty || Object.keys(o.brake || {}).length) ? 'warn' : 'opt'; }
  function showOptions(){
    const r = S.race, pend = r.pending, dk = $('#dock');
    const opts = pend.options;
    const hl = opts.map(o => ({ id:o.to, cls:sel && sel.to === o.to ? 'sel' : optClass(o), box:myCar().box }));
    board.highlight(hl);
    if(!sel){
      const full = opts.filter(o => o.steps === Math.max(...opts.map(x => x.steps)));
      if(!dk.dataset.centered || dk.dataset.centered !== String(r.turn) + pend.roll){
        dk.dataset.centered = String(r.turn) + pend.roll;
        const tgt = full[0] && full[0].to !== 'PIT' ? full[0].to : myCar().space;
        board.center(tgt, 2.2);
      }
    }
    const head = pend.phase === 'slip'
      ? `<div class="okbox">Slipstream! You can move up to 3 more spaces. Tap a space, or skip.</div>`
      : `<div class="row"><b class="grow">You rolled ${pend.roll}${pend.great_start ? ' (great start!)' : ''}.</b><span class="pill">${opts.length} option${opts.length === 1 ? '' : 's'}</span></div>`;
    if(!sel){
      dk.innerHTML = `${timerBar()}${head}<p class="muted small">Tap a highlighted space to see what happens there. Yellow is free, orange costs WP, red knocks you out.</p>
        <div class="row">${opts.slice(0, 4).map((o, i) => `<button class="btn sm" data-i="${i}">${o.to === 'PIT' ? 'Pit stop' : (o.steps === pend.roll ? 'Full move' : `Stop after ${o.steps}`)}${o.to !== 'PIT' ? ` · ${laneName(o.to)}` : ''}</button>`).join('')}</div>
        ${pend.phase === 'slip' ? '<button class="btn" id="skipSlip">No slipstream</button>' : ''}`;
      dk.querySelectorAll('[data-i]').forEach(b => b.onclick = () => pick(opts[+b.dataset.i]));
    } else {
      const o = sel;
      const lines = [];
      lines.push(['Spaces', `${o.steps}${o.steps < pend.roll && o.to !== 'PIT' ? ` of ${pend.roll}` : ''}`]);
      if(Object.keys(o.brake || {}).length) lines.push(['Braking', costText(o.brake)]);
      if(o.penalty) lines.push(['Overshoot', `−${o.penalty} ${S.settings.mode === 'advanced' ? 'tire ' : ''}WP`]);
      if(o.collide) lines.push(['Collision risk', `next to ${o.collide} car${o.collide > 1 ? 's' : ''} (black die 1 = −1 WP)`]);
      if(o.debris) lines.push(['Debris', `${o.debris} space${o.debris > 1 ? 's' : ''} (1–4 = −1 handling)`]);
      if(o.slip) lines.push(['Slipstream', 'you can go 3 more after this']);
      if(o.corner_entry && pend.phase === 'slip') lines.push(['Into a corner', '−1 brake WP']);
      if(o.spin) lines.push(['Spin', 'you spin and restart in 1st']);
      if(o.finish) lines.push(['Finish', 'you cross the line!']);
      if(o.to === 'PIT') lines.push(['Pit stop', S.settings.mode === 'advanced' ? 'tires back to full, then the pit crew roll' : 'all WP back, leave next turn in 4th or lower']);
      dk.innerHTML = `${timerBar()}${head}<div class="preview card">${lines.map(([a, b]) => `<div class="line"><span class="muted">${a}</span><b>${esc(b)}</b></div>`).join('')}</div>
        ${o.elim ? '<div class="warnbox">This move knocks you out of the race.</div>' : (!lines.slice(1).length ? '<div class="okbox">Clean move, no wear.</div>' : '')}
        <div class="row"><button class="btn ghost grow" id="back">Back</button><button class="btn ${o.elim ? 'red' : 'go'} grow" id="confirm">${o.elim ? 'Confirm anyway' : 'Confirm move'}</button></div>`;
      $('#back').onclick = () => { sel = null; dk.dataset.key = ''; board.pathLine(null); dock(); };
      $('#confirm').onclick = () => { Net.send({ t:'move', to:o.to }); sel = null; board.pathLine(null); board.highlight([]); };
    }
    const sk = $('#skipSlip'); if(sk) sk.onclick = () => Net.send({ t:'move', to:'SKIP' });
  }
  function laneName(id){ const s = board.data.byId[id]; return s ? ['left lane','middle','right lane'][s.lane + 1] : ''; }
  function pick(o){ sel = o; board.pathLine(o.path); $('#dock').dataset.key = ''; dock(); }
  function tapBoard(x, y){
    const r = S && S.race; if(!r) return;
    const pend = r.pending;
    if(pend && pend.pid === me && (r.phase === 'move' || r.phase === 'slip')){
      let o = null;
      const s = board.spaceAt(x, y);
      if(s) o = pend.options.find(q => q.to === s.id);
      if(!o){ const pit = pend.options.find(q => q.to === 'PIT'); if(pit){ const b = board.data.pit.boxes[myCar().box]; if(Math.hypot(b.center[0] - x, b.center[1] - y) < 40) o = pit; } }
      if(o) pick(o);
    }
  }
  return { render, get me(){ return me; }, set me(v){ me = v; built = null; } };
})();

/* =================================================================== HOST */
const Host = (() => {
  let built = null, board = null;
  const defaults = () => store.get('lastSettings', { mode:'beginner', laps:1, pits:0, timer:30, teams:false, buildCar:false, longRepair:true });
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
    <label class="toggle">Long-race repairs (+1 WP per lap past 3) <span class="custom-tag">Custom</span><input type="checkbox" id="sLong" ${s.longRepair !== false ? 'checked' : ''}></label>`;
  }
  function readForm(){
    return { mode:$('#sMode').value, laps:+$('#sLaps').value, pits:+$('#sPits').value, timer:+$('#sTimer').value,
      teams:$('#sTeams').checked, buildCar:$('#sBuild').checked, longRepair:$('#sLong').checked };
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
      ${r ? `<div class="card stack"><div class="row"><b class="grow">${r.phase === 'done' ? 'Race finished' : r.phase === 'grid' ? 'Shaking for the grid' : r.phase === 'intro' ? 'Qualifying results and track tour' : `Round ${r.round}: ${cur ? esc(cur.name) : ''}`}</b><span class="pill">${st.mode} · ${r.laps} lap${r.laps > 1 ? 's' : ''}</span></div>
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
      ['sMode','sPits','sTimer','sTeams','sBuild','sLong'].forEach(id => $('#' + id).onchange = push);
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
  let shown = null;          // where each car is drawn right now (catches up event by event)
  let flyStarted = false;
  function boot(){
    const root = $('#tv');
    root.innerHTML = `<div class="center"><div><h1>Formula D</h1><p class="muted">Connecting to room ${esc(roomCode)}…</p></div></div>`;
    setInterval(() => { alt = Math.floor(Date.now() / 60000) % 2; if(mode === 'race') strip(); }, 5000);
    setInterval(() => islandTimer(), 250);
  }
  function soundGate(root){
    if(Sound.on) return;
    const g = document.createElement('div'); g.className = 'soundgate';
    g.innerHTML = `<button class="btn go" style="font-size:1.6vw;padding:1.2vw 2.4vw">Click to start the TV (with sound)</button>`;
    g.onclick = () => { Sound.unlock(); g.remove(); try{ document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}); }catch(e){} };
    root.appendChild(g);
  }
  function render(){
    const root = $('#tv');
    lastState = S;
    if(!S.race){ if(mode !== 'lobby'){ mode = 'lobby'; seen = 0; queue = []; lobbyBuild(root); } lobbyUpdate(); return; }
    if(mode !== 'race'){
      mode = 'race'; car3d = null;
      root.innerHTML = `<div class="tvgrid"><div class="stage"><div id="tvBoard"></div><div class="island" id="island" hidden></div></div>
        <div class="logpane"><div class="lhead"><img src="assets/fd-logo.jpg" alt=""><span class="grow"></span><span class="rd" id="tvRound"></span></div><div class="log" id="tvLog"></div>
        <div class="credits" style="padding:1vw;font-size:.75vw"><img src="assets/sdg-logo.png" alt="" style="width:2.4vw;height:2.4vw"><div>Formula D © Éric Randall &amp; Laurent Lavaur · Asmodee · Schulz Design Group<br><b>Made and powered by SCODE</b> · ${esc(S.version)}</div></div></div>
        <div class="strip" id="strip"></div></div>`;
      soundGate(root);
      seen = S.race.events.length ? Math.max(0, S.race.events[0].id - 1) : 0;
      board = Board.create($('#tvBoard'), { follow:true, onReady:() => { syncCars(); pump(); } });
      board.setFollowZoom(2.1);
      // log what happened before this screen opened, without animating it
      const old = S.race.events.filter(e => e.kind !== 'turn').slice(-12);
      old.forEach(e => logEv(e));
      seen = S.race.events.length ? S.race.events[S.race.events.length - 1].id : 0;
      shown = null;
    }
    for(const e of S.race.events){ if(e.id > seen){ seen = e.id; queue.push(e); } }
    $('#tvRound').textContent = S.race.phase === 'grid' ? 'Grid' : S.race.phase === 'intro' ? 'Qualifying' : S.race.phase === 'done' ? 'Finished' : `Round ${S.race.round}`;
    strip();
    gridOverlay();
    intro();
    if(!busy) pump();
  }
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
  let activePid = null;

  /* ---------- lobby */
  function lobbyBuild(root){
    const joinUrl = location.origin + location.pathname + '#join/' + S.code;
    root.innerHTML = `<div class="lobby"><div class="left">
        <img class="logo" src="assets/fd-logo.jpg" alt="Formula D">
        <div class="joinbox"><div class="qr" id="qr"></div><div><div style="font-weight:800;font-size:1.3vw">Scan, or go to the site and enter</div><div class="code">${esc(S.code)}</div><div class="url">${esc(joinUrl)}</div></div></div>
        <div class="rules" id="lRules"></div>
      </div>
      <div class="right"><div class="car3d" id="car3d"></div><div class="drivers" id="drivers"></div>
        <div class="foot"><img src="assets/sdg-logo.png" alt=""><span>Formula D © Éric Randall &amp; Laurent Lavaur · Asmodee · Schulz Design Group · <b style="color:#c8cfdb">Made and powered by SCODE</b> · ${esc(S.version)}</span></div></div></div>`;
    soundGate(root);
    try{ new QRCode($('#qr'), { text:joinUrl, width:512, height:512, correctLevel:QRCode.CorrectLevel.M }); }catch(e){ $('#qr').textContent = 'QR unavailable'; }
    const start3d = () => { if(window.THREE) car3d = Car3D($('#car3d')); else setTimeout(start3d, 300); };
    start3d();
  }
  function lobbyUpdate(){
    const st = S.settings;
    const rl = $('#lRules'); if(!rl) return;
    rl.innerHTML = `<div style="font-weight:900;font-size:1.6vw;color:#fff">${st.mode === 'advanced' ? 'Advanced rules' : 'Beginner rules'} · ${st.laps} lap${st.laps > 1 ? 's' : ''} · Monaco</div><ul style="padding-left:1.4vw;display:grid;gap:.3vw">${Rules.custom(st)}</ul>`;
    $('#drivers').innerHTML = S.players.map(p => `<div class="dcard" style="border-color:${p.color}"><div class="ph" style="${phStyle(p)}">${p.photo ? '' : initials(p)}</div><div><b>${esc(p.name)}</b><span>#${esc(p.number)}${st.teams && p.team != null ? ' · ' + esc(teamName(p.team)) : ''}${p.bot ? ' · bot' : ''}</span></div></div>`).join('')
      || '<div class="muted" style="font-size:1.3vw">Waiting for drivers…</div>';
    if(car3d) car3d.colors(S.players.map(p => p.color));
  }

  /* ---------- grid overlay */
  function gridOverlay(){
    const r = S.race, stage = document.querySelector('#tv .stage'); if(!stage) return;
    let ov = $('#gridOv');
    if(r.phase !== 'grid'){ if(ov && !ov.dataset.closing){ ov.dataset.closing = 1; setTimeout(() => ov.remove(), 2600); } return; }
    if(!ov){ ov = document.createElement('div'); ov.id = 'gridOv'; ov.className = 'gridroll'; stage.appendChild(ov); }
    ov.innerHTML = `<div style="display:grid;gap:2vw;justify-items:center"><h1 style="font-size:3vw">Shake for the grid</h1><p class="muted" style="font-size:1.3vw">Everyone shakes the black die on their phone. Highest roll takes pole.${r.gridTied.length < S.players.length ? ' Ties shake again!' : ''}</p>
      <div class="gl">${S.players.map(p => { const v = r.gridRolls[p.pid]; const waiting = r.gridTied.includes(p.pid) && v == null;
        return `<div class="gc" style="border-color:${p.color}"><div class="die${waiting ? ' tumble' : ''}"><svg viewBox="0 0 100 100"><g fill="#16181d" stroke="rgba(255,255,255,.35)" stroke-width="2.5">${dieShape('black')}</g></svg><b>${v ?? '?'}</b></div><b>${esc(p.name)}</b><span class="muted" style="font-size:.9vw">${waiting ? 'shaking…' : r.gridTied.includes(p.pid) ? '' : 'locked in'}</span></div>`; }).join('')}</div></div>`;
  }

  /* ---------- qualifying results (30 s), fly-over, lights out */
  function intro(){
    const r = lastState.race, stage = document.querySelector('#tv .stage'); if(!stage) return;
    let q = $('#qualiOv');
    if(r.phase !== 'intro' || !lastState.introUntil){ if(q) q.remove(); const t = $('#flyTag'); if(t) t.remove(); return; }
    const startLocal = lastState.introStart - clockOffset, endLocal = lastState.introUntil - clockOffset;
    const flyAt = startLocal + Math.max(3000, endLocal - startLocal - 16000);   // results ~30 s, then the tour
    if(Date.now() < flyAt){
      if(!q){
        q = document.createElement('div'); q.id = 'qualiOv'; q.className = 'quali'; stage.appendChild(q);
        const rolls = (r.events.find(e => e.kind === 'grid') || {}).rolls || {};
        const order = r.order.map(pid => player(pid)).filter(Boolean);
        q.innerHTML = `<div><h1>Qualifying results</h1><div class="qlist">${order.map((p, i) => `<div class="qrow" style="border-color:${p.color};animation-delay:${i * .25}s"><span class="p">P${i + 1}</span><div class="ph" style="${phStyle(p)}">${p.photo ? '' : initials(p)}</div><b>${esc(p.name)}</b><span>rolled ${rolls[p.pid] ?? '–'}</span></div>`).join('')}</div><div class="count" id="qCount"></div></div>`;
        const tick = () => { const c = $('#qCount'); if(!c) return; const left = Math.max(0, Math.ceil((flyAt - Date.now()) / 1000)); c.textContent = `Track tour in ${left}s`; if(left > 0) setTimeout(tick, 500); else intro(); };
        tick();
        setTimeout(() => intro(), Math.max(0, flyAt - Date.now()) + 50);
      }
      return;
    }
    if(q) q.remove();
    if(!flyStarted){ flyStarted = true; flyover(Math.max(4000, endLocal - Date.now() - 2500)); }
  }
  function flyover(ms){
    const d = board && board.data; if(!d) return;
    const tag = document.createElement('div'); tag.id = 'flyTag'; tag.className = 'flytag'; tag.textContent = 'Monaco · track tour';
    document.querySelector('#tv .stage').appendChild(tag);
    const pts = d.spaces.filter(s => s.lane === 0).sort((a, b) => a.i - b.i);
    const fin = pts.findIndex(s => s.id === d.finish);
    const loop = pts.slice(fin).concat(pts.slice(0, fin + 1)).map(s => s.c);
    const t0 = performance.now();
    const step = t => {
      const k = Math.max(0, Math.min(1, (t - t0) / ms));
      const f = k * (loop.length - 1), i = Math.floor(f), u = f - i;
      const a = loop[i], b = loop[Math.min(loop.length - 1, i + 1)];
      const z = 2.6 - 1.2 * Math.max(0, (k - .85) / .15);
      board.setView(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, z);
      if(k < 1) requestAnimationFrame(step); else { tag.remove(); board.reset(); }
    };
    requestAnimationFrame(step);
  }

  /* ---------- standings strip */
  function strip(){
    const st = lastState; if(!st || !st.race) return;
    const r = st.race, order = sortCars(st), el = $('#strip'); if(!el) return;
    const lead = order[0] && r.cars[order[0].pid];
    el.innerHTML = order.slice(0, 10).map((p, i) => {
      const c = r.cars[p.pid];
      let gap = '';
      if(c.status === 'finished') gap = `P${c.rank}`;
      else if(c.status === 'out') gap = 'OUT';
      else if(i === 0) gap = `L${lapOf(c, r.laps)}/${r.laps}`;
      else {
        const ref = alt ? r.cars[order[i - 1].pid] : lead;
        const d = Math.max(0, Math.round(((ref.status === 'finished' ? c.dist + .001 : ref.dist) - c.dist) * LAP_SPACES));
        gap = `+${d} ${alt ? '↑' : ''}`;
      }
      return `<div class="tile${r.current === p.pid ? ' active' : ''}${c.status === 'out' ? ' out' : ''}${c.status === 'finished' ? ' fin' : ''}">
        <span class="pos">${i + 1}</span><div class="ph" style="${phStyle(p)}">${p.photo ? '' : initials(p)}</div>
        <div class="who"><b>${esc(p.name)}</b><span>${c.status === 'racing' ? esc(wpShort(c)) : c.status === 'out' ? 'Out' : 'Finished'}</span></div><span class="gap">${gap}</span>${c.gear ? `<span class="gearb" style="background:${GEARCOL[c.gear]};color:${c.gear === 1 ? '#141414' : '#fff'}">${c.gear}</span>` : ''}</div>`;
    }).join('');
  }

  /* ---------- island (active driver + dice) */
  let islandDie = null;
  function island(p, text, dieKind, val){
    const el = $('#island'); if(!el) return;
    if(!p){ el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = `<div class="ph" style="${phStyle(p)}">${p.photo ? '' : initials(p)}</div><div><div class="t1">${esc(p.name)}</div><div class="t2">${esc(text || '')}</div></div><span id="isDie"></span><span class="timer" id="isTimer"></span>`;
    if(dieKind){ islandDie = makeDie(dieKind, val ?? '?'); $('#isDie').replaceWith(islandDie); }
    islandTimer();
  }
  function islandTimer(){
    const t = $('#isTimer'); if(!t || !lastState) return;
    if(!lastState.deadline){ t.textContent = ''; return; }
    const left = Math.max(0, Math.ceil((lastState.deadline - (lastState.now + (Date.now() - recvAt))) / 1000));
    t.textContent = left + 's';
  }
  let recvAt = Date.now();

  /* ---------- event queue (one thing at a time, so the TV tells the story) */
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function pump(){
    if(busy || !board || !board.data) return;
    busy = true;
    try{
      while(queue.length){
        const e = queue.shift();
        await play(e);
      }
    }catch(err){ ErrorReport.report(err, 'tv'); }
    busy = false;
    syncCars();
    const r = lastState && lastState.race;
    if(r && r.phase === 'done' && !document.querySelector('#tv .results')) results();
    if(r && r.phase !== 'done' && r.phase !== 'grid' && r.phase !== 'intro'){
      const p = player(r.current), c = r.cars[r.current];
      if(p && c) island(p, phaseText(r, c), r.phase === 'gear' ? (r.pending.selected || c.gear || 1) : (r.phase === 'start' ? 'black' : null));
    }
  }
  function phaseText(r, c){
    return { start:'Start roll: shaking the black die', gear:'Choosing a gear', roll:'Rolling 1st gear', move:`Rolled ${r.pending && r.pending.roll}: choosing a space`, slip:'Slipstream: 3 more spaces?' }[r.phase] || '';
  }
  async function play(e){
    const p = e.pid ? player(e.pid) : null;
    const quick = queue.length > 40;       // catching up: don't animate everything
    switch(e.kind){
      case 'grid':
        logEv(e);
        if(board.data && shown) e.order.forEach((pid, i) => { const g = board.data.grid.find(x => x.pos === i + 1); if(g && shown[pid]) shown[pid].space = g.space; });
        syncCars(); board.reset();
        break;
      case 'lights_out':
        Sound.play('start', .9);
        await banner('Lights out, and away we go!', 'good', 3200);
        break;
      case 'turn':
        activePid = e.pid; syncCars();
        if(!p || quick) break;
        island(p, 'Up next', null);
        await driverCard(p, e.pid);
        { const c = lastState.race.cars[e.pid]; if(c && c.space) board.center(c.space, 1.7); }
        break;
      case 'gear':
        logEv(e); break;
      case 'roll':
        if(p){ island(p, `Gear ${e.gear}`, e.gear); islandDie.tumble(); await wait(quick ? 0 : 1200); islandDie.land(e.roll); island(p, `Gear ${e.gear} · rolled ${e.roll}`, e.gear, e.roll); logEv(e); await wait(quick ? 0 : 1600); }
        break;
      case 'start_roll': case 'grid_roll':
        if(e.kind === 'start_roll' && p){ await blackDie(p, e.roll, e.result === 'stall' ? 'stalls!' : e.result === 'great' ? 'great start! +4 spaces' : 'normal start', e.result === 'stall' ? 'bad' : e.result === 'great' ? 'good' : '', quick); logEv(e); }
        break;
      case 'move':
        if(p){
          syncCars();
          const steps = Math.max(1, e.steps);
          const per = quick ? 20 : Math.max(170, Math.min(340, 7000 / steps));
          if(!quick && e.path && e.path[0]) { board.center(e.path[0], 2.1); await wait(500); }
          Sound.play('car', e.steps >= 10 ? .7 : .4, Math.min(7000, steps * per + 400));
          await board.animate(e.pid, e.path, per);
          if(shown && shown[e.pid] && e.path && e.path.length){ shown[e.pid].space = e.path[e.path.length - 1]; shown[e.pid].inBox = false; }
          syncCars();
          logEv(e);
          await wait(quick ? 0 : 900);
        }
        break;
      case 'collision_roll':
        if(p){ await blackDie(p, e.roll, e.hit ? 'collision! −1 WP' : 'no contact', e.hit ? 'bad' : '', quick); if(e.hit){ Sound.play('crash', .8); board.burst(lastState.race.cars[e.pid] && lastState.race.cars[e.pid].space, '#e3262e'); } logEv(e); }
        break;
      case 'engine_roll':
        if(p){ await blackDie(p, e.roll, e.hit ? 'engine damage! −1' : 'engine holds', e.hit ? 'bad' : '', quick); logEv(e); }
        break;
      case 'debris_roll':
        if(p){ await blackDie(p, e.roll, e.hit ? 'hit debris! −1 handling' : 'clean through the debris', e.hit ? 'bad' : '', quick); logEv(e); }
        break;
      case 'engine_strain': logEv(e); if(!quick) await banner('Engine strain! Cars in 5th and 6th roll', 'bad'); break;
      case 'overshoot': logEv(e); if(!quick) await banner(`${p ? p.name : ''} overshoots ${e.corner}${e.elim ? ' and is OUT' : ` by ${e.n}`}`, 'bad'); break;
      case 'spin': logEv(e); if(shown && shown[e.pid]) shown[e.pid].spun = true; syncCars(); if(!quick) await banner(`${p ? p.name : ''} spins!`, 'bad'); break;
      case 'out': Sound.play('crash2', .9); logEv(e); if(shown && shown[e.pid]) shown[e.pid].status = 'out'; syncCars(); if(!quick) await banner(`${p ? p.name : ''} is out of the race`, 'bad'); break;
      case 'pit': logEv(e); if(shown && shown[e.pid]){ shown[e.pid].inBox = true; shown[e.pid].space = lastState.race.cars[e.pid].space; } if(e.roll && p) await blackDie(p, e.roll, e.result === 'quick' ? `quick stop: out for ${e.spaces}` : 'slow stop: waits a round', e.result === 'quick' ? 'good' : '', quick); syncCars(); break;
      case 'finish': Sound.play('cheer', .9); logEv(e); if(shown && shown[e.pid]) shown[e.pid].status = 'finished'; syncCars(); if(!quick) await banner(`${p ? p.name : ''} finishes P${e.rank}!`, 'good'); break;
      case 'race_over': logEv(e); if(!document.querySelector('#tv .results')) results(); break;
      case 'round': logEv(e); break;
      case 'slip_offer': logEv(e); break;
      case 'undo': logEv(e); queue.length = 0; shown = null; syncCars(); board.reset(); break;
      case 'timeout': logEv(e); break;
      case 'wear': logEv(e); break;
      default: break;
    }
  }
  async function driverCard(p, pid){
    const stage = document.querySelector('#tv .stage'); if(!stage) return;
    const c = lastState.race.cars[pid] || {};
    const order = sortCars(lastState), pos = order.findIndex(q => q.pid === pid) + 1;
    const team = lastState.settings.teams && p.team != null ? teamName(p.team) : '';
    const d = document.createElement('div'); d.className = 'drivercard';
    d.innerHTML = `<div class="dc" style="border-color:${p.color}"><div class="top" style="background:${p.color};color:${Board.contrast(p.color)}"><span>#${esc(p.number)}</span><span>P${pos}</span></div>
      <div class="photo" style="background-image:${photoUrl(p) ? `url('${photoUrl(p)}')` : 'none'}">${photoUrl(p) ? '' : esc(p.number)}</div>
      <div class="info"><div class="nm">${esc(p.name)}</div><div class="meta">${team ? esc(team) + ' · ' : ''}Gear ${c.gear || '–'} · ${esc(wpText(c.wp ? c : { wp:{ all:'' } }))} · Lap ${lapOf(c, lastState.race.laps)}/${lastState.race.laps}</div></div></div>`;
    stage.appendChild(d);
    if(Math.random() < .35) Sound.play('radio', .5);
    await wait(2400);
    d.style.transition = 'opacity .25s'; d.style.opacity = 0; await wait(250); d.remove();
  }
  async function blackDie(p, roll, text, cls, quick){
    const stage = document.querySelector('#tv .stage'); if(!stage || quick) return;
    const box = document.createElement('div'); box.className = 'blackdie';
    const d = makeDie('black', '?');
    box.appendChild(d);
    const t = document.createElement('div'); t.innerHTML = `<b>${esc(p.name)}</b><br><span class="muted">black die…</span>`; box.appendChild(t);
    stage.appendChild(box);
    d.tumble();
    await wait(1300);
    d.land(roll); t.innerHTML = `<b>${esc(p.name)}</b><br><span style="color:${cls === 'bad' ? '#ff8a80' : cls === 'good' ? '#ffd23a' : '#c8cfdb'}">${esc(text)}</span>`;
    await wait(2300);
    box.remove();
  }
  async function banner(text, cls, ms = 2800){
    const stage = document.querySelector('#tv .stage'); if(!stage) return;
    const b = document.createElement('div'); b.className = 'banner ' + (cls || ''); b.textContent = text; stage.appendChild(b);
    await wait(ms); b.remove();
  }
  function logEv(e){
    const L = $('#tvLog'); if(!L) return;
    const p = e.pid ? player(e.pid) : null, n = p ? `<b>${esc(p.name)}</b>` : '';
    let txt = '', cls = '';
    switch(e.kind){
      case 'grid': txt = 'Qualifying done: grid set'; cls = 'good'; break;
      case 'lights_out': txt = 'Lights out!'; cls = 'good'; break;
      case 'round': txt = `Round ${e.n}`; break;
      case 'gear': txt = `${n} ${e.gear > e.old ? 'shifts up' : e.gear < e.old ? 'shifts down' : 'stays'} to gear ${e.gear}`; break;
      case 'roll': txt = `${n} rolls ${e.roll} in gear ${e.gear}`; break;
      case 'start_roll': txt = `${n} start: ${e.roll} (${e.result === 'stall' ? 'stalled' : e.result === 'great' ? 'great start' : 'normal'})`; cls = e.result === 'stall' ? 'bad' : e.result === 'great' ? 'good' : ''; break;
      case 'move': txt = e.pit_exit ? `${n} leaves the pits` : `${n} moves ${e.steps}${e.slip ? ' in the slipstream' : ''}`; break;
      case 'wear': txt = `${n} −${e.n} ${e.part === 'all' ? 'WP' : e.part} (${esc(e.why)})`; cls = 'bad'; break;
      case 'collision_roll': if(!e.hit) return; txt = `${n} collides! −1 WP`; cls = 'bad'; break;
      case 'engine_strain': txt = `${n} strains the engine`; cls = 'bad'; break;
      case 'engine_roll': if(!e.hit) return; txt = `${n} engine damage`; cls = 'bad'; break;
      case 'debris_roll': if(!e.hit) return; txt = `${n} hits debris`; cls = 'bad'; break;
      case 'overshoot': txt = `${n} overshoots ${esc(e.corner)}${e.elim ? ' and is out' : ` by ${e.n}`}`; cls = 'bad'; break;
      case 'spin': txt = `${n} spins`; cls = 'bad'; break;
      case 'out': txt = `${n} is out (${esc(e.why)})`; cls = 'bad'; break;
      case 'pit': txt = `${n} pits: ${e.result === 'all WP back' ? 'all WP back' : e.result === 'quick' ? `quick stop (${e.roll})` : `slow stop (${e.roll})`}`; cls = 'good'; break;
      case 'slip_offer': txt = `${n} catches a slipstream`; cls = 'good'; break;
      case 'finish': txt = `${n} finishes P${e.rank}`; cls = 'good'; break;
      case 'race_over': txt = 'Race over'; cls = 'good'; break;
      case 'timeout': txt = `${n} ran out of time`; break;
      case 'undo': txt = 'The host undid the last move'; break;
      default: return;
    }
    const it = document.createElement('div'); it.className = 'item ' + cls;
    it.innerHTML = `<span class="sw" style="background:${p ? p.color : '#444'}"></span><span>${txt}</span>`;
    L.prepend(it);
    while(L.children.length > 30) L.lastChild.remove();
  }
  function results(){
    const st = lastState, r = st.race, stage = $('#tv'); if(!stage || !r.results) return;
    const ov = document.createElement('div'); ov.className = 'results';
    const pod = [1, 0, 2].map(i => { const pid = r.results[i]; if(!pid) return ''; const p = player(pid);
      return `<div class="pod"><div class="ph" style="${phStyle(p)}">${p.photo ? '' : initials(p)}</div><b style="font-size:1.4vw">${esc(p.name)}</b><div class="blk" style="height:${[12, 16, 9][i === 0 ? 1 : i === 1 ? 0 : 2]}vw">${i + 1}</div></div>`; }).join('');
    const teams = st.settings.teams && r.teamResults ? `<table>${r.teamResults.map(([t, pts], i) => `<tr><td>${i + 1}</td><td><b style="color:${st.teams[t].color}">${esc(st.teams[t].name)}</b></td><td>${pts} pts</td></tr>`).join('')}</table>` : '';
    ov.innerHTML = `<div class="resgrid"><div style="display:grid;gap:2vw;justify-items:center"><h1 style="font-size:3.4vw">Race results</h1><div class="podium">${pod}</div></div>
      <div style="display:grid;gap:2vw;align-content:center"><table>${r.results.map((pid, i) => { const p = player(pid), c = r.cars[pid]; return `<tr><td>${i + 1}</td><td><b>${esc(p.name)}</b></td><td class="muted">${c.status === 'out' ? 'Out' : 'Finished'}</td>${st.settings.teams ? `<td>${c.points} pts</td>` : ''}</tr>`; }).join('')}</table>${teams ? '<h2 style="font-size:1.6vw">Teams</h2>' + teams : ''}</div></div>
      <div class="credits" style="position:absolute;left:2vw;bottom:1.5vw;font-size:.9vw"><img src="assets/sdg-logo.png" alt="" style="width:2.6vw;height:2.6vw"><div>Formula D © Éric Randall &amp; Laurent Lavaur · Asmodee · Schulz Design Group<br><b>Made and powered by SCODE</b></div></div>`;
    stage.appendChild(ov);
  }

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
    box(0, .35, 0, 3.2, .32, .7, paint);                    // body
    box(1.9, .3, 0, 1.0, .18, .32, paint);                  // nose
    box(-.3, .42, .58, 1.5, .26, .42, paint); box(-.3, .42, -.58, 1.5, .26, .42, paint);   // sidepods
    box(2.45, .14, 0, .34, .06, 1.9, paint);                // front wing
    box(-1.9, .95, 0, .4, .07, 1.6, paint); box(-1.9, .7, 0, .12, .5, .12, black);         // rear wing
    box(-.1, .62, 0, .55, .2, .4, black);                   // cockpit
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

  const origRender = render;
  return { boot, render:() => { recvAt = Date.now(); origRender(); } };
})();

/* ------------------------------------------------------------------ start */
Server.onStatus(on => { if(on && !Net.ready && role !== 'home') Net.open(); });
Server.connect().then(() => route());
if(!location.hash) go('home');
})();
