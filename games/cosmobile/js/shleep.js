import { connectCloud } from './cloud.js';
import { sfxJump } from './sfx.js';
// SHLEEP: counting-sheep minigame, opened by climbing into a bunk.
// Tap / click / space to jump over fences. Winged alarm clocks fly at jump height: stay on the ground and let them pass.
// Every obstacle you get past counts one sheep. Top 3 scores ever show on the TOP SHLEEP screen in the bunks.

const VW = 160, VH = 120, GROUND = 99;
const BOARD_KEY = 'cosmobile.shleep.v2';   // bump the number to wipe all high scores
try { localStorage.removeItem('cosmobile.shleep.v1'); } catch (e) { /* ignore */ }

// ---------- pixel art (hand placed) ----------
const PAL = {
  M: '#fff3c0', m: '#e8c870', K: '#0a0608', W: '#ffffff', w: '#d8d4e4', v: '#b0aac4', F: '#3a3046', f: '#5a4c6a', E: '#ffffff', P: '#ff9ab0',
  B: '#7a4a24', b: '#a8693a', n: '#cf8f55', R: '#e0302a', r: '#a81a14', Y: '#ffd23f', y: '#c49a10', G: '#ffffff', g: '#c8d8ff', S: '#9aa0b0',
};
const body = [
  '....KKKKKK.......',
  '...KWWWWWWKK.....',
  '..KWWWWWWWWWK.KK.',
  '.KWWWWWWWWWWKKFFK',
  '.KWWWWWWWWWWKFEFK',
  'KWWWWWWWWWWWKFFFK',
  'KwWWWWWWWWWWWKPK.',
  'KwwWWWWWWWWWwK...',
  '.KwwwvwwwvwwK....',
  '..KKKKKKKKKK.....',
];
const SHEEP = {
  run0: body.concat(['..KF.KF..KF.KF...', '..KF..KF.KF..KF..', '..KK..KK.KK..KK..']),
  run1: body.concat(['...KF.KF.KF.KF...', '...KF.KF..KFKF...', '...KK.KK..KKKK...']),
  jump: body.concat(['.KF..KF..KF..KF..', 'KF...KF...KF..KF.', 'K.....K....K...K.']),
  crash: [
    '....KKKKKK.......',
    '...KWWWWWWKK.....',
    '..KWWWWWWWWWK.KK.',
    '.KWWWWWWWWWWKKFFK',
    '.KWWWWWWWWWWKFKFK',
    'KWWWWWWWWWWWKKFKK',
    'KwWWWWWWWWWWWKFK.',
    'KwwWWWWWWWWWwK...',
    '.KwwwvwwwvwwK....',
    '..KKKKKKKKKK.....',
    '..KFKFKF.KFKFKF..',
    '..KKKKKK.KKKKKK..',
    '.................',
  ],
};
const FENCE = [
  '.KK....KK.',
  'KnbK..KnbK',
  'KnbKKKKnbK',
  'KnbnnnnnbK',
  'KbBBBBBBbK',
  'KnbKKKKnbK',
  'KnbK..KnbK',
  'KnbKKKKnbK',
  'KnbnnnnnbK',
  'KbBBBBBBbK',
  'KnbKKKKnbK',
  'KnbK..KnbK',
  'KnbK..KnbK',
  'KKKK..KKKK',
];
const CLOCK_BODY = [
  '..KK......KK..',
  '.KYYK....KYYK.',
  '.KYyKKKKKKyYK.',
  '..KKRRRRRRKK..',
  '..KRGGGGGGrK..',
  '.KRGGGKGGGGrK.',
  '.KRGGGKGGGGrK.',
  '.KRGGGKKKGGrK.',
  '.KRGGGGGGGGrK.',
  '..KRGGGGGGrK..',
  '..KKrrrrrrKK..',
  '..K.KK..KK.K..',
];
const MOON = [
  '...MMMM...',
  '..MMMm....',
  '.MMMm.....',
  'MMMm......',
  'MMMm......',
  'MMMm......',
  'MMMm......',
  '.MMMm.....',
  '..MMMMm...',
  '...MMMM...',
];
const WING_UP = ['K...', 'GK..', 'gGK.', '.gGK'];
const WING_DOWN = ['.gGK', 'gGK.', 'GK..', 'K...'];

