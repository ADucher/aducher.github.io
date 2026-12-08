// KOSGA 3D solar system (Phase 5.3 / 5.5), drawn on a <canvas> without a library.
// Bodies: black with white outlines. Orbits: thin lines. Territories: rings, spheres, regions, trade routes,
// coloured by owner. Camera: drag to rotate (or pan in top view), scroll / pinch to zoom, click to pick.
import { layout, orbitPath, distOf, sizeOf, placeable } from './orbits.js';

const D2R = Math.PI / 180;
// Small moons (no size on record, or under 100 km) are drawn as dots, without orbit line or label unless in focus.
const minor = (s) => s.kind !== 'star' && s.kind !== 'station' && !(s.radius_km >= 100);

export class System3D {
  constructor(canvas, opts = {}) {
    Object.assign(this, {
      canvas, states: new Map(), titles: new Map(), t: 0, items: [], itemStyle: () => null, focus: null,
      yaw: 20, pitch: 35, dist: 260, top: false, pan: [0, 0],
      layers: { orbits: true, labels: true, territories: true, spheres: true, routes: true },
      onPick: null, selected: null, draft: null,
    }, opts);
    this.ctx = canvas.getContext('2d');
    this.#interact();
    new ResizeObserver(() => this.render()).observe(canvas);
  }

