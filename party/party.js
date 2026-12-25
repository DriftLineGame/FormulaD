/* SCODE Party: the TV (host) and the phones. One file, no build step. */
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const store = { get(k, d){ try{ const v = localStorage.getItem('party:' + k); return v ? JSON.parse(v) : d; }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem('party:' + k, JSON.stringify(v)); }catch(e){} }, del(k){ try{ localStorage.removeItem('party:' + k); }catch(e){} } };
const GAMES = {
  wave:{ name:'Wavelength', icon:'📡', color:'#1e9bff', bg:'#7b2391', blurb:'Read the Psychic\'s mind. Spin the dial to the secret spot.',
    rules:['Each round one player is the Psychic. Only they see where the secret target sits on the dial.', 'The Psychic types ONE clue that fits that spot between the two ends.', 'Everyone else spins the dial on their phone. Closer means more points, and the Psychic scores when you\'re close!'] },
  hot:{ name:'Hot Takes', icon:'🌶️', color:'#ff4b3e', bg:'#ff4b3e', blurb:'Wavelength 2: where do YOU stand? Can you read the room?',
    rules:['A spicy statement appears. Drag your needle to where you HONESTLY stand.', 'Then drop a gold pin where you think the ROOM AVERAGE will land.', 'Closest pin scores. The spiciest opinion gets a bravery bonus. Watch for GUESS SOMEONE rounds!'] },
  scale:{ name:'Scale It', icon:'📏', color:'#19c37d', bg:'#19c37d', blurb:'How big is it REALLY? Stretch it to real-life size.',
    rules:['Two things appear. One of them is a fixed size, like a car.', 'On your phone, stretch or shrink the other one until it matches its REAL size.', 'Every picture is truly to scale. Watch for HOW MANY rounds! The last round is double.'] },
  geo:{ name:'Scale It 2.0', icon:'🌍', color:'#5f9e14', bg:'#0c1f63', blurb:'Every country in the world. How big are they REALLY?',
    rules:['First, vote: the whole world, or just one continent.', 'Two countries show up. One is locked. Pinch or slide the other until it\'s the right size. No numbers, no clues.', 'Then they get stacked, true to scale. Maps have been lying to you! The last round is double.'] },
  price:{ name:'Price Check', icon:'🏷️', color:'#203a9e', bg:'#0f4fa8', blurb:'Guess the price in Canadian dollars. Closest wins!',
    rules:['A product appears on the big screen.', 'Type your best guess in Canadian dollars. In CART rounds, guess the total of three things.', 'Closer means more points, plus +100 for closest WITHOUT going over. Real Canadian prices, with the source shown!'] },
  hilo:{ name:'Higher or Lower', icon:'↕️', color:'#0f8f6a', bg:'#0f8f6a', blurb:'Bigger? Pricier? Older? Faster? One miss and you\'re a ghost.',
    rules:['Two things show up. Is the second one bigger, pricier, later or faster?', 'Tap your answer. One miss and you turn into a GHOST.', 'Ghosts come back with 2 right in a row. Last one standing gets +150!'] },
  rush:{ name:'Reaction Rush', icon:'⚡', color:'#ff3b4e', bg:'#ff3b4e', blurb:'Fast phone mini-games, raced live on the TV.',
    rules:['Your phone turns into a different mini-game every round.', 'Tap, spot, remember and react. The TV shows the race live.', 'Fastest gets the most points. The last round is double!'] },
  sketch:{ name:'Sketch & Guess', icon:'✏️', color:'#ff7a45', bg:'#e8623a', blurb:'Draw something ridiculous. Fool everyone with fake titles.',
    rules:['Everyone secretly gets something weird to draw on their phone.', 'For each drawing, the others make up a fake title.', 'Find the real one (+200), and get +100 for everyone YOU fool.'] },
  fib:{ name:'Fake Facts', icon:'🤥', color:'#ff8a1f', bg:'#ff8a1f', blurb:'Bluff your friends with fake answers. Find the truth.',
    rules:['A weird TRUE fact appears with a blank.', 'Write a fake answer that sounds real enough to fool everyone.', 'Find the truth (+200). Every person fooled by your lie gives you +100. The last round is double!'] },
  mlt:{ name:'Most Likely To', icon:'👉', color:'#ff5fa2', bg:'#ff5fa2', blurb:'Vote for who fits best. Guess with the crowd to score.',
    rules:['A question pops up: “Who\'s most likely to…?”', 'Vote for a player on your phone (yes, you can vote for yourself).', 'Pick the crowd\'s choice to score. Watch for EXPOSED rounds!'] },
  quip:{ name:'Quip Clash', icon:'⚡', color:'#ffc21a', bg:'#ffc21a', blurb:'Funny answers go head to head. Everyone votes.',
    rules:['You get two prompts on your phone. Write something funny.', 'Answers battle on the TV. Everyone else votes for the best one.', 'Win every vote for a CLEAN SWEEP. Round 2 is double points.'] },
  imp:{ name:'Imposter', icon:'🕵️', color:'#13b9a0', bg:'#262b66', blurb:'Everyone has the secret word… except the imposter.',
    rules:['Hold your phone to see the secret word. Keep it hidden!', 'Go around the room: each say ONE word that hints at it.', 'Vote out the imposter. Caught imposters get one guess to steal points.'] },
};
const KIND = {
  wave:{ live:'👀 LIVE DIAL: everyone\'s needle moves on the TV as you drag it!', sniper:'🎯 SNIPER ROUND: a tiny target worth DOUBLE', double:'⭐ FINAL ROUND: DOUBLE POINTS' },
  fib:{ stakes:'💰 HIGH STAKES: truth is +400, but falling for a lie costs −200!', speed:'⚡ SPEED ROUND: 22 seconds to lie, 15 to vote!', double:'⭐ FINAL ROUND: DOUBLE POINTS' },
  imp:{ written:'✍️ WRITTEN CLUES: everyone types one word on their phone, then the TV reveals them all!', undercover:'🎭 UNDERCOVER: one of you has a DIFFERENT word and doesn\'t know it!', double:'👥 TWO IMPOSTERS this round, and they don\'t know each other!', silent:'🤐 SILENT ROUND: ACT OUT your clue. No words, no sounds!' },
};
KIND.geo = { blitz:'⚡ BLITZ: half the time!', double:'⭐ FINAL ROUND: DOUBLE POINTS' };
KIND.scale = { many:'HOW MANY? Same game, new question', double:'⭐ FINAL ROUND: DOUBLE POINTS' };
KIND.price = { cart:'SHOPPING CART: add up all three!', double:'⭐ FINAL ROUND: DOUBLE POINTS' };
const fmtM = m => m < .01 ? `${+(m * 1000).toPrecision(2)} mm` : m < 1 ? `${+(m * 100).toPrecision(2)} cm` : m < 1000 ? `${+m.toPrecision(m < 10 ? 2 : 3)} m` : `${+(m / 1000).toPrecision(3)} km`;
const fmt$ = v => '$' + (v >= 1000 ? (+v).toLocaleString('en-CA', v % 1 ? { minimumFractionDigits:2, maximumFractionDigits:2 } : {}) : (+v).toFixed(2));
KIND.hot = { live:'👀 LIVE OPINIONS: everyone\'s needle moves on the TV as you drag!', double:'⭐ FINAL ROUND: DOUBLE POINTS' };
const HOTL = `<div class="dlabels"><span>🤮 Hard disagree</span><span>Totally agree 😍</span></div>`;
function dragDial(sv, nd, onMove, onEnd){
  let drag = false;
  const set = e => { const v = Dial.valueAt(sv, e); nd.style.setProperty('--rot', ((v - 50) * 1.8).toFixed(1) + 'deg'); onMove(v); };
  sv.addEventListener('pointerdown', e => { drag = true; sv.setPointerCapture(e.pointerId); set(e); e.preventDefault(); });
  sv.addEventListener('pointermove', e => { if(drag) set(e); });
  sv.addEventListener('pointerup', () => { drag = false; onEnd && onEnd(); });
}
/* newest release or latest big update first. 1.0 = original, 1.5 = new graphics, 2.0 = the 7.0 rebuild */
const ORDER = ['dm', 'meme', 'cap', 'geo', 'price', 'wave', 'imp', 'ms', 'so', 'pl', 'an', 'lm', 'sketch', 'rush', 'hilo', 'scale', 'hot', 'fib', 'quip', 'mlt'];
setTimeout(() => ORDER.forEach(k => { GAMES[k].v = k === 'dm' ? '1.0' : ['meme', 'cap', 'geo', 'price', 'wave', 'imp'].includes(k) ? '2.0' : '1.5'; }), 0);
const vname = k => `${GAMES[k].name.replace(' 2.0', '')} <i class="v71">${GAMES[k].v}</i>`;
const ic = (k, c = '') => `<img class="gic ${c}" src="icons/${k}.webp" alt="" draggable="false">`;
const unit = (n, u) => n === 1 ? u.replace('people', 'person').replace(/\b(wins|bullseyes|truths|votes|imposters|escapes|times|sweeps|takes|guesses|prices|drawings)\b/, w => w === 'guesses' ? 'guess' : w.slice(0, -1)) : u;
const kindBanner = (g, k) => KIND[g] && KIND[g][k] ? `<div class="twist">${KIND[g][k]}</div>` : '';
let S = null, role = null, code = null, me = null, clockOff = 0, recvAt = Date.now();
const qs = new URLSearchParams(location.search);
/* this phone's own profile: a random key, plus name, photo and look, so everything is remembered next time */
const Me = (() => { let d = store.get('me') || {}; if(!d.dev){ const a = new Uint8Array(16); crypto.getRandomValues(a); d.dev = [...a].map(x => x.toString(16).padStart(2, '0')).join(''); store.set('me', d); } return { get:k => d[k], set(k, v){ d[k] = v; store.set('me', d); } }; })();

/* ------------------------------------------------------------------ server + socket */
const Server = { base:null, async find(){
  if(this.base) return this.base;
  const local = /^(localhost|127\.)/.test(location.hostname);
  try{ const r = await fetch('server.json?t=' + Date.now(), { cache:'no-store' }); const j = await r.json(); this.base = (j.server || '').replace(/\/$/, ''); }catch(e){}
  if(!this.base && local) this.base = 'http://localhost:8768';
  return this.base;
} };
/* Every answer is numbered and repeated until the server confirms it, so a tap can never get lost on bad wifi. */
const Net = (() => {
  let ws = null, ready = false, retry = 0, lastMsg = 0, queue = [], seq = Date.now() % 1e9, opening = false, inRoom = false; const pend = new Map(), LIVE = ['react', 'dialmove', 'hotmove', 'rl', 'dmy'], FREE = ['hall', 'gvote', 'fact', 'profile', 'rename', 'photo', 'photo_clear'];
  async function open(){
    if(opening || ws && ws.readyState <= 1) return; opening = true; let base = ''; try{ base = await Server.find(); }catch(e){} opening = false; if(!base){ setTimeout(open, 4000); return; }
    const sock = new WebSocket(base.replace(/^http/, 'ws') + '/ws'); ws = sock; const slow = setTimeout(() => { if(sock.readyState === 0){ sock.onclose = null; try{ sock.close(); }catch(e){} if(ws === sock){ ws = null; open(); } } }, 7000);
    sock.onopen = () => { clearTimeout(slow); if(ws !== sock) return; ready = true; inRoom = false; retry = 0; lastMsg = Date.now(); identify(); if(role === 'phone' && me){ const again = () => { if(ws === sock && !inRoom && sock.readyState === 1){ identify(); setTimeout(again, 1000); } }; setTimeout(again, 1000); } queue.splice(0).forEach(send); chip(); };
    sock.onmessage = e => { if(ws !== sock) return; lastMsg = Date.now(); let m; try{ m = JSON.parse(e.data); }catch(x){ return; } if(m.t === 'ack'){ pend.delete(m.mid); chip(); return; } if(m.t === 'joined'){ inRoom = true; setTimeout(flush, 0); } if(m.t !== 'pong') onMessage(m); };
    sock.onclose = () => { clearTimeout(slow); if(ws !== sock) return; ready = false; chip(); setTimeout(open, Math.min(4000, 500 * ++retry)); };
  }
  const raw = m => { try{ ws.send(JSON.stringify(m)); }catch(e){} };
  function send(m){
    if(code && !m.code) m.code = code;
    if(role === 'phone' && me && S && S.ack && m.t !== 'join' && !LIVE.includes(m.t)){ m.mid = ++seq; if(!FREE.includes(m.t)) m.ep = S.ep; if(m.t === 'draw') pend.forEach((p, k) => { if(p.m.t === 'draw') pend.delete(k); }); pend.set(m.mid, { m, at:Date.now(), first:Date.now() }); if(ready) raw(m); setTimeout(chip, 350); return; }
    if(ready && ws && ws.readyState === 1) raw(m); else if(!LIVE.includes(m.t)) queue.push(m);
  }
  function flush(){ pend.forEach(p => { p.at = Date.now(); if(ready) raw(p.m); }); }
  function restart(){ const o = ws; ws = null; ready = false; try{ if(o){ o.onclose = null; o.close(); } }catch(e){} chip(); open(); }
  setInterval(() => { if(!pend.size) return; const now = Date.now(); let old = 0; pend.forEach((p, k) => { if(p.m.ep != null && S && p.m.ep !== S.ep){ pend.delete(k); return; } old = Math.max(old, now - p.first); if(ready && now - p.at > 900){ p.at = now; raw(p.m); } }); if(old > 4200 && ready){ pend.forEach(p => p.first = now); restart(); } chip(); }, 300);
  /* the little status pill on the phone: only shows when something is actually slow */
  function chip(){ const e = $('#netc'); if(!e) return; let slow = false; pend.forEach(p => { if(Date.now() - p.first > 320) slow = true; }); const t = !ready ? 'Reconnecting…' : slow ? 'Sending…' : ''; if(e.textContent !== t) e.textContent = t; e.classList.toggle('on', !!t); }
  function identify(){
    if(role === 'tv'){ const h = store.get('host'); if(h && h.code) { code = h.code; ws.send(JSON.stringify({ t:'host', code:h.code, key:h.key })); } else ws.send(JSON.stringify({ t:'create' })); }
    else if(role === 'phone'){ const s = store.get('seat'); if(s && s.code === code) ws.send(JSON.stringify({ t:'rejoin', code:s.code, pid:s.pid, key:s.key })); }
  }
  function revive(){ if(role !== 'tv' && role !== 'phone' || opening) return; if(!ws || ws.readyState > 1 || (ready && Date.now() - lastMsg > 11000)) restart(); }
  setInterval(() => { if(document.hidden && role === 'phone') return; if(ready) raw({ t:'ping' }); revive(); }, 4000);
  const back = () => { if(document.hidden) return; if(ready){ const t = Date.now(); raw({ t:'ping' }); setTimeout(() => { if(lastMsg < t) restart(); }, 1800); } else revive(); };       // phone unlocked: check the line right away
  document.addEventListener('visibilitychange', back); addEventListener('online', back); addEventListener('pageshow', back);
  return { open, send, get pending(){ return pend.size; }, _drop(){ restart(); } };
})();

