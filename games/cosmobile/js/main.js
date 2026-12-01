import { CONFIG, LOOKS } from './config.js';
import { isNameAllowed, cleanName } from './moderation.js';
import { loadSpriteMeta, drawCharacter, frameFor, preload, spriteHeight } from './sprites.js';
import { ROOMS, loadRooms, inPoly, clampToPoly, hit, ready, drawLump, drawLights } from './rooms.js';
import { createNet } from './net.js';
import { OVERLAYS } from './overlays.js';
import { drawField } from './stars.js';
import * as NAV from './nav.js';
import { drawBoard } from './shleep.js';
import { updateShipSound, setAmbient } from './sfx.js';
let lastAmbient = null, frameDt = 0.016, lastShipSend = 0, lastShipSave = 0;

const $ = (id) => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d');
const net = createNet();

// ---------------- profile (saved on this device) ----------------
const defaultProfile = { name: '', look: { body: 'm', skin: 0, hair: 0 } };
function loadProfile() {
  try { const p = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEY)); if (p && p.look) return p; } catch (e) { /* storage unavailable */ }
  return structuredClone(defaultProfile);
}
function saveProfile(p) { try { localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(p)); } catch (e) { /* ignore */ } }
let profile = loadProfile();

// ---------------- game state ----------------
const me = { pose: null, room: 'hub', x: 512, y: 760, tx: 512, ty: 760, dir: 'down', moving: false, sit: null, pending: null, bubble: null };
const others = new Map();   // id -> {state, x, y, moving, dir, bubble}
let aboard = false, spawned = false, roster = { aboard: [], waiting: [], myPlace: 0 };
let hovered = null, overlayObj = null, lastInput = Date.now(), afkTimer = null, afkLeft = 0, kicked = false;

// ---------------- layout ----------------
let lastSize = 0;
function layout() {
  const stage = $('stage');
  const narrow = matchMedia('(max-aspect-ratio: 1/1), (max-width: 760px)').matches;
  // Phone keyboard open (typing in a text box): the screen gets shorter, but keep the game its size.
  const typing = narrow && lastSize && /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '') && window.innerWidth - 12 >= lastSize - 2;
  if (typing) return;
  let size;
  if (narrow) size = Math.min(window.innerWidth - 12, window.innerHeight - 46 - 70 - 120);
  else size = Math.min(window.innerHeight - 56 - 34 - 62, window.innerWidth * 0.75 - 30);
  size = Math.max(200, Math.floor(size)); lastSize = size;
  document.documentElement.style.setProperty('--game-size', size + 'px');
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  canvas.width = Math.round(size * dpr); canvas.height = Math.round(size * dpr);
}
addEventListener('resize', layout);
addEventListener('focusout', () => setTimeout(layout, 300));   // keyboard closed: fit the screen again

// ---------------- character select ----------------
function renderPickers() {
  const look = profile.look, isTV = look.body === 'tv';
  const mk = (parent, items, sel, onPick) => {
    parent.innerHTML = '';
    items.forEach((it, i) => {
      const b = document.createElement('button'); b.type = 'button';
      if (it.none) { b.innerHTML = '<span class="sw none"></span>'; b.title = 'NONE'; }
      else if (it.color) b.innerHTML = `<span class="sw" style="background:${it.color}"></span>`; else b.textContent = it.label;
      if (i === sel) b.classList.add('sel');
      b.onclick = () => { onPick(i); renderPickers(); };
      parent.appendChild(b);
    });
  };
  mk($('opt-body'), LOOKS.bodies, LOOKS.bodies.findIndex((b) => b.id === look.body), (i) => { look.body = LOOKS.bodies[i].id; });
  $('lbl-skin').textContent = isTV ? 'HULL' : 'SKIN';
  mk($('opt-skin'), (isTV ? LOOKS.hulls : LOOKS.skins).map((c) => ({ color: c })), look.skin, (i) => { look.skin = i; });
  $('lbl-hair').textContent = isTV ? 'SCREEN' : 'HAIR';
  mk($('opt-hair'), isTV ? LOOKS.faces.map((l) => ({ label: l })) : LOOKS.hairs.map((c) => ({ color: c, none: !c })), look.hair, (i) => { look.hair = i; });
  preload(look);
}
function showSelect() {
  $('name-input').value = profile.name || '';
  $('name-error').hidden = true;
  $('board').textContent = 'SAVE';
  $('select').querySelector('.card').style.transform = '';
  renderPickers();
  $('select').hidden = false;
}
$('name-input').addEventListener('input', () => { $('name-error').hidden = true; });
$('board').onclick = () => {
  const name = cleanName($('name-input').value);
  const err = !name ? 'TYPE A NAME FIRST' : !isNameAllowed(name) ? 'THAT NAME IS NOT ALLOWED. PICK ANOTHER ONE.' : '';
  if (err) { $('name-error').textContent = err; $('name-error').hidden = false; return; }
  profile.name = name; saveProfile(profile);
  $('select').hidden = true;
  if (aboard) { net.update({ profile }); return; }
  board();
};

