import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

import { loadRoom } from './hd.js';

window.WALK = true;
const App = window.App, EYE = 1.5;
// x, y in Blender metres (three.js: x, -z). yaw: radians, 0 = north, counter-clockwise.
const ROOMS = App.rooms([
  { id: 'living',   ar: 'الصالة',         en: 'Living room',    x: 3.85, y: 3.30, yaw: 2.35 },
  { id: 'dining',   ar: 'الطعام',         en: 'Dining',         x: 4.85, y: 5.60, yaw: 1.75 },
  { id: 'kitchen',  ar: 'المطبخ',         en: 'Kitchen',        x: 5.40, y: 4.45, yaw: -1.57 },
  { id: 'bedroom1', ar: 'النوم الرئيسية', en: 'Master bedroom', x: 2.45, y: 9.10, yaw: 0.65 },
  { id: 'bath1',    ar: 'الحمام الرئيسي', en: 'Master bath',    x: 4.45, y: 9.65, yaw: 0 },
  { id: 'bedroom2', ar: 'النوم الثانية',  en: 'Second bedroom', x: 6.65, y: 9.10, yaw: -0.65 },
  { id: 'bath2',    ar: 'حمام الضيوف',    en: 'Guest bath',     x: 7.15, y: 7.10, yaw: 3.14 }
]);

/* ---------- walkable floor ---------- */
const G = window.NAV_GRID, free = new Uint8Array(G.w * G.h);
const pad = Math.ceil(G.w / 4) * 4;
G.rows.forEach((hex, j) => {
  const bits = [...hex].map(c => parseInt(c, 16).toString(2).padStart(4, '0')).join('').padStart(pad, '0').slice(-G.w);
  for (let i = 0; i < G.w; i++) free[j * G.w + i] = bits[i] === '1' ? 1 : 0;
});
const ci = x => Math.floor((x - G.x0) / G.cell), cj = y => Math.floor((y - G.y0) / G.cell);
const isFree = (i, j) => i >= 0 && j >= 0 && i < G.w && j < G.h && free[j * G.w + i] === 1;
const canStand = (x, y) => isFree(ci(x), cj(y));
const centre = k => ({ x: G.x0 + (k % G.w + .5) * G.cell, y: G.y0 + (Math.floor(k / G.w) + .5) * G.cell });
function nearestFree(x, y) {
  if (canStand(x, y)) return { x, y };
  let best = null, bd = Infinity;
  for (let k = 0; k < free.length; k++) if (free[k]) { const c = centre(k), d = (c.x - x) ** 2 + (c.y - y) ** 2; if (d < bd) { bd = d; best = c; } }
  return best;
}
function clear(a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (G.cell / 2));
  for (let s = 1; s <= n; s++) if (!canStand(a.x + (b.x - a.x) * s / n, a.y + (b.y - a.y) * s / n)) return false;
  return true;
}
// A* on the grid, then drop every waypoint that can be skipped in a straight line.
function findPath(from, to) {
  if (clear(from, to)) return [to];
  const s = cj(from.y) * G.w + ci(from.x), e = cj(to.y) * G.w + ci(to.x), ei = e % G.w, ej = Math.floor(e / G.w);
  const cost = new Float32Array(free.length).fill(Infinity), prev = new Int32Array(free.length).fill(-1), done = new Uint8Array(free.length);
  const h = k => Math.hypot(k % G.w - ei, Math.floor(k / G.w) - ej);
  const heap = [[h(s), s]]; cost[s] = 0;
  const push = v => { let i = heap.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= v[0]) break; heap[i] = heap[p]; i = p; } heap[i] = v; };
  const pop = () => { const top = heap[0], v = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= v[0]) break; heap[i] = heap[c]; i = c; } heap[i] = v; } return top; };
  while (heap.length) {
    const k = pop()[1];
    if (k === e) break;
    if (done[k]) continue;
    done[k] = 1;
    const i = k % G.w, j = Math.floor(k / G.w);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if ((!di && !dj) || !isFree(i + di, j + dj) || !isFree(i + di, j) || !isFree(i, j + dj)) continue;
      const n = k + dj * G.w + di, c = cost[k] + (di && dj ? Math.SQRT2 : 1);
      if (c < cost[n]) { cost[n] = c; prev[n] = k; push([c + h(n), n]); }
    }
  }
  if (cost[e] === Infinity) return [];
  const pts = [to];
  for (let k = prev[e]; k !== -1 && k !== s; k = prev[k]) pts.unshift(centre(k));
  const out = []; let a = from, i = 0;
  while (i < pts.length) { let n = i; for (let t = pts.length - 1; t > i; t--) if (clear(a, pts[t])) { n = t; break; } out.push(pts[n]); a = pts[n]; i = n + 1; }
  return out;
}

