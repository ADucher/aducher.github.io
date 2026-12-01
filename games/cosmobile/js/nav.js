// NAV: one shared ship flying over a rectangular map of the solar system.
// The ship always sits in the middle of the NAV screen; the map scrolls under it.
// The view shows 15% of the map's width. Hold the mouse/finger down to fly toward the pointer.
// Planet positions come from the clock, so every player sees the same sky.

export const MAP = { W: 20000, H: 12000 };          // sun at (0,0); map spans -W/2..W/2, -H/2..H/2
export const VIEW_FRAC = 0.15;
const MAX_SPEED = 950, ACCEL = 1400, DRAG = 1.6;     // world units / s
const OVAL = 0.58;                                   // orbits are ovals: height = 58% of width

// a = orbit size (half width), r = size on the map, p = seconds per orbit
export const BODIES = [
  { n: 'SUN', a: 0, r: 380, c: ['#fff6c0', '#ffd23f', '#ff8a1e', '#c4400c'] },
  { n: 'MERCURY', a: 900, r: 46, c: ['#d8d0c8', '#a89c90', '#6e645c'] },
  { n: 'VENUS', a: 1400, r: 82, c: ['#fff0c8', '#e8c27a', '#a8803e'] },
  { n: 'EARTH', a: 1950, r: 88, c: ['#9fd8ff', '#2e78e0', '#123c88'], land: '#4fb04a' },
  { n: 'MARS', a: 2600, r: 62, c: ['#ffb08a', '#d4502a', '#7e2410'] },
  { n: 'JUPITER', a: 4000, r: 235, c: ['#fbe6c8', '#d8a878', '#8c5a34'], bands: ['#b8804e', '#f4dcbc', '#c08a5a', '#e8c49c'] },
  { n: 'SATURN', a: 5400, r: 190, c: ['#fff2cc', '#e6c886', '#9c7c42'], bands: ['#d4b070', '#f4e2b0'], ring: true },
  { n: 'URANUS', a: 7000, r: 132, c: ['#d8fbff', '#86d8e4', '#3a8c9c'] },
  { n: 'NEPTUNE', a: 8600, r: 126, c: ['#a8c8ff', '#3c68e0', '#1a2e88'] },
];
BODIES.forEach((b, i) => { b.p = b.a ? 50 * Math.pow(b.a / 900, 1.1) : 1; b.phase = i * 1.7; });

const SAVE_KEY = 'cosmobile.ship.v1';
export const ship = (() => {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && isFinite(s.x)) return { ...s, vx: 0, vy: 0, thrust: false, at: 0 }; } catch (e) { /* ignore */ }
  return { x: 2350, y: 220, vx: 0, vy: 0, ang: -Math.PI / 2, thrust: false, at: 0 };
})();

let steer = null;           // {dx, dy, k} while the pilot holds down
export function setSteer(s) { steer = s; }

export function planetPos(b, now = Date.now() / 1000) {
  if (!b.a) return [0, 0];
  const t = b.phase + (2 * Math.PI * now) / b.p;
  return [Math.cos(t) * b.a, Math.sin(t) * b.a * OVAL];
}

export function nearest(now) {
  let best = null;
  for (const b of BODIES) {
    const [x, y] = planetPos(b, now), d = Math.hypot(x - ship.x, y - ship.y) - b.r;
    if (!best || d < best.d) best = { b, d, x, y };
  }
  return best;
}

export function speedFrac() { return Math.min(1, Math.hypot(ship.vx, ship.vy) / MAX_SPEED); }

export function locationName() {
  const n = nearest();
  if (n.d < 900) return n.b.n === 'SUN' ? 'NEAR THE SUN' : 'NEAR ' + n.b.n;
  return 'DEEP SPACE';
}

