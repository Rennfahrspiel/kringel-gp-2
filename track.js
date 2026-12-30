// Kringel GP – Streckengeometrie, Ideallinie und Fahrphysik (ohne Grafik, einzeln testbar)
const TAU = Math.PI * 2, G = 9.81, DS = 2.5;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const mod = (a, n) => ((a % n) + n) % n;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const wrapA = a => mod(a + Math.PI, TAU) - Math.PI;

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; }
function cellN(x, z) { let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; }
function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i), v = smooth(z - j);
  return lerp(lerp(cellN(i, j), cellN(i + 1, j), u), lerp(cellN(i, j + 1), cellN(i + 1, j + 1), u), v);
}

// a = Beschleunigung, b = Bremse, g = Haftung, df = Abtrieb, v = Höchsttempo (m/s)
const CARS = {
  gt:     { name: 'GT Widebody', info: 'Ausgewogen, verzeiht viel',   a: 10,  b: 15, g: 1.38, df: .5,  v: 76, len: 4.7, wid: 2.08, turn: 5.5, eye: [1.38, .1] },
  hyper:  { name: 'Hypercar',    info: 'Brutaler Schub, 1600 PS',     a: 14,  b: 17, g: 1.42, df: .6,  v: 98, len: 4.7, wid: 2.06, turn: 6,   eye: [1.22, .3] },
  lmp:    { name: 'Prototyp',    info: '24-Stunden-Renner',           a: 12.5,b: 19, g: 1.45, df: 1.15,v: 92, len: 5.0, wid: 2.04, turn: 6,   eye: [1.15, .3] },
  formel: { name: 'Formel',      info: 'Klebt in schnellen Kurven',   a: 14,  b: 20, g: 1.5,  df: 1.3, v: 90, len: 5.2, wid: 2.0,  turn: 6,   eye: [1.12, .1] },
  drift:  { name: 'Drift-Coupé', info: 'Heck raus, Dauerqualm',       a: 11,  b: 13, g: 1.22, df: .2,  v: 68, len: 4.5, wid: 2.04, turn: 4.4, loose: 1, eye: [1.4, .1] },
  muscle: { name: 'Muscle Car',  info: 'V8 mit Kompressor',           a: 12,  b: 12, g: 1.18, df: .15, v: 74, len: 4.7, wid: 2.0,  turn: 5.6, loose: .6, eye: [1.46, .1] },
  vision: { name: 'Vision',      info: 'Elektrisch, aus der Zukunft', a: 16,  b: 18, g: 1.4,  df: .7,  v: 86, len: 4.8, wid: 2.06, turn: 5.6, eye: [1.18, .3] },
  rallye: { name: 'Rallye',      info: 'Stark auf Schotter und Schnee', a: 10.5, b: 13, g: 1.22, df: .2, v: 62, len: 4.1, wid: 1.92, turn: 4.4, rough: 1, eye: [1.62, .1] },
  buggy:  { name: 'Wüstenbuggy', info: 'Springt über alles',          a: 10,  b: 11, g: 1.15, df: 0,   v: 54, len: 3.7, wid: 2.0,  turn: 4.2, rough: 1, eye: [1.75, .1] },
  monster:{ name: 'Monstertruck',info: 'Riesige Räder, riesiger Spass', a: 9, b: 10, g: 1.08, df: 0,   v: 44, len: 5.0, wid: 3.0,  turn: 5,   rough: 1, eye: [3.2, .4] },
  truck:  { name: 'Renntruck',   info: '5 Tonnen, 1100 PS',           a: 7,   b: 11, g: 1.08, df: 0,   v: 46, len: 5.7, wid: 2.4,  turn: 6.5, eye: [2.9, 1.9] },
  kart:   { name: 'Kart',        info: 'Klein, wendig, für Kringel',  a: 9,   b: 14, g: 1.55, df: 0,   v: 38, len: 2.0, wid: 1.4,  turn: 3,   eye: [1.12, -.1] }
};
const WET = { trocken: 1, regen: .74, schnee: .52, schotter: .74, matsch: .6 };
const cond = d => d.surface === 'schotter' ? { trocken: 'schotter', regen: 'matsch', schnee: 'schnee' }[d.weather] : d.weather;
const gripOf = (car, weather) => { let w = WET[weather] || 1; if (car.rough) w = lerp(w, 1, .45); return car.g * G * w; };

