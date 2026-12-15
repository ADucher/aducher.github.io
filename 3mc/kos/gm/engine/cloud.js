// Small wrapper around the online database (Firebase Realtime Database, free plan).
// Copy of games/shortveney/cloud.js (same Firebase project), used by the 3MC:KOS online rooms. Adds db.connected(cb).
// The games only use these few functions, so the backend could be swapped later.
//
//   const db = await connectCloud()     -> null when offline (file://, blocked, no internet)
//   db.uid                              this browser's hidden player ID (anonymous sign-in)
//   db.set(path, value) / db.update(path, obj) / db.remove(path) / db.push(path, value)
//   db.get(path) -> Promise<value>
//   db.on(path, cb)        cb(value) now and on every change; returns an unsubscribe function
//   db.last(path, n, cb)   same, for the last n children (by key)
//   db.removeOnLeave(path) / db.keepOnLeave(path)   delete this path when the tab closes / drops
//   db.transaction(path, fn) -> Promise<{ committed, value }>
//   db.now()               server-corrected clock (ms)
//   db.connected(cb)       cb(true/false) whenever this browser's link to the database comes or goes; returns an unsubscribe function
//   db.STAMP               server timestamp placeholder for set/update
//
// Testing: ?mock=1 uses a fake database shared by the tabs of this browser (no internet needed).

export const FIREBASE = {
  apiKey: 'AIzaSyB98Cre6Jm7L_DUUWiU0ICmWevLrOQM0tI',
  authDomain: 'archibaldducher-games.firebaseapp.com',
  databaseURL: 'https://archibaldducher-games-default-rtdb.firebaseio.com',
  projectId: 'archibaldducher-games',
  storageBucket: 'archibaldducher-games.firebasestorage.app',
  messagingSenderId: '866884241626',
  appId: '1:866884241626:web:30d18ecca80e5a0ad7bde3',
};
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';

let pending = null;
export function connectCloud() {
  if (!pending) {
    const q = new URLSearchParams(location.search);
    pending = q.has('mock') ? Promise.resolve(mockCloud())
      : q.has('offline') || location.protocol === 'file:' ? Promise.resolve(null)
      : Promise.race([firebaseCloud(), new Promise((r) => setTimeout(() => r(null), 8000))]).catch((e) => { console.warn('offline:', e); return null; });
  }
  return pending;
}

async function firebaseCloud() {
  const [A, D, U] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-database.js'), import(SDK + 'firebase-auth.js')]);
  const app = A.initializeApp(FIREBASE), auth = U.getAuth(app), db = D.getDatabase(app);
  const cred = await U.signInAnonymously(auth);
  let offset = 0; D.onValue(D.ref(db, '.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });
  const r = (p) => D.ref(db, p), clean = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));   // Firebase refuses undefined
  return {
    uid: cred.user.uid,
    STAMP: D.serverTimestamp(),
    now: () => Date.now() + offset,
    connected: (cb) => D.onValue(r('.info/connected'), (s) => cb(!!s.val())),
    set: (p, v) => D.set(r(p), clean(v)),
    update: (p, v) => D.update(r(p), clean(v)),
    remove: (p) => D.remove(r(p)),
    push: (p, v) => D.push(r(p), clean(v)).then((x) => x.key),
    get: (p) => D.get(r(p)).then((s) => s.val()),
    on: (p, cb) => D.onValue(r(p), (s) => cb(s.val())),
    last: (p, n, cb) => D.onValue(D.query(r(p), D.orderByKey(), D.limitToLast(n)), (s) => cb(s.val())),
    removeOnLeave: (p) => D.onDisconnect(r(p)).remove(),
    keepOnLeave: (p) => D.onDisconnect(r(p)).cancel(),
    onLeaveSet: (p, v) => D.onDisconnect(r(p)).set(v),
    transaction: (p, fn) => D.runTransaction(r(p), (cur) => { const v = fn(cur); return v === undefined ? undefined : clean(v); }).then((x) => ({ committed: x.committed, value: x.snapshot.val() })),
  };
}

