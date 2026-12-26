/* SCODE Party 8.0: the join screen (Daylight), the game shelf, voting on the shelf, and the settings panel. TV only. */
const L8 = (() => {
  let view = '', page = 0, sel = 0, keys = [], going = 0, C = null;
  const V = 'v=8.1', isTop = () => S && /^(lobby|menu)$/.test(S.phase), nm = k => GAMES[k].name.replace(' 2.0', ''), pages = () => Math.ceil(ORDER.length / 5);
  const pic = p => p.photo ? `<img src="${photoUrl(p)}" alt="">` : Chars.svg(S.avatars.indexOf(p.avatar), p.color, 'happy');
  const hasScores = () => S.players.some(p => p.score), standing = () => [...S.players].filter(p => !p.gone).sort((a, b) => b.score - a.score);
  const brand = '<div class="br8"><img src="../assets/sc-logo.webp" alt=""><b>SCODE Party</b></div>';
  const gear = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.3"/><circle cx="9" cy="17" r="2.3"/></svg>';
  function qr(el, url){ try{ new QRCode(el, { text:url, width:240, height:240, colorDark:'#12131c', colorLight:'#ffffff' }); }catch(e){ el.textContent = ''; } }

  /* ---------------------------------------------------------------- joining */
  function join(st){
    const url = C.joinUrl(), short = url.replace(/^https?:\/\//, '').replace(/#join.*/, '');
    document.body.dataset.v8 = 'join';
    st.innerHTML = `<div class="dl8">${brand}<div class="co8"><b>${S.code.slice(0, 2)}<br>${S.code.slice(2)}</b><div class="sc8"><div class="qr8" id="qr8"></div><p>Scan this with your<br>phone to join<small>or go to ${esc(short)}<br>and type the code</small></p></div></div>
      <div class="pe8"><div class="cast8" id="plist"></div><footer><button class="pri8" id="go8">Choose a game</button><button class="sec8" id="set8">${gear}Settings</button><button class="sec8" id="bot8">Add a bot</button><span id="need8"></span></footer></div></div>`;
    qr($('#qr8'), url); $('#go8').onclick = () => { Snd.unlock(); view = 'shelf'; C.redo(); }; $('#set8').onclick = () => settings(); $('#bot8').onclick = e => { e.currentTarget.blur(); Net.send({ t:'addbot' }); };
  }
  /* always square, always as big as fits: nobody's head gets cropped */
  function grid8(pl, n){ if(!pl || !n) return; const u = innerWidth / 100, W = pl.clientWidth, H = pl.clientHeight, gx = 1.2 * u, gy = 1.5 * u; let best = 0, bc = 1; for(let c = 1; c <= n; c++){ const r = Math.ceil(n / c), lab = (n >= 7 ? 2.5 : n > 2 ? 2.9 : 4) * u, z = Math.min((W - gx * (c - 1)) / c, (H - gy * (r - 1)) / r - lab); if(z > best + 1){ best = z; bc = c; } } pl.style.setProperty('--n', bc); pl.style.setProperty('--z', Math.floor(best) + 'px'); }
  addEventListener('resize', () => { const pl = $('#plist'); if(pl && view === 'join') grid8(pl, pl.children.length); });
  function people(){
    const pl = $('#plist'); if(!pl) return; C.hello(); const j = view === 'join', l = !j && hasScores() ? standing() : S.players.filter(p => !p.gone), top = l[0] && l[0].score, n = l.length;
    const sig = view + JSON.stringify(l.map(p => [p.pid, p.avatar, p.color, p.score, p.online, p.photo, p.name])); if(pl.dataset.sig === sig) return; const was = pl.dataset.sig ? pl.querySelectorAll('[data-who]').length : 0; pl.dataset.sig = sig;
    if(j){ grid8(pl, n); pl.className = 'cast8' + (n ? '' : ' none') + (n < 4 ? ' row' : ''); const e = $('#need8'); if(e) e.textContent = n >= 3 ? '' : n ? `${3 - n} more ${n === 2 ? 'person' : 'people'} to start` : ''; $('#go8').classList.toggle('wait', n < 3); }
    pl.innerHTML = l.map((p, i) => `<button data-who="${p.pid}" class="${p.online || p.bot ? '' : 'off'}" style="--c:${p.color};--i:${i}" title="Remove ${esc(p.name)}"><span class="ph8 ${p.photo ? frm(p) : 'chr'}">${pic(p)}</span><b>${esc(p.name)}</b>${!j && top ? `<small>${p.score.toLocaleString('en-CA')}</small>` : p.online || p.bot ? '' : '<small>Offline</small>'}</button>`).join('') || (j ? '<p>Photos show up here<br>as people join.</p>' : '');
    if(n > was && was) pl.lastElementChild.classList.add('new'); window.refit71 && refit71();
  }

  /* ---------------------------------------------------------------- the shelf */
  function shelf(st){
    const v = S.phase === 'vote' || S.phase === 'vote_r', r = S.phase === 'vote_r'; document.body.dataset.v8 = 'shelf'; going = 0;
    st.innerHTML = `<div class="sh8 ${v ? 'vt8' : ''}">${brand}<div class="hd8" id="hd8" aria-live="polite"></div><button class="jo8" id="jo8" title="Back to the join screen"><span><small>Join with code</small><b>${S.code}</b></span><i class="qr8" id="qr8"></i></button><div id="bx8"></div>
      ${v ? `<div class="vb8">${r ? '' : C.timerHtml() + '<div id="who"></div>'}</div>` : `<button class="ar8 l" id="pl8" aria-label="Newer games"><svg viewBox="0 0 24 24"><path d="M15 4l-8 8 8 8"/></svg></button><button class="ar8 r" id="pr8" aria-label="Older games"><svg viewBox="0 0 24 24"><path d="M9 4l8 8-8 8"/></svg></button>
      <div class="ft8"><div class="ac8"><button class="pri8" id="vo8">Vote on phones</button><button class="sec8" id="su8">Surprise us</button></div><div class="row8" id="plist"></div><div class="ac8 r"><span id="pg8"></span><button class="sec8" id="set8">${gear}Settings</button></div></div>`}</div>`;
    qr($('#qr8'), C.joinUrl());
    if(v){ $('#jo8').disabled = true; keys = S.vote.opts; sel = r ? keys.indexOf(S.vote.winner) : -1; put(0, r); if(r) C.later(450, () => { window.Stage && Stage.go(sel); C.later(250, () => FX.cannons(50)); }); head8(); return; }
    $('#jo8').onclick = () => { view = 'join'; C.redo(); }; $('#vo8').onclick = () => Net.send({ t:'vote' }); $('#set8').onclick = () => settings();
    $('#su8').onclick = () => { const on = ORDER.filter(k => !(S.cfg.off || []).includes(k)), f = on.filter(k => !(S.played || []).includes(k)), o = f.length ? f : on, k = o[Math.random() * o.length | 0], i = ORDER.indexOf(k); const pg = Math.floor(i / 5), d = pg - page; page = pg; keys = ORDER.slice(pg * 5, pg * 5 + 5); sel = i % 5; put(d ? Math.sign(d) : 0, !d); C.later(d ? 900 : 200, () => start(i % 5)); };
    $('#pl8').onclick = () => turn(-1); $('#pr8').onclick = () => turn(1); turn(0);
  }
  function turn(d, at){ if(going) return; page = (page + d + pages()) % pages(); keys = ORDER.slice(page * 5, page * 5 + 5); sel = at == null ? (d ? (d > 0 ? 0 : keys.length - 1) : Math.min(Math.max(sel, 0), keys.length - 1)) : at; put(d); if(d) Snd.play('whoosh'); }
  const has3 = () => window.Stage && Stage.spots && document.body.classList.contains('has3d');
  function put(d, same){
    if(has3() && !same) Stage.shelf(keys, d); const b = $('#bx8'); if(!b) return; const v = !!S.vote && /^vote/.test(S.phase), r = S.phase === 'vote_r', off = S.cfg.off || [];
    b.className = has3() ? 'in3' : 'flat'; b.innerHTML = keys.map((k, i) => `<button data-i="${i}" ${v ? 'disabled' : ''} aria-label="${esc(nm(k))}">${has3() ? '' : `<img src="box/${k}.webp?${V}" alt="">`}${k === 'dm' && !v ? '<em>New</em>' : ''}</button><span class="lb8" data-l="${i}"><b>${esc(nm(k))}</b> ${r ? `<i>${S.vote.tally[k]} vote${S.vote.tally[k] === 1 ? '' : 's'}</i>` : `<i>${GAMES[k].v}</i>`}${!v && (S.played || []).includes(k) ? '<u>Played</u>' : ''}</span>`).join('');
    b.querySelectorAll('button').forEach(e => { const i = +e.dataset.i; if(v) return; e.onmouseenter = () => pick(i); e.onclick = () => start(i); }); place(); mark(); const pg = $('#pg8'); if(pg) pg.textContent = `Shelf ${page + 1} of ${pages()}`;
  }
  function place(){ if(!has3() || !$('#bx8')) return; const s = Stage.spots(); if(!s.length) return setTimeout(place, 60); $('#bx8').querySelectorAll('button').forEach((e, i) => { if(s[i]) Object.assign(e.style, { left:s[i].x + 'px', top:s[i].y + 'px', width:s[i].w + 'px', height:s[i].h + 'px' }); }); document.querySelectorAll('.lb8').forEach((e, i) => { if(s[i]) Object.assign(e.style, { left:s[i].cx + 'px', top:s[i].ey + 'px' }); }); }
  addEventListener('resize', () => setTimeout(place, 50));
  function pick(i){ if(going || i === sel) return; sel = i; mark(); Snd.play('tick'); }
  function mark(){ window.Stage && Stage.sel && Stage.sel(sel); document.querySelectorAll('.lb8').forEach((e, i) => e.classList.toggle('on', i === sel)); document.querySelectorAll('#bx8 button').forEach((e, i) => e.classList.toggle('on', i === sel)); head8(); }
  function head8(){ const h = $('#hd8'); if(!h) return; const k = keys[sel]; if(S.phase === 'vote'){ h.innerHTML = '<h1>Vote on your phone</h1><p>The game with the most votes comes off the shelf.</p>'; return; } if(!k) return; if(S.phase === 'vote_r'){ h.innerHTML = `<h1>${esc(nm(k))} wins the vote</h1>`; return; } h.innerHTML = `<h1>${esc(nm(k))}</h1><p>${esc(GAMES[k].blurb)}</p>`; }
  function start(i){ if(going) return; if(S.players.filter(p => !p.gone).length < 3) return toast('You need at least 3 players'); going = 1; sel = i; mark(); Snd.unlock(); Snd.play('whoosh'); const k = keys[i]; if(has3()) Stage.go(i); document.querySelector('.sh8').classList.add('go'); setTimeout(() => { if(isTop()) Net.send({ t:'start', game:k }); setTimeout(() => { if(isTop() && going){ going = 0; C.redo(); } }, 1600); }, has3() ? 620 : 120); }

  /* ---------------------------------------------------------------- drawing and keys */
  let lastPh = '';
  function tv(st, c){
    C = c; const ph = S.phase; if(!/^(lobby|menu|vote|vote_r)$/.test(ph)){ lastPh = ph; delete document.body.dataset.v8; return false; }
    if(ph !== lastPh){ if(ph === 'lobby') view = 'join'; else view = 'shelf'; lastPh = ph; }
    if(view === 'join') join(st); else shelf(st); if(isTop()) people(); else c.update(st); return true;
  }
  const shows = () => view === 'shelf' || !isTop();
  function key(e){ if(!isTop() || !$('#modal').hidden) return false; if(view === 'join'){ if(e.code === 'Enter' && e.target === document.body){ view = 'shelf'; C.redo(); return true; } return false; }
    if(e.code === 'ArrowRight'){ sel < keys.length - 1 ? pick(sel + 1) : turn(1); return true; } if(e.code === 'ArrowLeft'){ sel > 0 ? pick(sel - 1) : turn(-1); return true; } if(e.code === 'ArrowDown' || e.code === 'PageDown'){ turn(1, sel); return true; } if(e.code === 'ArrowUp' || e.code === 'PageUp'){ turn(-1, sel); return true; } if((e.code === 'Enter' || e.code === 'Space') && !e.target.closest('button')){ e.preventDefault(); start(sel); return true; } return false; }

  /* ---------------------------------------------------------------- settings: four plain sections, one job each */
  let tab = 'game';
  const TABS = [['game', 'Game night'], ['games', 'Games'], ['sound', 'Sound'], ['people', 'Players'], ['screen', 'Screen']];
  const seg = (k, cur, o) => `<div class="sg8" data-k="${k}">${o.map(([v, n]) => `<button data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${n}</button>`).join('')}</div>`, row = (t, s, c) => `<div class="rw8"><div><b>${t}</b>${s ? `<small>${s}</small>` : ''}</div>${c}</div>`;
  const sw = (id, on, l) => `<button class="sw8 ${on ? 'on' : ''}" id="${id}" role="switch" aria-checked="${!!on}" aria-label="${l}"><i></i></button>`, sld = (id, v) => `<div class="sl8"><input type="range" id="${id}" min="0" max="100" value="${Math.round(v * 100)}" style="--k:${Math.round(v * 100)}%"><output>${v ? Math.round(v * 100) + '%' : 'Off'}</output></div>`;
  function settings(t){
    if(t) tab = t; const m = $('#modal'), c = S.cfg, inG = !/^(lobby|menu|podium)$/.test(S.phase); let b = '';
    if(tab === 'game') b = row('Timers', 'How long everyone gets to answer', seg('pace', c.pace, [['relaxed', 'Relaxed'], ['normal', 'Normal'], ['fast', 'Fast']])) + row('Game length', 'How many rounds each game runs', seg('len', c.len, [['short', 'Short'], ['normal', 'Normal'], ['long', 'Long']])) + row('Prompts', 'Bolder adds exes, bad decisions and darker jokes', seg('bold', c.bold ? 1 : 0, [[0, 'Everyone'], [1, 'Bolder']])) + row('Non-stop show', 'Phones vote on the next game while the scores are up', sw('nt8', S.night, 'Non-stop show'));
    if(tab === 'games') b = `<p class="nt8">Switched-off games stay out of the vote and Surprise us. You can still start them from the shelf.</p><div class="gl8">${ORDER.map(k => `<button data-g="${k}" class="${(c.off || []).includes(k) ? '' : 'on'}" aria-pressed="${!(c.off || []).includes(k)}"><img src="box/${k}.webp?${V}" alt=""><span>${esc(nm(k))} ${GAMES[k].v}</span><i></i></button>`).join('')}</div>`;
    if(tab === 'sound') b = row('Sound effects', '', sld('sfx8', Snd.vol)) + row('Monty, your host', Host.live_on ? 'He can say your names and answers' : 'Recorded lines only right now', sld('mon8', Host.vol)) + row('How much Monty talks', '', seg('talk', store.get('hosttalk', 'less'), [['less', 'Less'], ['more', 'More']]));
    if(tab === 'people') b = `<div class="pp8">${S.players.filter(p => !p.gone).map(p => `<div><span class="ph8 ${p.photo ? frm(p) : 'chr'}" style="--c:${p.color}">${pic(p)}</span><b>${esc(p.name)}</b><small>${p.bot ? 'Bot' : p.online ? 'Connected' : 'Phone offline'}</small><button data-who="${p.pid}">Remove</button></div>`).join('') || '<p class="nt8">Nobody has joined yet.</p>'}</div><div class="bt8">${inG ? '' : '<button class="sec8" id="ab8">Add a bot</button>'}<button class="sec8" id="ub8">Let blocked phones back in</button></div>`;
    if(tab === 'screen') b = row('Full screen', 'Or press F', `<button class="sec8" id="fs8">${document.fullscreenElement ? 'Exit' : 'Turn on'}</button>`) + (inG ? '' : row('Showcase', 'The animated show for while people arrive', '<button class="sec8" id="sc8">Play</button>') + row('All-time leaderboard', '', '<button class="sec8" id="hl8">Open</button>') + row('Finish tonight', 'Crown the champion and hand out awards', '<button class="sec8" id="en8">End the night</button>') + row('Start over', 'Tonight\'s scores go back to zero. Levels are kept', '<button class="sec8 red" id="rs8">Reset scores</button>')) + `<p class="ky8"><kbd>Space</kbd> pause <kbd>→</kbd> skip <kbd>V</kbd> Monty on or off <kbd>S</kbd> showcase <a href="https://github.com/driftlinegame/FormulaD/blob/main/party/CREDITS.md" target="_blank" rel="noopener">Art credits</a></p>`;
    m.innerHTML = `<div class="st8" role="dialog" aria-label="Settings"><nav><h2>Settings</h2>${TABS.map(([k, n]) => `<button data-t="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}<button class="pri8" id="dn8">Done</button></nav><section>${b}</section></div>`; m.hidden = false; m.onclick = e => { if(e.target === m) m.hidden = true; };
    const on = (id, f) => { const e = m.querySelector('#' + id); if(e) e.onclick = f; }, close = () => { m.hidden = true; };
    on('dn8', close); m.querySelectorAll('[data-t]').forEach(q => q.onclick = () => settings(q.dataset.t));
    m.querySelectorAll('.sg8 button').forEach(q => q.onclick = () => { const k = q.parentNode.dataset.k, v = q.dataset.v; k === 'talk' ? store.set('hosttalk', v) : Net.send({ t:'cfg', [k]:v }); q.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === q)); });
    on('nt8', e => { const x = e.currentTarget, y = !x.classList.contains('on'); x.classList.toggle('on', y); x.setAttribute('aria-checked', y); Net.send({ t:'night', on:y }); });
    m.querySelectorAll('.gl8 button').forEach(q => q.onclick = () => { const o = [...m.querySelectorAll('.gl8 button')].filter(x => x === q ? x.classList.contains('on') : !x.classList.contains('on')).map(x => x.dataset.g); if(ORDER.length - o.length < 4) return toast('Keep at least 4 games on'); q.classList.toggle('on'); q.setAttribute('aria-pressed', q.classList.contains('on')); Net.send({ t:'cfg', off:o }); });
    [['sfx8', Snd, () => Snd.play('tada', { once:200 })], ['mon8', Host, () => { Host.stop(); Host.say('wow'); }]].forEach(([id, o, t]) => { const e = m.querySelector('#' + id); if(!e) return; e.oninput = () => { e.style.setProperty('--k', e.value + '%'); e.nextElementSibling.textContent = +e.value ? e.value + '%' : 'Off'; }; e.onchange = () => { Snd.unlock(); o.vol = e.value / 100; if(+e.value) t(); }; });
    m.querySelectorAll('.pp8 [data-who]').forEach(q => q.onclick = e => { e.stopPropagation(); C.kickCard(q.dataset.who); }); on('ab8', () => { Net.send({ t:'addbot' }); setTimeout(() => { if(!m.hidden && tab === 'people') settings(); }, 350); }); on('ub8', () => { Net.send({ t:'unblock' }); toast('Everyone can join again'); });
    on('fs8', () => { C.full(); close(); }); on('sc8', () => { close(); C.showcase(); }); on('hl8', () => { close(); Net.send({ t:'hall' }); }); on('en8', () => { close(); Net.send({ t:'podium' }); });
    on('rs8', e => { const x = e.currentTarget; if(!x.dataset.y){ x.dataset.y = 1; x.textContent = 'Really reset?'; return; } Net.send({ t:'reset_scores' }); Net.send({ t:'menu' }); close(); });
  }
  return { tv, people, key, settings, shows, isTop, setC:c => { C = Object.assign({}, C, c); } };
})();