function board() {
  kicked = false; spawned = false; aboard = false;
  net.join(profile);
  showQueue();
}

// ---------------- queue / kicked screens ----------------
function showQueue() {
  if (kicked) return;
  if (roster.myPlace > 0) {
    $('queue-title').textContent = 'THE SHIP IS FULL';
    $('queue-text').textContent = `YOU'RE #${roster.myPlace} IN LINE. HANG TIGHT, YOU'LL BOARD AUTOMATICALLY.`;
    $('queue-btn').hidden = true;
    $('queue').hidden = false;
  } else $('queue').hidden = true;
}
function throwOut() {
  kicked = true; aboard = false; spawned = false;
  closeOverlay(false); hideAfk();
  if (me.sit) net.release(me.sit);
  me.sit = null;
  net.leave(); others.clear();
  $('queue-title').textContent = 'THROWN OUT OF THE SHIP';
  $('queue-text').textContent = 'FOR LAZINESS.';
  $('queue-btn').hidden = false;
  $('queue').hidden = false;
}
$('queue-btn').onclick = () => { $('queue').hidden = true; board(); };

// ---------------- AFK ----------------
function input() { lastInput = Date.now(); if (afkTimer) hideAfk(); }
['pointerdown', 'keydown'].forEach((e) => addEventListener(e, input, true));
function hideAfk() { clearInterval(afkTimer); afkTimer = null; $('afk').hidden = true; }
$('afk-btn').onclick = input;
setInterval(() => {
  if (!aboard || afkTimer) return;
  if (roster.waiting.length > 0 && Date.now() - lastInput > CONFIG.AFK_WARN_MS) {
    afkLeft = Math.round(CONFIG.AFK_KICK_MS / 1000);
    $('afk-count').textContent = afkLeft; $('afk').hidden = false;
    afkTimer = setInterval(() => {
      if (roster.waiting.length === 0) { hideAfk(); return; }   // nobody waiting anymore: no rush
      afkLeft--; $('afk-count').textContent = afkLeft;
      if (afkLeft <= 0) throwOut();
    }, 1000);
  }
}, 1000);

// ---------------- network events ----------------
net.addEventListener('roster', (e) => {
  roster = e.detail;
  const wasAboard = aboard;
  aboard = !!net.me && roster.myPlace === 0 && !kicked;
  if (aboard && !spawned) spawn();
  if (!wasAboard && !aboard) showQueue();
  if (aboard) $('queue').hidden = true;
  const ids = new Set(roster.aboard.map((p) => p.id));
  for (const id of others.keys()) if (!ids.has(id)) others.delete(id);
  // sidebar + top bar
  $('crew-count').textContent = `CREW ${roster.aboard.length}/${CONFIG.MAX_PLAYERS}` + (roster.waiting.length ? ` · ${roster.waiting.length} WAITING` : '');
  $('crew-list').innerHTML = roster.aboard.map((p) => `<li class="${p.id === roster.meId ? 'me' : ''}">${p.profile.name} <span style="color:#8d87a0">${ROOMS[p.room]?.name || ''}</span></li>`).join('');
  $('queue-info').textContent = roster.waiting.length ? `${roster.waiting.length} IN LINE` : '';
});
net.addEventListener('player', (e) => {
  const s = e.detail;
  if (!roster.aboard.some((p) => p.id === s.id)) return;
  let o = others.get(s.id);
  if (!o) { o = { x: s.x, y: s.y, moving: false, dir: s.dir, bubble: null }; others.set(s.id, o); preload(s.profile.look); }
  const snap = !o.state || o.state.room !== s.room || s.sit || Math.hypot(o.x - s.tx, o.y - s.ty) > 600;
  o.state = s;
  if (snap) { o.x = s.x; o.y = s.y; }
});
net.addEventListener('ship', (e) => { if (!(overlayObj && overlayObj.type === 'captain')) NAV.receiveShip(e.detail); });
net.addEventListener('gone', (e) => others.delete(e.detail));
net.addEventListener('chat', (e) => { const o = others.get(e.detail.id); if (o) { o.bubble = { text: e.detail.text, at: performance.now() }; addLog(o.state?.profile.name || '?', e.detail.text); } });
function addLog(name, text) {
  const log = $('log'); if (!log) return;
  const li = document.createElement('li'); const b = document.createElement('b'); b.textContent = name + ': ';
  li.append(b, document.createTextNode(text)); log.append(li);
  while (log.children.length > 40) log.firstChild.remove();
  log.parentElement.scrollTop = log.parentElement.scrollHeight;
}
net.addEventListener('lost-lock', (e) => { if (me.sit === e.detail) { closeOverlay(false); standUp(); toast('SOMEONE GOT THERE FIRST'); } });