// ---------- fake database for tests: one JSON tree in localStorage, tabs told by BroadcastChannel ----------
function mockCloud() {
  const KEY = 'cloud.mock', ch = new BroadcastChannel('cloud-mock');
  const who = new URLSearchParams(location.search).get('who');      // ?who=a / ?who=b: same fake player after a reload
  const store = who ? localStorage : sessionStorage, UK = 'mock.uid' + (who || '');
  const uid = store.getItem(UK) || Math.random().toString(36).slice(2, 12); store.setItem(UK, uid);
  const STAMP = { '.sv': 'timestamp' };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const parts = (p) => p.split('/').filter(Boolean);
  const get = (t, p) => parts(p).reduce((o, k) => (o == null ? null : o[k] ?? null), t);
  const stamp = (v) => (Array.isArray(v) ? v.map(stamp) : v && typeof v === 'object' ? (v['.sv'] ? Date.now() : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, stamp(x)]))) : v);
  const prune = (o) => { if (o && typeof o === 'object') { for (const k of Object.keys(o)) { o[k] = prune(o[k]); if (o[k] == null) delete o[k]; } return Object.keys(o).length ? o : null; } return o; };
  let dead = false;     // after the tab closes, nothing else runs (like the real server-side cleanup)
  function write(p, v, force) {
    if (dead && !force) return;
    const t = load(), ks = parts(p); let o = t;
    for (let i = 0; i < ks.length - 1; i++) { if (typeof o[ks[i]] !== 'object' || !o[ks[i]]) o[ks[i]] = {}; o = o[ks[i]]; }
    if (v == null) delete o[ks.at(-1)]; else o[ks.at(-1)] = stamp(v);
    localStorage.setItem(KEY, JSON.stringify(prune(t) || {})); ch.postMessage(1); if (!dead) fire();
  }
  const subs = new Set(), leave = new Map();
  function fire() { const t = load(); for (const s of subs) { const v = s.pick(get(t, s.p)), j = JSON.stringify(v); if (j !== s.j) { s.j = j; s.cb(v == null ? null : JSON.parse(j)); } } }
  ch.onmessage = fire;
  addEventListener('storage', (e) => { if (e.key === KEY && !dead) fire(); });   // other tabs' writes can land after their message
  addEventListener('pagehide', () => { dead = true; for (const [p, v] of leave) write(p, v, true); });
  const sub = (p, cb, pick = (v) => v) => { const s = { p, cb, pick, j: undefined }; subs.add(s); setTimeout(fire, 0); return () => subs.delete(s); };
  return {
    uid, STAMP, now: () => Date.now(), mock: true,
    connected: (cb) => { setTimeout(() => cb(true), 0); return () => {}; },
    set: async (p, v) => write(p, v),
    update: async (p, v) => { for (const [k, x] of Object.entries(v)) write(p + '/' + k, x); },
    remove: async (p) => write(p, null),
    push: async (p, v) => { const k = Date.now().toString(36).padStart(9, '0') + Math.random().toString(36).slice(2, 6); write(p + '/' + k, v); return k; },
    get: async (p) => { const v = get(load(), p); return v == null ? null : JSON.parse(JSON.stringify(v)); },
    on: (p, cb) => sub(p, cb),
    last: (p, n, cb) => sub(p, cb, (v) => (v ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-n)) : null)),
    removeOnLeave: async (p) => leave.set(p, null),
    keepOnLeave: async (p) => leave.delete(p),
    onLeaveSet: async (p, v) => leave.set(p, v),
    transaction: async (p, fn) => { const cur = get(load(), p), nv = fn(cur == null ? null : JSON.parse(JSON.stringify(cur))); if (nv === undefined) return { committed: false, value: cur }; write(p, nv); return { committed: true, value: get(load(), p) }; },
  };
}