// physics: the pilot steers; everyone else coasts the last state they received
export function tickShip(dt, pilot) {
  const s = ship;
  if (pilot && steer) {
    const tx = steer.dx * MAX_SPEED * steer.k, ty = steer.dy * MAX_SPEED * steer.k;
    const ddx = tx - s.vx, ddy = ty - s.vy, dl = Math.hypot(ddx, ddy), step = ACCEL * dt;
    if (dl <= step) { s.vx = tx; s.vy = ty; } else { s.vx += (ddx / dl) * step; s.vy += (ddy / dl) * step; }
    s.thrust = true;
  } else if (pilot || Date.now() - s.at > 800) {
    const f = Math.exp(-DRAG * dt); s.vx *= f; s.vy *= f;
    if (Math.hypot(s.vx, s.vy) < 4) { s.vx = 0; s.vy = 0; }
    if (pilot) s.thrust = false;
  }
  s.x += s.vx * dt; s.y += s.vy * dt;
  if (!pilot && (fix.x || fix.y)) { const k = 1 - Math.exp(-6 * dt); s.x += fix.x * k; s.y += fix.y * k; fix.x *= 1 - k; fix.y *= 1 - k; if (Math.abs(fix.x) + Math.abs(fix.y) < 0.5) fix.x = fix.y = 0; }
  const hx = MAP.W / 2 - 150, hy = MAP.H / 2 - 150;
  if (Math.abs(s.x) > hx) { s.x = Math.sign(s.x) * hx; s.vx = 0; }
  if (Math.abs(s.y) > hy) { s.y = Math.sign(s.y) * hy; s.vy = 0; }
  if (Math.hypot(s.vx, s.vy) > 20) {
    const want = Math.atan2(s.vy, s.vx); let d = want - s.ang;
    d = Math.atan2(Math.sin(d), Math.cos(d)); s.ang += d * Math.min(1, dt * 8);
  }
}

// Other players get the pilot's ship ~4 times a second. Instead of jumping to it, the gap
// is closed smoothly over the next frames (velocity keeps the ship moving in between).
const fix = { x: 0, y: 0 };
export function receiveShip(st) {
  const ex = st.x - ship.x, ey = st.y - ship.y;
  Object.assign(ship, st, { x: ship.x, y: ship.y, at: Date.now() });
  if (Math.hypot(ex, ey) > 2000) { ship.x = st.x; ship.y = st.y; fix.x = fix.y = 0; } else { fix.x = ex; fix.y = ey; }
}
export function saveShip() { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ x: ship.x, y: ship.y, ang: ship.ang })); } catch (e) { /* ignore */ } }
export function shipState() { return { x: Math.round(ship.x), y: Math.round(ship.y), vx: Math.round(ship.vx), vy: Math.round(ship.vy), ang: +ship.ang.toFixed(3), thrust: ship.thrust }; }

// ---------- drawing ----------
// Planet sprites (assets/planets/). DISC = planet ball diameter / longest side of the image,
// so rings and sun flames stick out past the planet's size.
const DISC = { SUN: 0.724, VENUS: 0.994, MERCURY: 0.993, JUPITER: 0.995, EARTH: 0.968, MARS: 0.97, URANUS: 0.771, NEPTUNE: 0.986, SATURN: 0.69 };
const SPR = {};
for (const b of BODIES) { const i = new Image(); i.src = `assets/planets/${b.n.toLowerCase()}.png`; SPR[b.n] = i; }

export function drawBody(ctx, b, x, y, r) {
  const im = SPR[b.n];
  if (im && im.complete && im.naturalWidth) {
    if (b.n === 'SUN') {
      const g = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 2.2);
      g.addColorStop(0, 'rgba(255,190,60,0.35)'); g.addColorStop(1, 'rgba(255,120,20,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, 7); ctx.fill();
    }
    const side = (2 * r) / DISC[b.n], k = side / Math.max(im.naturalWidth, im.naturalHeight);
    const w = im.naturalWidth * k, h = im.naturalHeight * k;
    // spin: each body turns on its own speed (ringed planets stay level so their rings don't flip around)
    const spin = b.ring || b.n === 'URANUS' ? 0 : (Date.now() / 1000) * (0.6 / (1 + b.r / 120)) * (b.n === 'VENUS' ? -1 : 1);
    ctx.save(); ctx.translate(x, y); ctx.rotate(spin);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
    return;
  }
  ctx.save(); ctx.translate(x, y);
  const lw = Math.max(2, r * 0.05);
  if (b.n === 'SUN') {
    const g = ctx.createRadialGradient(0, 0, r * 0.8, 0, 0, r * 2.4);
    g.addColorStop(0, 'rgba(255,190,60,0.45)'); g.addColorStop(1, 'rgba(255,120,20,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 2.4, 0, 7); ctx.fill();
  }
  if (b.ring) ring(ctx, r, lw, true);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.save(); ctx.clip();
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.05);
  b.c.forEach((col, i) => g.addColorStop(i / (b.c.length - 1), col));
  ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2);
  if (b.bands) b.bands.forEach((col, i) => { ctx.fillStyle = col; ctx.globalAlpha = 0.55; ctx.fillRect(-r, -r * 0.62 + i * r * 0.36, r * 2, r * 0.16); });
  ctx.globalAlpha = 1;
  if (b.land) { ctx.fillStyle = b.land; for (const [lx, ly, lr] of [[-0.3, -0.2, 0.32], [0.35, 0.25, 0.26], [0.05, 0.55, 0.18]]) { ctx.beginPath(); ctx.ellipse(lx * r, ly * r, lr * r, lr * r * 0.7, 0.5, 0, 7); ctx.fill(); } }
  const sh = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.4, 0, 0, r);
  sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(10,0,30,0.45)');
  ctx.fillStyle = sh; ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();
  ctx.lineWidth = lw; ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
  if (b.ring) ring(ctx, r, lw, false);
  ctx.restore();
}
function ring(ctx, r, lw, back) {
  ctx.save(); ctx.rotate(-0.35);
  ctx.beginPath(); ctx.ellipse(0, 0, r * 1.9, r * 0.5, 0, back ? Math.PI : 0, back ? Math.PI * 2 : Math.PI);
  ctx.lineWidth = r * 0.22; ctx.strokeStyle = '#000'; ctx.stroke();
  ctx.lineWidth = r * 0.14; ctx.strokeStyle = '#e6cf98'; ctx.stroke();
  ctx.restore();
}

