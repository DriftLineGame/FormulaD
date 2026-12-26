/* SCODE Party 8.1: the photo editor. Crop, looks, light and colour, borders. Phone only.
   Everything is done pixel by pixel here on the phone (no canvas filters, which older iPhones ignore). */
const Photo8 = (() => {
  const OUT = 1080, SMALL = 360, KEEP = 3000, FR = [['', 'Colour'], ['none', 'None'], ['white', 'White'], ['black', 'Black'], ['gold', 'Gold'], ['scode', 'SCODE'], ['neon', 'Neon'], ['rainbow', 'Rainbow'], ['candy', 'Candy'], ['wood', 'Wood'], ['film', 'Film'], ['stripe', 'Stripe']];
  const ZERO = { b:0, c:0, s:0, w:0, h:0, k:0, v:0 };
  const LOOKS = [['Original', {}], ['Bright', { b:16, c:6, s:8, h:10 }], ['Vivid', { c:16, s:34, k:20 }], ['Warm', { w:30, s:10, b:4 }], ['Cool', { w:-28, c:8 }], ['Soft', { c:-16, b:10, s:-6, h:18 }], ['Drama', { c:34, s:-14, v:44, k:30 }], ['Film', { c:-8, s:-22, w:18, v:28, h:12 }], ['Mono', { s:-100, c:14 }], ['Noir', { s:-100, c:42, v:52, k:24 }]];
  const ADJ = [['b', 'Brightness'], ['c', 'Contrast'], ['h', 'Shadows'], ['s', 'Colour'], ['w', 'Warmth'], ['k', 'Sharpness', 0], ['v', 'Vignette', 0]];
  let was8 = '', el = null, src = null, st = null, tab = 'crop', raf = 0, saving = false;
  const fresh = () => ({ z:1, x:.5, y:.5, r:0, q:0, f:0, a:Object.assign({}, ZERO), look:0, fr:'', fw:2 });

  /* ---------------------------------------------------------------- the original stays on this phone, so you can come back and change your mind */
  const db = () => new Promise((ok, no) => { const r = indexedDB.open('scode-party', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const io = async (mode, f) => { try{ const d = await db(); return await new Promise(ok => { const t = d.transaction('p', mode), r = f(t.objectStore('p')); t.oncomplete = () => { ok(r && r.result); d.close(); }; t.onerror = t.onabort = () => { ok(null); d.close(); }; }); }catch(e){ return null; } };
  const put = (k, v) => io('readwrite', s => s.put(v, k)), get = k => io('readonly', s => s.get(k)), forget = () => io('readwrite', s => s.clear());
  /* saved as plain bytes: some iPhones lose stored files */
  const pack = async b => ({ type:b.type, buf:await b.arrayBuffer() }), unpack = o => o && o.buf ? new Blob([o.buf], { type:o.type }) : null;
  const blob = (c, q) => new Promise(ok => c.toBlob(ok, 'image/jpeg', q)), canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const load = f => new Promise((ok, no) => { const i = new Image(), u = typeof f === 'string' ? f : URL.createObjectURL(f); i.onload = () => { ok(i); if(u !== f) setTimeout(() => URL.revokeObjectURL(u), 2000); }; i.onerror = () => { if(u !== f) URL.revokeObjectURL(u); no(); }; i.src = u; });
  function shrink(i, max){ const w = i.naturalWidth || i.width, h = i.naturalHeight || i.height, k = Math.min(1, max / Math.max(w, h)), c = canvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height); return c; }

  /* ---------------------------------------------------------------- drawing */
  const geo = S => { const a = st.r * Math.PI / 180, n = Math.abs(Math.cos(a)) + Math.abs(Math.sin(a)), k = S * n / Math.min(src.width, src.height) * st.z; return { a:a + st.q * Math.PI / 2, k, half:S * n / 2 / k }; };
  function clampPos(){ const g = geo(1), mx = g.half / src.width, my = g.half / src.height; st.x = Math.max(mx, Math.min(1 - mx, st.x)); st.y = Math.max(my, Math.min(1 - my, st.y)); }
  function crop(c, S){ clampPos(); const g = c.getContext('2d', { willReadFrequently:true }), o = geo(S); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.translate(S / 2, S / 2); if(st.f) g.scale(-1, 1); g.rotate(o.a); g.scale(o.k, o.k); g.drawImage(src, -st.x * src.width, -st.y * src.height); return g; }
  function grade(g, S, A){
    if(!Object.values(A).some(v => v)) return; const im = g.getImageData(0, 0, S, S), d = im.data, lut = [0, 1, 2].map(() => new Uint8ClampedArray(256)), con = Math.tan((A.c / 100 * .62 + 1) * Math.PI / 4), wr = A.w / 100;
    for(let i = 0; i < 256; i++){ let v = i / 255; v = Math.pow(v, Math.pow(2, -A.b / 100 * 1.1)); v += A.h / 100 * .42 * v * Math.pow(1 - v, 3) * 2.4; v = (v - .5) * con + .5; lut[0][i] = v * 255 * (1 + wr * .16); lut[1][i] = v * 255 * (1 + wr * .02); lut[2][i] = v * 255 * (1 - wr * .2); }
    const sat = 1 + A.s / 100 * (A.s > 0 ? .9 : 1), vig = A.v / 100 * .85, mid = S / 2, inv = 1 / (mid * mid * 2);
    for(let y = 0, p = 0; y < S; y++){ const dy = (y - mid) * (y - mid); for(let x = 0; x < S; x++, p += 4){ let r = lut[0][d[p]], q = lut[1][d[p + 1]], b = lut[2][d[p + 2]]; if(sat !== 1){ const l = r * .299 + q * .587 + b * .114; r = l + (r - l) * sat; q = l + (q - l) * sat; b = l + (b - l) * sat; } if(vig){ const e = ((x - mid) * (x - mid) + dy) * inv, k = 1 - vig * Math.max(0, e - .1) * 1.2; r *= k; q *= k; b *= k; } d[p] = r; d[p + 1] = q; d[p + 2] = b; } }
    if(A.k > 0){ const o = new Uint8ClampedArray(d), n = A.k / 100 * .8, W = S * 4, s = Math.max(1, Math.round(S / 720)) * 4, t = s / 4 * W; for(let y = s / 4; y < S - s / 4; y++) for(let x = s / 4, p = y * W + s; x < S - s / 4; x++, p += 4) for(let c = 0; c < 3; c++){ const i = p + c; d[i] = o[i] + n * (4 * o[i] - o[i - s] - o[i + s] - o[i - t] - o[i + t]) * .5; } }
    g.putImageData(im, 0, 0);
  }
  function paint(){ raf = 0; if(!el || !src) return; const c = el.querySelector('#cv8'), S = c.width; grade(crop(c, S), S, st.a); const m = el.querySelector('#mn8'); if(m) m.getContext('2d').drawImage(c, 0, 0, m.width, m.height); }
  const redraw = () => { if(!raf) raf = requestAnimationFrame(paint); };

  /* ---------------------------------------------------------------- the screen */
  const fcls = (f, w) => f ? `fr8 fr-${f} fw${w}` : 'frc', sl = (id, n, v, lo, hi, step = 1) => `<label class="s8"><span>${n}</span><input type="range" data-s="${id}" min="${lo}" max="${hi}" step="${step}" value="${v}"><output>${show(id, v)}</output></label>`;
  const show = (id, v) => id === 'z' ? (+v).toFixed(1) + '×' : id === 'r' ? v + '°' : (v > 0 ? '+' : '') + v;
  function pickFile(){ const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.style.display = 'none'; document.body.append(i); i.onchange = async () => { const f = i.files && i.files[0]; i.remove(); if(!f) return; toast('Opening your photo…'); try{ const m = await load(f); const old = st; src = shrink(m, KEEP); st = fresh(); if(old){ st.fr = old.fr; st.fw = old.fw; } st.isNew = 1; tab = 'crop'; build(); $('#toast').hidden = true; }catch(e){ toast('That photo didn\'t open. Try another one, or take a screenshot of it.'); } }; i.click(); }
  async function open(){ const p = S && P(me); if(!p) return; tab = 'crop'; if(!p.photo) return pickFile(); const b = unpack(await get('src')), s = await get('st'); if(!b){ if(!Me.get('photo')) return pickFile(); try{ src = shrink(await load(Me.get('photo')), KEEP); }catch(e){ return pickFile(); } st = fresh(); st.fr = p.fr || ''; st.fw = p.fw || 2; } else { try{ src = shrink(await load(b), KEEP); }catch(e){ return pickFile(); } st = Object.assign(fresh(), s || {}); st.a = Object.assign({}, ZERO, st.a); st.isNew = 0; } build(); }
  function close(){ if(el) el.remove(); el = null; src = null; cancelAnimationFrame(raf); raf = 0; }
  function build(){
    if(el) el.remove(); const p = P(me) || {}; el = document.createElement('div'); el.id = 'ed8'; el.style.setProperty('--c', p.color || '#2b3bff');
    el.innerHTML = `<header><button id="cx8">Cancel</button><b>Your photo</b><button id="ok8">Save</button></header><div class="vw8" id="vw8"><canvas id="cv8" width="720" height="720"></canvas><i class="gd8"></i></div>
      <nav>${[['crop', 'Crop'], ['look', 'Looks'], ['light', 'Adjust'], ['frame', 'Border']].map(([k, n]) => `<button data-t="${k}">${n}</button>`).join('')}</nav><section id="pn8"></section>`;
    document.body.append(el); el.querySelector('#cx8').onclick = close; el.querySelector('#ok8').onclick = () => save(); el.querySelectorAll('nav button').forEach(b => b.onclick = () => { tab = b.dataset.t; panel(); }); gestures(el.querySelector('#vw8')); panel(); redraw(); was8 = JSON.stringify(st);
  }
  function panel(){
    el.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.t === tab)); const s = el.querySelector('#pn8'); el.dataset.tab = tab; s.scrollTop = 0;
    if(tab === 'crop') s.innerHTML = sl('z', 'Zoom', st.z, 1, 5, .01) + sl('r', 'Straighten', st.r, -45, 45) + `<div class="bt9"><button data-b="turn">Turn</button><button data-b="flip">Flip</button><button data-b="reset">Reset</button><button data-b="new">New photo</button></div><p>Drag to move and pinch to zoom. Games show what's inside the circle.</p>`;
    if(tab === 'look'){ s.innerHTML = `<div class="lk8">${LOOKS.map(([n], i) => `<button data-l="${i}" class="${st.look === i ? 'on' : ''}"><canvas width="150" height="150"></canvas><span>${n}</span></button>`).join('')}</div>`; s.querySelectorAll('.lk8 canvas').forEach((c, i) => setTimeout(() => { if(el && c.isConnected) grade(crop(c, 150), 150, Object.assign({}, ZERO, LOOKS[i][1])); }, i * 12)); }
    if(tab === 'light') s.innerHTML = `<div class="bt9"><button data-b="auto">Auto fix</button><button data-b="clear">Clear all</button></div>` + ADJ.map(([k, n, lo]) => sl(k, n, st.a[k], lo === 0 ? 0 : -100, 100)).join('');
    if(tab === 'frame'){ s.innerHTML = `<div class="sg9">${[[1, 'Thin'], [2, 'Medium'], [3, 'Thick']].map(([v, n]) => `<button data-w="${v}" class="${st.fw === v ? 'on' : ''}">${n}</button>`).join('')}</div><div class="fr9">${FR.map(([k, n]) => `<button data-f="${k}" class="${st.fr === k ? 'on' : ''}"><span class="av hasph ${fcls(k, st.fw)}"><canvas width="160" height="160"></canvas></span><b>${n}</b></button>`).join('')}</div>`; const c = canvas(320); grade(crop(c, 320), 320, st.a); s.querySelectorAll('.fr9 canvas').forEach(q => { const g = q.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, 160, 160); }); }
    s.querySelectorAll('input').forEach(i => { const f = () => i.style.setProperty('--k', (i.value - i.min) / (i.max - i.min) * 100 + '%'); f(); i.oninput = () => { const k = i.dataset.s, v = +i.value; if(k === 'z' || k === 'r') st[k] = v; else { st.a[k] = v; st.look = -1; } i.nextElementSibling.textContent = show(k, v); f(); redraw(); }; });
    s.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { st.look = +b.dataset.l; st.a = Object.assign({}, ZERO, LOOKS[st.look][1]); s.querySelectorAll('[data-l]').forEach(q => q.classList.toggle('on', q === b)); redraw(); });
    s.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { st.fr = b.dataset.f; s.querySelectorAll('[data-f]').forEach(q => q.classList.toggle('on', q === b)); ring(); }); s.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { st.fw = +b.dataset.w; panel(); });
    s.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { const k = b.dataset.b; if(k === 'new') return pickFile(); if(k === 'turn') st.q = (st.q + (st.f ? 3 : 1)) % 4; if(k === 'flip') st.f ^= 1; if(k === 'reset') Object.assign(st, { z:1, x:.5, y:.5, r:0, q:0, f:0 }); if(k === 'clear'){ st.a = Object.assign({}, ZERO); st.look = 0; } if(k === 'auto') auto(); if(k !== 'turn' && k !== 'flip') panel(); redraw(); });
    ring();
  }
  /* on the Border tab the preview turns into the finished badge */
  const ring = () => { const v = el.querySelector('#vw8'); v.className = 'vw8' + (tab === 'frame' ? ' av hasph ' + fcls(st.fr, st.fw) : ''); };
  function auto(){ const c = canvas(160), d = crop(c, 160).getImageData(0, 0, 160, 160).data, h = new Uint32Array(256); let sm = 0, R = 0, B = 0; for(let i = 0; i < d.length; i += 4){ const l = d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114 | 0; h[l]++; sm += Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]); R += d[i]; B += d[i + 2]; } const n = d.length / 4, at = q => { let t = 0; for(let i = 0; i < 256; i++){ t += h[i]; if(t >= n * q) return i; } return 255; }, lo = at(.02), mid = at(.5), hi = at(.98), lim = (v, a, b) => Math.round(Math.max(a, Math.min(b, v)));
    st.a = Object.assign({}, ZERO, { b:lim((122 - mid) * .42, -24, 42), c:lim((205 - (hi - lo)) * .3, 0, 32), h:lim((58 - at(.2)) * .45, 0, 30), s:lim((62 - sm / n) * .4, 0, 22), w:lim((B - R) / n * .3, -14, 14), k:22 }); st.look = -1; }
  function gestures(v){
    const pt = new Map(); let g0 = null; const two = () => { const [a, b] = [...pt.values()]; return { d:Math.hypot(a.x - b.x, a.y - b.y), t:Math.atan2(b.y - a.y, b.x - a.x) }; };
    const move = (dx, dy) => { const S = v.clientWidth, o = geo(S), x = st.f ? -dx : dx, c = Math.cos(-o.a), s = Math.sin(-o.a); st.x -= (x * c - dy * s) / o.k / src.width; st.y -= (x * s + dy * c) / o.k / src.height; clampPos(); };
    const zoom = z => { st.z = Math.max(1, Math.min(5, z)); const i = el.querySelector('[data-s="z"]'); if(i){ i.value = st.z; i.oninput(); } };
    v.addEventListener('pointerdown', e => { if(tab === 'frame') return; v.setPointerCapture(e.pointerId); pt.set(e.pointerId, { x:e.clientX, y:e.clientY }); if(pt.size === 2) g0 = Object.assign(two(), { z:st.z }); });
    v.addEventListener('pointermove', e => { const p = pt.get(e.pointerId); if(!p) return; const dx = (e.clientX - p.x) / pt.size, dy = (e.clientY - p.y) / pt.size; p.x = e.clientX; p.y = e.clientY; move(dx, dy); if(pt.size === 2 && g0) zoom(g0.z * two().d / g0.d); redraw(); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => v.addEventListener(t, e => { pt.delete(e.pointerId); g0 = null; })); v.addEventListener('wheel', e => { e.preventDefault(); zoom(st.z * Math.exp(-e.deltaY / 500)); redraw(); }, { passive:false });
  }

  /* ---------------------------------------------------------------- saving and sending */
  /* Order matters: the TV gets a small copy right away over the game connection, then the full one. Storing it for next time comes last. */
  async function save(){
    if(saving || !el || !src) return; saving = true; const b = el.querySelector('#ok8'); b.textContent = 'Saving…'; b.disabled = true; let big, small, url, keep, from;
    try{
      await new Promise(r => setTimeout(r, 30)); const c = canvas(OUT); grade(crop(c, OUT), OUT, st.a); let q = .93; big = await blob(c, q); while(big.size > 1100000 && q > .6) big = await blob(c, q -= .07);
      small = await blob(shrink(c, SMALL), .86); url = await dataUrl(small); for(let k = .8; url.length > 85000 && k > .3; k -= .12) url = await dataUrl(await blob(shrink(c, SMALL), k)); keep = Object.assign({}, st, { id:Date.now() }); from = st.isNew ? src : null; delete keep.isNew;
    }catch(e){ saving = false; if(el){ b.textContent = 'Save'; b.disabled = false; } toast('Something went wrong with that photo. Try again.'); return; }
    saving = false; close(); try{ Me.set('photo', url); Me.set('pid8', keep.id); Me.set('unsent', { id:keep.id, fr:keep.fr, fw:keep.fw }); }catch(e){} mem = { id:keep.id, big }; deliver(keep.id, big, small, url, keep.fr, keep.fw);
    if(from) await put('src', await pack(await blob(from, .92))); await put('big', Object.assign(await pack(big), { id:keep.id })); await put('st', keep);
  }
  const dataUrl = b => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); });
  /* the newest photo always wins: it cancels any older upload, and keeps trying until the server says it has it */
  let job = 0, ctl = null, mem = null, quick = 0;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function deliver(id, big, small, url, fr, fw){
    const my = ++job; if(ctl) ctl.abort(); if(url && quick !== id){ quick = id; Net.send({ t:'photo', data:url, f:fr || '', w:fw || 2, id }); toast('Your photo is on its way to the TV'); }
    for(let i = 0; my === job; i++){
      const seat = store.get('seat'); if(seat && me && Server.base){ const a = ctl = new AbortController(), t = setTimeout(() => a.abort(), 20000 + Math.min(i, 4) * 10000);
        try{ const r = await fetch(`${Server.base}/face/${seat.code}/${seat.pid}?k=${seat.key}&n=${id}&sm=${small.size}&f=${fr || ''}&w=${fw || 2}`, { method:'POST', body:new Blob([small, big], { type:'text/plain' }), signal:a.signal }); clearTimeout(t); if(my !== job) return; if(r.ok){ Me.set('unsent', null); toast('Looking good!'); return; } if(r.status === 415){ Me.set('unsent', null); return; } }catch(e){ clearTimeout(t); } }
      if(my !== job) return; await wait(Math.min(15000, 1200 * (i + 1)));
    }
  }
  /* back for another night, or an upload that never made it: send the newest photo by itself */
  async function again(){ const id = Me.get('pid8') || 0, url = Me.get('photo'), u = Me.get('unsent'); if(!url) return; const s = await Promise.race([get('st'), wait(1500)]) || {}, f = u || s; try{ const small = await blob(shrink(await load(url), SMALL), .88); let big = mem && mem.id === id ? mem.big : null; if(!big){ const o = await Promise.race([get('big'), wait(2500)]); if(o && (!id || !o.id || o.id === id)) big = unpack(o); } if(!big) big = await blob(shrink(await load(url), OUT), .92); deliver(id || Date.now(), big, small, url, f.fr, f.fw); }catch(e){} }
  const pending = () => !!Me.get('unsent'), drop = () => { job++; if(ctl) ctl.abort(); Me.set('unsent', null); return forget(); };
  /* you can edit in the middle of a game too. If a question comes up, it saves what you had and gets out of the way */
  let ph0 = ''; function phase(ph){ const was = ph0; ph0 = ph; if(el && !saving && ph !== was && /_(q|w|v|fw|fv|clue|write|vote|guess|d|c|p|s|b|f|n|talk|e|m|j)$/.test(ph)) st.isNew || touched() ? save() : close(); }
  const touched = () => JSON.stringify(st) !== was8;
  return { open, again, pending, forget:drop, phase, get busy(){ return !!el; } };
})();
