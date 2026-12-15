// 3MC:KOS online rooms, through the site's free Firebase database (the same one Veney and Club Cosmos use).
// Everyone talks to Google's servers instead of straight to each other, so it works on mobile data and strict Wi-Fi too.
// The free plan has no card on file: if it's ever used up, it stops until next month instead of charging.
//
// The GM's board is the real one. In the database, under kos/rooms/<CODE>:
//   gm        the GM browser's hidden ID (anonymous sign-in): only that browser can change the board
//   board     {grid, showGrid, strokes: {id: line}, tokens: {id: token}, order: [token ids]}
//   gmHere    {on, at}: false when the GM's tab closes or loses its connection
//   players   {playerId: {on, at}}: who's in the room (removed when their tab closes)
//   inbox     players' changes waiting for the GM, who checks them, applies them to the board and deletes them
//   closed    true once the GM closes the room
// Only the pieces that change are sent, so the free plan's monthly allowance goes a long way.
"use strict";
window.KosRoom = (() => {
  const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L: easy to read out loud
  const MAX_PLAYERS = 10;
  const RETRY = 3000, RECONCILE = 2500;
  const CLOUD = new URL("cloud.js", document.currentScript.src).href;
  const roomPath = code => "kos/rooms/" + code;

  const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => LETTERS[b % LETTERS.length]).join("");
  const cleanCode = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
  let cloud = null;
  const getCloud = () => (cloud ||= import(CLOUD).then(m => m.connectCloud()).catch(() => null)).then(db => { if (!db) cloud = null; return db; });

  // ---------------------------------------------------------------- board <-> database
  let seq = 0;
  const lineKey = () => Date.now() * 1000 + (seq++ % 1000); // keeps lines in the order they were drawn
  function toBoard(state) {
    return {
      grid: state.grid, showGrid: state.showGrid,
      strokes: Object.fromEntries(state.strokes.map((s, i) => [s.id, {...s, k: s.k ?? i}])),
      tokens: Object.fromEntries(state.tokens.map(t => [t.id, t])),
      order: state.tokens.map(t => t.id),
    };
  }
  function fromBoard(b) {
    b = b || {};
    const tokens = b.tokens || {};
    const order = Array.isArray(b.order) ? b.order.filter(id => tokens[id]) : [];
    for (const id of Object.keys(tokens)) if (!order.includes(id)) order.push(id);
    return {
      v: 1, grid: b.grid === "hex" ? "hex" : "square", showGrid: b.showGrid !== false,
      strokes: Object.entries(b.strokes || {}).map(([id, s]) => ({...s, id, points: Array.isArray(s.points) ? s.points : Object.values(s.points || {})}))
        .sort((x, y) => (x.k ?? 0) - (y.k ?? 0)),
      tokens: order.map(id => ({...tokens[id], id})),
    };
  }
  // What changed between two boards, in the map's patch format.
  function diff(a, b) {
    const p = {};
    const aS = new Set(a.strokes.map(s => s.id)), bS = new Set(b.strokes.map(s => s.id));
    const add = b.strokes.filter(s => !aS.has(s.id)), del = [...aS].filter(id => !bS.has(id));
    const aT = new Map(a.tokens.map(t => [t.id, JSON.stringify(t)]));
    const tok = b.tokens.filter(t => aT.get(t.id) !== JSON.stringify(t));
    const bT = new Set(b.tokens.map(t => t.id)), tokDel = [...aT.keys()].filter(id => !bT.has(id));
    if (add.length) p.add = add;
    if (del.length) p.del = del;
    if (tok.length) p.tok = tok;
    if (tokDel.length) p.tokDel = tokDel;
    if (a.tokens.map(t => t.id).join() !== b.tokens.map(t => t.id).join()) p.order = b.tokens.map(t => t.id);
    if (a.grid !== b.grid) p.grid = b.grid;
    if (a.showGrid !== b.showGrid) p.showGrid = b.showGrid;
    return Object.keys(p).length ? p : null;
  }
  // A patch as a database update: only the lines and tokens that changed.
  function patchToUpdate(p, state) {
    const u = {};
    for (const s of p.add || []) u["strokes/" + s.id] = {...s, k: lineKey()};
    for (const id of p.del || []) u["strokes/" + id] = null;
    for (const t of p.tok || []) u["tokens/" + t.id] = t;
    for (const id of p.tokDel || []) u["tokens/" + id] = null;
    if (p.order || p.tok || p.tokDel) u.order = state.tokens.map(t => t.id);
    if (p.grid) u.grid = p.grid;
    if (p.showGrid !== undefined) u.showGrid = p.showGrid;
    return u;
  }

  // Only what a player is allowed to do gets through: their own dark gray lines, and moving tokens that aren't locked.
  function filterPlayerPatch(p, pid, state) {
    const {PLAYER_COLOR, WIDTHS} = window.KosBattlemap;
    const out = {};
    let refused = false;
    if (Array.isArray(p.add)) {
      out.add = p.add.filter(s => s && typeof s.id === "string" && /^[a-z0-9]{1,20}$/i.test(s.id) && Array.isArray(s.points) && s.points.length >= 2 && s.points.length <= 40000)
        .map(s => ({id: s.id, by: pid, color: PLAYER_COLOR, width: WIDTHS.includes(s.width) ? s.width : WIDTHS[1], points: s.points.map(Number).filter(Number.isFinite)}));
    }
    if (Array.isArray(p.del)) {
      const mine = new Set(state.strokes.filter(s => s.by === pid).map(s => s.id));
      out.del = p.del.filter(id => mine.has(id));
      if (out.del.length !== p.del.length) refused = true;
    }
    if (Array.isArray(p.tok)) {
      out.tok = [];
      for (const t of p.tok) {
        const cur = t && state.tokens.find(o => o.id === t.id);
        if (!cur || cur.locked || !Number.isFinite(t.x) || !Number.isFinite(t.y)) { refused = true; continue; }
        out.tok.push({...cur, x: t.x, y: t.y});
      }
    }
    for (const k of Object.keys(out)) if (!out[k].length) delete out[k];
    return {patch: Object.keys(out).length ? out : null, refused};
  }

  // ---------------------------------------------------------------- GM side
  // host({map, code, onStatus}) -> {code, broadcast(patch), resync(), players, close()}
  // onStatus({state: "starting" | "open" | "reopening" | "error", code, players, message})
  function host({map, code, onStatus = () => {}}) {
    code = cleanCode(code) || newCode();
    let db = null, closed = false, online = false, players = 0, retryTimer = null;
    const unsub = [], done = new Set();
    const path = () => roomPath(code);
    const report = (state, message = "") => onStatus({state, code, players, message});

    async function start(tries = 0) {
      if (closed) return;
      db = await getCloud();
      if (closed) return;
      if (!db) { report("reopening", "Can't reach the room service. Retrying…"); retryTimer = setTimeout(start, RETRY * 2); return; }
      // Claim the code. After a reload this same browser gets it back; a code someone else holds gets swapped for a new one.
      const claim = await db.transaction(path() + "/gm", cur => (cur == null || cur === db.uid ? db.uid : undefined)).catch(() => ({committed: false}));
      if (closed) return;
      if (!claim.committed) {
        if (tries > 5) { report("error", "Couldn't open a room. Check your internet and try again."); return; }
        code = newCode();
        return start(tries + 1);
      }
      await db.update(path(), {board: toBoard(map.state), closed: null, at: db.STAMP});
      unsub.push(db.connected(on => {
        online = on;
        if (closed) return;
        if (on) { // (again) say we're here, and that we're gone if the tab closes or the link drops
          db.onLeaveSet(path() + "/gmHere", {on: false, at: db.STAMP});
          db.set(path() + "/gmHere", {on: true, at: db.STAMP});
          report("open");
        } else report("reopening", "Connection lost. Reconnecting…");
      }));
      unsub.push(db.on(path() + "/players", v => { players = Object.keys(v || {}).length; if (online) report("open"); }));
      unsub.push(db.on(path() + "/inbox", v => {
        if (!v || closed) return;
        const keys = Object.keys(v).filter(k => !done.has(k)).sort();
        if (!keys.length) return;
        const clear = {};
        for (const k of keys) {
          done.add(k); clear[k] = null;
          const msg = v[k];
          if (!msg || typeof msg.id !== "string" || !msg.p) continue;
          const {patch} = filterPlayerPatch(msg.p, msg.id.slice(0, 24), map.state);
          if (patch) { map.applyPatch(patch); broadcast(patch); }
        }
        db.update(path() + "/inbox", clear);
      }));
    }

    function broadcast(patch) {
      if (!db || closed || !patch) return;
      const u = patchToUpdate(patch, map.state);
      if (Object.keys(u).length) db.update(path() + "/board", u);
    }
    function resync() { if (db && !closed) db.set(path() + "/board", toBoard(map.state)); }

    report("starting", "Opening…");
    start();
    return {
      get code() { return code; },
      broadcast,
      resync,
      get players() { return players; },
      close() {
        closed = true;
        clearTimeout(retryTimer);
        unsub.forEach(f => { try { f(); } catch {} });
        if (!db) return;
        const p = path();
        db.keepOnLeave(p + "/gmHere");
        db.set(p + "/closed", true);
        setTimeout(() => db.remove(p), 4000); // give players a moment to see "closed", then clean up
      },
    };
  }

  // ---------------------------------------------------------------- player side
  // join({map, code, me, onStatus}) -> {code, send(patch), connected, leave()}
  // onStatus({state: "connecting" | "connected" | "waiting" | "full" | "closed" | "error", code, message})
  function join({map, code, me, onStatus = () => {}}) {
    code = cleanCode(code);
    const path = roomPath(code);
    let db = null, left = false, joined = false, connected = false, online = false, gmHere = false;
    let board = null, retryTimer = null, reconcileTimer = null;
    const unsub = [];
    const report = (state, message = "") => onStatus({state, code, message});
    let toldWaiting = false;
    function update() {
      if (left || !joined) return;
      const ok = online && gmHere && board;
      // The room exists but its GM isn't connected (tab closed, phone asleep): say so instead of "Looking for…".
      if (!ok && !connected && board && online && !gmHere && !toldWaiting) { toldWaiting = true; report("connecting", `Room ${code} found, but the GM isn't connected right now. Waiting for them…`); }
      if (ok && !connected) { connected = true; report("connected"); }
      else if (!ok && connected) {
        connected = false;
        report("waiting", online ? "The GM disconnected. Waiting for them to come back…" : "Your connection dropped. Reconnecting…");
      }
    }

    async function start() {
      if (left) return;
      db = await getCloud();
      if (left) return;
      if (!db) { report("connecting", "Can't reach the room service. Retrying…"); retryTimer = setTimeout(start, RETRY); return; }
      const room = await db.get(path).catch(() => null);
      if (left) return;
      if (!room || !room.gm || room.closed) { report("connecting", `Looking for room ${code}…`); retryTimer = setTimeout(start, RETRY); return; }
      const others = Object.keys(room.players || {}).filter(id => id !== me).length;
      if (others >= MAX_PLAYERS) { left = true; report("full", `Room ${code} is full (${MAX_PLAYERS} players).`); return; }
      joined = true;
      unsub.push(db.connected(on => {
        online = on;
        if (on && !left) { db.removeOnLeave(path + "/players/" + me); db.set(path + "/players/" + me, {on: true, at: db.STAMP}); }
        update();
      }));
      unsub.push(db.on(path + "/gmHere", v => { gmHere = !!(v && v.on); update(); }));
      unsub.push(db.on(path + "/closed", v => { if (v && !left) { leave(); report("closed", "The GM closed the room."); } }));
      unsub.push(db.on(path + "/board", v => {
        if (left || !v) return;
        const next = fromBoard(v);
        if (!board) map.setState(next);
        else { const p = diff(board, next); if (p) map.applyPatch(p); }
        board = next;
        update();
      }));
    }
    // If the GM refused one of our changes (say, a token was locked meanwhile), put our board back the way the GM has it.
    function reconcile() { if (board && connected) { const p = diff(map.state, board); if (p) map.applyPatch(p); } }
    function leave() {
      left = true;
      clearTimeout(retryTimer); clearTimeout(reconcileTimer);
      unsub.forEach(f => { try { f(); } catch {} });
      if (db && joined) db.remove(path + "/players/" + me);
    }

    report("connecting", `Looking for room ${code}…`);
    start();
    return {
      code,
      send(patch) {
        if (!connected || !db) return;
        db.push(path + "/inbox", {id: me, p: patch, at: db.STAMP});
        clearTimeout(reconcileTimer);
        reconcileTimer = setTimeout(reconcile, RECONCILE);
      },
      get connected() { return connected; },
      leave,
    };
  }

  return {host, join, newCode, cleanCode, MAX_PLAYERS, _test: {toBoard, fromBoard, diff, patchToUpdate}};
})();