function sprite(rows, flip = false) {
  const h = rows.length, w = rows[0].length, c = document.createElement('canvas');
  c.width = w; c.height = h; const x = c.getContext('2d');
  rows.forEach((r, j) => [...r].forEach((ch, i) => { if (PAL[ch]) { x.fillStyle = PAL[ch]; x.fillRect(flip ? w - 1 - i : i, j, 1, 1); } }));
  return c;
}
const SPR = {
  run0: sprite(SHEEP.run0), run1: sprite(SHEEP.run1), jump: sprite(SHEEP.jump), crash: sprite(SHEEP.crash),
  fence: sprite(FENCE), moon: sprite(MOON), clock: sprite(CLOCK_BODY),
  wingUpL: sprite(WING_UP, true), wingUpR: sprite(WING_UP), wingDnL: sprite(WING_DOWN, true), wingDnR: sprite(WING_DOWN),
};

// ---------- leaderboard (top 3 ever) ----------
// Online: shared by everyone (cosmo/shleep in the database). Offline: this browser only.
let bc = null; try { bc = new BroadcastChannel('cosmobile-shleep'); } catch (e) { /* no channel */ }
const readLocal = () => { try { return JSON.parse(localStorage.getItem(BOARD_KEY)) || []; } catch (e) { return []; } };
const norm = (v) => (v ? Object.values(v) : []).filter((e) => e && e.name && e.score > 0);
let board = readLocal(), cloud = null;
connectCloud().then((db) => { cloud = db; if (db) db.on('cosmo/shleep', (v) => { board = norm(v); }); });
if (bc) bc.onmessage = () => { if (!cloud) board = readLocal(); };
export function readBoard() { return board; }
const addScore = (b, e) => { b = b.concat(e); b.sort((p, q) => q.score - p.score || p.at - q.at); return b.slice(0, 3); };
function submit(name, score) {
  if (!score) return false;
  const entry = { name, score, at: Date.now() }, top = addScore(board, entry), made = top.includes(entry);
  if (cloud) { board = top; cloud.transaction('cosmo/shleep', (cur) => addScore(norm(cur), entry)); return made; }
  board = top;
  try { localStorage.setItem(BOARD_KEY, JSON.stringify(top)); } catch (e) { /* ignore */ }
  if (bc) bc.postMessage(1);
  return made;
}

// TOP SHLEEP wall screen in the bunks (world coordinates of the 3 rows)
export function drawBoard(ctx) {
  const b = readBoard(), K = 1024 / 1254;
  ctx.save(); ctx.font = '15px C64A, monospace'; ctx.textBaseline = 'middle';
  [160, 201, 240].forEach((y, i) => {
    const e = b[i]; if (!e) return;
    ctx.fillStyle = '#ffd23f'; ctx.textAlign = 'left'; ctx.fillText(e.name, 362 * K, y * K);
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'right'; ctx.fillText(String(e.score), 612 * K, y * K);
  });
  ctx.restore();
}