// Arcade-style fighter sprite (assets/ship.png, nose pointing up), drawn crisp and rotated.
const SHIP = new Image(); SHIP.src = 'assets/ship.png';
function drawShip(ctx, ang, thrust, t, k) {
  ctx.save(); ctx.rotate(ang + Math.PI / 2); ctx.scale(k, k);
  const px = 3, w = 17 * px, h = 16 * px;
  if (thrust) {   // two flames, centered on the tail with a small gap between them
    const L = 5 + Math.round(Math.abs(Math.sin(t * 30)) * 3), y0 = h / 2 - 2 * px;
    for (const side of [-1, 1]) for (let i = 0; i < L; i++) {
      ctx.fillStyle = i < 2 ? '#fff3a0' : i < L - 2 ? '#ffb020' : '#ff5a1e';
      const wdt = i < L - 2 ? 2 : 1, cx = side * 1.5 * px;
      ctx.fillRect(cx - (wdt * px) / 2, y0 + i * px, wdt * px, px);
    }
  }
  if (SHIP.complete && SHIP.naturalWidth) { ctx.imageSmoothingEnabled = false; ctx.drawImage(SHIP, -w / 2, -h / 2, w, h); }
  ctx.restore();
}

const hash = (x, y, n) => { const s = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453; return s - Math.floor(s); };