function spawn() {
  spawned = true; aboard = true;
  Object.assign(me, { pose: null, room: 'hub', x: 514 + (Math.random() - 0.5) * 200, y: 700 + Math.random() * 80, sit: null, pending: null, moving: false, dir: 'down' });
  me.tx = me.x; me.ty = me.y;
  $('queue').hidden = true;
  sync();
}
function sync() { net.update({ pose: me.pose, profile, room: me.room, x: Math.round(me.x), y: Math.round(me.y), tx: Math.round(me.tx), ty: Math.round(me.ty), dir: me.dir, sit: me.sit }); }

// ---------------- input: click to move / interact ----------------
function worldPoint(ev) {
  const r = canvas.getBoundingClientRect();
  return [((ev.clientX - r.left) / r.width) * CONFIG.WORLD, ((ev.clientY - r.top) / r.height) * CONFIG.WORLD];
}
canvas.addEventListener('pointerdown', (ev) => {
  if (!aboard || overlayObj) return;
  const p = worldPoint(ev), room = ROOMS[me.room];
  $('pose-menu').hidden = true;
  const obj = room.objects.find((o) => hit(p, o));
  const door = !obj && room.doors.find((d) => hit(p, d));
  if (!obj && !door && !me.sit && onMe(p)) { showSelect(); return; }
  if (me.sit) standUp();
  if (obj) return walkTo(obj.stand, { kind: 'obj', obj });
  if (door) return walkTo(door.stand, { kind: 'door', door });
  walkTo(clampToPoly(p, room.floor), null);
});
function onMe([x, y]) {
  const h = spriteHeight() * CONFIG.CHAR_SCALE * (me.pose ? 0.75 : 1), w = h * 0.42;
  return x > me.x - w && x < me.x + w && y > me.y - h && y < me.y + 6;
}
function walkTo([x, y], pending) {
  me.pose = null;
  me.tx = x; me.ty = y; me.pending = pending; me.moving = true; sync();
}
function arrive() {
  const a = me.pending; me.pending = null;
  if (!a) return;
  if (a.kind === 'door') { transfer(a.door.to); return; }
  const o = a.obj;
  if (o.type === 'teleport') { $('leave').hidden = false; return; }
  const owner = net.lockOwner(o.id);
  const busy = () => {
    if (o.type !== 'captain') return toast(`${o.label} IN USE`);
    const who = others.get(net.lockOwner(o.id))?.state?.profile.name;
    notice("SOMEONE'S ALREADY PILOTING", (who ? who : 'ANOTHER CREW MEMBER') + ' IS FLYING THE SHIP RIGHT NOW. TRY AGAIN LATER.');
  };
  if (owner && owner !== net.id) return busy();
  if (!net.claim(o.id)) return busy();
  me.sit = o.id; me.x = o.sit.x; me.y = o.sit.y; me.tx = me.x; me.ty = me.y; sync();
  if (OVERLAYS[o.type]) openOverlay(o);
}
function transfer(to) {
  const from = me.room;
  const pos = to === 'hub' ? ROOMS.hub.doors.find((d) => d.to === from).stand : ROOMS[to].arrive;
  me.room = to; me.x = me.tx = pos[0]; me.y = me.ty = pos[1]; me.dir = 'down'; me.moving = false; me.pending = null;
  hovered = null; sync();
}
function standUp() {
  if (!me.sit) return;
  const o = ROOMS[me.room].objects.find((x) => x.id === me.sit);
  net.release(me.sit); me.sit = null;
  if (o) { me.x = me.tx = o.stand[0]; me.y = me.ty = o.stand[1]; }
  me.dir = 'down'; sync();
}

