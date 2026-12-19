/* SCODE Party: the TV (host) and the phones. One file, no build step. */
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const store = { get(k, d){ try{ const v = localStorage.getItem('party:' + k); return v ? JSON.parse(v) : d; }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem('party:' + k, JSON.stringify(v)); }catch(e){} }, del(k){ try{ localStorage.removeItem('party:' + k); }catch(e){} } };
const GAMES = {
  mlt:{ name:'Most Likely To', icon:'👉', color:'#ff5a5f', blurb:'Vote for who fits best. Guess with the crowd to score.',
    rules:['A question pops up: “Who\'s most likely to…?”', 'Vote for a player on your phone (yes, you can vote for yourself).', 'Pick the crowd\'s choice to score. Watch for EXPOSED rounds!'] },
  quip:{ name:'Quip Clash', icon:'⚡', color:'#ffb000', blurb:'Funny answers go head to head. Everyone votes.',
    rules:['You get two prompts on your phone. Write something funny.', 'Answers battle on the TV. Everyone else votes for the best one.', 'Win every vote for a CLEAN SWEEP. Round 2 is double points.'] },
  imp:{ name:'Imposter', icon:'🕵️', color:'#2fb5a8', blurb:'Everyone has the secret word… except the imposter.',
    rules:['Hold your phone to see the secret word. Keep it hidden!', 'Go around the room: each say ONE word that hints at it.', 'Vote out the imposter. Caught imposters get one guess to steal points.'] },
};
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

