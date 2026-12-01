// Network layer.
// The game only talks to this interface, so the backend can be swapped later
// (Firebase / Supabase / PartyKit...) without touching the game code:
//
//   net.join(profile)          enter the line / board the ship
//   net.update({room,x,y,...}) share my position, direction, seat
//   net.chat(text)             chat bubble
//   net.claim(objId) -> bool   take a computer / seat / bed / captain's chair
//   net.release(objId)
//   net.leave()
//   events: 'roster' {aboard, waiting, me, myPlace}, 'player' (state), 'gone' (id),
//           'chat' {id,text}, 'locks' (Map), 'lost-lock' (objId)
//
// Online (archibaldducher.com and other web hosts): CloudNet, through the Firebase database (js/cloud.js).
// Offline (file://, ?offline, or the database can't be reached): LocalNet uses BroadcastChannel,
// so every tab open on this computer is a player. ?mock=1 tests CloudNet with a fake database.
import { CONFIG } from './config.js';
import { connectCloud } from './cloud.js';

const HB_MS = 1000, TIMEOUT_MS = 4500;
const uid = () => Math.random().toString(36).slice(2, 10);

const EVENTS = ['roster', 'player', 'gone', 'chat', 'locks', 'lost-lock', 'ship'];
export function createNet() { return new AutoNet(); }

// Picks CloudNet when the database answers, LocalNet otherwise. The game talks to this one.
class AutoNet extends EventTarget {
  constructor() {
    super();
    this.impl = null;
    this.ready = connectCloud().then((db) => {
      this.impl = db ? new CloudNet(db) : new LocalNet();
      this.online = !!db;
      for (const t of EVENTS) this.impl.addEventListener(t, (e) => this.dispatchEvent(new CustomEvent(t, { detail: e.detail })));
      return this.impl;
    });
  }
  get id() { return this.impl?.id; }
  get me() { return this.impl?.me; }
  join(p) { this.ready.then((i) => i.join(p)); }
  leave() { this.impl?.leave(); }
  update(p) { this.impl?.update(p); }
  chat(t) { this.impl?.chat(t); }
  shipState(s) { this.impl?.shipState(s); }
  claim(o) { return this.impl ? this.impl.claim(o) : false; }
  release(o) { this.impl?.release(o); }
  lockOwner(o) { return this.impl ? this.impl.lockOwner(o) : null; }
}