// ---------------- overlays ----------------
function openOverlay(o) {
  overlayObj = o;
  const panel = $('overlay-body'); panel.innerHTML = '';
  $('overlay-title').textContent = { computer: 'WINDOZE', captain: 'NAV', bed: 'SHLEEP' }[o.type] || o.label;
  Object.assign($('overlay-panel').style, { left: '12.5%', top: '12.5%' });
  $('overlay').hidden = false;
  OVERLAYS[o.type](panel, () => closeOverlay(true), { name: profile.name, drawHead });
}
function closeOverlay(stand) {
  if (!overlayObj) return;
  const panel = $('overlay-body'); if (panel._cleanup) panel._cleanup(); panel._cleanup = null; panel.innerHTML = '';
  $('overlay').hidden = true; overlayObj = null;
  if (stand) standUp();
}
$('overlay-x').onclick = () => closeOverlay(true);
// drag the window by its title bar
(() => {
  const bar = $('overlay-bar'), pnl = $('overlay-panel'); let d = null;
  bar.addEventListener('pointerdown', (e) => {
    if (e.target.id === 'overlay-x') return;
    const wrap = $('game-wrap').getBoundingClientRect(), r = pnl.getBoundingClientRect();
    d = { dx: e.clientX - r.left, dy: e.clientY - r.top, wrap, w: r.width, h: r.height }; bar.setPointerCapture(e.pointerId); bar.classList.add('drag');
  });
  bar.addEventListener('pointermove', (e) => {
    if (!d) return;
    const x = Math.max(-d.w * 0.6, Math.min(d.wrap.width - d.w * 0.4, e.clientX - d.wrap.left - d.dx));
    const y = Math.max(0, Math.min(d.wrap.height - 40, e.clientY - d.wrap.top - d.dy));
    pnl.style.left = x + 'px'; pnl.style.top = y + 'px';
  });
  const end = () => { d = null; bar.classList.remove('drag'); };
  bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
})();
// pose menu
$('pose-btn').onclick = () => { $('pose-menu').hidden = !$('pose-menu').hidden; };
$('pose-menu').addEventListener('click', (e) => {
  const p = e.target.dataset.pose; if (!p || !aboard) return;
  if (me.sit) standUp();
  me.moving = false; me.tx = me.x; me.ty = me.y; me.pending = null;
  if (p === 'turn') { me.dir = { down: 'left', left: 'up', up: 'right', right: 'down' }[me.dir] || 'down'; }
  else me.pose = p === 'stand' ? null : p;
  if (p !== 'turn') $('pose-menu').hidden = true;
  sync();
});
$('leave-no').onclick = () => { $('leave').hidden = true; };
// Exit link: inside the website (online, local server or opened as a file) go up to the games page next to it;
// anywhere else (e.g. a preview) go to the live games page.
$('leave-yes').href = /\/cosmobile\/(index\.html)?$/i.test(location.pathname) ? '../index.html' : 'https://archibaldducher.com/games/';
$('leave-yes').addEventListener('click', () => { net.leave(); });
$('overlay').addEventListener('pointerdown', (e) => { if (e.target === $('overlay')) closeOverlay(true); });

function notice(title, text) { $('notice-title').textContent = title; $('notice-text').textContent = text; $('notice').hidden = false; }
$('notice-ok').onclick = () => { $('notice').hidden = true; };
let toastT;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 1600); }

// ---------------- chat ----------------
$('chat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('chat-input').value.trim().slice(0, CONFIG.CHAT_MAX);
  if (!text || !aboard) return;
  me.bubble = { text, at: performance.now() };
  net.chat(text); addLog(profile.name, text);
  $('chat-input').value = '';
});