function onMessage(m){
  if(m.t === 'state'){ S = m.s; clockOff = S.now - Date.now(); recvAt = Date.now(); render(); if(role === 'tv') Hype.check(); }
  else if(m.t === 'hosting'){ code = m.code; store.set('host', { code:m.code, key:m.key }); }
  else if(m.t === 'joined'){ code = m.code; me = m.pid; store.set('seat', { code:m.code, pid:m.pid, key:m.key }); history.replaceState(null, '', '#play/' + m.code); Phone.joined(); }
  else if(m.t === 'error'){
    if(m.code === 'noroom' || m.code === 'nohost'){ if(role === 'tv'){ store.del('host'); Net.send({ t:'create' }); return; } store.del('seat'); me = null; }
    if(m.code === 'blocked'){ Phone.kicked(true); return; }
    if(m.code === 'norejoin'){ store.del('seat'); me = null; render(); }
    toast(m.msg);
  }
  else if(m.t === 'kicked'){ store.del('seat'); me = null; S = null; Phone.kicked(m.block); }
  else if(typeof G7 !== 'undefined' && G7.FAST.includes(m.t)) G7.msg(m);
  else if(typeof G4 !== 'undefined' && G4.FAST.includes(m.t)) G4.msg(m);
  else if(m.t === 'live' && role === 'tv') G3.live(m.pid, m.v);
  else if(m.t === 'dlive' && role === 'tv'){ const o = S && S[m.k]; if(o && o.live){ o.live[m.pid] = m.v; render(); } }
  else if(m.t === 'react' && role === 'tv') TV.react(m);
  else if(m.t === 'facts' && role === 'tv'){ if(S){ S.facts = m.facts; Host.joins(); } }
}
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, 3200); }
const P = pid => S && S.players.find(p => p.pid === pid);
const left = () => S && S.deadline ? Math.max(0, Math.ceil((S.deadline - (Date.now() + clockOff)) / 1000)) : null;
function av(p, cls = '', mood){
  if(!p) return '';
  const i = S ? S.avatars.indexOf(p.avatar) : 0, md = mood || (p.online === false && !p.bot ? 'sleep' : 'ok');
  const inner = p.photo && Server.base && S ? `<img src="${Server.base}/photo/${S.code}/${p.pid}?v=${p.photo}" alt="" draggable="false">` : Chars.svg(i, p.color, md);
  return `<span class="av ${p.photo ? 'hasph' : 'chr'} ${cls}" style="--c:${p.color}">${inner}${p.crown && cls !== 'raw' ? '<i class="crn"></i>' : ''}</span>`;
}
/* a little face for the end of a dial needle */
const face = p => p.photo && Server.base && S ? `<image href="${Server.base}/photo/${S.code}/${p.pid}?v=${p.photo}" x="-9" y="-9" width="18" height="18" clip-path="circle(9px at 9px 9px)" preserveAspectRatio="xMidYMid slice"/><circle r="9" fill="none" stroke="#16131f" stroke-width="1.8"/>` : Chars.svg(S ? S.avatars.indexOf(p.avatar) : 0, p.color).replace('<svg ', '<svg x="-10" y="-13" width="20" height="21.6" ');
const PHASE_BG = { lobby:'#2f5bff', menu:'#2f5bff', vote:'#2f5bff', vote_r:'#f59b14', scores:'#f59b14', podium:'#f59b14' };
function bgFor(){ if(!S) return '#2459ff'; if(PHASE_BG[S.phase]) return PHASE_BG[S.phase]; const g = GAMES[S.game]; return g ? g.bg : '#2459ff'; }

