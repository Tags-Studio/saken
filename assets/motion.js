// Phone-motion control, shared by index.html and walk.html.
// Turning or tilting the phone turns the camera; on the walk page, real steps also move the visitor.
// Browsers only expose the sensors over https (or localhost), and iPhone asks for permission on tap.
(() => {
  const App = window.App, RAD = Math.PI / 180;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  // Device angles -> camera heading (radians, counter-clockwise) and pitch (radians, up is positive).
  function heading(alpha, beta, gamma, screenDeg) {
    const a = alpha * RAD, b = beta * RAD, g = gamma * RAD, s = screenDeg * RAD;
    const cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(g), sG = Math.sin(g);
    // Device axes in earth coordinates (x east, y north, z up)
    const X = [cA * cG - sA * sB * sG, sA * cG + cA * sB * sG, -cB * sG];
    const Y = [-sA * cB, cA * cB, sB];
    const Z = [cA * sG + sA * sB * cG, sA * sG - cA * sB * cG, cB * cG];
    const sin = Math.max(-1, Math.min(1, -Z[2])), cos = Math.sqrt(1 - sin * sin);
    const up = [0, 1].map(i => Math.sin(s) * X[i] + Math.cos(s) * Y[i]);
    // Mixing in the "up" edge keeps the heading steady when the phone points at the floor or ceiling.
    const hx = -cos * Z[0] - sin * up[0], hy = -cos * Z[1] - sin * up[1];
    return { yaw: Math.atan2(-hx, hy), pitch: Math.asin(sin) };
  }

  // Turns vertical acceleration (m/s²) into a walking speed (m/s). Movement starts on the first footfall, follows the
  // walking rhythm, and stops shortly after the steps stop. A single shake of the hand moves the visitor about 30 cm at most.
  const STEP = .62;                                                       // metres per real step
  function walkMeter() {
    let v = 0, base = 0, t0 = 0, armed = true, last = -1e9, until = 0, speed = 0, first = false;
    return (acc, t, turning) => {
      const dt = t0 ? Math.min((t - t0) / 1000, .1) : 0; t0 = t;
      v += (acc - v) * (1 - Math.exp(-dt / .03));
      base += (v - base) * (1 - Math.exp(-dt / .8));
      const x = v - base;
      if (x < 0) armed = true;
      if (armed && x > .8 && !turning && t - last > 270) {
        const gap = t - last; armed = false; last = t; first = gap >= 1100;
        if (gap < 1100) { const now = Math.min(1.8, STEP * 1000 / gap); speed = speed > .7 ? speed + (now - speed) * .5 : now; until = t + Math.min(gap * 1.3, 850); }
        else { speed = .7; until = t + 300; }                             // first step: go now, confirm with the next one
      }
      // the second footfall comes about half a second after the first: keep gliding slowly until then
      if (t > until) { if (first && t - last < 700) return .15; speed = 0; }
      return speed;
    };
  }

  const btn = document.getElementById('motion'), note = document.createElement('div');
  note.className = 'note gone'; note.setAttribute('role', 'status'); document.body.append(note);
  let noteTimer = 0, noteKey = '';
  function say(key, ms = 5000) {
    noteKey = key; note.textContent = App.t(key); note.classList.remove('gone');
    document.getElementById('hint')?.classList.add('gone');
    clearTimeout(noteTimer); noteTimer = setTimeout(() => note.classList.add('gone'), ms);
  }

  const M = window.Motion = { on: false, heading, walkMeter, pitch: null, onLook: null, onWalk: null };
  let prev = null, prevT = 0, turn = 0, target = null, seen = false, lock = null, wait = 0, session = 0;

  function orient(e) {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    seen = true;
    const h = heading(e.alpha, e.beta, e.gamma, screen.orientation?.angle ?? window.orientation ?? 0), now = performance.now();
    if (prev !== null && now - prevT < 500) turn += wrap(h.yaw - prev);   // after a pause, carry on from the current view
    prev = h.yaw; prevT = now; target = h.pitch;
  }
  let low = null;
  let meter = walkMeter();
  function motion(e) {
    const i = e.accelerationIncludingGravity, a = e.acceleration, r = e.rotationRate;
    if (!i || i.x === null) return;
    let g, d;
    if (a && a.x !== null) { d = [a.x, a.y, a.z]; g = [i.x - a.x, i.y - a.y, i.z - a.z]; }
    else {                                                                // no gyroscope: estimate gravity
      const n = [i.x, i.y, i.z]; low = low ? low.map((v, k) => v + (n[k] - v) * .05) : n;
      g = low; d = n.map((v, k) => v - g[k]);
    }
    const len = Math.hypot(...g) || 1;
    const speed = meter((d[0] * g[0] + d[1] * g[1] + d[2] * g[2]) / len, performance.now(), r ? Math.hypot(r.alpha || 0, r.beta || 0, r.gamma || 0) > 150 : false);
    if (M.on) M.onWalk(speed);
  }
  let loopT = 0;
  function loop(now) {
    if (!M.on) return;
    requestAnimationFrame(loop);
    const k = 1 - Math.exp(-Math.min(now - loopT, 100) / 18); loopT = now;    // just enough smoothing to hide sensor noise
    const pitch = M.pitch();                                              // read back: changing rooms resets the view
    if (target === null || !Number.isFinite(pitch)) return;
    const dy = turn * k, dp = (target - pitch) * k;
    if (Math.abs(dy) < 2e-4 && Math.abs(dp) < 2e-4) return;
    turn -= dy;
    M.onLook(dy, pitch + dp);
  }
  async function awake() { try { lock = await navigator.wakeLock?.request('screen'); if (!M.on) lock?.release(); } catch {} }

  function stop() {
    M.on = false; M.onWalk?.(0); session++; clearTimeout(wait);
    removeEventListener('deviceorientation', orient); removeEventListener('devicemotion', motion);
    btn.setAttribute('aria-pressed', 'false'); lock?.release?.().catch(() => {}); lock = null;
  }
  async function start() {
    const mine = ++session;
    try {                                                                 // both requests must start inside the tap
      const ask = [window.DeviceOrientationEvent, M.onWalk && window.DeviceMotionEvent].filter(E => E && E.requestPermission).map(E => E.requestPermission());
      if ((await Promise.all(ask)).some(r => r !== 'granted')) return say('motionDenied', 8000);
    } catch { return say('motionDenied', 8000); }
    if (mine !== session) return;
    prev = target = low = null; turn = 0; seen = false; meter = walkMeter(); M.on = true;
    btn.setAttribute('aria-pressed', 'true');
    addEventListener('deviceorientation', orient);
    if (M.onWalk) addEventListener('devicemotion', motion);
    M.onStart?.(); awake(); requestAnimationFrame(loop);
    say(M.onWalk ? 'motionWalk' : 'motionLook', 7000);
    wait = setTimeout(() => { if (!seen) { stop(); say('motionNone', 8000); } }, 2000);
  }
  btn.hidden = !matchMedia('(pointer: coarse)').matches;
  btn.onclick = () => { if (M.on) { stop(); note.classList.add('gone'); } else start(); };
  document.addEventListener('visibilitychange', () => { if (M.on && !document.hidden) awake(); });
  App.onLang(() => { if (noteKey) note.textContent = App.t(noteKey); });

  const dock = () => document.documentElement.style.setProperty('--dock', `${document.querySelector('.dock').offsetHeight}px`);
  addEventListener('resize', dock); dock(); document.fonts?.ready.then(dock);
})();
