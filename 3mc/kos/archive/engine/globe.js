// KOSGA globe: draws a body's surface map as a rotating sphere on a <canvas>. No library.
// How: the map is rasterised once into an equirectangular grid of province numbers; every screen pixel of the
// globe is projected back to (lon, lat) and looks up that grid. Seams and poles need no special case, clicks are
// exact, and the look stays 2D-editor-true: black planet, white coasts/borders, territories in faction colours.

import { ownersAt } from './geo.js';

const D2R = Math.PI / 180;

// Province index + 1 for every cell of a W x W/2 equirectangular grid (0 = no province). Even-odd scanline fill.
export function buildRaster(map, W = 4096) {
  const H = W / 2, R = new Uint16Array(W * H), P = map.points;
  map.provinces.forEach((p, pi) => {
    const rows = new Map();
    for (const poly of p.polys) for (const r of poly) for (let k = 0; k < r.length; k++) {
      const [lo1, la1] = P[r[k]], [lo2, la2] = P[r[(k + 1) % r.length]];
      const x1 = ((lo1 + 180) / 360) * W, y1 = ((90 - la1) / 180) * H, x2 = ((lo2 + 180) / 360) * W, y2 = ((90 - la2) / 180) * H;
      if (y1 === y2) continue;
      const ya = Math.min(y1, y2), yb = Math.max(y1, y2);
      for (let row = Math.max(0, Math.ceil(ya - 0.5)); row <= Math.min(H - 1, Math.floor(yb - 0.5)); row++) {
        const yc = row + 0.5; if (yc < ya || yc >= yb) continue;
        const x = x1 + ((yc - y1) * (x2 - x1)) / (y2 - y1);
        (rows.get(row) || rows.set(row, []).get(row)).push(x);
      }
    }
    for (const [row, xs] of rows) {
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.max(0, Math.round(xs[k])), b = Math.min(W, Math.round(xs[k + 1]));
        R.fill(pi + 1, row * W + a, row * W + b);
      }
    }
  });
  return { R, W, H };
}

// styles[i] for province i: { rgb: [r, g, b], pattern: 'fill' | 'hatch' (no record) | 'none' (unclaimed) | 'stripe', rgb2 }
// keys[i]: owner key; a border is drawn bright where keys differ, dim where they match (if showProvinces).
export class Globe {
  constructor(canvas, raster, opts = {}) {
    Object.assign(this, { canvas, raster, lon0: opts.lon0 ?? 0, lat0: opts.lat0 ?? 20, zoom: 1, styles: [], keys: [], markers: [],
      showProvinces: true, showGrid: true, selected: -1, onPick: null });
    this.ctx = canvas.getContext('2d');
    this.idx = null;
    this.#interact();
    new ResizeObserver(() => this.render()).observe(canvas);
  }
  get radius() { return (Math.min(this.canvas.width, this.canvas.height) / 2) * 0.92 * this.zoom; }

  // screen pixel -> { lon, lat } or null
  unproject(px, py) {
    const c = this.canvas, r = this.radius, x = (px - c.width / 2) / r, y = (c.height / 2 - py) / r, rho2 = x * x + y * y;
    if (rho2 > 1) return null;
    const z = Math.sqrt(1 - rho2), s0 = Math.sin(this.lat0 * D2R), c0 = Math.cos(this.lat0 * D2R);
    const lat = Math.asin(Math.max(-1, Math.min(1, z * s0 + y * c0))) / D2R;
    let lon = this.lon0 + Math.atan2(x, z * c0 - y * s0) / D2R;
    lon = ((((lon + 180) % 360) + 360) % 360) - 180;
    return { lon, lat };
  }
  // { lon, lat } -> screen { x, y } or null when on the far side
  project(lon, lat) {
    const s0 = Math.sin(this.lat0 * D2R), c0 = Math.cos(this.lat0 * D2R), l = (lon - this.lon0) * D2R, p = lat * D2R;
    if (s0 * Math.sin(p) + c0 * Math.cos(p) * Math.cos(l) < 0) return null;
    const r = this.radius, c = this.canvas;
    return { x: c.width / 2 + r * Math.cos(p) * Math.sin(l), y: c.height / 2 - r * (c0 * Math.sin(p) - s0 * Math.cos(p) * Math.cos(l)) };
  }
  cellAt(lon, lat) {
    const { R, W, H } = this.raster;
    const x = Math.min(W - 1, Math.floor(((lon + 180) / 360) * W)), y = Math.min(H - 1, Math.floor(((90 - lat) / 180) * H));
    return R[y * W + x];
  }

