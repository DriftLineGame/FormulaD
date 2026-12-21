/* SCODE Wordy: the TV table and the phone controller. Powered by SCODE. */
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const store = { get(k, d){ try{ const v = localStorage.getItem('wordy:' + k); return v ? JSON.parse(v) : d; }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem('wordy:' + k, JSON.stringify(v)); }catch(e){} }, del(k){ try{ localStorage.removeItem('wordy:' + k); }catch(e){} } };
const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);
let S = null, role = null, code = null, me = null, clockOff = 0;
const P = pid => S && S.players.find(p => p.pid === pid);
const left = () => S && S.deadline ? Math.max(0, (S.deadline - (Date.now() + clockOff)) / 1000) : null;
const av = (p, cls = '') => p ? `<span class="av ${cls}" style="--c:${p.color}">${p.avatar}</span>` : '';
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ------------------------------------------------------------------ cards */
function cardHTML(c, cls = '', extra = ''){
  if(!c) return `<div class="card empty ${cls}"></div>`;
  return `<div class="card ${c.l.length > 1 ? 'dbl' : ''} ${cls}" data-id="${c.id}" ${extra}><i>${c.p}</i><b>${c.l.length > 1 ? c.l.charAt(0) + '<s>' + c.l.slice(1).toLowerCase() + '</s>' : c.l}</b><u>${c.p}</u></div>`;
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

/* ------------------------------------------------------------------ dictionary cache (asks the server) */
const Dict = { cache:{}, pending:new Set(), t:null,
  ask(words){ words.forEach(w => { if(w && !(w in this.cache)) this.pending.add(w); }); clearTimeout(this.t);
    this.t = setTimeout(() => { if(this.pending.size){ Net.send({ t:'check', w:[...this.pending] }); this.pending.clear(); } }, 120); },
  ok(w){ return this.cache[w]; } };

/* ------------------------------------------------------------------ boot */
function boot(){
  const h = location.hash.replace('#', '');
  setTimeout(() => $('#splash').classList.add('out'), 1200);
  setTimeout(() => $('#splash').remove(), 1900);
  if(h === 'tv'){ role = 'tv'; document.body.className = 'tv'; TV.build(); Net.open(); }
  else if(h.startsWith('join/') || h.startsWith('play/')){ role = 'phone'; code = h.split('/')[1].toUpperCase(); document.body.className = 'phone'; const s = store.get('seat'); if(s && s.code === code) me = s.pid; Phone.render(); Net.open(); }
  else home();
}
function home(){
  document.body.className = 'home';
  $('#app').innerHTML = `<div class="homecard"><div class="hfan">${['W', 'O', 'R', 'D', 'Y'].map((l, i) => cardHTML({ id:i, l, p:[10, 2, 5, 5, 4][i] }, 'fan' + i)).join('')}</div>
    <h1>SCODE <b>Wordy</b></h1><p>The card word game. TV is the table, your phone is your hand.</p>
    <form id="hj" class="hjoin"><input id="hc" maxlength="4" placeholder="ROOM CODE" autocomplete="off" autocapitalize="characters"><button class="btn">Join</button></form>
    <button class="btn ghost" id="htv">Host on this screen (TV / laptop)</button><small class="pow">Powered by SCODE</small></div>`;
  $('#hj').onsubmit = e => { e.preventDefault(); const c = $('#hc').value.trim().toUpperCase(); if(c.length === 4){ location.hash = 'join/' + c; location.reload(); } };
  $('#htv').onclick = () => { location.hash = 'tv'; location.reload(); };
}
setInterval(() => { if(role === 'tv') TV.tick(); else if(role === 'phone') Phone.tick(); }, 200);
['gesturestart', 'gesturechange'].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive:false }));
let lastTouch = 0; document.addEventListener('touchend', e => { const n = Date.now(); if(n - lastTouch < 320) e.preventDefault(); lastTouch = n; }, { passive:false });