// ---------------- update ----------------
function step(o, tx, ty, dt) {
  const dx = tx - o.x, dy = ty - o.y, d = Math.hypot(dx, dy), v = CONFIG.SPEED * dt;
  if (d < 1) { o.moving = false; return true; }
  o.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
  if (d <= v) { o.x = tx; o.y = ty; o.moving = false; return true; }
  o.x += (dx / d) * v; o.y += (dy / d) * v; o.moving = true; return false;
}
function update(dt) {
  if (aboard && !me.sit && me.moving) {
    if (step(me, me.tx, me.ty, dt)) { me.moving = false; sync(); arrive(); }
    const ex = !me.pending && ROOMS[me.room].exits.find((e) => inPoly([me.x, me.y], e.poly));
    if (ex) transfer(ex.to);
  }
  for (const o of others.values()) {
    const s = o.state; if (!s) continue;
    if (s.sit) { o.x = s.x; o.y = s.y; o.moving = false; continue; }
    if (!step(o, s.tx, s.ty, dt)) continue;
    o.dir = o.moving ? o.dir : s.dir;
  }
}

// ---------------- render ----------------
const lockOwner = (id) => net.lockOwner(id);
const bgCache = new Map();
function bgImage(src) { if (!bgCache.has(src)) { const i = new Image(); i.src = src; bgCache.set(src, i); } return bgCache.get(src); }
function render(t) {
  const W = canvas.width, sc = W / CONFIG.WORLD;
  ctx.setTransform(sc, 0, 0, sc, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, CONFIG.WORLD, CONFIG.WORLD);
  const room = ROOMS[me.room]; if (!room) return;
  if (ready(room.img)) ctx.drawImage(room.img, 0, 0, CONFIG.WORLD, CONFIG.WORLD);
  const starSpeed = 0.35 + NAV.speedFrac() * 5;   // stars speed up while the ship flies
  for (const w of room.windows || []) drawField(ctx, w.field, w.img, frameDt, starSpeed, /hub_floor/.test(w.src) ? NAV.drawWindowPlanet : null);
  for (const o of room.objects) if (o.lump && lockOwner(o.id)) drawLump(ctx, o.lump, t);
  drawLights(ctx, room, t);
  if (room.id === 'bunks') drawBoard(ctx);

  const list = [];
  for (const f of room.fg) list.push({ y: f.sortY, draw: () => { if (ready(f.img)) ctx.drawImage(f.img, f.x, f.y, f.w, f.h); } });
  const people = [];
  if (aboard) people.push({ id: 'me', look: profile.look, name: profile.name, x: me.x, y: me.y, dir: me.dir, moving: me.moving && !me.sit, sit: me.sit, pose: me.pose, bubble: me.bubble });
  for (const [id, o] of others) {
    const s = o.state; if (!s || s.room !== me.room) continue;
    people.push({ id, look: s.profile.look, name: s.profile.name, x: o.x, y: o.y, dir: o.moving ? o.dir : s.dir, moving: o.moving, sit: s.sit, pose: o.moving ? null : s.pose, bubble: o.bubble });
  }
  for (const p of people) {
    const obj = p.sit && room.objects.find((x) => x.id === p.sit);
    p.hidden = obj && obj.sit && obj.sit.hidden;
    if (p.hidden) continue;
    list.push({ y: obj && obj.sit && obj.sit.sortY != null ? obj.sit.sortY : p.y, draw: () => drawPerson(p, obj, t) });
  }
  list.sort((a, b) => a.y - b.y).forEach((d) => d.draw());
  for (const p of people) if (!p.hidden) drawLabels(p);
}
canvas.addEventListener('pointermove', (ev) => {
  if (!aboard || overlayObj || ev.pointerType === 'touch') { hovered = null; return; }
  const p = worldPoint(ev), room = ROOMS[me.room];
  hovered = room.objects.find((o) => hit(p, o)) || room.doors.find((d) => hit(p, d)) || null;
  canvas.style.cursor = hovered ? 'pointer' : 'default';
});
canvas.addEventListener('pointerleave', () => { hovered = null; });
function drawPerson(p, obj, t) {
  const s = CONFIG.CHAR_SCALE;
  if (obj) { drawCharacter(ctx, p.look, obj.sit.frame, p.x, p.y, s, !!obj.sit.flip); return; }
  if (p.pose) { drawCharacter(ctx, p.look, p.pose === 'sit' ? 'sitside' : 'sitback', p.x, p.y, s, p.pose === 'sit' && p.dir === 'left'); return; }
  ctx.fillStyle = 'rgba(10,10,30,0.22)'; ctx.beginPath(); ctx.ellipse(p.x, p.y - 2, 30, 8, 0, 0, 7); ctx.fill();
  const f = frameFor(p.dir, p.moving, t, CONFIG.ANIM_FPS);
  drawCharacter(ctx, p.look, f.frame, p.x, p.y, s, f.flip);
}
function drawLabels(p) {
  ctx.font = '16px C64A, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.lineWidth = 5; ctx.strokeStyle = '#0a0608'; ctx.strokeText(p.name, p.x, p.y + 8);
  ctx.fillStyle = p.id === 'me' ? '#ffd25a' : '#ffffff'; ctx.fillText(p.name, p.x, p.y + 8);
  const b = p.bubble;
  if (!b || performance.now() - b.at > CONFIG.BUBBLE_MS) return;
  // chat: white text with a black outline over the head
  const lines = wrap(b.text, 18), lh = 22;
  const sitting = p.sit || p.pose ? 0.72 : 1;
  const top = p.y - spriteHeight() * CONFIG.CHAR_SCALE * sitting - 14 - lines.length * lh;
  ctx.font = '18px C64A, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.lineJoin = 'round'; ctx.lineWidth = 6; ctx.strokeStyle = '#0a0608'; ctx.fillStyle = '#ffffff';
  lines.forEach((l, i) => {
    const x = Math.max(ctx.measureText(l).width / 2 + 6, Math.min(CONFIG.WORLD - ctx.measureText(l).width / 2 - 6, p.x));
    ctx.strokeText(l, x, top + i * lh); ctx.fillText(l, x, top + i * lh);
  });
}
function wrap(text, n) {
  const words = text.split(/\s+/), out = []; let line = '';
  for (let w of words) {
    while (w.length > n) { if (line) { out.push(line); line = ''; } out.push(w.slice(0, n)); w = w.slice(n); }
    if ((line + ' ' + w).trim().length > n) { out.push(line); line = w; } else line = (line + ' ' + w).trim();
  }
  if (line) out.push(line);
  return out.slice(0, 4);
}

