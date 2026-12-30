// Kringel GP – 3D-Welt, Landschaft und Autos (Three.js)
const WORLDS = {
  wiese:  { name: 'Wiese',  g1: 0x6fa544, g2: 0x4d8436, dirt: 0xc9b48a, hill: 26 },
  alpen:  { name: 'Alpen',  g1: 0x6c9a4c, g2: 0x47763b, dirt: 0xb3aa98, hill: 190 },
  wueste: { name: 'Wüste',  g1: 0xdbad6c, g2: 0xc48b4c, dirt: 0xe6c893, hill: 80 },
  kueste: { name: 'Küste',  g1: 0xe2cb93, g2: 0x86ad58, dirt: 0xe9d8ab, hill: 55, sea: 0x1583a8 },
  vulkan: { name: 'Vulkan', g1: 0x6a5d58, g2: 0x4c4340, dirt: 0x5b463c, hill: 250, sea: 0xff5a12, lava: 1 },
  neon:   { name: 'Neon',   g1: 0x262a3a, g2: 0x1b1e2c, dirt: 0x2f3448, hill: 0 },
  stadt:  { name: 'Stadt',  g1: 0x83888c, g2: 0x71777c, dirt: 0x9a9fa2, hill: 0 }
};
const TIMES = {
  tag:   { name: 'Tag',   top: 0x2f7fd6, mid: 0x9fd0f2, low: 0xe2f1f8, sun: 0xfff3da, si: 2.6, hi: 1.25, dir: [.55, .8, .35] },
  abend: { name: 'Abend', top: 0x3b3f86, mid: 0xf08a5d, low: 0xffd59a, sun: 0xffc08a, si: 2.8, hi: 2.3, sky: 0xd9ccd6, dir: [.85, .3, .2] },
  nacht: { name: 'Nacht', top: 0x050a1f, mid: 0x101d42, low: 0x24365f, sun: 0x9db8ff, si: 2.4, hi: 3.4, dir: [-.4, .75, .4] }
};

/* Sammelt Flächen und macht daraus ein einziges Mesh */
function Mesher() {
  const P = [], C = [], U = [], col = new THREE.Color();
  const v = (p, c, u) => { P.push(p[0], p[1], p[2]); col.setHex(c); C.push(col.r, col.g, col.b); U.push(u ? u[0] : 0, u ? u[1] : 0); };
  return {
    quad(a, b, c, d, hex, uv, hex2) { const h2 = hex2 ?? hex; v(a, hex, uv && uv[0]); v(b, hex, uv && uv[1]); v(c, h2, uv && uv[2]); v(a, hex, uv && uv[0]); v(c, h2, uv && uv[2]); v(d, h2, uv && uv[3]); },
    geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); return g; },
    get empty() { return !P.length; }
  };
}
function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const grain = (base, spread, dots) => (g, w, h) => {
  g.fillStyle = `rgb(${base},${base},${base})`; g.fillRect(0, 0, w, h); const R = rng(7);
  for (let i = 0; i < dots; i++) { const c = base + (R() - .5) * spread | 0; g.fillStyle = `rgba(${c},${c},${c},.7)`; g.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); }
};

function skyScene(t, weather) {
  const c = new THREE.Color(), top = new THREE.Color(t.top), mid = new THREE.Color(t.mid), low = new THREE.Color(t.low), grey = new THREE.Color(weather === 'schnee' ? 0xdfe6ec : 0x8b97a3);
  if (weather !== 'trocken') { const f = t === TIMES.nacht ? .12 : .72; [top, mid, low].forEach(q => q.lerp(grey, f)); }
  const g = new THREE.SphereGeometry(1800, 32, 24), p = g.attributes.position, a = [];
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 1800; y > .22 ? c.copy(mid).lerp(top, smooth((y - .22) / .6)) : c.copy(low).lerp(mid, smooth(y / .22)); a.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); m.renderOrder = -9; m.frustumCulled = false;
  return { mesh: m, fog: low };
}