/* ================================================================== TV */
const TV = (() => {
  let shown = '', lastSeq = 0, revealTimers = [], animating = false;
  const later = (ms, fn) => revealTimers.push(setTimeout(fn, ms));
  function build(){
    $('#app').innerHTML = `<div class="felt"></div><div id="stage" class="stage"></div>
      <div class="hostbar" id="hostbar"></div><div class="tvmark"><img src="../assets/sc-logo.webp" alt=""><span>Powered by SCODE</span></div>`;
  }
  function seatPos(i, n){
    // seats around an oval; seat 0 at the bottom-left, going clockwise
    const a = Math.PI / 2 + (i + .5) / n * Math.PI * 2;
    return { x:50 + Math.cos(a) * 41, y:50 + Math.sin(a) * 33 };
  }
  function hostbar(){
    const hb = $('#hostbar'); if(!S) return;
    const ph = S.phase;
    hb.innerHTML = (ph === 'round_end' ? `<button data-h="next">${S.round >= S.rounds ? 'Final results ▶' : 'Next round ▶'}</button>` : '')
      + (ph === 'challenge' || ph === 'chal_r' ? '<button data-h="next">Skip ▶</button>' : '')
      + (ph !== 'lobby' ? '<button data-h="lobby">New game</button>' : '');
    hb.querySelectorAll('button').forEach(b => b.onclick = () => { if(b.dataset.h === 'lobby' && !confirm('End this game and go back to the lobby?')) return; Net.send({ t:b.dataset.h }); });
  }
  function render(prev){
    if(!S) return;
    hostbar();
    document.body.dataset.ph = S.phase;
    const st = $('#stage');
    const key = S.phase === 'play' || S.phase === 'challenge' || S.phase === 'chal_r' ? 'table' + S.round : S.phase + S.round;
    if(key !== shown){ shown = key; revealTimers.forEach(clearTimeout); revealTimers = []; enter(st); }
    if(shown.startsWith('table')) table(st, prev);
    else if(S.phase === 'lobby') lobbyUpdate(st);
  }
  function enter(st){
    const ph = S.phase;
    if(ph === 'lobby'){
      const url = location.origin + location.pathname.replace(/index\.html$/, '') + '#join/' + S.code;
      st.className = 'stage lobby';
      st.innerHTML = `<div class="lob-l"><div class="logo"><div class="lfan">${['W', 'O', 'R', 'D', 'Y'].map((l, i) => cardHTML({ id:i, l, p:[10, 2, 5, 5, 4][i] }, 'fan' + i)).join('')}</div><h1>SCODE <b>Wordy</b></h1></div>
          <div class="joinbox"><div id="qr" class="qr"></div><div><span>Grab your phone and join</span><b class="bigcode">${S.code}</b><small>${esc(url.replace(/^https?:\/\//, ''))}</small></div></div>
          <div class="settings" id="settings"></div></div>
        <div class="lob-r"><h3 id="pcount"></h3><div class="plist" id="plist"></div><button class="btn big" id="startbtn">Deal the cards</button><p class="hint" id="lhint"></p></div>`;
      try{ new QRCode($('#qr'), { text:url, width:170, height:170, colorDark:'#140c2e', colorLight:'#ffffff' }); }catch(e){ $('#qr').textContent = S.code; }
      $('#startbtn').onclick = () => Net.send({ t:'start' });
      lobbyUpdate(st); return;
    }
    if(ph === 'play' || ph === 'challenge' || ph === 'chal_r'){
      st.className = 'stage tablestage';
      st.innerHTML = `<div class="rbanner" id="rbanner"></div><div class="oval"></div><div id="seats"></div>
        <div class="tcenter"><div class="pile deckpile" id="deckpile"><div class="stack">${backHTML()}${backHTML()}${backHTML()}</div><span id="deckn"></span><label>Draw pile</label></div>
        <div class="pile discpile" id="discpile"><div id="disctop"></div><label>Discard</label></div></div>
        <div class="turnbar" id="turnbar"></div><div id="overlay"></div>`;
      lastSeq = Math.max(lastSeq, ...(S.events || []).filter(e => e.k !== 'deal' || e.round !== S.round).map(e => e.seq), 0);
      table(st, null, true);
      dealAnim();
      return;
    }
    if(ph === 'round_end'){ st.className = 'stage reveal'; reveal(st); return; }
    if(ph === 'game_over'){ st.className = 'stage final'; finale(st); return; }
  }
  /* ---------------- lobby */
  function lobbyUpdate(st){
    const pl = $('#plist'); if(!pl) return;
    $('#pcount').textContent = `Players (${S.players.length}/8)`;
    pl.innerHTML = S.players.map(p => `<div class="prow ${p.online ? '' : 'off'}" style="--c:${p.color}">${av(p)}<b>${esc(p.name)}</b></div>`).join('') || '<p class="hint">Scan the code to join!</p>';
    $('#startbtn').disabled = S.players.length < 2;
    $('#lhint').textContent = S.players.length < 2 ? 'Need at least 2 players.' : `${S.players.length} players ready. Deal when everyone's in!`;
    const s = S.settings, two = S.players.length === 2;
    const seg = (k, vals, lab) => `<div class="seg">${vals.map(v => `<button data-k="${k}" data-v="${v}" class="${s[k] === v ? 'on' : ''}">${lab(v)}</button>`).join('')}</div>`;
    $('#settings').innerHTML = `<div class="set"><span>Turn timer</span>${seg('timer', [0, 30, 60, 90], v => v ? v + 's' : 'Off')}</div>
      <div class="set"><span>Hints per round</span>${seg('hints', [0, 1, 2, 3, 4, 5], v => v)}</div>
      <div class="set ${two ? '' : 'dim'}"><span>2-player bonus</span>${seg('bonus', ['longest', 'most'], v => v === 'longest' ? 'Longest word' : 'Most words')}</div>
      <p class="setnote">Dictionary: ENABLE (172,823 words) · Challenges on · 8 rounds, 3 → 10 cards</p>`;
    $('#settings').querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const v = b.dataset.k === 'bonus' ? b.dataset.v : +b.dataset.v; Net.send({ t:'settings', s:{ [b.dataset.k]:v } }); });
  }
  /* ---------------- the table */
  function table(st, prev, first){
    const n = S.players.length;
    $('#rbanner').innerHTML = `<b>Round ${S.round}</b><span>of ${S.rounds}</span><em>${S.size} cards each</em>`;
    const seats = $('#seats');
    seats.innerHTML = S.players.map((p, i) => {
      const pos = seatPos(i, n), turn = S.turn === p.pid, out = S.out === p.pid, last = S.out && S.last_left.includes(p.pid);
      const fan = Array.from({ length:Math.min(p.cards, 11) }, (_, k) => `<i style="--r:${((k - (Math.min(p.cards, 11) - 1) / 2) * 7).toFixed(1)}deg"></i>`).join('');
      return `<div class="seat ${turn ? 'turn' : ''} ${out ? 'isout' : ''} ${p.online ? '' : 'off'}" data-pid="${p.pid}" style="left:${pos.x}%;top:${pos.y}%;--c:${p.color}">
        <div class="fan">${fan}</div>
        <div class="plate">${av(p)}<div><b>${esc(p.name)}</b><span>${p.score} pts</span></div>${S.dealer === p.pid ? '<em class="dealer">D</em>' : ''}</div>
        ${out ? '<div class="tag out">WENT OUT</div>' : last ? '<div class="tag last">LAST TURN</div>' : ''}
        ${p.laid.length ? `<div class="laid">${p.laid.map(w => `<div class="lword ${w.status}">${w.cards.map(c => cardHTML(c, 'mini')).join('')}</div>`).join('')}</div>` : ''}
      </div>`;
    }).join('');
    $('#deckn').textContent = S.deck;
    const dt = $('#disctop');
    if(!animating) dt.innerHTML = S.discard ? cardHTML(S.discard, 'big') : '';
    const cur = P(S.turn);
    const tb = $('#turnbar');
    if(S.phase === 'play' && cur){
      const what = S.step === 'draw' ? 'is drawing a card' : S.out ? 'is playing their last turn' : 'is thinking…';
      tb.innerHTML = `<div class="tb" style="--c:${cur.color}">${av(cur)}<b>${esc(cur.name)}</b><span>${what}</span>${S.deadline ? '<i class="tbtime"><em id="tbt"></em></i>' : ''}</div>`;
    } else tb.innerHTML = '';
    // pile glows when the current player is choosing
    $('#deckpile').classList.toggle('glow', S.phase === 'play' && S.step === 'draw');
    $('#discpile').classList.toggle('glow', S.phase === 'play' && S.step === 'draw');
    overlay();
    if(!first) playEvents();
  }
  async function dealAnim(){
    const ev = (S.events || []).find(e => e.k === 'deal' && e.round === S.round);
    if(!ev || S.events[S.events.length - 1].seq !== ev.seq){ lastSeq = Math.max(lastSeq, ...(S.events || []).map(e => e.seq), 0); return; }
    animating = true;
    const seats = [...document.querySelectorAll('.seat')], deck = $('#deckpile');
    seats.forEach(s => s.querySelector('.fan').style.opacity = 0);
    const n = Math.min(ev.size, 10);
    for(let r = 0; r < n; r++){
      for(const s of seats){ fly(deck, s.querySelector('.plate'), backHTML(), 380); await wait(Math.max(25, 160 / seats.length)); }
    }
    await wait(400);
    seats.forEach(s => { const f = s.querySelector('.fan'); f.style.opacity = 1; });
    $('#disctop').innerHTML = S.discard ? cardHTML(S.discard, 'big flipin') : '';
    animating = false;
    lastSeq = Math.max(lastSeq, ...S.events.map(e => e.seq));
  }
  function playEvents(){
    for(const e of S.events || []){
      if(e.seq <= lastSeq) continue;
      lastSeq = e.seq;
      const seat = document.querySelector(`.seat[data-pid="${e.pid}"] .plate`);
      if(e.k === 'draw' && seat){
        const from = e.src === 'discard' ? $('#discpile') : $('#deckpile');
        fly(from, seat, e.card ? cardHTML(e.card, 'big') : backHTML('big'), 650);
      } else if(e.k === 'discard' && seat){
        fly(seat, $('#discpile'), cardHTML(e.card, 'big'), 650, true);
      } else if(e.k === 'out'){
        const p = P(e.pid); banner(`${p ? p.avatar + ' ' + esc(p.name) : ''} IS OUT!`, 'Everyone else gets ONE last turn', p && p.color);
      } else if(e.k === 'challenge'){
        const p = P(e.pid); toast(`${p ? p.avatar + ' ' + esc(p.name) : 'Someone'} challenged <b>${esc(e.word.toUpperCase())}</b>!`);
      } else if(e.k === 'reshuffle') toast('The discard pile was shuffled back into the deck');
    }
  }
  function fly(fromEl, toEl, html, ms = 600, flip = false){
    if(!fromEl || !toEl) return;
    const a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect();
    const el = document.createElement('div'); el.className = 'flyer' + (flip ? ' flip' : ''); el.innerHTML = html;
    $('#fx').appendChild(el);
    const w = el.offsetWidth, h = el.offsetHeight;
    const x0 = a.left + a.width / 2 - w / 2, y0 = a.top + a.height / 2 - h / 2, x1 = b.left + b.width / 2 - w / 2, y1 = b.top + b.height / 2 - h / 2;
    const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 80;
    el.animate([
      { transform:`translate(${x0}px,${y0}px) rotate(-8deg) scale(.9)` },
      { transform:`translate(${mx}px,${my}px) rotate(6deg) scale(1.08)`, offset:.5 },
      { transform:`translate(${x1}px,${y1}px) rotate(0deg) scale(1)` }], { duration:ms, easing:'cubic-bezier(.45,.05,.3,1)', fill:'forwards' });
    setTimeout(() => el.remove(), ms + 40);
    if(toEl.closest && toEl.closest('#discpile')){ animating = true; setTimeout(() => { animating = false; $('#disctop') && ($('#disctop').innerHTML = S.discard ? cardHTML(S.discard, 'big land') : ''); }, ms); }
  }
  function banner(title, sub, color){
    const b = document.createElement('div'); b.className = 'bigbanner'; b.style.setProperty('--c', color || '#ff3d8b');
    b.innerHTML = `<b>${title}</b><span>${esc(sub)}</span>`; $('#fx').appendChild(b); setTimeout(() => b.remove(), 3600);
  }
  /* ---------------- challenge overlay */
  function overlay(){
    const o = $('#overlay'); if(!o) return;
    if(!S.chal){ o.innerHTML = ''; o.dataset.k = ''; return; }
    const c = S.chal, p = P(c.pid), k = S.phase + c.pid + c.words.length + (c.results ? 'r' : '');
    const words = c.words.map(w => { const ch = P(w.challenger);
      return `<div class="cword st-${w.status}" data-i="${w.i}">${w.cards.map(cd => cardHTML(cd)).join('')}<em>${w.pts} pts</em>${ch ? `<div class="chstamp" style="--c:${ch.color}">${ch.avatar} CHALLENGED!</div>` : ''}</div>`; }).join('');
    if(S.phase === 'challenge'){
      if(o.dataset.k === k){ o.querySelectorAll('.cword').forEach(el => { const w = c.words.find(x => x.i === +el.dataset.i); const ch = w && P(w.challenger);
        if(ch && !el.querySelector('.chstamp')) el.insertAdjacentHTML('beforeend', `<div class="chstamp" style="--c:${ch.color}">${ch.avatar} CHALLENGED!</div>`); });
        const r = o.querySelector('.resp'); if(r) r.innerHTML = respHTML(); return; }
      o.dataset.k = k;
      o.innerHTML = `<div class="chal"><h2>${av(p)} ${esc(p ? p.name : '')} ${c.going_out ? 'went out with' : 'laid down'}</h2><div class="cwords">${words}</div>
        <div class="chq">Anyone want to <b>CHALLENGE</b>? <i class="cring"><em id="cringn"></em></i></div><div class="resp">${respHTML()}</div></div>`;
      return;
    }
    if(S.phase === 'chal_r' && o.dataset.k !== k){
      o.dataset.k = k;
      o.innerHTML = `<div class="chal"><h2>📖 Checking the dictionary…</h2><div class="cwords">${words}</div><div class="verdicts" id="verdicts"></div></div>`;
      (c.results || []).forEach((r, i) => later(900 + i * 3000, () => {
        const loser = P(r.loser), el = o.querySelector(`.cword:nth-child(${c.words.findIndex(w => w.word === r.word) + 1})`);
        if(el){ el.classList.add(r.valid ? 'ok' : 'bad'); el.insertAdjacentHTML('beforeend', `<div class="verdict ${r.valid ? 'ok' : 'bad'}">${r.valid ? '✓ VALID' : '✗ NOT A WORD'}</div>`); }
        $('#verdicts').insertAdjacentHTML('beforeend', `<p class="${r.valid ? 'ok' : 'bad'}">${esc(r.word.toUpperCase())}: ${r.valid ? 'it\'s a real word!' : 'not in the dictionary!'} ${av(loser)} <b>${esc(loser ? loser.name : '')}</b> loses ${r.pts} pts</p>`);
      }));
    }
  }
  function respHTML(){
    const c = S.chal; if(!c) return '';
    return S.players.filter(p => p.pid !== c.pid).map(p => `<span class="${c.responded.includes(p.pid) ? 'done' : ''}">${p.avatar}</span>`).join('');
  }
  /* ---------------- end of round reveal */
  function reveal(st){
    const R = S.result, rows = S.players.map(p => ({ p, r:R.res[p.pid] })).filter(x => x.r);
    const prevScores = Object.fromEntries(S.players.map(p => [p.pid, p.score - (R.res[p.pid] ? R.res[p.pid].total : 0)]));
    const out = P(R.out);
    st.innerHTML = `<div class="rhead"><h1>Round ${S.round} results</h1>${out ? `<span>${av(out)} ${esc(out.name)} went out first</span>` : ''}</div>
      <div class="rrows">${rows.map(({ p, r }, i) => `<div class="rrow" style="--c:${p.color}" data-i="${i}">
        <div class="rwho">${av(p)}<b>${esc(p.name)}</b></div>
        <div class="rwords">${r.words.map(w => `<div class="lword ${w.status}">${w.cards.map(c => cardHTML(c, 'sm')).join('')}<em>${w.status === 'invalid' ? '✗' : '+' + w.pts}</em></div>`).join('') || '<span class="none">No words</span>'}
          ${r.unused.length ? `<div class="lword unused">${r.unused.map(c => cardHTML(c, 'sm')).join('')}<em>−${r.up}</em></div>` : ''}</div>
        <div class="rbadges">${r.bonus.map(b => `<span class="bonus">${b === 'longest' ? '📏 Longest word' : '📚 Most words'} +10</span>`).join('')}${r.pen ? `<span class="pen">Challenge −${r.pen}</span>` : ''}</div>
        <div class="rtotal"><b data-to="${r.total}">0</b><small>this round</small></div></div>`).join('')}</div>
      <div class="rscore" id="rscore"></div>`;
    const els = [...st.querySelectorAll('.rrow')];
    els.forEach((el, i) => later(400 + i * 1100, () => {
      el.classList.add('in');
      const b = el.querySelector('.rtotal b'), to = +b.dataset.to, t0 = performance.now();
      const step = t => { const k = Math.min(1, (t - t0) / 900); b.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if(k < 1) requestAnimationFrame(step); };
      setTimeout(() => requestAnimationFrame(step), 500);
    }));
    later(600 + els.length * 1100 + 600, () => {
      const order = [...S.players].sort((a, b) => b.score - a.score), prevOrder = [...S.players].sort((a, b) => prevScores[b.pid] - prevScores[a.pid]);
      $('#rscore').innerHTML = `<h3>Standings</h3>${order.map((p, k) => { const was = prevOrder.findIndex(x => x.pid === p.pid), mv = S.round > 1 ? was - k : 0;
        return `<div class="srow" style="--c:${p.color};animation-delay:${k * .1}s"><span class="rk">${k + 1}</span>${av(p)}<b>${esc(p.name)}</b><em class="${mv > 0 ? 'up' : mv < 0 ? 'down' : ''}">${mv > 0 ? '▲' + mv : mv < 0 ? '▼' + (-mv) : ''}</em><span class="pts">${p.score}</span></div>`; }).join('')}`;
      $('#rscore').classList.add('in');
    });
  }
  function finale(st){
    const order = [...S.players].sort((a, b) => b.score - a.score);
    const pod = [1, 0, 2].map(k => order[k] ? `<div class="pod p${k + 1}" style="--c:${order[k].color}">${av(order[k], 'huge')}<b>${esc(order[k].name)}</b><span>${order[k].score} pts</span><div class="blk">${k + 1}</div></div>` : '').join('');
    st.innerHTML = `<h1 class="champ">🏆 ${esc(order[0] ? order[0].name : '')} wins!</h1><div class="fgrid"><div class="pods">${pod}</div>
      <div class="awards">${(S.awards || []).map((a, i) => { const p = P(a.pid); return `<div class="award" style="--c:${p ? p.color : '#fff'};animation-delay:${1.6 + i * .35}s"><span>${a.icon}</span><div><small>${a.title}</small><b>${p ? p.avatar + ' ' + esc(p.name) : ''}</b><em>${esc(a.detail)}</em></div></div>`; }).join('')}</div></div>
      <div class="rest">${order.slice(3).map((p, k) => `<span>${k + 4}. ${p.avatar} ${esc(p.name)} · ${p.score}</span>`).join('')}</div>`;
    confetti(140);
  }
  function confetti(n){
    const cols = ['#ff3d8b', '#9b5cff', '#3a9bff', '#ffd23a', '#fff'];
    for(let i = 0; i < n; i++){ const c = document.createElement('i'); c.className = 'conf'; c.style.left = Math.random() * 100 + '%'; c.style.background = cols[i % 5];
      c.style.animationDelay = Math.random() * 1.2 + 's'; c.style.animationDuration = 2.4 + Math.random() * 1.8 + 's'; c.style.setProperty('--x', (Math.random() - .5) * 30 + 'vw'); c.style.setProperty('--r', Math.random() * 720 + 'deg');
      $('#fx').appendChild(c); setTimeout(() => c.remove(), 5000); }
  }
  function tick(){
    const l = left();
    const tbt = $('#tbt'); if(tbt && l != null){ const tot = S.settings.timer || 60; tbt.style.width = Math.min(100, l / tot * 100) + '%'; tbt.parentElement.classList.toggle('hot', l < 8); }
    const cr = $('#cringn'); if(cr && l != null) cr.textContent = Math.ceil(l);
  }
  return { build, render, tick };
})();