// ---------- the game ----------
export function openShleep(panel, api) {
  panel.innerHTML = '<canvas style="position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated;touch-action:none;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;outline:none;cursor:pointer;display:block"></canvas>';
  const cv = panel.querySelector('canvas'), ctx = cv.getContext('2d');
  let S = 1, ox = 0, oy = 0;
  const fit = () => {
    const W = panel.clientWidth, H = panel.clientHeight, d = Math.min(devicePixelRatio || 1, 2);
    cv.width = W * d; cv.height = H * d; S = Math.max(1, Math.floor(Math.min(cv.width / VW, cv.height / VH) * 4) / 4);
    ox = Math.round((cv.width - VW * S) / 2); oy = Math.round((cv.height - VH * S) / 2);
  };
  const ro = new ResizeObserver(fit); ro.observe(panel); fit();

  const stars = Array.from({ length: 60 }, (_, i) => ({ x: (i * 73) % VW, y: (i * 37) % 72, p: i * 1.3 }));
  let st, best = Math.max(0, ...readBoard().filter((e) => e.name === api.name).map((e) => e.score));
  const reset = (mode) => { st = { mode, t: 0, x: 0, speed: 70, y: 0, vy: 0, obs: [], next: 120, score: 0, made: false, flash: 0 }; };
  reset('ready');

  const jump = () => {
    if (st.mode === 'ready') { reset('play'); st.vy = -150; sfxJump(); return; }
    if (st.mode === 'over') { if (st.t > 0.6) reset('ready'); return; }
    if (st.y === 0) { st.vy = -150; sfxJump(); }
  };
  let holding = false;   // hold = float, let go = drop faster
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); holding = true; jump(); });
  const release = () => { holding = false; };
  cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release); cv.addEventListener('pointerleave', release);
  const key = (e) => { if ((e.code === 'Space' || e.code === 'ArrowUp') && document.activeElement?.id !== 'chat-input') { e.preventDefault(); if (!e.repeat) { holding = true; jump(); } } };
  const keyUp = (e) => { if (e.code === 'Space' || e.code === 'ArrowUp') holding = false; };
  addEventListener('keydown', key); addEventListener('keyup', keyUp);

  const SX = 26, SW = 17, SH = 13;
  const spawn = () => {
    const last = st.obs[st.obs.length - 1];
    const clock = st.score > 2 && Math.random() < 0.35;
    st.obs.push(clock ? { k: 'clock', x: VW + 10, y: GROUND - SH - 15, w: 14, h: 12, done: false } : { k: 'fence', x: VW + 10, y: GROUND - 14, w: 10, h: 14, done: false });
    const gap = 70 + Math.random() * 90 + (clock || last?.k === 'clock' ? 50 : 0);
    st.next = gap;
  };

  const step = (dt) => {
    st.t += dt;
    if (st.mode !== 'play') return;
    st.speed = Math.min(170, 70 + st.score * 3);
    const dx = st.speed * dt; st.x += dx;
    // holding: light, floaty gravity. Let go: the sheep drops fast.
    st.vy += (holding ? (Math.abs(st.vy) < 35 ? 130 : 260) : 650) * dt; st.y = Math.min(0, st.y + st.vy * dt); if (st.y === 0) st.vy = 0;
    st.next -= dx; if (st.next <= 0) spawn();
    const sx0 = SX + 2, sx1 = SX + SW - 2, sy1 = GROUND + st.y, sy0 = sy1 - SH + 2;
    for (const o of st.obs) {
      o.x -= dx * (o.k === 'clock' ? 1.15 : 1);
      if (o.x + o.w < sx0 && !o.done) { o.done = true; st.score++; st.flash = 0.25; }
      if (o.x < sx1 && o.x + o.w > sx0 && o.y < sy1 && o.y + o.h > sy0) {
        st.mode = 'over'; st.t = 0; best = Math.max(best, st.score); st.made = submit(api.name, st.score);
      }
    }
    st.obs = st.obs.filter((o) => o.x > -20);
    st.flash = Math.max(0, st.flash - dt);
  };

  const text = (s, x, y, col = '#fff', size = 8, align = 'center') => {
    ctx.font = `${size * S}px C64A, monospace`; ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, S * 1.6); ctx.lineJoin = 'round'; ctx.strokeStyle = '#0a0608';
    ctx.strokeText(s, ox + x * S, oy + y * S); ctx.fillStyle = col; ctx.fillText(s, ox + x * S, oy + y * S);
  };
  const px = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(ox + Math.round(x * S), oy + Math.round(y * S), Math.ceil(w * S), Math.ceil(h * S)); };
  const img = (im, x, y) => ctx.drawImage(im, ox + Math.round(x) * S, oy + Math.round(y) * S, im.width * S, im.height * S);

  const draw = () => {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#05030b'; ctx.fillRect(0, 0, cv.width, cv.height);
    const T = st.t, scroll = st.x;
    // sky bands
    ['#120a2e', '#1a1040', '#24165a', '#2e1c6a', '#3a2474'].forEach((c, i) => px(c, 0, i * 18, VW, 18));
    px('#3a2474', 0, 90, VW, 9);
    for (const s of stars) { const on = Math.sin(T * 2 + s.p) > -0.6; if (on) px(s.p % 3 < 1 ? '#ffe2b0' : '#ffffff', (s.x - scroll * 0.05 + VW * 10) % VW, s.y, 1, 1); }
    // moon
    img(SPR.moon, 128, 14);
    // hills (parallax)
    for (let i = -1; i < 7; i++) { const hx = ((i * 48 - scroll * 0.25) % 336 + 336) % 336 - 48; px('#1c1236', hx, 78, 40, 21); px('#1c1236', hx + 6, 72, 28, 6); px('#1c1236', hx + 12, 68, 16, 4); }
    // ground
    px('#2f6b2a', 0, GROUND, VW, 3); px('#1f4a1d', 0, GROUND + 3, VW, VH - GROUND);
    for (let i = 0; i < 30; i++) { const gx = ((i * 14 - scroll) % 210 + 210) % 210 - 5; px('#3f8a37', gx, GROUND, 3, 1); px('#173a16', gx + 6, GROUND + 7 + (i % 3) * 5, 2, 1); }
    // obstacles
    for (const o of st.obs) {
      if (o.k === 'fence') img(SPR.fence, o.x, o.y);
      else {
        const up = Math.floor(T * 10) % 2 === 0;
        img(up ? SPR.wingUpL : SPR.wingDnL, o.x - 3, o.y + 2); img(up ? SPR.wingUpR : SPR.wingDnR, o.x + 13, o.y + 2);
        img(SPR.clock, o.x, o.y + (up ? -1 : 0));
      }
    }
    // sheep
    const fr = st.mode === 'over' ? SPR.crash : st.y < 0 ? SPR.jump : (st.mode === 'play' && Math.floor(T * 10) % 2) ? SPR.run1 : SPR.run0;
    px('rgba(0,0,0,0.35)', SX + 2, GROUND, SW - 4, 2);
    img(fr, SX, GROUND - SH + st.y);
    if (st.mode === 'over') { const a = T * 6; for (let i = 0; i < 3; i++) px('#ffd23f', SX + 12 + Math.cos(a + i * 2.1) * 6, GROUND - SH - 4 + Math.sin(a + i * 2.1) * 2, 2, 2); }
    // HUD
    text('SHEEP ' + st.score, 6, 8, st.flash > 0 ? '#ffd23f' : '#ffffff', 8, 'left');
    text('BEST ' + best, VW - 6, 8, '#a8c0ff', 8, 'right');
    if (st.mode === 'ready') { text('SHLEEP', VW / 2, 34, '#ffd23f', 16); text('TAP TO JUMP', VW / 2, 52, '#ffffff', 8); text("DON'T JUMP INTO THE CLOCKS", VW / 2, 63, '#ff9ab0', 6); }
    if (st.mode === 'over') {
      text('WAKE UP!', VW / 2, 26, '#ff5a4a', 14); text(st.score + ' SHEEP COUNTED', VW / 2, 41, '#ffffff', 7);
      if (st.made) text('NEW TOP SHLEEP!', VW / 2, 51, '#ffd23f', 7);
      readBoard().forEach((e, i) => text(`${i + 1}. ${e.name}  ${e.score}`, VW / 2, 62 + i * 8, '#ffffff', 6));
      if (st.t > 0.6) text('TAP TO PLAY AGAIN', VW / 2, 110, '#a8c0ff', 6);
    }
  };

  let raf = 0, last = performance.now();
  const loop = (now) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.033, (now - last) / 1000); last = now; step(dt); draw(); };
  raf = requestAnimationFrame(loop);
  panel._state = () => st;
  panel._cleanup = () => { cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('keydown', key); removeEventListener('keyup', keyUp); };
}
