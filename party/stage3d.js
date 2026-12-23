/* SCODE Party 3D stage (TV only): drifting props behind every screen, a spinning hero prop per game, a real 3D podium. Slows itself down on weak machines. */
import { T, PROPS, lights, mesh, ext, mat } from './props3d.js?v=3.2';
const BG = ['star', 'ring', 'cube', 'coin', 'pill', 'plus', 'spring', 'heart'];
let R, scene, cam, fog, bg = new T.Group(), hero = null, pod = null, theme = new T.Color(0x2459ff), want = new T.Color(0x2459ff), t0 = performance.now(), last = t0, slow = 0, frames = 0, level = 0, kick = 0, mode = '', skipF = false, tint = null, running = true;
const ease = x => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3), back = x => { x = Math.min(1, Math.max(0, x)); return 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2); };
function init(){
  const c = document.createElement('canvas'); c.id = 'stage3d'; document.body.prepend(c);
  R = new T.WebGLRenderer({ canvas:c, antialias:true, powerPreference:'high-performance' });
  scene = new T.Scene(); cam = new T.PerspectiveCamera(36, 16 / 9, .1, 80); cam.position.z = 18; lights(scene); fog = scene.fog = new T.Fog(0x2459ff, 21, 42); scene.background = theme; scene.add(bg);
  for(let i = 0; i < 22; i++){ const o = PROPS[BG[i % BG.length]](), far = i < 14; o.userData = { x:((i * 7.3) % 1 + (i * .37) % 1) % 1 * 2 - 1, y:(i * .618) % 1 * 2 - 1, z:far ? -13 - (i * 3.1) % 6 : -7 - (i * 1.7) % 3, s:.75 + (i * .31) % .65, v:.05 + (i * .013) % .07, rx:.1 + (i * .07) % .25, ry:.15 + (i * .11) % .3, p:i * 1.7 }; o.scale.setScalar(o.userData.s); bg.add(o); }
  addEventListener('resize', size); size(); requestAnimationFrame(loop);
}
function size(){ const d = Math.min(devicePixelRatio || 1, level > 0 ? 1 : 1.5) * (level > 1 ? .7 : 1); R.setPixelRatio(d); R.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
const drop = o => { if(o) scene.remove(o); };
function setHero(name, where){                                       // where: 'intro' (left, big) | 'win' | null
  drop(hero); hero = null; if(!name || !PROPS[name]) return;
  hero = new T.Group(); hero.add(PROPS[name]()); hero.userData = { t:performance.now(), where }; scene.add(hero);
}
async function face(p){                                               // a round badge with the player's photo or character
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.fillStyle = p.color; g.fillRect(0, 0, S, S);
  const img = new Image(); img.crossOrigin = 'anonymous'; img.src = p.src; try{ await img.decode(); g.drawImage(img, 0, p.photo ? 0 : S * .08, S, S); }catch(e){}
  const x = new T.CanvasTexture(c); x.colorSpace = T.SRGBColorSpace; const o = new T.Group(), rim = mesh(new T.CylinderGeometry(1.02, 1.02, .28, 48), p.color, .07); rim.rotation.x = Math.PI / 2; o.add(rim);
  const d = new T.Mesh(new T.CircleGeometry(.92, 48), new T.MeshBasicMaterial({ map:x, fog:false })); d.position.z = .16; o.add(d); return o;
}
async function podium(players){
  drop(pod); const me = pod = new T.Group(); pod.userData.t = performance.now(); scene.add(pod); pod.position.set(-4.4, -6.1, 0); const u = 100 / (2 * 18 * Math.tan(Math.PI / 10) * cam.aspect); document.body.style.setProperty('--pl', 50 - (4.4 + 2.75 * 1.5) * u + 'vw'); document.body.style.setProperty('--pw', 2.75 * 3 * u + 'vw');
  const spec = [[0, 5.0, 0xffd23f], [-2.75, 3.7, 0xdfe6ef], [2.75, 2.8, 0xf0a468]];
  for(let i = 0; i < 3; i++){ const p = players[i]; if(!p) continue; const [x, h, col] = spec[i], g = new T.Group(); const s = new T.Shape(); const w = 1.18, r = .2; s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, 0); const b = mesh(ext(s, 2, .1), col, .07); g.add(b); const f = await face(p); if(me !== pod) return; f.position.set(0, h + 1.35, 0); f.userData.base = h + 1.35; g.add(f); g.position.x = x; g.userData = { h, d:[2.0, 1.0, .25][i], f }; pod.add(g); }
  const tr = PROPS.trophy(); tr.scale.setScalar(.62); tr.position.set(0, 8.9, 0); pod.add(tr); pod.userData.tr = tr;
}
function set(o){                                                       // called by the TV on every new screen
  want.set(o.color); const m = o.mode || 'play';
  if(m === 'intro') setHero(o.game, 'intro'); else if(m === 'win') setHero('trophy', 'win'); else if(hero){ drop(hero); hero = null; }
  if(m === 'podium') podium(o.players); else { drop(pod); pod = null; }
  mode = m; kick = 1;
}
function loop(now){
  requestAnimationFrame(loop); if(!running || document.hidden) return; if(level > 2 && (skipF = !skipF)) return;
  const dt = Math.min(.05, (now - last) / 1000); frames++; if(frames > 40){ slow = slow * .97 + (now - last) * .03; if(slow > 30 && frames > 160 && level < 3){ level++; frames = 0; slow = 0; bg.children.slice(level * 5).forEach((o, i) => { if(i % 2) o.visible = false; }); size(); } } last = now;
  const t = (now - t0) / 1000; theme.lerp(want, 1 - Math.pow(.004, dt)); fog.color.copy(theme); kick *= Math.pow(.02, dt);
  const calm = mode === 'play' ? .6 : 1;
  bg.children.forEach(o => { const u = o.userData, w = (cam.position.z - u.z) * .33 * cam.aspect * 1.15, h = (cam.position.z - u.z) * .38; let y = u.y + t * u.v * calm; y = ((y + 1) % 2 + 2) % 2 - 1; o.position.set(u.x * w + Math.sin(t * .3 + u.p) * .5, y * h, u.z + kick * 2.5); o.rotation.set(t * u.rx + u.p, t * u.ry + u.p * 2, 0); });
  cam.position.x = Math.sin(t * .13) * .5; cam.position.y = Math.cos(t * .17) * .3; cam.position.z = 18 - kick * 1.2; cam.lookAt(0, 0, 0);
  if(hero){ const a = (now - hero.userData.t) / 1000, k = back(a / .9); if(hero.userData.where === 'intro'){ hero.position.set(-5.9, .1 + Math.sin(t * 1.6) * .18, 1); hero.scale.setScalar(Math.max(.001, k * 1.72)); hero.rotation.set(.12, -.3 + (1 - ease(a / 1.1)) * -9 + Math.sin(t * .9) * .45, 0); } else { hero.position.set(-8.6 * cam.aspect / 1.78, -1.6 + Math.sin(t * 1.6) * .15, 0); hero.scale.setScalar(Math.max(.001, k * 1.05)); hero.rotation.set(.1, a * 1.1, 0); } }
  if(pod){ const a = (now - pod.userData.t) / 1000; pod.children.forEach(g => { const u = g.userData; if(!u.f) return; const k = ease((a - u.d) / .9); g.position.y = -(1 - k) * 12; u.f.position.y = u.f.userData.base + Math.abs(Math.sin(t * 2.6 + g.position.x)) * .22 * k; u.f.rotation.y = Math.sin(t * 1.3 + g.position.x) * .35 + (1 - k) * 8; }); const tr = pod.userData.tr; if(tr){ const k = back((a - 3.1) / .8); tr.scale.setScalar(Math.max(.001, .62 * k)); tr.rotation.y = t * 1.4; tr.position.y = 8.95 + Math.sin(t * 2) * .12; } }
  R.render(scene, cam);
}
export const Stage = { init, set, punch(){ kick = 1.4; }, get level(){ return level; }, stop(){ running = false; }, resume(){ running = true; } };
