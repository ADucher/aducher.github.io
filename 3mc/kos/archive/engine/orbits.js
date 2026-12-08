// KOSGA orbits (Phase 5.1). Any body can orbit any body (`parent`). Orbital time is independent of the
// historical date: positions are computed for an "orbital time" in days since J2000 (2000-01-01 12:00).
// Stored values are real units (km, degrees, days). The DISPLAY uses compressed distances and exaggerated sizes,
// so the system "looks right" rather than being to scale.
//
// Orbit fields (body `fields.orbit`): a_km, e, i_deg, period_days, phase_deg (mean anomaly at J2000),
// node_deg (longitude of the ascending node), peri_deg (argument of periapsis).
// Display rules (documented in SCHEMA.md): a body without a_km or period_days is not placed;
// a missing e, i_deg, phase_deg, node_deg or peri_deg is drawn as 0 (for drawing only, nothing is stored).

import { dateParts, formatDate, isValidDate, utcDate } from './dates.js';

const D2R = Math.PI / 180;
export const J2000_MS = Date.UTC(2000, 0, 1, 12);
export const daysSinceJ2000 = (iso) => ((isValidDate(iso) ? utcDate(...dateParts(iso)).getTime() + 43200000 : Date.parse(iso)) - J2000_MS) / 86400000;
export const dateOfDays = (d) => {
  const date = new Date(J2000_MS + d * 86400000);
  return formatDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
};

// Solve Kepler's equation M = E - e sin E.
export function eccentricAnomaly(M, e) {
  let E = e < 0.8 ? M : Math.PI;
  for (let k = 0; k < 30; k++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-12) break; }
  return E;
}

// Position on the orbit at orbital time t (days), in units of a (so multiply by the display or real a).
// Returns [x, y, z] in the parent's frame (reference plane = the ecliptic).
export function orbitUnit(o, t) {
  const e = Math.min(0.99, Math.max(0, o.e || 0));
  const M = ((o.phase_deg || 0) * D2R) + (2 * Math.PI * t) / o.period_days;
  const E = eccentricAnomaly(((M % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), e);
  const xv = Math.cos(E) - e, yv = Math.sqrt(1 - e * e) * Math.sin(E);
  return rotate(xv, yv, o);
}
// Points along the whole ellipse (unit a), for drawing the orbit.
export function orbitPath(o, n = 128) {
  const e = Math.min(0.99, Math.max(0, o.e || 0)), pts = [];
  for (let k = 0; k <= n; k++) { const E = (2 * Math.PI * k) / n; pts.push(rotate(Math.cos(E) - e, Math.sqrt(1 - e * e) * Math.sin(E), o)); }
  return pts;
}
function rotate(xv, yv, o) {
  const w = (o.peri_deg || 0) * D2R, N = (o.node_deg || 0) * D2R, i = (o.i_deg || 0) * D2R;
  const cw = Math.cos(w), sw = Math.sin(w), cN = Math.cos(N), sN = Math.sin(N), ci = Math.cos(i), si = Math.sin(i);
  const x1 = xv * cw - yv * sw, y1 = xv * sw + yv * cw;
  return [x1 * cN - y1 * ci * sN, x1 * sN + y1 * ci * cN, y1 * si];
}
export const placeable = (o) => !!(o && o.a_km > 0 && o.period_days);

// ---------- display scale (world units) ----------
// Size: exaggerated, compressed (radius^0.35). No radius on record: a small dot.
export const sizeOf = (radius_km) => (radius_km > 0 ? Math.max(0.12, 0.6 * Math.pow(radius_km / 1000, 0.35)) : 0.2);
// Distance from a parent: around a star, logarithmic in a; around anything else, starting at the parent's surface.
export function distOf(parent, a_km) {
  if (!parent) return 0;
  if (parent.kind === 'star') return sizeOf(parent.radius_km) + 12 * Math.log2(1 + a_km / 2e7);
  const R = parent.radius_km > 0 ? parent.radius_km : 1000;
  return sizeOf(parent.radius_km) + 0.35 * Math.log2(1 + Math.max(0, a_km) / R);
}
// Inverse of distOf (display distance -> km), used when drawing regions on screen.
export function kmOfDist(parent, d) {
  if (parent.kind === 'star') return 2e7 * (Math.pow(2, (d - sizeOf(parent.radius_km)) / 12) - 1);
  const R = parent.radius_km > 0 ? parent.radius_km : 1000;
  return R * (Math.pow(2, (d - sizeOf(parent.radius_km)) / 0.35) - 1);
}

// Display positions of every placed body at orbital time t. `states`: Map id -> fields at the historical date
// (parent, kind, radius_km, orbit). Returns Map id -> { p: [x, y, z], size, parent, depth }.
export function layout(states, t) {
  const out = new Map(), visiting = new Set();
  const place = (id) => {
    if (out.has(id)) return out.get(id);
    const s = states.get(id); if (!s || visiting.has(id)) return null;
    visiting.add(id);
    let res = null;
    const par = s.parent && states.has(s.parent) ? s.parent : null;
    if (!par) res = { p: [0, 0, 0], size: sizeOf(s.radius_km), parent: null, depth: 0 };
    else {
      const P = place(par);
      if (P && placeable(s.orbit)) {
        const d = distOf(states.get(par), s.orbit.a_km), u = orbitUnit(s.orbit, t);
        res = { p: [P.p[0] + u[0] * d, P.p[1] + u[1] * d, P.p[2] + u[2] * d], size: sizeOf(s.radius_km), parent: par, depth: P.depth + 1, dist: d };
      }
    }
    visiting.delete(id);
    if (res) out.set(id, res);
    return res;
  };
  for (const id of states.keys()) place(id);
  return out;
}
