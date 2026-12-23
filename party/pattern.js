/* SCODE Party backdrops: one embossed wallpaper per game, pressed out of the game's own icon. Used by the TV's 3D wall and by the phones. */
window.Pat = (() => {
  const img = {}, get = k => img[k] || (img[k] = new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = `icons/${k}.webp`; }));
  const hex = c => { const n = parseInt(String(c).replace('#', ''), 16); return [n >> 16, n >> 8 & 255, n & 255]; }, mixc = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k)), css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const lift = (c, k) => css(mixc(hex(c), [255, 255, 255], k)), sink = (c, k) => css(mixc(hex(c), [18, 6, 58], k)), rnd = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  const MIX = { lobby:['wave', 'hot', 'scale', 'geo', 'price', 'rush', 'sketch', 'mlt', 'quip', 'imp', 'lm', 'pl', 'ms', 'so', 'fib', 'hilo'], gold:['trophy', 'star'] };
  let grain;
  function noise(){ if(grain) return grain; const c = grain = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), d = g.createImageData(256, 256); for(let i = 0; i < d.data.length; i += 4){ const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 26; } g.putImageData(d, 0, 0); return c; }
  function small(g, k, x, y, r){ g.beginPath(); if(k === 0) g.arc(x, y, r * .55, 0, 7); else if(k === 1){ g.arc(x, y, r * .8, 0, 7); g.arc(x, y, r * .42, 0, 7, true); } else { const w = r * .3; g.roundRect(x - r * .9, y - w, r * 1.8, w * 2, w); g.roundRect(x - w, y - r * .9, w * 2, r * 1.8, w); } g.fill(); }
  /* o: { game, color, calm (0-1: how much the pattern fades in the middle), step, two:[left, right] } */
  async function paint(c, o){
    const W = c.width, H = c.height, g = c.getContext('2d'), names = MIX[o.game] || [o.game], pics = (await Promise.all(names.map(get))).filter(Boolean), two = o.two;
    const base = (x0, w, col) => { g.save(); g.beginPath(); g.rect(x0, 0, w, H); g.clip(); const r = g.createRadialGradient(W / 2, H * (o.ly || .4), 0, W / 2, H * (o.ly || .4), Math.hypot(W, H) * .56); r.addColorStop(0, lift(col, .2)); r.addColorStop(.42, col); r.addColorStop(1, sink(col, .42)); g.fillStyle = r; g.fillRect(x0, 0, w, H); g.restore(); };
    two ? (base(0, W / 2, two[0]), base(W / 2, W / 2, two[1])) : base(0, W, o.color);
    const st = o.step || W / 9, sz = st * .62; let n = 0;
    for(let j = -1, y = st * .1; y < H + st; j++, y += st * .8) for(let x = (j & 1 ? st * .5 : 0); x < W + st; x += st, n++){
      const d = Math.min(1, Math.hypot((x - W / 2) / (W * .46), (y - H * (o.ly || .4)) / (H * .62))), k = 1 - (o.calm == null ? .6 : o.calm) * (1 - d * d), p = pics[(n * 7 + j * 3) % pics.length | 0] || pics[0];
      const col = two ? two[x < W / 2 ? 0 : 1] : o.color;
      if(p){ const a = ((n + j) % 2 ? -1 : 1) * (.16 + rnd(n) * .16); g.save(); g.translate(x, y); g.rotate(a); g.globalAlpha = .5 * k; g.shadowColor = sink(col, .85); g.shadowBlur = st * .06; g.shadowOffsetY = st * .035; g.shadowOffsetX = st * .012; g.globalCompositeOperation = 'luminosity'; g.drawImage(p, -sz / 2, -sz / 2, sz, sz); g.restore(); }
      g.save(); g.globalAlpha = .5 * k; g.fillStyle = sink(col, .3); small(g, n % 3, x + st * .5, y + st * .035, st * .1); g.fillStyle = lift(col, .2); small(g, n % 3, x + st * .5, y, st * .1); g.restore();
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'overlay'; g.fillStyle = g.createPattern(noise(), 'repeat'); g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
    if(o.beams !== false) [[.22, .34], [.78, .66]].forEach(([a, b]) => { const q = g.createLinearGradient(0, 0, 0, H * .95); q.addColorStop(0, 'rgba(255,255,255,.2)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.filter = `blur(${W / 90}px)`; g.beginPath(); g.moveTo(W * (a - .02), -20); g.lineTo(W * (a + .02), -20); g.lineTo(W * (b + .16), H); g.lineTo(W * (b - .16), H); g.fill(); g.filter = 'none'; });
    return c;
  }
  let last = '';
  async function phone(game, color){ const key = game + color; if(key === last) return; last = key; const c = document.createElement('canvas'); c.width = 780; c.height = 1500; try{ await paint(c, { game, color, calm:.5, step:250, beams:false, ly:.3 }); }catch(e){ return; } if(key !== last) return; c.toBlob(b => { if(key !== last || !b) return; const u = URL.createObjectURL(b), old = document.body.dataset.pat; document.body.style.setProperty('--pat', `url(${u})`); document.body.dataset.pat = u; if(old) setTimeout(() => URL.revokeObjectURL(old), 1500); }, 'image/jpeg', .86); }
  return { paint, phone, lift, sink };
})();