/* ------------------------------------------------------------------ the Wavelength dial */
const Dial = (() => {
  const R = 100, pt = (v, r = R) => { const a = Math.PI * (1 - v / 100); return [(r * Math.cos(a)).toFixed(2), (-r * Math.sin(a)).toFixed(2)]; };
  const wedge = (a, b, r = R) => { a = Math.max(0, a); b = Math.min(100, b); const [x1, y1] = pt(a, r), [x2, y2] = pt(b, r); return `M0,0 L${x1},${y1} A${r},${r} 0 0 1 ${x2},${y2} Z`; };
  function zones(t, sn){
    const [a, b, c] = sn ? [8, 4.5, 1.5] : [16, 9, 3], L = sn ? [[0, '400']] : [[-12.5, '60'], [-6, '120'], [0, '200'], [6, '120'], [12.5, '60']];
    return `<g class="zones"><path d="${wedge(t - a, t + a)}" class="z60"/><path d="${wedge(t - b, t + b)}" class="z120"/><path d="${wedge(t - c, t + c)}" class="z200"/>
      ${L.map(([o, n]) => { const v = t + o; if(v < 1 || v > 99) return ''; const [x, y] = pt(v, sn ? 60 : 80); return `<text x="${x}" y="${y}" class="zn">${n}</text>`; }).join('')}</g>`;
  }
  function needle(v, color, cls = '', label = ''){
    return `<g class="needle ${cls}" style="--rot:${((v - 50) * 1.8).toFixed(1)}deg;--c:${color}"><path class="nb" d="M-7,5 L0,-97 L7,5 Z"/><circle class="nt" cy="-97" r="4.5"/>${label ? `<g transform="translate(0 -112)"><g class="nl">${label[0] === '<' ? label : `<text y="4">${label}</text>`}</g></g>` : ''}</g>`;
  }
  // opts: {target, cover, needles:[{v,color,label,cls}], ticks}
  function svg(o){
    const ticks = Array.from({ length: 21 }, (_, i) => { const [x1, y1] = pt(i * 5, 100), [x2, y2] = pt(i * 5, i % 5 ? 95 : 90); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`; }).join('');
    return `<svg class="dial ${o.kind === 'sniper' ? 'sniper' : ''}" viewBox="-112 -118 224 128"><defs><clipPath id="top${o.id || ''}"><rect x="-120" y="-120" width="240" height="120"/></clipPath>
      <linearGradient id="dg${o.id || ''}" x1="0" x2="1"><stop offset="0" stop-color="#4fc3f7"/><stop offset=".5" stop-color="#fff8e7"/><stop offset="1" stop-color="#ff8a65"/></linearGradient></defs>
      <path d="${wedge(0, 100, 106)}" class="rim"/><path d="${wedge(0, 100)}" fill="url(#dg${o.id || ''})" class="face"/>
      ${o.target != null ? zones(o.target, o.kind === 'sniper') : ''}<g class="ticks">${ticks}</g>
      ${o.cover ? `<g clip-path="url(#top${o.id || ''})"><g class="cover ${o.cover === 'open' ? 'open' : ''}"><path d="${wedge(0, 100, 101)}"/><text x="0" y="-40">?</text></g></g>` : ''}
      ${(o.needles || []).map(n => needle(n.v, n.color, n.cls, n.label)).join('')}<circle r="12" class="hub"/><circle r="5" class="hub2"/></svg>`;
  }
  function valueAt(svgEl, e){
    const r = svgEl.getBoundingClientRect(), vb = svgEl.viewBox.baseVal;
    const x = (e.clientX - r.left) / r.width * vb.width + vb.x, y = (e.clientY - r.top) / r.height * vb.height + vb.y;
    let a = Math.atan2(-y, x); if(a < 0) a = x < 0 ? Math.PI : 0;
    return Math.max(0, Math.min(100, (1 - a / Math.PI) * 100));
  }
  function tip(v){ const [x, y] = pt(v, 97); return { left:((+x + 112) / 224 * 100) + '%', top:((+y + 118) / 128 * 100) + '%' }; }
  return { svg, valueAt, tip };
})();

/* ------------------------------------------------------------------ sound */
/* sound lives in sfx.js, the host in host.js */

/* ------------------------------------------------------------------ boot */
function boot(){
  const h = location.hash.replace('#', '');
  setTimeout(() => $('#splash').classList.add('out'), 1100);
  setTimeout(() => $('#splash').remove(), 1700);
  if(h === 'tv'){ role = 'tv'; document.body.className = 'tv'; Shapes.load(); Lands.load(); Conts.load(); FX.init(); TV.build(); Server.find().then(() => Net.open()); }
  else if(h.startsWith('join/') || h.startsWith('play/')){ role = 'phone'; code = h.split('/')[1].toUpperCase(); document.body.className = 'phone'; Shapes.load(); FX.init(); const s = store.get('seat'); if(s && s.code === code) me = s.pid; Phone.render(); Server.find().then(() => Net.open()); }
  else if(h === 'show'){ role = 'show'; import('./showcase.js?v=7.1').then(m => m.Showcase.start({ solo:true, manual:qs.has('hold'), onExit(){ location.hash = ''; location.reload(); } }).then(() => { if(qs.has('hold')){ document.querySelector('#show').classList.add('ready'); window.__show = m.Showcase; } })); }
  else home();
}
function home(){
  document.body.className = 'home';
  document.body.style.setProperty('--bg', '#2459ff');
  $('#app').innerHTML = `<div class="bgfx">${shapes()}</div><div class="homecard sticker"><img src="../assets/sc-logo.webp" alt="" class="hlogo"><h1 class="wordmark">SCODE<b>PARTY</b></h1><p>Party games on the TV. Your phone is the controller.</p>
    <form id="hj" class="hjoin"><input id="hc" maxlength="4" placeholder="ROOM CODE" autocomplete="off" autocapitalize="characters"><button class="btn big">Join</button></form>
    <button class="btn ghost" id="htv">Host on this screen (TV)</button><button class="btn ghost" id="hshow">Play the TV showcase</button><small class="pow">Made and powered by SCODE</small></div>`;
  $('#hj').onsubmit = e => { e.preventDefault(); const c = $('#hc').value.trim().toUpperCase(); if(c.length === 4){ location.hash = 'join/' + c; location.reload(); } };
  $('#htv').onclick = () => { location.hash = 'tv'; location.reload(); }; $('#hshow').onclick = () => { location.hash = 'show'; location.reload(); };
}
function render(){ if(role === 'tv') TV.render(); else if(role === 'phone') Phone.render(); }
/* floating background shapes (Jackbox-style) */
function shapes(n = 14){
  const kinds = ['circ', 'ring', 'sq', 'tri', 'zig', 'plus', 'pill'];
  return Array.from({ length:n }, (_, i) => { const k = kinds[i % kinds.length], sz = 4 + ((i * 37) % 9), x = (i * 61) % 100, y = (i * 43 + 11) % 100, d = 18 + (i * 7) % 20;
    return `<i class="sh ${k}" style="--x:${x}%;--y:${y}%;--s:${sz}vmin;--d:${d}s;--dl:${-(i * 3) % d}s"></i>`; }).join('');
}
setInterval(() => { if(role === 'tv') TV.tick(); else if(role === 'phone') Phone.tick(); }, 200);

/* ================================================================== TV */
const TV = (() => {
  let shown = '', lastT = -1, revealT = 0, timers = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  function build(){
    document.body.className = 'tv'; setTimeout(() => { Host.load(); Snd.load(); }, 0);
    $('#app').innerHTML = `<div class="bgfx" id="bgfx">${shapes(16)}</div><div class="halftone"></div><div id="stage" class="stage"></div>
      <div id="monty" aria-live="polite"></div><div class="brand sticker"><img src="../assets/sc-logo.webp" alt=""><b>SCODE <span>PARTY</span></b></div>
      <div class="codechip sticker" id="tvcode2"></div><div class="hostbar" id="hostbar"></div>
      <div id="lower"></div><div id="paused" hidden><div class="pbig"><b>PAUSED</b><span>Press space or tap Resume</span><button class="btn big" id="resume">Resume</button></div></div><div id="modal" hidden></div><div class="tvfoot"><img src="../assets/sc-logo.webp" alt=""><span>Powered by SCODE</span></div><div id="tvcode" hidden></div><div id="wipe"></div>`;
    let mt = 0; addEventListener('mousemove', () => { document.body.classList.add('mm'); clearTimeout(mt); mt = setTimeout(() => document.body.classList.remove('mm'), 2500); });     // host buttons only show when the mouse moves
    new MutationObserver(refit).observe($('#stage'), { childList:true, subtree:true }); addEventListener('resize', () => { document.querySelectorAll('[data-fw]').forEach(e => { delete e.dataset.fw; }); refit(); }); document.fonts && document.fonts.ready.then(refit); document.fonts && document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', () => { document.querySelectorAll('[data-fw]').forEach(e => { delete e.dataset.fw; }); refit(); });
    $('#resume').onclick = () => Net.send({ t:'pause' });
    $('#app').addEventListener('click', e => { const el = e.target.closest('[data-who]'); if(el) kickCard(el.dataset.who); });
    addEventListener('keydown', e => { if(/INPUT|TEXTAREA/.test(document.activeElement.tagName) || !S) return; const g = !['lobby', 'menu', 'podium'].includes(S.phase);
      if(e.code === 'Escape') { $('#modal').hidden = true; G7.closeHall(); } else if(e.key === 'l' && !g) Net.send({ t:'hall' }); else if(e.code === 'Space' && g){ e.preventDefault(); Net.send({ t:'pause' }); } else if(/^Arrow(Left|Right)$/.test(e.code) && !g && $('#cards71')) menuPage(e.code === 'ArrowRight' ? 1 : -1); else if(e.code === 'ArrowRight' && g) Net.send({ t:'skip' }); else if(e.key === 'f') full(); else if(e.key === 's' && !g) showcase(); else if(e.key === 'v'){ Host.vol = Host.vol > 0 ? 0 : .9; toast(Host.vol > 0 ? 'Host voice on' : 'Host voice off'); } });
    if(!qs.has('no3d')) import('./worlds.js?v=7.1').then(m => { m.Stage.init(); window.Stage = m.Stage; document.body.classList.add('has3d'); if(S) stage(); }).catch(() => {});
  }
  const joinUrl = () => location.origin + location.pathname.replace(/index\.html$/, '') + '#join/' + S.code;
  const full = () => { try{ document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); }catch(e){} };
  /* tell the 3D stage what screen we're on */
  function stage(){
    if(!window.Stage || !S) return; const ph = S.phase, art = p => ({ color:p.color, photo:!!p.photo, src:p.photo ? `${Server.base}/photo/${S.code}/${p.pid}?v=${p.photo}` : 'data:image/svg+xml;utf8,' + encodeURIComponent(Chars.svg(S.avatars.indexOf(p.avatar), p.color, 'happy').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="276" ')) }), rank = [...S.players].filter(p => !p.gone).sort((a, b) => b.score - a.score), top = rank.slice(0, 3).map(art);
    Stage.set({ lobby:['lobby', 'menu', 'vote'].includes(ph), color:bgFor(), game:ph === 'vote_r' ? 'gold' : S.game, mode:ph === 'intro' && S.game !== 'hot' ? 'intro' : ph === 'podium' ? 'podium' : ph === 'scores' ? 'win' : 'play', players:top, ph, crew:rank.filter(p => !p.late).map(p => Object.assign(art(p), { name:p.name })) });
  }
  function modal(html){ const m = $('#modal'); m.innerHTML = `<div class="mcard sticker">${html}</div>`; m.hidden = false; m.onclick = e => { if(e.target === m || e.target.closest('[data-x]')) m.hidden = true; }; return m; }
  function kickCard(pid){
    const p = P(pid); if(!p) return; const playing = !['lobby', 'menu', 'scores', 'podium'].includes(S.phase);
    const m = modal(`${av(p, 'huge')}<h2>${esc(p.name)}</h2><p>${p.bot ? 'Bot player' : p.online ? 'Connected' : 'Phone is offline'} · ${p.score} points${p.lv ? ` · Level ${p.lv}` : ''}</p>${playing ? '<small>A bot finishes this round for them, then they leave.</small>' : ''}<button class="btn big red" data-k="0">Remove ${esc(p.name)}</button>${p.bot ? '' : '<button class="btn red2" data-k="1">Remove and block this phone</button>'}<button class="btn ghost" data-x>Cancel</button>`);
    m.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { Net.send({ t:'kick', pid, block:b.dataset.k === '1' }); m.hidden = true; Hype.say(`${esc(p.name)} has left the party`); });
  }
  function settings(){
    const seg = (k, o) => `<div class="seg" data-s="${k}">${o.map(([v, n]) => `<button data-v="${v}" class="${(k === 'bold' ? (S.cfg.bold ? '1' : '0') : S.cfg[k]) === v ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    const m = modal(`<h2>Game settings</h2><label>Timers</label>${seg('pace', [['relaxed', 'Relaxed'], ['normal', 'Normal'], ['fast', 'Fast']])}<label>Game length</label>${seg('len', [['short', 'Short'], ['normal', 'Normal'], ['long', 'Long']])}<label>Prompts</label>${seg('bold', [['0', 'Everyone'], ['1', 'Bolder']])}<small>Bolder adds exes, bad decisions and darker jokes to Meme Deck, Slide into DMs, Most Likely To and Quip Clash.</small><label>Sound effects</label><div class="seg" data-sv>${[[0, 'Off'], [.35, 'Quiet'], [.7, 'Normal'], [1, 'Loud']].map(([v, n]) => `<button data-v="${v}" class="${Snd.vol === v ? 'on' : ''}">${n}</button>`).join('')}</div><label>Monty, your host</label><div class="seg" data-hv>${[[0, 'Off'], [.45, 'Quiet'], [.9, 'Normal'], [1, 'Loud']].map(([v, n]) => `<button data-v="${v}" class="${Host.vol === v ? 'on' : ''}">${n}</button>`).join('')}</div><label>How much he talks</label><div class="seg" data-ht>${[['less', 'Less'], ['more', 'More']].map(([v, n]) => `<button data-v="${v}" class="${store.get('hosttalk', 'less') === v ? 'on' : ''}">${n}</button>`).join('')}</div><small>${Host.live_on ? 'Monty can say your names and answers.' : 'Monty is using recorded lines only. Names turn on once the server has set up his voice.'}</small><p class="keys"><kbd>V</kbd> voice <kbd>Space</kbd> pause <kbd>→</kbd> skip <kbd>F</kbd> full screen <kbd>S</kbd> showcase</p><button class="btn ghost" data-u>Unblock removed phones</button><button class="btn big" data-x>Done</button><a class="crd" href="https://github.com/driftlinegame/FormulaD/blob/main/party/CREDITS.md" target="_blank" rel="noopener">Art credits</a>`);
    m.querySelectorAll('[data-s] button').forEach(b => b.onclick = () => { const k = b.parentNode.dataset.s; Net.send({ t:'cfg', [k]:b.dataset.v }); b.parentNode.querySelectorAll('button').forEach(q => q.classList.toggle('on', q === b)); }); m.querySelectorAll('[data-hv] button').forEach(b => b.onclick = () => { Host.vol = +b.dataset.v; m.querySelectorAll('[data-hv] button').forEach(q => q.classList.toggle('on', q === b)); Host.stop(); Host.say('wow'); }); m.querySelectorAll('[data-sv] button').forEach(b => b.onclick = () => { Snd.unlock(); Snd.vol = +b.dataset.v; m.querySelectorAll('[data-sv] button').forEach(q => q.classList.toggle('on', q === b)); Snd.play('tada', { once:200 }); }); m.querySelectorAll('[data-ht] button').forEach(b => b.onclick = () => { store.set('hosttalk', b.dataset.v); m.querySelectorAll('[data-ht] button').forEach(q => q.classList.toggle('on', q === b)); }); m.querySelector('[data-u]').onclick = () => { Net.send({ t:'unblock' }); toast('Everyone can join again'); };
  }
  /* the animated 3D reel: runs over the lobby, says hi to people who join, and gets out of the way when a game starts */
  let reel = null, showPh = '', seen = [];
  function showcase(){
    if(reel || !S) return; showPh = S.phase; seen = S.players.map(p => p.pid); reel = {}; $('#modal').hidden = true;
    import('./showcase.js?v=7.1').then(m => { reel = m.Showcase; window.Stage && Stage.stop(); reel.start({ manual:qs.has('hold'), room:{ code:S.code, url:joinUrl() }, onExit(){ reel = null; window.Stage && Stage.resume(); } }); }).catch(() => { reel = null; toast('The showcase could not load'); });
  }
  function showTick(){ if(!reel || !reel.running) return; if(S.phase !== showPh) return reel.stop(); S.players.forEach(p => { if(!seen.includes(p.pid)){ seen.push(p.pid); reel.joined(`${av(p, '', 'happy')}<span>${esc(p.name)} is in!</span>`); } }); }
  function host(){
    const hb = $('#hostbar'); if(!hb || !S) return;
    const ph = S.phase, inGame = !['lobby', 'menu', 'podium'].includes(ph);
    const sig = ph + inGame + S.paused; if(hb.dataset.sig === sig) return; hb.dataset.sig = sig;
    hb.innerHTML = (inGame ? `<button data-h="pause">${S.paused ? 'Resume' : 'Pause'}</button><button data-h="skip">Skip</button><button data-h="menu">Menu</button>`
      : `<button data-h="addbot">+ Bot</button>${ph === 'podium' ? '<button data-h="menu">Menu</button><button data-h="reset">New night</button>' : '<button data-h="podium">End the night</button>'}<button data-h="hall">Leaderboard</button><button data-h="show">Showcase</button>`) + '<button data-h="set">Settings</button><button data-h="full">Full screen</button>';
    hb.querySelectorAll('button').forEach(b => b.onclick = () => {
      const h = b.dataset.h; b.blur();
      if(h === 'show') return showcase(); if(h === 'set') return settings(); if(h === 'full') return full();
      if(h === 'reset'){ const m = modal('<h2>Start a new night?</h2><p>Tonight\'s scores and awards go back to zero. Levels are kept.</p><button class="btn big" data-y>Start fresh</button><button class="btn ghost" data-x>Cancel</button>'); m.querySelector('[data-y]').onclick = () => { Net.send({ t:'reset_scores' }); Net.send({ t:'menu' }); m.hidden = true; }; return; }
      Net.send({ t:h });
    });
  }
  function render(){
    if(!S) return;
    $('#tvcode').textContent = S.code;
    document.body.dataset.ph = S.phase; document.body.dataset.game = ['lobby', 'menu', 'vote', 'vote_r', 'scores', 'podium'].includes(S.phase) ? '' : S.game || ''; Host.joins(); $('#tvcode2').innerHTML = `<small>ROOM</small><b>${S.code}</b>`;
    document.body.style.setProperty('--bg', bgFor());
    host(); showTick(); $('#paused').hidden = !S.paused;
    const key = S.phase + '|' + (S.ep || 0) + '|' + (S.round || '') + '|' + (S.quip ? S.quip.idx : '') + '|' + (S.game || '');
    const st = $('#stage');
    if(key !== shown){ const big = shown.split('|')[0] !== S.phase && /^(lobby|menu|vote|intro|scores|podium)$/.test(S.phase); shown = key; lastT = -1; timers.forEach(clearTimeout); timers = []; st.innerHTML = ''; st.className = 'stage ph-' + S.phase; G7.closeHall(); if(big && S.phase !== 'scores'){ wipe(); Snd.play('wipe'); } else if(big) Snd.play('whoosh'); st.style.setProperty('--gc', bgFor()); enter(st); stage(); Host.cue(); }
    else update(st);
  }
  function wipe(){                                               // slanted panels slam across with the game's 3D icon in the middle
    const w = $('#wipe'), k = S.phase === 'podium' ? 'trophy' : GAMES[S.game] && !['lobby', 'menu', 'vote', 'vote_r'].includes(S.phase) ? S.game : 'star', cs = ['#ffffff', bgFor()];
    w.innerHTML = cs.map((c, i) => `<i style="--i:${i};background:${c}"></i>`).join('') + ic(k); w.className = ''; void w.offsetWidth; w.className = 'go'; clearTimeout(w._t); w._t = setTimeout(() => { w.className = ''; w.innerHTML = ''; }, 1500);
  }
  function timerHtml(){ return S.deadline ? `<div class="tring" id="tring"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/><circle id="tarc" cx="20" cy="20" r="17"/></svg><b id="tnum"></b></div>` : ''; }
  function tick(){
    Host.tick(); const n = $('#tnum'); if(!n || !S || !S.deadline) return;
    const l = left(); n.textContent = l;
    const arc = $('#tarc'); if(arc){ const tot = arc._tot || (arc._tot = Math.max(1, l)); arc.style.strokeDashoffset = (106.8 * (1 - l / tot)).toFixed(1); }
    const ring = $('#tring'); if(ring) ring.classList.toggle('hot', l <= 5);
    if(S.paused) return;
    if(l <= 5 && l !== lastT && l > 0 && /^(so_p|rush_p)$/.test(S.phase)) { lastT = l; Snd.play(l % 2 ? 'tick' : 'tock'); }
    if(l <= 5 && l !== lastT && l > 0 && /_q$|_w$|_v$|_vote$|_fw$|_fv$|guess$|_clue$|^cap_p$|^meme_[mcjf]$/.test(S.phase)){ lastT = l; Snd.play(l % 2 ? 'tick' : 'tock'); const r = $('#tring'); r && FX.at(r, 'ring', '#ff3b4e', 9); }
  }
  const pills = (ids, cls = 'done') => `<div class="pills">${S.players.filter(p => !p.late && !p.gone).map(p => `<span data-who="${p.pid}" class="pill ${ids.includes(p.pid) ? cls : ''}">${av(p)}<b>${esc(p.name)}</b></span>`).join('')}</div>`;
  function head(title, sub = ''){ const g = GAMES[S.game]; return `<div class="ghead"><span class="gtag" style="--c:${g ? g.color : '#fff'}">${g ? ic(S.game) + g.name : ''}${S.game === 'geo' && S.geo && S.geo.region ? ' · ' + (S.geo.region === 'world' ? 'World' : REGION[S.geo.region][0]) : ''}${S.rounds > 1 ? ` · ${Math.min(S.round, S.rounds)}/${S.rounds}` : ''}</span>${title ? `<h2>${title}</h2>` : ''}${sub}</div>`; }

  const row = (p, info, pts, bull, cls = '', extra = '') => `<div class="wrow ${cls}" data-pid="${p.pid}" style="--c:${p.color}">${av(p, '', pts > 0 ? 'happy' : 'sad')}<b>${esc(p.name)}</b><small>${info}</small>${extra}<span class="${bull ? 'bull' : ''}">${pts ? '+' + pts : 'miss'}</span></div>`;
  function show(pid){ const r = document.querySelector(`.wrow[data-pid="${pid}"]`); if(!r) return; r.classList.add('in'); if(r.querySelector('.bull')) later(260, () => FX.at(r.querySelector('.bull'), 'burst', { n:12, power:.7, r:7 })); }
  const ctx = () => ({ head, later, timerHtml, update, row, show, redo:() => { shown = ''; render(); } });
  function enter(st){
    const ph = S.phase, g = GAMES[S.game];
    if(G7.tv(st, ctx()) || G6.tv(st, ctx()) || G5.tv(st, ctx()) || G4.tv(st, ctx()) || G3.tv(st, ctx())) return;
    if(ph === 'lobby' || ph === 'menu'){
      const url = joinUrl();
      const sorted = [...S.players].sort((a, b) => b.score - a.score);
      st.innerHTML = `<div class="lobby">
        <div class="lleft"><h1 class="wordmark big">SCODE<b>PARTY</b></h1>
          <div class="joinbox sticker"><div id="qr" class="qr"></div><div><span>Join on your phone</span><b class="bigcode">${S.code}</b><small>${esc(url.replace(/^https?:\/\//, ''))}</small></div></div>
          <div class="nightbar sticker ${S.night ? 'on' : ''}"><button id="nightbtn"><i></i></button><div><b>Non-stop show ${S.night ? 'ON' : 'OFF'}</b><small>${S.night ? 'Phones vote on the next game while the scores are up.' : 'Come back to this menu after every game.'}</small></div>
            <button class="btn vote" id="votebtn">Let the phones vote</button></div></div>
        <div class="lmid"><div class="mh71"><h3 class="label">PICK A GAME</h3><button class="sur71" id="surp">${ic('cube')}<b>Surprise me</b></button></div><div class="pg71"><button class="ar71" id="pgl" aria-label="Newer games"><svg viewBox="0 0 24 24"><path d="M15 4l-8 8 8 8"/></svg></button><div class="cards71" id="cards71"></div><button class="ar71" id="pgr" aria-label="Older games"><svg viewBox="0 0 24 24"><path d="M9 4l8 8-8 8"/></svg></button></div><div class="dots71" id="dots71"></div>
          <p class="hint">${S.players.length < 3 ? 'Need at least 3 players to start.' : 'Pick a game, or let the phones vote!'} Click a player's name to remove them.</p></div>
        <div class="lright sticker"><h3>${ph === 'menu' && S.players.some(p => p.score) ? 'Standings' : `Players <span>${S.players.length}/12</span>`}</h3><div class="plist" id="plist"></div></div></div>`;
      try{ new QRCode($('#qr'), { text:url, width:180, height:180, colorDark:'#1b1033', colorLight:'#ffffff' }); }catch(e){ $('#qr').textContent = S.code; }
      menuPage(0);
      $('#surp').onclick = () => { const ks = Object.keys(GAMES), f = ks.filter(k => !(S.played || []).includes(k)), o = f.length ? f : ks; Net.send({ t:'start', game:o[Math.random() * o.length | 0] }); };
      $('#nightbtn').onclick = () => Net.send({ t:'night', on:!S.night });
      $('#votebtn').onclick = () => Net.send({ t:'vote' });
      update(st); return;
    }
    if(ph === 'vote' || ph === 'vote_r'){
      const v = S.vote, r = ph === 'vote_r';
      const max = r ? Math.max(1, ...Object.values(v.tally)) : 1;
      st.innerHTML = `<div class="votescr"><h1 class="shout">${r ? 'NEXT UP…' : 'VOTE FOR THE NEXT GAME!'}</h1><p class="sub">${r ? '' : 'Pick on your phone'}</p>
        <div class="vopts">${v.opts.map((k, i) => { const x = GAMES[k], n = r ? v.tally[k] : 0, win = r && v.winner === k;
          return `<div class="vopt sticker ${win ? 'win' : r ? 'lose' : ''}" style="--c:${x.color};animation-delay:${i * .12}s">${ic(k)}<b>${vname(k)}</b><small>${x.blurb}</small>${r ? `<div class="vcount">${n} vote${n === 1 ? '' : 's'}</div>` : ''}</div>`; }).join('')}</div>
        ${r ? '' : timerHtml() + '<div id="who"></div>'}</div>`;
      if(r) later(500, () => { FX.speed(); FX.at(st.querySelector('.vopt.win'), 'burst', { n:44 }); }); else update(st);
      return;
    }
    if(ph === 'intro' && S.game === 'hot'){
      // a longer animated demo: a sample round acted out on a mini dial
      const demo = [{ v:12, c:'#2f6fe0', a:'🐧', n:'Mom' }, { v:78, c:'#e3262e', a:'🦊', n:'Dad' }, { v:91, c:'#2fa65a', a:'🐯', n:'Kate' }, { v:30, c:'#f2a900', a:'🐙', n:'LJ' }];
      const avg = demo.reduce((t, d) => t + d.v, 0) / demo.length;
      const nd = demo.map((d, k) => ({ v:d.v, color:d.c, label:Chars.svg(k * 3 + 1, d.c).replace('<svg ', '<svg x="-10" y="-13" width="20" height="21.6" '), cls:'nd dn' + k }));
      nd.push({ v:66, color:'#f4b400', label:'👥', cls:'nd pin dpin' }, { v:avg, color:'#ffd23a', label:'👥', cls:'nd avgn davg' });
      st.innerHTML = `<div class="hotintro"><div class="hi-title">${ic('hot')}<h1>Hot Takes</h1><p>Wavelength 2 · how to play</p></div>
        <div class="hi-grid"><div class="hi-demo"><div class="qcard hot small hi-take">“Pineapple belongs on pizza”</div><div class="dialwrap">${Dial.svg({ id:'tvd', needles:nd })}${HOTL}</div></div>
        <ol class="hi-steps">
          <li data-s="0"><b>1</b><div><h3>Read the take</h3><p>A spicy statement shows up on the TV.</p></div></li>
          <li data-s="1"><b>2</b><div><h3>Be honest</h3><p>On your phone, drag YOUR needle to where you really stand. Nobody sees it yet.</p></div></li>
          <li data-s="2"><b>3</b><div><h3>Read the room</h3><p>Drop a gold 👥 pin where you think the ROOM AVERAGE will land.</p></div></li>
          <li data-s="3"><b>4</b><div><h3>The reveal</h3><p>Everyone's needle swings in, then the room average. The closest pins score!</p></div></li>
          <li data-s="4"><b>🌶️</b><div><h3>Bonuses</h3><p>The spiciest opinion gets +50. In GUESS SOMEONE rounds you guess one person's needle instead.</p></div></li>
        </ol></div>${timerHtml()}</div>`;
      const step = k => { st.querySelectorAll('.hi-steps li').forEach(li => li.classList.toggle('on', +li.dataset.s === k)); st.querySelectorAll('.hi-steps li').forEach(li => { if(+li.dataset.s < k) li.classList.add('done'); }); };
      const q = sel => st.querySelector(sel);
      later(300, () => { step(0); q('.hi-take').classList.add('in'); });
      later(4200, () => step(1));
      demo.forEach((d, k) => later(4800 + k * 700, () => q('.dn' + k).classList.add('in')));
      later(9500, () => step(2));
      later(10100, () => q('.dpin').classList.add('in'));
      later(14200, () => { step(3); q('.davg').classList.add('in'); });
      later(19000, () => step(4));
      return;
    }
    if(ph === 'intro') return G7.intro(st, ctx());
    if(0){
      st.innerHTML = `<div class="intro i3" style="--c:${g.color}">${ic(S.game, 'bigicon')}<h1>${g.name.split(' ').map((w, j, all) => { const at = all.slice(0, j).join(' ').length; return `<em class="w4">${[...w].map((c, i) => `<span style="animation-delay:${.25 + (at + i) * .035}s">${esc(c)}</span>`).join('')}</em>`; }).join(' ')}</h1><ol>${g.rules.map((r, i) => `<li style="animation-delay:${.6 + i * .5}s">${r}</li>`).join('')}</ol>${timerHtml()}</div>`;
      return;
    }
    if(ph === 'mlt_q'){
      const m = S.mlt, tw = m.twist || '';
      st.innerHTML = `${head('')}${tw ? `<div class="twist">${tw.includes('exposed') ? '👀 EXPOSED ROUND: everyone sees your vote' : ''}${tw.includes('double') ? ' · ⭐ DOUBLE POINTS' : ''}${tw.includes('least') ? '🔄 LEAST LIKELY round' : ''}${tw.includes('duel') ? '⚔️ HEAD TO HEAD: only these two are on the ballot!' : ''}</div>` : ''}
        <div class="qcard pop">${esc(m.q)}</div>${m.duel ? `<div class="duel">${m.duel.map((pid, k) => { const p = P(pid); return p ? `<div class="dside ${k ? 'R' : 'L'}" style="--c:${p.color}">${av(p, 'huge')}<b>${esc(p.name)}</b></div>`.concat(k ? '' : '<span class="vsx">VS</span>') : ''; }).join('')}</div>` : ''}${timerHtml()}<div id="who"></div>`;
      update(st); return;
    }
    if(ph === 'mlt_r'){
      const m = S.mlt, r = m.result, ex = !!r.votes;
      const rows = S.players.filter(p => r.tally[p.pid]).sort((a, b) => r.tally[b.pid] - r.tally[a.pid]);
      const max = Math.max(1, ...Object.values(r.tally));
      st.innerHTML = `${head('')}<div class="qcard small">${esc(m.q)}</div>
        <div class="bars">${rows.map((p, i) => `<div class="bar" style="--c:${p.color};--w:${r.tally[p.pid] / max * 100}%;animation-delay:${1.6 + i * .25}s">${av(p)}<b>${esc(p.name)}</b><i></i><span>${r.tally[p.pid]}</span>
          ${ex ? `<em class="voters">${Object.entries(r.votes).filter(([v, t]) => t === p.pid).map(([v]) => av(P(v), 'tiny')).join('')}</em>` : ''}</div>`).join('') || '<p class="hint">No votes!</p>'}</div>
        <div class="winner" style="animation-delay:${2.4 + rows.length * .25}s">${r.winners.map(w => av(P(w), 'huge')).join('')}<b>${r.winners.map(w => esc((P(w) || {}).name)).join(' & ')}</b><span>${r.unanimous ? 'UNANIMOUS! +50 bonus' : r.winners.length > 1 ? 'It\'s a tie!' : 'The crowd has spoken'}</span></div>`;
      setTimeout(() => { confetti(st, 40); }, 2400 + rows.length * 250);
      return;
    }
    if(ph === 'quip_w'){
      st.innerHTML = `${head('Answer your prompts on your phone!', `<p class="sub">${S.quip.mult > 1 ? '⭐ Round 2: DOUBLE POINTS · ✂️ 3 WORDS MAX' : 'Be funny. Be quick. Two prompts each.'}</p>`)}${timerHtml()}<div id="who"></div>`;
      update(st); return;
    }
    if(ph === 'quip_v' || ph === 'quip_r'){
      const q = S.quip, r = ph === 'quip_r';
      st.innerHTML = `${head('', `<p class="sub">Battle ${q.idx + 1} of ${q.total}${q.mult > 1 ? ' · ⭐ double points' : ''}</p>`)}<div class="qcard small pop">${esc(q.prompt)}</div>
        <div class="vs ${r ? 'rev' : ''}">
          <div class="ans L ${r && q.lv > q.rv ? 'win' : ''}"><p>${esc(q.left)}</p>${r ? reveal(q.lpid, q.lv, q.lvoters, q.sweep === q.lpid, 'L') : ''}</div>
          <span class="vsb">VS</span>
          <div class="ans R ${r && q.rv > q.lv ? 'win' : ''}"><p>${esc(q.right)}</p>${r ? reveal(q.rpid, q.rv, q.rvoters, q.sweep === q.rpid, 'R') : ''}</div></div>
        ${r ? '' : timerHtml() + '<p class="sub">Vote on your phone! (Not you two 😉)</p><div id="who"></div>'}`;
      if(r){ setTimeout(() => { if(q.sweep) confetti(st, 50); }, 1000); }
      else update(st);
      return;
    }
    if(ph === 'quip_break'){
      st.innerHTML = `<div class="intro" style="--c:${GAMES.quip.color}">${ic('star', 'bigicon')}<h1>Round ${S.quip.next}</h1><p class="sub big">DOUBLE POINTS, but answers can only be 3 WORDS. ✂️</p></div>`;
      return;
    }
    if(ph === 'quip_fw'){
      st.innerHTML = `${head('FINAL ROUND: everyone answers', '')}${S.quip.acro ? `<div class="acro">${[...S.quip.acro].map((c, k) => `<span style="animation-delay:${k * .2}s">${c}</span>`).join('')}</div><p class="sub">ACRONYM ROUND: what does it stand for?</p>` : `<div class="qcard pop">${esc(S.quip.final)}</div>`}${timerHtml()}<div id="who"></div>`;
      update(st); return;
    }
    if(ph === 'quip_fv' || ph === 'quip_fr'){
      const q = S.quip, r = ph === 'quip_fr', max = r ? Math.max(1, ...Object.values(q.tally || {}), 1) : 1;
      st.innerHTML = `${head('FINAL ROUND', '')}<div class="qcard small">${esc(q.final)}</div>
        <div class="agrid">${q.answers.map(a => { const pid = r ? q.authors[a.i] : null, p = pid && P(pid), n = r ? (q.tally[pid] || 0) : 0, win = r && q.winners.includes(pid);
          return `<div class="acard ${win ? 'win' : ''}" style="${p ? `--c:${p.color}` : ''};animation-delay:${a.i * .08}s"><span class="anum">${a.i + 1}</span><p>${esc(a.text)}</p>${r ? `<div class="aby">${av(p)}<b>${esc(p ? p.name : '')}</b>${n ? `<span class="votes">+${n * 100}</span>` : ''}</div>` : ''}</div>`; }).join('')}</div>
        ${r ? '' : timerHtml() + '<p class="sub">Vote for your favourite on your phone (not your own!)</p>'}`;
      if(r){ setTimeout(() => { confetti(st, 60); }, 1100); }
      return;
    }
    if(ph.startsWith('imp_')){
      const i = S.imp;
      const modeTxt = KIND.imp[i.mode] || '';
      if(ph === 'imp_show'){
        st.innerHTML = `${head('Look at your phone, secretly!', '')}<div class="catcard pop"><small>Category</small><b>${esc(i.cat)}</b></div>${modeTxt ? `<div class="twist">${modeTxt}</div>` : ''}<p class="sub">Hold the card on your phone to see your word. Don't let anyone peek!</p>${timerHtml()}`;
        return;
      }
      if(ph === 'imp_talk'){
        st.innerHTML = `${head(i.mode === 'silent' ? '🤐 Act it out!' : 'Clue time!', `<p class="sub">${i.mode === 'silent' ? 'Go around in this order. ACT OUT a clue about the secret word. No words, no sounds!' : 'Go around in this order. Say ONE word about the secret word. Not too obvious… the imposter is listening!'}</p>`)}
          <div class="catcard small"><small>Category</small><b>${esc(i.cat)}</b></div>
          <div class="order">${i.order.map((pid, k) => { const p = P(pid); return p ? `<div class="ord" style="--c:${p.color};animation-delay:${k * .12}s"><span class="on">${k + 1}</span>${av(p)}<b>${esc(p.name)}</b></div>` : ''; }).join('')}</div>${timerHtml()}`;
        return;
      }
      const clueWall = (anim) => `<div class="cluewall">${i.order.map((pid, k) => { const p = P(pid); return p ? `<div class="ccard sticker ${anim ? 'flip' : ''}" style="--c:${p.color};animation-delay:${anim ? 1 + k * 1.6 : 0}s">${av(p)}<small>${esc(p.name)}</small><b>${esc((i.clues || {})[pid] || '…')}</b></div>` : ''; }).join('')}</div>`;
      if(ph === 'imp_write'){
        st.innerHTML = `${head('✍️ Write ONE word clue', `<p class="sub">Type a one-word clue about the secret word on your phone. The imposter has to bluff!</p>`)}<div class="catcard small"><small>Category</small><b>${esc(i.cat)}</b></div>${timerHtml()}<div id="who"></div>`;
        update(st); return;
      }
      if(ph === 'imp_clues'){
        st.innerHTML = `${head('The clues are in…', `<p class="sub">Which one doesn't fit? Talk it out!</p>`)}<div class="catcard small"><small>Category</small><b>${esc(i.cat)}</b></div>${clueWall(true)}${timerHtml()}`;
        i.order.forEach((_, k) => later(1000 + k * 1600, () => Snd.play('pop' + Math.min(4, k), { once:0 })));
        return;
      }
      if(ph === 'imp_vote'){
        st.innerHTML = `${head('Who is the imposter?', `<p class="sub">Vote on your phone. Argue out loud! ${i.n_imps > 1 ? '(There are 2!)' : ''}</p>`)}${i.clues ? clueWall(false) : ''}${timerHtml()}<div id="who"></div>`;
        update(st); return;
      }
      if(ph === 'imp_r'){
        const r = i.res, caught = r.caught.length > 0;
        const sus = S.players.filter(p => !p.late), votes = Object.entries(r.votes);
        const tV = .9 + votes.length * .4, tA = tV + .6, tR = tA + 1.6;
        st.innerHTML = `${head('', '')}<h2 class="shout ivhead">The votes are in…</h2><div class="suspects">${sus.map(p => `<div class="sus sticker ${r.accused.includes(p.pid) ? 'acc' : ''}" data-s="${p.pid}" style="--c:${p.color}">${av(p, 'huge')}<b>${esc(p.name)}</b><div class="vchips"></div>
            ${r.accused.includes(p.pid) ? `<div class="istamp ${i.imps.includes(p.pid) ? 'yes' : 'no'}" style="animation-delay:${tA + .3}s">${i.imps.includes(p.pid) ? (i.mode === 'undercover' ? 'UNDERCOVER!' : 'IMPOSTER!') : 'INNOCENT'}</div>` : ''}</div>`).join('')}</div>
          <div class="impreveal" style="animation-delay:${tR}s"><small>The ${i.imps.length > 1 ? 'imposters were' : i.mode === 'undercover' ? 'undercover player was' : 'imposter was'}…</small>
            <div class="imps">${i.imps.map(pid => `<div>${av(P(pid), 'huge')}<b>${esc((P(pid) || {}).name)}</b></div>`).join('')}</div>
            <div class="verdict ${caught ? 'good' : 'bad'}">${caught ? (i.imps.length > 1 && r.caught.length < i.imps.length ? 'ONE CAUGHT!' : 'CAUGHT!') : 'ESCAPED! +300'}</div>
            <p class="sub">Secret word: <b>${esc(i.word)}</b>${i.alt ? ` · undercover word: <b>${esc(i.alt)}</b>` : ''}</p></div>`;
        votes.forEach(([v, t], k) => later(900 + k * 450, () => { const host = st.querySelector(`.sus[data-s="${t}"] .vchips`), vp = P(v); if(host && vp){ host.insertAdjacentHTML('beforeend', av(vp, 'tiny')); Snd.play('pop' + Math.min(4, k), { once:0 }); } }));
        later(tA * 1000, () => { st.querySelectorAll('.sus').forEach(x => x.classList.add(x.classList.contains('acc') ? 'spot' : 'dim')); });
        later((tA + 1.2) * 1000, () => { if(caught) confetti(st, 40); });
        return;
      }
      if(ph === 'imp_guess' || ph === 'imp_gr'){
        const gr = ph === 'imp_gr', who = P((i.guess || {}).pid || (i.res.caught || [])[0]);
        st.innerHTML = `${head(gr ? '' : `${esc(who ? who.name : 'The imposter')} gets ONE guess to steal 200 points…`, '')}
          <div class="opts">${i.options.map(w => `<span class="opt ${gr && w === i.word ? 'right' : ''} ${gr && i.guess && w === i.guess.word && w !== i.word ? 'wrong' : ''}">${esc(w)}</span>`).join('')}</div>
          ${gr ? `<div class="verdict ${i.guess_ok ? 'bad' : 'good'}">${!i.guess ? 'No guess! The crew wins.' : i.guess_ok ? `${esc(who.name)} guessed it! +200` : `Wrong! It was ${esc(i.word)}`}</div>` : timerHtml()}`;
        return;
      }
    }
    if(ph.startsWith('wave_')){
      const w = S.wave, ps = P(w.psychic), labels = `<div class="dlabels"><span>⬅ ${esc(w.left)}</span><span>${esc(w.right)} ➡</span></div>`;
      const who = ps ? `<div class="psy" style="--c:${ps.color}">${av(ps)}<b>${esc(ps.name)}</b><span>is the Psychic 🔮</span></div>` : '';
      if(ph === 'wave_clue'){
        st.innerHTML = `${head('')}${kindBanner('wave', w.kind)}${who}<div class="dialwrap pop">${Dial.svg({ cover:'closed', id:'tv', kind:w.kind })}${labels}</div><p class="sub">${esc(ps ? ps.name : '')} is thinking of a clue…</p>${timerHtml()}`;
        return;
      }
      if(ph === 'wave_guess'){
        const lv = w.kind === 'live' ? S.players.filter(p => p.pid !== w.psychic && !p.late).map(p => ({ v:50, color:p.color, label:face(p), cls:'nd lv lv-' + p.pid })) : [];
        st.innerHTML = `${head('')}${kindBanner('wave', w.kind)}<div class="wgrid"><div class="dialwrap">${Dial.svg({ cover:'closed', id:'tv', kind:w.kind, needles:lv })}${labels}</div>
          <div class="wside">${who}<div class="clue">${[...w.clue].map((c, i) => `<span style="animation-delay:${.3 + i * .05}s">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('')}</div>
          <p class="sub">${w.kind === 'live' ? 'Drag your needle. Everyone can see it! Argue it out!' : 'Spin the dial on your phone!'}</p>${timerHtml()}</div></div><div id="who"></div>`;
        update(st); return;
      }
      if(ph === 'wave_r'){
        const ids = Object.keys(w.guesses);
        const needles = ids.map((pid, k) => { const p = P(pid); return p ? { v:w.guesses[pid], color:p.color, label:face(p), cls:'nd n' + k } : null; }).filter(Boolean);
        const rows = ids.map(pid => P(pid)).filter(Boolean).sort((a, b) => (w.pts[b.pid] || 0) - (w.pts[a.pid] || 0));
        st.innerHTML = `${head('')}${kindBanner('wave', w.kind)}<div class="wgrid"><div class="dialwrap">${Dial.svg({ cover:'closed', target:w.target, id:'tv', needles, kind:w.kind })}${labels}</div>
          <div class="wside"><div class="clue small">${esc(w.clue)}</div><div class="wpts">${rows.map(p => `<div class="wrow" data-pid="${p.pid}" style="--c:${p.color}">${av(p, '', w.pts[p.pid] ? 'happy' : 'sad')}<b>${esc(p.name)}</b><span class="${w.pts[p.pid] >= 200 && (w.kind !== 'double' || w.pts[p.pid] === 400) ? 'bull' : ''}">${w.pts[p.pid] ? '+' + w.pts[p.pid] : 'miss'}</span></div>`).join('')}
          ${ps ? `<div class="wrow psyrow" style="--c:${ps.color}">${av(ps)}<b>${esc(ps.name)} 🔮</b><span>+${w.ppts}</span></div>` : ''}</div></div></div>`;
        const dw = st.querySelector('.dialwrap'); dw.insertAdjacentHTML('afterbegin', '<div class="fxlayer"></div><div class="cdown" id="cdown"></div>');
        ['3', '2', '1'].forEach((n, i) => later(250 + i * 600, () => { const c = $('#cdown'); if(c){ c.textContent = n; c.classList.remove('go'); void c.offsetWidth; c.classList.add('go'); } }));
        later(2050, () => { const c = st.querySelector('.cover'); c && c.classList.add('open'); const d = $('#cdown'); if(d) d.textContent = ''; });
        ids.forEach((pid, k) => later(3300 + k * 700, () => {
          const n = st.querySelector('.n' + k); n && n.classList.add('in');
          const r = st.querySelector(`.wrow[data-pid="${pid}"]`); r && r.classList.add('in');
          if((w.pts[pid] || 0) >= 200 && (w.kind !== 'double' || w.pts[pid] >= 400)) later(900, () => burst(st.querySelector('.fxlayer'), Dial.tip(w.guesses[pid]), P(pid)));
        }));
        later(3300 + ids.length * 700, () => { const r = st.querySelector('.psyrow'); r && r.classList.add('in');
          if(Object.values(w.pts).some(x => x === 200))confetti(st, 50); });
        return;
      }
    }
    if(ph.startsWith('hot_')){
      const h = S.hot, tp = P(h.target);
      const banner = h.kind === 'guess' && tp ? `<div class="twist">🎯 GUESS SOMEONE: where will ${esc(tp.name)} put their needle?</div>` : kindBanner('hot', h.kind);
      if(ph === 'hot_q'){
        const lv = S.players.filter(p => !p.late).map(p => ({ v:50, color:p.color, label:face(p), cls:'nd lv lv-' + p.pid }));
        st.innerHTML = `${head('')}${banner}<div class="qcard hot pop">“${esc(h.take)}”</div>
          <div class="dialwrap hotdial">${Dial.svg({ id:'tv', needles:h.kind === 'live' ? lv : [] })}${HOTL}</div>${timerHtml()}<div id="who"></div>`;
        update(st); return;
      }
      if(ph === 'hot_r'){
        const r = h.res, ids = Object.keys(h.ops);
        const needles = ids.map((pid, k) => { const p = P(pid); return p ? { v:h.ops[pid], color:p.color, label:face(p), cls:'nd n' + k + (pid === h.target ? ' tgt' : '') } : null; }).filter(Boolean);
        needles.push({ v:h.kind === 'guess' ? r.aim : r.avg, color:'#ffd23a', label:h.kind === 'guess' ? '🎯' : '👥', cls:'nd avgn' });
        const rows = Object.keys(r.pts).map(pid => P(pid)).filter(Boolean).sort((a, b) => (r.pts[b.pid] || 0) - (r.pts[a.pid] || 0));
        const sp = P(r.spicy), m1 = r.mates && P(r.mates[0]), m2 = r.mates && P(r.mates[1]);
        st.innerHTML = `${head('')}<div class="qcard hot small">“${esc(h.take)}”</div><div class="wgrid"><div class="dialwrap">${Dial.svg({ id:'tv', needles })}${HOTL}</div>
          <div class="wside"><div class="avgtag">${h.kind === 'guess' && tp ? `${esc(tp.name)}'s needle` : 'Room average'}: <b>${Math.round(h.kind === 'guess' ? r.aim : r.avg)}%</b> agree</div>
          <div class="callouts">
            ${r.divided ? '<div class="call div">⚔️ THIS FAMILY IS DIVIDED</div>' : ''}
            ${sp ? `<div class="call spicy" style="--c:${sp.color}">🌶️ Spiciest take: ${av(sp)} <b>${esc(sp.name)}</b> <small>+50</small></div>` : ''}
            ${m1 && m2 ? `<div class="call mates">🤝 Soulmates: ${av(m1)} <b>${esc(m1.name)}</b> &amp; ${av(m2)} <b>${esc(m2.name)}</b></div>` : ''}
          </div>
          <div class="wpts">${rows.map(p => `<div class="wrow" data-pid="${p.pid}" style="--c:${p.color}">${av(p, '', r.pts[p.pid] ? 'happy' : 'sad')}<b>${esc(p.name)}</b><span class="${r.pts[p.pid] >= 200 ? 'bull' : ''}">${r.pts[p.pid] ? '+' + r.pts[p.pid] : 'miss'}</span></div>`).join('')}</div></div></div>`;
        ids.forEach((pid, k) => later(900 + k * 450, () => { const n = st.querySelector('.n' + k); n && n.classList.add('in'); }));
        const tAvg = 900 + ids.length * 450 + 500;
        later(tAvg, () => { const n = st.querySelector('.avgn'); n && n.classList.add('in'); const a = st.querySelector('.avgtag'); a && a.classList.add('in'); });
        st.querySelectorAll('.call').forEach((c, k) => later(tAvg + 1400 + k * 700, () => c.classList.add('in')));
        later(tAvg + 1600, () => st.querySelectorAll('.wrow').forEach((w, k) => setTimeout(() => w.classList.add('in'), k * 120)));
        later(tAvg + 1800, () => { if(r.divided || Object.values(r.pts).some(x => x >= 200)) confetti(st, 40); });
        return;
      }
    }
    if(ph.startsWith('fib_')){
      const f = S.fib, fact = (t, fill) => esc(f.fact).replace('____', `<span class="blank">${fill ? esc(fill) : '&nbsp;'}</span>`);
      const dbl = kindBanner('fib', f.kind);
      if(ph === 'fib_w'){
        const ab = P(f.about); st.innerHTML = `${head('')}${ab ? `<div class="about4" style="--c:${ab.color}">${av(ab, '', 'shock')}<b>This one's about ${esc(ab.name)}!</b></div>` : dbl}<div class="qcard fact pop">${fact()}</div><p class="sub">${ab ? `${esc(ab.name)} told Monty the truth. Make up a better lie!` : 'Write a believable LIE on your phone. Fool everyone!'}</p>${timerHtml()}<div id="who"></div>`;
        update(st); return;
      }
      if(ph === 'fib_v'){
        st.innerHTML = `${head('')}${dbl}<div class="qcard fact small">${fact()}</div><h2 class="find">Find the TRUTH 🔍</h2>
          <div class="fopts">${f.opts.map((o, k) => `<div class="fopt" style="animation-delay:${k * .12}s">${esc(o.text)}</div>`).join('')}</div>${timerHtml()}<div id="who"></div>`;
        update(st); return;
      }
      if(ph === 'fib_r'){
        st.innerHTML = `${head('')}<div class="qcard fact small" id="ffact">${fact()}</div><div class="fstage" id="fstage"></div>`;
        const stage = st.querySelector('#fstage');
        f.reveal.forEach((i, k) => later(600 + k * 3200, () => {
          const o = f.opts.find(x => x.i === i), last = k === f.reveal.length - 1;
          stage.innerHTML = `<div class="fbig ${o.truth ? 'truth' : ''}"><p>${esc(o.text)}</p>
            <div class="fpick">${o.pickers.map((pid, j) => `<span style="animation-delay:${.4 + j * .15}s">${av(P(pid))}</span>`).join('') || '<em>Nobody picked this…</em>'}</div>
            ${o.likes && !o.truth ? `<div class="likes">${'❤️'.repeat(Math.min(o.likes, 8))}<b>+${50 * o.likes} in likes</b></div>` : ''}<div class="stamp" style="animation-delay:${o.truth ? 1.6 : 1.3}s">${o.truth ? `THE TRUTH ✓ <small>+${(f.kind === 'stakes' ? 400 : 200) * f.mult} each</small>` : `LIE! by ${o.authors.map(a => esc((P(a) || {}).name)).join(' & ')} <small>+${100 * f.mult * o.pickers.length}${f.kind === 'stakes' ? ' · fooled −200' : ''}</small>`}</div></div>`;
          
          later(o.truth ? 1600 : 1300, () => { if(o.truth){ confetti(st, 40); const b = st.querySelector('#ffact .blank'); if(b){ b.textContent = f.truth; b.classList.add('filled'); } } });
        }));
        return;
      }
    }
    if(ph === 'scores'){
      const rows = [...S.players].sort((a, b) => b.score - a.score), before = [...S.players].sort((a, b) => (b.score - b.last) - (a.score - a.last)).map(p => p.pid), wn = (S.winners || []).map(P).filter(Boolean), many = rows.length > 8;
      st.innerHTML = `<div class="scores s3 ${many ? 'many' : ''}"><div class="swin3">${wn.length ? `<small>${g ? g.name.toUpperCase() : ''} CHAMPION${wn.length > 1 ? 'S' : ''}</small><div class="wfaces">${wn.slice(0, 3).map(p => av(p, 'mega', 'happy')).join('')}</div><b class="${wn.length === 1 ? 'one' : ''}">${wn.length === 1 ? esc(wn[0].name) : wn.slice(0, 4).map(p => `<em>${esc(p.name)}</em>`).join('') + (wn.length > 4 ? `<em>and ${wn.length - 4} more</em>` : '')}</b><span>+${wn[0].last} this game</span>` : '<b>No points this time!</b>'}</div>
        <div class="board sticker"><h3>TONIGHT'S STANDINGS</h3><div class="sboard" style="--n:${rows.length}">${rows.map((p, k) => { const o = before.indexOf(p.pid), up = o - k; return `<div class="srow" data-who="${p.pid}" style="--c:${p.color};--from:${o};--to:${k}"><span class="rk">${k + 1}</span>${av(p, '', k ? 'ok' : 'happy')}<b>${esc(p.name)}</b><span class="wins">${p.wins ? ic('trophy') + p.wins : ''}</span><em>${up > 0 ? `<i class="mv up">▲${up}</i>` : up < 0 ? `<i class="mv dn">▼${-up}</i>` : ''}</em><span class="pts" data-a="${p.score - p.last}" data-b="${p.score}">${p.score - p.last}</span></div>`; }).join('')}</div></div>
        ${S.vote ? G7.nextUp() : ''}<div class="snext">${S.vote ? 'Next game in' : 'Back to the menu in'} ${timerHtml()}</div></div>`; G7.votes();
      later(700, () => { FX.speed('rgba(255,255,255,.35)', innerWidth * .3, innerHeight * .45); FX.at(st.querySelector('.wfaces'), 'burst', { n:46 }); });
      later(1700, () => { const b = st.querySelector('.sboard'); b && b.classList.add('go'); st.querySelectorAll('.pts').forEach(e => { const a = +e.dataset.a, z = +e.dataset.b, t0 = performance.now(), f = t => { if(!e.isConnected) return; const k = Math.min(1, (t - t0) / 1100); e.textContent = Math.round(a + (z - a) * (1 - Math.pow(1 - k, 3))); if(k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }); });
      if(wn.length) later(2600, () => FX.cannons(70));
      (S.levelups || []).forEach((l, i) => later(4200 + i * 2300, () => { const p = P(l.pid); if(p) Hype.say(`${esc(p.name)} reached LEVEL ${l.lv}! <em>${esc(l.title)}</em>`, p, 2200); }));
      return;
    }
    if(ph === 'podium'){
      const rows = [...S.players].sort((a, b) => b.score - a.score), has = !!window.Stage;
      const pod = [1, 0, 2].map(k => rows[k] ? `<div class="pod p${k + 1}" style="--c:${rows[k].color}">${has ? '' : av(rows[k], 'huge', 'happy')}<b>${esc(rows[k].name)}</b><span>${rows[k].score}</span>${has ? '' : `<div class="blk">${k + 1}</div>`}</div>` : '').join('');
      st.innerHTML = `<div class="podium ${has ? 'p3d' : ''}"><h1 class="shout">PARTY CHAMPION${rows[0] ? ': ' + esc(rows[0].name) : ''}</h1><div class="pgrid"><div class="pods">${pod}</div>
        <div class="awards">${(S.awards || []).slice(0, 5).map((a, i) => { const p = P(a.pid); return p ? `<div class="award sticker" style="--c:${p.color};animation-delay:${3.6 + i * .45}s">${av(p, '', 'happy')}<div><small>${a.title}</small><b>${esc(p.name)}</b><em>${a.n} ${unit(a.n, a.unit)}</em></div></div>` : ''; }).join('')}</div></div>
        <div class="rest">${rows.slice(3).map((p, k) => `<span>${av(p, '', 'ok')}${k + 4}. ${esc(p.name)} · ${p.score}</span>`).join('')}</div></div>`;
      later(3000, () => { FX.speed(); FX.cannons(110); window.Stage && Stage.punch(); });
      return;
    }
  }
  function reveal(pid, n, voters, sweep, side){
    const p = P(pid); if(!p) return '';
    return `<div class="by" style="--c:${p.color}">${av(p)}<b>${esc(p.name)}</b><span class="votes">${n} vote${n === 1 ? '' : 's'}</span></div>
      <div class="vchips">${voters.map(v => av(P(v), 'tiny')).join('')}</div>${sweep ? '<div class="sweep">CLEAN SWEEP!</div>' : ''}`;
  }
  /* the game menu: five to a page, newest and most recently updated first */
  let page = 0;
  function menuPage(d){
    const box = $('#cards71'); if(!box) return; const n = Math.ceil(ORDER.length / 5); page = (page + d + n) % n;
    box.className = 'cards71' + (d > 0 ? ' fr' : d < 0 ? ' fl' : ''); box.innerHTML = ORDER.slice(page * 5, page * 5 + 5).map((k, i) => { const x = GAMES[k], pl = (S.played || []).includes(k); return `<button class="gc71" data-g="${k}" style="--c:${x.color};--i:${i}"><div class="ga71">${ic(k)}${k === 'dm' ? '<em class="nw71">NEW</em>' : ''}${pl ? '<em class="pl71">Played</em>' : ''}</div><b>${x.name.replace(' 2.0', '')}</b><i>${x.v}</i><small>${x.blurb}</small></button>`; }).join('');
    $('#dots71').innerHTML = Array.from({ length:n }, (_, i) => `<button data-p="${i}" class="${i === page ? 'on' : ''}" aria-label="Page ${i + 1}">${i + 1}</button>`).join(''); $('#dots71').querySelectorAll('button').forEach(b => b.onclick = () => { b.blur(); if(+b.dataset.p !== page) menuPage(+b.dataset.p - page); });
    $('#pgl').onclick = e => { e.currentTarget.blur(); menuPage(-1); }; $('#pgr').onclick = e => { e.currentTarget.blur(); menuPage(1); };
    box.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { Snd.unlock(); Net.send({ t:'start', game:b.dataset.g }); });
  }
  /* names always fit: shrink the letters a little instead of cutting the name off */
  const FIT = '.gc71 > b, .podium h1, .pod > b, .swin3 b em, .prow b, .srow > b, .wrow > b, .sus > b, .ord > b, .pill > b, .ccard small, .win7 > b, .z7 > b, .hp7 b, .bn6 > b, .jd6 > b, .psy > b, .swin3 > b.one, .award b, .hi71 b, .imps b, .nc7 b, .cm > b';
  function fit71(){ document.querySelectorAll(FIT).forEach(e => { if(!e.clientWidth || e.dataset.fw === e.textContent + e.clientWidth) return; e.style.fontSize = ''; const z = parseFloat(getComputedStyle(e).fontSize); let k = 1; while(e.scrollWidth > e.clientWidth && k > .4){ k -= .05; e.style.fontSize = (z * k / innerWidth * 100).toFixed(3) + 'vw'; } e.dataset.fw = e.textContent + e.clientWidth; }); }
  let fq = 0; const refit = window.refit71 = () => { if(!fq) fq = requestAnimationFrame(() => { fq = 0; fit71(); }); };
  /* somebody new: their face gets the whole screen for a moment */
  let met = null, hq = [], hb = false;
  function hello(){ const now = S.players.filter(p => !p.bot && !p.gone).map(p => p.pid); if(!met){ met = new Set(now); return; } now.forEach(p => { if(!met.has(p)){ met.add(p); hq.push(p); } }); if(hq.length && !hb){ hb = true; setTimeout(nextHello, 1100); } }          /* their photo lands a moment after they do */
  function nextHello(){ const pid = hq.shift(), p = pid && P(pid), ok = S && /^(lobby|menu)$/.test(S.phase); if(!pid || !ok){ hb = false; hq = []; return; } if(!p || reel) return nextHello(); const e = document.createElement('div'); e.className = 'hi71'; e.style.setProperty('--c', p.color); e.innerHTML = `<div>${av(p, '', 'happy')}<b>${esc(p.name)}</b><span>is in!</span></div>`; document.body.append(e); refit(); FX.speed('rgba(255,255,255,.3)'); setTimeout(() => FX.at(e.querySelector('.av'), 'burst', { n:36, colors:[p.color, '#ffd23f', '#fffaf0'] }), 260); setTimeout(() => e.classList.add('go'), hq.length > 1 ? 900 : 1700); setTimeout(() => { e.remove(); nextHello(); }, hq.length > 1 ? 1200 : 2100); }
  // small live changes (who has voted) without rebuilding the screen
  function update(st){
    const ph = S.phase;
    if(ph === 'lobby' || ph === 'menu'){
      const pl = $('#plist'); if(!pl) return; hello();
      const h3 = $('.lright h3'); if(h3 && (ph === 'lobby' || !S.players.some(p => p.score))) h3.innerHTML = `Players <span>${S.players.length}/12</span>`;
      const hint = $('.lmid .hint'); if(hint) hint.textContent = (S.players.length < 3 ? 'Need at least 3 players to start.' : 'Pick a game, or let the phones vote!') + ' Click a player\'s name to remove them.';
      const rows = ph === 'menu' ? [...S.players].sort((a, b) => b.score - a.score) : S.players;
      const sig = JSON.stringify(rows.map(p => [p.pid, p.avatar, p.color, p.score, p.online, p.photo, p.lv, p.name]));
      if(pl.dataset.sig === sig) return; pl.dataset.sig = sig;
      const n = rows.length, best = rows[0] && rows[0].score; pl.className = 'plist cast71 c' + (n <= 2 ? 1 : n <= 6 ? 2 : 3) + (n > 9 ? ' r4' : '');
      pl.innerHTML = rows.map((p, k) => `<div data-who="${p.pid}" class="prow ${p.online ? '' : 'off'} ${ph === 'menu' && best && p.score === best ? 'lead' : ''}" style="--c:${p.color}"><div class="pp71">${av(p, '', 'happy')}${ph === 'menu' && best ? `<i class="rk71">${k + 1}</i>` : ''}</div><b>${esc(p.name)}</b><small>${ph === 'menu' && best ? `${p.score.toLocaleString('en-CA')} pts` : p.bot ? 'Bot' : p.online ? (p.lv ? `Level ${p.lv}` : 'Ready') : 'Offline'}</small></div>`).join('') || '<p class="hint">Scan the code to join!</p>'; fit71();
      
      return;
    }
    const liveSrc = ph === 'wave_guess' && S.wave.kind === 'live' ? S.wave.live : ph === 'hot_q' && S.hot.kind === 'live' ? S.hot.live : null;
    if(liveSrc){
      const merged = Object.assign({}, liveSrc);
      for(const [pid, v] of Object.entries(merged)){ const n = st.querySelector('.lv-' + pid); if(n){ n.style.setProperty('--rot', ((v - 50) * 1.8).toFixed(1) + 'deg'); n.classList.add('in'); n.classList.toggle('locked', (S.wave ? S.wave.guessed : S.hot.done).includes(pid)); } }
    }
    if(ph === 'intro' || ph === 'scores') return void G7.who(ph); if(ph === 'meme_m' || ph === 'meme_v') return void G6.who(ph);
    if(ph === 'hilo_q'){ document.querySelectorAll('.cm').forEach(e => e.classList.toggle('locked', S.hilo.done.includes(e.dataset.c))); return; }
    const who = $('#who'); if(!who) return;
    let done = [];
    const w3 = G7.who(ph) || G6.who(ph) || G4.who(ph) || G3.who(ph);
    if(w3) done = w3;
    else if(ph === 'vote') done = S.vote.voted;
    else if(ph === 'mlt_q') done = S.mlt.voted;
    else if(ph === 'quip_w' || ph === 'quip_fw') done = S.quip.done;
    else if(ph === 'quip_v') done = S.quip.voted.concat(S.quip.authors);
    else if(ph === 'imp_vote') done = S.imp.voted;
    else if(ph === 'imp_write') done = S.imp.wrote;
    else if(ph === 'wave_guess') done = S.wave.guessed;
    else if(ph === 'hot_q') done = S.hot.done;
    else if(ph === 'fib_w') done = S.fib.done;
    else if(ph === 'fib_v') done = S.fib.voted.concat(P(S.fib.about) ? [S.fib.about] : []);
    const sig = done.join();
    if(who.dataset.sig === sig) return;
    if(who.dataset.sig !== undefined && done.length > (who.dataset.sig ? who.dataset.sig.split(',').length : 0)) Snd.pop();
    who.dataset.sig = sig; who.innerHTML = pills(done);
  }
  function burst(layer, pos, p){ if(!layer) return; const r = layer.getBoundingClientRect(), x = r.left + r.width * parseFloat(pos.left) / 100, y = r.top + r.height * parseFloat(pos.top) / 100; FX.burst(x, y, { n:34, colors:[p.color, '#ffd23f', '#fffaf0', '#ff3b4e'] }); FX.text(x, y - innerHeight * .06, 'BULLSEYE!', { size:4.4 }); window.Stage && Stage.punch(); }
  function confetti(host, n){ n > 45 ? FX.cannons(n) : FX.rain(n * 1.5, .9); }
  function react(m){
    const p = P(m.pid), el = document.createElement('div'); el.className = 'rfly';
    const lft = Math.random() < .5;
    el.style[lft ? 'left' : 'right'] = (1 + Math.random() * (S && S.phase === 'cap_p' ? 45 : 12)) + '%';
    el.style.setProperty('--dx', ((Math.random() - .5) * 10).toFixed(1) + 'vw');
    el.innerHTML = `${Chars.sticker(m.e)}${p ? `<small style="background:${p.color}">${esc(p.name)}</small>` : ''}`;
    document.body.appendChild(el); setTimeout(() => el.remove(), 3600);          /* emojis are silent on purpose */
  }
  return { build, render, tick, react };
})();

/* ================================================================== hype: lead changes, hot streaks, comebacks */
const Hype = (() => {
  let ph = '', lead = null, base = {}, streak = {}, q = [], busy = false;
  function say(html, p, ms = 3000){ q.push([html, p, ms]); if(!busy) next(); }
  function next(){ const el = $('#lower'); if(!q.length || !el){ busy = false; return; } busy = true; const [h, p, ms] = q.shift(); el.innerHTML = `<div class="lt" style="--c:${p ? p.color : '#2459ff'}">${p ? av(p, '', 'happy') : ''}<b>${h}</b></div>`; el.className = ''; void el.offsetWidth; el.className = 'on'; setTimeout(() => { el.className = 'off'; setTimeout(next, 420); }, ms); }
  /* compare once a reveal is over, so the banner never spoils it */
  function check(){
    if(!S || S.phase === ph) return; const was = ph; ph = S.phase; if(['lobby', 'menu', 'scores', 'podium', 'vote'].includes(ph)){ q = []; const el = $('#lower'); if(el && el.className === 'on') el.className = 'off'; } if(['lobby', 'menu', 'intro'].includes(ph)){ if(ph !== 'menu') streak = {}; snap(); return; }
    if(!/_r$|_gr$/.test(was) || ph === 'scores' || ph === 'podium' || was === 'vote_r' || /_guess$/.test(ph) || was === 'quip_r') { if(/_q$|_w$|_guess$|_i$|_clue$|_show$|_d$/.test(ph) && !Object.keys(base).length) snap(); return; }
    const pl = S.players.filter(p => !p.late && !p.gone), gains = pl.map(p => [p, p.score - (base[p.pid] || 0)]), top = Math.max(0, ...gains.map(g => g[1])); let done = false;
    gains.forEach(([p, n]) => { streak[p.pid] = top > 0 && n === top ? (streak[p.pid] || 0) + 1 : 0; });
    const L = [...pl].sort((a, b) => b.score - a.score), l = L[0] && L[1] && L[0].score > L[1].score ? L[0] : null;
    if(l && lead && l.pid !== lead){ say(`${esc(l.name)} takes the lead!`, l); done = true; } if(l) lead = l.pid;
    const hot = gains.find(([p]) => streak[p.pid] >= 3); if(hot && !done) say(`${esc(hot[0].name)} is on fire! Best score ${streak[hot[0].pid]} rounds in a row`, hot[0]);
    else if(!done && L.length > 2 && L[0].score - L[1].score > 0 && L[0].score - L[1].score <= 40 && S.rounds && S.round === S.rounds) say(`Final round! Only ${L[0].score - L[1].score} points between ${esc(L[0].name)} and ${esc(L[1].name)}`);
    snap();
  }
  function snap(){ base = {}; S.players.forEach(p => base[p.pid] = p.score); }
  return { say, check };
})();

/* ================================================================== PHONE */
/* tell Monty a secret: saved on this phone, and only ever sent to the TV's host */
const Secret = (() => {
  const Q = { good:['I\'m weirdly good at', 'e.g. parallel parking'], bad:['I\'m hilariously bad at', 'e.g. whistling'], food:['The food I\'d fight for', 'e.g. garlic bread'], excuse:['My go-to excuse', 'e.g. my phone died'], scare:['I\'m secretly scared of', 'e.g. geese'], song:['The song I sing when I\'m alone', 'e.g. Jingle Bells'], lose:['I\'m always losing', 'e.g. my keys'], tease:['Everybody teases me about', 'e.g. my snoring'], job:['I\'d make a terrible', 'e.g. dentist'] }, K = Object.keys(Q);
  const buzz = n => { try{ navigator.vibrate && navigator.vibrate(n); }catch(e){} }; let at = null; const all = () => Me.get('facts') || {}, free = () => K.filter(k => !all()[k]);
  function card(){ const f = all(), n = Object.keys(f).filter(k => Q[k]).length; if(!at || !Q[at]) at = free()[Math.random() * free().length | 0] || K[0];
    return `<section class="scard4" id="scard"><div class="sc0">${window.MontyFace || ''}<div><b>Tell Monty a secret</b><small>${n ? `He knows ${n} thing${n > 1 ? 's' : ''} about you. Be afraid.` : 'He might bring it up on the TV later.'}</small></div></div>
      <label for="sq">${Q[at][0]}…</label><form id="sform"><input id="sq" maxlength="40" autocomplete="off" enterkeyhint="send" placeholder="${Q[at][1]}" value="${esc(f[at] || '')}"><button class="btn">Tell</button></form><div class="sc2"><button class="linkbtn" id="snext">Different question</button>${f[at] ? '<button class="linkbtn" id="sdel">Take it back</button>' : ''}</div></section>`; }
  function redraw(){ const e = $('#scard'); if(e){ e.outerHTML = card(); wire(); } }
  function set(k, v){ const f = Object.assign({}, all()); if(v) f[k] = v; else delete f[k]; Me.set('facts', f); Net.send({ t:'fact', k, text:v || '' }); }
  function wire(){ const f = $('#sform'); if(!f) return; f.onsubmit = e => { e.preventDefault(); const v = $('#sq').value.trim(); if(!v) return toast('Type something first'); set(at, v); $('#sq').blur(); FX.at(f, 'burst', { n:14, power:.6, r:9 }); buzz(15); toast(['Monty is writing that down…', 'Oh, he LOVED that one', 'You\'ll regret this', 'Monty is giggling'][Math.random() * 4 | 0]); at = free()[0] ? free()[Math.random() * free().length | 0] : K[(K.indexOf(at) + 1) % K.length]; redraw(); };
    $('#snext').onclick = () => { const l = free().filter(k => k !== at); at = l.length ? l[Math.random() * l.length | 0] : K[(K.indexOf(at) + 1) % K.length]; redraw(); }; const d = $('#sdel'); if(d) d.onclick = () => { set(at, ''); redraw(); }; }
  return { card, wire, resend(){ Object.entries(all()).forEach(([k, v]) => Q[k] && Net.send({ t:'fact', k, text:v })); } };
})();
const Phone = (() => {
  let shown = '', draft = {}, mem = {}, memKey = '', gone = null, hdr = { score:null, rank:0 }, resT = 0, resKey = '', xpKey = '', sent = false;
  const standings = () => [...S.players].filter(p => !p.gone).sort((a, b) => b.score - a.score), rankOf = pid => 1 + standings().filter(q => q.score > P(pid).score).length, ord = n => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
  /* how long the TV reveal takes, so phones never spoil it */
  function revealMs(){
    const ph = S.phase, n = o => Object.keys(o || {}).length;
    return ({ wave_r:() => 3600 + n(S.wave.guesses) * 700, hot_r:() => 2800 + n(S.hot.ops) * 450, scale_r:() => 4200 + n(S.scale.guesses) * 200, geo_r:() => 4200 + n(S.geo.guesses) * 200, price_r:() => 3000 + n(S.price.guesses) * 260, hilo_r:() => 2100, lm_r:() => 1200, an_r:() => 1500 + Object.keys(S.an.res.votes).length * 330, pl_r:() => 2300 + S.pl.res.order.length * 1700, so_r:() => 900, ms_br:() => 1500, ms_fr:() => 1700, rush_r:() => 700 + n(S.rush.res.vals) * 330, sketch_r:() => 1700 + (S.sketch.reveal.length - 1) * 2800,
      fib_r:() => 2300 + (S.fib.reveal.length - 1) * 3200, mlt_r:() => 3000, quip_r:() => 1200, quip_fr:() => 1400, imp_r:() => 4200 + n(S.imp.res.votes) * 400, imp_gr:() => 600 }[ph] || (() => G7.reveal(ph) || G6.reveal(ph)))();
  }
  function ring(prof, size = 46){ const k = prof ? prof.into / prof.need : 0, c = 2 * Math.PI * 19; return `<svg class="lvr" viewBox="0 0 44 44" style="width:${size}px;height:${size}px"><circle cx="22" cy="22" r="19"/><circle cx="22" cy="22" r="19" class="on" style="stroke-dasharray:${c};stroke-dashoffset:${c * (1 - k)}"/><text x="22" y="27.5">${prof ? prof.lv : 1}</text></svg>`; }
  function joinScreen(root){
    if(shown === 'join' + gone) return; shown = 'join' + gone; document.body.style.setProperty('--bg', '#2f5bff'); Pat.phone('lobby', '#2f5bff'); const nm = Me.get('name') || '', ph = Me.get('photo');
    if(gone !== null){ root.innerHTML = `<div class="bgfx">${shapes(8)}</div><div class="pwrap center"><div class="bye">${Chars.svg(2, '#ffd23f', 'sad')}</div><h1 class="logo small">You've left the party</h1><p>${gone ? 'The host blocked this phone from the room.' : 'The host removed you from the room.'}</p>${gone ? '' : '<button class="btn big" id="again">Ask to join again</button>'}</div>`; const a = $('#again'); if(a) a.onclick = () => { gone = null; render(); }; return; }
    root.innerHTML = `<div class="bgfx">${shapes(8)}</div><div class="pwrap center"><h1 class="wordmark">SCODE<b>PARTY</b></h1><div class="roomtag">ROOM <b>${esc(code || '')}</b></div>
      <form id="jf" class="stack jcard">${nm ? `<div class="wb">${ph ? `<span class="av xl"><img src="${ph}" alt=""></span>` : `<span class="av xl chr" style="--c:#ffd23f">${Chars.svg(6, '#ffd23f', 'happy')}</span>`}<p>Welcome back!</p></div>` : `<div class="wb"><span class="av xl chr" style="--c:#ffd23f">${Chars.svg(6, '#ffd23f', 'happy')}</span><p>What should we call you?</p></div>`}<input id="jn" maxlength="14" placeholder="Your name" autocomplete="off" enterkeyhint="go" value="${esc(nm)}"><button class="btn big">Join the party</button></form><small class="pow">Made and powered by SCODE</small></div>`;
    $('#jf').onsubmit = e => { e.preventDefault(); const n = $('#jn').value.trim(); if(!n) return toast('Type your name first'); Me.set('name', n); $('#jn').blur(); Net.send({ t:'join', code, name:n, dev:Me.get('dev') }); };
  }
  function joined(){                                              // back again: bring the saved photo and look along
    gone = null; if(sent) return; sent = true; const ph = Me.get('photo'); setTimeout(() => { const p = S && P(me); if(!p) return; if(ph && !p.photo) Net.send({ t:'photo', data:ph }); if(Me.get('avatar') || Me.get('color')) Net.send({ t:'profile', avatar:Me.get('avatar'), color:Me.get('color') }); Secret.resend(); }, 500);
    try{ const w = () => navigator.wakeLock && !document.hidden && navigator.wakeLock.request('screen').catch(() => {}); w(); document.addEventListener('visibilitychange', w); }catch(e){}
  }
  function kicked(block){ gone = !!block; sent = false; shown = ''; render(); }
  function shell(root, p){
    if($('#pb') && root.dataset.me === me) return; root.dataset.me = me;
    root.innerHTML = `<div class="bgfx">${shapes(7)}</div><header class="ptop"><span id="hav"></span><div class="hn"><b id="hname"></b><small id="hrank"></small></div><div class="hs"><b id="hscore">0</b><small>POINTS</small></div></header><div class="tbar" id="tbar"><i></i></div><main class="pbody" id="pb"></main><div class="netc" id="netc" role="status"></div><footer class="rbar" id="rbar"></footer><div id="ppause" hidden><b>PAUSED</b><span>Back in a moment…</span></div>`;
    $('#rbar').innerHTML = (S.reactions || []).map(e => `<button data-r="${e}" aria-label="React">${Chars.sticker(e)}</button>`).join('');
    $('#rbar').querySelectorAll('[data-r]').forEach(b => b.onclick = () => { Net.send({ t:'react', e:b.dataset.r }); b.classList.remove('fly'); void b.offsetWidth; b.classList.add('fly'); buzz(12); });
  }
  function header(p, hold){
    const h = $('#hav'), sig = p.photo + p.avatar + p.color + p.online; if(h.dataset.s !== sig){ h.dataset.s = sig; h.innerHTML = av(p); } $('#hname').textContent = p.name;
    if(hold && hdr.score !== null) return; const a = hdr.score === null ? p.score : hdr.score, z = p.score, e = $('#hscore'), r = rankOf(me); hdr.score = z; hdr.rank = r; $('#hrank').textContent = ['lobby'].includes(S.phase) && !z ? (S.you && S.you.prof ? `Level ${S.you.prof.lv} · ${S.you.prof.title}` : 'Ready to play') : S.players.every(q => !q.score) ? 'Good luck!' : `${ord(r)} place`;
    if(a === z){ e.textContent = z; return; } const t0 = performance.now(), f = t => { const k = Math.min(1, (t - t0) / 800); e.textContent = Math.round(a + (z - a) * (1 - Math.pow(1 - k, 3))); if(k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump');
  }
  /* your own result, the moment the TV has shown it */
  function result(pb, p){
    const key = S.phase + S.round + 'e' + (S.ep || 0) + (S.quip ? S.quip.idx : '') + (S.sketch ? S.sketch.art : ''); if(resKey === key) return; resKey = key; clearTimeout(resT); const was = S.players.some(q => q.score - (q.pid === me ? (S.you.rp || 0) : 0) > 0) && hdr.score ? hdr.rank : 0, n = (S.you || {}).rp || 0;
    pb.innerHTML = `<div class="suspense"><span class="av mega ${p.photo ? 'hasph' : 'chr'}" style="--c:${p.color}">${av(p, 'raw', 'shock').replace(/^<span[^>]*>|<\/span>$/g, '')}</span><b>Eyes on the TV</b><i></i></div>`;
    resT = setTimeout(() => { if(!S || !/_r$|_fr$|_br$/.test(S.phase)) return; const q = P(me), r = rankOf(me), d = was ? was - r : 0, big = n >= 200, line = n >= 400 ? 'UNREAL!' : n >= 200 ? 'NAILED IT!' : n >= 100 ? 'Nice one!' : n > 0 ? 'On the board' : n < 0 ? 'Ouch!' : ['Not this time', 'Shake it off', 'Next one\'s yours'][S.round % 3];
      pb.innerHTML = `<div class="rescard ${n > 0 ? 'good' : 'zip'} ${big ? 'big' : ''}">${av(q, 'mega', n > 0 ? 'happy' : 'sad')}<h2>${line}</h2><div class="rpts">${n > 0 ? '+' : ''}${n}</div><p>${ord(r)} place ${d > 0 ? `<em class="up">▲ up ${d}</em>` : d < 0 ? `<em class="dn">▼ down ${-d}</em>` : ''}</p></div>`; header(q); if(n > 0){ FX.burst(innerWidth / 2, innerHeight * .42, { n:big ? 46 : 18 }); if(big) FX.speed('rgba(255,255,255,.35)'); buzz(big ? [30, 40, 60] : 25); } }, revealMs());
  }
  function render(){
    const root = $('#app');
    if(!me || !S || !P(me)) return joinScreen(root);
    const p = P(me), y = S.you || {}, ph = S.phase, isRes = /_r$|_fr$|_br$/.test(ph) && ph !== 'vote_r' && !(ph === 'an_r' && !S.an.res.over); shell(root, p);
    $('#ppause').hidden = !S.paused; document.body.style.setProperty('--bg', bgFor()); document.body.dataset.ph = ph; Pat.phone(['lobby', 'menu', 'vote', 'vote_r'].includes(ph) ? 'lobby' : ['scores', 'podium'].includes(ph) ? 'gold' : S.game, bgFor()); document.body.dataset.game = ['lobby', 'menu', 'vote', 'vote_r', 'scores', 'podium'].includes(ph) ? '' : S.game || ''; header(p, isRes && !p.late);
    const mk = ph + S.round + 'e' + (S.ep || 0) + (S.wave ? S.wave.round : '') + (S.sketch ? S.sketch.art : ''); if(mk !== memKey){ memKey = mk; const keep = { sk:mem.sk, skFor:mem.skFor, skc:mem.skc, skw:mem.skw }; mem = keep; draft = ph === 'quip_w' && draft._q ? draft : { _q:ph === 'quip_w' }; Phone._dv = Phone._gv = null; $('#tbar')._tot = 0; window.scrollTo(0, 0); }
    const pb = $('#pb'), y2 = Object.assign({}, y, { gvote:ph === 'scores' ? 0 : y.gvote, lines:0, prof:ph === 'lobby' || ph === 'menu' ? y.prof : 0, rp:0, xp:0 }), key = mk + '|' + (S.quip ? S.quip.idx : '') + (ph === 'imp_talk' ? S.imp.talked.includes(me) : '') + '|' + JSON.stringify(y2) + '|' + (ph === 'lobby' || ph === 'menu' ? p.photo + JSON.stringify(S.players.map(q => [q.avatar, q.color, q.name])) + S.phase : '');
    if(isRes && !p.late) return result(pb, p); clearTimeout(resT); resKey = '';
    if(key === shown) return;
    const act = document.activeElement, typing = act && /TEXTAREA|INPUT/.test(act.tagName) && act.type !== 'file' && act.value; if(typing && (ph === 'lobby' || ph === 'menu') && ph === shown.split(/\d|null|undefined/)[0]) return;     // never wipe a name while they're typing it
    const fresh = shown.split('|')[0] !== mk; shown = key; if(fresh){ pb.classList.remove('in'); void pb.offsetWidth; pb.classList.add('in'); }
    if(p.late && !['lobby', 'menu', 'scores', 'podium', 'intro'].includes(ph)){ pb.innerHTML = look('You joined mid-game', 'You\'ll play from the next game. Watch the TV!'); return; }
    if(G7.phone(pb, { look, tap, mem, redo:() => { shown = ''; render(); } })) return;
    if(G6.phone(pb, { look, tap, mem, redo:() => { shown = ''; render(); } })) return;
    if(G4.phone(pb, { look, tap, mem, redo:() => { shown = ''; render(); } })) return;
    if(G5.phone(pb, { look, tap, mem, redo:() => { shown = ''; render(); } })) return;
    if(G3.phone(pb, { look, tap, mem, redo:() => { shown = ''; render(); } })) return;

    if(ph === 'lobby' || ph === 'menu'){
      const taken = new Set(S.players.filter(q => q.pid !== me).map(q => q.avatar)), takenC = new Set(S.players.filter(q => q.pid !== me).map(q => q.color)), f = y.prof;
      pb.innerHTML = `<section class="pcard"><div class="pc1"><label class="pcav">${av(p, 'xl', 'happy')}<input type="file" accept="image/*" id="photoin"><i><svg viewBox="0 0 24 24"><path d="M3 8h4l2-3h6l2 3h4v11H3z" fill="#fff" stroke="#16131f" stroke-width="2.4" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.6" fill="#38c6ff" stroke="#16131f" stroke-width="2.4"/></svg></i></label><div><input id="rn" maxlength="14" value="${esc(p.name)}" aria-label="Your name" enterkeyhint="done">${f ? `<b class="ttl">${esc(f.title)}</b>` : ''}</div></div>
          ${f ? `<div class="xpr">${ring(f)}<div><div class="xpb"><i style="width:${f.into / f.need * 100}%"></i></div><small>${f.need - f.into} XP to level ${f.lv + 1}</small></div></div><div class="pst"><div><b>${f.games}</b><small>Games</small></div><div><b>${f.wins}</b><small>Wins</small></div><div><b>${f.best}</b><small>Best game</small></div></div>` : ''}</section>${Secret.card()}
        <h3 class="ph3">Pick your character</h3><div class="avgrid">${S.avatars.map((a, i) => `<button data-a="${a}" class="${a === p.avatar && !p.photo ? 'sel' : ''}" ${taken.has(a) ? 'disabled' : ''}>${Chars.svg(i, p.color, a === p.avatar ? 'happy' : 'ok')}</button>`).join('')}</div>
        <h3 class="ph3">Colour</h3><div class="colgrid">${S.colors.map(c => `<button data-c="${c}" style="background:${c}" class="${c === p.color ? 'sel' : ''}" ${takenC.has(c) ? 'disabled' : ''} aria-label="Colour"></button>`).join('')}</div>${p.photo ? '<button class="linkbtn" id="photoclr">Remove my photo and use a character</button>' : ''}<button class="btn hall7b" id="hallb">All-time leaderboard</button><div class="waitcard"><i></i><i></i><i></i> The host is picking a game</div>`; $('#hallb').onclick = () => Net.send({ t:'hall' });
      $('#photoin').onchange = e => { const f = e.target.files && e.target.files[0]; if(f) uploadPhoto(f); }; const rn = $('#rn'); rn.onchange = () => { const v = rn.value.trim(); if(v && v !== p.name){ Me.set('name', v); Net.send({ t:'rename', name:v }); } rn.blur(); }; rn.onkeydown = e => { if(e.key === 'Enter') rn.blur(); };
      Secret.wire(); const pc = $('#photoclr'), noPhoto = () => { Me.set('photo', null); Net.send({ t:'photo_clear' }); }; if(pc) pc.onclick = noPhoto;
      pb.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { Me.set('avatar', b.dataset.a); Net.send({ t:'profile', avatar:b.dataset.a }); if(P(me).photo) noPhoto(); FX.at(b, 'burst', { n:10, power:.55, r:9 }); buzz(12); });
      pb.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { Me.set('color', b.dataset.c); Net.send({ t:'profile', color:b.dataset.c }); FX.at(b, 'burst', { n:10, power:.5, r:8, colors:[b.dataset.c, '#fffaf0'] }); buzz(12); });
      return;
    }
    if(ph === 'vote'){
      pb.innerHTML = `<h2 class="center">Vote for the next game!</h2>${timer()}<div class="gvlist">${S.vote.opts.map(k => { const x = GAMES[k];
        return `<button data-gv="${k}" class="gv sticker ${y.gvote === k ? 'sel' : ''}" style="--c:${x.color}">${ic(k)}<div><b>${vname(k)}</b><small>${x.blurb}</small></div></button>`; }).join('')}</div>`;
      pb.querySelectorAll('[data-gv]').forEach(b => b.onclick = () => { Net.send({ t:'gvote', g:b.dataset.gv }); tap(); });
      return;
    }
    if(ph === 'vote_r'){ const x = GAMES[S.vote.winner]; pb.innerHTML = `<div class="lookcard gnext">${ic(S.vote.winner)}<b>${x.name}</b><span>is up next!</span></div>`; return; }
    if(ph === 'intro'){ const g = GAMES[S.game]; pb.innerHTML = `<div class="gintro" style="--c:${g.color}">${ic(S.game)}<h2>${g.name}</h2>${(S.played || []).includes(S.game) ? '' : `<ol>${g.rules.map((r, i) => `<li style="--i:${i}">${esc(r)}</li>`).join('')}</ol>`}</div><button class="btn big lock" id="rdyb">I'm ready</button>`; $('#rdyb').onclick = e => { Net.send({ t:'ready' }); e.target.textContent = 'Ready! Waiting for the others'; e.target.disabled = true; tap(); }; return; }
    if(ph === 'mlt_q'){
      pb.innerHTML = `<p class="qsmall">${esc(S.mlt.q)}</p>${timer()}${S.mlt.duel ? '<p class="twist ph">⚔️ HEAD TO HEAD</p>' : ''}<div class="vlist">${S.players.filter(q => !q.late && (!S.mlt.duel || S.mlt.duel.includes(q.pid))).map(q => `<button data-v="${q.pid}" class="${y.voted === q.pid ? 'sel' : ''}" style="--c:${q.color}">${av(q)}<b>${esc(q.name)}${q.pid === me ? ' (you)' : ''}</b></button>`).join('')}</div>`;
      pb.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { Net.send({ t:'vote', pid:b.dataset.v }); tap(); });
      return;
    }
    if(ph === 'quip_w'){
      const todo = (y.prompts || []).find(q => !q.done);
      if(!todo){ pb.innerHTML = look('Done! ✅', 'Watch the TV while the others finish.'); return; }
      const n = (y.prompts || []).findIndex(q => q === todo) + 1;
      pb.innerHTML = `<p class="muted">Prompt ${n} of ${(y.prompts || []).length}</p><div class="qbig">${esc(todo.text)}</div>${timer()}
        <form id="af" class="stack">${S.quip && S.quip.mult > 1 ? '<p class="twist ph">✂️ 3 WORDS MAX this round</p>' : ''}<textarea id="at" maxlength="80" rows="3" placeholder="Something funny…">${esc(draft[todo.id] || '')}</textarea><div class="row"><span class="muted" id="cc">0/80</span><button class="btn big grow">Send</button></div></form>`;
      const ta = $('#at'); const cc = () => { $('#cc').textContent = ta.value.length + '/80'; draft[todo.id] = ta.value; }; ta.oninput = cc; cc();
      $('#af').onsubmit = e => { e.preventDefault(); const v = ta.value.trim(); if(!v) return; Net.send({ t:'answer', id:todo.id, text:v }); ta.blur(); tap(); };
      return;
    }
    if(ph === 'quip_v'){
      if(y.author){ pb.innerHTML = look('Your answer is up! 🤞', 'Sit back. Everyone else is voting.'); return; }
      const q = S.quip;
      pb.innerHTML = `<p class="qsmall">${esc(q.prompt)}</p>${timer()}<div class="vs2"><button data-s="left" class="${y.voted === 'left' ? 'sel' : ''}">${esc(q.left)}</button><span>VS</span><button data-s="right" class="${y.voted === 'right' ? 'sel' : ''}">${esc(q.right)}</button></div>`;
      pb.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { Net.send({ t:'vote', side:b.dataset.s }); tap(); });
      return;
    }
    if(ph === 'quip_fw'){
      if(y.answered){ pb.innerHTML = look('Locked in! ✅', 'You can change it until the timer ends… just kidding, watch the TV.'); return; }
      pb.innerHTML = `<p class="muted">FINAL ROUND</p><div class="qbig">${esc(S.quip.final)}</div>${S.quip.acro ? '<p class="muted center">Each word starts with one of the letters, in order!</p>' : ''}${timer()}<form id="af" class="stack"><textarea id="at" maxlength="80" rows="3" placeholder="Your answer…">${esc(draft.final || '')}</textarea><button class="btn big">Send</button></form>`;
      const ta = $('#at'); ta.oninput = () => draft.final = ta.value;
      $('#af').onsubmit = e => { e.preventDefault(); const v = ta.value.trim(); if(v){ Net.send({ t:'answer', text:v }); tap(); } };
      return;
    }
    if(ph === 'quip_fv'){
      pb.innerHTML = `<p class="qsmall">Vote for your favourite</p>${timer()}<div class="vlist">${S.quip.answers.map(a => `<button data-i="${a.i}" class="${y.voted === a.i ? 'sel' : ''}" ${y.mine === a.i ? 'disabled' : ''}><b>${a.i + 1}. ${esc(a.text)}</b>${y.mine === a.i ? '<small>yours</small>' : ''}</button>`).join('')}</div>`;
      pb.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { Net.send({ t:'vote', i:+b.dataset.i }); tap(); });
      return;
    }
    if(ph.startsWith('imp_')){
      const i = S.imp;
      if(ph === 'imp_show' || ph === 'imp_talk'){
        pb.innerHTML = `${ph === 'imp_talk' ? `<p class="muted center">Clue order: ${i.order.map(pid => esc((P(pid) || {}).name)).join(' → ')}</p>` : ''}
          <div class="secret" id="sec"><div class="front">👆 HOLD to see your secret<small>Category: ${esc(i.cat)}</small></div>
          <div class="back ${y.role}">${y.role === 'imposter' ? `<b>🕵️ YOU'RE THE IMPOSTER</b><small>Category: ${esc(i.cat)}<br>Blend in. Listen to the clues and fake it!</small>` : `<small>The secret word is</small><b>${esc(y.word || '')}</b><small>Category: ${esc(i.cat)}</small>`}</div></div>
          <p class="muted center">${ph === 'imp_show' ? 'Memorise it. Keep your screen hidden!' : i.mode === 'silent' ? '🤐 ACT OUT your clue when it\'s your turn. No words!' : 'Say ONE word clue when it\'s your turn.'}</p>${ph === 'imp_talk' ? `<button class="btn big lock ${i.talked.includes(me) ? 'on7' : ''}" id="tk7">${i.talked.includes(me) ? 'Ready to vote! Waiting for the others' : 'We\'re done, let\'s vote'}</button>` : ''}`; const tk = $('#tk7'); if(tk) tk.onclick = () => { Net.send({ t:'talked' }); tap(); };
        const sec = $('#sec');
        const on = e => { e.preventDefault(); sec.classList.add('open'); try{ navigator.vibrate && navigator.vibrate(20); }catch(x){} }, off = () => sec.classList.remove('open');
        sec.addEventListener('pointerdown', on); sec.addEventListener('pointerup', off); sec.addEventListener('pointerleave', off); sec.addEventListener('pointercancel', off);
        sec.addEventListener('contextmenu', e => e.preventDefault());
        return;
      }
      if(ph === 'imp_write'){
        const imp = y.role === 'imposter';
        pb.innerHTML = `<div class="secret open small"><div class="back ${y.role}">${imp ? `<b>🕵️ IMPOSTER</b><small>Category: ${esc(i.cat)}. Bluff a clue that fits!</small>` : `<small>Secret word</small><b>${esc(y.word || '')}</b>`}</div></div>
          <p class="qsmall">Type ONE word clue</p>${timer()}<form id="wf" class="stack"><input id="wi" maxlength="24" autocomplete="off" placeholder="One word…" value="${esc(y.clue || draft.iclue || '')}"><button class="btn big">${y.clue ? '✓ Sent. Tap to change' : 'Send clue'}</button></form>`;
        const wi = $('#wi'); wi.oninput = () => { wi.value = wi.value.replace(/\s/g, ''); draft.iclue = wi.value; };
        $('#wf').onsubmit = e => { e.preventDefault(); const v = wi.value.trim(); if(v){ Net.send({ t:'clue', text:v }); wi.blur(); tap(); } };
        return;
      }
      if(ph === 'imp_clues'){ pb.innerHTML = look('👀 Clues on the TV!', 'Which one doesn\'t fit?'); return; }
      if(ph === 'imp_vote'){
        pb.innerHTML = `<p class="qsmall">Who's the imposter?${i.n_imps > 1 ? ' (there are 2)' : ''}</p>${timer()}<div class="vlist">${S.players.filter(q => q.pid !== me && !q.late).map(q => `<button data-v="${q.pid}" class="${y.voted === q.pid ? 'sel' : ''}" style="--c:${q.color}">${av(q)}<b>${esc(q.name)}</b></button>`).join('')}</div>`;
        pb.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { Net.send({ t:'vote', pid:b.dataset.v }); tap(); });
        return;
      }
      if(ph === 'imp_guess'){
        if(y.guessing){
          pb.innerHTML = `<h2 class="center">You got caught! 😬</h2><p class="center muted">Guess the secret word to steal 200 points:</p>${timer()}<div class="vlist">${i.options.map(w => `<button data-w="${esc(w)}"><b>${esc(w)}</b></button>`).join('')}</div>`;
          pb.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { Net.send({ t:'guess', word:b.dataset.w }); tap(); });
        } else pb.innerHTML = look('The imposter is guessing…', 'Look at the TV!');
        return;
      }
      pb.innerHTML = look('Look at the TV!', '');
      return;
    }
    if(ph.startsWith('wave_')){
      const w = S.wave, ps = P(w.psychic), labels = `<div class="dlabels"><span>⬅ ${esc(w.left)}</span><span>${esc(w.right)} ➡</span></div>`;
      if(ph === 'wave_clue'){
        if(!y.psychic){ pb.innerHTML = look(`🔮 ${esc(ps ? ps.name : '')} is the Psychic`, 'They can see the secret target. Wait for their clue…'); return; }
        pb.innerHTML = `${kindBanner('wave', w.kind)}<h2 class="center">You're the Psychic 🔮</h2><div class="dialwrap">${Dial.svg({ target:y.target, id:'ph', kind:w.kind })}${labels}</div>
          <p class="muted center">Think of ONE thing that sits right at the bullseye between <b>${esc(w.left)}</b> and <b>${esc(w.right)}</b>.</p>${timer()}
          <form id="cf" class="stack"><input id="ci" maxlength="40" placeholder="Your clue (e.g. Pineapple pizza)" autocomplete="off"><button class="btn big">Send clue</button></form>`;
        $('#cf').onsubmit = e => { e.preventDefault(); const v = $('#ci').value.trim(); if(v){ Net.send({ t:'clue', text:v }); tap(); } };
        return;
      }
      if(ph === 'wave_guess'){
        if(y.psychic){ pb.innerHTML = `<div class="dialwrap">${Dial.svg({ target:y.target, id:'ph', kind:w.kind })}${labels}</div>` + look('Keep a straight face 😐', 'Everyone is guessing your clue. No hints!'); return; }
        const val = y.guess != null ? y.guess : (Phone._dv != null ? Phone._dv : 50);
        pb.innerHTML = `${kindBanner('wave', w.kind)}<div class="clue phone">${esc(w.clue)}</div><div class="dialwrap" id="dw">${Dial.svg({ id:'ph', kind:w.kind, needles:[{ v:val, color:p.color, cls:'mine' }] })}${labels}</div>${timer()}
          <p class="muted center" id="dmsg">${y.guess != null ? '✅ Locked in. Drag again to change it.' : 'Drag anywhere on the dial, then lock it in.'}</p><button class="btn big" id="lock">Lock it in</button>`;
        const sv = pb.querySelector('svg.dial'), nd = sv.querySelector('.needle');
        let lastSend = 0;
        const set = e => { const v = Dial.valueAt(sv, e); Phone._dv = v; nd.style.setProperty('--rot', ((v - 50) * 1.8).toFixed(1) + 'deg');
          if(w.kind === 'live' && Date.now() - lastSend > 120){ lastSend = Date.now(); Net.send({ t:'dialmove', v }); } };
        let drag = false;
        sv.addEventListener('pointerdown', e => { drag = true; sv.setPointerCapture(e.pointerId); set(e); e.preventDefault(); });
        sv.addEventListener('pointermove', e => { if(drag) set(e); });
        sv.addEventListener('pointerup', () => { drag = false; try{ navigator.vibrate && navigator.vibrate(8); }catch(x){} });
        $('#lock').onclick = () => { Net.send({ t:'dial', v:Phone._dv != null ? Phone._dv : val }); tap(); };
        return;
      }
      pb.innerHTML = look('Look at the TV!', 'The dial is about to open…'); return;
    }
    if(ph.startsWith('hot_')){
      const h = S.hot, tp = P(h.target);
      if(ph === 'hot_q'){
        const banner = h.kind === 'guess' && tp ? `<p class="twist ph">🎯 GUESS SOMEONE: ${esc(tp.name)}</p>` : kindBanner('hot', h.kind);
        if(y.o == null){
          let v = Phone._dv != null ? Phone._dv : 50;
          pb.innerHTML = `${banner}<div class="qbig">“${esc(h.take)}”</div><p class="step">Step 1 of 2: where do <b>YOU</b> honestly stand?</p>
            <div class="dialwrap">${Dial.svg({ id:'ph', needles:[{ v, color:p.color, cls:'mine' }] })}${HOTL}</div>${timer()}<button class="btn big" id="h1">Next: read the room →</button>`;
          let last = 0;
          const sv = pb.querySelector('svg.dial');
          dragDial(sv, sv.querySelector('.needle'), x => { v = x; Phone._dv = x; if(h.kind === 'live' && Date.now() - last > 120){ last = Date.now(); Net.send({ t:'hotmove', v:x }); } });
          $('#h1').onclick = () => { Net.send({ t:'hot', o:v }); Phone._dv = null; tap(); };
          return;
        }
        if(y.target){ pb.innerHTML = look('Everyone is guessing YOUR opinion 😏', 'Poker face. Don\'t give it away!'); return; }
        if(y.g == null){
          let v = Phone._gv != null ? Phone._gv : 50;
          const q = h.kind === 'guess' && tp ? `Where did <b>${esc(tp.name)}</b> put their needle?` : 'Where will the <b>ROOM AVERAGE</b> land?';
          pb.innerHTML = `${banner}<div class="qbig small">“${esc(h.take)}”</div><p class="step">Step 2 of 2: ${q}</p>
            <div class="dialwrap">${Dial.svg({ id:'ph', needles:[{ v:y.o, color:p.color, cls:'ghost' }, { v, color:'#f4b400', cls:'mine pin', label:'👥' }] })}${HOTL}</div>${timer()}
            <button class="btn big" id="h2">Lock it in</button>`;
          const sv = pb.querySelector('svg.dial');
          dragDial(sv, sv.querySelector('.pin'), x => { v = x; Phone._gv = x; });
          $('#h2').onclick = () => { Net.send({ t:'hot', g:v }); Phone._gv = null; tap(); };
          return;
        }
        pb.innerHTML = look('Locked in 🔒', 'Wait for the big reveal on the TV…'); return;
      }
      pb.innerHTML = look('Look at the TV!', 'Who\'s the spiciest?'); return;
    }
    if(ph.startsWith('fib_')){
      const f = S.fib, fact = esc(f.fact).replace('____', '<span class="blank">&nbsp;</span>');
      if(ph === 'fib_w'){
        if(y.lie){ pb.innerHTML = look('Lie locked in 🤥', `“${esc(y.lie)}”<br>Now look innocent.`); return; }
        pb.innerHTML = `${f.about === me ? '<div class="kb4">This one\'s about YOU!</div>' : kindBanner('fib', f.kind)}<div class="qbig fact">${fact}</div>${timer()}<form id="lf" class="stack"><input id="li" maxlength="40" placeholder="A believable fake answer" autocomplete="off" enterkeyhint="send"><button class="btn big">Send my lie</button></form>
          <p class="muted center">${f.about === me ? 'You know the truth. Write a lie about yourself and see who falls for it!' : 'Tip: sound boring and believable, not funny. Or go funny and hope people laugh-pick it.'}</p>`;
        $('#lf').onsubmit = e => { e.preventDefault(); const v = $('#li').value.trim(); if(v){ Net.send({ t:'lie', text:v }); tap(); } };
        return;
      }
      if(ph === 'fib_v' && f.about === me){ pb.innerHTML = look('Poker face!', 'This one\'s about you, so you can\'t vote. Don\'t give it away.'); return; }
      if(ph === 'fib_v'){
        pb.innerHTML = `${kindBanner('fib', f.kind)}<p class="qsmall">Which one is the TRUTH?</p>${timer()}<div class="vlist">${f.opts.map(o => { const mine = (y.mine || []).includes(o.i);
          return `<div class="frow"><button data-i="${o.i}" class="${y.voted === o.i ? 'sel' : ''}" ${mine ? 'disabled' : ''}><b>${esc(o.text)}</b>${mine ? '<small>your lie</small>' : ''}</button>${mine ? '' : `<button class="heart ${(y.likes || []).includes(o.i) ? 'on' : ''}" data-l="${o.i}" aria-label="Like">❤️</button>`}</div>`; }).join('')}</div><p class="muted center">Tap ❤️ on lies you love. Each like gives its writer +50</p>`;
        pb.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { Net.send({ t:'vote', i:+b.dataset.i }); tap(); });
        pb.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { Net.send({ t:'like', i:+b.dataset.l }); b.classList.toggle('on'); tap(); });
        return;
      }
      pb.innerHTML = look('Look at the TV!', 'Who got fooled?'); return;
    }
    if(ph === 'scores'){
      const f = y.prof, win = (S.winners || []).includes(me), k = rankOf(me); pb.innerHTML = `<div class="endcard ${win ? 'win' : ''}">${win ? ic('trophy') : ''}${av(p, 'mega', win || k < 3 ? 'happy' : 'smug')}<h2>${win ? 'YOU WON!' : `${ord(k)} place overall`}</h2><p>+${p.last} points this game</p></div>
        ${f ? `<div class="xpcard"><div class="xpr"><span id="xr">${ring(f)}</span><div><b>${y.xp ? `+${y.xp} XP` : esc(f.title)}</b><div class="xpb"><i id="xb" style="width:0"></i></div><small id="xs"></small></div></div></div>` : ''}${S.vote ? `<h3 class="ph3">Vote for the next game</h3><div class="gvlist">${S.vote.opts.map(k => `<button data-gv="${k}" class="gv sticker" style="--c:${GAMES[k].color}">${ic(k)}<div><b>${vname(k)}</b><small>${GAMES[k].blurb}</small></div></button>`).join('')}</div>` : '<p class="ph3">Back to the menu soon</p>'}`; pb.querySelectorAll('[data-gv]').forEach(b => { b.classList.toggle('sel', y.gvote === b.dataset.gv); b.onclick = () => { Net.send({ t:'gvote', g:b.dataset.gv }); pb.querySelectorAll('.gv').forEach(q => q.classList.toggle('sel', q === b)); tap(); }; });
      if(win && xpKey !== S.played.length + 'w'){ setTimeout(() => FX.cannons(50), 1500); }
      if(f && f.xp != null){ let xp = Math.max(0, f.xp - (y.xp || 0)); const lvOf = x => { let n = 1, need = 200; while(x >= need){ x -= need; n++; need = 150 + 50 * n; } return { lv:n, into:x, need }; }, to = f.xp, from = xpKey === String(S.played.length) ? to : xp, t0 = performance.now() + 1300; xpKey = String(S.played.length); let L = lvOf(from).lv; const fr = t => { const xb = $('#xb'); if(!xb) return; const k = Math.max(0, Math.min(1, (t - t0) / 1800)), c = lvOf(from + (to - from) * k); xb.style.width = c.into / c.need * 100 + '%'; $('#xs').textContent = `${Math.round(c.need - c.into)} XP to level ${c.lv + 1}`; if(c.lv > L){ L = c.lv; $('#xr').innerHTML = ring(c); FX.at($('#xr'), 'burst', { n:36 }); FX.text(innerWidth / 2, innerHeight * .3, 'LEVEL ' + c.lv + '!', { size:7, life:2.4 }); buzz([40, 50, 90]); } if(k < 1) requestAnimationFrame(fr); }; requestAnimationFrame(fr); }
      return;
    }
    if(ph === 'podium'){
      const k = rankOf(me), aw = (S.awards || []).filter(a => a.pid === me); pb.innerHTML = `<div class="endcard ${k === 1 ? 'win' : ''}">${k === 1 ? ic('trophy') : ''}${av(p, 'mega', 'happy')}<h2>${k === 1 ? 'PARTY CHAMPION!' : ord(k) + ' place'}</h2><p>${p.score} points tonight</p></div>${aw.map(a => `<div class="maw"><small>YOUR AWARD</small><b>${esc(a.title)}</b><span>${a.n} ${esc(unit(a.n, a.unit))}</span></div>`).join('')}`; if(k < 4) setTimeout(() => FX.cannons(60), 3000);
      return;
    }
    pb.innerHTML = look('Look at the TV!', '');
  }
  function uploadPhoto(file){
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s2 = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = 440;
      c.getContext('2d').drawImage(img, (img.width - s2) / 2, (img.height - s2) / 2, s2, s2, 0, 0, 440, 440);
      URL.revokeObjectURL(url); let q = .86, d = c.toDataURL('image/jpeg', q); while(d.length > 86000 && q > .3) d = c.toDataURL('image/jpeg', q -= .1); Me.set('photo', d); Net.send({ t:'photo', data:d }); toast('Looking good!');
    };
    img.onerror = () => toast('That photo didn\'t work. Try another.');
    img.src = url;
  }
  function look(a, b){ const p = S && P(me); return `<div class="lookcard">${p ? av(p, 'mega', 'smug') : ''}<b>${a}</b><span>${b}</span></div>`; }
  const timer = () => '';                                         // the bar under the header shows the time on every screen
  const buzz = n => { try{ navigator.vibrate && navigator.vibrate(n); }catch(e){} };
  function tap(){ buzz(18); const b = document.querySelector('.lock, .btn.big, button.sel'); if(b && b.id !== 'x') FX.at(b, 'ring', '#fffaf0', 12); }
  /* time's up: send whatever is on the screen, so a good answer never dies because of the clock */
  let autoEp = -1;
  function auto(){
    if(autoEp === S.ep || S.ep == null) return; autoEp = S.ep; const pb = $('#pb'), y = S.you || {}; if(!pb) return;
    const f = pb.querySelector('form'); if(f){ const i = f.querySelector('input,textarea'); if(i && i.value.trim() && !y.clue) f.requestSubmit ? f.requestSubmit() : f.onsubmit({ preventDefault(){} }); return; }
    const b = pb.querySelector('#lock,#go,#h1,#h2'); if(!b || b.disabled || y.guess != null) return; if(/_guess$|^hot_/.test(S.phase) && Phone._dv == null && Phone._gv == null) return; b.click();
  }
  function tick(){ const t = $('#tbar'); if(!t || !S) return; if(S.deadline && !S.paused && /_q$|_w$|_fw$|_clue$|_write$|_guess$|_d$/.test(S.phase) && Date.now() + clockOff >= S.deadline - 60) auto(); const on = S.deadline && !['lobby', 'menu', 'podium'].includes(S.phase); t.classList.toggle('on', !!on); if(!on || S.paused) return; const l = Math.max(0, (S.deadline - Date.now() - clockOff) / 1000), tot = t._tot || (t._tot = Math.max(1, l)); t.firstChild.style.width = Math.min(100, l / tot * 100) + '%'; t.classList.toggle('hot', l < 6 && /_q$|_w$|_v$|_guess$|_vote$|_d$|_clue$|_write$|_p$/.test(S.phase)); }
  return { render, tick, joined, kicked, revealMs, _dv:null, _gv:null };
})();

/* A tap counts when the finger lifts on the button, even if the keyboard closing nudged the page and the phone swallowed the click. */
(() => { let d = null, done = null; const btn = e => e.target.closest && e.target.closest('button');
  document.addEventListener('pointerdown', e => { const b = btn(e); d = b && role === 'phone' ? { b, x:e.clientX, y:e.clientY, id:e.pointerId, t:Date.now() } : null; }, true);
  document.addEventListener('pointerup', e => { const q = d; d = null; if(!q || e.pointerId !== q.id || Date.now() - q.t > 900 || Math.hypot(e.clientX - q.x, e.clientY - q.y) > 26) return; q.b._ck = 0; setTimeout(() => { if(!q.b._ck && q.b.isConnected && !q.b.disabled){ done = { b:q.b, t:Date.now() }; q.b._syn = 1; q.b.click(); q.b._syn = 0; } }, 110); }, true);
  document.addEventListener('click', e => { const b = btn(e); if(!b) return; if(done && done.b === b && !b._syn && Date.now() - done.t < 450){ e.preventDefault(); e.stopImmediatePropagation(); done = null; return; } b._ck = 1; }, true);
})();
['gesturestart', 'gesturechange'].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive:false }));
setTimeout(boot, 0);
