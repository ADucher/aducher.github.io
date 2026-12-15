// GM Engine: every GM tool on one page, sharing one save.
// Each tool runs in its own frame and loads ../engine/embed.js, which talks to window.kosEngine below.
// Everything is saved in this browser as you play; "Export engine details" writes it all to one file.
"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const SECTIONS = [
    {id:"combat", title:"Combat", url:"../combat/", path:"gm/combat/"},
    {id:"travel", title:"Travel", url:"../../travel/", path:"travel/"},
    {id:"party", title:"Party", url:"../party/", path:"gm/party/"},
    {id:"npcs", title:"NPCs", url:"../npc/", path:"gm/npc/"},
    {id:"encounters", title:"Encounters", url:"../setgen/?mode=encounters", path:"gm/setgen/"},
    {id:"locations", title:"Locations", url:"../locations/", path:"gm/locations/"},
    {id:"vehicles", title:"Vehicles", url:"../ships/", path:"gm/ships/"},
    {id:"conversion", title:"Conversion", url:"../conversion/", path:"gm/conversion/"},
  ];
  const BASE = new URL("../../", location.href).pathname; // the /3mc/kos/ folder
  const META = "kos-engine-meta", LOGS = "kos-engine-logs";
  // Saved data that belongs to a game (player sheets stay out on purpose).
  const isGameKey = key => /^kos-(combat|combat-incoming|party|npc-bank|npc-draft|settlements-v1|location-quests:.*|travel-.*|ship-cargo:.*|engine-logs|battlemap)$/.test(key);
  const frames = new Map();

  // ---------- small helpers
  const read = (key, fallback) => { try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { toast("This browser's storage is full."); return false; } };
  let toastTimer;
  function toast(text) {
    const box = $("toast");
    box.textContent = text;
    box.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.remove("show"), 2600);
  }
  const when = iso => {
    const d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleDateString(undefined, {year:"numeric", month:"short", day:"numeric"}) + " · " + d.toLocaleTimeString(undefined, {hour:"2-digit", minute:"2-digit"});
  };

  // ---------- meta: game name + unexported-changes flag
  let meta = read(META, {});
  function saveMeta() { write(META, meta); showState(); }
  // "Unexported changes" means the game data differs from what was last exported or loaded.
  function snapshot() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) if (isGameKey(localStorage.key(i))) keys.push(localStorage.key(i));
    let hash = 2166136261;
    for (const key of keys.sort()) {
      const text = key + "=" + localStorage.getItem(key) + ";";
      for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    }
    return String(hash >>> 0);
  }
  // Tools re-save their data as they start up; that isn't a change by the GM.
  let settling = true;
  const settle = () => { settling = true; clearTimeout(settle.timer); settle.timer = setTimeout(() => { settling = false; }, 5000); };
  settle();
  function markDirty() {
    if (settling && !meta.dirty) { meta.baseline = snapshot(); write(META, meta); return; }
    const dirty = snapshot() !== meta.baseline || meta.nameChanged === true;
    if (dirty !== !!meta.dirty) { meta.dirty = dirty; saveMeta(); }
  }
  function showState() {
    const box = $("save-state");
    box.classList.toggle("dirty", !!meta.dirty);
    box.textContent = meta.dirty ? "● Unexported changes · autosaved in this browser"
      : meta.exportedAt ? "✓ Exported " + when(meta.exportedAt) : "Autosaved in this browser";
  }
  $("game").value = meta.game || "";
  $("game").addEventListener("input", () => { meta.game = $("game").value; meta.nameChanged = true; meta.dirty = true; saveMeta(); });
  addEventListener("storage", event => {
    if (event.key === META) { meta = read(META, {}); $("game").value = meta.game || ""; showState(); return; }
    if (event.key === null || isGameKey(event.key)) markDirty();
    if (event.key === LOGS) drawLogs();
  });
  addEventListener("beforeunload", event => { if (meta.dirty) { event.preventDefault(); event.returnValue = ""; } });

  // ---------- sections
  const nav = $("jump"), holder = $("sections");
  // Order on the page: Combat, then the Battlemap, then the other tools.
  for (const section of [SECTIONS[0], {id:"battlemap", title:"Battlemap"}, ...SECTIONS.slice(1), {id:"logs", title:"Logs"}]) {
    const link = document.createElement("a");
    link.href = "#s-" + section.id;
    link.textContent = section.title;
    link.dataset.section = section.id;
    nav.append(link);
  }
  for (const section of SECTIONS) {
    const box = document.createElement("section");
    box.className = "tool";
    box.id = "s-" + section.id;
    box.setAttribute("aria-labelledby", "h-" + section.id);
    box.innerHTML = `<div class="tool-head"><h2 id="h-${section.id}">${section.title}</h2><span>
      <button type="button" class="reload" title="Reload this section">↻ Reload</button>
      <a class="button" href="${section.url}" target="_blank" rel="noopener">Own page ↗</a></span></div>`;
    const frame = document.createElement("iframe");
    frame.title = section.title;
    frame.src = section.url;
    frame.addEventListener("load", () => fitFrame(frame));
    box.querySelector(".reload").onclick = () => frame.contentWindow.location.reload();
    box.append(frame);
    holder.append(box);
    frames.set(section.id, frame);
  }
  holder.insertBefore($("s-battlemap"), $("s-combat").nextSibling);
  // A frame is exactly as tall as its page, so the Engine scrolls as one long page.
  function fitFrame(frame) {
    let doc;
    try { doc = frame.contentDocument; } catch { return; }
    if (!doc?.documentElement) return;
    const fit = () => {
      const height = Math.max(doc.documentElement.offsetHeight, doc.body?.offsetHeight || 0);
      if (height && Math.abs(frame.offsetHeight - height) > 1) frame.style.height = height + "px";
    };
    frame._observer?.disconnect();
    frame._observer = new ResizeObserver(fit);
    frame._observer.observe(doc.documentElement);
    if (doc.body) frame._observer.observe(doc.body);
    fit();
  }
  // Tabs glide to their section instead of jumping.
  nav.addEventListener("click", event => {
    const link = event.target.closest("a[data-section]");
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    $("s-" + link.dataset.section)?.scrollIntoView({behavior:"smooth", block:"start"});
    history.replaceState(null, "", "#s-" + link.dataset.section);
  });
  // Highlight the section you're in.
  const navLinks = [...nav.querySelectorAll("a")];
  function markNav() {
    const line = (nav.getBoundingClientRect().bottom || 0) + 40;
    let current = null;
    for (const link of navLinks) {
      const box = $("s-" + link.dataset.section);
      if (box && box.getBoundingClientRect().top <= line) current = link;
    }
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) current = navLinks.at(-1);
    for (const link of navLinks) link.toggleAttribute("aria-current", link === current);
  }
  addEventListener("scroll", markNav, {passive:true});
  addEventListener("resize", markNav);

  function sectionFor(href) {
    let url;
    try { url = new URL(href, location.href); } catch { return null; }
    if (url.origin !== location.origin || !url.pathname.startsWith(BASE)) return null;
    const rest = url.pathname.slice(BASE.length).replace(/index\.html$/, "");
    return SECTIONS.find(section => rest === section.path)?.id || null;
  }
  function frameOf(win) {
    for (const [id, frame] of frames) if (frame.contentWindow === win) return [id, frame];
    return [null, null];
  }
  function show(id) {
    const box = $("s-" + id);
    if (box) box.scrollIntoView({behavior:"smooth", block:"start"});
  }
  // The battlemap is part of this page (not a frame), so nothing in the sections can reload it.
  const battlemap = window.KosBattlemap.create($("battlemap"), {role:"dm", onChange:() => markDirty(), onPatch:p => room?.broadcast(p)});

  // ---------- online room (room.js): players join from the Online Play page with the room code.
  // If this tab closes or reloads by accident, the room reopens with the same code and players reconnect by themselves.
  const ROOM = "kos-room";
  let room = null;
  const roomBox = $("room");
  function inviteLink(code) { return new URL("../../play/?room=" + code, location.href).href; }
  function drawRoom(info = {}) {
    if (!room) {
      roomBox.innerHTML = `<button type="button" data-room="start" class="room-start">Start online room</button>`;
      return;
    }
    const n = info.players ?? room.players, st = info.state || "open";
    const note = st === "open" ? `${n}/${window.KosRoom.MAX_PLAYERS} player${n === 1 ? "" : "s"}` : (info.message || "Opening…");
    roomBox.innerHTML = `<span class="room-label">Room</span><b class="room-code" title="Players type this on the Online Play page">${room.code}</b>
      <span class="room-note ${st === "open" ? "" : "warn"}">${note}</span>
      <button type="button" data-room="copy">Copy invite link</button>
      <button type="button" data-room="close" class="room-close">Close room</button>`;
  }
  function startRoom(code) {
    // The code can change if someone else already holds it: always remember the one in use.
    room = window.KosRoom.host({map:battlemap, code, onStatus:info => { if (room) { write(ROOM, {code:info.code, open:true}); drawRoom(info); } }});
    write(ROOM, {code:room.code, open:true});
    drawRoom({state:"starting", message:"Opening…"});
  }
  roomBox.addEventListener("click", async event => {
    const b = event.target.closest("[data-room]");
    if (!b) return;
    const act = b.dataset.room;
    if (act === "start") startRoom(window.KosRoom.newCode());
    else if (act === "copy") {
      const link = inviteLink(room.code);
      try { await navigator.clipboard.writeText(link); toast("Invite link copied"); }
      catch { prompt("Invite link for your players:", link); }
    } else if (act === "close") {
      if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = "Players will be disconnected. Click again"; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = "Close room"; } }, 2500); return; }
      room.close(); room = null;
      localStorage.removeItem(ROOM);
      drawRoom();
      toast("Room closed");
    }
  });
  {
    const saved = read(ROOM, null);
    if (saved && saved.open && saved.code) startRoom(saved.code); else drawRoom();
  }
  // Closing the tab or leaving the page while the room is open asks first (players would lose the GM).
  addEventListener("beforeunload", event => { if (room) { event.preventDefault(); event.returnValue = ""; } });
  const reloads = new Map();
  window.kosEngine = {
    sectionFor,
    toast,
    show,
    // Open a link from one tool in its own section. Returns false for pages that aren't sections.
    open(href, from) {
      const id = sectionFor(href);
      if (!id) return false;
      const url = new URL(href, location.href);
      const [fromId] = frameOf(from);
      // From the Travel Simulator, "Random encounter/settlement" rolls straight away.
      if (fromId === "travel" && id === "encounters" && url.searchParams.get("mode")) url.searchParams.set("roll", "1");
      frames.get(id).src = url.href;
      show(id);
      return true;
    },
    // Called by a tool when another section changed data it reads.
    reloadFrame(win) {
      const [id, frame] = frameOf(win);
      if (!frame) return;
      const now = Date.now(), recent = (reloads.get(id) || []).filter(t => now - t < 5000);
      if (recent.length >= 4) return; // never loop
      recent.push(now);
      reloads.set(id, recent);
      frame.contentWindow.location.reload();
    },
    // "Add to map" from the Combat Manager.
    battlemap: {
      addToken(token) { const t = battlemap.addToken(token); toast("On the map: " + (t.label || "token")); return t; },
    },
    // Scroll the Engine to an element inside a tool (e.g. a location fold-out).
    scrollTo(element, win) {
      const [, frame] = frameOf(win);
      if (!frame || !element) return;
      const top = frame.getBoundingClientRect().top + element.getBoundingClientRect().top + scrollY - nav.offsetHeight - 10;
      scrollTo({top, behavior:"smooth"});
    },
  };

  // ---------- logs
  let logs = read(LOGS, []);
  if (!Array.isArray(logs)) logs = [];
  function saveLogs() { if (write(LOGS, logs)) markDirty(); drawLogs(); }
  function drawLogs() {
    logs = read(LOGS, logs);
    if (!Array.isArray(logs)) logs = [];
    const list = $("logs");
    list.replaceChildren(...logs.map(entry => {
      const item = document.createElement("li");
      const time = document.createElement("time");
      time.dateTime = entry.at;
      time.textContent = when(entry.at);
      const text = document.createElement("div");
      text.className = "text";
      text.textContent = entry.text;
      const acts = document.createElement("span");
      acts.className = "acts";
      const edit = document.createElement("button");
      edit.type = "button"; edit.className = "sm"; edit.textContent = "Edit";
      edit.onclick = () => {
        item.classList.add("editing");
        const box = document.createElement("textarea");
        box.value = entry.text;
        const save = document.createElement("button");
        save.type = "button"; save.className = "sm go"; save.textContent = "Save";
        const cancel = document.createElement("button");
        cancel.type = "button"; cancel.className = "sm"; cancel.textContent = "Cancel";
        save.onclick = () => { if (box.value.trim()) { entry.text = box.value.trim(); entry.edited = new Date().toISOString(); saveLogs(); } };
        cancel.onclick = drawLogs;
        text.replaceWith(box);
        acts.replaceChildren(save, cancel);
        box.focus();
      };
      const del = document.createElement("button");
      del.type = "button"; del.className = "sm"; del.textContent = "Delete";
      del.onclick = () => {
        if (!del.dataset.armed) {
          del.dataset.armed = "1"; del.textContent = "Delete? Click again";
          setTimeout(() => { delete del.dataset.armed; del.textContent = "Delete"; }, 2500);
          return;
        }
        logs = logs.filter(other => other !== entry);
        saveLogs();
      };
      acts.append(edit, del);
      item.append(time, text, acts);
      return item;
    }));
    if (typeof logReminder === "function") logReminder();
  }
  $("log-form").addEventListener("submit", event => {
    event.preventDefault();
    const text = $("log-text").value.trim();
    if (!text) return;
    logs.push({id:crypto.randomUUID(), at:new Date().toISOString(), text});
    $("log-text").value = "";
    saveLogs();
  });
  $("log-text").addEventListener("keydown", event => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) $("log-form").requestSubmit();
  });

  // ---------- export
  const fileName = () => (meta.game || "Game").trim().replace(/[^\p{L}\p{N} _.-]+/gu, "").replace(/\s+/g, " ").trim() || "Game";
  const exportGame = () => {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (isGameKey(key)) data[key] = localStorage.getItem(key);
    }
    const exportedAt = new Date().toISOString();
    const file = {type:"3mckos-engine", version:1, game:meta.game || "", exportedAt, data};
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 1)], {type:"application/json"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName() + ".engine.3mckos.json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    meta.dirty = false;
    meta.nameChanged = false;
    meta.exportedAt = exportedAt;
    meta.baseline = snapshot();
    saveMeta();
    toast("Engine file exported.");
  };
  $("export").onclick = exportGame;
  $("export-top").onclick = exportGame;

  // ---------- load
  let pending = null;
  $("load").onclick = () => $("load-file").click();
  $("load-file").onchange = async () => {
    const file = $("load-file").files[0];
    $("load-file").value = "";
    if (!file) return;
    const bar = $("load-bar");
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed?.type !== "3mckos-engine" || typeof parsed.data !== "object" || !parsed.data) throw new Error("not an engine file");
      pending = parsed;
      bar.classList.remove("error");
      $("load-text").textContent = `Load “${parsed.game || file.name}”${parsed.exportedAt ? " (exported " + when(parsed.exportedAt) + ")" : ""}? It replaces the game in this browser.`
        + (meta.dirty ? " The current game has unexported changes." : "");
      $("load-yes").hidden = false;
    } catch {
      pending = null;
      bar.classList.add("error");
      $("load-text").textContent = "That file isn't a GM Engine file (.engine.3mckos.json).";
      $("load-yes").hidden = true;
    }
    bar.hidden = false;
  };
  $("load-no").onclick = () => { pending = null; $("load-bar").hidden = true; };
  $("load-yes").onclick = () => {
    if (!pending) return;
    const old = [];
    for (let i = 0; i < localStorage.length; i++) if (isGameKey(localStorage.key(i))) old.push(localStorage.key(i));
    old.forEach(key => localStorage.removeItem(key));
    let failed = 0;
    for (const [key, value] of Object.entries(pending.data)) {
      if (!isGameKey(key) || typeof value !== "string") continue;
      try { localStorage.setItem(key, value); } catch { failed++; }
    }
    meta = {game:pending.game || "", dirty:false, exportedAt:pending.exportedAt || null, baseline:snapshot()};
    write(META, meta);
    settle();
    $("game").value = meta.game;
    showState();
    pending = null;
    $("load-bar").hidden = true;
    reloads.clear();
    for (const [id, frame] of frames) frame.src = SECTIONS.find(section => section.id === id).url;
    drawLogs();
    battlemap.reload();
    room?.resync();
    toast(failed ? "Loaded, but this browser ran out of space for part of the file." : "Game loaded: " + (meta.game || "untitled"));
    scrollTo({top:0, behavior:"smooth"});
  };

  // Reminder: the Logs tab pulses when the newest log is over 20 minutes old (or there is none).
  const logsTab = nav.querySelector('a[data-section="logs"]');
  function logReminder() {
    const last = logs.length ? Date.parse(logs.at(-1).edited || logs.at(-1).at) : 0;
    const due = !last || Date.now() - last > 20 * 60 * 1000;
    logsTab.classList.toggle("due", due);
    logsTab.title = due ? (last ? "No log in the last 20 minutes" : "No logs yet") : "Logs";
  }
  setInterval(logReminder, 30 * 1000);

  drawLogs();
  showState();
  markNav();
})();