  render(fast = false) {
    const c = this.canvas, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
    if (!w || !h) return;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const img = this.ctx.createImageData(w, h), d = img.data, step = fast ? 2 : 1;
    const idx = (this.idx && this.idx.length === w * h) ? this.idx : (this.idx = new Int32Array(w * h));
    idx.fill(-1);
    const r = this.radius, cx = w / 2, cy = h / 2, s0 = Math.sin(this.lat0 * D2R), c0 = Math.cos(this.lat0 * D2R);
    const { R, W, H } = this.raster;
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h, Math.ceil(cy + r)), x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w, Math.ceil(cx + r));
    const grid = this.showGrid ? 30 : 0, gridTol = 0.6 / (r * D2R);   // ~0.6 px wide lines
    const lats = (this.lats && this.lats.length === w * h) ? this.lats.fill(0) : (this.lats = new Uint8Array(w * h));
    for (let py = y0; py < y1; py += step) {
      const y = (cy - py) / r;
      for (let px = x0; px < x1; px += step) {
        const x = (px - cx) / r, rho2 = x * x + y * y;
        if (rho2 > 1) continue;
        const z = Math.sqrt(1 - rho2);
        const lat = Math.asin(z * s0 + y * c0) / D2R;
        let lon = this.lon0 + Math.atan2(x, z * c0 - y * s0) / D2R;
        lon -= Math.floor((lon + 180) / 360) * 360;
        const gx = Math.min(W - 1, ((lon + 180) / 360) * W | 0), gy = Math.min(H - 1, ((90 - lat) / 180) * H | 0);
        const v = R[gy * W + gx] - 1;
        let rr = 0, gg = 0, bb = 0;
        if (v >= 0) {
          const st = this.styles[v];
          if (st) {
            if (st.pattern === 'hatch') { if (((px + py) & 7) === 0) rr = gg = bb = 85; }
            else if (st.pattern === 'stripe') { const c2 = (((px - py) >> 3) & 1) ? st.rgb2 : st.rgb; [rr, gg, bb] = c2; }
            else if (st.pattern === 'fill') [rr, gg, bb] = st.rgb;
          }
          if (v === this.selected && ((px ^ py) & 3) === 0) rr = gg = bb = 255;
        } else if (grid) {
          const a = Math.abs(lon / grid - Math.round(lon / grid)) * grid * Math.cos(lat * D2R), b = Math.abs(lat / grid - Math.round(lat / grid)) * grid;
          if (a < gridTol || b < gridTol) rr = gg = bb = 45;
        }
        for (let dy = 0; dy < step && py + dy < h; dy++) for (let dx = 0; dx < step && px + dx < w; dx++) {
          const o = (py + dy) * w + px + dx; idx[o] = v; lats[o] = 1;
          d[o * 4] = rr; d[o * 4 + 1] = gg; d[o * 4 + 2] = bb; d[o * 4 + 3] = 255;
        }
      }
    }
    // borders: compare each pixel with its right and lower neighbour
    for (let py = y0; py < y1 - 1; py++) for (let px = x0; px < x1 - 1; px++) {
      const o = py * w + px; if (!lats[o]) continue;
      const a = idx[o];
      for (const n of [o + 1, o + w]) {
        if (!lats[n]) continue;
        const b = idx[n]; if (a === b) continue;
        let lum;
        if (a < 0 || b < 0) lum = 240;                                   // coast
        else if (this.keys[a] !== this.keys[b]) lum = 240;               // owners differ
        else if (this.showProvinces) lum = 90;                           // province border, same owner
        else continue;
        d[o * 4] = d[o * 4 + 1] = d[o * 4 + 2] = lum;
      }
    }
    this.ctx.putImageData(img, 0, 0);
    const ctx = this.ctx;
    ctx.strokeStyle = '#f2f2f2'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 2 * Math.PI); ctx.stroke();
    this.#hint(ctx, dpr);
    ctx.font = `${11 * dpr}px "Departure Mono", monospace`; ctx.fillStyle = '#f2f2f2';
    for (const route of this.routes || []) {
      const a = this.project(route.start.lon, route.start.lat);
      const b = this.project(route.end.lon, route.end.lat);
      if (!a || !b) continue;
      ctx.save();
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillText(route.name, (a.x + b.x) / 2, (a.y + b.y) / 2 + 16 * dpr);
      ctx.restore();
    }
    for (const m of this.markers) {
      const p = this.project(m.lon, m.lat); if (!p) continue;
      const s = 6 * dpr; m._x = p.x; m._y = p.y;
      ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s);
      if (this.zoom >= 1.6 || m === this.hover) ctx.fillText(m.name || '', p.x + s, p.y - s);
    }
  }

  pick(px, py) {
    let marker, nearest = 10;
    for (const candidate of this.markers) {
      if (!this.project(candidate.lon, candidate.lat)) continue;
      const distance = Math.hypot(candidate._x - px, candidate._y - py);
      if (distance < nearest) { marker = candidate; nearest = distance; }
    }
    if (marker) return { marker };
    const ll = this.unproject(px, py); if (!ll) return null;
    return { ...ll, province: this.cellAt(ll.lon, ll.lat) - 1 };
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
    const c = this.canvas, pts = new Map(); let moved = 0, pinch0 = 0, zoom0 = 1, raf = 0;
    const scale = () => Math.min(window.devicePixelRatio || 1, 2);
    const redraw = (fast) => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => this.render(fast)); };
    this.#gate(c, () => redraw());
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0;
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom0 = this.zoom; } });
    c.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      const [ox, oy] = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()]; this.zoom = Math.max(0.8, Math.min(40, (zoom0 * Math.hypot(a[0] - b[0], a[1] - b[1])) / pinch0)); moved = 99; redraw(true); return; }
      const dx = e.clientX - ox, dy = e.clientY - oy; moved += Math.abs(dx) + Math.abs(dy);
      const k = (scale() / this.radius) / D2R;
      this.lon0 -= dx * k; this.lat0 = Math.max(-90, Math.min(90, this.lat0 + dy * k));
      redraw(true);
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId);
      if (moved < 5 && this.onPick) { const b = c.getBoundingClientRect(), s = scale(); this.onPick(this.pick((e.clientX - b.left) * s, (e.clientY - b.top) * s)); }
      redraw(false);
    };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { if (!this.active) return; e.preventDefault(); this.zoom = Math.max(0.8, Math.min(40, this.zoom * Math.exp(-e.deltaY * 0.0015))); redraw(true); clearTimeout(this._wt); this._wt = setTimeout(() => redraw(false), 150); }, { passive: false });
  }
}