export function openNav(panel) {
  panel.innerHTML = `<canvas style="position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair;display:block"></canvas>`;
  const cv = panel.querySelector('canvas'), ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, raf = 0, held = null;
  const fit = () => { dpr = Math.min(devicePixelRatio || 1, 2); W = panel.clientWidth; H = panel.clientHeight; cv.width = W * dpr; cv.height = H * dpr; };
  const ro = new ResizeObserver(fit); ro.observe(panel); fit();

  const aim = (e) => {
    const r = cv.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2, l = Math.hypot(dx, dy) || 1;
    setSteer({ dx: dx / l, dy: dy / l, k: Math.min(1, l / (Math.min(r.width, r.height) * 0.38)) });
  };
  cv.addEventListener('pointerdown', (e) => { held = e.pointerId; cv.setPointerCapture(e.pointerId); aim(e); });
  cv.addEventListener('pointermove', (e) => { if (held === e.pointerId) aim(e); });
  const up = () => { held = null; setSteer(null); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  const draw = () => {
    raf = requestAnimationFrame(draw);
    const now = Date.now() / 1000, sc = W / (MAP.W * VIEW_FRAC);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const toS = (x, y) => [(x - ship.x) * sc + W / 2, (y - ship.y) * sc + H / 2];
    drawSky(ctx, W, H, sc, now, true);
    // bodies + labels
    ctx.font = '12px C64A, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round';
    for (const b of BODIES) {
      const [wx, wy] = planetPos(b, now), [sx, sy] = toS(wx, wy), r = b.r * sc;
      if (sx < -r * 3 || sx > W + r * 3 || sy < -r * 3 || sy > H + r * 3) continue;
      ctx.lineWidth = 4; ctx.strokeStyle = '#000'; const ly = sy + r * (b.n === 'SUN' ? 1.4 : b.n === 'URANUS' ? 1.3 : 1) + 6; ctx.strokeText(b.n, sx, ly); ctx.fillStyle = '#fff'; ctx.fillText(b.n, sx, ly);
    }
    // ship, always in the middle
    ctx.save(); ctx.translate(W / 2, H / 2); drawShip(ctx, ship.ang, ship.thrust, now, Math.max(0.8, Math.min(1.4, W / 420))); ctx.restore();
    // HUD
    ctx.textAlign = 'left'; ctx.font = '13px C64A, monospace';
    const loc = locationName(); ctx.lineWidth = 4; ctx.strokeText(loc, 12, 12); ctx.fillStyle = '#ffd23f'; ctx.fillText(loc, 12, 12);
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(12, 32, 90, 8); ctx.fillStyle = '#5ad0ff'; ctx.fillRect(12, 32, 90 * speedFrac(), 8); ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.strokeRect(12, 32, 90, 8);
  };
  draw();
  panel._cleanup = () => { cancelAnimationFrame(raf); ro.disconnect(); setSteer(null); };
}

// Space under the ship, same map as NAV: background, stars, map edge, (orbits), planets.
function drawSky(ctx, W, H, sc, now, nav) {
  const toS = (x, y) => [(x - ship.x) * sc + W / 2, (y - ship.y) * sc + H / 2];
  ctx.fillStyle = '#020108'; ctx.fillRect(0, 0, W, H);
  const [mx0, my0] = toS(-MAP.W / 2, -MAP.H / 2), [mx1, my1] = toS(MAP.W / 2, MAP.H / 2);
  ctx.fillStyle = '#0a0620'; ctx.fillRect(mx0, my0, mx1 - mx0, my1 - my0);
  const vw = W / sc, vh = H / sc, C = 400, k = nav ? 1 : Math.max(0.6, W / 520);
  for (let cx = Math.floor((ship.x - vw / 2) / C); cx <= Math.floor((ship.x + vw / 2) / C); cx++)
    for (let cy = Math.floor((ship.y - vh / 2) / C); cy <= Math.floor((ship.y + vh / 2) / C); cy++)
      for (let i = 0; i < 4; i++) {
        const wx = (cx + hash(cx, cy, i)) * C, wy = (cy + hash(cy, cx, i + 9)) * C;
        if (Math.abs(wx) > MAP.W / 2 || Math.abs(wy) > MAP.H / 2) continue;
        const [sx, sy] = toS(wx, wy), z = hash(cx, cy, i + 20);
        ctx.fillStyle = z > 0.85 ? '#ffe2b0' : z > 0.6 ? '#a8c0ff' : '#ffffff'; ctx.globalAlpha = 0.35 + z * 0.65;
        const s = (z > 0.9 ? 2.5 : 1.5) * k; ctx.fillRect(sx, sy, s, s);
      }
  ctx.globalAlpha = 1;
  if (nav) {
    ctx.strokeStyle = '#ef7a22'; ctx.lineWidth = 3; ctx.setLineDash([12, 8]); ctx.strokeRect(mx0, my0, mx1 - mx0, my1 - my0); ctx.setLineDash([]);
    const [ox, oy] = toS(0, 0);
    ctx.strokeStyle = 'rgba(180,150,255,0.22)'; ctx.lineWidth = 1.5;
    for (const b of BODIES) if (b.a) { ctx.beginPath(); ctx.ellipse(ox, oy, b.a * sc, b.a * OVAL * sc, 0, 0, 7); ctx.stroke(); }
  }
  for (const b of BODIES) {
    const [wx, wy] = planetPos(b, now), [sx, sy] = toS(wx, wy), r = b.r * sc;
    if (sx < -r * 3 || sx > W + r * 3 || sy < -r * 3 || sy > H + r * 3) continue;
    drawBody(ctx, b, sx, sy, r);
  }
}

// The hub's floor window is a lens under the ship: it shows the same view as NAV (no labels, no ship).
export function drawWindowPlanet(o, w, h) {
  drawSky(o, w, h, w / (MAP.W * VIEW_FRAC), Date.now() / 1000, false);
}
