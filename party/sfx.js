/* SCODE Party sound: real brass, real drums and a real crowd (see CREDITS.md), all mixed for this show. Plays on the TV only. */
'use strict';
const Snd = (() => {
  let ctx = null, out = null, voice = null, meter = null, duck = null, vol = +(store.get('sfxvol') ?? .7), live = new Set(), last = {};
  const hist = [], buf = {}, raw = {}, NAMES = 'theme win tada right wrong hit hit2 roll clap cheer ovation laugh laugh2 ooh gasp crickets rimshot sad horn pop0 pop1 pop2 pop3 pop4 join tick tock buzzer whoosh wipe fall rise wobble boing cash scratch sparkle mystic boom bell spin count go'.split(' ');
  const LEVEL = { tick:.55, tock:.55, wipe:.55, whoosh:.6, clap:.75, crickets:1, roll:.8, theme:.85, sparkle:.9, right:.75, hit2:.8 };
  function graph(){
    if(ctx) return ctx; const C = window.AudioContext || window.webkitAudioContext; if(!C) return null; ctx = new C({ latencyHint:'interactive' });
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -5; lim.ratio.value = 12; lim.attack.value = .002; lim.release.value = .12; lim.connect(ctx.destination);
    out = ctx.createGain(); out.gain.value = vol; duck = ctx.createGain(); out.connect(duck); duck.connect(lim);
    /* Monty's microphone: cut the mud, add presence and air, squeeze it like radio, and a touch of studio room */
    voice = ctx.createGain(); const f = (t, hz, g, q) => { const b = ctx.createBiquadFilter(); b.type = t; b.frequency.value = hz; if(g != null) b.gain.value = g; if(q) b.Q.value = q; return b; }, hp = f('highpass', 85), mud = f('peaking', 320, -3, 1), pres = f('peaking', 3200, 4.5, .8), air = f('highshelf', 8000, 4), cp = ctx.createDynamicsCompressor(), up = ctx.createGain(), wet = ctx.createGain(), cv = ctx.createConvolver();
    cp.threshold.value = -26; cp.ratio.value = 4.5; cp.attack.value = .004; cp.release.value = .16; cp.knee.value = 8; up.gain.value = 1.5; wet.gain.value = .085;
    const n = ctx.sampleRate * .55 | 0, ir = ctx.createBuffer(2, n, ctx.sampleRate); for(let c = 0; c < 2; c++){ const d = ir.getChannelData(c); for(let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2) * (i < 300 ? 0 : 1); } cv.buffer = ir;
    voice.connect(hp); hp.connect(mud); mud.connect(pres); pres.connect(air); air.connect(cp); cp.connect(up); up.connect(lim); up.connect(cv); cv.connect(wet); wet.connect(lim); meter = ctx.createAnalyser(); meter.fftSize = 512; up.connect(meter); return ctx;
  }
  async function load(){ await Promise.all(NAMES.map(async n => { try{ raw[n] = await (await fetch(`sfx/${n}.ogg?v=8.1`)).arrayBuffer(); }catch(e){} })); if(ctx && ctx.state === 'running') decode(); }
  function decode(){ Object.keys(raw).forEach(n => { const a = raw[n]; delete raw[n]; ctx.decodeAudioData(a).then(b => buf[n] = b).catch(() => {}); }); }
  function unlock(){ if(role !== 'tv' && role !== 'show' || !graph()) return; if(ctx.state !== 'running') ctx.resume().then(decode); else decode(); }
  /* o: { g: loudness, at: seconds into the sound, rate, end: fade out after this many ms, once: ms before it may repeat } */
  function play(n, o = {}){
    if(typeof o === 'number') o = { g:1 }; if(role !== 'tv' || vol <= 0 || !ctx || ctx.state !== 'running' || !buf[n]) return null; const t = performance.now(); if(t - (last[n] || 0) < (o.once || 60)) return null; last[n] = t; hist.push([typeof S !== 'undefined' && S ? S.phase : '', n, t | 0]); hist.length > 300 && hist.shift();
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf[n]; s.playbackRate.value = o.rate || 1; g.gain.value = (o.g == null ? 1 : o.g) * (LEVEL[n] || 1); s.connect(g); g.connect(out); s.start(0, o.at || 0);
    const h = { n, stop(ms = 90){ try{ const c = ctx.currentTime; g.gain.cancelScheduledValues(c); g.gain.setValueAtTime(g.gain.value, c); g.gain.linearRampToValueAtTime(0, c + ms / 1000); s.stop(c + ms / 1000 + .02); }catch(e){} live.delete(h); } }; live.add(h); s.onended = () => live.delete(h); if(o.end) setTimeout(() => h.stop(120), o.end); return h;
  }
  /* a drum roll that lands exactly ms from now, then the hit */
  let rolling = null; function drum(ms = 1500, then = 'hit2'){ if(rolling) rolling.stop(40); if(ms < 350) return void play(then); const L = 7.18, s = Math.min(ms / 1000, L); rolling = play('roll', { at:L - s, once:0 }); const me = rolling; setTimeout(() => { if(rolling === me){ if(me) me.stop(30); rolling = null; if(me && then) play(then); } }, ms); }
  function quiet(ms = 250){ if(rolling){ rolling.stop(ms); rolling = null; } live.forEach(h => /^(roll|sad|theme|win|crickets|ovation|mystic)$/.test(h.n) && h.stop(ms)); }
  function under(on){ if(!duck) return; const c = ctx.currentTime; duck.gain.cancelScheduledValues(c); duck.gain.setTargetAtTime(on ? .42 : 1, c, on ? .04 : .25); }
  const d = new Uint8Array(512); function level(){ if(!meter) return 0; meter.getByteTimeDomainData(d); let s = 0; for(let i = 0; i < 512; i += 2){ const v = (d[i] - 128) / 128; s += v * v; } return Math.min(1, Math.sqrt(s / 256) * 4.2); }
  let pops = 0, popT = 0; function pop(){ const t = Date.now(); pops = t - popT > 9000 ? 0 : Math.min(4, pops + 1); popT = t; play('pop' + pops); }
  addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
  return { load, unlock, play, drum, quiet, pop, under, level, tone(){}, fanfare(){ play('tada'); }, get ctx(){ return ctx; }, get voice(){ return graph() && voice; }, get ready(){ return !!ctx && ctx.state === 'running'; }, get vol(){ return vol; }, set vol(v){ vol = v; store.set('sfxvol', v); if(out) out.gain.value = v; }, get loaded(){ return Object.keys(buf).length; }, hist };
})();