/* ------------------------------------------------------------------ sound */
const Snd = (() => {
  let on = false, ctx = null; const a = {};
  const files = { cheer:'cheer', crowd:'crowd', start:'start', ding:'radio', fail:'crash2' };
  function unlock(){ if(on) return; on = true; for(const k in files){ a[k] = new Audio(`../assets/sounds/${files[k]}.mp3`); a[k].preload = 'auto'; } try{ ctx = new (window.AudioContext || window.webkitAudioContext)(); }catch(e){} }
  function play(k, v = .7){ if(!on || !a[k]) return; try{ const s = a[k].cloneNode(); s.volume = v * .6; s.play().catch(() => {}); }catch(e){} }
  function tone(f = 880, d = .09, type = 'square', vol = .05){ if(!on || !ctx) return; try{ const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, ctx.currentTime); g.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + d); o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + d + .02); }catch(e){} }
  function drum(ms = 1600){ if(!on || !ctx) return; const t0 = ctx.currentTime; for(let i = 0; i < ms / 70; i++) setTimeout(() => tone(90 + Math.random() * 30, .06, 'triangle', .08), i * 70); }
  function fanfare(){ [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, .18, 'sawtooth', .04), i * 130)); }
  function pop(){ tone(660 + Math.random() * 300, .07, 'sine', .07); }
  return { unlock, play, tone, drum, fanfare, pop, get on(){ return on; } };
})();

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
  let shown = '', lastT = -1, revealT = 0;
  function build(){
    document.body.className = 'tv';
    $('#app').innerHTML = `<div class="tvbg"><i></i><i></i><i></i></div><div id="stage" class="stage"></div>
      <div class="hostbar" id="hostbar"></div><div class="tvfoot"><img src="../assets/sc-logo.webp" alt=""><span>SCODE Party · Made and powered by SCODE</span><b id="tvcode"></b></div>
      <div class="gate" id="gate"><button class="btn big">Click to start (with sound)</button></div>`;
    $('#gate').onclick = () => { Snd.unlock(); $('#gate').remove(); };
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
    host();
    const key = S.phase + '|' + (S.round || '') + '|' + (S.quip ? S.quip.idx : '') + '|' + (S.game || '');
    const st = $('#stage');
    if(key !== shown){ shown = key; lastT = -1; st.innerHTML = ''; st.className = 'stage ph-' + S.phase; enter(st); }
    else update(st);
  }
  function timerHtml(){ return S.deadline ? `<div class="tring" id="tring"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/><circle id="tarc" cx="20" cy="20" r="17"/></svg><b id="tnum"></b></div>` : ''; }
  function tick(){
    const n = $('#tnum'); if(!n || !S || !S.deadline) return;
    const l = left(); n.textContent = l;
    const arc = $('#tarc'); if(arc){ const tot = arc._tot || (arc._tot = Math.max(1, l)); arc.style.strokeDashoffset = (106.8 * (1 - l / tot)).toFixed(1); }
    const ring = $('#tring'); if(ring) ring.classList.toggle('hot', l <= 5);
    if(l <= 5 && l !== lastT && l > 0 && /_q$|_w$|_v$|_vote$|_fw$|_fv$|guess$/.test(S.phase)){ lastT = l; Snd.tone(l <= 3 ? 1320 : 880); }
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
      st.innerHTML = `${head('Answer your prompts on your phone!', `<p class="sub">${S.quip.mult > 1 ? '⭐ Round 2: DOUBLE POINTS' : 'Be funny. Be quick. Two prompts each.'}</p>`)}${timerHtml()}<div id="who"></div>`;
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
      st.innerHTML = `<div class="intro" style="--c:${GAMES.quip.color}"><span class="bigicon">⭐</span><h1>Round ${S.quip.next}</h1><p class="sub big">DOUBLE POINTS. New prompts are on your phones.</p></div>`;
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
      const modeTxt = i.mode === 'undercover' ? '🎭 UNDERCOVER: one of you has a DIFFERENT word and doesn\'t know it!' : i.mode === 'double' ? '👥 TWO IMPOSTERS this round, and they don\'t know each other!' : '';
      if(ph === 'imp_show'){
        st.innerHTML = `${head('Look at your phone, secretly!', '')}<div class="catcard pop"><small>Category</small><b>${esc(i.cat)}</b></div>${modeTxt ? `<div class="twist">${modeTxt}</div>` : ''}<p class="sub">Hold the card on your phone to see your word. Don't let anyone peek!</p>${timerHtml()}`;
        Snd.play('ding', .5); return;
      }
      if(ph === 'imp_talk'){
        st.innerHTML = `${head('Clue time!', `<p class="sub">Go around in this order. Say ONE word about the secret word. Not too obvious… the imposter is listening!</p>`)}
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
    const who = $('#who'); if(!who) return;
    let done = [];
    if(ph === 'mlt_q') done = S.mlt.voted;
    else if(ph === 'quip_w' || ph === 'quip_fw') done = S.quip.done;
    else if(ph === 'quip_v') done = S.quip.voted.concat(S.quip.authors);
    else if(ph === 'imp_vote') done = S.imp.voted;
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
    const key = ph + '|' + (S.round || '') + '|' + (S.quip ? S.quip.idx : '') + '|' + JSON.stringify(y) + '|' + (ph === 'lobby' || ph === 'menu' ? JSON.stringify(S.players.map(q => [q.avatar, q.color])) : '');
    if(key === shown) return;
    const activeInput = document.activeElement && document.activeElement.tagName === 'TEXTAREA';
    if(activeInput && ph === shown.split('|')[0] && (ph === 'quip_w' || ph === 'quip_fw')) return;     // don't wipe what they're typing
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
        <form id="af" class="stack"><textarea id="at" maxlength="80" rows="3" placeholder="Something funny…">${esc(draft[todo.id] || '')}</textarea><div class="row"><span class="muted" id="cc">0/80</span><button class="btn big grow">Send</button></div></form>`;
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
          <p class="muted center">${ph === 'imp_show' ? 'Memorise it. Keep your screen hidden!' : 'Say ONE word clue when it\'s your turn.'}</p>`;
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
  return { render, tick };
})();

['gesturestart', 'gesturechange'].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive:false }));
boot();