/* ---------- Strecke bauen ---------- */
function spline(pts, per) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = pts[mod(i - 1, n)], b = pts[i], c = pts[(i + 1) % n], d = pts[(i + 2) % n];
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3)));
    }
  }
  return out;
}
function loopLen(p) { let L = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; L += Math.hypot(q[0] - p[i][0], q[1] - p[i][1]); } return L; }
function resample(p, n) {
  const L = loopLen(p), step = L / n, out = []; let acc = 0, next = 0;
  for (let i = 0; i < p.length && out.length < n; i++) {
    const a = p[i], b = p[(i + 1) % p.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (next <= acc + d + 1e-9 && out.length < n) { const t = d ? (next - acc) / d : 0; out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); next += step; }
    acc += d;
  }
  while (out.length < n) out.push(p[p.length - 1].slice());
  return out;
}
function relax(p, minR) {
  const n = p.length;
  for (let it = 0; it < 500; it++) {
    let any = false;
    for (let i = 0; i < n; i++) {
      const a = p[mod(i - 2, n)], b = p[i], c = p[(i + 2) % n];
      const ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1];
      const ang = Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)), d = (Math.hypot(ux, uz) + Math.hypot(vx, vz)) / 2;
      if (ang / (d || 1) > 1 / minR) {
        any = true;
        for (let q = -2; q <= 2; q++) { const m = mod(i + q, n), l = p[mod(m - 1, n)], r = p[(m + 1) % n]; p[m][0] += ((l[0] + r[0]) / 2 - p[m][0]) * .5; p[m][1] += ((l[1] + r[1]) / 2 - p[m][1]) * .5; }
      }
    }
    if (!any) break;
  }
  return p;
}
const blur = (arr, r, times = 1) => {
  const n = arr.length;
  for (let t = 0; t < times; t++) {
    const src = Float32Array.from(arr); let s = 0;
    for (let q = -r; q <= r; q++) s += src[mod(q, n)];
    for (let i = 0; i < n; i++) { arr[i] = s / (2 * r + 1); s += src[(i + r + 1) % n] - src[mod(i - r, n)]; }
  }
  return arr;
};

function terrainFn(def) {
  const a = def.hills / 100 * 34, o = (def.seed || 1) % 977;
  return (x, z) => a * (noise(x / 170 + o, z / 170 + o) * .8 + noise(x / 70 + o, z / 70) * .2);
}

