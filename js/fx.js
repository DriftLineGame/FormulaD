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
      const t0 = performance.now(); let done = false;
      const end = () => { if(done) return; done = true; try{ fn(1, ms); }catch(e){} res(); };
      const step = now => { if(done) return; const e = now - t0; const k = Math.min(1, e / ms); try{ fn(k, e); }catch(err){ return end(); } if(k < 1) requestAnimationFrame(step); else end(); };
      requestAnimationFrame(step);
      setTimeout(end, ms + 400);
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

  return { dice, drs, GEARCOL };
})();