// ---------- online ----------
// cosmo/players/<uid>  everyone aboard or waiting (removed by the server when the tab closes)
// cosmo/chat/<uid>     each player's last chat line {text, n}
// cosmo/locks/<obj>    who sits where {id, at}
// cosmo/ship           the ship's position, written by the pilot
class CloudNet extends EventTarget {
  constructor(db) {
    super();
    this.db = db; this.id = db.uid;
    this.peers = new Map(); this.locks = new Map(); this.pending = new Set(); this.me = null;
    this.chatSeen = null; this.chatN = 0; this.shipSeen = false;
    db.on('cosmo/players', (v) => this._players(v || {}));
    db.on('cosmo/chat', (v) => this._chat(v || {}));
    db.on('cosmo/locks', (v) => this._locks(v || {}));
    db.on('cosmo/ship', (v) => {
      if (v && (!this.shipSeen || v.by !== this.id)) this.emit('ship', v);
      this.shipSeen = true;
    });
    addEventListener('pagehide', () => this.leave());
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  _path(id = this.id) { return `cosmo/players/${id}`; }

  join(profile) {
    this.me = { id: this.id, profile, joinedAt: this.db.now(), room: null, x: 0, y: 0, tx: 0, ty: 0, dir: 'down', sit: null };
    this._write();
  }
  _write() {
    this.db.removeOnLeave(this._path()); this.db.removeOnLeave(`cosmo/chat/${this.id}`);
    this.db.set(this._path(), { ...this.me, joinedAt: this.db.STAMP });
  }
  leave() {
    if (!this.me) return;
    for (const [obj, l] of this.locks) if (l.id === this.id) this.release(obj);
    this.me = null;
    this.db.remove(this._path()); this.db.remove(`cosmo/chat/${this.id}`);
  }
  update(partial) {
    if (!this.me) return;
    Object.assign(this.me, partial);
    const { joinedAt, ...rest } = partial;
    this.db.update(this._path(), rest);
  }
  chat(text) { this.db.set(`cosmo/chat/${this.id}`, { text: String(text).slice(0, CONFIG.CHAT_MAX), n: ++this.chatN }); }
  shipState(s) { this.db.set('cosmo/ship', { ...s, by: this.id }); }

  _alive(id) { return id === this.id ? !!this.me : this.peers.has(id); }
  lockOwner(obj) { const l = this.locks.get(obj); return l && this._alive(l.id) ? l.id : null; }
  claim(obj) {
    const owner = this.lockOwner(obj);
    if (owner && owner !== this.id) return false;
    const path = `cosmo/locks/${obj}`;
    this.locks.set(obj, { id: this.id, at: Date.now() }); this.pending.add(obj); this.emit('locks', this.locks);
    this.db.transaction(path, (cur) => (cur && cur.id !== this.id && this._alive(cur.id) ? undefined : { id: this.id, at: Date.now() }))
      .then((r) => { this.pending.delete(obj); if (r.committed) this.db.removeOnLeave(path); else this._lost(obj); })
      .catch(() => { this.pending.delete(obj); this._lost(obj); });
    return true;
  }
  _lost(obj) { const l = this.locks.get(obj); if (l && l.id === this.id) this.locks.delete(obj); this.emit('locks', this.locks); this.emit('lost-lock', obj); }
  release(obj) {
    const l = this.locks.get(obj);
    if (l && l.id === this.id) { this.locks.delete(obj); this.pending.delete(obj); this.db.remove(`cosmo/locks/${obj}`); this.emit('locks', this.locks); }
  }

  _players(all) {
    const seen = new Set(), changed = [];
    for (const [id, p] of Object.entries(all)) {
      if (!p || !p.profile) continue;
      if (id === this.id) { if (this.me && typeof p.joinedAt === 'number') this.me.joinedAt = p.joinedAt; continue; }
      seen.add(id);
      const st = { ...p, id }, old = this.peers.get(id);
      if (!old || JSON.stringify(old) !== JSON.stringify(st)) { this.peers.set(id, st); changed.push(st); }
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) { this.peers.delete(id); this.emit('gone', id); }
    if (this.me && !all[this.id]) this._write();    // the server dropped us (connection blip): get back on
    this._roster();                                 // roster first: the game ignores players not on it
    for (const st of changed) this.emit('player', st);
  }
  _chat(all) {
    const first = !this.chatSeen; this.chatSeen = this.chatSeen || {};
    for (const [id, c] of Object.entries(all)) {
      if (!c || this.chatSeen[id] === c.n) continue;
      this.chatSeen[id] = c.n;
      if (!first && id !== this.id) this.emit('chat', { id, text: String(c.text).slice(0, CONFIG.CHAT_MAX) });
    }
  }
  _locks(all) {
    for (const [obj, l] of this.locks) if (l.id === this.id && all[obj] && all[obj].id !== this.id) { this.locks.delete(obj); this.emit('lost-lock', obj); }
    const mine = [...this.locks].filter(([o, l]) => l.id === this.id && !all[o] && this.pending.has(o));
    this.locks = new Map([...Object.entries(all), ...mine]);
    this.emit('locks', this.locks);
  }
  _roster() {
    const all = [...this.peers.values()];
    if (this.me) all.push(this.me);
    all.sort((a, b) => a.joinedAt - b.joinedAt || (a.id < b.id ? -1 : 1));
    const aboard = all.slice(0, CONFIG.MAX_PLAYERS), waiting = all.slice(CONFIG.MAX_PLAYERS);
    const myPlace = this.me ? waiting.findIndex((p) => p.id === this.id) + 1 : 0;
    this.emit('roster', { aboard, waiting, myPlace, meId: this.id });
  }
}

// ---------- offline (tabs on this computer) ----------

class LocalNet extends EventTarget {
  constructor() {
    super();
    this.id = uid();
    this.peers = new Map();       // id -> {state, last}
    this.locks = new Map();       // objId -> {id, at}
    this.me = null;
    this.ch = new BroadcastChannel('cosmobile-v1');
    this.ch.onmessage = (e) => this._onMsg(e.data);
    this._lastRosterKey = '';
    addEventListener('pagehide', () => this.leave());
  }

  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  _send(msg) { try { this.ch.postMessage(msg); } catch (e) { /* closed */ } }

  join(profile) {
    this.me = { id: this.id, profile, joinedAt: Date.now(), room: null, x: 0, y: 0, tx: 0, ty: 0, dir: 'down', sit: null };
    clearInterval(this._hb);
    this._hb = setInterval(() => this._tick(), HB_MS);
    this._tick();
    this._send({ t: 'hello', from: this.id });
  }

  leave() {
    if (!this.me) return;
    for (const [obj, l] of this.locks) if (l.id === this.id) this.locks.delete(obj);
    this._send({ t: 'bye', id: this.id });
    clearInterval(this._hb);
    this.me = null;
  }