// head portrait for the Windoze start menu
function drawHead(cv) {
  const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
  const sc = cv.width / 70; drawCharacter(c, profile.look, 'd1', cv.width / 2, cv.height * 2.35, sc);
}
// drag any .drag-card by its top strip
document.querySelectorAll('.drag-card').forEach((card) => {
  const h = card.querySelector('.drag-handle'); let d = null;
  h.addEventListener('pointerdown', (e) => {
    const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(card.style.transform) || [0, 0, 0];
    d = { x: e.clientX - +m[1], y: e.clientY - +m[2] }; h.setPointerCapture(e.pointerId);
  });
  h.addEventListener('pointermove', (e) => { if (d) card.style.transform = `translate(${e.clientX - d.x}px, ${e.clientY - d.y}px)`; });
  const end = () => { d = null; }; h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
});

// ---------------- preview (character select) ----------------
const pv = $('preview'), pctx = pv.getContext('2d');
function renderPreview(t) {
  if ($('select').hidden) return;
  pctx.setTransform(1, 0, 0, 1, 0, 0); pctx.clearRect(0, 0, pv.width, pv.height);
  pctx.fillStyle = 'rgba(0,0,0,0.25)'; pctx.beginPath(); pctx.ellipse(90, 222, 42, 10, 0, 0, 7); pctx.fill();
  const f = frameFor('down', true, t, 6);
  drawCharacter(pctx, profile.look, f.frame, 90, 222, 1.0);
}

// ---------------- boot ----------------
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; frameDt = dt;
  const t = now / 1000;
  const pilot = !!(overlayObj && overlayObj.type === 'captain');
  NAV.tickShip(dt, pilot);
  updateShipSound(NAV.speedFrac(), NAV.ship.thrust && NAV.speedFrac() > 0, pilot);
  if (aboard !== lastAmbient) { lastAmbient = aboard; setAmbient(aboard); }
  if (pilot && now - lastShipSend > 250) { lastShipSend = now; net.shipState(NAV.shipState()); }
  if (now - lastShipSave > 1000) { lastShipSave = now; if (pilot || NAV.speedFrac() === 0) NAV.saveShip(); }
  update(dt); render(t); renderPreview(t);
  $('loc').textContent = aboard ? NAV.locationName() : '';
  $('room-name').textContent = aboard && ROOMS[me.room] ? ROOMS[me.room].name : '';
  requestAnimationFrame(loop);
}
(async function start() {
  await Promise.all([loadSpriteMeta(), loadRooms(), document.fonts.load('16px C64A').catch(() => {})]);
  layout();
  showSelect();
  requestAnimationFrame(loop);
})();