function buildTrack(def, full) {
  const size = def.size / 100;
  let src = def.pts.map(p => [p[0] * size, p[1] * size]);
  if (def.rev) src.reverse();
  let p = spline(src, 14);
  const minR = def.width / 2 + 6;
  for (let pass = 0; pass < 2; pass++) {
    let n = Math.max(64, Math.round(loopLen(p) / DS / 16) * 16);
    p = relax(resample(p, n), minR);
  }
  let n = Math.max(64, Math.round(loopLen(p) / DS / 16) * 16);
  p = resample(p, n);
  // Startlinie ans Ende der längsten Geraden
  {
    const w = Math.min(44, n >> 2), kk = p.map((b, i) => { const a = p[mod(i - 2, n)], c = p[(i + 2) % n]; return Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]))); });
    let s = 0, best = 1e9, bi = 0;
    for (let i = 0; i < w; i++) s += kk[i];
    for (let i = 0; i < n; i++) { if (s < best - 1e-6) { best = s; bi = i; } s += kk[(i + w) % n] - kk[i]; }
    const st = (bi + Math.round(w * .72)) % n;
    p = p.slice(st).concat(p.slice(0, st));
  }
  const L = loopLen(p), ds = L / n, F = () => new Float32Array(n);
  const T = { n, L, ds, w: def.width, x: F(), z: F(), y: F(), yb: F(), tx: F(), tz: F(), lx: F(), lz: F(), h: F(), k: F(), tb: F(), lift: F(), wl: F(), wr: F(), o: F(), lk: F(), boost: F(), H: terrainFn(def), cross: [], extras: [] };
  for (let i = 0; i < n; i++) { T.x[i] = p[i][0]; T.z[i] = p[i][1]; }
  blur(T.x, 1, 2); blur(T.z, 1, 2);
  for (let i = 0; i < n; i++) {
    const a = mod(i - 1, n), b = (i + 1) % n; let dx = T.x[b] - T.x[a], dz = T.z[b] - T.z[a]; const d = Math.hypot(dx, dz) || 1;
    T.tx[i] = dx / d; T.tz[i] = dz / d; T.lx[i] = dz / d; T.lz[i] = -dx / d; T.h[i] = Math.atan2(dx, dz);
  }
  for (let i = 0; i < n; i++) T.k[i] = wrapA(T.h[(i + 1) % n] - T.h[mod(i - 1, n)]) / (2 * ds);
  blur(T.k, 2, 2);
  for (let i = 0; i < n; i++) T.y[i] = T.H(T.x[i], T.z[i]);
  blur(T.y, 9, 3);
  // Kreuzungen werden automatisch zu Brücken
  for (let i = 0; i < n; i++) for (let j = i + 8; j < n; j++) {
    if (n - j + i < 8) continue;
    const i2 = (i + 1) % n, j2 = (j + 1) % n, ax = T.x[i], az = T.z[i], bx = T.x[i2] - ax, bz = T.z[i2] - az, cx = T.x[j], cz = T.z[j], dx = T.x[j2] - cx, dz = T.z[j2] - cz;
    const den = bx * dz - bz * dx; if (Math.abs(den) < 1e-6) continue;
    const u = ((cx - ax) * dz - (cz - az) * dx) / den, v = ((cx - ax) * bz - (cz - az) * bx) / den;
    if (u >= 0 && u < 1 && v >= 0 && v < 1) T.cross.push([i, j]);
  }
  const span = Math.min(38, n >> 3);
  T.cross.forEach((c, q) => { if (q % 2 && T.cross.length > 1) c.reverse(); });
  for (let it = 0; it < 12; it++) for (const [lo, up] of T.cross) {
    const need = 6.6 - (T.y[up] + T.lift[up] - T.y[lo] - T.lift[lo]);
    if (need > .02) for (let q = -span; q <= span; q++) { const m = mod(up + q, n), f = need * smooth(1.25 * (1 - Math.abs(q) / span)); T.lift[m] += f; }
  }
  for (let i = 0; i < n; i++) T.yb[i] = T.y[i] += T.lift[i];
  const bankMax = def.bank / 100 * .42;
  for (let i = 0; i < n; i++) T.tb[i] = -clamp(T.k[i] * 26, -1, 1) * bankMax;
  blur(T.tb, 4, 2);
  // Schanzen und Boostfelder
  for (const e of def.extras || []) {
    let bd = 1e9, bi = 0; const ex = e.x * size, ez = e.z * size;
    for (let i = 0; i < n; i++) { const d = (T.x[i] - ex) ** 2 + (T.z[i] - ez) ** 2; if (d < bd) { bd = d; bi = i; } }
    T.extras.push({ t: e.t, i: bi });
    if (e.t === 'jump') { const up = 7; for (let q = 0; q <= up; q++) T.y[mod(bi - up + q, n)] += 1.7 * (q / up) ** 1.6; }
    else for (let q = 0; q < 4; q++) T.boost[(bi + q) % n] = 1;
  }
  // Ideallinie: grob nach fein glätten
  const m = def.width / 2 - 1.5;
  for (const s of [16, 8, 4, 2, 1]) {
    for (let it = 0; it < 90; it++) for (let i = 0; i < n; i += s) {
      const a = mod(i - s, n), b = (i + s) % n;
      const mx = (T.x[a] + T.lx[a] * T.o[a] + T.x[b] + T.lx[b] * T.o[b]) / 2, mz = (T.z[a] + T.lz[a] * T.o[a] + T.z[b] + T.lz[b] * T.o[b]) / 2;
      const px = T.x[i] + T.lx[i] * T.o[i], pz = T.z[i] + T.lz[i] * T.o[i];
      T.o[i] = clamp(T.o[i] + .8 * ((mx - px) * T.lx[i] + (mz - pz) * T.lz[i]), -m, m);
    }
    if (s > 1) for (let i = 0; i < n; i += s) for (let q = 1; q < s; q++) T.o[i + q] = lerp(T.o[i], T.o[(i + s) % n], q / s);
  }
  const hx = i => T.x[i] + T.lx[i] * T.o[i], hz = i => T.z[i] + T.lz[i] * T.o[i];
  for (let i = 0; i < n; i++) {
    const a = mod(i - 2, n), b = (i + 2) % n, ux = hx(i) - hx(a), uz = hz(i) - hz(a), vx = hx(b) - hx(i), vz = hz(b) - hz(i);
    T.lk[i] = -Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz) / ((Math.hypot(ux, uz) + Math.hypot(vx, vz)) / 2 || 1);
  }
  blur(T.lk, 2, 2);
  // Kurven zählen
  T.corners = 0; { let on = false; for (let i = 0; i < n; i++) { const c = Math.abs(T.k[i]) > (on ? .008 : .014); if (c && !on) T.corners++; on = c; } }
  if (full) {
    walls(T, def);
    // Boxengasse rechts nach dem Start: braucht freien Rand und keine Brücke
if (def.pit) { let best = null; for (const sg of [0, 1]) for (let q = 4; q < T.n - 24; q += 3) { let k = 0, ok = true; for (let i = q; i < q + 18; i++) { if ((sg ? T.wl : T.wr)[i] < def.width / 2 + 5 || T.lift[i] > 1.2) { ok = false; break; } k += Math.abs(T.k[i]); } if (ok) { const c = k * 40 + q / T.n * .5; if (!best || c < best[0]) best = [c, q, sg]; } } if (best) T.pit = best[2] ? [best[1], best[1] + 16, 1] : [best[1], best[1] + 16]; }
  }
  return T;
}
function walls(T, def) {
  const n = T.n, hw = T.w / 2, run = def.world === 'stadt' || def.world === 'neon' ? 2.4 : 9;
  T.tight = false;
  for (let i = 0; i < n; i++) {
    let l = hw + run, r = l;
    for (let j = 0; j < n; j += 2) {
      let g = Math.abs(i - j); g = Math.min(g, n - g); if (g * T.ds < 34) continue;
      const dx = T.x[j] - T.x[i], dz = T.z[j] - T.z[i], d2 = dx * dx + dz * dz, reach = 2 * (hw + run) + 1;
      if (d2 > reach * reach || Math.abs(T.y[i] - T.y[j]) > 3.6) continue;
      const lim = Math.sqrt(d2) / 2 - .4; if (lim < hw) T.tight = true;
      if (dx * T.lx[i] + dz * T.lz[i] > 0) l = Math.min(l, lim); else r = Math.min(r, lim);
    }
    const k = T.k[i]; if (k > .004) l = Math.min(l, .8 / k); else if (k < -.004) r = Math.min(r, -.8 / k);
    if (T.lift[i] > 1.5) l = r = hw + .7;
    T.wl[i] = Math.max(hw + .7, l); T.wr[i] = Math.max(hw + .7, r);
  }
  for (const a of [T.wl, T.wr]) { const s = Float32Array.from(a); for (let i = 0; i < n; i++) { let v = 99; for (let q = -5; q <= 5; q++) v = Math.min(v, s[mod(i + q, n)]); a[i] = v; } blur(a, 2, 2); }
}
// Höhe der Fahrbahn an Stelle s (in Stützpunkten) und seitlichem Abstand o
function surf(T, i, o) { return T.y[i] + clamp(o, -T.w / 2 - 1, T.w / 2 + 1) * T.tb[i]; }
const inPit = (T, i, o) => T.pit && i >= T.pit[0] && i <= T.pit[1] && (T.pit[2] ? o : -o) > T.w / 2 - .5;
function surfAt(T, s, o) { const f = Math.floor(s), i = mod(f, T.n); return lerp(surf(T, i, o), surf(T, (i + 1) % T.n, o), s - f); }