/* ---------- scene ---------- */
const stage = document.getElementById('stage');
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
catch (e) { App.fail(); throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.toneMapping = THREE.NoToneMapping;     // AgX is already baked into the textures
stage.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(window.SITE.demo ? 0x000000 : 0xebe3d3);
const camera = new THREE.PerspectiveCamera(64, 1, 0.05, 60);
camera.rotation.order = 'YXZ';

const pos = { x: ROOMS[0].x, y: ROOMS[0].y };
let yaw = ROOMS[0].yaw, pitch = -0.08, pace = 0, speed = 0, path = [], room = 'living', dirty = true, model = null;

const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/'));
// Test build: the new room first, the client demo's room on request, both from the same spot.
let hd = null, old = null, useOld = false;
function loadOld() {
  return old ||= new Promise((ok, no) => loader.load('villa_898_baked.glb?v=7', g => {
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      if (o.name === 'Glass' || o.material.name === 'Glass') o.material = new THREE.MeshBasicMaterial({ color: 0xeef4f1, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide });
      else if (o.name === 'Blackout' || o.material.name === 'BlackoutFlat') o.material = new THREE.MeshBasicMaterial({ color: 0x000000 });
      else if (o.material.map) o.material.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    });
    scene.add(g.scene); ok();
  }, undefined, no));
}
loadRoom(renderer, loader, App.progress).then(r => { hd = r; model = r.model; dirty = true; requestAnimationFrame(() => requestAnimationFrame(App.ready)); }, e => { console.error(e); App.fail(); });
const swap = document.getElementById('swap');
swap.addEventListener('click', async () => {
  if (!useOld) { swap.disabled = true; try { await loadOld(); } catch { swap.disabled = false; return; } swap.disabled = false; }
  useOld = !useOld; swap.querySelectorAll('span').forEach((s, i) => s.classList.toggle('on', i === +useOld)); dirty = true;
});
window.TEST = { set: (x, y, w, p) => { pos.x = x; pos.y = y; yaw = w; pitch = p; path = []; dirty = true; }, get hd() { return hd; }, old: async v => { if (v) await loadOld(); useOld = v; dirty = true; }, renderer, camera, draw: () => useOld ? renderer.render(scene, camera) : hd.render(camera) };

/* ---------- input ---------- */
const keys = { fwd: 0, back: 0, left: 0, right: 0 };
const MAP = { KeyW: 'fwd', ArrowUp: 'fwd', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
const hint = document.getElementById('hint'), dlg = document.getElementById('booking');
const touch = matchMedia('(pointer: coarse)').matches;
const used = () => hint.classList.add('gone');
addEventListener('keydown', e => { const k = MAP[e.code]; if (!k || dlg.open || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); keys[k] = 1; path = []; used(); });
addEventListener('keyup', e => { const k = MAP[e.code]; if (k) keys[k] = 0; });
addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
document.querySelectorAll('#pad button').forEach(b => {
  const set = v => e => { e.preventDefault(); keys[b.dataset.dir] = v; b.classList.toggle('on', !!v); if (v) { path = []; used(); } };
  b.addEventListener('pointerdown', set(1));
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => b.addEventListener(t, set(0)));
  b.addEventListener('contextmenu', e => e.preventDefault());
});

let drag = null;
const ray = new THREE.Raycaster();
stage.addEventListener('pointerdown', e => { if (drag) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }; stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.hypot(dx, dy);
  yaw += dx * .0042; dirty = true;
  if (!Motion.on) pitch = Math.max(-1.2, Math.min(1.2, pitch + dy * .0042));   // the phone's tilt decides otherwise
});
stage.addEventListener('pointercancel', () => { drag = null; });
stage.addEventListener('pointerup', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const tap = drag.moved < 8; drag = null; used();
  if (!tap || !model) return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  const hit = ray.intersectObject(model, true).find(h => h.object.name !== 'Glass');
  if (!hit || hit.point.y > 1.2) return;                         // walls and ceiling are not destinations
  path = findPath(pos, nearestFree(hit.point.x, -hit.point.z));  // furniture leads to the closest spot beside it
});

