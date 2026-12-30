// Kringel GP 2 – Online-Räume (wer gerade offen hat) und Bestenlisten
/* Ausserhalb von Claude (eigene Webseite): direkte Verbindung über PeerJS, der Gastgeber verteilt */
const PEER = () => ({ ...(window.KRINGEL_PEER || {}) });
async function peerRoom() {
  if (location.protocol === 'file:' || !window.RTCPeerConnection) return null;
  if (!window.Peer) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = window.KRINGEL_PEERJS || 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
  return { peer: true, peers: () => [], onPeers: () => () => {}, presence: async () => {}, join: (name, host) => new Promise((ok, no) => {
    const id = 'kringelgp2-' + name, P_ = host ? new Peer(id, PEER()) : new Peer(PEER()), all = new Map(), fns = [], errs = [], cons = new Map(); let mine = {}, me = '', hub = null, dirty = new Set(), open = false, dead = false, last = Date.now(), beat = last, sent = 0; const alive = new Map(), bye = () => { dead = true; try { P_.destroy(); } catch {} }; addEventListener('pagehide', bye);
    const okP = p => p && typeof p === 'object' && !Array.isArray(p) && JSON.stringify(p).length < 4096, put = (k, p) => all.set(k, { peer: k, presence: p, updatedAt: Date.now(), sameTab: k === me, isMe: k === me, by: null, kind: 'viewer', guest: k !== me }), fire = () => fns.forEach(f => f({ peers: [...all.values()] }));
    const end = () => { if (dead) return; dead = true; clearInterval(tick); clearTimeout(wait); removeEventListener('pagehide', bye); errs.forEach(f => f({ code: 'upstream_error' })); try { P_.destroy(); } catch {} };
    const tick = setInterval(() => { if (host) { if (!cons.size) { dirty.clear(); return; } const now = Date.now(); if (now - beat > 3000) for (const k of cons.keys()) alive.set(k, now); beat = now; for (const [k, c] of [...cons]) if (now - (alive.get(k) || now) > 15000) { c.close(); cons.delete(k); all.delete(k); fire(); } const m = { ids: [...all.keys()], u: [...dirty].filter(k => all.has(k)).map(k => [k, all.get(k).presence]) }; dirty.clear(); for (const c of cons.values()) if (c.open) c.send(m); } else if (hub?.open) { if (dirty.size || Date.now() - sent > 2000) { sent = Date.now(); dirty.clear(); hub.send({ p: mine }); } const now = Date.now(); if (now - beat > 3000) last = now; beat = now; if (now - last > 45000) end(); } }, 50);
    const api = { name, presence: async p => { mine = { ...mine }; for (const k in p) p[k] === null ? delete mine[k] : mine[k] = p[k]; put(me, mine); dirty.add(me); queueMicrotask(fire); }, peers: () => [...all.values()], onPeers: (f, e) => { fns.push(f); if (e) errs.push(e); queueMicrotask(fire); return () => {}; }, leave: async () => { errs.length = 0; end(); } };
    const wait = setTimeout(() => { if (!open) { end(); no(new Error('timeout')); } }, 14000), ready = () => { open = true; clearTimeout(wait); put(me, mine); ok(api); };
    P_.on('error', () => { if (!open) { end(); no(new Error('peer')); } }); P_.on('disconnected', () => { if (!dead) try { P_.reconnect(); } catch {} });
    P_.on('open', k => { if (open) return; me = k; if (host) return ready(); hub = P_.connect(id, { serialization: 'json', reliable: true }); hub.on('open', ready); hub.on('close', end); hub.on('data', m => { last = Date.now(); if (!m || !Array.isArray(m.ids)) return; const s = new Set(m.ids.slice(0, 12)); for (const k of all.keys()) if (k !== me && !s.has(k)) all.delete(k); for (const e of (m.u || []).slice(0, 12)) if (Array.isArray(e) && typeof e[0] === 'string' && e[0] !== me && okP(e[1])) put(e[0], e[1]); fire(); }); });
    if (host) P_.on('connection', c => { if (cons.size >= 11) return c.close(); c.on('open', () => { cons.set(c.peer, c); alive.set(c.peer, Date.now()); put(c.peer, {}); for (const k of all.keys()) dirty.add(k); fire(); }); c.on('data', m => { alive.set(c.peer, Date.now()); if (m && okP(m.p) && cons.has(c.peer)) { const { host: _h, go: _g, ...p } = m.p; put(c.peer, p); dirty.add(c.peer); fire(); } }); const x = () => { cons.delete(c.peer); all.delete(c.peer); fire(); }; c.on('close', x); c.on('error', x); });
  }) };
}
const Net = {
  room: null, r: null, code: '', host: false, seen: null, me: null, db: null, uid: null, ready: null,
  init() {
    return this.ready ||= (async () => {
      const use = async n => { try { return window.claude?.use ? await window.claude.use(n) : null; } catch { return null; } };
      const [room, db, user] = await Promise.all([use('room'), use('db'), use('user')]); this.room = room; this.db = db; if (!window.claude?.use) try { this.room = await peerRoom(); } catch {}
      try { this.uid = user ? await user.id() : null; } catch {}
      if (this.room) this.room.onPeers(() => this.lobby?.(), () => { this.room = null; this.lobby?.(); });
    })();
  },
  open() { const t = Date.now(); return this.room ? this.room.peers().filter(p => p.presence.open && !p.sameTab && typeof p.presence.open === 'object').map(p => ({ code: String(p.presence.open.c).slice(0, 4), name: String(p.presence.open.n).slice(0, 14), track: String(p.presence.open.t).slice(0, 24) })).filter(o => /^[A-Z]{4}$/.test(o.code)) : []; },
  async join(code, host, me) {
    await this.leave(); this.r = await (this.room.peer ? this.room.join('k-' + code.toLowerCase(), host) : this.room.join('k-' + code.toLowerCase())); this.code = code; this.host = host; this.seen = undefined; this.at = Date.now();
    this.r.onPeers(() => this.change?.(), () => { this.r = null; this.lost?.(); }); await this.r.presence({ ...me, host: host ? this.at : null });
  },
  async leave() { const r = this.r; this.r = null; this.code = ''; this.host = false; if (this.room) this.room.presence({ open: null }).catch(() => {}); if (r) try { await r.leave(); } catch {} },
  set(p) { if (this.r) this.r.presence(p).catch(() => {}); },
  peers() { return this.r ? this.r.peers() : []; },
  boss() { return this.peers().filter(p => typeof p.presence.host === 'number').sort((a, b) => a.presence.host - b.presence.host)[0]; },
  clean(p) { const q = p.presence, s = v => typeof v === 'string' ? v.replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 14) : ''; return { peer: p.peer, me: p.sameTab, name: s(q.n) || 'Gast', car: Object.hasOwn(CARS, q.k) ? q.k : 'gt', d: cleanDesign(q.d), host: typeof q.host === 'number' }; },
  pos(p) { const a = p.presence.x; if (!Array.isArray(a) || a.length < 11 || !a.every(v => typeof v === 'number' && isFinite(v))) return null; return a; },
  // Bestenliste: jede Person schreibt nur ihr eigenes Dokument
  async post(key, ms, car, name) { await this.init(); if (!this.db || !this.uid) return; try { const own = store.get('lb', {}); if (own[key] && own[key][0] <= ms) return; own[key] = [Math.round(ms), car]; const ks = Object.keys(own); if (ks.length > 60) delete own[ks[0]]; store.set('lb', own); await this.db.doc('zeiten/' + this.uid).set({ n: name.slice(0, 14), t: own }); } catch {} },
  async top(key) { await this.init(); if (!this.db) return null; try { const s = await Promise.race([this.db.collection('zeiten').get(), new Promise((_, r) => setTimeout(r, 9000))]); return s.docs.map(d => { const v = d.data(), e = v?.t?.[key]; return Array.isArray(e) && typeof e[0] === 'number' && e[0] > 3000 ? { n: String(v.n || 'Gast').slice(0, 14), t: e[0] / 1000, k: Object.hasOwn(CARS, e[1]) ? CARS[e[1]].name : '', me: d.id === this.uid } : null; }).filter(Boolean).sort((a, b) => a.t - b.t).slice(0, 10); } catch { return null; } }
};
function cleanDesign(d) { d = d && typeof d === 'object' ? d : {}; const n = (v, lo, hi, f) => Number.isInteger(v) && v >= lo && v <= hi ? v : f; return { c1: n(d.c1, 0, 0xffffff, 0xe5261f), c2: n(d.c2, 0, 0xffffff, 0x14171f), pat: n(d.pat, 0, 7, 0), fin: Object.hasOwn(FINISH, d.fin) ? d.fin : 'glanz', rim: n(d.rim, 0, 2, 0), glow: n(d.glow, 0, 0xffffff, 0), num: n(d.num, 0, 99, 7) }; }