function profile(T, car, weather, skill = 1) {
  const n = T.n, v = new Float32Array(n), g = gripOf(car, weather) * skill * skill, dfk = car.df / 6400, wet = Math.sqrt(WET[weather]);
  for (let i = 0; i < n; i++) { const k = Math.abs(T.lk[i]), gg = g + G * Math.abs(T.tb[i]) * .9, den = k - gg * dfk; v[i] = Math.min(car.v * .985, den > 1e-5 ? Math.sqrt(gg / den) : 999); }
  for (let q = 0; q < 2; q++) for (let i = n - 1; i >= 0; i--) { const j = (i + 1) % n; v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * car.b * .82 * wet * skill * T.ds)); }
  for (let q = 0; q < 2; q++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = Math.max(.3, car.a * wet * (1 - (v[i] / car.v) ** 2)); v[j] = Math.min(v[j], Math.sqrt(v[i] * v[i] + 2 * a * T.ds)); }
  let t = 0; for (let i = 0; i < n; i++) t += T.ds / Math.max(2, (v[i] + v[(i + 1) % n]) / 2);
  return { v, t };
}

/* ---------- Fahrphysik ---------- */
function newCar(T, spec, s, o) {
  const c = { spec, s: 0, off: 0, dist: 0, x: 0, z: 0, y: 0, vy: 0, h: 0, vx: 0, vz: 0, r: 0, steer: 0, u: 0, w: 0, air: 0, slip: 0, hit: 0, on: true, thr: 0, brk: 0, draft: 0, boost: 0 };
  putCar(T, c, s, o); c.dist = s * T.ds; return c;
}
function putCar(T, c, s, o) {
  const i = mod(Math.floor(s), T.n); c.s = mod(s, T.n); c.off = o; c.x = T.x[i] + T.lx[i] * o; c.z = T.z[i] + T.lz[i] * o; c.y = surf(T, i, o);
  c.h = T.h[i]; c.vx = c.vz = c.vy = c.r = c.steer = c.u = c.w = 0;
}
function project(T, c) {
  let bi = Math.floor(c.s), bd = 1e9; const base = bi;
  for (let q = -9; q <= 9; q++) { const i = mod(base + q, T.n), d = (T.x[i] - c.x) ** 2 + (T.z[i] - c.z) ** 2; if (d < bd) { bd = d; bi = i; } }
  const dx = c.x - T.x[bi], dz = c.z - T.z[bi], along = clamp((dx * T.tx[bi] + dz * T.tz[bi]) / T.ds, -1, 1), s = mod(bi + along, T.n);
  let d = s - c.s; if (d > T.n / 2) d -= T.n; if (d < -T.n / 2) d += T.n;
  c.dist += d * T.ds; c.s = s; c.i = bi; c.off = dx * T.lx[bi] + dz * T.lz[bi];
}
// inp: thr 0..1, brk 0..1, st -1..1 (links positiv), hb Handbremse
function stepCar(T, c, inp, dt, weather) {
  const S = c.spec, i = c.i ?? Math.floor(c.s), hw = T.w / 2, wet = WET[weather], over = Math.abs(c.off) - hw;
  c.pit = inPit(T, i, c.off); c.on = over < 1 || c.pit; c.kerb = over > -.3 && over < 1.2 && Math.abs(T.k[i]) > .008;
  let fx = Math.sin(c.h), fz = Math.cos(c.h), u = c.vx * fx + c.vz * fz, w = c.vx * fz - c.vz * fx;
  const sp = Math.hypot(u, w), air = c.air > .06, rough = c.on ? 1 : (S.rough ? .82 : .6);
  c.steer += clamp(inp.st - c.steer, -dt * 6.5, dt * 6.5);
  let grip = gripOf(S, weather) * (1 - .3 * (c.wear || 0)) * rough * (1 + S.df * u * u / 6400) + G * Math.max(0, -T.tb[i] * Math.sign(T.k[i] || 1)) * .9;
  if (!air) {
    let a = 0;
    if (inp.thr) a += inp.thr * (c.pw ?? 1) * S.a * Math.sqrt(wet) * (c.on ? 1 : .75) * Math.max(0, 1 - (u / (S.v * (1 + c.draft * .05 + (c.nosOn ? .16 : 0)))) ** 2) * (u < 0 ? 1.6 : 1);
    if (inp.brk) a += u > .6 ? -inp.brk * S.b * Math.sqrt(wet) * rough : -inp.brk * 4.5 * Math.max(0, 1 + u / 9);
    if (inp.hb && Math.abs(u) > .3) a -= Math.sign(u) * 6 * wet;
    if (!inp.thr && !inp.brk) a -= clamp(u * .8, -1.3, 1.3);
    if (!c.on) a -= u * (S.rough ? .06 : .14) + clamp(u * 2, -1.2, 1.2);
    const i2 = (i + 1) % T.n; a -= G * .75 * (T.y[i2] - T.y[i]) / T.ds * (fx * T.tx[i] + fz * T.tz[i]);
    if (T.boost[i] && c.on && c.boost <= 0) { c.boost = 1.1; c.boosted = true; }
    if (c.boost > 0) a += 15; if (c.nosOn) a += 9;
    if (u > S.v * 1.25) a -= 12;
    u += a * dt;
    const au = Math.abs(u), slip = Math.atan2(w, Math.max(au, 3));
    if ((inp.hb && au > 8 && Math.abs(c.steer) > .2) || (S.loose && inp.thr > .9 && au > 9 && Math.abs(c.steer) > .85 && !c.aid)) c.sl = Math.min(1, (c.sl || 0) + dt * (inp.hb ? 30 : 5 * S.loose)); else if (Math.abs(slip) < .1 || !inp.thr || Math.abs(c.steer) < .15) c.sl = Math.max(0, (c.sl || 0) - dt * 2.5);
    const sl = c.sl || 0, latMax = grip * (inp.hb ? .42 : 1 - .42 * sl);
    const maxR = Math.min(grip * 1.12 / Math.max(au, 1), au / S.turn);
    const rd = c.steer * maxR * (inp.hb ? 1.9 : 1 + .25 * sl) * Math.sign(u || 1) + slip * (inp.hb ? .5 : 3 - 1.9 * sl) * Math.min(1, au / 8);
    c.r += (rd - c.r) * Math.min(1, dt * 9);
    w -= clamp(w * 14 * dt, -latMax * dt, latMax * dt);
    c.slip = slip;
    c.vx = fx * u + fz * w; c.vz = fz * u - fx * w;
  }
  if (c.boost > 0) c.boost -= dt;
  c.h += c.r * dt; c.u = u; c.w = w; c.thr = inp.thr; c.brk = inp.brk;
  c.x += c.vx * dt; c.z += c.vz * dt;
  project(T, c);
  // Bande
  const j = c.i, lim = (c.off > 0 ? T.wl[j] : T.wr[j]) - S.wid / 2; c.hit = Math.max(0, c.hit - dt * 4);
  if (Math.abs(c.off) > lim) {
    const sg = Math.sign(c.off), push = Math.abs(c.off) - lim; c.x -= T.lx[j] * sg * push; c.z -= T.lz[j] * sg * push; c.off = sg * lim;
    const vn = (c.vx * T.lx[j] + c.vz * T.lz[j]) * sg;
    if (vn > 0) {
      c.vx -= T.lx[j] * sg * vn * 1.25; c.vz -= T.lz[j] * sg * vn * 1.25; const f = 1 - Math.min(.35, vn * .018) - dt * .5; c.vx *= f; c.vz *= f;
      if (vn > 2) { c.hit = Math.min(1, vn / 14); c.crash = c.hit; }
      const back = Math.cos(c.h - T.h[j]) < 0 ? Math.PI : 0; c.h += wrapA(T.h[j] + back - c.h) * Math.min(1, dt * 5);
    }
  }
  // Höhe und Sprünge
  const gy = surfAt(T, c.s, c.off);
  if (c.y > gy + .05) { c.vy -= G * 1.5 * dt; c.y += c.vy * dt; c.air += dt; if (c.y <= gy) { if (c.air > .25) c.land = Math.min(1, -c.vy / 9); c.y = gy; c.vy = 0; c.air = 0; } }
  else { const vy = (gy - (c.gy ?? gy)) / dt; c.y = gy; c.air = 0; if (c.vyPrev > 1.6 && vy < c.vyPrev - 1.2) { c.vy = Math.min(c.vyPrev, 9); c.y += c.vy * dt + .06; } c.vyPrev = Math.abs(vy) < 30 ? lerp(c.vyPrev || 0, vy, .25) : 0; }
  c.gy = gy;
}
// Fährt selbst: für Fahrhilfe und Tests
function autopilot(T, prof, c) {
  const sp = Math.hypot(c.vx, c.vz), look = 5 + sp * .32, j = mod(Math.round(c.s + look / T.ds), T.n), tx = T.x[j] + T.lx[j] * T.o[j], tz = T.z[j] + T.lz[j] * T.o[j];
  const al = wrapA(Math.atan2(tx - c.x, tz - c.z) - c.h), want = 2 * Math.max(sp, 3) * Math.sin(al) / look;
  const cap = Math.min(gripOf(c.spec, c.weather) * (1 - .3 * (c.wear || 0)) * 1.12 * (1 + c.spec.df * sp * sp / 6400) / Math.max(sp, 1), Math.max(sp, 1) / c.spec.turn);
  const vt = prof.v[mod(Math.round(c.s + sp * .1 / T.ds), T.n)] * (1 - .16 * (c.wear || 0)) * (c.on ? 1 : .6);
  return { st: clamp(want / cap, -1, 1), thr: sp < vt ? 1 : 0, brk: sp > vt * 1.03 ? clamp((sp - vt) / 3, .15, 1) : 0, hb: false, vt };
}