/* ---------- phone motion ---------- */
Motion.pitch = () => pitch;
Motion.onLook = (dyaw, p) => { yaw += dyaw; pitch = Math.max(-1.45, Math.min(1.45, p)); dirty = true; };
Motion.onWalk = v => { pace = dlg.open ? 0 : v; if (pace > .3) path = []; };        // m/s, straight from the sensors

function jump(r) {
  path = []; speed = 0; stage.classList.add('cut');
  setTimeout(() => { Object.assign(pos, nearestFree(r.x, r.y)); yaw = r.yaw; if (!Motion.on) pitch = -.08; room = r.id; App.setRoom(room); dirty = true; stage.classList.remove('cut'); }, 200);
}
App.onLang(() => { App.buildRooms(ROOMS, room, jump); hint.textContent = App.t(touch ? 'hintTouch' : 'hintKeys'); });

/* ---------- loop ---------- */
function resize() {
  const w = innerWidth, h = innerHeight;
  camera.aspect = w / h; camera.fov = w < h ? 78 : 64; camera.updateProjectionMatrix();
  renderer.setSize(w, h); dirty = true;
  document.documentElement.style.setProperty('--dock', `${document.querySelector('.dock').offsetHeight}px`);
}
addEventListener('resize', resize); resize(); document.fonts?.ready.then(resize);

function step(dx, dy) {
  // Axis by axis, so the walker slides along walls and furniture.
  if (canStand(pos.x + dx, pos.y + dy)) { pos.x += dx; pos.y += dy; return true; }
  if (canStand(pos.x + dx, pos.y)) { pos.x += dx; return true; }
  if (canStand(pos.x, pos.y + dy)) { pos.y += dy; return true; }
  return false;
}
// Keep up with the visitor on slower phones: lower the resolution when frames run late while moving.
let slow = 0, ratio = renderer.getPixelRatio();
function tune(dt) {
  if (!dirty || document.hidden) return;
  slow = Math.max(0, slow + (dt > .024 ? 1 : -1));
  if (slow > 25 && ratio > 1) { ratio = Math.max(1, ratio - .25); renderer.setPixelRatio(ratio); slow = 0; }
}
let last = performance.now(), roomCheck = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, .1); last = now;
  speed += (pace - speed) * (1 - Math.exp(-dt / .07));
  tune(dt);
  const f = keys.fwd - keys.back, s = keys.right - keys.left;
  if (f || s) {
    const d = 2.2 * dt / Math.hypot(f, s), sin = Math.sin(yaw), cos = Math.cos(yaw);
    if (step((-sin * f + cos * s) * d, (cos * f + sin * s) * d)) dirty = true;
  } else if (speed > .02) {
    if (step(-Math.sin(yaw) * speed * dt, Math.cos(yaw) * speed * dt)) dirty = true;
  } else if (path.length) {
    const t = path[0], dx = t.x - pos.x, dy = t.y - pos.y, dist = Math.hypot(dx, dy), d = 2.4 * dt;
    if (dist <= d) { pos.x = t.x; pos.y = t.y; path.shift(); }
    else {
      pos.x += dx / dist * d; pos.y += dy / dist * d;
      if (!drag && !Motion.on && dist > .25) { let a = Math.atan2(-dx, dy) - yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); yaw += a * Math.min(1, dt * 3); }
    }
    dirty = true;
  }
  if (!dirty) return;                                            // nothing changed: skip the GPU work
  dirty = false;
  camera.position.set(pos.x, EYE, -pos.y);
  camera.rotation.set(pitch, yaw, 0);
  App.setHere(pos.x, pos.y, -THREE.MathUtils.radToDeg(yaw));
  if (now - roomCheck > 250) {
    roomCheck = now;
    const near = ROOMS.map(r => ({ r, d: Math.hypot(r.x - pos.x, r.y - pos.y) })).sort((a, b) => a.d - b.d).find(o => o.d < 2.6 && clear(pos, nearestFree(o.r.x, o.r.y)));
    if (near && near.r.id !== room) { room = near.r.id; App.setRoom(room); }
  }
  if (useOld) renderer.render(scene, camera); else if (hd) hd.render(camera); else dirty = true;
}
requestAnimationFrame(frame);
