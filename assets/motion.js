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

  // Counts walking steps from vertical acceleration (m/s²). A step is a bump then a dip at walking rhythm;
  // the first one only counts once a second follows, so a single shake of the hand does not move the visitor.
  function stepCounter(onStep) {
    let v = 0, base = 0, t0 = 0, peak = 0, last = 0, streak = 0;
    return (acc, t, turning) => {
      const dt = t0 ? Math.min((t - t0) / 1000, .1) : 0; t0 = t;
      v += (acc - v) * (1 - Math.exp(-dt / .05));
      base += (v - base) * (1 - Math.exp(-dt / .8));
      const x = v - base;
      if (turning) { peak = 0; return; }
      if (x > .7) peak = t;
      else if (x < -.35 && peak && t - peak < 600) {
        peak = 0;
        const gap = t - last;
        if (gap < 280) return;
        last = t; streak = gap < 1300 ? streak + 1 : 1;
        if (streak === 2) onStep(2); else if (streak > 2) onStep(1);
      }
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

  const M = window.Motion = { on: false, heading, stepCounter, pitch: null, onLook: null, onStep: null };
  let prev = null, prevT = 0, turn = 0, target = null, seen = false, lock = null, wait = 0, session = 0;

  function orient(e) {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    seen = true;
    const h = heading(e.alpha, e.beta, e.gamma, screen.orientation?.angle ?? window.orientation ?? 0), now = performance.now();
    if (prev !== null && now - prevT < 500) turn += wrap(h.yaw - prev);   // after a pause, carry on from the current view
    prev = h.yaw; prevT = now; target = h.pitch;
  }
  let low = null;
  const count = stepCounter(n => { if (M.on && M.onStep) M.onStep(n); });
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
    count((d[0] * g[0] + d[1] * g[1] + d[2] * g[2]) / len, performance.now(), r ? Math.hypot(r.alpha || 0, r.beta || 0, r.gamma || 0) > 150 : false);
  }
  function loop() {
    if (!M.on) return;
    requestAnimationFrame(loop);
    const pitch = M.pitch();                                              // read back: changing rooms resets the view
    if (target === null || !Number.isFinite(pitch)) return;
    const dy = turn * .4, dp = (target - pitch) * .4;
    if (Math.abs(dy) < 2e-4 && Math.abs(dp) < 2e-4) return;
    turn -= dy;
    M.onLook(dy, pitch + dp);
  }
  async function awake() { try { lock = await navigator.wakeLock?.request('screen'); if (!M.on) lock?.release(); } catch {} }

  function stop() {
    M.on = false; session++; clearTimeout(wait);
    removeEventListener('deviceorientation', orient); removeEventListener('devicemotion', motion);
    btn.setAttribute('aria-pressed', 'false'); lock?.release?.().catch(() => {}); lock = null;
  }
  async function start() {
    const mine = ++session;
    try {                                                                 // both requests must start inside the tap
      const ask = [window.DeviceOrientationEvent, M.onStep && window.DeviceMotionEvent].filter(E => E && E.requestPermission).map(E => E.requestPermission());
      if ((await Promise.all(ask)).some(r => r !== 'granted')) return say('motionDenied', 8000);
    } catch { return say('motionDenied', 8000); }
    if (mine !== session) return;
    prev = target = low = null; turn = 0; seen = false; M.on = true;
    btn.setAttribute('aria-pressed', 'true');
    addEventListener('deviceorientation', orient);
    if (M.onStep) addEventListener('devicemotion', motion);
    M.onStart?.(); awake(); requestAnimationFrame(loop);
    say(M.onStep ? 'motionWalk' : 'motionLook', 7000);
    wait = setTimeout(() => { if (!seen) { stop(); say('motionNone', 8000); } }, 2000);
  }
  btn.hidden = !matchMedia('(pointer: coarse)').matches;
  btn.onclick = () => { if (M.on) { stop(); note.classList.add('gone'); } else start(); };
  document.addEventListener('visibilitychange', () => { if (M.on && !document.hidden) awake(); });
  App.onLang(() => { if (noteKey) note.textContent = App.t(noteKey); });

  const dock = () => document.documentElement.style.setProperty('--dock', `${document.querySelector('.dock').offsetHeight}px`);
  addEventListener('resize', dock); dock(); document.fonts?.ready.then(dock);
})();
