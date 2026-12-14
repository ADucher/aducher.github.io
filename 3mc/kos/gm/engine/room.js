// 3MC:KOS online rooms. The GM's browser hosts the room; players' browsers connect straight to it (WebRTC, through PeerJS).
// No server of our own: PeerJS's free public broker only introduces the browsers to each other.
// The GM's board is the real one. Players send their changes to the GM, who checks them and passes them on to everyone.
"use strict";
window.KosRoom = (() => {
  const PREFIX = "kos3mc-";                       // room code ABCDE = PeerJS id "kos3mc-ABCDE"
  const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L: easy to read out loud
  const MAX_PLAYERS = 10;
  const PING = 2000, PLAYER_TIMEOUT = 10000, HOST_TIMEOUT = 7000, RETRY = 3000;

  const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => LETTERS[b % LETTERS.length]).join("");
  const cleanCode = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);

  // Testing only: ?peerhost=localhost:9000 (or localStorage "kos-peer-server") uses a local PeerServer instead of the public one.
  function peerOptions() {
    const custom = new URLSearchParams(location.search).get("peerhost") || localStorage.getItem("kos-peer-server");
    if (!custom) return {debug: 0};
    const [host, port] = custom.split(":");
    return {host, port: +port || 9000, path: "/", secure: false, debug: 0, config: {iceServers: []}};
  }
  const send = (conn, msg) => { try { if (conn.open) conn.send(msg); } catch {} };

  // Only what a player is allowed to do gets through: their own dark gray lines, and moving tokens that aren't locked.
  function filterPlayerPatch(p, pid, state) {
    const {PLAYER_COLOR, WIDTHS} = window.KosBattlemap;
    const out = {};
    let refused = false;
    if (Array.isArray(p.add)) {
      out.add = p.add.filter(s => s && typeof s.id === "string" && Array.isArray(s.points) && s.points.length >= 2 && s.points.length <= 40000)
        .map(s => ({id: s.id.slice(0, 20), by: pid, color: PLAYER_COLOR, width: WIDTHS.includes(s.width) ? s.width : WIDTHS[1],
          points: s.points.map(Number).filter(Number.isFinite)}));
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
    if (p.tokDel || p.grid !== undefined || p.showGrid !== undefined) refused = true;
    for (const k of Object.keys(out)) if (!out[k].length) delete out[k];
    return {patch: Object.keys(out).length ? out : null, refused};
  }

  // ---------------------------------------------------------------- GM side
  // host({map, code, onStatus}) -> {code, broadcast(patch), resync(), close()}
  // onStatus({state: "starting" | "open" | "reopening" | "error", code, players, message})
  function host({map, code, onStatus = () => {}}) {
    code = cleanCode(code) || newCode();
    const players = new Map(); // conn -> {id, last}
    let peer = null, closed = false, tries = 0, retryTimer = null, isOpen = false;
    const count = () => [...players.values()].filter(p => p.id).length;
    const report = (state, message = "") => onStatus({state, code, players: count(), message});

    function start() {
      if (closed) return;
      peer = new Peer(PREFIX + code, peerOptions());
      peer.on("open", () => { tries = 0; isOpen = true; report("open"); });
      peer.on("connection", accept);
      peer.on("disconnected", () => { if (!closed) setTimeout(() => { if (!closed && peer.disconnected && !peer.destroyed) peer.reconnect(); }, 2000); });
      peer.on("error", err => {
        if (closed) return;
        if (err.type === "unavailable-id") {
          // After a reload the broker can hold on to the old connection for a little while: keep trying the same code.
          isOpen = false;
          peer.destroy();
          if (++tries > 40) { report("error", `Room ${code} is still in use. Close the room and start a new one.`); return; }
          report("reopening", `Reopening room ${code}…`);
          retryTimer = setTimeout(start, RETRY);
        } else if (["network", "server-error", "socket-error", "socket-closed", "browser-incompatible"].includes(err.type)) {
          if (err.type === "browser-incompatible") { report("error", "This browser can't host online rooms."); return; }
          isOpen = false;
          report("reopening", "Lost the connection to the room service. Retrying…");
          peer.destroy();
          retryTimer = setTimeout(start, RETRY * 2);
        }
      });
    }

    function accept(conn) {
      players.set(conn, {id: null, last: Date.now()});
      conn.on("data", msg => {
        const pl = players.get(conn);
        if (!pl || !msg || typeof msg !== "object") return;
        pl.last = Date.now();
        if (msg.t === "hi") {
          if (!pl.id && count() >= MAX_PLAYERS) { send(conn, {t: "full"}); setTimeout(() => conn.close(), 800); players.delete(conn); report("open"); return; }
          const id = String(msg.id || "").slice(0, 24) || Math.random().toString(36).slice(2, 10);
          // The same player reconnecting replaces their old connection.
          for (const [c, other] of players) if (c !== conn && other.id === id) { players.delete(c); try { c.close(); } catch {} }
          pl.id = id;
          send(conn, {t: "hello", code, state: map.state});
          report("open");
        } else if (msg.t === "patch" && pl.id && msg.p) {
          const {patch, refused} = filterPlayerPatch(msg.p, pl.id, map.state);
          if (patch) { map.applyPatch(patch); broadcast(patch); }
          if (refused) send(conn, {t: "state", state: map.state}); // put their board back in step with the GM's
        }
      });
      const drop = () => { if (players.delete(conn)) report(isOpen ? "open" : "reopening"); };
      conn.on("close", drop);
      conn.on("error", drop);
    }

    function broadcast(patch) { for (const [conn, pl] of players) if (pl.id) send(conn, {t: "patch", p: patch}); }
    function resync() { for (const [conn, pl] of players) if (pl.id) send(conn, {t: "state", state: map.state}); }

    const heartbeat = setInterval(() => {
      const now = Date.now();
      for (const [conn, pl] of players) {
        if (now - pl.last > PLAYER_TIMEOUT) { players.delete(conn); try { conn.close(); } catch {} report("open"); continue; }
        send(conn, {t: "ping"});
      }
    }, PING);

    report("starting", `Opening room ${code}…`);
    start();
    return {
      code,
      broadcast,
      resync,
      get players() { return count(); },
      close() {
        closed = true;
        clearInterval(heartbeat); clearTimeout(retryTimer);
        for (const conn of players.keys()) send(conn, {t: "bye"});
        setTimeout(() => { try { peer?.destroy(); } catch {} }, 300);
      },
    };
  }

  // ---------------------------------------------------------------- player side
  // join({map, code, me, onStatus}) -> {code, send(patch), leave()}
  // onStatus({state: "connecting" | "connected" | "waiting" | "full" | "closed" | "error", code, message})
  function join({map, code, me, onStatus = () => {}}) {
    code = cleanCode(code);
    let peer = null, conn = null, left = false, connected = false, everConnected = false, last = 0, retryTimer = null;
    const report = (state, message = "") => onStatus({state, code, message});

    function waiting() {
      connected = false;
      if (left) return;
      report(everConnected ? "waiting" : "connecting", everConnected ? "The GM disconnected. Waiting for them to come back…" : `Looking for room ${code}…`);
      clearTimeout(retryTimer);
      retryTimer = setTimeout(connect, RETRY);
    }
    function connect() {
      if (left) return;
      if (!peer || peer.destroyed) return startPeer();
      if (peer.disconnected) { peer.reconnect(); retryTimer = setTimeout(connect, RETRY); return; }
      try { conn?.close(); } catch {}
      const c = conn = peer.connect(PREFIX + code, {reliable: true});
      c.on("open", () => { if (c === conn) { last = Date.now(); send(c, {t: "hi", id: me}); } });
      c.on("data", msg => {
        if (c !== conn || !msg || typeof msg !== "object") return;
        last = Date.now();
        if (msg.t === "hello" || msg.t === "state") {
          map.setState(msg.state);
          if (!connected) { connected = everConnected = true; report("connected"); }
        } else if (msg.t === "patch") map.applyPatch(msg.p);
        else if (msg.t === "full") { left = true; report("full", `Room ${code} is full (${MAX_PLAYERS} players).`); cleanup(); }
        else if (msg.t === "bye") { left = true; report("closed", "The GM closed the room."); cleanup(); }
      });
      c.on("close", () => { if (c === conn) waiting(); });
      c.on("error", () => { if (c === conn) waiting(); });
    }
    function startPeer() {
      peer = new Peer(peerOptions());
      peer.on("open", connect);
      peer.on("disconnected", () => { if (!left && !peer.destroyed) setTimeout(() => { if (!left && peer.disconnected && !peer.destroyed) peer.reconnect(); }, 2000); });
      peer.on("error", err => {
        if (left) return;
        if (err.type === "peer-unavailable") waiting(); // no GM with that code right now
        else if (err.type === "browser-incompatible") { left = true; report("error", "This browser can't join online rooms."); }
        else if (["network", "server-error", "socket-error", "socket-closed"].includes(err.type)) {
          try { peer.destroy(); } catch {}
          peer = null;
          waiting();
        }
      });
    }
    // If the GM goes quiet (tab closed, computer asleep), notice it within a few seconds.
    // We also say "still here" every 2 seconds, or the GM would hang up on players who are only watching.
    let lastPing = 0;
    const watchdog = setInterval(() => {
      if (connected && Date.now() - last > HOST_TIMEOUT) { try { conn?.close(); } catch {} conn = null; waiting(); return; }
      if (connected && conn && Date.now() - lastPing >= PING) { lastPing = Date.now(); send(conn, {t: "ping"}); }
    }, 1000);
    function cleanup() {
      clearInterval(watchdog); clearTimeout(retryTimer);
      setTimeout(() => { try { conn?.close(); } catch {} try { peer?.destroy(); } catch {} }, 200);
    }

    report("connecting", `Looking for room ${code}…`);
    startPeer();
    return {
      code,
      send(patch) { if (connected && conn) send(conn, {t: "patch", p: patch}); },
      get connected() { return connected; },
      leave() { left = true; cleanup(); },
    };
  }

  return {host, join, newCode, cleanCode, MAX_PLAYERS};
})();
