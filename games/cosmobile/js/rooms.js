// Rooms come from assets/rooms/rooms.json (built from the room art):
//   bg        background image (1024x1024 world)
//   floor     walkable polygon
//   doors     {id, to, label, polys, stand, hl}     click -> walk to stand -> change room
//   exits     {to, poly}                            walking into it -> change room
//   objects   {id, type, label, polys, stand, sit, hl, lump}  computers, stools, beds, captain's chair, teleporter
//   fg        {src, x, y, w, h, sortY}              cut-out foreground pieces (players walk behind them)
//   windows   {src, x, y, w, h, mode, dir}          window glass masks for the moving stars (stars.js)
//   arrive    where you appear when coming from the hub
// hl = the white hover outline image for that thing.
import { makeField } from './stars.js';
export const ROOMS = {};

export async function loadRooms() {
  const data = await (await fetch('assets/rooms/rooms.json')).json();
  Object.assign(ROOMS, data);
  try { const L = await (await fetch('assets/rooms/lights.json')).json(); for (const k in L) if (data[k]) data[k].lights = L[k]; } catch (e) { /* no lights */ }
  for (const [id, r] of Object.entries(ROOMS)) {
    r.id = id;
    r.img = loadImg(r.bg);
    for (const f of r.fg) f.img = loadImg(f.src);
    for (const w of r.windows || []) { w.img = loadImg(w.src); w.field = makeField(w); }
  }
  return ROOMS;
}

function loadImg(src) { const i = new Image(); i.src = src; return i; }
export const ready = (img) => img && img.complete && img.naturalWidth > 0;

export function hit(p, thing) { return thing.polys.some((poly) => inPoly(p, poly)); }

export function inPoly([x, y], pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

export function clampToPoly(p, pts) {
  if (inPoly(p, pts)) return p;
  let best = null, bd = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    const q = [a[0] + dx * t, a[1] + dy * t]; const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
    if (d < bd) { bd = d; best = q; }
  }
  const cx = pts.reduce((s, q) => s + q[0], 0) / pts.length, cy = pts.reduce((s, q) => s + q[1], 0) / pts.length;
  return [best[0] + (cx - best[0]) * 0.03, best[1] + (cy - best[1]) * 0.03];
}

// Bed occupied: the sleeping sprite over the mattress, with Zs floating up.
const SLEEP = loadImg('assets/props/sleep_lump.png');
const ZS = [0, 1, 2].map((i) => loadImg(`assets/props/z${i}.png`));
export function drawLump(ctx, [x, bottom, w], t) {
  if (ready(SLEEP)) { const h = w * SLEEP.naturalHeight / SLEEP.naturalWidth; ctx.drawImage(SLEEP, x, bottom - h, w, h); }
  for (let i = 0; i < 3; i++) {
    const z = ZS[i]; if (!ready(z)) continue;
    const p = ((t * 0.45 + i / 3) % 1), s = 10 + i * 4 + p * 6;
    ctx.globalAlpha = Math.sin(p * Math.PI);
    ctx.drawImage(z, x + w * 0.55 + p * 26 + Math.sin(t * 2 + i) * 3, bottom - w * 0.3 - p * 55, s, s);
  }
  ctx.globalAlpha = 1;
}

// Glowing, gently flashing lights. Each light pulses on its own rhythm and sometimes flickers.
export function drawLights(ctx, room, t) {
  if (!room.lights) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  room.lights.forEach(([x, y, s], i) => {
    const ph = i * 2.399, sp = 1.4 + (i % 5) * 0.35;
    let k = 0.55 + 0.3 * Math.sin(t * sp + ph);
    const f = Math.sin(t * 13 + ph * 7) * Math.sin(t * 2.1 + ph);   // rare quick flicker
    if (f > 0.93) k *= 0.35;
    const R = s * 1.9, g = ctx.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, `rgba(255,210,120,${0.55 * k})`); g.addColorStop(0.35, `rgba(255,170,60,${0.28 * k})`); g.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill();
  });
  ctx.restore();
}
