// Kringel GP – Rennen, Gegner, Kamera, Eingabe, Ton, Wiederholung
const $ = id => document.getElementById(id);
const store = { get(k, d) { try { const v = localStorage.getItem('kringel2:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('kringel2:' + k, JSON.stringify(v)); } catch {} } };
const fmt = t => { if (t == null || !isFinite(t)) return '–'; const ms = Math.round(t * 1000), m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60; return m + ':' + String(s).padStart(2, '0') + '.' + String(ms % 1000).padStart(3, '0'); };
const LEVEL = { leicht: .83, mittel: .91, schwer: .985 };
const RIVALS = [['Moreau', { c1: 0xf6b400, c2: 0x14171f, pat: 7, num: 21 }], ['Sato', { c1: 0xf4f5f6, c2: 0xe5261f, pat: 3, num: 33 }], ['Keller', { c1: 0x7a2cff, c2: 0xffffff, pat: 4, num: 48, glow: 0xb06bff }], ['Lindqvist', { c1: 0x1560ff, c2: 0xffd21f, pat: 1, num: 64, rim: 1 }], ['Okafor', { c1: 0x18b28a, c2: 0x14171f, pat: 6, fin: 'metallic', num: 86, rim: 2 }]];
const STREET = ['hyper', 'gt', 'muscle', 'drift', 'lmp', 'vision'], GEARS = [.2, .35, .51, .67, .84, 1.06];

/* ---------- Eingabe ---------- */
const keys = {}, touch = { l: 0, r: 0, g: 0, b: 0, h: 0, n: 0 }, touch2 = [{}, {}];
const GAMEKEYS = /^(Arrow|Space|Key[WASDCRMPN]|Escape|ShiftLeft|ShiftRight|Enter)/;
addEventListener('keydown', e => { if (!race || !GAMEKEYS.test(e.code)) return; if (e.target.closest && e.target.closest('button') && (e.code === 'Enter' || e.code === 'Space') && (race.paused || race.over)) return; e.preventDefault(); if (!e.repeat) race.key(e.code); keys[e.code] = 1; });
addEventListener('keyup', e => { keys[e.code] = 0; });
addEventListener('blur', () => { for (const k in keys) keys[k] = 0; for (const k in touch) touch[k] = 0; touch2[0] = {}; touch2[1] = {}; if (race && !race.online && !race.over && !race.replay) race.pause(true); });
let padPrev = 0;
function readInput(p, two) {
  const K = (...c) => c.some(k => keys[k]) ? 1 : 0; let thr, brk, st, hb, nos;
  if (two) [thr, brk, st, hb, nos] = p === 0 ? [K('KeyW'), K('KeyS'), K('KeyA') - K('KeyD'), K('Space'), K('ShiftLeft')] : [K('ArrowUp'), K('ArrowDown'), K('ArrowLeft') - K('ArrowRight'), K('Enter'), K('ShiftRight')], race?.pads2 && ([thr, brk, st, hb, nos] = [thr || (touch2[p].b ? 0 : 1), brk || touch2[p].b || 0, st + (touch2[p].l || 0) - (touch2[p].r || 0), hb, nos || touch2[p].n]);
  else { thr = K('KeyW', 'ArrowUp') || touch.g; brk = K('KeyS', 'ArrowDown') || touch.b; st = K('KeyA', 'ArrowLeft') - K('KeyD', 'ArrowRight') + touch.l - touch.r; hb = K('Space') || touch.h; nos = K('ShiftLeft', 'ShiftRight', 'KeyN') || touch.n; }
  let pads = []; try { pads = [...(navigator.getGamepads?.() || [])].filter(Boolean); } catch {}
  const g = pads[two ? (pads.length > 1 ? p : p === 1 ? 0 : 9) : 0];
  if (g) { const ax = g.axes[0] || 0, d = Math.abs(ax) < .09 ? 0 : (Math.abs(ax) - .09) / .91 * Math.sign(ax); const dp = (g.buttons[14]?.pressed ? 1 : 0) - (g.buttons[15]?.pressed ? 1 : 0); if (d || dp) st = -(d * Math.abs(d) ** .4) + dp; thr = Math.max(thr, g.buttons[7]?.value || 0); brk = Math.max(brk, g.buttons[6]?.value || 0); hb = hb || g.buttons[0]?.pressed; nos = nos || g.buttons[2]?.pressed || g.buttons[5]?.pressed; if (p === 0 || two) { const now = (g.buttons[3]?.pressed ? 1 : 0) | (g.buttons[9]?.pressed ? 2 : 0) | (g.buttons[1]?.pressed ? 4 : 0), hit = now & ~padPrev; padPrev = now; if (hit & 1) race.key('KeyC'); if (hit & 2) race.key('Escape'); if (hit & 4) race.key('KeyR'); } }
  return { thr, brk, st: clamp(st, -1, 1), hb: !!hb, nos: !!nos };
}

/* ---------- Ton ---------- */
const Sound = {
  on: store.get('ton', true), ctx: null,
  start() {
    if (!this.on) return; try {
      if (!this.ctx) { const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.out = c.createGain(); this.out.gain.value = .5; this.out.connect(c.destination);
        this.eng = [.5, 1, 1.01, 2].map((m, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = i === 3 ? 'square' : 'sawtooth'; g.gain.value = [.3, .3, .2, .06][i]; o.connect(g); o.start(); o.m = m; return [o, g]; });
        this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.eg = c.createGain(); this.eg.gain.value = 0; this.eng.forEach(e => e[1].connect(this.lp)); this.lp.connect(this.eg); this.eg.connect(this.out);
        const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = b;
        const mk = (f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(bp); bp.connect(g); g.connect(this.out); s.start(); return g; }; this.skid = mk(950, 4); this.wind = mk(420, .5); }
      this.ctx.resume();
    } catch {}
  },
  engine(u, vmax, thr, slip, on) { if (!this.ctx || !this.on) return; const t = this.ctx.currentTime, G_ = 6, f = clamp(u / vmax, 0, 1.1), gear = Math.min(G_ - 1, Math.floor(f * G_)), lo = gear / G_ * .72, rpm = clamp((f - lo) / ((gear + 1) / G_ - lo), .18, 1.05), hz = 46 + rpm * 125; this.eng.forEach(([o]) => o.frequency.setTargetAtTime(hz * o.m, t, .04)); this.lp.frequency.setTargetAtTime(350 + rpm * 1500 + thr * 1500, t, .05); this.eg.gain.setTargetAtTime(on ? .1 + thr * .1 : 0, t, .06); this.skid.gain.setTargetAtTime(on ? slip * .22 : 0, t, .05); this.wind.gain.setTargetAtTime(on ? f * f * .16 : 0, t, .1); },
  beep(f, d = .15, v = .2) { if (!this.ctx || !this.on) return; const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; o.type = 'triangle'; g.gain.setValueAtTime(v, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + d); o.connect(g); g.connect(this.out); o.start(); o.stop(c.currentTime + d); },
  thud(v) { if (!this.ctx || !this.on) return; const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = 'lowpass'; f.frequency.value = 420; g.gain.setValueAtTime(v * .9, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .28); s.connect(f); f.connect(g); g.connect(this.out); s.start(); s.stop(c.currentTime + .3); },
  quiet() { if (this.ctx) this.engine(0, 1, 0, 0, false); }
};

let race = null;
const CAMS = ['Verfolger', 'Nah', 'Motorhaube', 'Helikopter'];
class Race {
  constructor(o) {
    Object.assign(this, o); this.drag = o.mode === 'drag'; this.rally = o.mode === 'rallye'; this.ko = o.mode === 'ko'; this.online = o.mode === 'online'; this.T = buildTrack(o.def, true); const T = this.T, W = this.W = cond(o.def); if (this.rally) T.fin = Math.round(T.n * .9); this.spec = CARS[o.car]; this.pads2 = o.mode === 'duell' && matchMedia('(pointer:coarse)').matches; this.wearOn = !!(o.def.pit && T.pit && ['rennen', 'online'].includes(o.mode) && o.laps > 2); if (!this.wearOn) T.pit = null; this.nosOk = !['zeit', 'rallye', 'drag'].includes(o.mode);
    this.world = buildWorld(o.renderer, T, o.def); this.prof = profile(T, this.spec, W); this.assistProf = profile(T, this.spec, W, .94);
    if (o.line && !this.drag) this.world.line.set(this.prof); if (this.rally) this.notes = this.pace();
    const ref = this.rally ? this.prof.t * .9 + 1.5 : this.prof.t; this.medals = [1.04, 1.12, 1.26].map(f => ref * f); this.laps = this.ko ? 99 : this.rally || this.drag ? 1 : o.laps; this.two = o.mode === 'duell'; this.flying = o.mode === 'zeit'; this.solo = this.flying || this.rally;
    this.humans = []; this.ai = []; this.t = 0; this.count = this.drag ? 3.6 + Math.random() * 1.4 : 3.6; this.vsAI = ['rennen', 'ko', 'drag'].includes(o.mode); this.outs = []; this.remote = {}; this.phase = 'count'; this.acc = 0; this.rec = []; this.recT = 0; this.cam = store.get('cam', 0); this.lapKey = o.tkey; this.best = store.get('best:' + o.tkey, null); this.ghost = this.solo && this.best?.g ? this.best : null;
    const total = this.two ? 2 : this.drag ? 2 : this.online ? o.grid.length : this.vsAI ? o.rivals + 1 : 1, gap = Math.max(8, this.spec.len * 1.7), place = q => this.drag ? [-3 / T.ds, (q ? -1 : 1) * T.w * .25] : this.rally ? [-6 / T.ds, 0] : [-(9 + q * gap) / T.ds, (q % 2 ? -1 : 1) * T.w * .22];
    const order = [...Array(total).keys()], mySlot = this.drag ? 0 : this.online ? Math.max(0, o.grid.findIndex(g => g.me)) : this.vsAI ? total - 1 : 0;
    const nh = this.two ? 2 : 1;
    for (let p = 0; p < nh; p++) { const [s, off] = this.flying ? [-70 / T.ds, 0] : place(this.two ? p : mySlot), c = newCar(T, this.spec, s, off); c.weather = W; c.aid = o.assist !== 'aus'; Object.assign(c, { nos: .35, wear: 0, pitT: 0, gear: 0, pw: 1, design: p ? { c1: 0x1560ff, c2: 0xffffff, pat: 1, num: 2 } : this.two ? { ...o.design, num: 1 } : o.design, name: this.two ? 'Spieler ' + (p + 1) : 'Du', human: p, color: p ? 0x1560ff : o.design.c1, kind: o.car, lap: 0, lapT: 0, times: [], split: [], done: 0, drift: 0, chain: 0, mult: 1, wrong: 0, last: null }); this.humans.push(c); }
    const slots = order.filter(q => q !== mySlot);
    if (this.vsAI) slots.forEach((q, i) => { const [s, off] = place(q), ri = (i + (o.def.seed || 0)) % 5, R = RIVALS[ri], pool = STREET.filter(k => k !== o.car), kind = STREET.includes(o.car) ? pool[(i + (o.def.seed || 0)) % 5] : o.car, sk = LEVEL[o.level] * (1 - i * .012); this.ai.push({ ai: true, name: R[0], design: R[1], color: R[1].c1, kind, spec: { ...this.spec, len: CARS[kind].len, wid: CARS[kind].wid, eye: CARS[kind].eye }, wear: 0, pitLap: 1 + Math.round(this.laps * .42) + i % 2, pitBox: (T.pit ? T.pit[0] : 0) + 3 + i * 2.4, dist: s * T.ds, o: off, v: 0, prof: profile(T, this.spec, W, sk), bias: ((i % 3) - 1) * .7, react: .1 + i * .06, lap: 0, done: 0, times: [], x: 0, y: 0, z: 0, h: 0, s: 0 }); });
    this.net = []; if (this.online) o.grid.forEach((g, q) => { if (g.me) return; const [s, off] = place(q), c = newCar(T, CARS[g.car], s, off); Object.assign(c, { net: true, peer: g.peer, name: g.name, design: g.d, color: g.d.c1, kind: g.car, times: [], lap: 0, done: 0, seenAt: 0 }); this.net.push(c); });
    this.all = [...this.humans, ...this.ai, ...this.net];
    this.all.forEach(c => { c.mesh = makeCar(c.kind, c.design); this.world.scene.add(c.mesh.g); if (c.net) this.tag(c); });
    if (this.world.night) this.humans.forEach(c => { const s = new THREE.SpotLight(0xfff2d6, 420, 110, .52, .7, 1.35); s.position.set(0, this.spec.eye[0] * .6, this.spec.len / 2 + .3); s.target.position.set(0, -.6, 24); c.mesh.g.add(s, s.target); });
    if (this.ghost) { this.makeGhost(); }
    this.ai.forEach(c => this.placeAI(c, 0)); this.cams = this.humans.map(() => { const c = new THREE.PerspectiveCamera(62, 1, .2, 4000); c.p = new THREE.Vector3(); c.lk = new THREE.Vector3(); c.fresh = true; return c; });
    // Fernsehkameras für die Wiederholung
    this.tv = []; for (let i = 0; i < T.n; i += Math.max(20, Math.round(T.n / Math.max(5, Math.round(T.L / 150))))) { const s = T.k[i] > 0 ? -1 : 1, w = s > 0 ? T.wl[i] : T.wr[i], of = s * (w + 1.5), x = T.x[i] + T.lx[i] * of, z = T.z[i] + T.lz[i] * of; this.tv.push(new THREE.Vector3(x, Math.max(surf(T, i, of), this.world.groundY(x, z)) + 3 + (i / 20 % 3) * 1.6, z)); }
    this.ema = 16; this.pr = Math.min(devicePixelRatio || 1, o.gfx === 'hoch' ? 2 : 1.5); this.usePost = o.gfx !== 'einfach' && !!o.post; this.resize(); this.hudInit(); this.lastBeep = 4; Sound.start(); this.sync(0); this.raf = requestAnimationFrame(t => this.loop(t));
  }
  makeGhost() { this.gm = makeCar(this.car, { pat: 0 }); this.gm.g.traverse(m => { if (m.material) { m.material = new THREE.MeshBasicMaterial({ color: 0x9fe0ff, transparent: true, opacity: .2, depthWrite: false }); m.castShadow = false; } }); this.world.scene.add(this.gm.g); }
  tag(c) { const t = canvasTex(256, 64, g => { g.font = '700 40px "Saira Condensed","Arial Narrow",sans-serif'; const w = Math.min(250, g.measureText(c.name).width + 30); g.fillStyle = 'rgba(20,23,31,.8)'; g.fillRect(128 - w / 2, 4, w, 54); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c.name, 128, 33, 240); }), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); s.scale.set(3.2, .8, 1); s.position.y = c.spec.eye[0] + 1.3; c.mesh.g.add(s); }
  /* Ansagen des Beifahrers */
  pace() { const T = this.T, out = []; let on = null; for (let i = 0; i < T.n; i++) { const k = T.k[i], a = Math.abs(k); if (on && (a < .008 || Math.sign(k) !== on.s)) { const deg = on.sum * 57.3; if (deg > 22) { const R = 1 / on.m, g = R < 15 ? 1 : R < 23 ? 2 : R < 36 ? 3 : R < 56 ? 4 : R < 85 ? 5 : 6; out.push({ i: on.i, s: on.s, g, t: deg > 140 && g < 4 ? 'Kehre ' + (on.s > 0 ? 'links' : 'rechts') : (on.s > 0 ? 'Links ' : 'Rechts ') + g + (deg > 95 ? ' lang' : '') }); } on = null; } if (!on && a > .012) on = { i, s: Math.sign(k), m: a, sum: 0 }; if (on) { on.m = Math.max(on.m, a); on.sum += a * T.ds; } } return out; }
  /* Mitspieler aus dem Netz */
  sendNet() { const c = this.humans[0], q = v => Math.round(v * 100) / 100; Net.set({ x: [q(c.x), q(c.y), q(c.z), q(wrapA(c.h)), q(c.vx), q(c.vz), q(c.steer), c.brk > .1 ? 1 : 0, Math.round(c.dist), c.done ? q(c.done) : 0, c.nosOn ? 1 : 0, this.raceId] }); }
  readNet(dt) { const by = {}; for (const p of Net.peers()) by[p.peer] = p; const now = Date.now(); for (const c of this.net) { const p = by[c.peer]; c.gone = !p; c.mesh.g.visible = !!p; if (!p) continue; const a = Net.pos(p); if (!a || a[11] !== this.raceId) continue; const age = clamp((now - p.updatedAt) / 1000, 0, .4), tx = clamp(a[0] + a[4] * age, -4000, 4000), tz = clamp(a[2] + a[5] * age, -4000, 4000), far = Math.hypot(tx - c.x, tz - c.z) > 25, f = far ? 1 : Math.min(1, dt * 11); c.x = lerp(c.x, tx, f); c.z = lerp(c.z, tz, f); c.y = lerp(c.y, clamp(a[1], -500, 500), f); c.h += wrapA(a[3] - c.h) * f; c.vx = clamp(a[4], -150, 150); c.vz = clamp(a[5], -150, 150); c.u = Math.hypot(c.vx, c.vz); c.steer = clamp(a[6], -1, 1); c.brk = a[7]; c.nosOn = !!a[10]; c.r = undefined; const d = c.dist; project(this.T, c); c.dist = clamp(a[8], -200, 1e6) + c.u * age; if (!c.done && a[9] > 5) c.done = a[9]; } }
  resize() { const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(this.pr); this.renderer.setSize(w, h); if (this.usePost) this.post.size(w, h, this.pr); this.vert = this.two && h > w; this.face = this.pads2 && this.vert; }
  key(c) {
    if (c === 'Escape' || c === 'KeyP') { if (this.replay) return this.endReplay(); if (!this.over) this.pause(!this.paused); }
    if (this.paused || this.over) return;
    if (c === 'KeyC') { this.cam = (this.cam + 1) % CAMS.length; store.set('cam', this.cam); this.cams.forEach(q => q.fresh = true); this.toast(CAMS[this.cam]); }
    if (this.drag && (c === 'Space' || c === 'KeyN' || c === 'ShiftLeft')) this.shift(); if (c === 'KeyR' && !this.drag) this.reset(0); if (c === 'KeyM') { toggleSound(); this.toast(Sound.on ? 'Ton an' : 'Ton aus'); }
  }
  shift() { const c = this.humans[0]; if (this.phase !== 'run' || c.done || c.gear > 4) return; const q = c.u / (GEARS[c.gear] * c.spec.v); c.gear++; const good = q > .89 && q <= 1.005; c.cut = good ? 0 : q < .75 ? .4 : .22; c.kick = good ? .3 : 0; c.flash = .18; Sound.beep(good ? 1180 : 300, .12, .15); this.toast(good ? 'Perfekt geschaltet' : q <= .89 ? 'Zu früh' : 'Zu spät', 650, good ? 'good' : ''); }
  reset(p) { const c = this.humans[p]; if (this.phase !== 'run' || c.done) return; const T = this.T; if (this.flying && !this.rally) { putCar(T, c, -70 / T.ds, 0); c.dist = Math.round(c.dist / T.L) * T.L - 70; c.vx = Math.sin(c.h) * 22; c.vz = Math.cos(c.h) * 22; c.lap = 0; c.lapT = 0; c.rec = []; c.split = []; c.base = c.dist + 70; } else { const d = c.dist; putCar(T, c, Math.floor(c.s), clamp(T.o[Math.floor(c.s)], -3, 3)); c.dist = d; } c.gy = undefined; c.air = 0; this.cams[p].fresh = true; }
  pause(v) { if (this.over) return; touch2[0] = {}; touch2[1] = {}; this.paused = v; $('pause').hidden = !v; if (v) { Sound.quiet(); $('weiter').focus(); } }
  toast(t, ms = 1300, cls = '') { const e = $('toast'); e.textContent = t; e.className = cls; e.hidden = false; clearTimeout(this.tt); this.tt = setTimeout(() => e.hidden = true, ms); }

  /* --- Gegner --- */
  placeAI(c) { const T = this.T, s = c.dist / T.ds, f = Math.floor(s), i = mod(f, T.n), j = (i + 1) % T.n, t = s - f, p = k => [T.x[k] + T.lx[k] * c.o, T.z[k] + T.lz[k] * c.o], a = p(i), b = p(j); c.x = lerp(a[0], b[0], t); c.z = lerp(a[1], b[1], t); c.y = surfAt(T, s, c.o); c.s = mod(s, T.n); c.i = i; c.off = c.o; const dO = (T.o[mod(i + 3, T.n)] - T.o[i]) / (3 * T.ds); c.h = T.h[i] + wrapA(T.h[j] - T.h[i]) * t + clamp(dO, -.25, .25) * (c.v > 5 ? 1 : 0); c.vx = Math.sin(c.h) * c.v; c.vz = Math.cos(c.h) * c.v; }
  stepAI(c, dt) {
    const T = this.T; if (c.out) return; if (c.react > 0) { c.react -= dt; return; }
    if (this.drag) { const S = this.spec; c.v += c.done ? -9 * dt * (c.v > 12 ? 1 : 0) : S.a * Math.sqrt(WET[this.W]) * (.94 * LEVEL[this.level] + .04) * Math.max(0, 1 - (c.v / S.v) ** 2) * dt; c.dist += c.v * dt; this.placeAI(c); c.u = c.v; if (!c.done && c.dist >= 402.3) c.done = this.t; return; }
    const i = mod(Math.floor(c.dist / T.ds), T.n), wet = Math.sqrt(WET[this.W]); if (this.wearOn) c.wear = Math.min(1, c.wear + c.v * dt / (T.L * this.laps * .75));
    let vt = c.done ? Math.min(c.prof.v[i], 24) : c.prof.v[i] * (1 - .12 * c.wear), tgt = T.o[i] + c.bias; const m = T.w / 2 - 1.2;
    if (c.dist < 60 && !c.done) tgt = lerp(c.o, tgt, clamp((c.dist + 10) / 70, 0, 1));
    for (const q of this.all) { if (q === c) continue; let g = q.dist - c.dist; g = mod(g + T.L / 2, T.L) - T.L / 2; const qo = q.ai ? q.o : q.off, qv = q.ai ? q.v : q.u, look = 7 + c.v * .55; if (g > -4 && g < look) { const side = Math.abs(tgt - qo); if (side < 2.5) { const s = tgt >= qo ? 1 : -1, a = qo + s * 2.6, b = qo - s * 2.6; tgt = Math.abs(a) < m ? a : Math.abs(b) < m ? b : tgt; if (Math.abs(c.o - qo) < 2 && g > 0 && g < 6 + c.v * .18) vt = Math.min(vt, Math.max(0, qv * .97)); } } }
    tgt = clamp(tgt, -m, m);
    if (this.wearOn && !c.pitted && c.lap === c.pitLap) { const sg = T.pit[2] ? 1 : -1, togo = (c.lap - 1) * T.L + c.pitBox * T.ds + 0 - c.dist; if (togo < -6 && togo > -60) c.pitLap++; if (togo < 190 && togo > -6) { tgt = sg * (togo < 75 ? T.w / 2 + 2.5 : m); vt = Math.min(vt, togo > .4 ? Math.sqrt(2 * .62 * c.spec.b * wet * togo) : 0); if (togo <= .8) { c.pitT = (c.pitT || 0) + dt; vt = 0; if (c.pitT > 2.6) { c.pitted = true; c.wear = 0; } } } }
    c.o += clamp((tgt - c.o) * 1.6, -3.4, 3.4) * Math.min(1, c.v / 8) * dt;
    if (c.v < vt) c.v += c.spec.a * wet * Math.max(0, 1 - (c.v / c.spec.v) ** 2) * dt; else c.v = Math.max(vt, c.v - c.spec.b * wet * dt); if (T.boost[i]) c.v += 9 * dt;
    c.dist += c.v * dt; this.placeAI(c); c.brk = c.v > vt - .1 && c.v > 5 && c.prof.v[mod(i + 2, T.n)] < c.prof.v[i] - .3; c.steer = clamp(T.k[i] * 20, -1, 1); c.u = c.v;
  }
  collide() {
    for (const h of this.humans) for (const q of this.all) { if (q === h || (q.net && (!this.bump || q.gone || this.t < 6)) || q.out || (this.drag) || (!q.ai && q.human < h.human)) continue; if (Math.abs(q.y - h.y) > 2) continue; const dx = q.x - h.x, dz = q.z - h.z; if (dx * dx + dz * dz > 40) continue; const f = [Math.sin(h.h), Math.cos(h.h)], al = dx * f[0] + dz * f[1], la = dx * f[1] - dz * f[0], L = (h.spec.len + q.spec.len) / 2, W = (h.spec.wid + q.spec.wid) / 2, pl = L - Math.abs(al), pw = W - Math.abs(la); if (pl <= 0 || pw <= 0) continue; let nx, nz, pen; if (pw < pl) { const s = Math.sign(la) || 1; nx = f[1] * s; nz = -f[0] * s; pen = pw; } else { const s = Math.sign(al) || 1; nx = f[0] * s; nz = f[1] * s; pen = pl; }
      const rv = (h.vx - q.vx) * nx + (h.vz - q.vz) * nz; if (q.net) { h.x -= nx * pen * .6; h.z -= nz * pen * .6; if (rv > 0) { h.vx -= nx * rv * .6; h.vz -= nz * rv * .6; } } else if (q.ai) { h.x -= nx * pen * .7; h.z -= nz * pen * .7; const i = q.i, T = this.T; q.o = clamp(q.o + (nx * T.lx[i] + nz * T.lz[i]) * pen * .3, -T.w / 2 + 1, T.w / 2 - 1); if (rv > 0) { h.vx -= nx * rv * .65; h.vz -= nz * rv * .65; q.v = Math.max(0, q.v + (nx * T.tx[i] + nz * T.tz[i]) * rv * .35); } } else { h.x -= nx * pen / 2; h.z -= nz * pen / 2; q.x += nx * pen / 2; q.z += nz * pen / 2; if (rv > 0) { h.vx -= nx * rv * .55; h.vz -= nz * rv * .55; q.vx += nx * rv * .55; q.vz += nz * rv * .55; } }
      if (rv > 2.5) { Sound.thud(clamp(rv / 14, .1, .7)); for (let k = 0; k < 3; k++) this.world.puff((h.x + q.x) / 2, h.y + .4, (h.z + q.z) / 2, 0xffe08a, .4); } }
  }

  /* --- Ein Simulationsschritt --- */
  step(dt) {
    const T = this.T;
    for (const c of this.humans) {
      let inp = c.inp; if (c.done) { inp = autopilot(T, this.assistProf, c); inp.thr *= c.u < 20 ? .5 : 0; }
      else if (this.drag) { const i = c.i ?? 0, on = c.t0 !== undefined; const S = c.spec, q = c.u / (GEARS[c.gear] * S.v); c.cut = Math.max(0, (c.cut || 0) - dt); c.kick = Math.max(0, (c.kick || 0) - dt); c.rpm = q; c.pw = c.cut ? .1 : q > 1.02 ? .04 : (.62 + .5 * Math.min(1, q)) * (c.kick ? 1.35 : 1); if (inp.thr > .3 && !on) c.t0 = this.t; inp = { thr: inp.thr, brk: 0, hb: false, st: clamp((T.w * .25 - c.off) * .12 - wrapA(c.h - T.h[i]) * 3, -1, 1) }; }
      else if (this.assist !== 'aus') { const a = autopilot(T, this.assistProf, c), sp = Math.hypot(c.vx, c.vz); if (sp > a.vt + 1.2 && c.on) inp = { ...inp, thr: 0, brk: Math.max(inp.brk, clamp((sp - a.vt) / 5, .1, 1)) }; if (this.assist === 'voll') { const free = Math.abs(inp.st) < .1; inp = { ...inp, st: clamp(free ? a.st * .85 : inp.st * .65 + a.st * .45, -1, 1) }; } }
      c.draft = 0; for (const q of this.all) { if (q === c) continue; let g = q.dist - c.dist; g = mod(g + T.L / 2, T.L) - T.L / 2; if (g > 4 && g < 26 && Math.abs((q.ai ? q.o : q.off) - c.off) < 1.6 && c.u > 25) c.draft = 1; }
      if (this.nosOk && !c.done) { const dr = Math.abs(c.slip) > .13 && c.u > 9 && c.on; c.nos = clamp(c.nos + dt * (.014 + (dr ? .2 : 0) + (c.draft ? .1 : 0) + (c.air > .2 ? .25 : 0)), 0, 1); if (inp.nos && c.nos > (c.nosOn ? 0 : .08)) { if (!c.nosOn) Sound.beep(180, .5, .2); c.nosOn = true; c.nos = Math.max(0, c.nos - dt / 2.7); inp = { ...inp, thr: 1, brk: inp.brk > .5 ? inp.brk : 0 }; } else c.nosOn = false; }
      else c.nosOn = false;
      if (this.wearOn && !c.done) { c.wear = Math.min(1, c.wear + Math.abs(c.u) * dt / (T.L * this.laps * .7) + Math.abs(c.slip) * dt * .006); if (c.pit && Math.abs(c.u) < 2) { c.pitT += dt; if (c.pitT > 2.6 && c.wear > .02) { c.wear = 0; c.pitT = -99; this.toast('Frische Reifen', 1400, 'good'); Sound.beep(880, .3); } } else c.pitT = 0; }
      stepCar(T, c, inp, dt, this.W);
      if (c.crash) { Sound.thud(clamp(c.crash, .15, 1)); for (let k = 0; k < 5; k++) this.world.puff(c.x, c.y + .3, c.z, 0xd9dde1, .7); if (c.chain) { c.chain = 0; c.mult = 1; this.toast('Drift verloren', 900); } c.crash = 0; }
      if (c.boosted) { c.boosted = false; Sound.beep(520, .35, .14); }
      if (c.land) { Sound.thud(c.land * .6); c.land = 0; }
      this.lapLogic(c, dt);
      if (this.mode === 'drift' && !c.done && c.lap) { const a = Math.abs(c.slip), sp = Math.hypot(c.vx, c.vz); if (a > .16 && a < 1.5 && sp > 9 && c.on && !c.air) { c.chain += a * sp * dt * 9; c.hold = .9; c.mult = Math.min(5, 1 + Math.floor(c.chain / 350)); } else if ((c.hold = (c.hold || 0) - dt) <= 0 && c.chain) { const p = Math.round(c.chain * c.mult); c.drift += p; if (p > 100) this.toast('+' + p + ' Punkte', 1100, 'good'); c.chain = 0; c.mult = 1; } }
      const wr = Math.cos(wrapA(c.h - T.h[c.i || 0])) < -.3 && c.u > 3; c.wrong = wr ? c.wrong + dt : 0;
    }
    for (const c of this.ai) { this.stepAI(c, dt); if (this.drag || c.out) continue; const L = Math.floor(c.dist / T.L) + 1; if (L > c.lap) { c.lap = L; if (c.lap > this.laps && !c.done) { c.done = this.t; c.lap = this.laps; } } }
    this.collide(); if (this.ko) this.knock();
  }
  knock() { const al = this.all.filter(c => !c.out); if (al.length < 2) return; const s = al.sort((a, b) => a.dist - b.dist), l = s[0]; if (l.lap < 1 || !s.slice(1).every(c => c.lap > l.lap)) return; l.out = true; this.outs.unshift(l); if (l.ai) { l.mesh.g.visible = false; for (let k = 0; k < 8; k++) this.world.puff(l.x, l.y, l.z, 0xffffff, 1.6); this.toast(l.name + ' ist raus', 1700); if (al.length === 2) { this.humans[0].done = this.t; this.endIn = 1.6; } } else { l.done = this.t; this.endIn = 1.2; this.toast('Du bist raus', 1700); } }
  lapLogic(c, dt) {
    const T = this.T, base = c.base || 0, d = c.dist - base; if (c.done) return;
    if (this.drag) { c.lap = 1; c.lapT = this.t; if (d >= 402.3) { c.done = this.t; c.trap = c.u; c.times.push(this.t); c.last = this.t; const pb = !c.foul && (!this.best || this.t < this.best.t); if (pb) { this.best = { t: this.t }; store.set('best:' + this.lapKey, this.best); } this.endIn = 1.8; } return; }
    if (c.lap) { c.lapT += dt; const q = Math.floor(mod(d, T.L) / 20); if (d > (c.lap - 1) * T.L && c.split[q] === undefined) c.split[q] = c.lapT; if (this.solo) { c.rt = (c.rt || 0) + dt; if (c.rt > .066) { c.rt = 0; c.rec.push(Math.round(c.x * 10), Math.round(c.y * 10), Math.round(c.z * 10), Math.round(c.h * 100)); } } if (this.best?.sp && !this.two && c.split[q] !== undefined && this.best.sp[q] !== undefined) c.delta = c.split[q] - this.best.sp[q]; }
    if (d >= (this.rally && c.lap ? T.fin * T.ds : c.lap * T.L)) {
      if (c.lap) { const t = c.lapT; c.times.push(t); c.last = t; const pb = !this.best || t < this.best.t; if (pb && this.mode !== 'duell') { this.best = { t, sp: c.split.map(v => +v.toFixed(3)), g: this.solo ? c.rec : this.best?.g, gt: this.solo ? t : this.best?.gt }; store.set('best:' + this.lapKey, this.best); if (this.flying && !this.gm) this.pendingGhost = true; if (this.flying) this.ghost = this.best; if (!this.two) this.onBest?.(t); } const m = this.medals.findIndex(v => t <= v); if (!this.two && this.mode !== 'drift') this.toast(fmt(t) + (pb ? ' – Bestzeit' : '') + (m >= 0 ? ' · ' + ['Gold', 'Silber', 'Bronze'][m] : ''), 2600, pb ? 'good' : ''); Sound.beep(pb ? 990 : 700, .3); if (m >= 0) { const o = store.get('medal:' + this.lapKey, 9); if (m < o) store.set('medal:' + this.lapKey, m); } }
      if (c.lap >= this.laps) { c.done = this.t; if (c.chain) { c.drift += Math.round(c.chain * c.mult); c.chain = 0; } this.endIn = this.humans.every(h => h.done) ? 1.7 : 99; if (this.online) this.sendNet(); if (this.two && this.endIn > 9) this.endIn = 25; return; }
      c.lap++; c.lapT = 0; c.split = []; c.rec = []; if (this.wearOn && c.wear > .55 && c.lap < this.laps) this.toast('Reifen abgefahren: Halt bei der gelben Box', 2200); else if (c.lap === this.laps && this.laps > 1) this.toast('Letzte Runde', 1500);
    }
  }
  ranking() { return this.all.filter(c => !c.out && !c.gone).sort((a, b) => (a.done || 1e9) - (b.done || 1e9) || (b.dist - (b.base || 0)) - (a.dist - (a.base || 0))); }

  /* --- Grafik nachführen --- */
  pose(c, x, y, z, h, dt) {
    const T = this.T, m = c.mesh, i = c.i ?? mod(Math.floor(c.s), T.n), rel = h - T.h[i], sl = Math.atan((T.y[(i + 1) % T.n] - T.y[i]) / T.ds), bk = Math.atan(T.tb[i]), air = c.air > .1;
    m.g.position.set(x, y + .02, z); m.g.rotation.set(0, 0, 0); m.g.rotation.order = 'YXZ'; m.g.rotation.y = h; const pi = air ? 0 : -(sl * Math.cos(rel) + bk * Math.sin(rel)), ro = air ? 0 : bk * Math.cos(rel) - sl * Math.sin(rel); m.pi = lerp(m.pi || 0, pi, .25); m.ro = lerp(m.ro || 0, ro, .25); m.g.rotation.x = m.pi; m.g.rotation.z = m.ro;
    const u = c.u || 0, ay = (c.r ?? T.k[i] * u) * u; m.body.rotation.z = lerp(m.body.rotation.z, clamp(ay * .0035, -.06, .06), .12); m.body.rotation.x = lerp(m.body.rotation.x, clamp((c.brk ? .022 : 0) - (c.thr ? .012 : 0), -.04, .04), .1);
    for (const w of m.wheels) { w.q.rotation.x += u / w.r * dt; if (w.front) w.s.rotation.y = lerp(w.s.rotation.y, (c.steer || 0) * .42, .3); } m.tail.emissiveIntensity = c.brk ? 5 : this.world.night || this.world.neon ? 1.8 : .5; m.head.emissiveIntensity = this.world.night || this.world.neon ? 4 : 1.2; const fl = c.nosOn || c.boost > 0 ? 1 : c.flash > 0 ? .6 : 0; if (c.flash > 0) c.flash -= dt; for (const f of m.flames) { f.visible = fl > 0; if (fl) f.scale.set(fl * (1 + Math.random() * .4), fl * (1 + Math.random() * .4), fl * (.8 + Math.random() * .7)); }
  }
  sync(dt) {
    for (const c of this.all) this.pose(c, c.x, c.y, c.z, c.h, dt);
    for (const c of this.humans) {
      const sp = Math.hypot(c.vx, c.vz), a = Math.abs(c.slip || 0), loose = c.on && !c.air && sp > 6 && (a > .13 || (c.inp?.hb && sp > 4) || (c.brk > .8 && sp > 20)); c.sq = lerp(c.sq || 0, loose ? clamp(a * 2.4, .25, 1) : 0, .2);
      const f = [Math.sin(c.h), Math.cos(c.h)], R = [1, -1].map(s => { const w = c.spec.wid * .42, l = -c.spec.len * .3; return [c.x + f[1] * w * s + f[0] * l, c.y + .035, c.z - f[0] * w * s + f[1] * l]; });
      if (loose && c.pm && Math.hypot(c.pm[0][0] - R[0][0], c.pm[0][2] - R[0][2]) > .5) { R.forEach((r, k) => this.world.mark(c.pm[k], r, .12)); c.pm = R; if (a > .2 && !this.world.wet) R.forEach(r => this.world.puff(r[0], r[1], r[2], this.world.snow ? 0xffffff : 0xe6e6e6, .8)); } else if (!loose || !c.pm) c.pm = loose ? R : null;
      if ((!c.on || this.world.wet || this.world.snow) && sp > 12 && !c.air && !this.world.night && Math.random() < dt * 28) this.world.puff(R[0][0], c.y, R[0][2], this.world.wet ? 0xb9c6d2 : this.world.snow ? 0xffffff : this.world.dust, 1);
      if (c.boost > 0) this.world.puff(c.x - f[0] * 2.2, c.y + .2, c.z - f[1] * 2.2, 0x35c6ff, .5);
    }
    if (this.gm && this.ghost) { const c = this.humans[0], g = this.ghost.g, k = c.lapT / .0667 * (g.length / 4 / (this.ghost.gt / .0667)), q = Math.floor(k), n = g.length / 4; this.gm.g.visible = c.lap > 0 && q < n - 1; if (this.gm.g.visible) { const t = k - q, v = j => g[q * 4 + j] + (g[q * 4 + 4 + j] - g[q * 4 + j]) * t; this.gm.g.position.set(v(0) / 10, v(1) / 10, v(2) / 10); this.gm.g.rotation.y = g[q * 4 + 3] / 100; } }
  }
  camera(k, dt) {
    const c = this.humans[k], cam = this.cams[k], sp = Math.hypot(c.vx, c.vz), f = [Math.sin(c.h), Math.cos(c.h)], small = c.spec.len < 3 ? .68 : c.spec.eye[0] > 2.5 ? 1.5 : 1, T = this.T;
    const ma = sp > 4 ? Math.atan2(c.vx, c.vz) : c.h, dir = c.h + clamp(wrapA(ma - c.h), -.7, .7) * .55; cam.a = cam.fresh ? dir : cam.a + wrapA(dir - cam.a) * Math.min(1, dt * 7);
    let px, py, pz, lx, ly, lz, fov = 60 + sp * .24, A = [Math.sin(cam.a), Math.cos(cam.a)];
    if (this.phase === 'count' && this.count > 1 && !this.flying && !this.drag) { const q = smooth((this.count - 1) / 2.6), a = c.h + Math.PI + q * 1.5, d = 6.5 * small + q * 13; px = c.x + Math.sin(a) * d; pz = c.z + Math.cos(a) * d; py = c.y + 2.4 * small + q * 5; lx = c.x + f[0] * 3; ly = c.y + 1; lz = c.z + f[1] * 3; cam.fresh = true; }
    else if (this.cam === 2) { const [h, z0] = c.spec.eye; px = c.x + f[0] * z0; pz = c.z + f[1] * z0; py = c.y + h; lx = px + f[0] * 10; lz = pz + f[1] * 10; ly = py - .55 - Math.tan(c.mesh.pi || 0) * 10; fov += 6; }
    else if (this.cam === 3) { px = c.x - A[0] * 20; pz = c.z - A[1] * 20; py = c.y + 27; lx = c.x + A[0] * 11; lz = c.z + A[1] * 11; ly = c.y; fov = 52; }
    else { const d = (this.cam ? 4.7 : 6.6) * small + sp * .012, h = (this.cam ? 1.75 : 2.5) * small; px = c.x - A[0] * d; pz = c.z - A[1] * d; py = c.y + h; lx = c.x + A[0] * 7; lz = c.z + A[1] * 7; ly = c.y + 1.05 * small - Math.tan(c.mesh.pi || 0) * 5; }
    if (this.cam < 2 || this.cam === 3) { cam.yy = cam.fresh ? py : lerp(cam.yy, py, Math.min(1, dt * 9)); py = cam.yy; }
    if (this.phase !== 'count' || this.count <= 1) cam.fresh = false; const sh = (c.hit * .22 + (c.kerb && sp > 12 ? .025 : 0) + (!c.on && sp > 10 ? .035 : 0)); px += (Math.random() - .5) * sh; py += (Math.random() - .5) * sh;
    const portrait = innerHeight > innerWidth && !this.two ? 13 : 0;
    cam.position.set(px, py, pz); cam.lookAt(lx, ly, lz); cam.fov = lerp(cam.fov, clamp(fov + portrait + (c.boost > 0 || c.nosOn ? 12 : 0), 45, 96), .1); return cam;
  }
  clearView(cam, me) { for (const q of this.all) q.mesh.g.visible = !q.out && !q.gone && (q === me || q.mesh.g.position.distanceTo(cam.position) > q.spec.len * .5 + 1.9); }
  draw(dt) {
    const w = innerWidth, h = innerHeight, r = this.renderer, P_ = this.usePost ? this.post : null, S = this.world.scene; r.toneMapping = P_ ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    if (this.two && !this.replay) {
      if (!P_) r.setScissorTest(true);
      for (let k = 0; k < 2; k++) { const cam = this.camera(k, dt), fx = this.vert ? 1 : .5, fy = this.vert ? .5 : 1, x = this.vert ? 0 : k * .5, y = this.vert ? (this.face ? k : 1 - k) * .5 : 0; this.clearView(cam, this.humans[k]); if (this.face && k) cam.rotateZ(Math.PI); cam.aspect = w * fx / (h * fy); cam.updateProjectionMatrix(); this.world.update(k ? 0 : dt, cam, this.humans[k].mesh.g.position); if (P_) P_.view(S, cam, x, y, fx, fy); else { r.setViewport(x * w, y * h, w * fx, h * fy); r.setScissor(x * w, y * h, w * fx, h * fy); r.render(S, cam); } }
      if (P_) P_.finish(0); else { r.setScissorTest(false); r.setViewport(0, 0, w, h); } return;
    }
    const c = this.humans[0], cam = this.replay ? this.tvCam(dt) : this.camera(0, dt); this.clearView(cam, c); cam.aspect = w / h; cam.updateProjectionMatrix(); this.world.update(dt, cam, c.mesh.g.position);
    if (P_) { P_.view(S, cam); P_.finish(this.replay ? 0 : clamp((Math.abs(c.u) - 42) / 70, 0, .7) + (c.nosOn ? .22 : 0)); } else r.render(S, cam);
  }

  /* --- Wiederholung --- */
  record(dt) { this.recT += dt; if (this.recT < .1 || this.rec.length > 5400) return; this.recT = 0; this.rec.push(this.all.map(c => [c.x, c.y, c.z, c.h, c.u, c.steer, c.brk ? 1 : 0, c.s, c.off])); }
  startReplay() { this.replay = { t: 0, sp: 1 }; $('ergebnis').hidden = true; $('hud').hidden = true; $('replaybar').hidden = false; $('drive').classList.add('replay'); if (this.world.line.mesh) this.world.line.mesh.visible = false; if (this.gm) this.gm.g.visible = false; this.cams[0].fresh = true; }
  endReplay() { this.replay = null; $('replaybar').hidden = true; $('ergebnis').hidden = false; Sound.quiet(); }
  tvCam(dt) { const c = this.humans[0], cam = this.cams[0], p = c.mesh.g.position; let b = this.tv[0], bd = 1e9; for (const q of this.tv) { const d = q.distanceTo(p); if (d < bd) { bd = d; b = q; } } if (!this.tvc || this.tvc.distanceTo(p) > bd + 26) this.tvc = b; const d = this.tvc.distanceTo(p); cam.position.copy(this.tvc); if (cam.fresh) { cam.lk.copy(p); cam.fresh = false; } cam.lk.lerp(p, Math.min(1, dt * 12)); cam.lookAt(cam.lk.x, cam.lk.y + .6, cam.lk.z); cam.fov = clamp(1100 / Math.max(d, 12), 14, 62); return cam; }
  replayFrame(dt) { const R = this.replay; R.t += dt * R.sp * 10; if (R.t >= this.rec.length - 2) R.t = 0; const q = Math.floor(R.t), t = R.t - q; this.all.forEach((c, i) => { const a = this.rec[q][i], b = this.rec[q + 1][i]; c.u = a[4]; c.steer = a[5]; c.brk = a[6]; c.s = a[7]; c.i = mod(Math.floor(a[7]), this.T.n); c.air = 0; const j = Math.hypot(b[0] - a[0], b[2] - a[2]) > 30 ? 0 : t; this.pose(c, lerp(a[0], b[0], j), lerp(a[1], b[1], j), lerp(a[2], b[2], j), a[3] + wrapA(b[3] - a[3]) * j, dt * R.sp); }); const c = this.humans[0]; Sound.engine(c.u, c.spec.v, .4, 0, true); }

  /* --- Hauptschleife --- */
  loop(now) {
    if (this.dead) return; this.raf = requestAnimationFrame(t => this.loop(t)); const raw = Math.min(100, now - (this.now || now)); this.now = now; const dt = Math.min(.05, raw / 1000); if (!dt) return;
    if (raw < 90) this.ema = lerp(this.ema, raw, .04); this.fr = (this.fr || 0) + 1; if (this.fr % 90 === 0 && this.ema > 25 && !this.paused) { if (this.pr > .8) { this.pr = Math.max(.75, this.pr * .8); this.resize(); } else if (this.usePost) { this.usePost = false; this.world.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => m.needsUpdate = true); }); } else if (this.renderer.shadowMap.enabled) { this.renderer.shadowMap.enabled = false; this.world.sun.castShadow = false; this.world.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => m.needsUpdate = true); }); } }
    if (this.replay) { this.replayFrame(dt); this.draw(dt); return; }
    if (this.online) { this.readNet(dt); this.nt = (this.nt || 0) + dt; if (this.nt > .045) { this.nt = 0; this.sendNet(); } }
    if (this.paused && !this.online) { this.humans.forEach((c, p) => readInput(p, this.two)); return; }
    this.humans.forEach((c, p) => { c.inp = readInput(p, this.two); if (this.autogas && !this.two && !this.drag && !c.inp.brk) c.inp.thr = 1; if (this.paused) c.inp = { thr: 0, brk: 0, st: 0, hb: false }; });
    if (this.online && this.phase === 'count' && !this.allIn) { // erst zählen, wenn alle geladen haben
      this.waitT = (this.waitT || 0) + dt; if (!this.rd) { this.rd = true; Net.set({ rd: this.raceId }); } const by = Object.fromEntries(Net.peers().map(p => [p.peer, p])), open = this.net.filter(c => by[c.peer] && by[c.peer].presence.rd !== this.raceId); if (!open.length || this.waitT > 20) { this.allIn = true; $('toast').hidden = true; } else { this.toast('Warte auf ' + open.map(c => c.name).join(', '), 900); this.count = 3.6; }
    }
    if (this.phase === 'count') {
      this.count -= dt; if (this.drag) { const c = this.humans[0]; if (c.inp.thr > .3 && this.count > .05 && this.count < 3 && !c.foul) { c.foul = true; this.toast('Fehlstart', 1600); Sound.beep(160, .5, .3); } } if (this.drag) { const on = this.count > 3 ? 0 : Math.min(5, 1 + Math.floor((3 - Math.min(3, this.count)) / .5)); $('lights').hidden = false; [...$('lights').children].forEach((q, i) => q.classList.toggle('on', i < on)); if (on > (this.lon || 0)) { this.lon = on; Sound.beep(440, .1); } } const n = this.drag ? 9 : Math.ceil(this.count); if (n <= 3 && n < this.lastBeep && n > 0) { this.lastBeep = n; Sound.beep(440); $('count').textContent = this.drag ? 'Bereit' : n; $('count').hidden = false; $('count').classList.remove('pop'); void $('count').offsetWidth; $('count').classList.add('pop'); }
      if (this.count <= 0) { this.phase = 'run'; Sound.beep(880, .5); $('count').textContent = 'Los'; if (this.drag) { $('lights').classList.add('go'); setTimeout(() => { $('lights').hidden = true; $('lights').classList.remove('go'); }, 900); } setTimeout(() => $('count').hidden = true, 700); $('count').hidden = false; if (this.flying) { const c = this.humans[0]; c.vx = Math.sin(c.h) * 22; c.vz = Math.cos(c.h) * 22; } }
    } else {
      this.acc = Math.min(.1, this.acc + dt); while (this.acc >= 1 / 120) { this.t += 1 / 120; this.step(1 / 120); this.acc -= 1 / 120; if (this.over) break; }
      if (!this.over) this.record(dt); if (this.endIn !== undefined && (this.endIn -= dt) <= 0 && !this.over) this.finish();
    }
    this.sync(dt); const c = this.humans[0]; Sound.engine(this.phase === 'count' ? c.inp.thr * 20 : Math.abs(c.u), c.spec.v, c.inp.thr, c.sq || 0, !this.over); this.draw(dt); if (this.fr % 3 === 0) this.hud();
  }
  finish() {
    this.over = true; Sound.quiet(); $('touch').hidden = true; $('toast').hidden = true; const T = this.T;
    for (const c of this.all) if (!c.done) c.est = this.t + Math.max(0, this.laps * T.L - (c.dist - (c.base || 0))) / (this.drag ? 40 : T.L / (c.ai ? c.prof.t : this.prof.t * 1.15));
    let order = this.all.filter(c => !c.gone).sort((a, b) => (a.done || a.est) - (b.done || b.est)); if (this.ko) order = [...this.all.filter(c => !c.out).sort((a, b) => b.dist - a.dist), ...this.outs]; if (this.drag && this.humans[0].foul) order = [this.ai[0], this.humans[0]]; this.onEnd(this, order);
  }
  stop() { this.dead = true; $('lights').hidden = true; cancelAnimationFrame(this.raf); Sound.quiet(); this.world.dispose(); this.renderer.shadowMap.enabled = true; this.renderer.setScissorTest(false); race = null; for (const k in touch) touch[k] = 0; }

  /* --- Anzeigen --- */
  hudInit() {
    const one = k => `<div class="pane" id="pane${k}"><div class="tl"><b class="pos"></b><span class="lap"></span></div><div class="tc"><b class="time"></b><span class="sub"></span></div><div class="br"><b class="kmh"></b><span>km/h</span></div><div class="gauges"><label class="gn">Turbo<i><u></u></i></label><label class="gw">Reifen<i><u></u></i></label></div><div class="wrong" hidden>Falsche Richtung</div></div>`;
    $('panes').innerHTML = this.humans.map((_, k) => one(k)).join(''); $('panes').className = this.two ? this.vert ? 'two vert' : 'two' : ''; this.el = this.humans.map((_, k) => { const p = $('pane' + k), q = s => p.querySelector(s); return { pos: q('.pos'), lap: q('.lap'), time: q('.time'), sub: q('.sub'), kmh: q('.kmh'), wrong: q('.wrong'), nos: q('.gn u'), wear: q('.gw u'), gn: q('.gn'), gw: q('.gw') }; }); this.el.forEach(e => { e.gn.hidden = !this.nosOk; e.gw.hidden = !this.wearOn; }); $('tacho').hidden = !this.drag; $('pace').hidden = true; $('th').textContent = this.drag ? 'Schalten' : 'Drift'; $('tn').hidden = !this.nosOk; for (const q of ['tl_', 'tr_', 'tb']) $(q).hidden = this.drag; $('hRes').hidden = this.drag; $('mini').hidden = this.drag;
    $('hud').className = this.two ? (this.vert ? 'duo v' : 'duo') + (this.pads2 ? ' pads' : '') + (this.face ? ' face' : '') : this.rally ? 'ral' : ''; this.pads(); $('hud').hidden = false; $('ergebnis').hidden = $('pause').hidden = $('replaybar').hidden = true; $('drive').classList.remove('replay'); $('count').hidden = $('lights').hidden = true; $('touch').hidden = !(matchMedia('(pointer:coarse)').matches && !this.two); $('tg').hidden = !!this.autogas;
    const m = $('mini'), T = this.T, d = Math.min(devicePixelRatio || 1, 2), s = m.clientWidth || 120; m.width = m.height = s * d; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < T.n; i++) { x0 = Math.min(x0, T.x[i]); x1 = Math.max(x1, T.x[i]); z0 = Math.min(z0, T.z[i]); z1 = Math.max(z1, T.z[i]); } const k = (s - 18) / Math.max(x1 - x0, z1 - z0); this.mm = (x, z) => [(s / 2 + (x - (x0 + x1) / 2) * k) * d, (s / 2 + (z - (z0 + z1) / 2) * k) * d];
    const c = document.createElement('canvas'); c.width = c.height = m.width; const g = c.getContext('2d'); g.lineJoin = 'round'; for (const [w, col] of [[7, 'rgba(0,0,0,.45)'], [3.4, '#fff']]) { g.beginPath(); for (let i = 0; i <= T.n; i += 2) g.lineTo(...this.mm(T.x[i % T.n], T.z[i % T.n])); g.closePath(); g.lineWidth = w * d; g.strokeStyle = col; g.stroke(); } if (T.pit) { const i = T.pit[0] + 8, o = (T.pit[2] ? 1 : -1) * (T.w / 2 + 6), [x, y] = this.mm(T.x[i] + T.lx[i] * o, T.z[i] + T.lz[i] * o); g.fillStyle = '#ffc21f'; g.fillRect(x - 5 * d, y - 5 * d, 10 * d, 10 * d); } this.mbg = c; this.md = d;
  }
  pads() { if (!this.pads2) return; const I = d => `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`; this.humans.forEach((_, k) => { const b = document.createElement('div'); b.className = 'pad'; b.innerHTML = `<button data-t="l" aria-label="Links">${I('M17 3 5 12l12 9z')}</button><button data-t="r" aria-label="Rechts">${I('m7 3 12 9-12 9z')}</button><span></span><button data-t="b">Bremse</button><button data-t="n" class="nn">Turbo</button>`; $('pane' + k).append(b); for (const e of b.querySelectorAll('button')) { const t = e.dataset.t, s = v => ev => { ev.preventDefault(); touch2[k][t] = v; e.classList.toggle('on', !!v); if (v) try { e.setPointerCapture(ev.pointerId); } catch {} }; e.onpointerdown = s(1); e.onpointerup = e.onpointercancel = s(0); e.oncontextmenu = ev => ev.preventDefault(); } }); }
  hud() {
    const R = this.vsAI || this.two || this.online ? this.ranking() : null;
    if (this.drag) { const c = this.humans[0], q = clamp(c.rpm || .1, .05, 1.08); $('revn').style.width = Math.min(100, q * 92) + '%'; $('tacho').className = q > .89 && q < 1.01 ? 'ok' : q >= 1.01 ? 'hot' : ''; $('gear').textContent = c.gear + 1; }
    if (this.rally) { const c = this.humans[0], i = c.s, n = this.notes.find(q => { const d = mod(q.i - i, this.T.n) * this.T.ds; return d > 4 && d < 45 + c.u * 2.1 && q.i < this.T.fin; }), e = $('pace'); e.hidden = !n || !!c.done; if (n) { const d = Math.round(mod(n.i - i, this.T.n) * this.T.ds / 10) * 10; e.className = n.g < 3 ? 'hard' : ''; $('paceT').textContent = n.t; $('paceD').textContent = d + ' m'; $('paceA').style.transform = `scaleX(${n.s > 0 ? 1 : -1}) rotate(${(6 - n.g) * 14}deg)`; } }
    this.humans.forEach((c, k) => {
      const e = this.el[k], set = (n, v) => { if (e[n].v !== v) { e[n].v = v; e[n].textContent = v; } };
      e.nos.style.width = c.nos * 100 + '%'; e.wear.style.width = (1 - c.wear) * 100 + '%'; e.wear.className = c.wear > .6 ? 'low' : ''; if (this.drag) set('pos', '402 m'); else if (R) set('pos', (R.indexOf(c) + 1) + '/' + R.length); else if (this.mode === 'drift') set('pos', c.drift.toLocaleString('de-CH')); else { const m = this.best ? this.medals.findIndex(v => this.best.t <= v) : -1, nx = m < 0 ? 2 : m - 1; set('pos', nx >= 0 ? ['Gold', 'Silber', 'Bronze'][nx] : 'Gold geholt'); }
      set('lap', this.drag ? 'noch ' + Math.max(0, Math.round(402 - c.dist)) + ' m' : this.ko ? 'Letzter fliegt, Runde ' + Math.max(1, c.lap) : this.solo ? (() => { const m = this.best ? this.medals.findIndex(v => this.best.t <= v) : -1, nx = m < 0 ? 2 : m - 1; return nx >= 0 ? 'unter ' + fmt(this.medals[nx]) : 'Bestzeit ' + fmt(this.best.t); })() : 'Runde ' + clamp(c.lap, 1, this.laps) + '/' + this.laps);
      set('time', fmt(c.lap ? c.lapT : 0).slice(0, -2)); const dl = c.delta;
      if (this.wearOn && c.pit && c.pitT > 0) { set('sub', 'Reifenwechsel ' + Math.max(0, 2.6 - c.pitT).toFixed(1)); e.sub.className = 'sub good'; } else if (this.mode === 'drift' && c.chain) { set('sub', Math.round(c.chain) + ' × ' + c.mult); e.sub.className = 'sub good'; } else if (c.lap && dl !== undefined && this.best && c.split.length > 1) { set('sub', (dl <= 0 ? '−' : '+') + Math.abs(dl).toFixed(2)); e.sub.className = 'sub ' + (dl <= 0 ? 'good' : 'bad'); } else { set('sub', c.last ? 'Letzte ' + fmt(c.last) : ''); e.sub.className = 'sub'; }
      set('kmh', String(Math.round(Math.abs(c.u) * 3.6))); e.wrong.hidden = c.wrong < 1.2;
    });
    const m = $('mini'), g = m.getContext('2d'); g.clearRect(0, 0, m.width, m.height); g.drawImage(this.mbg, 0, 0); for (const c of [...this.ai, ...this.net, ...this.humans]) { if (c.out || c.gone) continue; const [x, y] = this.mm(c.x, c.z); g.beginPath(); g.arc(x, y, (c.human === undefined ? 3.6 : 5.4) * this.md, 0, 7); g.fillStyle = '#' + c.color.toString(16).padStart(6, '0'); g.fill(); g.lineWidth = 1.6 * this.md; g.strokeStyle = c.human === undefined ? '#111' : '#fff'; g.stroke(); }
    if (this.pendingGhost) { this.pendingGhost = false; this.makeGhost(); }
  }
}