  update(partial) {
    if (!this.me) return;
    Object.assign(this.me, partial);
    this._send({ t: 'state', p: this.me });
  }

  chat(text) { this._send({ t: 'chat', id: this.id, text }); }
  shipState(s) { this._send({ t: 'ship', id: this.id, s }); }

  claim(obj) {
    const l = this.locks.get(obj);
    if (l && l.id !== this.id && this.peers.has(l.id)) return false;
    const at = Date.now();
    this.locks.set(obj, { id: this.id, at });
    this._send({ t: 'lock', id: this.id, obj, at });
    this.emit('locks', this.locks);
    return true;
  }

  release(obj) {
    const l = this.locks.get(obj);
    if (l && l.id === this.id) {
      this.locks.delete(obj);
      this._send({ t: 'unlock', id: this.id, obj });
      this.emit('locks', this.locks);
    }
  }

  lockOwner(obj) { const l = this.locks.get(obj); return l ? l.id : null; }

  _myLocks() { return [...this.locks].filter(([, l]) => l.id === this.id).map(([o, l]) => [o, l.at]); }

  _tick() {
    if (this.me) this._send({ t: 'hb', p: this.me, locks: this._myLocks() });
    const now = Date.now();
    for (const [id, p] of this.peers) {
      if (now - p.last > TIMEOUT_MS) this._drop(id);
    }
    this._roster();
  }

  _drop(id) {
    this.peers.delete(id);
    let changed = false;
    for (const [obj, l] of this.locks) if (l.id === id) { this.locks.delete(obj); changed = true; }
    if (changed) this.emit('locks', this.locks);
    this.emit('gone', id);
    this._roster();
  }

  _onMsg(m) {
    if (!m || m.id === this.id || m.from === this.id) return;
    switch (m.t) {
      case 'hello':
        if (this.me) this._send({ t: 'hb', p: this.me, locks: this._myLocks() });
        break;
      case 'hb':
      case 'state': {
        const p = m.p; if (!p || p.id === this.id) return;
        const isNew = !this.peers.has(p.id);
        this.peers.set(p.id, { state: p, last: Date.now() });
        if (m.locks) this._syncLocks(p.id, m.locks);
        this.emit('player', p);
        if (isNew) this._roster();
        break;
      }
      case 'chat': this.emit('chat', { id: m.id, text: String(m.text).slice(0, CONFIG.CHAT_MAX) }); break;
      case 'lock': this._remoteLock(m.obj, m.id, m.at); break;
      case 'unlock': {
        const l = this.locks.get(m.obj);
        if (l && l.id === m.id) { this.locks.delete(m.obj); this.emit('locks', this.locks); }
        break;
      }
      case 'ship': this.emit('ship', m.s); break;
      case 'bye': this._drop(m.id); break;
    }
  }

  _remoteLock(obj, id, at) {
    const cur = this.locks.get(obj);
    if (cur && cur.id === this.id) {
      // conflict: earliest claim wins (tie -> smaller id)
      if (cur.at < at || (cur.at === at && this.id < id)) return;
      this.locks.set(obj, { id, at });
      this.emit('lost-lock', obj);
    } else {
      this.locks.set(obj, { id, at });
    }
    this.emit('locks', this.locks);
  }

  _syncLocks(peerId, list) {
    const held = new Map(list);
    let changed = false;
    for (const [obj, l] of this.locks) if (l.id === peerId && !held.has(obj)) { this.locks.delete(obj); changed = true; }
    for (const [obj, at] of held) {
      const cur = this.locks.get(obj);
      if (!cur) { this.locks.set(obj, { id: peerId, at }); changed = true; }
      else if (cur.id !== peerId && cur.id !== this.id && at < cur.at) { this.locks.set(obj, { id: peerId, at }); changed = true; }
    }
    if (changed) this.emit('locks', this.locks);
  }

  _roster() {
    const all = [...this.peers.values()].map((p) => p.state);
    if (this.me) all.push(this.me);
    all.sort((a, b) => a.joinedAt - b.joinedAt || (a.id < b.id ? -1 : 1));
    const aboard = all.slice(0, CONFIG.MAX_PLAYERS);
    const waiting = all.slice(CONFIG.MAX_PLAYERS);
    const myPlace = this.me ? waiting.findIndex((p) => p.id === this.id) + 1 : 0; // 0 = aboard
    const key = aboard.map((p) => p.id + p.profile.name).join() + '|' + waiting.map((p) => p.id).join();
    if (key !== this._lastRosterKey) {
      this._lastRosterKey = key;
    }
    this.emit('roster', { aboard, waiting, myPlace, meId: this.id });
  }
}