  // ---------- projection ----------
  #setup() {
    const c = this.canvas, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.dpr = dpr; this.f = Math.min(w, h) * 0.9;
    this.L = layout(this.states, this.t);
    const T = (this.focus && this.L.get(this.focus)?.p) || [0, 0, 0];
    this.T = [T[0] + this.pan[0], T[1] + this.pan[1], T[2]];
    const pitch = (this.top ? 90 : this.pitch) * D2R, yaw = this.yaw * D2R;
    this.cy_ = Math.cos(yaw); this.sy_ = Math.sin(yaw); this.cp = Math.cos(pitch); this.sp = Math.sin(pitch);
  }
  // world [x,y,z] -> { x, y, s (pixels per unit), d (depth) } or null when behind the camera
  project(p) {
    const vx = p[0] - this.T[0], vy = p[1] - this.T[1], vz = p[2] - this.T[2];
    const x1 = vx * this.cy_ + vy * this.sy_, y1 = -vx * this.sy_ + vy * this.cy_;
    const up = y1 * this.sp + vz * this.cp, depth = -y1 * this.cp + vz * this.sp;
    const z = this.dist - depth; if (z <= this.dist * 0.02) return null;
    const s = this.f / z;
    return { x: this.canvas.width / 2 + x1 * s, y: this.canvas.height / 2 - up * s, s, d: depth };
  }
  // screen pixel -> world point on the horizontal plane z = z0 (for drawing regions in the editor)
  unprojectToPlane(px, py, z0 = 0) {
    this.#setup();
    const X = (px - this.canvas.width / 2) / this.f, Y = (this.canvas.height / 2 - py) / this.f;
    // camera ray: point = cam + k * dir, in camera frame (x1, up, depth) with cam at depth = dist
    const dir = [X, Y, -1], cam = [0, 0, this.dist];
    // camera frame -> world: x1, up, depth -> (vx, vy, vz)
    const toWorld = ([x1, up, dp]) => {
      const y1 = up * this.sp - dp * this.cp, vz = up * this.cp + dp * this.sp;
      return [x1 * this.cy_ - y1 * this.sy_ + this.T[0], x1 * this.sy_ + y1 * this.cy_ + this.T[1], vz + this.T[2]];
    };
    const o = toWorld(cam), d0 = toWorld(dir), d = [d0[0] - this.T[0], d0[1] - this.T[1], d0[2] - this.T[2]];
    if (Math.abs(d[2]) < 1e-9) return null;
    const k = (z0 - o[2]) / d[2]; if (k <= 0) return null;
    return [o[0] + k * d[0], o[1] + k * d[1]];
  }
  pos(id) { return this.L?.get(id)?.p || null; }
  // camera distance that shows a body and everything orbiting it (whole system when id is null)
  fitTo(id) {
    this.focus = id || null; this.pan = [0, 0];
    const L = layout(this.states, this.t), b = id && L.get(id);
    if (!b) { this.dist = 260; return; }
    let ext = b.size * 3;
    for (const c of L.values()) if (c.parent === id) ext = Math.max(ext, c.dist + c.size);
    this.dist = ext * 3.2;
  }

  // ---------- drawing ----------
  render() {
    if (!this.canvas.clientWidth) return;
    this.#setup();
    const ctx = this.ctx, c = this.canvas, dpr = this.dpr, L = this.L;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height);
    ctx.lineJoin = 'round';
    this.hits = [];
    // reference plane grid around the target
    ctx.strokeStyle = '#1c1c1c'; ctx.lineWidth = 1;
    for (const r of [25, 50, 75, 100]) this.#poly(this.#circle([0, 0, 0], r, 72), true);
    // territories
    if (this.layers.territories) for (const it of this.items) this.#item(it);
    if (this.draft) this.#item(this.draft, true);
    // orbits
    if (this.layers.orbits) {
      for (const [id, b] of L) {
        if (!b.parent) continue;
        const s = this.states.get(id), P = L.get(b.parent).p;
        if (minor(s) && b.parent !== this.focus && id !== this.selected) continue;   // small moons: dots until their planet is in focus
        const focusLine = this.focus && (id === this.focus || b.parent === this.focus);
        if (minor(s)) { ctx.strokeStyle = id === this.selected ? '#777' : '#1e1e1e'; ctx.lineWidth = dpr; this.#poly(orbitPath(s.orbit, 40).map(([x, y, z]) => [P[0] + x * b.dist, P[1] + y * b.dist, P[2] + z * b.dist]), true); continue; }
        ctx.strokeStyle = focusLine ? '#777' : b.depth > 1 ? '#262626' : '#444'; ctx.lineWidth = dpr * (focusLine ? 1.2 : 1);
        this.#poly(orbitPath(s.orbit, b.depth > 1 ? 40 : 96).map(([x, y, z]) => [P[0] + x * b.dist, P[1] + y * b.dist, P[2] + z * b.dist]), true);
      }
    }
    // bodies, far first
    const drawn = [...L].map(([id, b]) => ({ id, b, q: this.project(b.p) })).filter((x) => x.q).sort((a, b) => a.q.d - b.q.d);
    ctx.font = `${11 * dpr}px "Departure Mono", monospace`;
    for (const { id, b, q } of drawn) {
      const s = this.states.get(id), small = minor(s), r = small ? 1.3 * dpr : Math.max(1.8 * dpr, b.size * q.s);
      if (small) {
        ctx.fillStyle = id === this.selected ? '#fff' : '#8a8a8a'; ctx.fillRect(q.x - r, q.y - r, 2 * r, 2 * r);
        this.hits.push({ body: id, x: q.x, y: q.y, r: 5 * dpr });
        const Pp = this.project(L.get(b.parent).p), far = Pp ? Math.hypot(Pp.x - q.x, Pp.y - q.y) > 60 * dpr : false;
        if (this.layers.labels && id === this.selected && far !== null) {
          ctx.fillStyle = '#7a7a7a'; ctx.fillText((this.titles.get(id) || id).toUpperCase(), q.x + 4 * dpr, q.y - 3 * dpr);
        }
        continue;
      }
      ctx.fillStyle = '#000'; ctx.strokeStyle = '#f2f2f2'; ctx.lineWidth = (s.kind === 'star' ? 1.6 : 1) * dpr;
      if (s.kind === 'station') { ctx.strokeRect(q.x - r, q.y - r, 2 * r, 2 * r); }
      else { ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, 2 * Math.PI); ctx.fill(); ctx.stroke(); }
      if (id === this.selected) { ctx.beginPath(); ctx.arc(q.x, q.y, r + 5 * dpr, 0, 2 * Math.PI); ctx.setLineDash([3 * dpr, 3 * dpr]); ctx.stroke(); ctx.setLineDash([]); }
      this.hits.push({ body: id, x: q.x, y: q.y, r: Math.max(r, 7 * dpr) });
      if (this.layers.labels) {
        const P = b.parent ? this.project(L.get(b.parent).p) : null;
        const sep = P ? Math.hypot(P.x - q.x, P.y - q.y) : 999;
        if (b.depth <= 1 || sep > 40 * dpr || id === this.focus || id === this.selected) {
          ctx.fillStyle = b.depth <= 1 ? '#f2f2f2' : '#9a9a9a';
          ctx.fillText((this.titles.get(id) || id).toUpperCase(), q.x + r + 4 * dpr, q.y - r - 2 * dpr);
        }
      }
    }
    this.#hint(ctx, dpr);
  }
  #circle(C, r, n = 96) { const out = []; for (let k = 0; k <= n; k++) { const a = (2 * Math.PI * k) / n; out.push([C[0] + r * Math.cos(a), C[1] + r * Math.sin(a), C[2]]); } return out; }
  // project + stroke/fill a 3D polyline; returns the screen Path2D
  #poly(pts, stroke = true, fill = null, path = new Path2D()) {
    let pen = false;
    for (const p of pts) { const q = this.project(p); if (!q) { pen = false; continue; } pen ? path.lineTo(q.x, q.y) : path.moveTo(q.x, q.y); pen = true; }
    if (fill) { this.ctx.fillStyle = fill; this.ctx.fill(path, 'evenodd'); }
    if (stroke) this.ctx.stroke(path);
    return path;
  }
  #item(it, draft = false) {
    const ctx = this.ctx, dpr = this.dpr, st = (draft ? { stroke: '#ffffff', fill: 'rgba(255,255,255,0.08)' } : this.itemStyle(it)) || { stroke: '#666', fill: null };
    const sel = it.id === this.selected;
    ctx.strokeStyle = st.stroke; ctx.lineWidth = (sel ? 2.2 : 1.2) * dpr;
    const C = it.center ? this.pos(it.center) : null, cs = it.center ? this.states.get(it.center) : null;
    const dOf = (km) => distOf(cs, km);
    if (it.kind === 'ring' && C && cs && it.outer_km > 0) {
      if (!this.layers.territories) return;
      const path = new Path2D();
      this.#poly(this.#circle(C, dOf(it.outer_km)), false, null, path);
      if (it.inner_km > 0) this.#poly(this.#circle(C, dOf(it.inner_km)), false, null, path);
      if (st.fill) { ctx.fillStyle = st.fill; ctx.fill(path, 'evenodd'); }
      ctx.stroke(path); this.hits.push({ item: it, path });
    } else if (it.kind === 'sphere' && C && cs && it.radius_km > 0 && this.layers.spheres) {
      const q = this.project(C); if (!q) return;
      const r = dOf(it.radius_km) * q.s, path = new Path2D(); path.arc(q.x, q.y, r, 0, 2 * Math.PI);
      if (st.fill) { ctx.fillStyle = st.fill; ctx.fill(path); }
      ctx.setLineDash([6 * dpr, 4 * dpr]); ctx.stroke(path); ctx.setLineDash([]);
      this.hits.push({ item: it, path });
    } else if (it.kind === 'region' && C && cs && (it.shape || []).length >= 2) {
      const lift = (km) => Math.sign(km || 0) * Math.max(0, dOf(Math.abs(km || 0)) - sizeOf(cs.radius_km));
      const z0 = C[2] + lift(it.elevation_km), dz = it.depth_km > 0 ? Math.max(0, dOf(it.depth_km) - sizeOf(cs.radius_km)) : 0;
      const pts = (z) => it.shape.map(([r, a]) => { const d = dOf(r); return [C[0] + d * Math.cos(a * D2R), C[1] + d * Math.sin(a * D2R), z]; });
      const top = pts(z0 + dz / 2), bot = pts(z0 - dz / 2);
      if (it.shape.length >= 3) {
        const path = this.#poly([...top, top[0]], true, st.fill);
        if (dz) { this.#poly([...bot, bot[0]]); top.forEach((p, k) => this.#poly([p, bot[k]])); }
        this.hits.push({ item: it, path });
      } else this.#poly(top);
    } else if (it.kind === 'route' && this.layers.routes) {
      const pts = (it.stops || []).map((s) => this.pos(s)).filter(Boolean);
      if (pts.length < 2) return;
      ctx.setLineDash([2 * dpr, 4 * dpr]); this.#poly(pts); ctx.setLineDash([]);
      this.hits.push({ item: it, seg: pts.map((p) => this.project(p)).filter(Boolean) });
    }
  }

  pick(px, py) {
    for (const h of [...(this.hits || [])].reverse()) {
      if (h.body && Math.hypot(h.x - px, h.y - py) <= h.r) return { body: h.body };
    }
    for (const h of [...(this.hits || [])].reverse()) {
      if (h.path && this.ctx.isPointInPath(h.path, px, py, 'evenodd')) return { item: h.item };
      if (h.seg) for (let k = 0; k + 1 < h.seg.length; k++) {
        const a = h.seg[k], b = h.seg[k + 1], L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
        const t = Math.max(0, Math.min(1, ((px - a.x) * (b.x - a.x) + (py - a.y) * (b.y - a.y)) / L2));
        if (Math.hypot(px - (a.x + t * (b.x - a.x)), py - (a.y + t * (b.y - a.y))) < 6 * this.dpr) return { item: h.item };
      }
    }
    return null;
  }


  // Click to control: until the canvas is clicked, scrolling and touch move the PAGE, not the view.
  // Click outside or press Esc to release. opts.gate = false keeps it always active (editors).
  #gate(c, redraw) {
    this.active = this.gate === false;
    const set = (on) => { this.active = on; c.classList.toggle('active', on); c.style.touchAction = on ? 'none' : 'pan-y'; redraw(); };
    set(this.active);
    c.addEventListener('pointerdown', (e) => { if (!this.active) { set(true); e.stopImmediatePropagation(); } }, true);
    document.addEventListener('pointerdown', (e) => { if (this.active && this.gate !== false && e.target !== c && !c.contains(e.target)) set(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.active && this.gate !== false) set(false); });
  }
  #hint(ctx, dpr) {
    if (this.active || this.gate === false) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.font = `${11 * dpr}px "Departure Mono", monospace`; ctx.fillStyle = '#9a9a9a';
    ctx.fillText('CLICK TO CONTROL', 10 * dpr, this.canvas.height - 10 * dpr);
  }

  #interact() {
    const c = this.canvas, pts = new Map(); let moved = 0, pinch0 = 0, dist0 = 0, raf = 0;
    const redraw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => this.render()); };
    this.#gate(c, () => redraw());
    c.addEventListener('pointerdown', (e) => {
      if (this.onDown && this.onDown(e) === false) return;
      c.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0;
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); dist0 = this.dist; }
    });
    c.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      const [ox, oy] = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()]; this.dist = Math.max(0.5, Math.min(2000, (dist0 * pinch0) / Math.hypot(a[0] - b[0], a[1] - b[1]))); moved = 99; redraw(); return; }
      const dx = e.clientX - ox, dy = e.clientY - oy; moved += Math.abs(dx) + Math.abs(dy);
      if (this.top || e.shiftKey) {                  // pan
        const k = (this.dist / this.f) * this.dpr;
        this.pan[0] += (-dx * this.cy_ - dy * this.sy_) * k; this.pan[1] += (-dx * this.sy_ + dy * this.cy_) * k;
      } else { this.yaw -= dx * 0.4; this.pitch = Math.max(-89, Math.min(89, this.pitch + dy * 0.3)); }
      redraw();
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId);
      if (moved < 5 && this.onPick) { const b = c.getBoundingClientRect(), s = this.dpr || 1; this.onPick(this.pick((e.clientX - b.left) * s, (e.clientY - b.top) * s), e); }
    };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { if (!this.active) return; e.preventDefault(); this.dist = Math.max(0.5, Math.min(2000, this.dist * Math.exp(e.deltaY * 0.0015))); redraw(); }, { passive: false });
  }
}

// Body states at a historical date for the renderer: Map id -> { parent, kind, radius_km, orbit, surface }.
export function bodyStates(entities, stateAt, date, exists = () => true) {
  const m = new Map();
  for (const e of entities) if (e.type === 'body' && exists(e)) {
    let s; try { s = stateAt(e, date); } catch { continue; }
    m.set(e.id, { parent: s.parent || null, kind: s.kind, radius_km: s.radius_km, orbit: s.orbit, surface: s.surface });
  }
  return m;
}
export { placeable };
