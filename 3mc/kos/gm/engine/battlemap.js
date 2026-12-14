// 3MC:KOS battlemap: the GM's board (pen, eraser, grid, tokens, autosave) and the players' board (Online Play).
// Online rooms (room.js) keep boards in step with small "patches": every change is sent as the lines and tokens that changed.
// Board: 100 x 100 squares (or hexes), pan by dragging with Move or the middle mouse button, zoom with the wheel.
// Everything is saved in this browser under "kos-battlemap" (and in the GM Engine file).
"use strict";
window.KosBattlemap = (() => {
  const BASE = new URL("../../", document.currentScript.src).pathname; // the /3mc/kos/ folder
  const CELL = 48, SIZE = 100, KEY = "kos-battlemap", VIEW_KEY = "kos-battlemap-view";
  const COLORS = ["#f2f2f2", "#ff3b3b", "#ff8a1e", "#ffd23f", "#2ecc71", "#3da5ff", "#9b5cff", "#ff5fa2"];
  const PLAYER_COLOR = "#7d7d7d";
  const WIDTHS = [3, 7, 14];
  const PLAYER_TOKENS = ["pilot", "gunner", "brawler", "medic", "mechanic", "hacker", "navigator", "smuggler", "oathbound", "scout"];
  const HEX_R = CELL / Math.sqrt(3);
  const uid = () => Math.random().toString(36).slice(2, 10);
  const title = s => s.charAt(0).toUpperCase() + s.slice(1);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  const blank = () => ({v: 1, grid: "square", showGrid: true, strokes: [], tokens: []});
  const boardSize = grid => grid === "hex"
    ? {w: (SIZE - 1) * 1.5 * HEX_R + 2 * HEX_R, h: SIZE * CELL + CELL / 2}
    : {w: SIZE * CELL, h: SIZE * CELL};

  const images = new Map();
  function image(src, redraw) {
    if (!src) return null;
    let entry = images.get(src);
    if (!entry) {
      const img = new Image();
      entry = {img, ok: false, waiting: new Set()};
      img.onload = () => { entry.ok = true; entry.waiting.forEach(fn => fn()); entry.waiting.clear(); };
      img.src = src;
      images.set(src, entry);
    }
    if (!entry.ok && redraw) entry.waiting.add(redraw);
    return entry.ok ? entry.img : null;
  }

  function create(root, options = {}) {
    const role = options.role || "dm";
    const me = options.me || "dm";
    const isDM = role === "dm";
    // A player's board is kept apart from the GM's board, even in the same browser.
    const STORE = options.storageKey || (isDM ? KEY : KEY + "-player");
    const VIEW_STORE = options.viewKey || (isDM ? VIEW_KEY : VIEW_KEY + "-player");
    let state = load() || blank();
    let view = loadView();
    let tool = "move", color = isDM ? COLORS[0] : PLAYER_COLOR, width = 1, selected = null;
    const myStrokes = [];

    root.classList.add("bm");
    if (!isDM) root.classList.add("bm-player");
    root.innerHTML = `
      <div class="bm-bar" role="toolbar" aria-label="Battlemap tools">
        <span class="bm-group" data-group="tool">
          <button type="button" data-tool="move" title="Move tokens and the view (V)">Move</button>
          <button type="button" data-tool="pen" title="Draw (P)">Pen</button>
          <button type="button" data-tool="eraser" title="Erase lines (E)">Eraser</button>
        </span>
        <span class="bm-group bm-colors" aria-label="Pen color">${(isDM ? COLORS : [PLAYER_COLOR]).map(c =>
          `<button type="button" class="bm-swatch" data-color="${c}" style="--c:${c}" aria-label="Color ${c}"></button>`).join("")}</span>
        <span class="bm-group" aria-label="Line thickness">${WIDTHS.map((w, i) =>
          `<button type="button" data-width="${i}" title="${["Thin", "Medium", "Thick"][i]}"><i style="height:${Math.max(2, w / 2)}px"></i></button>`).join("")}</span>
        <span class="bm-group">
          <button type="button" data-zoom="-1" aria-label="Zoom out">−</button>
          <button type="button" data-zoom="0" title="Show the whole board">Fit</button>
          <button type="button" data-zoom="1" aria-label="Zoom in">+</button>
        </span>
        <span class="bm-grow"></span>
        <span class="bm-status" data-status></span>
      </div>
      <div class="bm-main">
        <div class="bm-stage"><canvas aria-label="Battlemap"></canvas><div class="bm-hint" data-hint>Click the map to zoom with the wheel</div><div class="bm-pause" data-pause hidden></div></div>
        <aside class="bm-side">
          <div class="bm-panel" data-selected hidden></div>
          ${isDM ? `<div class="bm-panel">
            <div class="bm-tabs"><button type="button" data-tab="players" aria-pressed="true">Players</button><button type="button" data-tab="factions" aria-pressed="false">Factions</button></div>
            <div data-pane="players" class="bm-tokens">${PLAYER_TOKENS.map(n =>
              `<button type="button" class="bm-tok" data-add-player="${n}" title="${title(n)}"><img src="${BASE}tokens/players/${n}.png" alt=""><span>${title(n)}</span></button>`).join("")}</div>
            <div data-pane="factions" hidden><input type="search" class="bm-search" placeholder="Search factions" aria-label="Search factions"><div class="bm-tokens" data-factions><div class="bm-dim">Loading…</div></div></div>
          </div>
          <div class="bm-panel">
            <div class="bm-label">Board</div>
            <div class="bm-row"><button type="button" data-grid="square">Square</button><button type="button" data-grid="hex">Hex</button><button type="button" data-showgrid>Grid on</button></div>
            <div class="bm-row"><button type="button" data-clear-players class="bm-danger" title="Remove every line the players drew; your lines and the tokens stay">Erase player lines</button><button type="button" data-clear class="bm-danger">Clear all</button></div>
            <div class="bm-dim bm-help">Wheel: zoom · Middle mouse or Move: pan · Ctrl+Z: undo your last line · Delete: remove the selected token</div>
          </div>` : ""}
        </aside>
      </div>`;
    const $ = sel => root.querySelector(sel);
    const canvas = $("canvas"), ctx = canvas.getContext("2d");
    const stage = $(".bm-stage");

    // ---------- saving
    function load() {
      try { const s = JSON.parse(localStorage.getItem(STORE)); return s && Array.isArray(s.strokes) && Array.isArray(s.tokens) ? s : null; } catch { return null; }
    }
    function loadView() {
      try { const v = JSON.parse(localStorage.getItem(VIEW_STORE)); if (v && [v.x, v.y, v.z].every(Number.isFinite)) return v; } catch {}
      return null;
    }
    let saveTimer, viewTimer;
    let persist = true;
    function save() {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        if (persist) { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { status("Storage full: the board can't be saved"); } }
        options.onChange?.();
      }, 250);
    }
    function changed() {
      draw();
      emit();
      save();
    }

    // ---------- sync (online rooms)
    // A snapshot of what the other side already has; a patch is the difference since then.
    const snap = () => ({strokes: new Set(state.strokes.map(s => s.id)), tokens: new Map(state.tokens.map(t => [t.id, JSON.stringify(t)])),
      order: state.tokens.map(t => t.id).join(","), grid: state.grid, showGrid: state.showGrid});
    let synced = snap();
    function takePatch() {
      const now = snap(), p = {};
      const add = state.strokes.filter(s => !synced.strokes.has(s.id));
      const del = [...synced.strokes].filter(id => !now.strokes.has(id));
      const tok = state.tokens.filter(t => synced.tokens.get(t.id) !== now.tokens.get(t.id));
      const tokDel = [...synced.tokens.keys()].filter(id => !now.tokens.has(id));
      if (add.length) p.add = add;
      if (del.length) p.del = del;
      if (tok.length) p.tok = tok;
      if (tokDel.length) p.tokDel = tokDel;
      if (now.order !== synced.order) p.order = state.tokens.map(t => t.id);
      if (now.grid !== synced.grid) p.grid = now.grid;
      if (now.showGrid !== synced.showGrid) p.showGrid = now.showGrid;
      synced = now;
      return Object.keys(p).length ? JSON.parse(JSON.stringify(p)) : null;
    }
    let emitTimer = null;
    function emit() {
      clearTimeout(emitTimer); emitTimer = null;
      if (!options.onPatch) { synced = snap(); return; }
      const p = takePatch();
      if (p) options.onPatch(p);
    }
    // While a token is dragged, send its position a few times a second instead of on every mouse move.
    function emitSoon() { if (options.onPatch && !emitTimer) emitTimer = setTimeout(emit, 60); }
    function applyPatch(p) {
      if (!p || typeof p !== "object") return;
      emit(); // send our own unsent changes first, so they aren't mistaken for the other side's
      if (Array.isArray(p.del)) { const d = new Set(p.del); state.strokes = state.strokes.filter(s => !d.has(s.id)); }
      if (Array.isArray(p.add)) {
        const have = new Set(state.strokes.map(s => s.id));
        for (const s of p.add) if (s && s.id && Array.isArray(s.points) && !have.has(s.id)) { state.strokes.push(s); have.add(s.id); }
      }
      if (Array.isArray(p.tokDel)) {
        const d = new Set(p.tokDel);
        state.tokens = state.tokens.filter(t => !d.has(t.id));
        if (d.has(selected)) select(null);
        if (dragging && d.has(dragging.t.id)) dragging = null;
      }
      let lockChanged = false;
      if (Array.isArray(p.tok)) for (const t of p.tok) {
        if (!t || !t.id) continue;
        const cur = state.tokens.find(o => o.id === t.id);
        if (!cur) { state.tokens.push(t); continue; }
        if (dragging && dragging.t === cur && !t.locked) continue; // we're holding it: our position wins
        if (cur.locked !== t.locked) lockChanged = true;
        for (const k of Object.keys(cur)) if (!(k in t)) delete cur[k];
        Object.assign(cur, t);
        if (dragging && dragging.t === cur && cur.locked && !isDM) dragging = null;
      }
      if (Array.isArray(p.order)) {
        const pos = new Map(p.order.map((id, i) => [id, i]));
        state.tokens.sort((a, b) => (pos.get(a.id) ?? 1e9) - (pos.get(b.id) ?? 1e9));
      }
      if (p.grid === "square" || p.grid === "hex") state.grid = p.grid;
      if (typeof p.showGrid === "boolean") state.showGrid = p.showGrid;
      synced = snap();
      if (lockChanged && selected) select(selected);
      refreshBar();
      draw();
      save();
    }
    function setState(s) {
      if (!s || !Array.isArray(s.strokes) || !Array.isArray(s.tokens)) return;
      state = {...blank(), ...JSON.parse(JSON.stringify(s))};
      dragging = drawing = null;
      synced = snap();
      select(null);
      refreshBar();
      draw();
      save();
    }
    // Read-only: the board can still be looked at and panned, but not changed (e.g. while the GM is away).
    let readOnly = null;
    // quiet: lock the board without the big message box (e.g. during a short reconnect).
    function setReadOnly(message, quiet = false) {
      readOnly = message || null;
      if (readOnly) { drawing = dragging = null; }
      const box = $("[data-pause]");
      box.hidden = !readOnly || quiet;
      box.textContent = readOnly || "";
      root.classList.toggle("bm-readonly", !!readOnly);
      draw();
    }
    function viewChanged() {
      draw();
      clearTimeout(viewTimer);
      viewTimer = setTimeout(() => { try { localStorage.setItem(VIEW_STORE, JSON.stringify(view)); } catch {} }, 400);
    }
    function status(text) { $("[data-status]").textContent = text || ""; }

    // ---------- view
    function fit() {
      const {w, h} = boardSize(state.grid), cw = stage.clientWidth || 800, ch = stage.clientHeight || 600;
      const z = Math.min(cw / w, ch / h) * 0.96;
      view = {z, x: (w - cw / z) / 2, y: (h - ch / z) / 2};
    }
    // Opening view: the middle of the board at normal size (one square = 48 px).
    function home() {
      const {w, h} = boardSize(state.grid), cw = stage.clientWidth || 800, ch = stage.clientHeight || 600;
      view = {z: 1, x: w / 2 - cw / 2, y: h / 2 - ch / 2};
    }
    function zoomAt(factor, sx, sy) {
      const z = Math.min(4, Math.max(0.05, view.z * factor));
      const wx = view.x + sx / view.z, wy = view.y + sy / view.z;
      view = {z, x: wx - sx / z, y: wy - sy / z};
      viewChanged();
    }
    const toWorld = (sx, sy) => [view.x + sx / view.z, view.y + sy / view.z];

    // ---------- drawing
    let pending = false;
    function draw() {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => { pending = false; paint(); });
    }
    function paint() {
      const dpr = devicePixelRatio || 1, cw = stage.clientWidth, ch = stage.clientHeight;
      if (!cw || !ch) return;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
        canvas.style.width = cw + "px"; canvas.style.height = ch + "px";
      }
      if (!view) home();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, cw, ch);
      ctx.setTransform(dpr * view.z, 0, 0, dpr * view.z, -view.x * view.z * dpr, -view.y * view.z * dpr);
      const {w, h} = boardSize(state.grid);
      ctx.fillStyle = "#0e0e0e";
      ctx.fillRect(0, 0, w, h);
      const x0 = view.x, y0 = view.y, x1 = view.x + cw / view.z, y1 = view.y + ch / view.z;
      if (state.showGrid && CELL * view.z >= 7) paintGrid(x0, y0, x1, y1);
      ctx.strokeStyle = "#3a3a3a"; ctx.lineWidth = 2 / view.z; ctx.strokeRect(0, 0, w, h);
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (const s of state.strokes) paintStroke(s);
      if (drawing) paintStroke(drawing);
      for (const t of state.tokens) paintToken(t);
      if (tool === "eraser" && pointer) {
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 1 / view.z; ctx.setLineDash([4 / view.z, 4 / view.z]);
        ctx.beginPath(); ctx.arc(pointer[0], pointer[1], eraserRadius(), 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    function paintGrid(x0, y0, x1, y1) {
      ctx.lineWidth = 1 / view.z;
      if (state.grid === "hex") {
        // Flat-topped hexes in columns; every other column sits half a hex lower.
        ctx.strokeStyle = "#2a2a2a";
        ctx.beginPath();
        const colW = 1.5 * HEX_R;
        const c0 = Math.max(0, Math.floor((x0 - HEX_R) / colW)), c1 = Math.min(SIZE - 1, Math.ceil((x1 + HEX_R) / colW));
        const r0 = Math.max(0, Math.floor(y0 / CELL) - 1), r1 = Math.min(SIZE - 1, Math.ceil(y1 / CELL));
        for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) {
          const cx = c * colW + HEX_R, cy = r * CELL + CELL / 2 + (c % 2 ? CELL / 2 : 0);
          for (let k = 0; k < 6; k++) {
            const a = Math.PI / 3 * k, px = cx + HEX_R * Math.cos(a), py = cy + HEX_R * Math.sin(a);
            k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
          }
          ctx.closePath();
        }
        ctx.stroke();
        return;
      }
      const c0 = Math.max(0, Math.floor(x0 / CELL)), c1 = Math.min(SIZE, Math.ceil(x1 / CELL));
      const r0 = Math.max(0, Math.floor(y0 / CELL)), r1 = Math.min(SIZE, Math.ceil(y1 / CELL));
      for (const major of [false, true]) {
        ctx.strokeStyle = major ? "#363636" : "#232323";
        ctx.beginPath();
        for (let c = c0; c <= c1; c++) if ((c % 5 === 0) === major) { ctx.moveTo(c * CELL, r0 * CELL); ctx.lineTo(c * CELL, r1 * CELL); }
        for (let r = r0; r <= r1; r++) if ((r % 5 === 0) === major) { ctx.moveTo(c0 * CELL, r * CELL); ctx.lineTo(c1 * CELL, r * CELL); }
        ctx.stroke();
      }
    }
    function paintStroke(s) {
      const p = s.points;
      if (p.length < 2) return;
      ctx.strokeStyle = s.color; ctx.lineWidth = s.width;
      ctx.beginPath(); ctx.moveTo(p[0], p[1]);
      if (p.length === 2) ctx.lineTo(p[0] + 0.01, p[1]);
      for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
      ctx.stroke();
    }
    const tokenRadius = t => (t.size || 1) * CELL * 0.46;
    function paintToken(t) {
      const r = tokenRadius(t), img = image(t.img, draw);
      ctx.save();
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
      if (img) { ctx.clip(); ctx.drawImage(img, t.x - r, t.y - r, r * 2, r * 2); }
      else {
        ctx.fillStyle = "#000"; ctx.fill();
        ctx.lineWidth = r * 0.14; ctx.strokeStyle = t.ring || "#f2f2f2"; ctx.stroke();
        ctx.fillStyle = "#f2f2f2"; ctx.font = `${r * 0.8}px "Departure Mono", monospace`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(initials(t.label), t.x, t.y + r * 0.05);
      }
      ctx.restore();
      if (t.locked && isDM) {
        ctx.strokeStyle = "#edcc84"; ctx.lineWidth = 2.5 / view.z; ctx.setLineDash([6 / view.z, 4 / view.z]);
        ctx.beginPath(); ctx.arc(t.x, t.y, r + 4 / view.z, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
      if (selected === t.id) {
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 2 / view.z;
        ctx.beginPath(); ctx.arc(t.x, t.y, r + 8 / view.z, 0, Math.PI * 2); ctx.stroke();
      }
      if (t.label) {
        const size = Math.max(CELL * 0.26, 11 / view.z);
        ctx.font = `${size}px "Departure Mono", monospace`; ctx.textAlign = "center"; ctx.textBaseline = "top";
        ctx.lineWidth = size * 0.28; ctx.strokeStyle = "#000"; ctx.lineJoin = "round";
        ctx.strokeText(t.label, t.x, t.y + r + 3 / view.z);
        ctx.fillStyle = "#f2f2f2"; ctx.fillText(t.label, t.x, t.y + r + 3 / view.z);
      }
    }
    const initials = s => String(s || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();

    // ---------- hit tests
    function tokenAt(x, y) {
      for (let i = state.tokens.length - 1; i >= 0; i--) {
        const t = state.tokens[i];
        if (Math.hypot(t.x - x, t.y - y) <= tokenRadius(t)) return t;
      }
      return null;
    }
    const eraserRadius = () => [6, 12, 24][width] / view.z + WIDTHS[width] / 2;
    function segDist(px, py, ax, ay, bx, by) {
      const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
      const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
      return Math.hypot(px - ax - t * dx, py - ay - t * dy);
    }
    // The eraser cuts away only the part of a line under it; what's left on either side stays as separate lines.
    function densify(p, step) {
      const out = [p[0], p[1]];
      for (let i = 2; i < p.length; i += 2) {
        const ax = p[i - 2], ay = p[i - 1], bx = p[i], by = p[i + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay) / step);
        for (let k = 1; k <= n; k++) out.push(round(ax + (bx - ax) * k / n), round(ay + (by - ay) * k / n));
      }
      return out;
    }
    function eraseAt(x, y) {
      const r = eraserRadius(), out = [];
      let hit = false;
      for (const s of state.strokes) {
        if (!isDM && s.by !== me) { out.push(s); continue; }
        const lim = r + s.width / 2, p = s.points;
        let near = false;
        for (let i = 0; i < p.length && !near; i += 2) {
          const bx = p[i + 2] ?? p[i], by = p[i + 3] ?? p[i + 1];
          if (segDist(x, y, p[i], p[i + 1], bx, by) <= lim) near = true;
        }
        if (!near) { out.push(s); continue; }
        hit = true;
        const pts = densify(p, Math.max(0.5, r / 3));
        let run = [];
        const keep = () => { if (run.length >= 4) out.push({...s, id: uid(), points: run}); run = []; };
        for (let i = 0; i < pts.length; i += 2) {
          if (Math.hypot(pts[i] - x, pts[i + 1] - y) <= lim) keep(); else run.push(pts[i], pts[i + 1]);
        }
        keep();
      }
      if (hit) { state.strokes = out; changed(); }
    }
    // Erase along the whole drag, so a fast swipe doesn't skip over lines.
    let lastErase = null;
    function eraseAlong(x, y) {
      if (!lastErase) { eraseAt(x, y); lastErase = [x, y]; return; }
      const [ax, ay] = lastErase, step = Math.max(1, eraserRadius() / 2), n = Math.ceil(Math.hypot(x - ax, y - ay) / step);
      for (let k = 1; k <= n; k++) eraseAt(ax + (x - ax) * k / n, ay + (y - ay) * k / n);
      lastErase = [x, y];
    }
    const canMove = t => isDM || (!t.locked);

    // ---------- pointer input
    const pointers = new Map();
    let pointer = null, drawing = null, dragging = null, panning = null, pinch = null, spaceDown = false;
    const local = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    canvas.addEventListener("pointerdown", e => {
      canvas.setPointerCapture(e.pointerId);
      const [sx, sy] = local(e);
      pointers.set(e.pointerId, [sx, sy]);
      if (pointers.size === 2) {
        drawing = dragging = panning = null;
        const [a, b] = [...pointers.values()];
        pinch = {d: Math.hypot(a[0] - b[0], a[1] - b[1]), mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2};
        return;
      }
      const [x, y] = toWorld(sx, sy);
      if (e.button === 1 || spaceDown) { panning = {sx, sy, x: view.x, y: view.y}; e.preventDefault(); return; }
      if (e.button !== 0) return;
      if (readOnly) { select(null); panning = {sx, sy, x: view.x, y: view.y}; return; }
      if (tool === "move") {
        const t = tokenAt(x, y);
        if (t) {
          select(t.id);
          if (canMove(t)) {
            dragging = {t, dx: t.x - x, dy: t.y - y};
            state.tokens = state.tokens.filter(o => o !== t).concat(t); // bring to front
          }
          return;
        }
        select(null);
        panning = {sx, sy, x: view.x, y: view.y};
      } else if (tool === "pen") {
        drawing = {id: uid(), by: me, color, width: WIDTHS[width], points: [round(x), round(y)]};
        draw();
      } else if (tool === "eraser") {
        lastErase = null;
        eraseAlong(x, y);
      }
    });
    canvas.addEventListener("pointermove", e => {
      const [sx, sy] = local(e);
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [sx, sy]);
      pointer = toWorld(sx, sy);
      if (pinch && pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        view.x -= (mx - pinch.mx) / view.z; view.y -= (my - pinch.my) / view.z;
        zoomAt(d / pinch.d, mx, my);
        pinch = {d, mx, my};
        return;
      }
      if (panning) { view = {z: view.z, x: panning.x - (sx - panning.sx) / view.z, y: panning.y - (sy - panning.sy) / view.z}; viewChanged(); return; }
      if (dragging) { dragging.t.x = round(pointer[0] + dragging.dx); dragging.t.y = round(pointer[1] + dragging.dy); draw(); emitSoon(); return; }
      if (drawing) {
        const p = drawing.points, lx = p[p.length - 2], ly = p[p.length - 1];
        if (Math.hypot(pointer[0] - lx, pointer[1] - ly) * view.z >= 2) { p.push(round(pointer[0]), round(pointer[1])); draw(); }
        return;
      }
      if (tool === "eraser") { if ((e.buttons & 1) && !readOnly) eraseAlong(...pointer); draw(); }
      canvas.style.cursor = tool === "move" ? (tokenAt(...pointer) ? "grab" : "default") : tool === "pen" ? "crosshair" : "none";
    });
    function end(e) {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (drawing) { state.strokes.push(drawing); myStrokes.push(drawing.id); drawing = null; changed(); }
      if (dragging) { dragging = null; changed(); }
      panning = null;
      lastErase = null;
    }
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("pointerleave", () => { if (tool === "eraser") { pointer = null; draw(); } });
    // Click to activate: until the map is clicked, the wheel scrolls the page instead of zooming.
    const clickToZoom = options.clickToZoom !== false;
    let active = !clickToZoom, hintTimer;
    function setActive(on) {
      if (!clickToZoom) return;
      active = on;
      root.classList.toggle("bm-active", on);
      const hint = $("[data-hint]");
      hint.textContent = on ? "Wheel zooms · Esc or click outside to release" : "Click the map to zoom with the wheel";
      if (on) flashHint();
    }
    function flashHint() {
      const hint = $("[data-hint]");
      hint.classList.add("show");
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => hint.classList.remove("show"), 1600);
    }
    stage.addEventListener("pointerdown", () => { if (!active) setActive(true); }, true);
    document.addEventListener("pointerdown", e => { if (active && !root.contains(e.target)) setActive(false); });
    addEventListener("blur", () => { if (active) setActive(false); });
    canvas.addEventListener("wheel", e => {
      if (!active && !e.ctrlKey) { flashHint(); return; }
      e.preventDefault(); const [sx, sy] = local(e); zoomAt(Math.exp(-e.deltaY * 0.0015), sx, sy);
    }, {passive: false});
    canvas.addEventListener("contextmenu", e => e.preventDefault());
    const round = n => Math.round(n * 10) / 10;

    const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    const keydown = e => {
      if (!root.isConnected || typing(e)) return;
      if (e.code === "Space" && root.matches(":hover")) { spaceDown = true; e.preventDefault(); return; }
      if (!root.matches(":hover") && !root.contains(document.activeElement)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); if (!readOnly) undo(); return; }
      if ((e.key === "Delete" || e.key === "Backspace") && selected && isDM && !readOnly) { e.preventDefault(); removeToken(selected); return; }
      if (e.key === "Escape") { select(null); setActive(false); return; }
      const keyTool = {v: "move", p: "pen", e: "eraser"}[e.key.toLowerCase()];
      if (keyTool && !e.ctrlKey && !e.metaKey && !e.altKey) setTool(keyTool);
    };
    addEventListener("keydown", keydown);
    addEventListener("keyup", e => { if (e.code === "Space") spaceDown = false; });
    function undo() {
      while (myStrokes.length) {
        const id = myStrokes.pop(), k = state.strokes.findIndex(s => s.id === id);
        if (k >= 0) { state.strokes.splice(k, 1); changed(); return; }
      }
    }

    // ---------- toolbar
    function setTool(t) {
      tool = t;
      root.querySelectorAll("[data-tool]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.tool === t)));
      canvas.style.cursor = t === "pen" ? "crosshair" : t === "eraser" ? "none" : "default";
      draw();
    }
    function refreshBar() {
      root.querySelectorAll("[data-color]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.color === color)));
      root.querySelectorAll("[data-width]").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.width === width)));
      root.querySelectorAll("[data-grid]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.grid === state.grid)));
      const sg = $("[data-showgrid]"); if (sg) { sg.textContent = state.showGrid ? "Grid on" : "Grid off"; sg.setAttribute("aria-pressed", String(state.showGrid)); }
    }
    root.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b || !root.contains(b)) return;
      if (b.dataset.tool) setTool(b.dataset.tool);
      else if (b.dataset.color) { color = b.dataset.color; if (tool !== "pen") setTool("pen"); refreshBar(); }
      else if (b.dataset.width) { width = +b.dataset.width; refreshBar(); draw(); }
      else if (b.dataset.zoom) {
        const z = +b.dataset.zoom;
        if (!z) { fit(); viewChanged(); } else zoomAt(z > 0 ? 1.25 : 0.8, stage.clientWidth / 2, stage.clientHeight / 2);
      }
      else if (b.dataset.grid) { state.grid = b.dataset.grid; refreshBar(); changed(); }
      else if (b.hasAttribute("data-showgrid")) { state.showGrid = !state.showGrid; refreshBar(); changed(); }
      else if (b.hasAttribute("data-clear-players")) {
        const theirs = state.strokes.filter(s => s.by !== me).length;
        if (!theirs) { status("No player lines on the board"); setTimeout(() => status(""), 2000); return; }
        if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = `Erase ${theirs} player line${theirs === 1 ? "" : "s"}? Click again`; setTimeout(() => { delete b.dataset.armed; b.textContent = "Erase player lines"; }, 2500); return; }
        delete b.dataset.armed; b.textContent = "Erase player lines";
        state.strokes = state.strokes.filter(s => s.by === me); changed();
      }
      else if (b.hasAttribute("data-clear")) {
        if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = "Erase every line and token? Click again"; setTimeout(() => { delete b.dataset.armed; b.textContent = "Clear all"; }, 2500); return; }
        delete b.dataset.armed; b.textContent = "Clear all";
        state.strokes = []; state.tokens = []; select(null); changed();
      }
      else if (b.dataset.tab) {
        root.querySelectorAll("[data-tab]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
        root.querySelectorAll("[data-pane]").forEach(p => { p.hidden = p.dataset.pane !== b.dataset.tab; });
        if (b.dataset.tab === "factions") loadFactions();
      }
      else if (b.dataset.addPlayer) addToken({img: `${BASE}tokens/players/${b.dataset.addPlayer}.png`, label: title(b.dataset.addPlayer)});
      else if (b.dataset.addFaction) {
        const f = factions.find(x => x.id === b.dataset.addFaction);
        if (f) addToken({img: f.img, label: f.label, numbered: true});
      }
    });

    // ---------- tokens
    function addToken({img = "", label = "", ring = "", numbered = false, size = 1} = {}) {
      if (numbered) {
        const same = state.tokens.filter(t => t.base === label).length;
        var base = label; label = `${label} ${same + 1}`;
      }
      const cw = stage.clientWidth || 800, ch = stage.clientHeight || 600;
      if (!view) home();
      if (CELL * view.z < 20) { const [mx, my] = toWorld(cw / 2, ch / 2); view = {z: 1, x: mx - cw / 2, y: my - ch / 2}; viewChanged(); }
      // New tokens land near the middle of the view, a square apart, filling a 4 x 2 block.
      const [cx, cy] = toWorld(cw / 2, ch / 2), n = state.tokens.length % 8;
      const t = {id: uid(), img, label: String(label).slice(0, 40), x: round(cx + ((n % 4) - 1.5) * CELL * 1.25), y: round(cy + (Math.floor(n / 4) - 0.5) * CELL * 1.6),
        size, locked: false};
      if (ring) t.ring = ring;
      if (base) t.base = base;
      state.tokens.push(t);
      select(t.id);
      setTool("move");
      changed();
      return t;
    }
    function removeToken(id) {
      state.tokens = state.tokens.filter(t => t.id !== id);
      if (selected === id) select(null);
      changed();
    }
    function select(id) {
      selected = id;
      const box = $("[data-selected]"), t = state.tokens.find(o => o.id === id);
      if (!t || !isDM) { box.hidden = true; draw(); return; }
      box.hidden = false;
      box.innerHTML = `<div class="bm-label">Selected token</div>
        <label class="bm-field">Name under the token<input data-f="label" maxlength="40" value="${esc(t.label)}"></label>
        <div class="bm-row"><span class="bm-dim">Size</span><button type="button" data-f="smaller" aria-label="Smaller">−</button><b>${t.size || 1}</b><button type="button" data-f="bigger" aria-label="Bigger">+</button></div>
        <div class="bm-row"><button type="button" data-f="lock" aria-pressed="${!!t.locked}">${t.locked ? "Locked for players" : "Players can move it"}</button></div>
        <div class="bm-row"><button type="button" data-f="copy">Duplicate</button><button type="button" data-f="delete" class="bm-danger">Remove</button></div>`;
      box.querySelector("[data-f=label]").oninput = e => { t.label = e.target.value.slice(0, 40); changed(); };
      box.onclick = e => {
        const f = e.target.closest("[data-f]")?.dataset.f;
        if (f === "smaller" || f === "bigger") { t.size = Math.min(4, Math.max(1, (t.size || 1) + (f === "bigger" ? 1 : -1))); select(t.id); changed(); }
        else if (f === "lock") { t.locked = !t.locked; select(t.id); changed(); }
        else if (f === "copy") addToken({img: t.img, label: t.base || t.label, ring: t.ring, numbered: !!t.base, size: t.size});
        else if (f === "delete") removeToken(t.id);
      };
      draw();
    }

    // ---------- faction list
    let factions = [], factionsLoaded = false;
    async function loadFactions() {
      if (factionsLoaded) return;
      factionsLoaded = true;
      const list = $("[data-factions]");
      try {
        const data = await (await fetch(`${BASE}player/data/factions.json`)).json();
        factions = (data.factions || []).filter(f => f.flag).map(f => ({id: f.id, name: f.name, label: f.abbr || f.name, img: `${BASE}player/${f.flag}`}))
          .sort((a, b) => a.name.localeCompare(b.name));
      } catch { list.innerHTML = `<div class="bm-dim">Could not load the faction list.</div>`; return; }
      const paint = q => {
        q = q.trim().toLowerCase();
        list.innerHTML = factions.filter(f => !q || (f.name + " " + f.label).toLowerCase().includes(q)).map(f =>
          `<button type="button" class="bm-tok" data-add-faction="${f.id}" title="${esc(f.name)}"><img src="${esc(f.img)}" alt="" loading="lazy"><span>${esc(f.label)}</span></button>`).join("")
          || `<div class="bm-dim">No faction found.</div>`;
      };
      paint("");
      $(".bm-search").oninput = e => paint(e.target.value);
    }

    new ResizeObserver(draw).observe(stage);
    setTool("move");
    refreshBar();
    draw();

    return {
      addToken,
      // Reload the board saved in this browser. Online, the other side gets the whole board again from room.js.
      reload() { state = load() || blank(); view = loadView(); dragging = drawing = null; synced = snap(); select(null); refreshBar(); draw(); },
      applyPatch,
      setState,
      setReadOnly,
      // Online, a player's board comes from the GM and isn't saved over their own practice board.
      setPersist(on) { persist = !!on; },
      get state() { return state; },
    };
  }

  return {create, KEY, PLAYER_COLOR, WIDTHS};
})();