/* ---------- Streckengenerator ---------- */
const KINDS = { gp: 'Grand Prix', technisch: 'Technisch', oval: 'Oval', kart: 'Kart', acht: 'Acht' };
function dragPts() { const p = []; for (let i = 0; i <= 14; i++) p.push([-420 + i * 60, 90]); for (let i = 1; i < 6; i++) { const a = Math.PI / 2 - i / 6 * Math.PI; p.push([420 + Math.cos(a) * 90, Math.sin(a) * 90]); } for (let i = 0; i <= 14; i++) p.push([420 - i * 60, -90]); for (let i = 1; i < 6; i++) { const a = -Math.PI / 2 - i / 6 * Math.PI; p.push([-420 + Math.cos(a) * 90, Math.sin(a) * 90]); } return p; }
function generate(kind, seed) {
  const R = rng(seed), pts = [];
  if (kind === 'oval') { const a = 190 + R() * 60, b = 70 + R() * 40; for (let i = 0; i < 16; i++) { const t = i / 16 * TAU; pts.push([a * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** .7, b * Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** .8]); } }
  else if (kind === 'acht') { const a = 200 + R() * 50, b = 125 + R() * 40, w = R() * 25; for (let i = 0; i < 20; i++) { const t = i / 20 * TAU; pts.push([a * Math.sin(t) + w * Math.cos(3 * t), b * Math.sin(2 * t) + w * Math.sin(5 * t)]); } }
  else {
    const c = { gp: [15, 195, .42], technisch: [20, 170, .55], kart: [15, 95, .5], etappe: [30, 300, .5] }[kind], n = c[0], ph = [R() * TAU, R() * TAU, R() * TAU], st = .72 + R() * .2;
    for (let i = 0; i < n; i++) {
      const t = (i + (R() - .5) * .5) / n * TAU, r = c[1] * (1 + c[2] * (.42 * Math.sin(2 * t + ph[0]) + .4 * Math.sin(3 * t + ph[1]) + .3 * Math.sin(5 * t + ph[2]) + (R() - .5) * .75));
      pts.push([Math.cos(t) * r * 1.12, Math.sin(t) * r * st]);
    }
  }
  return pts.map(p => p.map(v => Math.round(v * 10) / 10));
}
if (typeof module !== 'undefined') module.exports = { dragPts, cond, CARS, buildTrack, profile, newCar, stepCar, autopilot, generate, project, putCar, loopLen, WET, KINDS };
