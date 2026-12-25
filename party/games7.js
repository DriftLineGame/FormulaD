/* SCODE Party 7.0: Slide into DMs (one long game, no rounds), the all-time leaderboard, and the little things that keep the show moving. */
Object.assign(GAMES, { dm:{ name:'Slide into DMs', color:'#b03fd0', bg:'#4a2286', blurb:'Secret chats, fake identities. Who are you really texting?', rules:['You play a character. Up to three people are in your DMs, and you don\'t know who.', 'Chat! Get them to type your secret word, and give a heart to anything funny.', 'Work out who\'s who. Early guesses score more, and the best DMs go up on the TV.'] } });
const HEAD7 = ['dm', 'imp', 'wave', 'cap', 'meme', 'geo', 'price'];
const emo7 = e => { const c = [...String(e || '')].map(x => x.codePointAt(0).toString(16).padStart(4, '0')).join('-').replace(/-fe0f/g, ''); return `<img class="em7" src="em/${c}.webp" alt="" draggable="false" onerror="this.replaceWith(document.createTextNode('${e}'))">`; };
const G7 = (() => {
  const $ = s => document.querySelector(s), ico = (i, c = '') => `<img class="wi7 ${c}" src="dm/${i}.webp" alt="" draggable="false">`, AB = 'ABCDEFGH', buzz = n => { try{ navigator.vibrate && navigator.vibrate(n); }catch(e){} }, nm = p => esc((P(p) || {}).name || '?');
  const cast = i => (S.dm && S.dm.cast && S.dm.cast[i]) || { n:'?', h:'?', i:'1f512' };
  const bubbles = (m, w, o = {}) => m.map((q, k) => { const r = q.p === w, c = cast(q.p); return `<div class="b7 ${r ? 'r' : 'l'}" ${o.hide ? 'hidden' : ''}>${ico(c.i)}<p>${esc(q.x)}</p></div>`; }).join('');

  /* ================================================================== TV */
  let leakT = 0, hitT = 0, twT = 0;
  function tv(st, x){
    const ph = S.phase, { head, later, timerHtml, update } = x; if(!ph.startsWith('dm_')) return false; const d = S.dm;
    if(ph === 'dm_n'){ st.innerHTML = `${head('')}<div class="who7"><div class="mask7">${ico('1f512')}</div><div><h2 class="shout">Who will you be?</h2><p class="sub big">Pick a character on your phone. <b>Keep it secret!</b></p>${timerHtml()}</div></div><div id="who"></div>`; update(st); return true; }
    if(ph === 'dm_c'){
      const c = Object.entries(d.cast), n = c.length, cols = n <= 4 ? n : Math.ceil(n / 2);
      st.innerHTML = `${head('')}<div class="bld7 n${cols}" style="--n:${cols}">${c.map(([k, q], i) => `<div class="win7" data-w="${k}" style="animation-delay:${i * .07}s"><div class="gl7">${ico(q.i)}<span class="ty7"><i></i><i></i><i></i></span></div><b>@${esc(q.h)}</b></div>`).join('')}</div><div class="bar7"><div>${timerHtml()}<span><b id="tot7">${d.total}</b> messages</span></div><p>Some of these windows are texting you. <b>Who are they really?</b></p></div><div id="leak7"></div><div id="tw7"></div><div id="hit7"></div>`;
      if(d.tw) later(300, () => twist(d.tw[1], 4000)); return true;
    }
    if(ph === 'dm_s'){
      st.innerHTML = `<h2 class="shout">The best of your DMs</h2><div class="show7" id="show7"></div><div class="dots7">${d.clips.map(() => '<i></i>').join('')}</div>`; let t = 1400;
      d.clips.forEach((c, k) => { const w = c.m[c.m.length - 1].p, o = (c.m.find(q => q.p !== w) || {}).p, a = cast(o), b = cast(w);
        later(t, () => { const e = $('#show7'); if(!e) return; e.innerHTML = `<div class="ph7 ${k % 2 ? 'odd' : ''}"><header>${o == null ? '' : `${ico(a.i)}<b>${esc(a.n)}</b><i></i>`}<b>${esc(b.n)}</b>${ico(b.i)}</header><div class="ms7">${bubbles(c.m, w, { hide:1 })}</div></div>`; st.querySelectorAll('.dots7 i').forEach((q, j) => q.classList.toggle('on', j <= k)); Snd.play('whoosh', { g:.6 }); });
        c.m.forEach((_, j) => later(t + 550 + j * 1700, () => { const b7 = document.querySelectorAll('#show7 .b7')[j]; if(!b7) return; b7.hidden = false; Snd.play('pop' + Math.min(4, j + 1), { once:0 }); if(j === c.m.length - 1){ b7.classList.add('punch'); window.Stage && Stage.punch(); } })); t += 2200 + 1700 * c.m.length; }); return true;
    }
    if(ph === 'dm_v'){ st.innerHTML = `${head('')}<h2 class="shout">Vote for the best DM!</h2><div class="clips7 n${d.clips.length}">${d.clips.map((c, i) => `<div class="clip7" style="animation-delay:${i * .08}s"><em>${AB[i]}</em>${bubbles(c.m.slice(-2), c.m[c.m.length - 1].p)}</div>`).join('')}</div><div class="foot6">${timerHtml()}<div id="who"></div></div>`; update(st); return true; }
    if(ph === 'dm_r'){
      const base = d.top.length ? 5500 : 1200, n = d.order.length;
      const wall = () => { st.innerHTML = `<h2 class="shout" id="un7">So… who was who?</h2><div class="un7 n${n > 8 ? 12 : n > 4 ? 8 : 4}">${d.order.map(p => { const c = cast(d.who[p]), q = P(p); return `<div class="uc7" data-p="${p}" style="--c:${q ? q.color : '#fff'}"><div class="fl7"><div class="a7">${ico(c.i)}<b>${esc(c.n)}</b></div><div class="z7">${av(q, 'huge', 'happy')}<b>${nm(p)}</b><small>${esc(c.n)}</small><div class="fd7"></div></div></div><strong></strong></div>`; }).join('')}</div><div class="foot6" id="ft7"></div>`; };
      if(d.top.length){ const t = d.top[0]; st.innerHTML = `<h2 class="shout">Best DM of the game</h2><div class="show7"><div class="ph7 gold"><div class="ms7">${bubbles(t.m, t.m[t.m.length - 1].p)}</div></div></div><div class="by7" id="by7"></div>`; later(2300, () => { const e = $('#by7'); if(!e) return; e.innerHTML = `<span>${av(P(t.w), 'huge', 'happy')}<b>${nm(t.w)}</b><em>+200</em></span><i>texting</i><span>${av(P(t.o), '', 'shock')}<b>${nm(t.o)}</b><em>+100</em></span>`; FX.cannons(90); window.Stage && Stage.punch(); }); later(base - 400, wall); } else wall();
      d.order.forEach((p, k) => later(base + 700 + k * 2500, () => { const e = st.querySelector(`[data-p="${p}"]`); if(!e) return; st.querySelectorAll('.uc7.now').forEach(q => q.classList.remove('now')); e.classList.add('now', 'flip'); Snd.play('whoosh', { g:.7 });
        later(620, () => { const f = d.found[p] || [], b = e.querySelector('.fd7'); b.innerHTML = f.length ? f.map(q => av(P(q), 'tiny', 'happy')).join('') + '<span>found them</span>' : '<span>Nobody knew!</span>'; e.querySelector('strong').textContent = '+' + d.pts[p].all; e.classList.add('done'); FX.at(e, 'burst', { n:k === n - 1 ? 50 : 16 }); Snd.play(f.length ? 'right' : 'gasp', { g:.7 }); if(k === n - 1) FX.cannons(110); }); }));
      later(base + 700 + n * 2500, () => { st.querySelectorAll('.uc7.now').forEach(q => q.classList.remove('now')); const f = $('#ft7'), a = Object.entries(d.pts), top = (k, t) => { const [p, v] = a.reduce((m, q) => q[1][k] > m[1] ? [q[0], q[1][k]] : m, [null, 0]); return p ? `<span style="--c:${(P(p) || {}).color}">${av(P(p), '', 'happy')}<b>${nm(p)}</b><small>${t}</small></span>` : ''; }; if(f) f.innerHTML = `<div class="aw7">${top('guess', 'Best detective')}${top('word', 'Word wizard')}${top('hid', 'Master of disguise')}${top('love', 'Funniest texter')}</div>`; }); return true;
    }
    return false;
  }
  const win = i => document.querySelector(`.win7[data-w="${i}"]`);
  function fly(a, b){ const A = win(a), B = win(b); if(!A || !B) return; const p = A.getBoundingClientRect(), q = B.getBoundingClientRect(), e = document.createElement('i'), x = p.left + p.width / 2, y = p.top + p.height * .4, X = q.left + q.width / 2, Y = q.top + q.height * .4; e.className = 'fly7'; document.body.append(e); const mx = (x + X) / 2, my = Math.min(y, Y) - innerHeight * .13;
    e.animate([{ transform:`translate(${x}px,${y}px) scale(.3)`, opacity:0 }, { transform:`translate(${x + (mx - x) * .4}px,${y + (my - y) * .7}px) scale(1)`, opacity:1, offset:.25 }, { transform:`translate(${mx + (X - mx) * .5}px,${my + (Y - my) * .3}px) scale(1)`, opacity:1, offset:.7 }, { transform:`translate(${X}px,${Y}px) scale(.4)`, opacity:0 }], { duration:1050, easing:'cubic-bezier(.45,.05,.4,1)' }).onfinish = () => { e.remove(); B.classList.remove('got'); void B.offsetWidth; B.classList.add('got'); }; A.classList.remove('typing'); }
  function twist(t, ms = 5600){ const e = $('#tw7'); if(!e) return; clearTimeout(twT); e.innerHTML = `<div><small>PLOT TWIST</small><b>${esc(t)}</b></div>`; e.className = 'on'; FX.speed('rgba(255,255,255,.25)'); window.Stage && Stage.punch(); twT = setTimeout(() => { e.className = ''; }, ms); }

  /* ================================================================== messages that skip the full update */
  const FAST = ['dm', 'dmh', 'dmy', 'dmw', 'dmg', 'dmt', 'dmfly', 'dmleak', 'dmhit', 'hall'];
  function msg(m){
    if(m.t === 'hall') return hall(m.d);
    if(role === 'tv'){
      if(!S || S.phase !== 'dm_c') return;
      if(m.t === 'dmfly'){ fly(m.a, m.b); const t = $('#tot7'); if(t) t.textContent = m.n; } else if(m.t === 'dmy'){ const w = win(m.a); if(w){ w.classList.add('typing'); clearTimeout(w._t); w._t = setTimeout(() => w.classList.remove('typing'), 2600); } }
      else if(m.t === 'dmt'){ Snd.play('hit2', { g:.7 }); twist(m.x); }
      else if(m.t === 'dmleak'){ const e = $('#leak7'), a = cast(m.a), b = cast(m.b); if(!e) return; clearTimeout(leakT); e.innerHTML = `<div class="lk7"><small>LEAKED</small>${ico(a.i)}<div><span><b>@${esc(a.h)}</b> to <b>@${esc(b.h)}</b></span><p class="${m.x.length > 70 ? 'xs' : ''}">${esc(m.x)}</p></div></div>`; e.className = 'on'; Snd.play('ooh', { g:.5 }); leakT = setTimeout(() => { e.className = ''; }, 7600); }
      else if(m.t === 'dmhit'){ const e = $('#hit7'); if(!e) return; clearTimeout(hitT); e.innerHTML = `<div>${ico(cast(m.a).i)}<p><b>@${esc(cast(m.a).h)}</b> got somebody to say <u>${esc(m.w)}</u></p></div>`; e.className = 'on'; Snd.play('sparkle', { g:.6 }); hitT = setTimeout(() => { e.className = ''; }, 4200); }
      return;
    }
    if(!D) return; const c = D.chats.find(q => q.c === m.c);
    if(m.t === 'dm' && c){ if(!c.m.some(q => q.i === m.i)){ c.m.push({ i:m.i, me:m.me, x:m.x, h:0 }); c.m.sort((a, b) => a.i - b.i); if(!m.me){ c.ty = 0; if(D.cur !== c.c){ c.un = (c.un || 0) + 1; buzz(18); } } line(c, m.i); tabs(); } }
    else if(m.t === 'dmh' && c){ const q = c.m.find(z => z.i === m.i); if(q){ q.h = m.h; const e = document.querySelector(`#log7 [data-i="${m.i}"]`); if(e && D.cur === c.c) e.classList.toggle('h', !!m.h); if(m.h && q.me){ buzz(14); toast('They loved that one! +20'); } } }
    else if(m.t === 'dmy' && c){ c.ty = Date.now() + 2800; tabs(); typing(); setTimeout(() => { tabs(); typing(); }, 2900); }
    else if(m.t === 'dmw'){ D.word = m.w; D.hits = m.n; if(m.ok){ buzz([30, 40, 60]); FX.cannons ? FX.burst(innerWidth / 2, innerHeight * .3, { n:34 }) : 0; note(`<b>+100!</b> They said “${esc(m.ok)}”`); } else note(`Oops, you said “${esc(m.own)}” yourself. New word!`); mission(1); }
    else if(m.t === 'dmg' && c){ c.g = [m.pid, m.n]; tabs(); top(); note(`Locked in: ${nm(m.pid)}. Worth ${m.n} if you're right.`); }
    else if(m.t === 'dmt'){ buzz([40, 60, 40]); note(`<small>PLOT TWIST</small>${esc(m.x)}`, 9000); }
  }

  /* ================================================================== PHONE: a tiny messaging app */
  let D = null, noteT = 0; const drafts = {};
  const chat = () => D.chats.find(q => q.c === D.cur);
  function phone(pb, x){
    const ph = S.phase, y = S.you || {}, { look, tap } = x; if(ph !== 'dm_c' && D){ D = null; document.body.classList.remove('dming'); document.body.style.removeProperty('--vv'); } if(!ph.startsWith('dm_')) return false;
    if(ph === 'dm_n'){
      if(!y.opts){ pb.innerHTML = look('Watch the TV!', ''); return true; }
      pb.innerHTML = `<p class="qsmall">Pick your secret character</p><div class="op7">${y.opts.map(o => `<button data-k="${o.k}" class="${y.who === o.k ? 'sel' : ''}">${ico(o.i)}<span><b>${esc(o.n)}</b><small>@${esc(o.h)}</small><em>${esc(o.b)}</em></span></button>`).join('')}</div><p class="muted center">Don't tell anybody who you picked!</p>`; pb.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { Net.send({ t:'who', i:+b.dataset.k }); tap(); }); return true;
    }
    if(ph === 'dm_c'){
      if(!y.chats){ pb.innerHTML = look('Watch the TV!', ''); return true; }
      if(D && D.ep === S.ep && $('#dm7')){                       // a full update arrived while chatting: only add what's missing
        y.chats.forEach(q => { const c = D.chats.find(z => z.c === q.c); if(!c) return; q.m.forEach(m => { const o = c.m.find(z => z.i === m.i); if(!o){ c.m.push(m); if(!m.me && D.cur !== c.c) c.un = (c.un || 0) + 1; } else o.h = m.h; }); c.m.sort((a, b) => a.i - b.i); c.g = q.g || c.g; }); if(D.word !== y.word || D.hits !== y.hits){ D.word = y.word; D.hits = y.hits; mission(); } tabs(); top(); log(); return true; }
      D = { ep:S.ep, chats:y.chats.map(c => Object.assign({ un:0 }, c)), cur:y.chats[0] && y.chats[0].c, word:y.word, hits:y.hits, card:y.card, lines:y.lines || [], at:0, sent:0 }; document.body.classList.add('dming');
      pb.innerHTML = `<div class="dm7" id="dm7"><div class="me7">${ico(D.card.i)}<span>You are <b>${esc(D.card.n)}</b></span><em id="tm7"></em></div><div class="tb7" id="tb7"></div><div class="tp7" id="tp7"></div><div class="lg7" id="log7"></div><div class="nt7" id="nt7" hidden></div><div class="mi7" id="mi7"></div><form class="cp7" id="cp7"><button type="button" id="dc7" aria-label="Give me an idea"><svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/></svg></button><input id="in7" maxlength="140" placeholder="Message" autocomplete="off" enterkeyhint="send"><button id="sd7" aria-label="Send"><svg viewBox="0 0 24 24"><path d="M12 20V5M5 12l7-7 7 7"/></svg></button></form></div><div class="sh7" id="sh7" hidden></div>`;
      const inp = $('#in7'); inp.oninput = () => { drafts[S.ep + D.cur] = inp.value; if(inp.value && Date.now() - D.sent > 1700){ D.sent = Date.now(); Net.send({ t:'dmy', c:D.cur }); } };
      $('#cp7').onsubmit = e => { e.preventDefault(); const v = inp.value.trim(); if(!v || !D) return; Net.send({ t:'dm', c:D.cur, x:v }); inp.value = ''; drafts[S.ep + D.cur] = ''; buzz(8); };
      $('#sd7').addEventListener('pointerdown', e => e.preventDefault());                     // keeps the keyboard up between messages
      $('#dc7').onclick = () => { inp.value = D.lines[D.at++ % D.lines.length] || ''; drafts[S.ep + D.cur] = inp.value; };
      $('#log7').onclick = e => { const b = e.target.closest('[data-i]'); if(!b || b.classList.contains('me')) return; Net.send({ t:'dmh', c:D.cur, i:+b.dataset.i }); b.classList.toggle('h'); buzz(12); if(b.classList.contains('h')) FX.at(b, 'burst', { n:8, power:.45, r:7, colors:['#ff3b6b', '#ff8fb0'] }); };
      fit(); go(D.cur); mission(); return true;
    }
    if(ph === 'dm_s'){ pb.innerHTML = look('Eyes on the TV!', 'Your greatest hits are playing.'); return true; }
    if(ph === 'dm_v'){ const d = S.dm; pb.innerHTML = `<p class="qsmall">Vote for the best DM</p><div class="vt7">${d.clips.map(c => { const mine = (y.mine || []).includes(c.i); return `<button data-i="${c.i}" class="${y.voted === c.i ? 'sel' : ''}" ${mine ? 'disabled' : ''}><em>${AB[c.i]}</em><div>${bubbles(c.m.slice(-2), c.m[c.m.length - 1].p)}</div>${mine ? '<small>yours</small>' : ''}</button>`; }).join('')}</div>`; pb.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { Net.send({ t:'vote', i:+b.dataset.i }); tap(); }); return true; }
    return false;
  }
  /* the chat always fits exactly between the header and the keyboard */
  function fit(){ if(!D) return; const v = window.visualViewport; document.body.style.setProperty('--vv', Math.round(v ? v.height : innerHeight) + 'px'); document.body.style.setProperty('--vt', Math.round(v ? v.offsetTop : 0) + 'px'); const l = $('#log7'); if(l) l.scrollTop = 1e6; }
  if(window.visualViewport){ visualViewport.addEventListener('resize', fit); visualViewport.addEventListener('scroll', fit); }
  function tabs(){ const e = $('#tb7'); if(!e || !D) return; e.innerHTML = D.chats.map(c => { const w = cast(c.w); return `<button data-c="${c.c}" class="${c.c === D.cur ? 'on' : ''} ${c.g ? 'ok' : ''}">${ico(w.i)}<b>${esc(w.n)}</b>${c.un ? `<i>${c.un}</i>` : (c.ty || 0) > Date.now() && c.c !== D.cur ? '<i class="t">…</i>' : ''}</button>`; }).join(''); e.querySelectorAll('[data-c]').forEach(b => { b.addEventListener('pointerdown', q => q.preventDefault()); b.onclick = () => go(b.dataset.c); }); }
  function go(id){ D.cur = id; const c = chat(); if(!c) return; c.un = 0; tabs(); top(); log(); const i = $('#in7'); i.value = drafts[S.ep + id] || ''; i.placeholder = `Message ${cast(c.w).n}`; }
  function top(){ const c = chat(), e = $('#tp7'); if(!e || !c) return; const w = cast(c.w); e.innerHTML = `<span><b>@${esc(w.h)}</b><small id="ty7"></small></span>${c.g ? `<em>${av(P(c.g[0]), 'tiny')} ${nm(c.g[0])}?</em>` : '<button id="gs7">Who is this?</button>'}`; const b = $('#gs7'); if(b) b.onclick = guess; typing(); }
  function typing(){ const e = $('#ty7'), c = D && chat(); if(e && c) e.textContent = (c.ty || 0) > Date.now() ? 'typing…' : 'online'; }
  const bub = m => `<div class="${m.me ? 'me' : 'th'} ${m.h ? 'h' : ''}" data-i="${m.i}"><p>${esc(m.x)}</p></div>`;
  function log(){ const c = chat(), e = $('#log7'); if(!e || !c) return; e.innerHTML = c.m.map(bub).join('') || `<div class="hi7">${ico(cast(c.w).i)}<b>${esc(cast(c.w).n)}</b><span>Say something! Tap the light bulb if you need an idea.</span></div>`; if(c.m.length && c.m.length < 5 && c.m.some(m => !m.me)) e.insertAdjacentHTML('beforeend', '<small class="tip7">Tap their message to give it a heart</small>'); e.scrollTop = 1e6; }
  function line(c, i){ if(D.cur !== c.c) return; const e = $('#log7'); if(!e) return; if(c.m.length < 6 || c.m[c.m.length - 1].i !== i) return log(); const near = e.scrollHeight - e.scrollTop - e.clientHeight < 140; e.insertAdjacentHTML('beforeend', bub(c.m[c.m.length - 1])); if(near || c.m[c.m.length - 1].me) e.scrollTop = 1e6; }
  function mission(pop){ const e = $('#mi7'); if(!e) return; e.innerHTML = `<span>Get anyone to type</span><b>${esc(D.word || '')}</b><em>${D.hits ? `${D.hits} done` : '+100'}</em>`; if(pop){ e.classList.remove('pop7'); void e.offsetWidth; e.classList.add('pop7'); } }
  function note(h, ms = 4200){ const e = $('#nt7'); if(!e) return; clearTimeout(noteT); e.innerHTML = h; e.hidden = false; e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; noteT = setTimeout(() => { e.hidden = true; }, ms); }
  const worth = () => { const k = 1 - Math.max(0, S.deadline - Date.now() - clockOff) / 1000 / (S.dm.span || 330); return k < .4 ? 300 : k < .75 ? 200 : 100; };
  function guess(){ const c = chat(), e = $('#sh7'); let pick = null; if(!c) return; const used = D.chats.filter(q => q.g).map(q => q.g[0]); e.hidden = false; document.activeElement && document.activeElement.blur();
    const draw = () => { e.innerHTML = `<div><h3>Who is ${esc(cast(c.w).n)}?</h3><p>One guess only. Right now it's worth <b>${worth()}</b>. The longer you wait, the less you get.</p><div class="ps7">${S.dm.people.filter(p => p !== me && P(p)).map(p => `<button data-p="${p}" class="${pick === p ? 'sel' : ''} ${used.includes(p) ? 'used' : ''}">${av(P(p))}<b>${nm(p)}</b></button>`).join('')}</div><button class="btn big" id="gk7" ${pick ? '' : 'disabled'}>${pick ? `Lock in ${nm(pick)}` : 'Pick somebody'}</button><button class="linkbtn" id="gx7">Not yet</button></div>`; e.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { pick = b.dataset.p; buzz(8); draw(); }); $('#gx7').onclick = () => { e.hidden = true; }; $('#gk7').onclick = () => { if(!pick) return; Net.send({ t:'dmg', c:c.c, pid:pick }); e.hidden = true; buzz(20); }; }; draw(); }
  setInterval(() => { const e = $('#tm7'); if(!e || !S || !D) return; const l = left(); e.textContent = l == null ? '' : `${Math.floor(l / 60)}:${String(l % 60).padStart(2, '0')}`; e.classList.toggle('hot', l <= 20); }, 400);

  /* ================================================================== the all-time leaderboard */
  function hall(d){
    let e = $('#hall7'); if(!e){ e = document.createElement('div'); e.id = 'hall7'; document.body.append(e); } const tvv = role === 'tv', r = d.rows, big = r.slice(0, 3), g = k => GAMES[k] ? GAMES[k].name : '', recs = Object.entries(d.rec).filter(([k]) => GAMES[k]).sort((a, b) => (HEAD7.includes(b[0]) - HEAD7.includes(a[0])) || b[1].best - a[1].best).slice(0, 7), face = n => { const p = S && S.players.find(q => q.name.toLowerCase() === n.toLowerCase()); return p ? av(p, '', 'happy') : `<span class="av let7">${esc(n[0] || '?').toUpperCase()}</span>`; }, w = n => `${n} win${n === 1 ? '' : 's'}`;
    e.innerHTML = `<div class="hl7">${tvv ? '' : ''}<h1>All-time leaderboard</h1>${r.length ? `<div class="hg7"><div class="hp7">${[1, 0, 2].map(i => big[i] ? `<div class="p${i + 1}">${i === 0 && d.crown ? `<img class="cr7" src="dm/1f451.webp" alt="">` : ''}${face(big[i].name)}<b>${esc(big[i].name)}</b><span>${w(big[i].wins)}</span><i>${i + 1}</i></div>` : '').join('')}</div>
      <div class="ht7">${r.map((p, i) => `<div class="hr7" data-n="${esc(p.name)}"><em>${i + 1}</em>${face(p.name)}<b>${esc(p.name)}<small>Level ${p.lv} · ${esc(p.title)}</small></b><span><b>${p.wins}</b><small>wins</small></span><span><b>${p.games}</b><small>games</small></span><span><b>${p.games ? Math.round(p.wins / p.games * 100) : 0}%</b><small>win rate</small></span><span><b>${p.best}</b><small>best game</small></span></div>`).join('')}</div>
      <div class="hs7"><h3>Rivalries</h3>${d.vs.length ? d.vs.map(v => `<div class="vs7"><b>${esc(v.a)}</b><i>${v.x}</i><u style="--k:${Math.round(v.x / (v.x + v.y) * 100)}%"></u><i>${v.y}</i><b>${esc(v.b)}</b></div>`).join('') : '<p>Play three games together to start one. It counts who finishes ahead of who.</p>'}<h3>Game records</h3>${recs.length ? recs.map(([k, v]) => `<div class="rc7">${ic(k)}<span>${g(k)}</span><b>${esc(v.name)}</b><em>${v.best}</em></div>`).join('') : '<p>Records start with your next game.</p>'}</div></div>` : '<p class="em0">No games finished yet. Play one and your name goes up here!</p>'}<button class="btn big" id="hx7">Close</button>${tvv && r.length ? '<small class="hn7">Click a name to hide it. It comes back if they play again.</small>' : ''}</div>`;
    e.className = tvv ? 'tv7' : 'ph7h'; e.hidden = false; window.refit71 && refit71(); $('#hx7').onclick = () => { e.hidden = true; }; if(tvv) e.querySelectorAll('[data-n]').forEach(q => q.onclick = () => { if(q.dataset.sure) Net.send({ t:'hall_hide', name:q.dataset.n }); else { q.dataset.sure = 1; q.classList.add('sure'); setTimeout(() => { q.dataset.sure = ''; q.classList.remove('sure'); }, 2500); } });
  }
  const closeHall = () => { const e = $('#hall7'); if(e) e.hidden = true; };

  /* ================================================================== title cards and the vote that runs under the scores */
  function intro(st, x){
    const g = GAMES[S.game], again = (S.played || []).includes(S.game), W = g.name.replace(' 2.0', '').split(' ');
    st.innerHTML = `<div class="ti7 ${again ? 'again' : ''}" style="--c:${g.color}"><h1>${W.map((w, i) => `<span>${[...w].map((c, k) => `<i style="animation-delay:${(.35 + (W.slice(0, i).join('').length + k) * .032).toFixed(2)}s">${esc(c)}</i>`).join('')}</span>`).join(' ')}</h1><em class="tv71">Version ${g.v}</em>${again ? '<p>You know this one!</p>' : `<ol>${g.rules.map((r, i) => `<li style="animation-delay:${.95 + i * .55}s"><b>${i + 1}</b><span>${esc(r)}</span></li>`).join('')}</ol>`}<div class="rd7"><div id="rdy7"></div></div></div>`; ready();
  }
  function ready(){ const e = $('#rdy7'); if(!e || !S.rdy) return; const h = S.players.filter(p => !p.bot && !p.gone), k = S.rdy.join() + h.length; if(e.dataset.k === k) return; e.dataset.k = k; e.innerHTML = h.map(p => `<span class="${S.rdy.includes(p.pid) ? 'on' : ''}">${av(p, '', S.rdy.includes(p.pid) ? 'happy' : 'ok')}</span>`).join('') + `<b>${S.rdy.length ? `${S.rdy.length} of ${h.length} ready` : 'Tap Ready on your phone'}</b>`; }
  const nextUp = () => S.vote ? `<div class="nx7"><h3>What's next? Vote now</h3><div>${S.vote.opts.map(k => `<div class="nc7" data-v="${k}" style="--c:${GAMES[k].color}">${ic(k)}<b>${vname(k)}</b><span></span></div>`).join('')}</div></div>` : '';
  function votes(){ if(!S.vote) return; document.querySelectorAll('.nc7').forEach(e => { const l = Object.entries(S.vote.picks || {}).filter(([, g]) => g === e.dataset.v).map(([p]) => p), s = l.join(), b = e.querySelector('span'); if(b.dataset.s !== s){ b.dataset.s = s; b.innerHTML = l.map(p => av(P(p), 'tiny', 'happy')).join(''); } }); }

  const who = ph => { if(ph === 'intro'){ ready(); return null; } if(ph === 'scores'){ votes(); return null; } return ph === 'dm_n' ? S.dm.ready : ph === 'dm_v' ? S.dm.voted : null; };
  const reveal = ph => ph === 'dm_r' ? (S.dm.top.length ? 5500 : 1200) + 700 + S.dm.order.length * 2500 : 0;
  function sounds(ph, at, drum){ if(ph === 'dm_n' || ph === 'dm_v') { at(80, 'spin'); return true; } if(ph === 'dm_c'){ at(60, 'go', { g:.7 }); return true; } if(ph === 'dm_s'){ at(60, 'whoosh'); return true; } if(ph === 'dm_r'){ if(S.dm.top.length){ drum(2250, 'tada'); at(2500, 'cheer'); } at(reveal(ph) + 200, 'ovation', { g:.8 }); return true; } return false; }
  return { tv, phone, msg, FAST, who, reveal, sounds, intro, nextUp, votes, closeHall };
})();
