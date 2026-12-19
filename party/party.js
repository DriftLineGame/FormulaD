/* SCODE Party: the TV (host) and the phones. One file, no build step. */
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const store = { get(k, d){ try{ const v = localStorage.getItem('party:' + k); return v ? JSON.parse(v) : d; }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem('party:' + k, JSON.stringify(v)); }catch(e){} }, del(k){ try{ localStorage.removeItem('party:' + k); }catch(e){} } };
const GAMES = {
  wave:{ name:'Wavelength', icon:'📡', color:'#00b4d8', blurb:'Read the Psychic\'s mind. Spin the dial to the secret spot.',
    rules:['Each round one player is the Psychic. Only they see where the secret target sits on the dial.', 'The Psychic types ONE clue that fits that spot between the two ends.', 'Everyone else spins the dial on their phone. Closer means more points, and the Psychic scores when you\'re close!'] },
  hot:{ name:'Hot Takes', icon:'🌶️', color:'#e63946', blurb:'Wavelength 2: where do YOU stand? Can you read the room?',
    rules:['A spicy statement appears. Drag your needle to where you HONESTLY stand.', 'Then drop a gold pin where you think the ROOM AVERAGE will land.', 'Closest pin scores. The spiciest opinion gets a bravery bonus. Watch for GUESS SOMEONE rounds!'] },
  fib:{ name:'Fake Facts', icon:'🤥', color:'#ff7a1a', blurb:'Bluff your friends with fake answers. Find the truth.',
    rules:['A weird TRUE fact appears with a blank.', 'Write a fake answer that sounds real enough to fool everyone.', 'Find the truth (+200). Every person fooled by your lie gives you +100. The last round is double!'] },
  mlt:{ name:'Most Likely To', icon:'👉', color:'#ff5a5f', blurb:'Vote for who fits best. Guess with the crowd to score.',
    rules:['A question pops up: “Who\'s most likely to…?”', 'Vote for a player on your phone (yes, you can vote for yourself).', 'Pick the crowd\'s choice to score. Watch for EXPOSED rounds!'] },
  quip:{ name:'Quip Clash', icon:'⚡', color:'#ffb000', blurb:'Funny answers go head to head. Everyone votes.',
    rules:['You get two prompts on your phone. Write something funny.', 'Answers battle on the TV. Everyone else votes for the best one.', 'Win every vote for a CLEAN SWEEP. Round 2 is double points.'] },
  imp:{ name:'Imposter', icon:'🕵️', color:'#2fb5a8', blurb:'Everyone has the secret word… except the imposter.',
    rules:['Hold your phone to see the secret word. Keep it hidden!', 'Go around the room: each say ONE word that hints at it.', 'Vote out the imposter. Caught imposters get one guess to steal points.'] },
};
const KIND = {
  wave:{ live:'👀 LIVE DIAL: everyone\'s needle moves on the TV as you drag it!', sniper:'🎯 SNIPER ROUND: a tiny target worth DOUBLE', double:'⭐ FINAL ROUND: DOUBLE POINTS' },
  fib:{ stakes:'💰 HIGH STAKES: truth is +400, but falling for a lie costs −200!', speed:'⚡ SPEED ROUND: 22 seconds to lie, 15 to vote!', double:'⭐ FINAL ROUND: DOUBLE POINTS' },
  imp:{ undercover:'🎭 UNDERCOVER: one of you has a DIFFERENT word and doesn\'t know it!', double:'👥 TWO IMPOSTERS this round, and they don\'t know each other!', silent:'🤐 SILENT ROUND: ACT OUT your clue. No words, no sounds!' },
};
KIND.hot = { live:'👀 LIVE OPINIONS: everyone\'s needle moves on the TV as you drag!', double:'⭐ FINAL ROUND: DOUBLE POINTS' };
const HOTL = `<div class="dlabels"><span>🤮 Hard disagree</span><span>Totally agree 😍</span></div>`;
function dragDial(sv, nd, onMove, onEnd){
  let drag = false;
  const set = e => { const v = Dial.valueAt(sv, e); nd.style.setProperty('--rot', ((v - 50) * 1.8).toFixed(1) + 'deg'); onMove(v); };
  sv.addEventListener('pointerdown', e => { drag = true; sv.setPointerCapture(e.pointerId); set(e); e.preventDefault(); });
  sv.addEventListener('pointermove', e => { if(drag) set(e); });
  sv.addEventListener('pointerup', () => { drag = false; onEnd && onEnd(); });
}
const kindBanner = (g, k) => KIND[g] && KIND[g][k] ? `<div class="twist">${KIND[g][k]}</div>` : '';
let S = null, role = null, code = null, me = null, clockOff = 0, recvAt = Date.now();
const qs = new URLSearchParams(location.search);

/* ------------------------------------------------------------------ server + socket */
const Server = { base:null, async find(){
  if(this.base) return this.base;
  const local = /^(localhost|127\.)/.test(location.hostname);
  try{ const r = await fetch('server.json?t=' + Date.now(), { cache:'no-store' }); const j = await r.json(); this.base = (j.server || '').replace(/\/$/, ''); }catch(e){}
  if(!this.base && local) this.base = 'http://localhost:8768';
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
    if(role === 'tv'){ const h = store.get('host'); if(h && h.code) { code = h.code; ws.send(JSON.stringify({ t:'host', code:h.code, key:h.key })); } else ws.send(JSON.stringify({ t:'create' })); }
    else if(role === 'phone'){ const s = store.get('seat'); if(s && s.code === code) ws.send(JSON.stringify({ t:'rejoin', code:s.code, pid:s.pid, key:s.key })); }
  }
  function revive(){ if(!ws || ws.readyState > 1 || (ready && Date.now() - lastMsg > 20000)){ const o = ws; ws = null; ready = false; try{ o && (o.onclose = null, o.close()); }catch(e){} open(); } }
  setInterval(() => { if(ready) try{ ws.send('{"t":"ping"}'); }catch(e){} revive(); }, 8000);
  document.addEventListener('visibilitychange', () => { if(!document.hidden) setTimeout(revive, 1200); });
  return { open, send };
})();

