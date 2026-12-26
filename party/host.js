/* SCODE Party: Monty Kazoo, your host. He lives in the TV, runs the show, and has opinions about all of you.
   Recorded lines: voice/lines.json. Lines with names: voice/live.json, spoken live by the voice engine on the host's computer. */
'use strict';
const Host = (() => {
  let have = null, L = {}, V = {}, q = [], cur = null, vol = +(store.get('hostvol') ?? .9), last = '', used = {}, seen = store.get('montyseen', []) || [], base = {}, streak = {}, cold = {}, lead = null, names = null, alive = null, slowEp = -1, fastEp = -1, hurryEp = -1, lastTalk = Date.now(), idles = 0, facts = {}, wasPaused = false, callT = 0, recent = [], told = {}; const said = [];
  const key = s => { let h = 2166136261; const b = new TextEncoder().encode(s); for(const c of b) h = Math.imul(h ^ c, 16777619) >>> 0; return h.toString(16).padStart(8, '0') + (b.length & 0xfff).toString(16).padStart(3, '0'); };
  const pick = a => a[Math.random() * a.length | 0], chance = p => Math.random() < p, nm = pid => (P(pid) || {}).name || '';
  async function load(){ face(); const g = f => fetch(`voice/${f}.json?v=8.1`).then(r => r.json()); try{ const [a, b, c] = await Promise.all([g('have'), g('lines'), g('live')]); have = new Set(a); L = b; V = c; }catch(e){ have = new Set(); } }
  const url = (t, keep) => have.has(key(t)) ? `voice/${key(t)}.ogg?v=5.1` : S && S.voice && store.get('host') ? `${Server.base}/say?room=${S.code}&k=${store.get('host').key}${keep ? '' : '&e=' + S.ep}&t=${encodeURIComponent(t)}` : null;

  /* ------------------------------------------------------------ talking
     say('moment') plays one of the recorded lines, say('any text') reads it. o: { due: ms from now, cap: show the words, keep: survive a new screen, cut: stop everything else, then: sound when he's done, end: call when done } */
  function say(k, o = {}){
    if(!have || vol <= 0 || role !== 'tv') return false; let t = k, cap = o.cap; if(L[k]){ const u = used[k] || [], l = L[k].filter(x => !u.includes(x)); t = pick(l.length ? l : L[k]); used[k] = [t, ...u].slice(0, Math.max(1, L[k].length - 2)); if(cap === undefined) cap = true; }
    const u = url(t, o.keep); if(!u) return false; if(o.cut){ q = []; stop(); }
    const it = { txt:t, b:null, due:Date.now() + (o.due || 0), ttl:o.fresh ? 2600 : o.keep ? 20000 : 12000, ep:S && S.ep, keep:o.keep, cap:cap ? t : '', then:o.then, end:o.end, prio:o.prio || 0 }; q.push(it); if(o.back) setTimeout(() => { if(it.b === null && cur !== it){ it.b = 0; if(S && S.ep === it.ep && !cur) say(o.back); } }, (o.due || 0) + 2800);
    fetch(u).then(r => r.status === 200 ? r.arrayBuffer() : null).then(a => a && Snd.voice ? Snd.ctx.decodeAudioData(a) : null).then(b => { it.b = b || 0; next(); }).catch(() => { it.b = 0; next(); }); setTimeout(next, (o.due || 0) + 20); return true;
  }
  function next(){
    if(cur) return; const now = Date.now(); q = q.filter(it => it.b !== 0 && now - it.due < it.ttl && (it.keep || !S || it.ep === S.ep)); const it = q.find(x => x.due <= now); if(!it) return; if(it.b === null) return void setTimeout(next, 160); if(!Snd.ready || (S && S.paused && !it.keep)) return void setTimeout(next, 400);
    q.splice(q.indexOf(it), 1); const s = Snd.ctx.createBufferSource(), g = Snd.ctx.createGain(); s.buffer = it.b; g.gain.value = vol * 1.1; s.connect(g); g.connect(Snd.voice); cur = s; cur._g = g; cur._keep = it.keep; lastTalk = now; said.push([S ? S.phase : '', it.txt, now - it.due, +it.b.duration.toFixed(1)]); said.length > 300 && said.shift(); Snd.under(true); talk(it.cap, it.b.duration); room(it.b.duration * 1000);
    s.onended = () => { if(cur !== s) return; cur = null; lastTalk = Date.now(); Snd.under(false); hush(); if(it.then) Snd.play(it.then); if(it.end) it.end(); if(!q.length) wrap(); setTimeout(next, 220); }; s.start();
  }
  function stop(){ if(cur){ const c = cur, t = Snd.ctx.currentTime; cur = null; try{ c._g.gain.setValueAtTime(c._g.gain.value, t); c._g.gain.linearRampToValueAtTime(0, t + .09); c.stop(t + .1); }catch(e){} Snd.under(false); hush(1); } }
  /* he's done and everybody has seen the result: get on with the show */
  function wrap(){ if(S && S.deadline && phEp === S.ep && /(_r|_gr|_br|_break)$/.test(S.phase) && S.phase !== 'vote_r'){ const need = Math.max(1900, phAt + Phone.revealMs() + 5200 - Date.now()); if(S.deadline - Date.now() - clockOff > need + 600) Net.send({ t:'pace', cut:1, ms:need }); } }
  /* a reveal never cuts him off: ask the server for the few seconds he needs */
  function room(ms){ if(S && S.deadline && /(_r|_gr|_fr|_br|_vr|^scores|^intro|_i|_break)$/.test(S.phase)){ const l = S.deadline - Date.now() - clockOff; if(l < ms + 700) Net.send({ t:'pace', ms:Math.round(ms + 900) }); } }
  /* a line with names in it. Never repeats one until the others are used up, even on another night */
  function live(cat, d = {}, o = {}){
    if(!S || !S.voice || vol <= 0) return false; let l = V[cat]; if(l && !Array.isArray(l)) l = l[d.k]; if(!l) return false; const fresh = l.filter(x => !seen.includes(key(x))), t = pick(fresh.length ? fresh : l);
    if(!fresh.length) seen = seen.filter(k => !l.some(x => key(x) === k)); seen.push(key(t)); if(seen.length > 400) seen = seen.slice(-400); store.set('montyseen', seen);
    const clean = s => String(s == null ? '' : s).replace(/[\s.!?,;:]+$/, '').slice(0, 60); return say(t.replace(/\{(\w)\}/g, (_, c) => clean(d[c])).replace(/!\?|\?!/g, '?').replace(/(^|[^.][.!?] )([a-z])/g, (m, a, b) => a + b.toUpperCase()), Object.assign({ cap:true }, o));
  }

  /* ------------------------------------------------------------ his face */
  const SVG = `<svg viewBox="0 0 200 236"><defs><linearGradient id="mg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7ab8"/><stop offset=".5" stop-color="#9a62ff"/><stop offset="1" stop-color="#3fa9ff"/></linearGradient><linearGradient id="mc" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#aeb6d6"/><stop offset=".3" stop-color="#fff"/><stop offset=".62" stop-color="#d9def2"/><stop offset="1" stop-color="#8e97bf"/></linearGradient><radialGradient id="mh" cx=".35" cy=".25" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
    <g class="mb"><rect x="88" y="196" width="24" height="40" rx="9" fill="url(#mc)"/><rect x="28" y="22" width="144" height="180" rx="66" fill="url(#mc)"/><rect x="38" y="31" width="124" height="162" rx="57" fill="url(#mg)"/>
    <g stroke="#1d1440" stroke-opacity=".2" stroke-width="5" stroke-linecap="round"><path d="M62 47h76M52 59h96"/><path d="M52 168h96M64 180h72"/></g><rect x="28" y="66" width="144" height="8" rx="4" fill="url(#mc)"/><rect x="38" y="31" width="124" height="162" rx="57" fill="url(#mh)"/>
    <g class="mw" fill="#1d1440"><path d="M58 78q17-13 33-2l-3 7q-13-7-27 2z"/><path d="M142 78q-17-13-33-2l3 7q13-7 27 2z"/></g>
    <g class="me"><ellipse cx="76" cy="103" rx="18" ry="20" fill="#fff"/><ellipse cx="124" cy="103" rx="18" ry="20" fill="#fff"/><g class="mp"><circle cx="79" cy="105" r="9.5" fill="#1d1440"/><circle cx="121" cy="105" r="9.5" fill="#1d1440"/><circle cx="82" cy="101" r="3.4" fill="#fff"/><circle cx="124" cy="101" r="3.4" fill="#fff"/></g></g>
    <g class="mm"><path d="M72 148q28 6 56 0q-2 32-28 32t-28-32z" fill="#4a1030"/><path d="M84 169q16-9 32 0q-6 11-16 11t-16-11z" fill="#ff6b8b"/><path d="M75 149q25 5 50 0l-2 8q-23 4-46 0z" fill="#fff"/></g>
    <path class="ms" d="M100 134c-8-13-27-13-37-3-7 7-18 8-24 1 2 16 20 23 36 17 11-4 20-6 25-8 5 2 14 4 25 8 16 6 34-1 36-17-6 7-17 6-24-1-10-10-29-10-37 3z" fill="#2a1a4e"/><path d="M71 136c8-7 19-6 25 2" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="3.4" stroke-linecap="round"/>
    <g class="mt"><path d="M100 207l-34-15q-6 15 0 30zM100 207l34-15q6 15 0 30z" fill="#ffc62e"/><circle cx="100" cy="207" r="9" fill="#ff8a1f"/><path d="M71 201l18 5M129 201l-18 5" stroke="#fff" stroke-opacity=".6" stroke-width="3" stroke-linecap="round"/></g></g></svg>`;
  window.MontyFace = `<div class="mk">${SVG.replace(/"(m[gch])"/g, '"p$1"').replace(/#(m[gch])\b/g, '#p$1')}</div>`;
  let raf = 0, el = null;
  function face(){ el = document.getElementById('monty'); if(el) el.innerHTML = `<div class="mk">${SVG}</div><p></p>`; }
  function talk(cap, sec){ if(!el || !el.firstChild) face(); if(!el) return; clearTimeout(el._t); const p = el.querySelector('p'); p.textContent = cap || ''; el.className = 'on' + (cap ? ' cap' : ''); cancelAnimationFrame(raf); let m = 0; const f = () => { if(!cur) return; const v = Snd.level(); m += (v - m) * (v > m ? .6 : .3); el.style.setProperty('--m', m.toFixed(3)); raf = requestAnimationFrame(f); }; f(); }
  function hush(now){ if(!el) return; el.style.setProperty('--m', 0); clearTimeout(el._t); el._t = setTimeout(() => { if(!cur) el.className = ''; }, now ? 0 : 900); }

  /* ------------------------------------------------------------ sounds for each screen */
  const pts = o => Object.values(o || {}), T = () => Phone.revealMs(), after = (ms, id, fn) => setTimeout(() => { if(S && S.phase + S.ep === id) fn(); }, ms);
  function sound(ph, id){
    const at = (ms, n, o) => after(ms, id, () => Snd.play(n, o)), dbl = S.rounds && S.round === S.rounds && S.rounds > 1; if(!/^(quip_v|quip_r)$/.test(ph)) Snd.quiet(); if(G7.sounds(ph, at, Snd.drum)) return; if(G6.sounds(ph, at, Snd.drum, (ms, fn) => after(ms, id, fn))) return;
    const end = (t, p) => { const v = pts(p), hit = v.some(x => x >= 200), none = v.length && !v.some(x => x > 0); Snd.drum(t - 120, null); at(t - 120, none ? (chance(.4) ? 'crickets' : 'sad') : hit ? 'tada' : 'hit2', none ? { g:.8 } : {}); if(!none) at(t + 130, hit ? 'cheer' : 'clap', { g:hit ? .9 : .7 }); };
    if(ph === 'intro') return at(120, 'theme'); if(ph === 'vote' || ph === 'geo_v') return at(200, 'spin'); if(ph === 'vote_r') return Snd.drum(620, 'tada'); if(ph === 'geo_vr') return Snd.drum(S.geo.tie ? 3000 : 600, 'tada');
    if(ph === 'scores'){ at(500, 'clap'); return void at(2450, 'tada'); } if(ph === 'podium'){ Snd.drum(2900, null); at(2850, 'win'); return void at(9800, 'ovation', { g:.7 }); }
    if(ph === 'mlt_r') return void Snd.drum(2350, 'hit2'), at(2500, S.mlt.result.unanimous ? 'cheer' : 'laugh2'); if(ph === 'quip_r'){ const s = S.quip; Snd.drum(900, 'hit2'); at(1050, s.sweep ? 'cheer' : s.lv + s.rv ? 'clap' : 'crickets'); return; } if(ph === 'quip_fr') return Snd.drum(1100, 'tada'), at(1250, 'cheer');
    if(ph === 'imp_r'){ const t = 4200 + Object.keys(S.imp.res.votes).length * 400; Snd.drum(t - 100, S.imp.res.caught && S.imp.res.caught.length !== 0 ? 'hit' : 'wrong'); return void at(t + 120, S.imp.res.caught && S.imp.res.caught.length !== 0 ? 'cheer' : 'gasp'); } if(ph === 'imp_gr') return at(500, S.imp.guess_ok ? 'gasp' : 'wrong'), at(900, S.imp.guess_ok ? 'ooh' : 'cheer');
    if(ph === 'fib_r'){ S.fib.reveal.forEach((i, k, a) => { const o = S.fib.opts.find(x => x.i === i), t = 600 + k * 3200, z = k === a.length - 1; at(t, 'whoosh'); if(o.truth){ after(t + 80, id, () => Snd.drum(1500, 'right')); at(t + 1700, o.pickers.length ? 'cheer' : 'gasp'); } else at(t + 1300, o.pickers.length > 1 ? 'laugh' : 'boing'); }); return; }
    if(ph === 'sketch_r'){ S.sketch.reveal.forEach((i, k) => { const o = S.sketch.opts.find(x => x.i === i), t = 400 + k * 2800; at(t, 'whoosh'); at(t + 1200, o.truth ? 'tada' : 'laugh2'); }); return; }
    if(ph === 'wave_r') return end(T(), S.wave.pts); if(ph === 'hot_r') return end(T(), S.hot.res.pts); if(ph === 'scale_r') return void Snd.drum(1600, 'hit2'), end2(T() - 1200, S.scale.pts); if(ph === 'geo_r') return void Snd.drum(1600, 'hit2'), end2(T() - 1200, S.geo.pts); if(ph === 'price_r'){ at(T() - 100, 'cash'); return end(T(), S.price.res.pts); }
    if(ph === 'hilo_r'){ const r = S.hilo.res; Snd.drum(1950, null); at(1950, r.out.length ? (S.hilo.alive.length ? 'wrong' : 'sad') : 'right'); if(r.out.length) at(2350, 'fall'); if(r.back && r.back.length) at(2700, 'rise'); return; }
    if(ph === 'rush_i') return at(200, 'spin'); if(ph === 'rush_p') return at(0, 'go', { g:.7 }); if(ph === 'rush_r') return end(T(), S.rush.res.pts);
    if(ph === 'lm_i' || ph === 'lm_d') return at(150, 'bell'); if(ph === 'lm_r') return at(0, 'buzzer'), after(500, id, () => Snd.drum(650, 'tada')), at(1300, 'cheer'); if(ph === 'an_go'){ [0, 1, 2].forEach(i => at(250 + i * 900, 'count')); return at(3000, 'go'); } if(ph === 'an_r'){ const r = S.an.res, t = T(); Snd.drum(t - 100, r.over ? (r.caught ? 'tada' : 'wrong') : 'hit2'); return at(t + 100, !r.over ? 'ooh' : r.caught ? 'cheer' : 'gasp'); }
    if(ph === 'pl_look') return at(100, 'mystic'); if(ph === 'pl_r'){ S.pl.res.order.forEach((p, i) => at(1600 + i * 1700, p === S.pl.res.odd ? 'gasp' : 'sparkle')); return; } if(ph === 'so_p') return at(0, 'go'); if(ph === 'so_r') return at(0, 'buzzer'), at(700, 'tada'), at(900, 'cheer');
    if(ph === 'ms_b') return at(100, 'bell'); if(ph === 'ms_br') return at(150, 'hit'), at(400, 'ooh'); if(ph === 'ms_f') return at(0, 'go'); if(ph === 'ms_fr') return Snd.drum(1500, 'tada'), at(1650, 'ovation', { g:.8 });
    if(/^(quip_w|quip_fw|fib_w|sketch_d|ms_d|ms_s|ms_c|lm_w|lm_e|pl_w|imp_show|an_show|wave_clue)$/.test(ph)) return at(60, dbl ? 'sparkle' : 'whoosh'); if(/_q$|_v$|_guess$|_fv$|_vote$/.test(ph)) return at(60, dbl ? 'sparkle' : 'whoosh');
    function end2(t, p){ const v = pts(p), hit = v.some(x => x >= 200), none = !v.some(x => x > 0); at(t, none ? 'sad' : hit ? 'right' : 'hit2', none ? { g:.8 } : {}); if(!none) at(t + 150, hit ? 'cheer' : 'clap', { g:.85 }); }
  }

  /* ------------------------------------------------------------ what he says on each screen */
  const F = { quip_w:'write', quip_fv:'pickv', fib_v:'truth', sketch_d:'draw', sketch_w:'lie', sketch_v:'truth', imp_show:'impgo', imp_vote:'imp_vote', lm_w:'lm_write', lm_e:'lm_edit', lm_d:'lm_go', an_show:'an_look', an_vote:'an_vote', pl_look:'pl_look', pl_v:'pl_vote', pl_r:'pl_rev', so_p:'so_go', ms_d:'ms_draw', ms_s:'ms_slog', ms_c:'ms_make', ms_b:'ms_fight', ms_f:'ms_final', geo_v:'geo_v', vote:'vote', rush_i:'rush_go' };
  function cue(){
    if(!S) return; const ph = S.phase, id = ph + S.ep; if(id === last) return; const was = last; last = id; if(cur && !cur._keep) stop();          /* everybody locked in early: he drops the instructions and moves on */ q = q.filter(x => x.keep); sound(ph, id); if(!have) return snap(ph);
    const dbl = S.rounds && S.round === S.rounds && S.rounds > 1, c = k => (dbl ? 1300 : 0) + k;
    if(ph === 'lobby' || ph === 'menu'){ streak = {}; cold = {}; return snap(ph); }
    if(ph === 'intro'){ const again = (S.played || []).includes(S.game), done = null; say(again ? 'again' : 'i_' + S.game, { due:1500, cut:1, end:done, cap:false }); lead = null; streak = {}; cold = {}; alive = null; told = {}; return snap(ph); }
    if(/^(cap|meme|dm)_/.test(ph)) return snap(ph);          /* photo games: the pictures do the talking */
    if(ph === 'vote_r') return void say(`${GAMES[S.vote.winner].name}!`, { due:800 }); if(ph === 'geo_vr') return void say(`${REGION[S.geo.region][0]} it is!`, { due:S.geo.tie ? 3300 : 800 });
    if(ph === 'scores'){ if(!less()) say('scores', { due:500 }); const w = (S.winners || []).filter(P), g = GAMES[S.game] ? GAMES[S.game].name.replace('2.0', 'two point oh') : 'it'; if(w.length === 1) live('winner', { n:nm(w[0]), g }, { due:less() ? 900 : 2700 }); else if(w.length > 1) live('winners', { n:nm(w[0]), m:nm(w[1]) }, { due:2700 }); const h = people(), lo = h.length > 2 && [...h].sort((a, b) => a.last - b.last)[0]; if(lo && w.length && !w.includes(lo.pid) && !less() && chance(.75)) live('loser', { n:lo.name }, { due:6200, then:chance(.4) ? 'sad' : 'laugh2' }); return; }
    if(ph === 'podium'){ const t = [...S.players].sort((a, b) => b.score - a.score)[0]; say('podium', { due:200, keep:1, cut:1 }); if(t && t.score) live('night', { n:t.name, k:t.score }, { due:3600, keep:1, then:'ovation' }); (S.awards || []).slice(0, 3).forEach((a, i) => P(a.pid) && live('trophy', { x:a.title, n:nm(a.pid) }, { due:9000 + i * 2600, keep:1, then:'clap' })); say('bye', { due:19000, keep:1 }); return; }
    if(/(_r|_gr|_fr|_br)$/.test(ph)) return react(ph, id);
    if(dbl && /_q$|_w$|_d$|_clue$|_i$/.test(ph) && !/^quip_w|^ms_|^an_|^sketch_/.test(ph) && !told.dbl){ told.dbl = 1; say('double', { due:250 }); }
    /* the question itself is on the screen, so no captions for it */
    const R = { mlt_q:() => S.mlt.q, hot_q:() => S.hot.take, fib_w:() => S.fib.fact, quip_v:() => S.quip.prompt, quip_fw:() => S.quip.final, geo_q:() => `How big is ${S.geo.tgt.the ? 'the ' : ''}${S.geo.tgt.name}?`, pl_w:() => S.pl.q }[ph];
    if(R){ if(ph === 'fib_w' && S.fib.about) say('personal', { due:200 }); say(R(), { due:c(ph === 'fib_w' && S.fib.about ? 1800 : 450) }); if(ph === 'quip_v'){ say(S.quip.left, { due:1300 }); say(S.quip.right, { due:1500 }); } if(ph === 'fib_w' && chance(.5)) say('lie', { due:c(2500) }); return snap(ph); }
    if(ph === 'wave_clue'){ if(!live('wave_psy', { n:nm(S.wave.psychic) }, { due:c(500) })) say('clue', { due:c(500) }); return snap(ph); } if(ph === 'wave_guess'){ if(!live('wave_clue', { n:nm(S.wave.psychic), x:S.wave.clue }, { due:400 })) say('spin', { due:400 }); return snap(ph); }
    if(ph === 'lm_i'){ say(S.lm.op.text, { due:600 }); live('lm_pick', { n:nm(S.lm.A), m:nm(S.lm.B) }, { due:1400 }); return snap(ph); } if(ph === 'an_go') return void say('an_hold', { due:4700 }); if(ph === 'an_talk'){ say('an_talk', { due:300 }); return void say(G4.SAY[S.an.kind] + S.an.inst + '.', { due:900 }); }
    if(ph === 'pl_a'){ told.pl = (told.pl || 0) + 1; return void (told.pl % 3 === 1 && say('pl_talk', { due:2600 })); } if(ph === 'imp_guess'){ const g = S.imp.res && S.imp.res.accused; if(!live('imp_guess', { n:nm(Array.isArray(g) ? g[0] : (S.imp.imps || [])[0]) }, { due:400 })) say('reveal', { due:400 }); return; } if(ph === 'so_i') return void (S.round > 1 && say('so_fast', { due:500 }));
    told[ph] = (told[ph] || 0) + 1; if(F[ph]){ if(less() ? told[ph] < 2 : told[ph] < 4 || dbl || /^(ms_|vote|geo_v|pl_|lm_d|quip_fv)/.test(ph) || chance(.55)) say(F[ph], { due:c(400) }); } else if(/_q$/.test(ph) && !dbl && chance(.3)) say('start', { due:300 }); snap(ph);
  }
  const less = () => store.get('hosttalk', 'less') === 'less';
  const people = () => { const a = S.players.filter(p => !p.late && !p.gone), h = a.filter(p => !p.bot); return h.length >= 2 ? h : a; };
  function snap(ph){ if(!/^(scores|podium)$/.test(ph)) S.players.forEach(p => base[p.pid] = p.score); }

  /* ------------------------------------------------------------ reactions: what just happened, and who can he tease about it? */
  function react(ph, id){
    if(less() && chance(.6)) return snap(ph);          /* he only speaks up when there's something worth saying */
    const at = T() + 350, C = [], add = (w, cat, d, o) => C.push({ w:w * (recent.includes(cat) ? .45 : 1) * (.7 + Math.random() * .6), cat, d, o }), rec = (w, k, o) => C.push({ w:w * (.7 + Math.random() * .6), k, o }), hs = people(), gain = p => p.score - (base[p.pid] ?? p.score), g = hs.map(p => [p, gain(p)]).sort((a, b) => b[1] - a[1]), top = g[0], low = g[g.length - 1], none = !g.some(x => x[1] > 0), roast = () => ({ then:chance(.5) ? pick(['rimshot', 'laugh', 'laugh2']) : null }), human = pid => P(pid) && hs.some(p => p.pid === pid);
    let two = true;
    if(ph === 'mlt_r'){ const r = S.mlt.result, w = r.winners; if(w.length === 1){ const n = nm(w[0]); r.unanimous ? add(9, 'mlt_all', { n }, roast()) : add(6, 'mlt_win', { n }, roast()); if(r.votes && r.votes[w[0]] === w[0]) add(8, 'mlt_self', { n }); } else if(w.length > 1) rec(6, 'tie'); two = false; }
    else if(ph === 'quip_r'){ const s = S.quip, l = s.lv > s.rv, a = l ? s.lpid : s.rpid, b = l ? s.rpid : s.lpid; if(s.lv === s.rv) rec(6, 'tie'); else { s.sweep ? add(9, 'quip_sweep', { n:nm(a), m:nm(b) }) : add(6, 'quip_win', { n:nm(a), m:nm(b) }); if(s.sweep) rec(5, 'sweep'); } two = false; }
    else if(ph === 'quip_fr'){ const w = (S.quip.winners || [])[0]; if(w) add(7, 'best', { n:nm(w) }); }
    else if(ph === 'imp_r'){ const c = S.imp.res.caught; if(c && c.length !== 0) rec(8, 'imp_caught'); else { add(9, 'imp_free', { n:nm(S.imp.imps[0]) }); rec(4, 'imp_free'); } two = false; } else if(ph === 'imp_gr'){ const n = nm((S.imp.guess && S.imp.guess.pid) || S.imp.imps[0]); S.imp.guess_ok ? add(8, 'imp_ok', { n }) : add(8, 'imp_no', { n, x:S.imp.word }, roast()); }
    else if(ph === 'fib_r'){ const f = S.fib, t = f.opts.find(o => o.truth), b = f.opts.filter(o => !o.truth && o.authors.length).sort((x, y) => y.pickers.length - x.pickers.length)[0]; if(!t.pickers.length) add(8, 'fib_none', {}); if(b && b.pickers.length > 1) add(8, 'fib_fool', { n:nm(b.authors[0]), k:b.pickers.length }); if(t.pickers.length === 1 && human(t.pickers[0])) add(7, 'fib_sharp', { n:nm(t.pickers[0]) }); }
    else if(ph === 'sketch_r'){ add(7, 'sketch_who', { n:nm(S.sketch.art) }, roast()); two = false; }
    else if(ph === 'lm_r'){ const w = S.lm.res.win, a = w === 'A' ? S.lm.A : S.lm.B, b = w === 'A' ? S.lm.B : S.lm.A; w ? add(8, 'lm_win', { n:nm(a), m:nm(b) }) : rec(7, 'tie'); }
    else if(ph === 'an_r'){ const r = S.an.res; rec(9, !r.over ? 'an_away' : r.caught ? 'an_caught' : 'an_escape'); if(!r.over) two = false; }
    else if(ph === 'pl_r') add(8, 'pl_odd', { n:nm(S.pl.res.odd) }); else if(ph === 'so_r'){ const r = S.so.res, N = ['Blue', 'Orange']; if(r.win === null || r.win === undefined) rec(6, 'tie'); else { add(7, 'so_win', { x:N[r.win] }); const o = 1 - r.win; if(r.boom && r.boom[o] > 1) add(6, 'so_boom', { x:N[o] }, { then:'boom' }); } }
    else if(ph === 'ms_br' || ph === 'ms_fr'){ const r = S.ms.res, f = S.ms.fight[r.w] || S.ms.fight[0]; if(ph === 'ms_fr') rec(8, 'ms_win'); else rec(5, 'ms_ko'); if(f && P(f.by)) add(6, 'ms_by', { n:nm(f.by) }, roast()); two = ph === 'ms_fr'; }
    else {
      const G = S[S.game] || {}; if(ph === 'wave_r'){ const v = pts(G.pts), psy = human(G.psychic); if(psy && v.length && v.every(x => !x)) add(9, 'wave_poor', { n:nm(G.psychic), x:G.clue }, roast()); else if(psy && v.filter(x => x > 0).length > v.length * .7) add(6, 'wave_great', { n:nm(G.psychic) }); }
      if(ph === 'hot_r'){ const o = Object.entries(G.ops || {}).filter(([p]) => P(p)), m = o.reduce((s, x) => s + x[1], 0) / (o.length || 1), far = o.filter(([p]) => human(p)).sort((a, b) => Math.abs(b[1] - m) - Math.abs(a[1] - m))[0]; if(far && Math.abs(far[1] - m) > 28) add(8, 'hot_far', { n:nm(far[0]) }); else if(o.length > 2 && o.every(x => Math.abs(x[1] - m) < 12)) add(8, 'hot_agree', {}); }
      if((ph === 'scale_r' || ph === 'geo_r') && G.guesses && (ph === 'geo_r' || G.kind !== 'many')){ const w = Object.entries(G.guesses).filter(([p]) => human(p)).map(([p, v]) => [p, v / G.ratio]).sort((a, b) => Math.abs(Math.log(b[1])) - Math.abs(Math.log(a[1])))[0]; if(w && w[1] >= 2.5) add(9, 'scale_big', { n:nm(w[0]), k:Math.round(w[1]) }, roast()); else if(w && w[1] <= .4) add(8, 'scale_small', { n:nm(w[0]) }, roast()); }
      if(ph === 'price_r'){ const w = Object.entries(G.guesses || {}).filter(([p]) => human(p)).sort((a, b) => b[1] - a[1])[0]; if(w && w[1] > G.price * 2.2) add(9, 'price_over', { n:nm(w[0]), x:Math.round(w[1]) + ' dollars' }, roast()); if(top && top[1] >= 100) add(5, 'price_win', { n:top[0].name }); }
      if(ph === 'hilo_r'){ const r = G.res, o = r.out.find(human), b = (r.back || []).find(human); if(!G.alive.length) rec(9, 'hilo_wipe'); if(o) add(7, 'hilo_out', { n:nm(o) }, { then:'fall' }); if(b) add(8, 'hilo_back', { n:nm(b) }); two = false; if(!o && !b && G.alive.length) return void (chance(.35) && say('okay', { due:at })); }
      if(ph === 'rush_r'){ const o = (G.res.order || []).filter(human); if(o.length > 1){ add(6, 'rush_win', { n:nm(o[0]) }); add(5, 'rush_slow', { n:nm(o[o.length - 1]) }, roast()); } }
      if(none) { rec(7, 'bad', { then:chance(.4) ? 'crickets' : null }); if(low) add(5, 'zero', { n:pick(hs).name }); }
      else if(ph !== 'hilo_r'){ if(top[1] >= 200 && ph !== 'rush_r') add(7, 'perfect', { n:top[0].name }); else if(g[1] && top[1] > g[1][1]) add(4, 'best', { n:top[0].name }); else rec(3, 'okay'); if(!low[1] && g.length > 2) add(4, 'worst', { n:low[0].name }, roast()); }
    }
    C.sort((a, b) => b.w - a.w); const play = (c, due) => c && (c.cat ? live(c.cat, c.d, Object.assign({ due, back:none ? 'bad' : 'okay' }, c.o)) : say(c.k, Object.assign({ due }, c.o))); let done = false; for(const c of C) if(play(c, at)){ done = c; recent.push(c.cat); if(recent.length > 2) recent.shift(); break; } if(!done) say(none ? 'bad' : 'okay', { due:at });
    /* the bigger story of the game */
    const top1 = top && top[1] > 0 ? top[0].pid : null; hs.forEach(p => { const z = gain(p); streak[p.pid] = p.pid === top1 && (!g[1] || g[1][1] < top[1]) ? (streak[p.pid] || 0) + 1 : 0; cold[p.pid] = z > 0 ? 0 : (cold[p.pid] || 0) + 1; });
    const R = [...hs].sort((a, b) => b.score - a.score), l = R[0] && R[1] && R[0].score > R[1].score ? R[0] : null, before = [...hs].sort((a, b) => (base[b.pid] || 0) - (base[a.pid] || 0)), D = [], ad = (w, cat, d, o) => D.push([w * (.6 + Math.random() * .8), cat, d, o]), left = (S.rounds || 0) - (S.round || 0), cz = R.find(p => (cold[p.pid] || 0) >= 3), hot = R.find(p => (streak[p.pid] || 0) >= 3), fp = low && !low[1] ? low[0] : null;
    if(l && lead && l.pid !== lead && P(lead)) ad(9, 'lead', { n:l.name, m:nm(lead) }); if(l) lead = l.pid; if(hot) ad(8, 'streak', { n:hot.name, k:streak[hot.pid] }); if(cz) ad(5, 'cold', { n:cz.name, k:cold[cz.pid] });
    if(R.length > 2){ const d = R[0].score - R[1].score; if(left === 1 && d > 0 && d <= 120) ad(8, 'close', { n:R[0].name, m:R[1].name, k:d }); else if(d > 700 && left > 0) ad(4, 'runaway', { n:R[0].name, k:d }); const z = R[R.length - 1], bz = before[before.length - 1]; if(left > 0 && left < 3 && z.score < R[R.length - 2].score) ad(4, 'last', { n:z.name }, roast()); if(bz && base[bz.pid] < base[before[before.length - 2].pid] && R.indexOf(bz) < R.length - 2) ad(8, 'comeback', { n:bz.name }); }
    const fx = fp && facts[fp.pid] ? Object.entries(facts[fp.pid]).filter(([k, x]) => V.callfact[k] && !seen.includes('f' + fp.pid + k + key(x))) : []; if(fx.length && Date.now() - callT > 75000 && chance(.7)){ const [k, x] = pick(fx); D.push([9.5, 'callfact', { n:fp.name, x, k }, { then:pick(['rimshot', 'laugh', 'laugh2']), mark:'f' + fp.pid + k + key(x) }]); }
    D.sort((a, b) => b[0] - a[0]); const b = D[0]; if(b && (two || b[0] > 9) && chance((b[0] > 7 ? .85 : .5) * (less() ? .35 : 1))) if(live(b[1], b[2], Object.assign({ due:at + 600 }, b[3])) && b[3] && b[3].mark) { seen.push(b[3].mark); callT = Date.now(); }
    snap(ph);
  }

  /* ------------------------------------------------------------ between the big moments: slow thumbs, warnings, hellos */
  const doneNow = () => { const ph = S.phase, a = G4.who(ph) || G3.who(ph); return a || ({ mlt_q:() => S.mlt.voted, quip_w:() => S.quip.done, quip_v:() => S.quip.voted, quip_fw:() => S.quip.done, quip_fv:() => S.quip.voted, imp_vote:() => S.imp.voted, imp_write:() => S.imp.wrote, wave_guess:() => S.wave.guessed, hot_q:() => S.hot.done, fib_w:() => S.fib.done, fib_v:() => S.fib.voted, vote:() => S.vote.voted }[ph] || (() => null))(); };
  let phAt = 0, phEp = -1;
  function tick(){
    if(!S || !have) return; const l = left(), ph = S.phase, now = Date.now(); if(phEp !== S.ep){ phEp = S.ep; phAt = now; }
    if(S.paused !== wasPaused){ wasPaused = S.paused; stop(); say(S.paused ? 'paused' : 'resume', { keep:1, due:150 }); return; }
    if(S.paused) return;
    if(l === 10 && S.deadline && hurryEp !== S.ep && /^(quip_w|quip_fw|fib_w|sketch_d|sketch_w|lm_w|lm_e|pl_w|ms_d|ms_s|ms_c|wave_clue|imp_write)$/.test(ph)){ hurryEp = S.ep; if(!cur) return void say('hurry', { fresh:1 }); }
    if(S.deadline && /_q$|_w$|_guess$|_v$|_fw$|_fv$|_vote$|_write$/.test(ph) && !cur && !q.length){ const d = doneNow(); if(d){ const h = S.players.filter(p => !p.bot && !p.late && !p.gone && !(S.wave && ph === 'wave_guess' && p.pid === S.wave.psychic) && !(ph === 'fib_v' && S.fib.about === p.pid) && !(ph === 'quip_v' && S.quip.authors.includes(p.pid))), w = h.filter(p => !d.includes(p.pid)), t = now - phAt;
      if(!less() && fastEp !== S.ep && t > 1500 && t < 6500 && h.length > 2 && h.length - w.length === 1){ fastEp = S.ep; const f = h.find(p => d.includes(p.pid)); if(f && chance(.22)) return void live('fast', { n:f.name }, { fresh:1 }); }
      if(!less() && slowEp !== S.ep && h.length > 2 && w.length === 1 && l > 5 && t > 9000){ slowEp = S.ep; if(chance(.7)) live('slow', { n:w[0].name }, { fresh:1 }); } } }
    if(ph === 'lobby' && !less() && Snd.ready && !cur && !q.length && idles < 5 && now - lastTalk > 38000 + idles * 20000 && !document.querySelector('#show')){ idles++; say(S.players.filter(p => !p.bot).length < 3 && chance(.5) ? 'wait3' : 'idle'); }
  }
  function joins(){
    if(!S) return; const f = S.facts || {}; Object.keys(f).forEach(p => { const n = Object.keys(f[p]).length, o = facts[p] ? Object.keys(facts[p]).length : 0; if(names && n > o && o === 0 && /^(lobby|menu)$/.test(S.phase)) live('fact', { n:nm(p) }, { keep:1 }); }); facts = f; if(!/^(lobby|menu)$/.test(S.phase)) return;
    const now = S.players.filter(p => !p.bot).map(p => p.pid); if(!names){ names = now; return; } now.filter(p => !names.includes(p)).forEach(p => { Snd.play('join'); if(!live('join', { n:nm(p) }, { keep:1, due:350 })) say('start', { keep:1 }); }); names = now;
  }
  /* browsers keep quiet until the first click, so he says hello on that */
  let hello = false; addEventListener('pointerdown', () => { if(!hello && role === 'tv' && S && S.phase === 'lobby'){ hello = true; setTimeout(() => { if(S.phase === 'lobby'){ Snd.play('theme'); say('welcome', { due:1500, keep:1 }); } }, 350); } });
  return { load, say, live, cue, tick, joins, stop, key, get busy(){ return !!cur || q.length > 0; }, get vol(){ return vol; }, set vol(v){ vol = v; store.set('hostvol', v); if(v <= 0){ q = []; stop(); } }, get live_on(){ return !!(S && S.voice); }, said };
})();
