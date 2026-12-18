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


  /* ---------------------------------------------------------------- shared 3D race scenery + car */
  function numberTex(T, num){
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(128, 64, 120, 58, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#111'; g.font = '900 92px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(num), 128, 70);
    const t = new T.CanvasTexture(c); t.anisotropy = 4; return t;
  }
  function checkerTex(T, n = 8){
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    for(let y = 0; y < n; y++) for(let x = 0; x < n; x++){ g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 256 / n, y * 256 / n, 256 / n, 256 / n); }
    const t = new T.CanvasTexture(c); return t;
  }
  function skyTex(T){
    const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#6fb2ff'); gr.addColorStop(.55, '#bfe0ff'); gr.addColorStop(1, '#f3efe4');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256); return new T.CanvasTexture(c);
  }
  // a modern open-wheel car, nose along +x
  function makeCar(T, color, number){
    const car = new T.Group(), body = new T.Group(); car.add(body);
    const paint = new T.MeshStandardMaterial({ color:new T.Color(color), metalness:.55, roughness:.28 });
    const dark = new T.MeshStandardMaterial({ color:0x15161a, roughness:.5, metalness:.35 });
    const white = new T.MeshStandardMaterial({ color:0xf4f4f4, roughness:.35, metalness:.2 });
    const tyreM = new T.MeshStandardMaterial({ color:0x101012, roughness:.9 });
    const rimM = new T.MeshStandardMaterial({ color:0x9aa0aa, roughness:.3, metalness:.8 });
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz); body.add(m); return m; };
    // floor and tub
    add(new T.BoxGeometry(3.9, .08, 1.5), dark, -.2, .14, 0);
    add(new T.CylinderGeometry(.34, .42, 2.3, 16), paint, .1, .42, 0, 0, 0, Math.PI / 2, 1, 1, .95);
    // nose cone, tapering to the front wing
    add(new T.CylinderGeometry(.09, .3, 1.6, 14), paint, 1.95, .34, 0, 0, 0, -Math.PI / 2 - .05);
    // sidepods (squashed spheres) and engine cover sloping to the rear wing
    add(new T.SphereGeometry(.5, 18, 12), paint, -.25, .38, .52, 0, 0, 0, 1.7, .55, .55);
    add(new T.SphereGeometry(.5, 18, 12), paint, -.25, .38, -.52, 0, 0, 0, 1.7, .55, .55);
    add(new T.CylinderGeometry(.12, .34, 1.9, 14), paint, -1.05, .62, 0, 0, 0, Math.PI / 2 - .1);
    add(new T.BoxGeometry(.5, .32, .34), dark, -.05, .9, 0);                 // airbox
    // livery stripe
    add(new T.BoxGeometry(2.4, .03, .16), white, .3, .78, 0);
    // halo, driver
    const halo = new T.Mesh(new T.TorusGeometry(.33, .04, 8, 26, Math.PI), dark); halo.rotation.set(Math.PI / 2, 0, Math.PI / 2); halo.position.set(.3, .84, 0); body.add(halo);
    add(new T.CylinderGeometry(.03, .03, .34, 6), dark, .62, .7, 0, 0, 0, .5);
    add(new T.SphereGeometry(.16, 16, 12), new T.MeshStandardMaterial({ color:new T.Color(color).lerp(new T.Color('#ffffff'), .5), roughness:.2, metalness:.3 }), .2, .8, 0);
    // front wing: main plane + two flaps + endplates
    add(new T.BoxGeometry(.5, .04, 2.1), dark, 2.75, .12, 0);
    add(new T.BoxGeometry(.32, .03, 2.0), paint, 2.62, .2, 0, 0, 0, -.18);
    add(new T.BoxGeometry(.55, .26, .04), paint, 2.72, .2, 1.05); add(new T.BoxGeometry(.55, .26, .04), paint, 2.72, .2, -1.05);
    // rear wing
    add(new T.BoxGeometry(.5, .06, 1.6), paint, -2.05, 1.02, 0, 0, 0, .12);
    add(new T.BoxGeometry(.3, .05, 1.6), dark, -1.92, 1.16, 0, 0, 0, .35);
    add(new T.BoxGeometry(.7, .62, .05), paint, -2.0, .82, .82); add(new T.BoxGeometry(.7, .62, .05), paint, -2.0, .82, -.82);
    add(new T.BoxGeometry(.14, .5, .1), dark, -1.85, .62, 0);
    // numbers: engine cover sides + nose
    const nm = new T.MeshBasicMaterial({ map:numberTex(T, number), transparent:true });
    add(new T.PlaneGeometry(.6, .3), nm, -.75, .62, .31, 0, 0, -.06);
    add(new T.PlaneGeometry(.6, .3), nm, -.75, .62, -.31, 0, Math.PI, .06);
    add(new T.PlaneGeometry(.42, .21), nm, 1.55, .47, 0, -Math.PI / 2, 0, -Math.PI / 2);
    // wheels with rims
    const wheels = [];
    [[1.55, .95, .34, .32], [1.55, -.95, .34, .32], [-1.4, 1.0, .4, .42], [-1.4, -1.0, .4, .42]].forEach(([x, z, r, w]) => {
      const wg = new T.Group(); wg.position.set(x, r, z);
      const tyre = new T.Mesh(new T.CylinderGeometry(r, r, w, 28), tyreM); tyre.rotation.x = Math.PI / 2; wg.add(tyre);
      const rim = new T.Mesh(new T.CylinderGeometry(r * .62, r * .62, w + .02, 18), rimM); rim.rotation.x = Math.PI / 2; wg.add(rim);
      const spoke = new T.Mesh(new T.BoxGeometry(r * 1.1, .05, w + .04), dark); wg.add(spoke);
      const band = new T.Mesh(new T.TorusGeometry(r * .86, .015, 6, 28), new T.MeshBasicMaterial({ color:new T.Color(color) })); band.position.z = z > 0 ? w / 2 + .01 : -w / 2 - .01; wg.add(band);
      car.add(wg); wheels.push(wg);
    });
    const sh = new T.Mesh(new T.PlaneGeometry(5.2, 2.4), new T.MeshBasicMaterial({ color:0x000000, transparent:true, opacity:.32, depthWrite:false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = .02; car.add(sh);
    car.userData = { wheels, body };
    return car;
  }
  // a straight with kerbs, barriers, a grandstand and moving scenery
  function raceWorld(T, w, h){
    const scene = new T.Scene();
    scene.background = skyTex(T); scene.fog = new T.Fog(0xdde8f2, 26, 75);
    scene.add(new T.HemisphereLight(0xffffff, 0x7f8a70, .95));
    const sun = new T.DirectionalLight(0xffffff, 1.15); sun.position.set(6, 10, 8); scene.add(sun);
    const cam = new T.PerspectiveCamera(36, w / h, .1, 300);
    const grass = new T.Mesh(new T.PlaneGeometry(500, 120), new T.MeshStandardMaterial({ color:0x6caa4f, roughness:1 })); grass.rotation.x = -Math.PI / 2; grass.position.y = -.02; scene.add(grass);
    const road = new T.Mesh(new T.PlaneGeometry(500, 8), new T.MeshStandardMaterial({ color:0x4b4e55, roughness:.85 })); road.rotation.x = -Math.PI / 2; scene.add(road);
    const movers = [], span = 90;
    const mv = (m, x) => { m.position.x = x; scene.add(m); movers.push(m); return m; };
    const kerb = [new T.MeshStandardMaterial({ color:0xe3262e }), new T.MeshStandardMaterial({ color:0xffffff })];
    for(let i = 0; i < span; i++) for(const z of [4.15, -4.15]){ const k = new T.Mesh(new T.BoxGeometry(1, .06, .6), kerb[i % 2]); k.position.set(0, .03, z); mv(k, -span / 2 + i); }
    for(const z of [3.85, -3.85]) { const ln = new T.Mesh(new T.PlaneGeometry(500, .1), new T.MeshBasicMaterial({ color:0xf2f2f2 })); ln.rotation.x = -Math.PI / 2; ln.position.set(0, .012, z); scene.add(ln); }
    for(let i = 0; i < 30; i++){ const d = new T.Mesh(new T.PlaneGeometry(1.8, .14), new T.MeshBasicMaterial({ color:0xeaeaea })); d.rotation.x = -Math.PI / 2; d.position.set(0, .014, 0); mv(d, -span / 2 + i * 3); }
    const ads = [0x2f6fe0, 0xffd23a, 0xe3262e, 0xffffff, 0x1d1f24];
    for(let i = 0; i < 22; i++){ const b = new T.Mesh(new T.BoxGeometry(3.8, .9, .25), new T.MeshStandardMaterial({ color:ads[i % ads.length], roughness:.6 })); b.position.set(0, .45, -6.2); mv(b, -span / 2 + i * 4.1); }
    for(let i = 0; i < 12; i++){ const g = new T.Mesh(new T.BoxGeometry(7, 2.6 + (i % 3) * .5, 4), new T.MeshStandardMaterial({ color:i % 2 ? 0xc9ced8 : 0xb4bac6, roughness:.9 })); g.position.set(0, 1.3, -11); mv(g, -span / 2 + i * 7.6); }
    for(let i = 0; i < 26; i++){ const t = new T.Mesh(new T.ConeGeometry(.9, 2.4, 8), new T.MeshStandardMaterial({ color:0x3f7d3a, roughness:1 })); t.position.set(0, 1.2, i % 2 ? -15 - (i % 3) * 2 : 19 + (i % 3) * 2); mv(t, -span / 2 + i * 3.5); }
    // speed streaks
    const streak = new T.MeshBasicMaterial({ color:0xffffff, transparent:true, opacity:0 });
    const streaks = [];
    for(let i = 0; i < 40; i++){ const m = new T.Mesh(new T.BoxGeometry(2 + Math.random() * 3, .02, .02), streak); m.position.set(-span / 2 + Math.random() * span, .3 + Math.random() * 2.2, -3 + Math.random() * 6); scene.add(m); streaks.push(m); }
    function scroll(v){
      for(const m of movers){ m.position.x -= v; if(m.position.x < -span / 2) m.position.x += span; }
      streak.opacity = Math.min(.5, v * .5);
      for(const m of streaks){ m.position.x -= v * 2.2; if(m.position.x < -span / 2) m.position.x += span; }
    }
    return { scene, cam, scroll };
  }
  function smokeSystem(T, scene, color = 0xdddddd){
    const mat = new T.MeshBasicMaterial({ color, transparent:true, opacity:.5, depthWrite:false });
    const list = [];
    return {
      puff(x, y, z, s = .5){ const m = new T.Mesh(new T.SphereGeometry(s, 8, 6), mat.clone()); m.position.set(x, y, z); m.userData = { v:new T.Vector3(-.05 - Math.random() * .08, .02 + Math.random() * .03, (Math.random() - .5) * .05), life:1 }; scene.add(m); list.push(m); },
      step(){ for(let i = list.length - 1; i >= 0; i--){ const m = list[i]; m.userData.life -= .02; m.position.add(m.userData.v); m.scale.multiplyScalar(1.025); m.material.opacity = .5 * Math.max(0, m.userData.life); if(m.userData.life <= 0){ scene.remove(m); list.splice(i, 1); } } }
    };
  }
  async function scene3D(host, cls, html, ms, build){
    const o = overlay(host, 'fx-3d ' + cls);
    o.innerHTML = html;
    const r = renderer();
    if(!r){ o.classList.add('flat', 'show'); await wait(2200); o.classList.add('out'); await wait(300); o.remove(); return; }
    const { T, rnd } = r;
    const w = host.clientWidth, h = host.clientHeight;
    rnd.setSize(w, h); o.prepend(rnd.domElement);
    const world = raceWorld(T, w, h);
    const frame = build(T, world, o);
    await play(ms, (k, e) => { frame(k, e); if(e > ms - 320) o.classList.add('out'); rnd.render(world.scene, world.cam); });
    world.scene.traverse(x => { if(x.geometry) x.geometry.dispose(); if(x.material && x.material.map) x.material.map.dispose(); });
    o.remove();
  }
  const spinWheels = (car, v) => { for(const wl of car.userData.wheels) wl.rotation.z -= v; };

  /* overtake: a slow-motion moment as the noses line up, then the pass */
  async function overtake(host, { a, b, text = '', sub = '' } = {}){
    if(window.Sound) setTimeout(() => Sound.play('flyby', .9), 900);
    await scene3D(host, 'fx-ot', `<div class="fx-cap" style="--c:${a.color}"><b>${text || 'OVERTAKE!'}</b><span>${sub}</span></div>`, 3800, (T, W, o) => {
      const ca = makeCar(T, a.color, a.number), cb = makeCar(T, b.color, b.number);
      W.scene.add(ca); W.scene.add(cb); cb.position.set(0, 0, -1.3);
      return (k, e) => {
        // time warp: fast, slow-mo as they draw level, fast again
        const tt = e / 3800, warp = tt < .35 ? tt / .35 * .4 : tt < .65 ? .4 + (tt - .35) / .3 * .2 : .6 + (tt - .65) / .35 * .4;
        const sp = tt > .35 && tt < .65 ? .25 : 1;
        const ax = -7 + 14 * ease(warp), pull = Math.min(1, Math.max(0, (warp - .05) / .25));
        const az = -1.3 + 2.6 * pull - 1.1 * Math.max(0, (warp - .8) / .2);
        ca.position.set(ax, 0, az); ca.rotation.y = -.15 * Math.sin(pull * Math.PI) + (warp > .8 ? .08 : 0);
        cb.position.x = Math.sin(e / 300) * .05;
        W.scroll(.6 * sp); spinWheels(ca, .55 * sp); spinWheels(cb, .5 * sp);
        const mid = (ax + cb.position.x) / 2;
        W.cam.position.set(mid - 2.5 + tt * 4, 1.45 + Math.sin(e / 140) * .02, 9.8 - tt * 2.5); W.cam.lookAt(mid + 1, .45, 0);
        if(e > 700) o.classList.add('show');
      };
    });
  }

  /* spin-out: the rear lets go, a 360 in a cloud of smoke, stopped backwards */
  async function spinout(host, { color, number, name = '' } = {}){
    if(window.Sound) Sound.play('crash2', .4);
    await scene3D(host, 'fx-spin', `<div class="fx-cap bad"><b>SPIN!</b><span>${name} loses it</span></div>`, 3600, (T, W, o) => {
      const car = makeCar(T, color, number); W.scene.add(car);
      const smoke = smokeSystem(T, W.scene);
      let speed = .7;
      return (k, e) => {
        const tt = e / 3600;
        const spinT = Math.min(1, Math.max(0, (tt - .15) / .55));
        car.rotation.y = -ease(spinT) * Math.PI * 3;        // one and a half turns, ends facing backwards
        car.position.z = Math.sin(spinT * Math.PI) * 1.4;
        car.position.x = -3 + 4 * easeOut(Math.min(1, tt / .7));
        speed = .7 * (1 - easeOut(Math.min(1, tt / .75)));
        W.scroll(speed); spinWheels(car, speed * .8);
        car.userData.body.rotation.x = Math.sin(spinT * Math.PI) * .08;
        if(spinT > 0 && spinT < 1 && Math.random() < .9){ const p = car.localToWorld(new T.Vector3(-1.4, .3, Math.random() < .5 ? 1 : -1)); smoke.puff(p.x, .3, p.z, .5 + Math.random() * .4); }
        smoke.step();
        W.cam.position.set(1.5 - tt, 3.2 - tt * .6, 9 - tt * 2); W.cam.lookAt(car.position.x, .4, car.position.z);
        if(e > 500) o.classList.add('show');
      };
    });
  }

  /* crash: into the barrier, sparks, flying debris, smoke */
  async function crash(host, { color, number, name = '', why = '' } = {}){
    await scene3D(host, 'fx-crash', `<div class="fx-cap bad"><b>OUT!</b><span>${name}${why ? ' · ' + why : ''}</span></div>`, 3900, (T, W, o) => {
      const car = makeCar(T, color, number); W.scene.add(car);
      const smoke = smokeSystem(T, W.scene, 0x555a60);
      const bits = [], sparks = [];
      const paint = new T.MeshStandardMaterial({ color:new T.Color(color), roughness:.4 });
      const sparkM = new T.MeshBasicMaterial({ color:0xffc040 });
      let hit = false;
      return (k, e) => {
        const tt = e / 3900, hitAt = .32;
        if(tt < hitAt){
          const u = tt / hitAt;
          car.position.set(-6 + 8 * u, 0, -1 + 4.2 * u * u); car.rotation.y = -.5 * u;
          W.scroll(.6); spinWheels(car, .5);
        } else {
          if(!hit){
            hit = true; if(window.Sound) Sound.play('crash', 1);
            o.classList.add('impact');
            for(let i = 0; i < 14; i++){ const m = new T.Mesh(new T.BoxGeometry(.15 + Math.random() * .35, .05 + Math.random() * .12, .1 + Math.random() * .3), i % 3 ? paint : new T.MeshStandardMaterial({ color:0x15161a })); m.position.copy(car.position).add(new T.Vector3(.8, .5, .6)); m.userData = { v:new T.Vector3((Math.random() - .3) * .2, .12 + Math.random() * .18, (Math.random() - .7) * .25), r:new T.Vector3(Math.random(), Math.random(), Math.random()).multiplyScalar(.3) }; W.scene.add(m); bits.push(m); }
            for(let i = 0; i < 30; i++){ const m = new T.Mesh(new T.BoxGeometry(.25, .02, .02), sparkM); m.position.copy(car.position).add(new T.Vector3(1.2, .4, .9)); m.userData = { v:new T.Vector3((Math.random() - .2) * .35, Math.random() * .25, (Math.random() - .5) * .3) }; W.scene.add(m); sparks.push(m); }
          }
          const u = (tt - hitAt) / (1 - hitAt);
          car.rotation.y = -.5 - easeOut(Math.min(1, u * 2)) * 1.4; car.position.z = 3.2 - easeOut(Math.min(1, u * 2)) * .8;
          car.userData.body.rotation.z = Math.sin(Math.min(1, u * 3) * Math.PI) * .12;
          W.scroll(.05 * (1 - u));
          for(const m of bits){ m.position.add(m.userData.v); m.userData.v.y -= .012; if(m.position.y < .05){ m.position.y = .05; m.userData.v.multiplyScalar(.6); m.userData.v.y = Math.abs(m.userData.v.y) * .3; } m.rotation.x += m.userData.r.x; m.rotation.y += m.userData.r.y; }
          for(const m of sparks){ m.position.add(m.userData.v); m.userData.v.y -= .015; m.material.opacity = 1; m.visible = u < .35; }
          if(Math.random() < .5) smoke.puff(car.position.x + 1, .6, car.position.z, .6 + Math.random() * .5);
        }
        smoke.step();
        const shake = hit && tt < .45 ? (Math.random() - .5) * .25 : 0;
        W.cam.position.set(-1 + tt * 2 + shake, 2.6 + shake, 12 - tt * 2); W.cam.lookAt(car.position.x, .5, car.position.z * .6);
        if(e > 900) o.classList.add('show');
      };
    });
  }

  /* win: under the chequered flag, confetti */
  async function win(host, { color, number, name = '' } = {}){
    if(window.Sound) Sound.play('cheer', 1);
    await scene3D(host, 'fx-win', `<div class="fx-cap win" style="--c:${color}"><b>WINNER!</b><span>${name} takes the chequered flag</span></div>`, 4600, (T, W, o) => {
      const car = makeCar(T, color, number); W.scene.add(car);
      // finish line + gantry + waving flag
      const chk = checkerTex(T, 8); chk.wrapS = chk.wrapT = T.RepeatWrapping; chk.repeat.set(1, 8);
      const line = new T.Mesh(new T.PlaneGeometry(1.2, 8), new T.MeshBasicMaterial({ map:chk })); line.rotation.x = -Math.PI / 2; line.position.set(4, .02, 0); W.scene.add(line);
      const postM = new T.MeshStandardMaterial({ color:0x2a2d34 });
      const p1 = new T.Mesh(new T.BoxGeometry(.3, 5, .3), postM); p1.position.set(4, 2.5, -4.6); W.scene.add(p1);
      const p2 = p1.clone(); p2.position.z = 4.6; W.scene.add(p2);
      const beam = new T.Mesh(new T.BoxGeometry(.4, .7, 9.5), new T.MeshStandardMaterial({ color:0x15161a })); beam.position.set(4, 5, 0); W.scene.add(beam);
      const fg = new T.PlaneGeometry(2.4, 1.6, 20, 10), ft = checkerTex(T, 6);
      const flag = new T.Mesh(fg, new T.MeshStandardMaterial({ map:ft, side:T.DoubleSide, roughness:.8 })); flag.position.set(4.2, 3.6, -2.6); W.scene.add(flag);
      const base = fg.attributes.position.array.slice();
      const conf = [], cols = [0xffd23a, 0xe3262e, 0x2f8fe0, 0x2fa65a, 0xffffff, new T.Color(color).getHex()];
      for(let i = 0; i < 160; i++){ const m = new T.Mesh(new T.PlaneGeometry(.12, .2), new T.MeshBasicMaterial({ color:cols[i % cols.length], side:T.DoubleSide })); m.position.set(2 + Math.random() * 6, 6 + Math.random() * 6, -4 + Math.random() * 8); m.userData = { v:-.03 - Math.random() * .04, r:Math.random() * .2 }; m.visible = false; W.scene.add(m); conf.push(m); }
      return (k, e) => {
        const tt = e / 4600;
        const u = Math.min(1, tt / .55);
        car.position.set(-6 + 12 * easeOut(u), 0, 0);
        const v = .7 * (1 - u * .85); W.scroll(v); spinWheels(car, v);
        line.position.x = 4 - (tt < .55 ? 0 : 0);
        const pa = fg.attributes.position.array;
        for(let i = 0; i < pa.length; i += 3){ const x = base[i]; pa[i + 2] = Math.sin(x * 2.4 + e / 120) * .18 * (x + 1.2); }
        fg.attributes.position.needsUpdate = true;
        flag.rotation.y = Math.sin(e / 300) * .35;
        if(car.position.x > 3) for(const m of conf){ m.visible = true; m.position.y += m.userData.v; m.rotation.x += m.userData.r; m.rotation.y += m.userData.r; m.position.x += Math.sin(e / 200 + m.position.z) * .01; }
        W.cam.position.set(9 - tt * 3, 1.6 + tt * 1.2, 8.5 - tt); W.cam.lookAt(car.position.x * .6 + 1.5, 1.2, 0);
        if(car.position.x > 3) o.classList.add('show');
      };
    });
  }

  return { dice, drs, overtake, spinout, crash, win, GEARCOL };
})();