function buildWorld(renderer, T, def) {
  const scene = new THREE.Scene(), W = WORLDS[def.world], t = TIMES[def.time], snow = def.weather === 'schnee', wet = def.weather === 'regen', night = def.time === 'nacht', neon = def.world === 'neon', gravel = def.surface === 'schotter', R = rng(def.seed + 5), n = T.n, hw = T.w / 2;
  const sky = skyScene(t, def.weather); scene.add(sky.mesh); scene.fog = new THREE.Fog(sky.fog, def.weather === 'trocken' ? 260 : 120, def.weather === 'trocken' ? 1500 : 800);
  { const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(), k = skyScene(t, def.weather); s.add(k.mesh); const fl = new THREE.Mesh(new THREE.CircleGeometry(1500, 24), new THREE.MeshBasicMaterial({ color: night ? 0x0b0d12 : 0x4a4d4a })); fl.rotation.x = -Math.PI / 2; fl.position.y = -20; s.add(fl); scene.environment = pm.fromScene(s, 0, 1, 3000).texture; pm.dispose(); }
  const hemi = new THREE.HemisphereLight(t.sky || t.low, W.g2, t.hi); scene.add(hemi);
  const sun = new THREE.DirectionalLight(t.sun, t.si * (def.weather === 'trocken' ? 1 : .5)); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = sc.bottom = -75; sc.right = sc.top = 75; sc.near = 10; sc.far = 420; sun.shadow.bias = -.0006; sun.shadow.normalBias = .06;
  const sd = new THREE.Vector3(...t.dir).normalize(); scene.add(sun, sun.target);
  const white = c => { if (!snow) return c; return new THREE.Color(c).lerp(new THREE.Color(0xf2f6fa), .84).getHex(); };
  const pt = (i, o, dy = 0) => { i = mod(i, n); return [T.x[i] + T.lx[i] * o, surf(T, i, o) + dy, T.z[i] + T.lz[i] * o]; };
  const add = (m, mat, cast, rec = true) => { if (m.empty) return; const q = new THREE.Mesh(m.geo(), mat); q.castShadow = !!cast; q.receiveShadow = rec; scene.add(q); return q; };

  /* Fahrbahn */
  const asph = canvasTex(256, 256, (g, w, h) => { grain(196, 90, 9000)(g, w, h); g.fillStyle = 'rgba(20,20,24,.10)'; g.fillRect(w * .2, 0, w * .18, h); g.fillRect(w * .62, 0, w * .18, h); }, true);
  const road = Mesher(), rc = gravel ? (snow ? 0xc3c9cd : wet ? 0x7d6448 : def.world === 'vulkan' ? 0x6b5a50 : 0xb89468) : snow ? 0x9facba : night ? 0x8a90a0 : wet ? 0x3b3f47 : 0x5d6066, D = 4;
  for (let i = 0; i < n; i++) for (let q = 0; q < D; q++) { const a = -hw + T.w * q / D, b = -hw + T.w * (q + 1) / D, u0 = i * T.ds / 9, u1 = (i + 1) * T.ds / 9; road.quad(pt(i, a), pt(i, b), pt(i + 1, b), pt(i + 1, a), rc, [[q / D, u0], [(q + 1) / D, u0], [(q + 1) / D, u1], [q / D, u1]]); }
  add(road, new THREE.MeshStandardMaterial({ map: asph, vertexColors: true, roughness: wet ? (night ? .5 : .28) : .92, metalness: 0, envMapIntensity: wet ? 1 : .35, side: THREE.DoubleSide }));
  const flat = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o });
  const paint = flat({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const deco = Mesher();
  if (!gravel) for (let i = 0; i < n; i++) for (const s of [-1, 1]) deco.quad(pt(i, s * (hw - .42), .015), pt(i, s * (hw - .22), .015), pt(i + 1, s * (hw - .22), .015), pt(i + 1, s * (hw - .42), .015), 0xf4f4f4);
  // Start-Ziel-Schachbrett und Startplätze
  for (let a = 0; a < 2; a++) for (let q = 0; q < 14; q++) { const o = -hw + .5 + (T.w - 1) * q / 14, o2 = o + (T.w - 1) / 14, f = (o, d) => { const p = pt(0, o, .03); return [p[0] + T.tx[0] * d, p[1], p[2] + T.tz[0] * d]; }; deco.quad(f(o, a * .7), f(o2, a * .7), f(o2, a * .7 + .7), f(o, a * .7 + .7), (a + q) % 2 ? 0x111111 : 0xffffff); }
  // Boostfelder
  for (const e of T.extras) if (e.t === 'boost') for (let q = 0; q < 4; q++) deco.quad(pt(e.i + q, -hw + 1, .03), pt(e.i + q, hw - 1, .03), pt(e.i + q + 1, hw - 1, .03), pt(e.i + q + 1, -hw + 1, .03), q % 2 ? 0x19c8ff : 0x0b6fff);
    else for (let q = -6; q < 0; q++) deco.quad(pt(e.i + q, -hw + .5, .03), pt(e.i + q, hw - .5, .03), pt(e.i + q + 1, hw - .5, .03), pt(e.i + q + 1, -hw + .5, .03), q % 2 ? 0xffd21f : 0x22252b);
  add(deco, paint);

  /* Randsteine, Auslauf, Bande, Brücken */
  const glow = Mesher(), kerb = Mesher(), verge = Mesher(), wall = Mesher(), brg = Mesher(), need = new Uint8Array(n);
  if (!gravel) for (let i = 0; i < n; i++) if (Math.abs(T.k[i]) > .0075) for (let q = -5; q <= 5; q++) need[mod(i + q, n)] = 1;
  const city = def.world === 'stadt' || neon, wcol = gravel ? [0x8a6a48, 0x7c5e3e] : neon ? [0x2a2e40, 0x2a2e40] : city ? [0xe8eaec, 0xe8eaec] : [0xf5f5f5, 0xd8202a];
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const w0 = s > 0 ? T.wl[i] : T.wr[i], j = (i + 1) % n, w1 = s > 0 ? T.wl[j] : T.wr[j], up = T.lift[i] > 1.5 && T.lift[j] > 1.5, kb = need[i];
    if (kb) kerb.quad(pt(i, s * (hw - .1), .02), pt(i, s * (hw + 1), .09), pt(i + 1, s * (hw + 1), .09), pt(i + 1, s * (hw - .1), .02), i % 2 ? 0xf6f6f6 : 0xd8202a);
    const outer = T.k[i] * s < -.006, gc = outer ? white(W.dirt) : white(W.g1), gc2 = outer ? white(W.dirt) : white(i >> 2 & 1 ? W.g1 : W.g2);
    if (!up) {
      verge.quad(pt(i, s * hw, -.02), pt(i, s * w0, -.02), pt(i + 1, s * w1, -.02), pt(i + 1, s * hw, -.02), outer ? gc : gc2);
      const dn = 1.7 + (T.lift[i] > .3 ? 2.2 : 0); verge.quad(pt(i, s * w0, -.02), pt(i, s * (w0 + 5), -dn), pt(i + 1, s * (w1 + 5), -dn), pt(i + 1, s * w1, -.02), white(W.g2));
    } else {
      brg.quad(pt(i, s * hw, -.01), pt(i, s * (w0 + .3), -.01), pt(i + 1, s * (w1 + .3), -.01), pt(i + 1, s * hw, -.01), 0xb9bdc2);
      const dn = T.lift[i] < 3 ? T.lift[i] + 1 : 1.3; brg.quad(pt(i, s * (w0 + .3), 0), pt(i, s * (w0 + .3), -dn), pt(i + 1, s * (w1 + .3), -dn), pt(i + 1, s * (w1 + .3), 0), 0x8d9399);
      if (s > 0) brg.quad(pt(i, hw + 1, -1.3), pt(i, -hw - 1, -1.3), pt(i + 1, -hw - 1, -1.3), pt(i + 1, hw + 1, -1.3), 0x6d7379);
    }
    const c = wcol[(i >> 1) & 1], H = gravel ? .42 : city ? 1.05 : .85, th = .28; if (neon) { const a = s > 0 ? 0x18e0ff : 0xff2a8a; glow.quad(pt(i, s * (w0 - .03), .55), pt(i, s * (w0 - .03), .72), pt(i + 1, s * (w1 - .03), .72), pt(i + 1, s * (w1 - .03), .55), a); glow.quad(pt(i, s * (hw + .1), .03), pt(i, s * (hw + .24), .03), pt(i + 1, s * (hw + .24), .03), pt(i + 1, s * (hw + .1), .03), a); }
    wall.quad(pt(i, s * w0, -.1), pt(i, s * w0, H), pt(i + 1, s * w1, H), pt(i + 1, s * w1, -.1), c);
    wall.quad(pt(i, s * w0, H), pt(i, s * (w0 + th), H), pt(i + 1, s * (w1 + th), H), pt(i + 1, s * w1, H), c);
    wall.quad(pt(i, s * (w0 + th), H), pt(i, s * (w0 + th), -.3), pt(i + 1, s * (w1 + th), -.3), pt(i + 1, s * (w1 + th), H), 0xc5c9cd);
  }
  { const m = add(glow, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), false, false); if (m) m.material.color.setScalar(3); }
  add(kerb, paint); const gtex = canvasTex(128, 128, grain(238, 34, 3000), true); gtex.repeat.set(1, 1);
  add(verge, flat()); add(wall, flat(), true); add(brg, flat(), true);

  /* Gelände */
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < n; i++) { x0 = Math.min(x0, T.x[i]); x1 = Math.max(x1, T.x[i]); z0 = Math.min(z0, T.z[i]); z1 = Math.max(z1, T.z[i]); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rad = Math.max(x1 - x0, z1 - z0) / 2;
  const near = (x, z) => { let d = 1e9, b = 0; for (let i = 0; i < n; i += 2) { if (T.lift[i] > 1.5) continue; const q = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2; if (q < d) { d = q; b = i; } } return [Math.sqrt(d), b]; };
  const far = (x, z) => { const d = Math.hypot(x - cx, z - cz) - rad * 1.25 - (W.sea ? 25 : 60); if (d <= 0) return 0; if (W.sea) { const v = noise(x / 130 + 9, z / 130 + 3) * .7 + noise(x / 42, z / 42) * .3; return -30 * smooth(d / 80) - def.hills * .3 * smooth(d / 80) + smooth((d - 150) / 230) * (W.lava ? W.hill * v * v * 1.6 + 20 * v : W.hill * 2 * Math.max(0, v - .4)); } const f = smooth(d / 420), v = noise(x / 150 + 9, z / 150 + 3) * .75 + noise(x / 48, z / 48) * .25; return f * W.hill * (def.world === 'alpen' ? .25 + v * v * 1.9 : v); };
  const groundY = (x, z) => { const h = T.H(x, z) + far(x, z), [d, i] = near(x, z), dx = x - T.x[i], dz = z - T.z[i], o = dx * T.lx[i] + dz * T.lz[i], lim = o > 0 ? T.wl[i] : T.wr[i], base = T.yb[i] + clamp(o, -hw - 1, hw + 1) * T.tb[i]; return lerp(base - 1.05, h, smooth((d - lim - 3) / 34)); };
  let grass = null; const S = 176, ext = rad + 620, gg = new THREE.PlaneGeometry(2, 2, S, S); gg.rotateX(-Math.PI / 2);
  { const p = gg.attributes.position, c = [], a = new THREE.Color(white(W.g1)), b = new THREE.Color(white(W.g2)), rock = new THREE.Color(0x8b8d90), sn = new THREE.Color(0xf7fafc), q = new THREE.Color();
    const warp = v => v * (.42 + .58 * v * v) * ext;
    for (let i = 0; i < p.count; i++) { const x = cx + warp(p.getX(i)), z = cz + warp(p.getZ(i)), y = groundY(x, z); p.setXYZ(i, x, y, z); q.copy(a).lerp(b, noise(x / 26, z / 26)); if (def.world === 'alpen') { q.lerp(rock, smooth((y - 55) / 45)); q.lerp(sn, smooth((y - 105) / 25)); } c.push(q.r, q.g, q.b); }
    gg.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); gg.computeVertexNormals(); }
  const gt = canvasTex(256, 256, grain(228, 60, 14000), true); gt.repeat.set(ext / 5, ext / 5); const ground = new THREE.Mesh(gg, new THREE.MeshLambertMaterial({ vertexColors: true, map: gt }));
  let sea = null; if (W.sea) { let lo = 1e9; for (let i = 0; i < n; i++) lo = Math.min(lo, T.yb[i]); const tx = canvasTex(256, 256, (g, w, h) => { const q = rng(4); g.fillStyle = W.lava ? '#7a2408' : '#d8eef2'; g.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { g.fillStyle = W.lava ? ['#ffb038', '#ff6a14', '#3a1208'][q() * 3 | 0] : `rgba(${q() < .5 ? '255,255,255' : '90,150,170'},.22)`; g.beginPath(); g.ellipse(q() * w, q() * h, 4 + q() * 20, 1 + q() * 5, q() * 3, 0, 7); g.fill(); } }, true); tx.repeat.set(ext / 14, ext / 14); sea = new THREE.Mesh(new THREE.CircleGeometry(ext * 1.5, 48).rotateX(-Math.PI / 2), W.lava ? new THREE.MeshBasicMaterial({ map: tx, color: new THREE.Color(2.4, 1.5, 1.1) }) : new THREE.MeshStandardMaterial({ map: tx, color: night ? 0x0f3a4d : W.sea, roughness: .16, metalness: .25, envMapIntensity: 1.2 })); sea.position.set(cx, lo - 2.4, cz); scene.add(sea); }
  if (!city && !snow && def.world !== 'wueste' && def.world !== 'vulkan') { const bl = [], q = rng(def.seed + 77), tri = new THREE.BufferGeometry(); const v = []; for (let k = 0; k < 5; k++) { const a = k * 2.4, c = Math.cos(a), s = Math.sin(a), x = c * .18, z = s * .18, w = .05; v.push(x - s * w, 0, z + c * w, x + s * w, 0, z - c * w, x * 2.4, .42 + k % 3 * .1, z * 2.4); } tri.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); tri.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); for (let k = 0; k < 9000; k++) { const i = q() * n | 0, s = q() < .5 ? 1 : -1, w0 = s > 0 ? T.wl[i] : T.wr[i]; if (T.lift[i] > 1.4) continue; const o = q() < .35 ? hw + 1.4 + q() * Math.max(0, w0 - hw - 2) : w0 + .6 + q() * 3.6; if (T.k[i] * s < -.005 && o < w0) continue; const p = pt(i, s * o); bl.push({ x: p[0], y: p[1] - (o > w0 ? .1 + (o - w0) * .33 : .04), z: p[2], s: .7 + q() * .8, r: q() * 6, c: [0x6d9c42, 0x5a8a37, 0x86ad4e, 0x4d7a32][q() * 4 | 0] }); } setTimeout(() => {}, 0); grass = [tri, bl]; } ground.receiveShadow = true; scene.add(ground);

  /* Deko als Instanzen */
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), SV = new THREE.Vector3(), tint = new THREE.Color();
  const inst = (geo, mat, list, cast = true) => { if (!list.length) return; const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((o, i) => { E.set(0, o.r || 0, 0); m.setMatrixAt(i, M.compose(V.set(o.x, o.y, o.z), Q.setFromEuler(E), SV.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.sx ?? o.s ?? 1))); if (o.c !== undefined) m.setColorAt(i, tint.setHex(o.c)); }); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };
  const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
  if (grass) { const m = inst(grass[0], new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), grass[1], false); if (m) m.receiveShadow = false; }
  const spots = (count, min, spread, fn) => { let k = 0, tr = 0; while (k < count && tr++ < count * 7) { const a = R() * TAU, r = Math.sqrt(R()) * (rad + spread), x = cx + Math.cos(a) * r * 1.15, z = cz + Math.sin(a) * r * 1.15; let d = 1e9; for (let i = 0; i < n; i += 3) { d = Math.min(d, Math.hypot(T.x[i] - x, T.z[i] - z) - Math.max(T.wl[i], T.wr[i])); if (d < min) break; } if (d < min) continue; fn(x, z, d); k++; } };
  const trunks = [], crowns = [], crown2 = [];
  if (def.world === 'wiese' || def.world === 'alpen') {
    const fir = def.world === 'alpen';
    spots(620, 5, 190, (x, z) => { const s = .8 + R() * .8, y = groundY(x, z) - .2, c = white(fir ? [0x2f5d3a, 0x3a6b42, 0x274f35][R() * 3 | 0] : [0x4f8f3a, 0x3e7a34, 0x77a53f, 0x5c9440][R() * 4 | 0]); trunks.push({ x, y, z, s }); if (fir) { crowns.push({ x, y: y + 3.6 * s, z, s, c }); crown2.push({ x, y: y + 6.4 * s, z, s: s * .72, c }); } else { crowns.push({ x, y: y + 4.3 * s, z, s, r: R() * 6, c }); crown2.push({ x: x + s * 1.2, y: y + 3.6 * s, z: z + s * .6, s: s * .7, c }); } });
    inst(new THREE.CylinderGeometry(.22, .34, 3, 6).translate(0, 1.5, 0), mat(0x6b4c34), trunks);
    const cg = fir ? new THREE.ConeGeometry(2.3, 5.4, 8) : new THREE.IcosahedronGeometry(2.5, 1);
    inst(cg, mat(0xffffff, { flatShading: true }), crowns); inst(cg, mat(0xffffff, { flatShading: true }), crown2);
    const walls_ = [], roofs = []; spots(9, 26, 60, (x, z) => { const y = groundY(x, z) - .6, r = R() * 6; walls_.push({ x, y, z, r, c: [0xf2e8d8, 0xe9d2b0, 0xb98556][R() * 3 | 0] }); roofs.push({ x, y: y + 5, z, r }); });
    inst(new THREE.BoxGeometry(9, 5.4, 7).translate(0, 2.5, 0), mat(0xffffff), walls_);
    const rs = new THREE.CylinderGeometry(5.2, 5.2, 11, 3, 1).rotateZ(Math.PI / 2).rotateX(-Math.PI / 6 + Math.PI / 2).scale(1, .62, 1).translate(0, 1.6, 0); inst(rs, mat(white(0x9c4a35), { flatShading: true }), roofs);
  } else if (def.world === 'kueste') {
    const lv = []; spots(330, 5, 40, (x, z) => { const s = .8 + R() * .7, y = groundY(x, z) - .1, h = 6.4 * s; if (sea && y < sea.position.y + .6) return; trunks.push({ x, y, z, s, r: R() * 6 }); const r0 = R() * 6; for (let k = 0; k < 7; k++) lv.push({ x: x, y: y + h, z, s, r: r0 + k / 7 * TAU, c: [0x3f8a3f, 0x55a046, 0x2f7638][k % 3] }); });
    inst(new THREE.CylinderGeometry(.16, .3, 6.5, 7).translate(0, 3.25, 0), mat(0x9a7a55), trunks); const q = new THREE.PlaneGeometry(.95, 3.6, 2, 6); q.translate(0, 1.8, 0); { const p = q.attributes.position; for (let i = 0; i < p.count; i++) { const l = p.getY(i) / 3.6, x = p.getX(i) * (1 - l * .75) * (l < .1 ? .4 : 1); p.setXYZ(i, x, .55 * Math.sin(l * 2.2) - 1.7 * l * l - Math.abs(x) * .5, l * 3.4); } q.computeVertexNormals(); } inst(q, mat(0xffffff, { side: THREE.DoubleSide }), lv);
    const um = []; spots(60, 7, 20, (x, z) => { const y = groundY(x, z); um.push({ x, y, z, c: [0xe5261f, 0xffffff, 0x1f7be0, 0xffc21f][R() * 4 | 0], r: R() * 6 }); }); inst(new THREE.ConeGeometry(1.7, .8, 8).translate(0, 2.5, 0), mat(0xffffff, { flatShading: true }), um);
  } else if (def.world === 'vulkan') {
    const rocks = [], hot = []; spots(420, 5, 210, (x, z) => { const s = .5 + R() * R() * 6; rocks.push({ x, y: groundY(x, z), z, sx: s, sy: s * (.7 + R()), sz: s, r: R() * 6, c: [0x3a3433, 0x2b2726, 0x4a403c][R() * 3 | 0] }); }); spots(150, 6, 120, (x, z) => hot.push({ x, y: groundY(x, z) + .02, z, sx: .5 + R() * 2.2, sy: .25, sz: .5 + R() * 2.2, r: R() * 6 }));
    inst(new THREE.DodecahedronGeometry(1.4), mat(0xffffff, { flatShading: true }), rocks); inst(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.1, .2) }), hot, false);
  } else if (def.world === 'wueste') {
    const rocks = [], arms = []; spots(230, 5, 190, (x, z) => { const s = .7 + R() * .8, y = groundY(x, z) - .1, r = R() * 6; trunks.push({ x, y, z, s, r }); arms.push({ x, y, z, s, r }); });
    spots(260, 5, 230, (x, z) => { const s = .5 + R() * R() * 5; rocks.push({ x, y: groundY(x, z), z, sx: s, sy: s * .75, sz: s * 1.2, r: R() * 6, c: [0xb9774a, 0xa7653d, 0xcb8f5c][R() * 3 | 0] }); });
    inst(new THREE.CapsuleGeometry(.45, 4, 3, 8).translate(0, 2.3, 0), mat(0x4e8b4a), trunks); inst(new THREE.TorusGeometry(1.15, .3, 6, 10, Math.PI).rotateZ(Math.PI).translate(0, 3.2, 0), mat(0x4e8b4a), arms); inst(new THREE.DodecahedronGeometry(1.4), mat(0xffffff, { flatShading: true }), rocks);
  } else {
    const dark = night || neon, win = canvasTex(128, 128, (g, w, h) => { g.fillStyle = dark ? '#161a26' : '#d4d8dc'; g.fillRect(0, 0, w, h); const q = rng(3); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = dark ? (q() < .42 ? (neon ? ['#4fe6ff', '#ff5fae', '#fff2c8'][q() * 3 | 0] : '#ffd98a') : '#232a3c') : (q() < .5 ? '#4e6f8d' : '#6f93b0'); g.fillRect(x * 32 + 7, y * 32 + 6, 18, 20); } }, true);
    const hs = Mesher(), tops = Mesher(), edge = Mesher(); spots(330, 9, 270, (x, z, d) => { const h = 9 + R() * R() * (d > 60 ? 95 : 36), w = 6 + R() * 5, l = 6 + R() * 5, a = (R() * 4 | 0) * Math.PI / 2 + .1, ca = Math.cos(a), sa = Math.sin(a), y = groundY(x, z) - 1.5, c = dark ? 0xffffff : [0xffffff, 0xeadfce, 0xd3dbe2, 0xe9d2c0, 0xc9d2cf][R() * 5 | 0], P4 = [[-w, -l], [w, -l], [w, l], [-w, l]].map(([p, q]) => [x + p * ca - q * sa, z + p * sa + q * ca]), hue = [0x18e0ff, 0xff2a8a, 0xffc21f][R() * 3 | 0], o = R() * 4 | 0;
      for (let k = 0; k < 4; k++) { const A = P4[k], B = P4[(k + 1) % 4], u = Math.round((k % 2 ? l : w) / 5) / 1.0, v = Math.round(h / 12 * 4) / 4; hs.quad([A[0], y, A[1]], [B[0], y, B[1]], [B[0], y + h, B[1]], [A[0], y + h, A[1]], c, [[o / 4, 0], [o / 4 + u, 0], [o / 4 + u, v], [o / 4, v]]); if (neon && h > 16) edge.quad([A[0], y + h - .5, A[1]], [B[0], y + h - .5, B[1]], [B[0], y + h, B[1]], [A[0], y + h, A[1]], hue); }
      tops.quad(...P4.map(q => [q[0], y + h, q[1]]), dark ? 0x232836 : 0x9da3a8); });
    add(hs, dark ? new THREE.MeshBasicMaterial({ map: win, vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color(1.25, 1.25, 1.25) }) : new THREE.MeshLambertMaterial({ map: win, vertexColors: true, side: THREE.DoubleSide }), true); add(tops, flat(), true); { const m = add(edge, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), false, false); if (m) m.material.color.setScalar(2.6); }
  }
  // Tribünen, Startbogen, Werbebanden, Lampen
  const dec = Mesher(), box = (i, o, along, y0, w, h, len, hex) => { const a = pt(i, o), t = [T.tx[mod(i, n)], T.tz[mod(i, n)]], l = [T.lx[mod(i, n)], T.lz[mod(i, n)]], g = (p, q, y) => [a[0] + l[0] * p + t[0] * (q + along), a[1] + y, a[2] + l[1] * p + t[1] * (q + along)], W2 = w / 2, L2 = len / 2, y1 = y0 + h;
    dec.quad(g(-W2, -L2, y1), g(W2, -L2, y1), g(W2, L2, y1), g(-W2, L2, y1), hex); dec.quad(g(-W2, -L2, y0), g(-W2, -L2, y1), g(-W2, L2, y1), g(-W2, L2, y0), hex); dec.quad(g(W2, -L2, y0), g(W2, L2, y0), g(W2, L2, y1), g(W2, -L2, y1), hex); dec.quad(g(-W2, -L2, y0), g(W2, -L2, y0), g(W2, -L2, y1), g(-W2, -L2, y1), hex); dec.quad(g(-W2, L2, y0), g(-W2, L2, y1), g(W2, L2, y1), g(W2, L2, y0), hex); };
  const free = (i, s, need_) => { for (let q = -8; q <= 8; q += 2) { const p = pt(i + q, s * ((s > 0 ? T.wl[mod(i + q, n)] : T.wr[mod(i + q, n)]) + need_)); for (let j = 0; j < n; j += 3) if (Math.hypot(T.x[j] - p[0], T.z[j] - p[2]) < Math.max(T.wl[j], T.wr[j]) + 2) return false; } return true; };
  const crowd = [];
  for (const [at, sd2] of [[-14, 1], [-14, -1], [9, 1]]) if (free(at, sd2, 11)) { const o = (sd2 > 0 ? T.wl : T.wr)[mod(at, n)] + 3; for (let r = 0; r < 6; r++) { box(at, sd2 * (o + r * 1.5), 0, -1.5, 1.5, 2.2 + r * .9, 40, r % 2 ? 0xdfe3e6 : 0xc9ced3); for (let q = 0; q < 38; q++) if (R() < .8) { const a = pt(at, sd2 * (o + r * 1.5)), i = mod(at, n), l = q - 18.5 + R() * .3; crowd.push({ x: a[0] + T.tx[i] * l, y: a[1] + .7 + r * .9 + .45, z: a[2] + T.tz[i] * l, s: .9 + R() * .25, c: [0xd8202a, 0x1f49e0, 0xffffff, 0xffcf33, 0x22252b, 0x35a56b][R() * 6 | 0] }); } } box(at, sd2 * (o + 5), 0, 9, 11, .35, 42, 0xe5261f); for (const q of [-19, 0, 19]) box(at, sd2 * (o + 9.4), q, 0, .4, 9, .4, 0x8d9399); }
  inst(new THREE.CapsuleGeometry(.24, .5, 2, 6), mat(0xffffff), crowd, false);
  const oL = T.wl[0] + .8, oR = T.wr[0] + .8; box(0, oL, 0, -.5, .7, 8, .7, 0xe5261f); box(0, -oR, 0, -.5, .7, 8, .7, 0xe5261f); box(0, (oL - oR) / 2, 0, 6.2, oL + oR + .7, 1.7, .6, 0xe5261f);
  const lamps = [], heads = [];
  if (night && !gravel) for (let i = 0; i < n; i += 14) for (const s of [i / 14 % 2 ? 1 : -1]) { if (T.lift[i] > 1.5 || !free(i, s, .8)) continue; const o = s * ((s > 0 ? T.wl[i] : T.wr[i]) + .9), p = pt(i, o); lamps.push({ x: p[0], y: p[1] - .5, z: p[2], r: T.h[i] }); heads.push({ x: p[0] - T.lx[i] * s * 1.6, y: p[1] + 7.6, z: p[2] - T.lz[i] * s * 1.6, r: T.h[i] }); }
  inst(new THREE.CylinderGeometry(.09, .13, 8.4, 6).translate(0, 4.2, 0), mat(0x4a5058), lamps); inst(new THREE.BoxGeometry(1.8, .16, .5), new THREE.MeshBasicMaterial({ color: 0xfff1c9 }), heads, false);
  if (night) { const pool = heads.map(h => ({ x: h.x, y: h.y - 7.5, z: h.z })); const gl = canvasTex(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,225,160,.5)'); q.addColorStop(1, 'rgba(255,225,160,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }); const m = inst(new THREE.CircleGeometry(11, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: gl, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), pool, false); if (m) m.receiveShadow = false; }
  // Boxengasse
  if (T.pit) { const sg = T.pit[2] ? 1 : -1, pm = Mesher(); for (let i = T.pit[0] - 2; i < T.pit[1] + 2; i++) pm.quad(pt(i, sg * hw, .03), pt(i, sg * (hw + 4.6), .03), pt(i + 1, sg * (hw + 4.6), .03), pt(i + 1, sg * hw, .03), 0x6d7178); for (let i = T.pit[0]; i < T.pit[1]; i++) { pm.quad(pt(i, sg * (hw + .1), .05), pt(i, sg * (hw + .35), .05), pt(i + 1, sg * (hw + .35), .05), pt(i + 1, sg * (hw + .1), .05), i % 2 ? 0xffc21f : 0x22252b); if (i % 4 === 1) pm.quad(pt(i, sg * (hw + .8), .05), pt(i, sg * (hw + 4.2), .05), pt(i + 1, sg * (hw + 4.2), .05), pt(i + 1, sg * (hw + .8), .05), 0xffffff); } add(pm, paint); }
  // Zielbogen der Etappe
  if (T.fin) { const f = T.fin, a = T.wl[f] + .8, b = T.wr[f] + .8; box(f, a, 0, -.5, .6, 7, .6, 0x14171f); box(f, -b, 0, -.5, .6, 7, .6, 0x14171f); box(f, (a - b) / 2, 0, 5.4, a + b, 1.5, .5, 0x14171f); for (let q = 0; q < 16; q++) for (let r = 0; r < 2; r++) box(f, -b + (a + b) * (q + .5) / 16, 0, 5.5 + r * .65, (a + b) / 16, .65, .56, (q + r) % 2 ? 0xffffff : 0x14171f); }
  // Brückenpfeiler
  for (let i = 0; i < n; i += 7) if (T.lift[i] > 3.5) { let ok = true; for (let j = 0; j < n; j += 2) { const g = Math.min(Math.abs(i - j), n - Math.abs(i - j)); if (g > 12 && Math.hypot(T.x[i] - T.x[j], T.z[i] - T.z[j]) < T.w + 2) { ok = false; break; } } if (ok) for (const s of [-1, 1]) box(i, s * (hw - 1.2), 0, -T.lift[i] - 3, 1.1, T.lift[i] + 1.8, 1.1, 0x9aa0a6); }
  // Bremstafeln vor engen Kurven
  for (let i = 0; i < n; i++) if (Math.abs(T.k[i]) > .022 && Math.abs(T.k[mod(i - 1, n)]) <= .022) { const s = T.k[i] > 0 ? -1 : 1; for (const [d, c] of [[50, 0xffffff], [25, 0xffd21f]]) { const j = mod(i - Math.round(d / T.ds), n); if (Math.abs(T.k[j]) < .012 && T.lift[j] < 1.5) { const o = s * ((s > 0 ? T.wl[j] : T.wr[j]) + .6); box(j, o, 0, 0, .12, 1.6, .12, 0x555555); box(j, o, 0, 1.4, 1.3, 1, .12, c); } } }
  add(dec, flat(), true);
  { const tx = canvasTex(1024, 128, (g, w, h) => { g.fillStyle = '#e5261f'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'italic 800 104px "Saira Condensed",Arial Narrow,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('KRINGEL GP', w / 2, h / 2 + 6); g.fillStyle = '#14171f'; g.fillRect(0, 0, 170, h); g.fillRect(w - 170, 0, 170, h); });
    const p = pt(0, (oL - oR) / 2), wd = oL + oR; for (const f of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(wd, 1.7), new THREE.MeshBasicMaterial({ map: tx })); m.position.set(p[0] + T.tx[0] * f * .33, p[1] + 7.05, p[2] + T.tz[0] * f * .33); m.rotation.y = T.h[0] + (f > 0 ? 0 : Math.PI); scene.add(m); } }
  let disc = null; if (def.weather === 'trocken') { disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(128, 128, g => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, '#fff'); q.addColorStop(night ? .2 : .1, '#fff'); q.addColorStop(night ? .23 : .14, 'rgba(255,255,255,.35)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }), color: new THREE.Color(t.sun).multiplyScalar(night ? 1.4 : 5), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); disc.scale.setScalar(night ? 190 : 420); disc.renderOrder = -8; scene.add(disc); if (night) { const st = [], q = rng(9); for (let i = 0; i < 900; i++) { const a = q() * TAU, e = .1 + q() * 1.4; st.push(Math.cos(a) * Math.cos(e) * 1650 + cx, Math.sin(e) * 1650, Math.sin(a) * Math.cos(e) * 1650 + cz); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(st, 3)); scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false }))); } }
  // Wolken
  if (def.weather === 'trocken' && !night) { const cl = []; for (let i = 0; i < 16; i++) { const a = R() * TAU, r = 380 + R() * 700, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = 210 + R() * 110; for (let q = 0; q < 5; q++) cl.push({ x: x + q * 24 - 48 + R() * 14, y: y + R() * 10, z: z + R() * 26, sx: 20 + R() * 16, sy: 9 + R() * 7, sz: 18 + R() * 8 }); } inst(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: def.time === 'abend' ? 0xffd2b0 : 0xffffff, transparent: true, opacity: .82, fog: false }), cl, false); }
  // Regen / Schnee
  let fall = null; if (def.weather !== 'trocken') { const c = snow ? 1500 : 1400, a = []; for (let i = 0; i < c; i++) { const x = (R() - .5) * 60, y = R() * 26, z = (R() - .5) * 60; a.push(x, y, z); if (!snow) a.push(x + .04, y + .75, z); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); fall = snow ? new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: .13, transparent: true, opacity: .9 })) : new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xc5d6e6, transparent: true, opacity: .42 })); fall.frustumCulled = false; scene.add(fall); }

  /* Ideallinie: grün = Gas, rot = bremsen */
  const line = { mesh: null, set(prof) { if (this.mesh) { scene.remove(this.mesh); this.mesh.geometry.dispose(); } const m = Mesher(), vc = i => { const j = mod(i, n), a = (prof.v[(j + 3) % n] ** 2 - prof.v[j] ** 2) / (6 * T.ds); return a < -2.5 ? 0xff2b3a : a < -.2 ? 0xffc21f : 0x27d17a; }; for (let i = 0; i < n; i++) if (i % 3 < 2) m.quad(pt(i, T.o[i] - .16, .05), pt(i, T.o[i] + .16, .05), pt(i + 1, T.o[(i + 1) % n] + .16, .05), pt(i + 1, T.o[(i + 1) % n] - .16, .05), vc(i)); this.mesh = new THREE.Mesh(m.geo(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .75, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); scene.add(this.mesh); } };

  /* Reifenspuren */
  const SK = 900, sg = new THREE.BufferGeometry(), sp = new Float32Array(SK * 18); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); const skid = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: snow ? 0x8a97a3 : 0x0c0c0e, transparent: true, opacity: .42, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); skid.frustumCulled = false; scene.add(skid); let si = 0;
  const mark = (a, b, w) => { const dx = b[0] - a[0], dz = b[2] - a[2], d = Math.hypot(dx, dz) || 1, ox = dz / d * w, oz = -dx / d * w; sp.set([a[0] - ox, a[1], a[2] - oz, a[0] + ox, a[1], a[2] + oz, b[0] + ox, b[1], b[2] + oz, a[0] - ox, a[1], a[2] - oz, b[0] + ox, b[1], b[2] + oz, b[0] - ox, b[1], b[2] - oz], si * 18); si = (si + 1) % SK; sg.attributes.position.needsUpdate = true; };
  /* Rauch und Staub */
  const PN = 110, puffT = canvasTex(64, 64, g => { const q = g.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,.8)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }), puffs = []; let pi = 0;
  for (let i = 0; i < PN; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffT, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; s.life = 0; scene.add(s); puffs.push(s); }
  const puff = (x, y, z, hex, k = 1) => { const s = puffs[pi = (pi + 1) % PN]; s.position.set(x, y + .3, z); s.material.color.setHex(hex).multiplyScalar(night ? .3 : 1); s.life = 1; s.k = k; s.visible = true; };
  return {
    scene, sun, night, line, mark, puff, skid, groundY, center: [cx, cz, rad], ground,
    dust: gravel ? 0xc9a982 : white(W.dirt), wet, snow, gravel, neon,
    update(dt, cam, focus) {
      sky.mesh.position.copy(cam.position); if (sea) { sea.material.map.offset.x += dt * .006; sea.material.map.offset.y += dt * .004; } if (disc) disc.position.copy(cam.position).addScaledVector(sd, 1500);
      sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(sd, 200);
      for (const s of puffs) if (s.visible) { s.life -= dt * 1.5; if (s.life <= 0) s.visible = false; else { const q = (1.6 - s.life) * 2.4 * s.k; s.scale.set(q, q, q); s.material.opacity = s.life * (night ? .16 : .4); s.position.y += dt * 1.1; } }
      if (fall) { const p = fall.geometry.attributes.position, st = snow ? 1 : 2, v = (snow ? 4 : 26) * dt; for (let i = 0; i < p.count; i += st) { let y = p.getY(i) - v; if (y < -3) y += 26; p.setY(i, y); if (!snow) p.setY(i + 1, y + .75); } p.needsUpdate = true; fall.position.set(cam.position.x, cam.position.y - 9, cam.position.z); }
    },
    dispose() { scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => { if (m.keep) return; if (m.map && !m.map.keep) m.map.dispose(); m.dispose(); }); }); if (scene.environment) scene.environment.dispose(); }
  };
}