function onMessage(m){
  if(m.t === 'state'){ S = m.s; clockOff = S.now - Date.now(); recvAt = Date.now(); render(); }
  else if(m.t === 'hosting'){ code = m.code; store.set('host', { code:m.code, key:m.key }); }
  else if(m.t === 'joined'){ code = m.code; me = m.pid; store.set('seat', { code:m.code, pid:m.pid, key:m.key }); history.replaceState(null, '', '#play/' + m.code); }
  else if(m.t === 'error'){
    if(m.code === 'noroom' || m.code === 'nohost'){ if(role === 'tv'){ store.del('host'); Net.send({ t:'create' }); return; } store.del('seat'); me = null; }
    if(m.code === 'norejoin'){ store.del('seat'); me = null; render(); }
    toast(m.msg);
  }
  else if(m.t === 'kicked'){ store.del('seat'); me = null; S = null; toast('The host removed you.'); render(); }
  else if(m.t === 'react' && role === 'tv') TV.react(m);
}
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, 3200); }
const P = pid => S && S.players.find(p => p.pid === pid);
const left = () => S && S.deadline ? Math.max(0, Math.ceil((S.deadline - (Date.now() + clockOff)) / 1000)) : null;
const av = (p, cls = '') => p ? `<span class="av ${cls}" style="--c:${p.color}">${p.avatar}</span>` : '';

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
    return `<g class="needle ${cls}" style="--rot:${((v - 50) * 1.8).toFixed(1)}deg;--c:${color}"><line x1="0" y1="0" x2="0" y2="-94"/><circle cx="0" cy="-94" r="5"/>${label ? `<text x="0" y="-104">${label}</text>` : ''}</g>`;
  }
  // opts: {target, cover, needles:[{v,color,label,cls}], ticks}
  function svg(o){
    const ticks = Array.from({ length: 21 }, (_, i) => { const [x1, y1] = pt(i * 5, 100), [x2, y2] = pt(i * 5, i % 5 ? 95 : 90); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`; }).join('');
    return `<svg class="dial ${o.kind === 'sniper' ? 'sniper' : ''}" viewBox="-112 -118 224 128"><defs><clipPath id="top${o.id || ''}"><rect x="-120" y="-120" width="240" height="120"/></clipPath>
      <linearGradient id="dg${o.id || ''}" x1="0" x2="1"><stop offset="0" stop-color="#4fc3f7"/><stop offset=".5" stop-color="#fff8e7"/><stop offset="1" stop-color="#ff8a65"/></linearGradient></defs>
      <path d="${wedge(0, 100, 106)}" class="rim"/><path d="${wedge(0, 100)}" fill="url(#dg${o.id || ''})" class="face"/>
      ${o.target != null ? zones(o.target, o.kind === 'sniper') : ''}<g class="ticks">${ticks}</g>
      ${o.cover ? `<g clip-path="url(#top${o.id || ''})"><g class="cover ${o.cover === 'open' ? 'open' : ''}"><path d="${wedge(0, 100, 101)}"/><text x="0" y="-40">?</text></g></g>` : ''}
      ${(o.needles || []).map(n => needle(n.v, n.color, n.cls, n.label)).join('')}<circle r="9" class="hub"/></svg>`;
  }
  function valueAt(svgEl, e){
    const r = svgEl.getBoundingClientRect(), vb = svgEl.viewBox.baseVal;
    const x = (e.clientX - r.left) / r.width * vb.width + vb.x, y = (e.clientY - r.top) / r.height * vb.height + vb.y;
    let a = Math.atan2(-y, x); if(a < 0) a = x < 0 ? Math.PI : 0;
    return Math.max(0, Math.min(100, (1 - a / Math.PI) * 100));
  }
  return { svg, valueAt };
})();

/* ------------------------------------------------------------------ sound */
const Snd = { unlock(){}, play(){}, tone(){}, drum(){}, fanfare(){}, pop(){}, on:false };   // no sound effects: music plays from the laptop

/* ------------------------------------------------------------------ boot */
function boot(){
  const h = location.hash.replace('#', '');
  setTimeout(() => $('#splash').classList.add('out'), 1100);
  setTimeout(() => $('#splash').remove(), 1700);
  if(h === 'tv'){ role = 'tv'; document.body.className = 'tv'; TV.build(); Net.open(); }
  else if(h.startsWith('join/') || h.startsWith('play/')){ role = 'phone'; code = h.split('/')[1].toUpperCase(); document.body.className = 'phone'; const s = store.get('seat'); if(s && s.code === code) me = s.pid; Phone.render(); Net.open(); }
  else home();
}
function home(){
  document.body.className = 'home';
  $('#app').innerHTML = `<div class="homecard"><img src="../assets/sc-logo.webp" alt="" class="hlogo"><h1>SCODE <b>Party</b></h1><p>Party games on the TV. Your phone is the controller.</p>
    <form id="hj" class="hjoin"><input id="hc" maxlength="4" placeholder="ROOM CODE" autocomplete="off" autocapitalize="characters"><button class="btn big">Join</button></form>
    <button class="btn ghost" id="htv">Host on this screen (TV)</button><small class="pow">Made and powered by SCODE</small></div>`;
  $('#hj').onsubmit = e => { e.preventDefault(); const c = $('#hc').value.trim().toUpperCase(); if(c.length === 4){ location.hash = 'join/' + c; location.reload(); } };
  $('#htv').onclick = () => { location.hash = 'tv'; location.reload(); };
}
function render(){ if(role === 'tv') TV.render(); else if(role === 'phone') Phone.render(); }
setInterval(() => { if(role === 'tv') TV.tick(); else if(role === 'phone') Phone.tick(); }, 250);

/* ================================================================== TV */
const TV = (() => {
  let shown = '', lastT = -1, revealT = 0, timers = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  function build(){
    document.body.className = 'tv';
    $('#app').innerHTML = `<div class="tvbg"><i></i><i></i><i></i></div><div id="stage" class="stage"></div>
      <div class="hostbar" id="hostbar"></div><div class="tvfoot"><img src="../assets/sc-logo.webp" alt=""><span>SCODE Party · Made and powered by SCODE</span><b id="tvcode"></b></div><div class="tvcode2" id="tvcode2"></div>
`;
  }
  function host(){
    const hb = $('#hostbar'); if(!hb || !S) return;
    const ph = S.phase, inGame = !['lobby', 'menu', 'podium'].includes(ph);
    hb.innerHTML = inGame ? `<button data-h="skip">Skip ▶</button><button data-h="menu">Back to menu</button>`
      : `<button data-h="addbot">+ Bot</button><button data-h="podium">Final podium 🏆</button>${ph === 'podium' ? '<button data-h="menu">Menu</button><button data-h="reset">Reset scores</button>' : ''}`;
    hb.querySelectorAll('button').forEach(b => b.onclick = () => {
      const h = b.dataset.h;
      if(h === 'reset'){ if(confirm('Reset all scores?')) Net.send({ t:'reset_scores' }); return; }
      Net.send({ t:h });
    });
  }
  function render(){
    if(!S) return;
    $('#tvcode').textContent = S.code;
    document.body.dataset.ph = S.phase; $('#tvcode2').textContent = 'Room ' + S.code;
    host();
    const key = S.phase + '|' + (S.round || '') + '|' + (S.quip ? S.quip.idx : '') + '|' + (S.game || '');
    const st = $('#stage');
    if(key !== shown){ shown = key; lastT = -1; timers.forEach(clearTimeout); timers = []; st.innerHTML = ''; st.className = 'stage ph-' + S.phase; enter(st); }
    else update(st);
  }
  function timerHtml(){ return S.deadline ? `<div class="tring" id="tring"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/><circle id="tarc" cx="20" cy="20" r="17"/></svg><b id="tnum"></b></div>` : ''; }
  function tick(){
    const n = $('#tnum'); if(!n || !S || !S.deadline) return;
    const l = left(); n.textContent = l;
    const arc = $('#tarc'); if(arc){ const tot = arc._tot || (arc._tot = Math.max(1, l)); arc.style.strokeDashoffset = (106.8 * (1 - l / tot)).toFixed(1); }
    const ring = $('#tring'); if(ring) ring.classList.toggle('hot', l <= 5);
    if(l <= 5 && l !== lastT && l > 0 && /_q$|_w$|_v$|_vote$|_fw$|_fv$|guess$|_clue$/.test(S.phase)){ lastT = l; Snd.tone(l <= 3 ? 1320 : 880); }
  }
  const pills = (ids, cls = 'done') => `<div class="pills">${S.players.filter(p => !p.late).map(p => `<span class="pill ${ids.includes(p.pid) ? cls : ''}">${av(p)}<b>${esc(p.name)}</b></span>`).join('')}</div>`;
  function head(title, sub = ''){ const g = GAMES[S.game]; return `<div class="ghead"><span class="gtag" style="--c:${g ? g.color : '#fff'}">${g ? g.icon + ' ' + g.name : ''}${S.rounds ? ` · ${Math.min(S.round, S.rounds)}/${S.rounds}` : ''}</span>${title ? `<h2>${title}</h2>` : ''}${sub}</div>`; }

  function enter(st){
    const ph = S.phase, g = GAMES[S.game];
    if(ph === 'lobby' || ph === 'menu'){
      const url = location.origin + location.pathname.replace(/index\.html$/, '') + '#join/' + S.code;
      const sorted = [...S.players].sort((a, b) => b.score - a.score);
      st.innerHTML = `<div class="lobby">
        <div class="lleft"><h1 class="logo">SCODE <b>Party</b></h1>
          <div class="joinbox"><div id="qr" class="qr"></div><div><span>Join on your phone</span><b class="bigcode">${S.code}</b><small>${esc(url.replace(/^https?:\/\//, ''))}</small></div></div>
          <div class="gamecards">${Object.entries(GAMES).map(([k, x]) => `<button class="gcard${(S.played || []).includes(k) ? ' played' : ''}" data-g="${k}" style="--c:${x.color}"><span class="gi">${x.icon}</span><b>${x.name}</b><small>${x.blurb}</small>${(S.played || []).includes(k) ? '<em>played ✓</em>' : ''}</button>`).join('')}</div>
          <p class="hint">${S.players.length < 3 ? 'Need at least 3 players to start.' : 'Host: click a game to start it.'}</p></div>
        <div class="lright"><h3>${ph === 'menu' ? 'Leaderboard' : `Players (${S.players.length}/12)`}</h3><div class="plist" id="plist"></div></div></div>`;
      try{ new QRCode($('#qr'), { text:url, width:180, height:180, colorDark:'#1b1033', colorLight:'#ffffff' }); }catch(e){ $('#qr').textContent = S.code; }
      st.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { Snd.unlock(); Net.send({ t:'start', game:b.dataset.g }); });
      update(st); return;
    }
    if(ph === 'intro' && S.game === 'hot'){
      // a longer animated demo: a sample round acted out on a mini dial
      const demo = [{ v:12, c:'#2f6fe0', a:'🐧', n:'Mom' }, { v:78, c:'#e3262e', a:'🦊', n:'Dad' }, { v:91, c:'#2fa65a', a:'🐯', n:'Kate' }, { v:30, c:'#f2a900', a:'🐙', n:'LJ' }];
      const avg = demo.reduce((t, d) => t + d.v, 0) / demo.length;
      const nd = demo.map((d, k) => ({ v:d.v, color:d.c, label:d.a, cls:'nd dn' + k }));
      nd.push({ v:66, color:'#f4b400', label:'👥', cls:'nd pin dpin' }, { v:avg, color:'#ffd23a', label:'👥', cls:'nd avgn davg' });
      st.innerHTML = `<div class="hotintro"><div class="hi-title"><span>🌶️</span><h1>Hot Takes</h1><p>Wavelength 2 · how to play</p></div>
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
    if(ph === 'intro'){
      Snd.play('start', .5);
      st.innerHTML = `<div class="intro" style="--c:${g.color}"><span class="bigicon">${g.icon}</span><h1>${g.name}</h1><ol>${g.rules.map((r, i) => `<li style="animation-delay:${.6 + i * .5}s">${r}</li>`).join('')}</ol>${timerHtml()}</div>`;
      return;
    }
    if(ph === 'mlt_q'){
      const m = S.mlt, tw = m.twist || '';
      st.innerHTML = `${head('')}${tw ? `<div class="twist">${tw.includes('exposed') ? '👀 EXPOSED ROUND: everyone sees your vote' : ''}${tw.includes('double') ? ' · ⭐ DOUBLE POINTS' : ''}${tw.includes('least') ? '🔄 LEAST LIKELY round' : ''}</div>` : ''}
        <div class="qcard pop">${esc(m.q)}</div>${timerHtml()}<div id="who"></div>`;
      if(tw) Snd.play('ding', .6);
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
      Snd.drum(1500); setTimeout(() => { Snd.play('crowd', .5); confetti(st, 40); }, 2400 + rows.length * 250);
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
      if(r){ Snd.drum(900); setTimeout(() => { Snd.play(q.sweep ? 'cheer' : 'crowd', .6); if(q.sweep) confetti(st, 50); }, 1000); }
      else update(st);
      return;
    }
    if(ph === 'quip_break'){
      st.innerHTML = `<div class="intro" style="--c:${GAMES.quip.color}"><span class="bigicon">⭐</span><h1>Round ${S.quip.next}</h1><p class="sub big">DOUBLE POINTS, but answers can only be 3 WORDS. ✂️</p></div>`;
      Snd.play('ding', .7); return;
    }
    if(ph === 'quip_fw'){
      st.innerHTML = `${head('FINAL ROUND: everyone answers', '')}<div class="qcard pop">${esc(S.quip.final)}</div>${timerHtml()}<div id="who"></div>`;
      Snd.play('start', .4); update(st); return;
    }
    if(ph === 'quip_fv' || ph === 'quip_fr'){
      const q = S.quip, r = ph === 'quip_fr', max = r ? Math.max(1, ...Object.values(q.tally || {}), 1) : 1;
      st.innerHTML = `${head('FINAL ROUND', '')}<div class="qcard small">${esc(q.final)}</div>
        <div class="agrid">${q.answers.map(a => { const pid = r ? q.authors[a.i] : null, p = pid && P(pid), n = r ? (q.tally[pid] || 0) : 0, win = r && q.winners.includes(pid);
          return `<div class="acard ${win ? 'win' : ''}" style="${p ? `--c:${p.color}` : ''};animation-delay:${a.i * .08}s"><span class="anum">${a.i + 1}</span><p>${esc(a.text)}</p>${r ? `<div class="aby">${av(p)}<b>${esc(p ? p.name : '')}</b>${n ? `<span class="votes">+${n * 100}</span>` : ''}</div>` : ''}</div>`; }).join('')}</div>
        ${r ? '' : timerHtml() + '<p class="sub">Vote for your favourite on your phone (not your own!)</p>'}`;
      if(r){ Snd.drum(1000); setTimeout(() => { Snd.play('cheer', .7); confetti(st, 60); }, 1100); }
      return;
    }
    if(ph.startsWith('imp_')){
      const i = S.imp;
      const modeTxt = KIND.imp[i.mode] || '';
      if(ph === 'imp_show'){
        st.innerHTML = `${head('Look at your phone, secretly!', '')}<div class="catcard pop"><small>Category</small><b>${esc(i.cat)}</b></div>${modeTxt ? `<div class="twist">${modeTxt}</div>` : ''}<p class="sub">Hold the card on your phone to see your word. Don't let anyone peek!</p>${timerHtml()}`;
        Snd.play('ding', .5); return;
      }
      if(ph === 'imp_talk'){
        st.innerHTML = `${head(i.mode === 'silent' ? '🤐 Act it out!' : 'Clue time!', `<p class="sub">${i.mode === 'silent' ? 'Go around in this order. ACT OUT a clue about the secret word. No words, no sounds!' : 'Go around in this order. Say ONE word about the secret word. Not too obvious… the imposter is listening!'}</p>`)}
          <div class="catcard small"><small>Category</small><b>${esc(i.cat)}</b></div>
          <div class="order">${i.order.map((pid, k) => { const p = P(pid); return p ? `<div class="ord" style="--c:${p.color};animation-delay:${k * .12}s"><span class="on">${k + 1}</span>${av(p)}<b>${esc(p.name)}</b></div>` : ''; }).join('')}</div>${timerHtml()}`;
        return;
      }
      if(ph === 'imp_vote'){
        st.innerHTML = `${head('Who is the imposter?', `<p class="sub">Vote on your phone. Argue out loud! ${i.n_imps > 1 ? '(There are 2!)' : ''}</p>`)}${timerHtml()}<div id="who"></div>`;
        Snd.play('ding', .5); update(st); return;
      }
      if(ph === 'imp_r'){
        const r = i.res, max = Math.max(1, ...Object.values(r.tally));
        const rows = S.players.filter(p => r.tally[p.pid]).sort((a, b) => r.tally[b.pid] - r.tally[a.pid]);
        const caught = r.caught.length > 0;
        st.innerHTML = `${head('', '')}<div class="bars">${rows.map((p, k) => `<div class="bar" style="--c:${p.color};--w:${r.tally[p.pid] / max * 100}%;animation-delay:${.4 + k * .2}s">${av(p)}<b>${esc(p.name)}</b><i></i><span>${r.tally[p.pid]}</span></div>`).join('')}</div>
          <div class="impreveal" style="animation-delay:2.6s"><small>The ${i.imps.length > 1 ? 'imposters were' : i.mode === 'undercover' ? 'undercover player was' : 'imposter was'}…</small>
            <div class="imps">${i.imps.map(pid => `<div>${av(P(pid), 'huge')}<b>${esc((P(pid) || {}).name)}</b></div>`).join('')}</div>
            <div class="verdict ${caught ? 'good' : 'bad'}">${caught ? (i.imps.length > 1 && r.caught.length < i.imps.length ? 'ONE CAUGHT!' : 'CAUGHT!') : 'ESCAPED! +300'}</div>
            <p class="sub">Secret word: <b>${esc(i.word)}</b>${i.alt ? ` · undercover word: <b>${esc(i.alt)}</b>` : ''}</p></div>`;
        Snd.drum(2400); setTimeout(() => { Snd.play(caught ? 'cheer' : 'fail', .7); if(caught) confetti(st, 40); }, 2600);
        return;
      }
      if(ph === 'imp_guess' || ph === 'imp_gr'){
        const gr = ph === 'imp_gr', who = P((i.guess || {}).pid || (i.res.caught || [])[0]);
        st.innerHTML = `${head(gr ? '' : `${esc(who ? who.name : 'The imposter')} gets ONE guess to steal 200 points…`, '')}
          <div class="opts">${i.options.map(w => `<span class="opt ${gr && w === i.word ? 'right' : ''} ${gr && i.guess && w === i.guess.word && w !== i.word ? 'wrong' : ''}">${esc(w)}</span>`).join('')}</div>
          ${gr ? `<div class="verdict ${i.guess_ok ? 'bad' : 'good'}">${!i.guess ? 'No guess! The crew wins.' : i.guess_ok ? `${esc(who.name)} guessed it! +200` : `Wrong! It was ${esc(i.word)}`}</div>` : timerHtml()}`;
        if(gr) Snd.play(i.guess_ok ? 'fail' : 'cheer', .6);
        return;
      }
    }
    if(ph.startsWith('wave_')){
      const w = S.wave, ps = P(w.psychic), labels = `<div class="dlabels"><span>⬅ ${esc(w.left)}</span><span>${esc(w.right)} ➡</span></div>`;
      const who = ps ? `<div class="psy" style="--c:${ps.color}">${av(ps)}<b>${esc(ps.name)}</b><span>is the Psychic 🔮</span></div>` : '';
      if(ph === 'wave_clue'){
        st.innerHTML = `${head('')}${kindBanner('wave', w.kind)}${who}<div class="dialwrap pop">${Dial.svg({ cover:'closed', id:'tv', kind:w.kind })}${labels}</div><p class="sub">${esc(ps ? ps.name : '')} is thinking of a clue…</p>${timerHtml()}`;
        Snd.play('ding', .5); return;
      }
      if(ph === 'wave_guess'){
        const lv = w.kind === 'live' ? S.players.filter(p => p.pid !== w.psychic && !p.late).map(p => ({ v:50, color:p.color, label:p.avatar, cls:'nd lv lv-' + p.pid })) : [];
        st.innerHTML = `${head('')}${kindBanner('wave', w.kind)}<div class="wgrid"><div class="dialwrap">${Dial.svg({ cover:'closed', id:'tv', kind:w.kind, needles:lv })}${labels}</div>
          <div class="wside">${who}<div class="clue">${[...w.clue].map((c, i) => `<span style="animation-delay:${.3 + i * .05}s">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('')}</div>
          <p class="sub">${w.kind === 'live' ? 'Drag your needle. Everyone can see it! Argue it out!' : 'Spin the dial on your phone!'}</p>${timerHtml()}</div></div><div id="who"></div>`;
        Snd.play('start', .5); update(st); return;
      }
      if(ph === 'wave_r'){
        const ids = Object.keys(w.guesses);
        const needles = ids.map((pid, k) => { const p = P(pid); return p ? { v:w.guesses[pid], color:p.color, label:p.avatar, cls:'nd n' + k } : null; }).filter(Boolean);
        const rows = ids.map(pid => P(pid)).filter(Boolean).sort((a, b) => (w.pts[b.pid] || 0) - (w.pts[a.pid] || 0));
        st.innerHTML = `${head('')}${kindBanner('wave', w.kind)}<div class="wgrid"><div class="dialwrap">${Dial.svg({ cover:'closed', target:w.target, id:'tv', needles, kind:w.kind })}${labels}</div>
          <div class="wside"><div class="clue small">${esc(w.clue)}</div><div class="wpts">${rows.map(p => `<div class="wrow" data-pid="${p.pid}" style="--c:${p.color}">${av(p)}<b>${esc(p.name)}</b><span class="${w.pts[p.pid] >= 200 && (w.kind !== 'double' || w.pts[p.pid] === 400) ? 'bull' : ''}">${w.pts[p.pid] ? '+' + w.pts[p.pid] : 'miss'}</span></div>`).join('')}
          ${ps ? `<div class="wrow psyrow" style="--c:${ps.color}">${av(ps)}<b>${esc(ps.name)} 🔮</b><span>+${w.ppts}</span></div>` : ''}</div></div></div>`;
        Snd.drum(1000);
        later(1000, () => { const c = st.querySelector('.cover'); c && c.classList.add('open'); Snd.tone(300, .4, 'sawtooth', .05); });
        ids.forEach((pid, k) => later(2300 + k * 700, () => {
          const n = st.querySelector('.n' + k); n && n.classList.add('in'); Snd.tone(500 + (w.pts[pid] || 0) * 3, .12, 'triangle', .07);
          const r = st.querySelector(`.wrow[data-pid="${pid}"]`); r && r.classList.add('in');
        }));
        later(2300 + ids.length * 700, () => { const r = st.querySelector('.psyrow'); r && r.classList.add('in');
          if(Object.values(w.pts).some(x => x === 200)){ Snd.play('cheer', .7); confetti(st, 50); } else Snd.play('crowd', .5); });
        return;
      }
    }
    if(ph.startsWith('hot_')){
      const h = S.hot, tp = P(h.target);
      const banner = h.kind === 'guess' && tp ? `<div class="twist">🎯 GUESS SOMEONE: where will ${esc(tp.name)} put their needle?</div>` : kindBanner('hot', h.kind);
      if(ph === 'hot_q'){
        const lv = S.players.filter(p => !p.late).map(p => ({ v:50, color:p.color, label:p.avatar, cls:'nd lv lv-' + p.pid }));
        st.innerHTML = `${head('')}${banner}<div class="qcard hot pop">“${esc(h.take)}”</div>
          <div class="dialwrap hotdial">${Dial.svg({ id:'tv', needles:h.kind === 'live' ? lv : [] })}${HOTL}</div>${timerHtml()}<div id="who"></div>`;
        update(st); return;
      }
      if(ph === 'hot_r'){
        const r = h.res, ids = Object.keys(h.ops);
        const needles = ids.map((pid, k) => { const p = P(pid); return p ? { v:h.ops[pid], color:p.color, label:p.avatar, cls:'nd n' + k + (pid === h.target ? ' tgt' : '') } : null; }).filter(Boolean);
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
          <div class="wpts">${rows.map(p => `<div class="wrow" data-pid="${p.pid}" style="--c:${p.color}">${av(p)}<b>${esc(p.name)}</b><span class="${r.pts[p.pid] >= 200 ? 'bull' : ''}">${r.pts[p.pid] ? '+' + r.pts[p.pid] : 'miss'}</span></div>`).join('')}</div></div></div>`;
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
        st.innerHTML = `${head('')}${dbl}<div class="qcard fact pop">${fact()}</div><p class="sub">Write a believable LIE on your phone. Fool everyone!</p>${timerHtml()}<div id="who"></div>`;
        Snd.play('ding', .5); update(st); return;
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
            <div class="stamp" style="animation-delay:${o.truth ? 1.6 : 1.3}s">${o.truth ? `THE TRUTH ✓ <small>+${(f.kind === 'stakes' ? 400 : 200) * f.mult} each</small>` : `LIE! by ${o.authors.map(a => esc((P(a) || {}).name)).join(' & ')} <small>+${100 * f.mult * o.pickers.length}${f.kind === 'stakes' ? ' · fooled −200' : ''}</small>`}</div></div>`;
          Snd.tone(220, .3, 'triangle', .06);
          later(o.truth ? 1600 : 1300, () => { if(o.truth){ Snd.play('cheer', .7); confetti(st, 40); const b = st.querySelector('#ffact .blank'); if(b){ b.textContent = f.truth; b.classList.add('filled'); } } else Snd.play('fail', .45); });
        }));
        return;
      }
    }
    if(ph === 'scores'){
      const rows = [...S.players].sort((a, b) => b.score - a.score);
      st.innerHTML = `<div class="scores"><h1>${g ? g.icon + ' ' + g.name : ''}: scores</h1><div class="board">${rows.map((p, k) => `<div class="srow" style="--c:${p.color};animation-delay:${k * .12}s"><span class="rk">${k + 1}</span>${av(p)}<b>${esc(p.name)}</b><em>${p.last ? '+' + p.last : ''}</em><span class="pts">${p.score}</span></div>`).join('')}</div>${timerHtml()}</div>`;
      Snd.play('crowd', .5); return;
    }
    if(ph === 'podium'){
      const rows = [...S.players].sort((a, b) => b.score - a.score);
      const pod = [1, 0, 2].map(k => rows[k] ? `<div class="pod p${k + 1}" style="--c:${rows[k].color}">${av(rows[k], 'huge')}<b>${esc(rows[k].name)}</b><span>${rows[k].score}</span><div class="blk">${k + 1}</div></div>` : '').join('');
      st.innerHTML = `<div class="podium"><h1>🏆 Party champion 🏆</h1><div class="pods">${pod}</div><div class="rest">${rows.slice(3).map((p, k) => `<span>${k + 4}. ${p.avatar} ${esc(p.name)} · ${p.score}</span>`).join('')}</div></div>`;
      Snd.fanfare(); setTimeout(() => { Snd.play('cheer', .9); confetti(st, 120); }, 700);
      return;
    }
  }
  function reveal(pid, n, voters, sweep, side){
    const p = P(pid); if(!p) return '';
    return `<div class="by" style="--c:${p.color}">${av(p)}<b>${esc(p.name)}</b><span class="votes">${n} vote${n === 1 ? '' : 's'}</span></div>
      <div class="vchips">${voters.map(v => av(P(v), 'tiny')).join('')}</div>${sweep ? '<div class="sweep">CLEAN SWEEP!</div>' : ''}`;
  }
  // small live changes (who has voted) without rebuilding the screen
  function update(st){
    const ph = S.phase;
    if(ph === 'lobby' || ph === 'menu'){
      const pl = $('#plist'); if(!pl) return;
      const h3 = $('.lright h3'); if(h3 && ph === 'lobby') h3.textContent = `Players (${S.players.length}/12)`;
      const hint = $('.lleft .hint'); if(hint) hint.textContent = S.players.length < 3 ? 'Need at least 3 players to start.' : 'Host: click a game to start it.';
      const rows = ph === 'menu' ? [...S.players].sort((a, b) => b.score - a.score) : S.players;
      const sig = JSON.stringify(rows.map(p => [p.pid, p.avatar, p.color, p.score, p.online]));
      if(pl.dataset.sig === sig) return; pl.dataset.sig = sig;
      pl.innerHTML = rows.map((p, k) => `<div class="prow ${p.online ? '' : 'off'}" style="--c:${p.color}">${ph === 'menu' ? `<span class="rk">${k + 1}</span>` : ''}${av(p)}<b>${esc(p.name)}</b>${ph === 'menu' ? `<span class="pts">${p.score}</span>` : (p.bot ? '<small>bot</small>' : '')}</div>`).join('') || '<p class="hint">Scan the code to join!</p>';
      if(!pl._n || pl._n < rows.length) Snd.pop(); pl._n = rows.length;
      return;
    }
    const liveSrc = ph === 'wave_guess' && S.wave.kind === 'live' ? S.wave.live : ph === 'hot_q' && S.hot.kind === 'live' ? S.hot.live : null;
    if(liveSrc){
      const merged = Object.assign({}, liveSrc);
      for(const [pid, v] of Object.entries(merged)){ const n = st.querySelector('.lv-' + pid); if(n){ n.style.setProperty('--rot', ((v - 50) * 1.8).toFixed(1) + 'deg'); n.classList.add('in'); n.classList.toggle('locked', (S.wave ? S.wave.guessed : S.hot.done).includes(pid)); } }
    }
    const who = $('#who'); if(!who) return;
    let done = [];
    if(ph === 'mlt_q') done = S.mlt.voted;
    else if(ph === 'quip_w' || ph === 'quip_fw') done = S.quip.done;
    else if(ph === 'quip_v') done = S.quip.voted.concat(S.quip.authors);
    else if(ph === 'imp_vote') done = S.imp.voted;
    else if(ph === 'wave_guess') done = S.wave.guessed;
    else if(ph === 'hot_q') done = S.hot.done;
    else if(ph === 'fib_w') done = S.fib.done;
    else if(ph === 'fib_v') done = S.fib.voted;
    const sig = done.join();
    if(who.dataset.sig === sig) return;
    if(who.dataset.sig !== undefined && done.length > (who.dataset.sig ? who.dataset.sig.split(',').length : 0)) Snd.pop();
    who.dataset.sig = sig; who.innerHTML = pills(done);
  }
  function confetti(host, n){
    const cols = ['#ffd23a', '#ff5a5f', '#4fc3f7', '#7ee081', '#c77dff', '#ffffff'];
    for(let i = 0; i < n; i++){
      const c = document.createElement('i'); c.className = 'conf';
      c.style.left = Math.random() * 100 + '%'; c.style.background = cols[i % cols.length];
      c.style.animationDelay = Math.random() * .6 + 's'; c.style.animationDuration = 2.2 + Math.random() * 1.6 + 's';
      c.style.setProperty('--x', (Math.random() - .5) * 30 + 'vw'); c.style.setProperty('--r', Math.random() * 720 + 'deg');
      host.appendChild(c); setTimeout(() => c.remove(), 4400);
    }
  }
  function react(m){
    const p = P(m.pid), el = document.createElement('div'); el.className = 'rfly';
    const lft = Math.random() < .5;
    el.style[lft ? 'left' : 'right'] = (1 + Math.random() * 12) + '%';
    el.style.setProperty('--dx', ((Math.random() - .5) * 10).toFixed(1) + 'vw');
    el.innerHTML = `<span>${esc(m.e)}</span>${p ? `<small style="background:${p.color}">${esc(p.name)}</small>` : ''}`;
    document.body.appendChild(el); setTimeout(() => el.remove(), 3600);
    Snd.pop();
  }
  return { build, render, tick, react };
})();

/* ================================================================== PHONE */
const Phone = (() => {
  let shown = '', draft = {}, holding = false;
  function render(){
    const root = $('#app');
    if(!me || !S || !P(me)){
      if(shown === 'join') return; shown = 'join';
      root.innerHTML = `<div class="pwrap center"><img src="../assets/sc-logo.webp" class="plogo" alt=""><h1 class="logo small">SCODE <b>Party</b></h1>
        <p class="muted">Room <b>${esc(code || '')}</b></p><form id="jf" class="stack"><input id="jn" maxlength="14" placeholder="Your name" autocomplete="off" enterkeyhint="go"><button class="btn big">Join the party</button></form><small class="pow">Made and powered by SCODE</small></div>`;
      $('#jf').onsubmit = e => { e.preventDefault(); Snd.unlock(); const n = $('#jn').value.trim(); if(n) Net.send({ t:'join', code, name:n }); };
      return;
    }
    const p = P(me), y = S.you || {}, ph = S.phase;
    const key = ph + '|' + (S.round || '') + '|' + (S.quip ? S.quip.idx : '') + '|' + JSON.stringify(y) + '|' + (S.wave ? S.wave.round : '') + '|' + (ph === 'lobby' || ph === 'menu' ? JSON.stringify(S.players.map(q => [q.avatar, q.color])) : '');
    if(key === shown) return;
    const activeInput = document.activeElement && document.activeElement.tagName === 'TEXTAREA';
    if(activeInput && ph === shown.split('|')[0] && (ph === 'quip_w' || ph === 'quip_fw')) return;
    const activeField = document.activeElement && document.activeElement.tagName === 'INPUT';
    if(activeField && ph === shown.split('|')[0] && (ph === 'wave_clue' || ph === 'fib_w')) return;     // don't wipe what they're typing
    if(ph !== shown.split('|')[0] || (S.wave && !shown.includes('|' + S.wave.round))) Phone._dv = null;
    shown = key;
    root.innerHTML = `<div class="ptop" style="--c:${p.color}">${av(p)}<b>${esc(p.name)}</b><span class="pscore">${p.score}</span></div><div class="pbody" id="pb"></div><div class="rbar" id="rbar"></div>`;
    const pb = $('#pb');
    $('#rbar').innerHTML = (S.reactions || []).map(e => `<button data-r="${e}">${e}</button>`).join('');
    $('#rbar').querySelectorAll('[data-r]').forEach(b => b.onclick = () => { Net.send({ t:'react', e:b.dataset.r }); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); try{ navigator.vibrate && navigator.vibrate(12); }catch(e){} });
    if(p.late && !['lobby', 'menu', 'scores', 'podium', 'intro'].includes(ph)){ pb.innerHTML = look('You joined mid-game', 'You\'ll play from the next game. Watch the TV!'); return; }

    if(ph === 'lobby' || ph === 'menu'){
      const taken = new Set(S.players.filter(q => q.pid !== me).map(q => q.avatar)), takenC = new Set(S.players.filter(q => q.pid !== me).map(q => q.color));
      pb.innerHTML = `<h2>You're in! 🎉</h2><p class="muted">Pick your look while everyone joins.</p>
        <div class="avgrid">${S.avatars.map(a => `<button data-a="${a}" class="${a === p.avatar ? 'sel' : ''}" ${taken.has(a) ? 'disabled' : ''}>${a}</button>`).join('')}</div>
        <div class="colgrid">${S.colors.map(c => `<button data-c="${c}" style="background:${c}" class="${c === p.color ? 'sel' : ''}" ${takenC.has(c) ? 'disabled' : ''}></button>`).join('')}</div>
        <div class="waitcard">⏳ Waiting for the host to pick a game…</div>`;
      pb.querySelectorAll('[data-a]').forEach(b => b.onclick = () => Net.send({ t:'profile', avatar:b.dataset.a }));
      pb.querySelectorAll('[data-c]').forEach(b => b.onclick = () => Net.send({ t:'profile', color:b.dataset.c }));
      return;
    }
    if(ph === 'intro'){ const g = GAMES[S.game]; pb.innerHTML = `<div class="gintro" style="--c:${g.color}"><span>${g.icon}</span><h2>${g.name}</h2><p>${g.rules.map(esc).join('<br><br>')}</p></div>`; return; }
    if(ph === 'mlt_q'){
      pb.innerHTML = `<p class="qsmall">${esc(S.mlt.q)}</p>${timer()}<div class="vlist">${S.players.filter(q => !q.late).map(q => `<button data-v="${q.pid}" class="${y.voted === q.pid ? 'sel' : ''}" style="--c:${q.color}">${av(q)}<b>${esc(q.name)}${q.pid === me ? ' (you)' : ''}</b></button>`).join('')}</div>`;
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
      pb.innerHTML = `<p class="muted">FINAL ROUND</p><div class="qbig">${esc(S.quip.final)}</div>${timer()}<form id="af" class="stack"><textarea id="at" maxlength="80" rows="3" placeholder="Your answer…">${esc(draft.final || '')}</textarea><button class="btn big">Send</button></form>`;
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
          <p class="muted center">${ph === 'imp_show' ? 'Memorise it. Keep your screen hidden!' : i.mode === 'silent' ? '🤐 ACT OUT your clue when it\'s your turn. No words!' : 'Say ONE word clue when it\'s your turn.'}</p>`;
        const sec = $('#sec');
        const on = e => { e.preventDefault(); sec.classList.add('open'); try{ navigator.vibrate && navigator.vibrate(20); }catch(x){} }, off = () => sec.classList.remove('open');
        sec.addEventListener('pointerdown', on); sec.addEventListener('pointerup', off); sec.addEventListener('pointerleave', off); sec.addEventListener('pointercancel', off);
        sec.addEventListener('contextmenu', e => e.preventDefault());
        return;
      }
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
      pb.innerHTML = look('👀 Look at the TV!', '');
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
      pb.innerHTML = look('👀 Look at the TV!', 'The dial is about to open…'); return;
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
      pb.innerHTML = look('👀 Look at the TV!', 'Who\'s the spiciest?'); return;
    }
    if(ph.startsWith('fib_')){
      const f = S.fib, fact = esc(f.fact).replace('____', '<span class="blank">&nbsp;</span>');
      if(ph === 'fib_w'){
        if(y.lie){ pb.innerHTML = look('Lie locked in 🤥', `“${esc(y.lie)}”<br>Now look innocent.`); return; }
        pb.innerHTML = `${kindBanner('fib', f.kind)}<div class="qbig fact">${fact}</div>${timer()}<form id="lf" class="stack"><input id="li" maxlength="40" placeholder="A believable fake answer" autocomplete="off" enterkeyhint="send"><button class="btn big">Send my lie</button></form>
          <p class="muted center">Tip: sound boring and believable, not funny. Or go funny and hope people laugh-pick it.</p>`;
        $('#lf').onsubmit = e => { e.preventDefault(); const v = $('#li').value.trim(); if(v){ Net.send({ t:'lie', text:v }); tap(); } };
        return;
      }
      if(ph === 'fib_v'){
        pb.innerHTML = `${kindBanner('fib', f.kind)}<p class="qsmall">Which one is the TRUTH?</p>${timer()}<div class="vlist">${f.opts.map(o => { const mine = (y.mine || []).includes(o.i);
          return `<button data-i="${o.i}" class="${y.voted === o.i ? 'sel' : ''}" ${mine ? 'disabled' : ''}><b>${esc(o.text)}</b>${mine ? '<small>your lie</small>' : ''}</button>`; }).join('')}</div>`;
        pb.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { Net.send({ t:'vote', i:+b.dataset.i }); tap(); });
        return;
      }
      pb.innerHTML = look('👀 Look at the TV!', 'Who got fooled?'); return;
    }
    if(ph === 'scores' || ph === 'podium'){
      const rows = [...S.players].sort((a, b) => b.score - a.score), k = rows.findIndex(q => q.pid === me) + 1;
      pb.innerHTML = `<div class="rankcard" style="--c:${p.color}"><small>${ph === 'podium' ? 'Final position' : 'You\'re in'}</small><b>${k}${['st', 'nd', 'rd'][k - 1] || 'th'}</b><span>${p.score} points${p.last && ph === 'scores' ? ` · +${p.last} this game` : ''}</span></div>`;
      return;
    }
    pb.innerHTML = look('👀 Look at the TV!', '');
  }
  function look(a, b){ return `<div class="lookcard"><b>${a}</b><span>${b}</span></div>`; }
  function timer(){ return S.deadline ? `<div class="ptimer"><i id="pt" style="width:${Math.min(100, left() / 25 * 100)}%"></i></div>` : ''; }
  function tap(){ try{ navigator.vibrate && navigator.vibrate(18); }catch(e){} Snd.pop(); }
  function tick(){ const t = $('#pt'); if(t && S && S.deadline){ const tot = t._tot || (t._tot = Math.max(1, left())); t.style.width = (left() / tot * 100) + '%'; } }
  return { render, tick, _dv:null, _gv:null };
})();

['gesturestart', 'gesturechange'].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive:false }));
boot();