/* ================================================================== PHONE */
const Phone = (() => {
  let rows = [[]], active = 0, mode = null, sortMode = 0, hintIds = [], localOrder = null, dragging = null, shownKey = '', dictOpen = false, dictLog = [];
  const SORTS = ['A–Z', 'Vowels first', 'Points'];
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
  function ordered(){
    const h = hand(); if(!localOrder) return h;
    return localOrder.map(byId).filter(Boolean);
  }
  const inRows = () => new Set(rows.flat());
  const word = r => r.map(id => (byId(id) || { l:'' }).l).join('').toLowerCase();
  const pts = r => r.reduce((t, id) => t + ((byId(id) || {}).p || 0), 0);

  function render(prev){
    const root = $('#app');
    if(!me || !S || !P(me)){
      if(root.dataset.v === 'join') return; root.dataset.v = 'join';
      root.innerHTML = `<div class="pjoin"><div class="hfan small">${['W', 'O', 'R', 'D', 'Y'].map((l, i) => cardHTML({ id:i, l, p:[10, 2, 5, 5, 4][i] }, 'fan' + i)).join('')}</div>
        <h1>SCODE <b>Wordy</b></h1><p>Room <b>${esc(code || '')}</b></p>
        <form id="jf"><input id="jn" maxlength="14" placeholder="Your name" autocomplete="off" enterkeyhint="go"><button class="btn big">Join the table</button></form><small class="pow">Powered by SCODE</small></div>`;
      $('#jf').onsubmit = e => { e.preventDefault(); const n = $('#jn').value.trim(); if(n) Net.send({ t:'join', code, name:n }); };
      return;
    }
    if(dragging) return;                     // don't redraw under a finger mid-drag
    prune();
    const ph = S.phase;
    if(prev && prev.round !== S.round){ rows = [[]]; active = 0; localOrder = null; hintIds = []; mode = null; }
    if(mode === 'pick' && !(S.you.myturn && S.step === 'discard')) mode = null;
    root.dataset.v = ph;
    const p = P(me);
    root.innerHTML = `<div class="ptop" style="--c:${p.color}">${av(p)}<div class="who"><b>${esc(p.name)}</b><span>${ph === 'lobby' ? 'Lobby' : `Round ${S.round}/${S.rounds} · ${S.size} cards`}</span></div>
        <span class="pscore">${p.score}</span><button class="dictbtn" id="dictbtn" aria-label="Dictionary">📖</button></div>
      <div id="pmain" class="pmain"></div>${dictOpen ? dictHTML() : ''}`;
    $('#dictbtn').onclick = () => { dictOpen = !dictOpen; render(); if(dictOpen) setTimeout(() => $('#dq') && $('#dq').focus(), 50); };
    if(dictOpen) bindDict();
    const m = $('#pmain');
    if(ph === 'lobby') return lobby(m, p);
    if(ph === 'round_end') return roundEnd(m, p);
    if(ph === 'game_over') return gameOver(m, p);
    play(m, p);
  }
  function lobby(m, p){
    const taken = new Set(S.players.filter(q => q.pid !== me).map(q => q.avatar)), takenC = new Set(S.players.filter(q => q.pid !== me).map(q => q.color));
    m.innerHTML = `<div class="lobbyp"><h2>You're at the table! 🃏</h2><p class="muted">Pick your look while everyone joins.</p>
      <div class="avgrid">${S.avatars.map(a => `<button data-a="${a}" class="${a === p.avatar ? 'sel' : ''}" ${taken.has(a) ? 'disabled' : ''}>${a}</button>`).join('')}</div>
      <div class="colgrid">${S.colors.map(c => `<button data-c="${c}" style="background:${c}" class="${c === p.color ? 'sel' : ''}" ${takenC.has(c) ? 'disabled' : ''}></button>`).join('')}</div>
      <div class="howto"><h3>How to play</h3><ol><li>On your turn, <b>draw</b> (deck or discard), then <b>discard</b> one card.</li><li>Tap cards to <b>build words</b> anytime. Green ✓ means it's in the dictionary.</li><li>Use every card but one in words? <b>Go out!</b> Everyone else gets one last turn.</li><li>Unused cards subtract. Bonus +10 for longest word and most words.</li></ol></div>
      <div class="waitcard">⏳ Waiting for the host to deal…</div></div>`;
    m.querySelectorAll('[data-a]').forEach(b => b.onclick = () => Net.send({ t:'profile', avatar:b.dataset.a }));
    m.querySelectorAll('[data-c]').forEach(b => b.onclick = () => Net.send({ t:'profile', color:b.dataset.c }));
  }
  /* ---------------- the main play screen */
  function play(m, p){
    const y = S.you, myturn = y.myturn, step = S.step, cur = P(S.turn), last = !!S.out, used = inRows();
    // status line
    let status, cls = '';
    if(S.phase === 'challenge'){ status = S.chal.pid === me ? 'Waiting to see if anyone challenges…' : `${esc(P(S.chal.pid).name)} laid words. Challenge?`; cls = 'warn'; }
    else if(S.phase === 'chal_r'){ status = '📖 Checking the dictionary…'; cls = 'warn'; }
    else if(myturn && step === 'draw') { status = 'Your turn: <b>draw</b> a card'; cls = 'go'; }
    else if(myturn && mode === 'pick') { status = last ? 'Tap the card to <b>discard</b> (your words get laid down)' : 'Tap a card to <b>discard</b>'; cls = 'go'; }
    else if(myturn) { status = last ? '<b>LAST TURN:</b> lay any words, then discard' : 'Build words, then <b>discard</b> or <b>go out</b>'; cls = 'go'; }
    else if(cur){ status = `${cur.avatar} ${esc(cur.name)}'s turn${S.out ? ' · last turns!' : ''}`; }
    const outP = P(S.out);
    m.innerHTML = `<div class="status ${cls}">${status}${S.deadline && S.phase === 'play' ? '<i class="ptime"><em id="ptime"></em></i>' : ''}</div>
      ${outP && outP.pid !== me ? `<div class="outnote">${outP.avatar} ${esc(outP.name)} went out!${last && S.last_left.includes(me) ? ' This is your last turn.' : ''}</div>` : ''}
      <div class="piles ${myturn && step === 'draw' ? 'live' : ''}">
        <button class="pdeck" id="pdeck" ${myturn && step === 'draw' && S.phase === 'play' ? '' : 'disabled'}>${backHTML('pbig')}<span>Draw pile · ${S.deck}</span></button>
        <button class="pdisc" id="pdisc" ${myturn && step === 'draw' && S.phase === 'play' && S.discard ? '' : 'disabled'}>${S.discard ? cardHTML(S.discard, 'pbig') : '<div class="card empty pbig"></div>'}<span>Take discard</span></button>
      </div>
      <div class="builder" id="builder">${rows.map((r, i) => rowHTML(r, i)).join('')}
        <div class="btools"><button id="addrow" ${rows[rows.length - 1].length ? '' : 'disabled'}>＋ New word</button><button id="hintbtn" ${y.hints > 0 ? '' : 'disabled'}>💡 Hint · ${y.hints}</button><button id="clearrows">Clear</button></div></div>
      <div class="handwrap"><div class="handhead"><span>Your hand · ${hand().length - used.size} left</span><button id="sortbtn">⇅ ${SORTS[sortMode]}</button></div>
        <div class="hand ${mode === 'pick' ? 'picking' : ''}" id="hand">${ordered().filter(c => !used.has(c.id)).map(c => cardHTML(c, 'h' + (hintIds.includes(c.id) ? ' hinted' : ''))).join('')}</div></div>
      <div class="actions" id="actions">${actionsHTML(myturn, step, last)}</div>
      ${S.phase === 'challenge' && S.chal.pid !== me ? chalHTML() : ''}${S.phase === 'chal_r' ? chalResHTML() : ''}`;
    bindPlay(myturn, step, last);
    refreshChecks();
  }
  function rowHTML(r, i){
    const w = word(r), ok = r.length >= 2 ? Dict.ok(w) : undefined;
    return `<div class="wrow ${i === active ? 'active' : ''} ${r.length < 2 ? '' : ok === true ? 'good' : ok === false ? 'bad' : 'checking'}" data-row="${i}">
      <div class="wcards">${r.length ? r.map(id => cardHTML(byId(id), 'w')).join('') : `<span class="wph">${i === active ? 'Tap cards to spell a word' : 'Empty word'}</span>`}</div>
      <div class="wmeta" data-w="${esc(w)}">${r.length >= 2 ? `<b class="vchk">${ok === true ? '✓' : ok === false ? '✗' : '…'}</b><span>${pts(r)}</span>` : ''}</div>
      ${rows.length > 1 || r.length ? `<button class="wdel" data-del="${i}" aria-label="Remove word">×</button>` : ''}</div>`;
  }
  function actionsHTML(myturn, step, last){
    if(S.phase !== 'play' || !myturn) return `<p class="idle">${S.phase === 'play' ? 'Organize your hand and test words while you wait ✨' : ''}</p>`;
    if(step === 'draw') return `<p class="idle">Tap the <b>draw pile</b> or the <b>discard</b> above</p>`;
    if(mode === 'pick') return `<button class="btn ghost" id="cancelpick">Cancel</button>`;
    const h = hand(), used = inRows(), leftover = h.filter(c => !used.has(c.id)), full = rows.filter(r => r.length);
    const canOut = !last && full.length && full.every(r => r.length >= 2) && leftover.length === 1;
    if(last) return `<button class="btn big" id="laybtn">${full.length ? `Lay ${full.length} word${full.length > 1 ? 's' : ''} & discard` : 'Discard (no words)'}</button>`;
    return `<button class="btn ghost big" id="discbtn">Discard a card</button><button class="btn big out ${canOut ? '' : 'dim'}" id="outbtn">${canOut ? `Go out · discard ${leftover[0].l}` : 'Go out'}</button>`;
  }
  function chalHTML(){
    const c = S.chal, mine = c.responded.includes(me), p = P(c.pid);
    return `<div class="sheet chalsheet"><h3>${p.avatar} ${esc(p.name)} ${c.going_out ? 'went out!' : 'laid words'}</h3><p class="muted">Think one isn't a real word? Challenge it. If you're wrong, <b>you</b> lose its points. (Check it in 📖 first!)</p>
      ${c.words.map(w => `<div class="cw">${w.cards.map(cd => cardHTML(cd, 'w')).join('')}<span class="cwp">${w.pts}</span>
        ${w.challenger ? `<em>${(P(w.challenger) || {}).avatar || ''} challenged</em>` : mine ? '' : `<button class="btn chbtn" data-ch="${w.i}">Challenge</button>`}</div>`).join('')}
      ${mine ? '<div class="waitcard">✔ Got it. Waiting for the others…</div>' : '<button class="btn ghost big" id="passbtn">No challenge 👍</button>'}<div class="ptimer"><em id="ctime"></em></div></div>`;
  }
  function chalResHTML(){
    const r = (S.chal.results || []);
    return `<div class="sheet"><h3>📖 Dictionary says…</h3>${r.map(x => { const l = P(x.loser); return `<p class="cres ${x.valid ? 'ok' : 'bad'}"><b>${esc(x.word.toUpperCase())}</b> ${x.valid ? '✓ is a word' : '✗ is not a word'} · ${l ? l.avatar + ' ' + esc(l.name) : ''} −${x.pts}</p>`; }).join('')}<p class="muted">Look at the TV!</p></div>`;
  }
  function bindPlay(myturn, step, last){
    const tapCard = (el, fn) => el.addEventListener('click', fn);
    $('#pdeck').onclick = () => { Net.send({ t:'draw', src:'deck' }); buzz(); };
    $('#pdisc').onclick = () => { Net.send({ t:'draw', src:'discard' }); buzz(); };
    $('#addrow').onclick = () => { rows.push([]); active = rows.length - 1; render(); };
    $('#clearrows').onclick = () => { rows = [[]]; active = 0; render(); };
    $('#hintbtn').onclick = () => Net.send({ t:'hint' });
    $('#sortbtn').onclick = () => { sortMode = (sortMode + 1) % 3; applySort(); render(); };
    document.querySelectorAll('.wrow').forEach(el => el.addEventListener('click', e => {
      const id = e.target.closest('.card') && +e.target.closest('.card').dataset.id, del = e.target.closest('[data-del]');
      const i = +el.dataset.row;
      if(del){ rows.splice(+del.dataset.del, 1); if(!rows.length) rows = [[]]; active = Math.min(active, rows.length - 1); return render(); }
      if(id != null && !isNaN(id)){ rows[i] = rows[i].filter(x => x !== id); active = i; buzz(6); return render(); }
      active = i; render();
    }));
    const handEl = $('#hand');
    handEl.querySelectorAll('.card').forEach(el => dragOrTap(el, () => {
      const id = +el.dataset.id;
      if(mode === 'pick'){
        mode = null;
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
  /* drag to reorder the hand, tap to use a card */
  function dragOrTap(el, onTap){
    let sx, sy, moved = false, ghost = null, pid = null;
    el.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; moved = false; pid = e.pointerId; el.setPointerCapture(pid); });
    el.addEventListener('pointermove', e => {
      if(pid !== e.pointerId) return;
      if(!moved && Math.hypot(e.clientX - sx, e.clientY - sy) > 10){
        moved = true; dragging = true; el.classList.add('lifting');
        ghost = el.cloneNode(true); ghost.className += ' ghost'; document.body.appendChild(ghost);
      }
      if(moved && ghost){
        ghost.style.transform = `translate(${e.clientX - ghost.offsetWidth / 2}px, ${e.clientY - ghost.offsetHeight * .7}px) rotate(4deg) scale(1.12)`;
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
    const ws = rows.filter(r => r.length >= 2).map(word);
    Dict.ask(ws);
    document.querySelectorAll('.wrow').forEach(el => {
      const r = rows[+el.dataset.row]; if(!r || r.length < 2) return;
      const ok = Dict.ok(word(r));
      el.classList.toggle('good', ok === true); el.classList.toggle('bad', ok === false); el.classList.toggle('checking', ok === undefined);
      const v = el.querySelector('.vchk'); if(v) v.textContent = ok === true ? '✓' : ok === false ? '✗' : '…';
    });
    const ol = $('#dlog'); if(ol) ol.innerHTML = dictLogHTML();
    // the go-out label depends on validity
  }
  function onHint(m){
    if(m.none) return toast(m.msg);
    hintIds = m.cards;
    toast(`💡 Try <b>${esc(m.word.toUpperCase())}</b> · ${m.pts} pts <button class="tbtn" id="usehint">Use it</button>`, 6000);
    setTimeout(() => { const u = $('#usehint'); if(u) u.onclick = () => { const set = new Set(m.cards); rows = rows.map(r => r.filter(id => !set.has(id))); if(rows[active].length) { rows.push([]); active = rows.length - 1; } rows[active] = [...m.cards]; hintIds = []; $('#toast').hidden = true; render(); }; }, 30);
    render();
  }
  /* ---------------- dictionary sheet */
  function dictHTML(){
    return `<div class="sheet dict"><div class="dhead"><h3>📖 Dictionary</h3><button id="dclose">Done</button></div>
      <form id="df"><input id="dq" placeholder="Type a word to check" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="search"><button class="btn">Check</button></form>
      <ul id="dlog">${dictLogHTML()}</ul><p class="muted small">ENABLE word list · 172,823 words · no proper nouns, abbreviations, prefixes, suffixes or hyphenated words</p></div>`;
  }
  function dictLogHTML(){
    return dictLog.map(w => { const ok = Dict.ok(w); return `<li class="${ok === true ? 'ok' : ok === false ? 'bad' : ''}"><b>${esc(w.toUpperCase())}</b><span>${ok === true ? '✓ Allowed' : ok === false ? '✗ Not a word' : '…'}</span></li>`; }).join('');
  }
  function bindDict(){
    $('#dclose').onclick = () => { dictOpen = false; render(); };
    $('#df').onsubmit = e => { e.preventDefault(); const w = $('#dq').value.toLowerCase().replace(/[^a-z]/g, ''); if(!w) return;
      dictLog = [w, ...dictLog.filter(x => x !== w)].slice(0, 12); Dict.ask([w]); $('#dq').value = ''; $('#dlog').innerHTML = dictLogHTML(); };
  }
  /* ---------------- round end + game over */
  function roundEnd(m, p){
    const r = S.result.res[me]; if(!r){ m.innerHTML = '<div class="lookcard"><b>👀 Look at the TV!</b></div>'; return; }
    const rank = [...S.players].sort((a, b) => b.score - a.score).findIndex(x => x.pid === me) + 1;
    m.innerHTML = `<div class="rend"><div class="rcard" style="--c:${p.color}"><small>Round ${S.round} · you scored</small><b class="${r.total < 0 ? 'neg' : ''}">${r.total > 0 ? '+' : ''}${r.total}</b>
      <ul>${r.words.map(w => `<li class="${w.status}"><span>${esc(w.word.toUpperCase())}</span><em>${w.status === 'invalid' ? '✗ challenged' : '+' + w.pts}</em></li>`).join('')}
      ${r.unused.length ? `<li class="unused"><span>Unused: ${r.unused.map(c => c.l).join(' ')}</span><em>−${r.up}</em></li>` : ''}
      ${r.bonus.map(b => `<li class="bonus"><span>${b === 'longest' ? '📏 Longest word' : '📚 Most words'}</span><em>+10</em></li>`).join('')}
      ${r.pen ? `<li class="invalid"><span>Lost a challenge</span><em>−${r.pen}</em></li>` : ''}</ul>
      <div class="rk">You're <b>${rank}${['st', 'nd', 'rd'][rank - 1] || 'th'}</b> with ${p.score} pts</div></div><p class="muted center">${S.round >= S.rounds ? 'Final results are coming…' : `Next round: ${S.size + 1} cards each`}</p></div>`;
  }
  function gameOver(m, p){
    const order = [...S.players].sort((a, b) => b.score - a.score), rank = order.findIndex(x => x.pid === me) + 1;
    const mine = (S.awards || []).filter(a => a.pid === me);
    m.innerHTML = `<div class="rend"><div class="rcard final" style="--c:${p.color}"><small>Final position</small><b>${rank}${['st', 'nd', 'rd'][rank - 1] || 'th'}</b><div class="rk">${p.score} points</div>
      ${mine.map(a => `<div class="maward">${a.icon} <b>${a.title}</b><span>${esc(a.detail)}</span></div>`).join('')}</div><p class="muted center">Thanks for playing SCODE Wordy!</p></div>`;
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
