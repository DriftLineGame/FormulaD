/* Formula D · SCODE — big-screen effects: the 3D dice reveal and the 3D DRS wing.
   Uses three.js when it has loaded; falls back to a flat 2D version otherwise. */
const FX = (() => {
  const GEARCOL = { 1:'#f2c200', 2:'#ff8a1f', 3:'#e3262e', 4:'#2e9e57', 5:'#8e44c9', 6:'#2f6fe0', black:'#1a1c22' };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  let R = null;     // shared renderer

  function renderer(){
    if(R) return R;
    if(!window.THREE) return null;
    const T = window.THREE;
    const rnd = new T.WebGLRenderer({ antialias:true, alpha:true });
    rnd.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    R = { T, rnd };
    return R;
  }
  function overlay(host, cls){
    const o = document.createElement('div'); o.className = 'fx ' + (cls || '');
    host.appendChild(o);
    return o;
  }
  // run a frame loop for ms; fn(t 0..1, elapsed ms). Always finishes, even if frames are throttled.
  function play(ms, fn){
    return new Promise(res => {
      const t0 = performance.now(); let done = false, last = 0, iv = null;
      const end = () => { if(done) return; done = true; clearInterval(iv); try{ fn(1, ms); }catch(e){} res(); };
      const step = now => { if(done) return; last = performance.now(); const e = Math.max(0, now - t0); const k = Math.min(1, e / ms); try{ fn(k, e); }catch(err){ return end(); } if(k >= 1) end(); };
      const raf = now => { step(now); if(!done) requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
      iv = setInterval(() => { if(performance.now() - last > 45) step(performance.now()); }, 30);
      setTimeout(end, ms + 1500);
    });
  }

  /* ---------------------------------------------------------------- dice */
  function dieGeometry(T, kind){
    switch(kind){
      case 1: return new T.TetrahedronGeometry(1.25);
      case 2: return new T.BoxGeometry(1.45, 1.45, 1.45);
      case 3: return new T.OctahedronGeometry(1.2);
      case 4: return new T.DodecahedronGeometry(1.15);
      case 6: return new T.IcosahedronGeometry(1.18, 1);
      default: return new T.IcosahedronGeometry(1.18);       // d20 (gear 5 and the black die)
    }
  }
  async function dice(host, { kind = 'black', value = '?', label = '', sub = '', color = null } = {}){
    const col = color || GEARCOL[kind] || GEARCOL.black;
    const o = overlay(host, 'fx-dice');
    o.innerHTML = `<div class="fx-num" style="--c:${col}"><b>${value}</b><span>${label}</span><small>${sub}</small></div>`;
    const num = o.querySelector('.fx-num');
    const r = renderer();
    if(!r){   // 2D fallback
      num.classList.add('show'); await wait(1700); o.classList.add('out'); await wait(300); o.remove(); return;
    }
    const { T, rnd } = r;
    const w = host.clientWidth, h = host.clientHeight;
    rnd.setSize(w, h); o.prepend(rnd.domElement);
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, w / h, .1, 100);
    cam.position.set(0, 3.2, 9); cam.lookAt(0, 0, 0);
    scene.add(new T.HemisphereLight(0xffffff, 0x303040, .9));
    const key = new T.DirectionalLight(0xffffff, 1.15); key.position.set(3, 6, 4); scene.add(key);
    const rim = new T.DirectionalLight(new T.Color(col), .7); rim.position.set(-4, 2, -3); scene.add(rim);
    const geo = dieGeometry(T, kind);
    const mat = new T.MeshStandardMaterial({ color:new T.Color(col), roughness:.32, metalness:.15, flatShading:true });
    const die = new T.Mesh(geo, mat);
    die.add(new T.LineSegments(new T.EdgesGeometry(geo), new T.LineBasicMaterial({ color:kind === 'black' ? 0x7d8597 : 0xffffff, transparent:true, opacity:.55 })));
    scene.add(die);
    const shadow = new T.Mesh(new T.CircleGeometry(1.1, 40), new T.MeshBasicMaterial({ color:0x000000, transparent:true, opacity:.35 }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = -1.25; scene.add(shadow);
    const spin = new T.Vector3(7 + Math.random() * 3, 5 + Math.random() * 3, 3);
    // 1) roll in and bounce  2) rock on an edge  3) drop and reveal
    await play(2050, (k, e) => {
      if(e < 950){
        const t = e / 950, x = -7 + 7 * easeOut(t);
        const bounce = Math.abs(Math.sin(t * Math.PI * 3)) * (1 - t) * 2.2;
        die.position.set(x, bounce, 0);
        die.rotation.set(spin.x * (1 - easeOut(t)) * 2.4, spin.y * (1 - easeOut(t)) * 2.4, spin.z * (1 - t));
      } else if(e < 1750){
        const t = (e - 950) / 800;
        die.position.set(0, .12 * (1 - t), 0);
        die.rotation.set(.62 + Math.sin(t * Math.PI * 4.5) * .32 * (1 - t), .4, Math.sin(t * Math.PI * 3) * .18 * (1 - t) + .62 * (1 - t));
      } else {
        const t = (e - 1750) / 300;
        die.position.y = 0; die.rotation.set(.62 * (1 - t) + .35 * t, .4, 0);
      }
      shadow.scale.setScalar(1 - Math.min(.5, die.position.y * .2));
      rnd.render(scene, cam);
    });
    num.classList.add('show');
    await play(1050, k => { die.scale.setScalar(1 - .45 * easeOut(Math.min(1, k * 2))); die.rotation.y += .01; rnd.render(scene, cam); });
    o.classList.add('out'); await wait(280);
    geo.dispose(); mat.dispose(); o.remove();
  }

  /* ---------------------------------------------------------------- DRS wing */
  async function drs(host, { color = '#ffd23a', name = '', bonus = 3 } = {}){
    const o = overlay(host, 'fx-drs');
    o.style.setProperty('--c', color);
    o.innerHTML = `<div class="fx-drs-text"><b>DRS OPEN</b><span>${name}</span><small>+${bonus} space${bonus === 1 ? '' : 's'}</small></div>`;
    const r = renderer();
    if(!r){ o.classList.add('flat'); await wait(2400); o.classList.add('out'); await wait(300); o.remove(); return; }
    const { T, rnd } = r;
    const w = host.clientWidth, h = host.clientHeight;
    rnd.setSize(w, h); o.prepend(rnd.domElement);
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, w / h, .1, 100);
    cam.position.set(-3.2, 3.4, 12.5); cam.lookAt(0, .5, 0);
    scene.add(new T.HemisphereLight(0xffffff, 0x223, .85));
    const key = new T.DirectionalLight(0xffffff, 1.2); key.position.set(-3, 6, 5); scene.add(key);
    const back = new T.DirectionalLight(new T.Color(color), .8); back.position.set(4, 3, -5); scene.add(back);
    const paint = new T.MeshStandardMaterial({ color:new T.Color(color), roughness:.3, metalness:.35 });
    const carbon = new T.MeshStandardMaterial({ color:0x15161a, roughness:.45, metalness:.4 });
    const glass = new T.MeshStandardMaterial({ color:0x2a2e38, roughness:.3, metalness:.2, transparent:true, opacity:.22, depthWrite:false });
    const wing = new T.Group(); scene.add(wing);
    // aerofoil profile (chord along x, thickness y), extruded across the car (z)
    const foil = (chord, thick) => {
      const s = new T.Shape();
      s.moveTo(0, 0); s.bezierCurveTo(chord * .15, thick * 1.1, chord * .55, thick * 1.05, chord, thick * .15);
      s.lineTo(chord, 0); s.bezierCurveTo(chord * .6, -thick * .25, chord * .2, -thick * .3, 0, 0);
      const g = new T.ExtrudeGeometry(s, { depth:5.2, bevelEnabled:false });
      g.translate(0, 0, -2.6); return g;
    };
    const main = new T.Mesh(foil(1.9, .32), paint); main.position.set(-1.1, 0, 0); main.rotation.z = -.12; wing.add(main);
    const flapPivot = new T.Group(); flapPivot.position.set(.55, .42, 0); wing.add(flapPivot);
    const flap = new T.Mesh(foil(1.25, .22), paint); flapPivot.add(flap);
    for(const z of [-2.68, 2.68]){
      const ep = new T.Mesh(new T.BoxGeometry(3.6, 2.3, .1), glass); ep.position.set(-.1, .55, z); wing.add(ep);
      ep.add(new T.LineSegments(new T.EdgesGeometry(ep.geometry), new T.LineBasicMaterial({ color:0x9aa3b5, transparent:true, opacity:.6 })));
      const stripe = new T.Mesh(new T.BoxGeometry(3.62, .22, .11), paint); stripe.position.set(-.1, 1.6, z); wing.add(stripe);
    }
    const pylon = new T.Mesh(new T.BoxGeometry(.5, 1.8, .14), carbon); pylon.position.set(-.3, -1, 0); wing.add(pylon);
    wing.rotation.y = -.15; wing.scale.setScalar(1.25);
    // airflow streaks
    const streaks = [];
    const smat = new T.MeshBasicMaterial({ color:0xdff6ff, transparent:true, opacity:.65 });
    for(let i = 0; i < 46; i++){
      const m = new T.Mesh(new T.BoxGeometry(.9 + Math.random() * .9, .025, .025), smat);
      m.userData = { x:-7 + Math.random() * 14, y:-.6 + Math.random() * 2.4, z:-2.4 + Math.random() * 4.8, v:.09 + Math.random() * .06 };
      scene.add(m); streaks.push(m);
    }
    const CLOSED = .55, OPEN = .06;   // flap angle (radians): steep = downforce, flat = DRS open
    let opened = false;
    await play(3300, (k, e) => {
      const openT = Math.min(1, Math.max(0, (e - 1000) / 420));
      if(openT > 0 && !opened){ opened = true; o.classList.add('open'); if(window.Sound) Sound.play('flyby', .9); }
      flapPivot.rotation.z = -(CLOSED + (OPEN - CLOSED) * ease(openT));
      const speed = 1 + openT * 1.6;
      for(const m of streaks){
        const d = m.userData;
        d.x += d.v * speed * 1.6; if(d.x > 7) d.x = -7;
        // before DRS opens the air is pushed up over the steep flap; after, it slips through the slot
        const near = Math.exp(-Math.pow((d.x - .4) / 1.4, 2));
        const lift = (d.y > .1 && d.y < 1.5) ? near * (1.1 * (1 - openT) + .15) : near * .2;
        m.position.set(d.x, d.y + lift, d.z);
        m.rotation.z = (d.y > .1 && d.y < 1.5) ? (-(d.x - .4) / 1.4) * near * 1.2 * (1 - openT) : 0;
      }
      wing.rotation.y = -.15 + Math.sin(e / 900) * .05;
      if(e > 2900) o.classList.add('out');
      rnd.render(scene, cam);
    });
    scene.traverse(x => { if(x.geometry) x.geometry.dispose(); });
    o.remove();
  }


  /* ---------------------------------------------------------------- overtake: a 3D pass between two cars */
  function numberTex(T, num, color){
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(128, 64, 120, 58, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#111'; g.font = '900 92px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(num), 128, 70);
    const t = new T.CanvasTexture(c); t.anisotropy = 4; return t;
  }
  function makeCar(T, color, number){
    const car = new T.Group();
    const paint = new T.MeshStandardMaterial({ color:new T.Color(color), metalness:.45, roughness:.32 });
    const dark = new T.MeshStandardMaterial({ color:0x17181c, roughness:.55, metalness:.3 });
    const tyre = new T.MeshStandardMaterial({ color:0x111113, roughness:.85 });
    const box = (x, y, z, w, h, d, m, ry = 0) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.y = ry; car.add(b); return b; };
    // tub, engine cover, nose, sidepods
    box(0, .38, 0, 2.6, .34, .78, paint);
    box(-.75, .62, 0, 1.5, .28, .5, paint);
    const nose = new T.Mesh(new T.CylinderGeometry(.12, .3, 1.5, 12), paint); nose.rotation.z = Math.PI / 2; nose.position.set(1.95, .32, 0); car.add(nose);
    box(-.15, .36, .55, 1.4, .3, .38, paint); box(-.15, .36, -.55, 1.4, .3, .38, paint);
    // front and rear wings
    box(2.6, .14, 0, .42, .05, 2.0, paint); box(2.6, .2, .98, .45, .2, .04, dark); box(2.6, .2, -.98, .45, .2, .04, dark);
    box(-1.95, 1.0, 0, .48, .07, 1.7, paint); box(-1.85, 1.1, 0, .3, .05, 1.7, dark);
    box(-1.95, .78, .86, .55, .55, .04, dark); box(-1.95, .78, -.86, .55, .55, .04, dark);
    box(-1.75, .62, 0, .12, .5, .1, dark);
    // halo + helmet
    const halo = new T.Mesh(new T.TorusGeometry(.32, .035, 8, 24, Math.PI), dark); halo.rotation.set(Math.PI / 2, 0, Math.PI / 2); halo.position.set(.15, .78, 0); car.add(halo);
    const helmet = new T.Mesh(new T.SphereGeometry(.17, 16, 12), new T.MeshStandardMaterial({ color:0xffffff, roughness:.25 })); helmet.position.set(-.05, .78, 0); car.add(helmet);
    // number roundels (engine cover sides + nose top)
    const tex = numberTex(T, number, color);
    const nm = new T.MeshBasicMaterial({ map:tex, transparent:true });
    const p1 = new T.Mesh(new T.PlaneGeometry(.62, .31), nm); p1.position.set(-.8, .64, .252); car.add(p1);
    const p2 = new T.Mesh(new T.PlaneGeometry(.62, .31), nm); p2.position.set(-.8, .64, -.252); p2.rotation.y = Math.PI; car.add(p2);
    const p3 = new T.Mesh(new T.PlaneGeometry(.5, .25), nm); p3.rotation.x = -Math.PI / 2; p3.rotation.z = -Math.PI / 2; p3.position.set(1.45, .52, 0); car.add(p3);
    // wheels
    const wg = new T.CylinderGeometry(.36, .36, .36, 24), wheels = [];
    [[1.55, .92], [1.55, -.92], [-1.35, .95], [-1.35, -.95]].forEach(([x, z]) => {
      const w = new T.Group(); w.position.set(x, .36, z);
      const m = new T.Mesh(wg, tyre); m.rotation.x = Math.PI / 2; w.add(m);
      const rim = new T.Mesh(new T.BoxGeometry(.5, .06, .37), paint); w.add(rim);
      car.add(w); wheels.push(w);
    });
    car.userData.wheels = wheels;
    return car;
  }
  async function overtake(host, { a, b, text = '', sub = '' } = {}){
    const o = overlay(host, 'fx-ot');
    o.style.setProperty('--c', a.color);
    o.innerHTML = `<div class="fx-ot-text"><b>${text || 'OVERTAKE!'}</b><span>${sub}</span></div>`;
    const r = renderer();
    if(!r){ o.classList.add('flat'); await wait(2400); o.classList.add('out'); await wait(300); o.remove(); return; }
    const { T, rnd } = r;
    const w = host.clientWidth, h = host.clientHeight;
    rnd.setSize(w, h); o.prepend(rnd.domElement);
    const scene = new T.Scene(); scene.fog = new T.Fog(0xcfe0f0, 24, 60);
    scene.background = new T.Color(0xcfe0f0);
    const cam = new T.PerspectiveCamera(34, w / h, .1, 200);
    scene.add(new T.HemisphereLight(0xffffff, 0x8a8f99, .95));
    const sun = new T.DirectionalLight(0xffffff, 1.1); sun.position.set(5, 9, 6); scene.add(sun);
    // track: asphalt, kerbs, grass, lane dashes that stream past
    const ground = new T.Mesh(new T.PlaneGeometry(400, 60), new T.MeshStandardMaterial({ color:0x6fae5a, roughness:1 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -.01; scene.add(ground);
    const road = new T.Mesh(new T.PlaneGeometry(400, 7.2), new T.MeshStandardMaterial({ color:0x55585f, roughness:.9 })); road.rotation.x = -Math.PI / 2; scene.add(road);
    const movers = [];
    const kerbMat = [new T.MeshStandardMaterial({ color:0xe3262e }), new T.MeshStandardMaterial({ color:0xffffff })];
    for(let i = 0; i < 80; i++){
      for(const z of [3.75, -3.75]){ const k = new T.Mesh(new T.BoxGeometry(1, .05, .5), kerbMat[i % 2]); k.position.set(-40 + i, .02, z); scene.add(k); movers.push(k); }
    }
    for(let i = 0; i < 26; i++){ const d = new T.Mesh(new T.BoxGeometry(1.6, .02, .12), new T.MeshBasicMaterial({ color:0xf2f2f2 })); d.position.set(-40 + i * 3.2, .015, 0); scene.add(d); movers.push(d); }
    for(let i = 0; i < 14; i++){ const bb = new T.Mesh(new T.BoxGeometry(2.2, 1, .3), new T.MeshStandardMaterial({ color:i % 2 ? 0x2f6fe0 : 0xffffff })); bb.position.set(-40 + i * 6, .5, -6.2); scene.add(bb); movers.push(bb); }
    const ca = makeCar(T, a.color, a.number), cb = makeCar(T, b.color, b.number);
    scene.add(ca); scene.add(cb);
    const shadowM = new T.MeshBasicMaterial({ color:0x000000, transparent:true, opacity:.28 });
    for(const c of [ca, cb]){ const sh = new T.Mesh(new T.PlaneGeometry(5, 2.2), shadowM); sh.rotation.x = -Math.PI / 2; sh.position.y = .02; c.add(sh); }
    if(window.Sound) setTimeout(() => Sound.play('flyby', .9), 700);
    const D = 3600, speed = .55;
    await play(D, (k, e) => {
      // a starts behind b in b's slipstream, pulls out, draws alongside, then clears it
      const t = ease(Math.min(1, e / (D * .82)));
      const ax = -6.5 + 13 * t, az = 1.6 * Math.min(1, Math.max(0, (t - .08) / .3)) - .2 * Math.max(0, (t - .85) / .15);
      ca.position.set(ax, 0, az); cb.position.set(0, 0, -.1);
      ca.rotation.y = -.12 * Math.sin(Math.min(1, Math.max(0, (t - .08) / .3)) * Math.PI);
      for(const m of movers){ m.position.x -= speed; if(m.position.x < -40) m.position.x += 80; }
      for(const c of [ca, cb]) for(const wl of c.userData.wheels) wl.rotation.z -= .5;
      // camera: low, beside the track, tracking between the two cars
      const mid = (ax + 0) / 2;
      cam.position.set(mid - 4 + e / D * 3, 2.7, 13.5 - e / D * 1.8); cam.lookAt(mid + .8, .3, 0);
      if(e > 900) o.classList.add('show');
      if(e > D - 350) o.classList.add('out');
      rnd.render(scene, cam);
    });
    scene.traverse(x => { if(x.geometry) x.geometry.dispose(); if(x.material && x.material.map) x.material.map.dispose(); });
    o.remove();
  }

  return { dice, drs, overtake, GEARCOL };
})();