// Turn a colour like "#3366ff" into [r, g, b] (fallback grey).
export function rgbOf(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return [110, 110, 110];
  const h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

// Styles + border keys for every province at a date. layer: 'sovereign' or 'occupier'.
// colorOf(factionId) -> "#rrggbb" or null.
export function stylesAt(map, date, layer, colorOf) {
  const styles = [], keys = [];
  for (const p of map.provinces) {
    const s = ownersAt(p, date);
    if (layer === 'occupier') {
      if (s.occupier) { styles.push({ pattern: 'fill', rgb: rgbOf(colorOf(s.occupier)) }); keys.push('o:' + s.occupier); }
      else { styles.push({ pattern: 'none' }); keys.push('o:-'); }
      continue;
    }
    if (!('sovereign' in s)) { styles.push({ pattern: 'hatch' }); keys.push('?'); continue; }
    if (s.sovereign === null) { styles.push({ pattern: 'none' }); keys.push('-'); continue; }
    const claim = (Array.isArray(s.claimants) ? s.claimants : []).find((x) => x && x !== s.sovereign);
    const rgb = rgbOf(colorOf(s.sovereign));
    styles.push(claim ? { pattern: 'stripe', rgb, rgb2: rgbOf(colorOf(claim)) } : { pattern: 'fill', rgb });
    keys.push(s.sovereign);
  }
  return { styles, keys };
}
