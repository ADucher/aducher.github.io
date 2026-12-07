// KOSGA surface maps (Phase 4). One file per body: data/maps/<body-id>.json
// {
//   "schema": 1, "body": "bod-earth", "nextId": 12,
//   "points": [[lon, lat], ...],                       shared vertices: a border moves for both sides at once
//   "provinces": [{ "id": "prv-1", "name": "...", "info": {...},
//                   "polys": [[ [i, j, k, ...] (outer ring), [hole], ... ], ...],   indices into points
//                   "fields": { "sovereign": "fac-x" | null, "claimants": [ids], "occupier": "fac-y" | null },
//                   "history": [ same mechanism as entries ], "notes": "private" }],
//   "markers": [{ "id": "mk-1", "name": "...", "kind": "settlement" | "installation" | "site", "lon": 0, "lat": 0,
//                 "entry": "loc-x" (optional), "notes": "private" }]
// }
// Owners: missing = NO RECORD (hatched), null = UNCLAIMED, an id = that faction. Never filled automatically.
// Rings never cross the 180° seam (a province touching it is split along it). Poles: rings may run along lat ±90.
import { stateAt } from './history.js';
import { isValidDate } from './dates.js';

export const MAP_SCHEMA = 1;
export const OWNER_FIELDS = ['sovereign', 'claimants', 'occupier'];
export const MARKER_KINDS = ['settlement', 'installation', 'site'];

export function newMap(body) {
  return { schema: MAP_SCHEMA, body, nextId: 1, points: [], provinces: [], markers: [] };
}
export const ringsOf = (p) => p.polys.flat(1);
export const newId = (map, prefix) => `${prefix}-${map.nextId++}`;

// ---------- geometry ----------
export function ringArea(points, ring) {          // signed, lon/lat plane (positive = counter-clockwise)
  let a = 0;
  for (let k = 0; k < ring.length; k++) {
    const [x1, y1] = points[ring[k]], [x2, y2] = points[ring[(k + 1) % ring.length]];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}
export function pointInRing(points, ring, lon, lat) {
  let inside = false;
  for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) {
    const [xi, yi] = points[ring[k]], [xj, yj] = points[ring[j]];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export function pointInProvince(map, p, lon, lat) {
  let inside = false;                              // even-odd over all rings: holes work, islands work
  for (const r of ringsOf(p)) if (pointInRing(map.points, r, lon, lat)) inside = !inside;
  return inside;
}
export function bbox(map, p) {
  let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
  for (const r of ringsOf(p)) for (const i of r) {
    const [x, y] = map.points[i];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}
export function provinceAt(map, lon, lat) {
  for (let k = map.provinces.length - 1; k >= 0; k--) {
    const b = bbox(map, map.provinces[k]);
    if (lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3] && pointInProvince(map, map.provinces[k], lon, lat)) return k;
  }
  return -1;
}

// Every edge once: key "i|j" (i < j) -> [province indices]. Used for borders and coasts.
export function edgeIndex(map) {
  const E = new Map();
  map.provinces.forEach((p, pi) => {
    for (const r of ringsOf(p)) for (let k = 0; k < r.length; k++) {
      const a = r[k], b = r[(k + 1) % r.length];
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      const l = E.get(key) || []; if (!l.includes(pi)) l.push(pi); E.set(key, l);
    }
  });
  return E;
}

// ---------- ownership ----------
export const ownersAt = (p, date) => { try { return stateAt(p, date); } catch { return {}; } };
// Stable key of who holds a province (for border drawing): "?" = no record, "-" = unclaimed.
export function ownerKey(p, date, layer = 'sovereign') {
  const s = ownersAt(p, date);
  if (!(layer in s)) return '?';
  return s[layer] === null ? '-' : String(s[layer]);
}

// ---------- editing operations (all in place) ----------
function orient(points, ring, ccw) { return (ringArea(points, ring) > 0) === ccw ? ring : [...ring].reverse(); }

// Split one polygon of a province along the straight cut between two of its outer-ring vertices.
export function splitProvince(map, pi, a, b) {
  const p = map.provinces[pi];
  const polyIdx = p.polys.findIndex((poly) => poly[0].includes(a) && poly[0].includes(b));
  if (polyIdx < 0) throw new Error('Both points must be on the same outer border of the province.');
  const [outer, ...holes] = p.polys[polyIdx];
  let ia = outer.indexOf(a), ib = outer.indexOf(b);
  if (ia === ib || Math.abs(ia - ib) === 1 || Math.abs(ia - ib) === outer.length - 1) throw new Error('Choose two points that are not neighbours.');
  if (ia > ib) [ia, ib] = [ib, ia];
  const r1 = outer.slice(ia, ib + 1), r2 = [...outer.slice(ib), ...outer.slice(0, ia + 1)];
  const poly1 = [r1], poly2 = [r2];
  for (const h of holes) (pointInRing(map.points, r1, ...map.points[h[0]]) ? poly1 : poly2).push(h);
  p.polys.splice(polyIdx, 1, poly1);
  const q = structuredClone(p);
  q.id = newId(map, 'prv'); q.name = (p.name || q.id) + ' (2)'; q.polys = [poly2];
  map.provinces.splice(pi + 1, 0, q);
  return pi + 1;
}

// Merge province j into province i: shared borders disappear (edges cancel), everything else is kept.
export function mergeProvinces(map, i, j) {
  const P = map.points, A = map.provinces[i], B = map.provinces[j];
  const directed = new Map();                     // "u>v" -> count
  for (const prov of [A, B]) for (const poly of prov.polys) poly.forEach((r, k) => {
    const ring = orient(P, r, k === 0);           // outer CCW, holes CW
    for (let n = 0; n < ring.length; n++) {
      const key = `${ring[n]}>${ring[(n + 1) % ring.length]}`;
      directed.set(key, (directed.get(key) || 0) + 1);
    }
  });
  const next = new Map();
  for (const [key, c] of directed) {
    const [u, v] = key.split('>').map(Number);
    if (directed.has(`${v}>${u}`)) continue;      // shared edge: cancelled
    for (let n = 0; n < c; n++) { const l = next.get(u) || []; l.push(v); next.set(u, l); }
  }
  const rings = [];
  for (const start of [...next.keys()]) {
    while ((next.get(start) || []).length) {
      const ring = [start]; let cur = next.get(start).pop();
      while (cur !== start && ring.length <= P.length) { ring.push(cur); const l = next.get(cur); if (!l || !l.length) break; cur = l.pop(); }
      if (ring.length >= 3) rings.push(ring);
    }
  }
  const outers = rings.filter((r) => ringArea(P, r) > 0).map((r) => [r]);
  for (const h of rings.filter((r) => ringArea(P, r) <= 0)) {
    const o = outers.find((poly) => pointInRing(P, poly[0], ...P[h[0]]));
    if (o) o.push(h); else outers.push([[...h].reverse()]);
  }
  A.polys = outers;
  map.provinces.splice(j, 1);
  return j < i ? i - 1 : i;
}

// Remove a vertex everywhere (rings keep at least 3 points).
export function deleteVertex(map, idx) {
  for (const p of map.provinces) p.polys = p.polys.map((poly) => poly.map((r) => (r.length > 3 ? r.filter((x) => x !== idx) : r)));
}

// Insert vertex `n` between a and b in every ring that has the edge a-b (keeps shared borders shared).
export function insertOnEdge(map, a, b, n) {
  for (const p of map.provinces) for (const poly of p.polys) for (const r of poly) {
    for (let k = 0; k < r.length; k++) {
      const u = r[k], v = r[(k + 1) % r.length];
      if ((u === a && v === b) || (u === b && v === a)) { r.splice(k + 1, 0, n); break; }
    }
  }
}

// Drop unused points and renumber.
export function compact(map) {
  const used = new Set(); for (const p of map.provinces) for (const r of ringsOf(p)) r.forEach((i) => used.add(i));
  const remap = new Map(); const pts = [];
  map.points.forEach((pt, i) => { if (used.has(i)) { remap.set(i, pts.length); pts.push(pt); } });
  map.points = pts;
  for (const p of map.provinces) p.polys = p.polys.map((poly) => poly.map((r) => r.map((i) => remap.get(i))));
  return map;
}

// ---------- import helpers (Natural Earth etc.) ----------
// polygons: [{ name, info, polys: [[ [[lon,lat],...] outer, holes... ], ...] }] -> map with shared points.
export function buildMap(body, polygons, decimals = 4) {
  const map = newMap(body), index = new Map(), f = 10 ** decimals;
  const pt = ([x, y]) => {
    x = Math.max(-180, Math.min(180, Math.round(x * f) / f)); y = Math.max(-90, Math.min(90, Math.round(y * f) / f));
    const key = x + ',' + y; let i = index.get(key);
    if (i === undefined) { i = map.points.length; map.points.push([x, y]); index.set(key, i); }
    return i;
  };
  for (const g of polygons) {
    const polys = g.polys.map((poly) => poly.map((ring) => {
      const r = []; for (const c of ring) { const i = pt(c); if (r[r.length - 1] !== i) r.push(i); }
      if (r.length > 1 && r[0] === r[r.length - 1]) r.pop();
      return r;
    }).filter((r) => r.length >= 3)).filter((poly) => poly.length);
    if (polys.length) map.provinces.push({ id: newId(map, 'prv'), name: g.name || '', info: g.info || {}, polys, fields: {}, history: [] });
  }
  return map;
}

// Topology-preserving simplification: rings are cut at junctions (points with 3+ neighbours) and every shared
// stretch is simplified once (Douglas-Peucker, tolerance in degrees), so neighbours stay glued together.
export function simplifyMap(map, tol) {
  const P = map.points, nb = new Map();
  for (const p of map.provinces) for (const r of ringsOf(p)) for (let k = 0; k < r.length; k++) {
    const a = r[k], b = r[(k + 1) % r.length];
    (nb.get(a) || nb.set(a, new Set()).get(a)).add(b); (nb.get(b) || nb.set(b, new Set()).get(b)).add(a);
  }
  const keep = new Set();
  for (const [i, s] of nb) if (s.size > 2 || P[i][0] === 180 || P[i][0] === -180) keep.add(i);
  const dp = (arc) => {
    const out = new Set([arc[0], arc[arc.length - 1]]);
    const st = [[0, arc.length - 1]];
    while (st.length) {
      const [s, e] = st.pop(); if (e <= s + 1) continue;
      const [x1, y1] = P[arc[s]], [x2, y2] = P[arc[e]], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
      let best = -1, bi = -1;
      for (let k = s + 1; k < e; k++) {
        const [x, y] = P[arc[k]];
        const d = L ? Math.abs(dy * x - dx * y + x2 * y1 - y2 * x1) / L : Math.hypot(x - x1, y - y1);
        if (d > best) { best = d; bi = k; }
      }
      if (best > tol) { out.add(arc[bi]); st.push([s, bi], [bi, e]); }
    }
    return out;
  };
  for (const p of map.provinces) for (const r of ringsOf(p)) {
    const cuts = r.map((i, k) => (keep.has(i) ? k : -1)).filter((k) => k >= 0);
    if (!cuts.length) {                            // isolated ring (island): keep 3 spread points + simplify
      const n = r.length, a = 0, b = Math.floor(n / 3), c = Math.floor((2 * n) / 3);
      [r[a], r[b], r[c]].forEach((i) => keep.add(i));
      cuts.push(a, b, c);
    }
    for (let n = 0; n < cuts.length; n++) {
      const s = cuts[n], e = cuts[(n + 1) % cuts.length];
      const arc = e > s ? r.slice(s, e + 1) : [...r.slice(s), ...r.slice(0, e + 1)];
      const canon = arc[0] < arc[arc.length - 1] || (arc[0] === arc[arc.length - 1] && arc[1] < arc[arc.length - 2]) ? arc : [...arc].reverse();
      for (const i of dp(canon)) keep.add(i);
    }
  }
  for (const p of map.provinces) {
    p.polys = p.polys.map((poly) => poly.map((r) => r.filter((i) => keep.has(i))).filter((r) => r.length >= 3)).filter((poly) => poly.length);
  }
  map.provinces = map.provinces.filter((p) => p.polys.length);
  return compact(map);
}

// ---------- validation ----------
// ids: Map id -> entity (for owner references). Returns [{ level, id, msg }] (id = province / marker id).
export function validateMap(map, ids = new Map()) {
  const out = [], add = (level, id, msg) => out.push({ level, id: id || map.body, msg });
  if (!map || !Array.isArray(map.points) || !Array.isArray(map.provinces)) return [{ level: 'error', id: map?.body, msg: 'not a map file' }];
  if (ids.size && !ids.has(map.body)) add('error', map.body, `map for unknown body "${map.body}"`);
  const seen = new Set();
  map.points.forEach((pt, i) => {
    if (!Array.isArray(pt) || !(Math.abs(pt[0]) <= 180) || !(Math.abs(pt[1]) <= 90)) add('error', null, `point ${i} is outside -180..180 / -90..90`);
  });
  for (const p of map.provinces) {
    if (!p.id) add('error', null, 'a province has no id');
    if (seen.has(p.id)) add('error', p.id, 'duplicate province id'); seen.add(p.id);
    if (!Array.isArray(p.polys) || !p.polys.length) { add('error', p.id, 'province has no shape'); continue; }
    for (const r of ringsOf(p)) {
      if (r.length < 3) add('error', p.id, 'a ring has fewer than 3 points');
      if (r.some((i) => !Number.isInteger(i) || i < 0 || i >= map.points.length)) { add('error', p.id, 'a ring points to a missing vertex'); continue; }
      for (let k = 0; k < r.length; k++) {
        const a = map.points[r[k]], b = map.points[r[(k + 1) % r.length]];
        if (Math.abs(a[0] - b[0]) > 180 && !(Math.abs(a[1]) === 90 && a[1] === b[1])) add('error', p.id, 'an edge crosses the 180° seam (split the province along it)');   // running along a pole is fine
      }
    }
    const st = p.fields || {};
    const chk = (label, v) => { if (v != null && ids.size && !ids.has(v)) add('error', p.id, `${label}: unknown id "${v}"`); else if (v && ids.get(v) && ids.get(v).type !== 'faction') add('warning', p.id, `${label}: "${v}" is not a faction`); };
    const checkOwners = (o, where) => {
      if ('sovereign' in o) chk(where + 'sovereign', o.sovereign);
      if ('occupier' in o) chk(where + 'occupier', o.occupier);
      if (o.claimants != null) (Array.isArray(o.claimants) ? o.claimants : [o.claimants]).forEach((c) => chk(where + 'claimants', c));
    };
    checkOwners(st, '');
    for (const h of p.history || []) {
      if (!isValidDate(h.date)) add('error', p.id, `history: invalid date "${h.date}"`);
      checkOwners(h.set || {}, `history ${h.date} `);
      if (h.event && ids.size && !ids.has(h.event)) add('error', p.id, `history ${h.date}: unknown event "${h.event}"`);
    }
  }
  const mseen = new Set();
  for (const m of map.markers || []) {
    if (mseen.has(m.id)) add('error', m.id, 'duplicate marker id'); mseen.add(m.id);
    if (!(Math.abs(m.lon) <= 180 && Math.abs(m.lat) <= 90)) add('error', m.id, 'marker outside -180..180 / -90..90');
    if (m.entry && ids.size && !ids.has(m.entry)) add('error', m.id, `marker links unknown entry "${m.entry}"`);
  }
  for (const route of map.routes || []) {
    if (!isValidDate(route.from)) add('error', route.id, 'route start date is invalid');
    for (const entry of [route.start, route.end]) {
      if (ids.size && ids.get(entry)?.type !== 'location') add('error', route.id, 'route endpoint must be a location');
    }
  }
  return out;
}
// ---------- publishing ----------
// Public copy of a map: private notes and history notes removed; owners that are unpublished become NO RECORD
// (removed), never null; markers linking unpublished entries lose the link.
export function publicMap(map, published) {
  const m = structuredClone(map);
  const clean = (o) => {
    for (const k of ['sovereign', 'occupier']) if (k in o && o[k] !== null && !published.has(o[k])) delete o[k];
    if (Array.isArray(o.claimants)) { const l = o.claimants.filter((c) => published.has(c)); if (l.length || !o.claimants.length) o.claimants = l; else delete o.claimants; }
  };
  for (const p of m.provinces) {
    delete p.notes; p.fields = p.fields || {}; clean(p.fields);
    p.history = (p.history || []).map((h) => {
      const x = { date: h.date, set: { ...(h.set || {}) } };
      const unset = Array.isArray(h.unset) ? [...h.unset] : [];
      for (const k of ['sovereign', 'occupier']) if (k in x.set && x.set[k] !== null && !published.has(x.set[k])) { delete x.set[k]; unset.push(k); }
      if (Array.isArray(x.set.claimants)) { const l = x.set.claimants.filter((c) => published.has(c)); if (l.length || !x.set.claimants.length) x.set.claimants = l; else { delete x.set.claimants; unset.push('claimants'); } }
      if (unset.length) x.unset = unset;
      if (h.event && published.has(h.event)) x.event = h.event;
      return x;
    });
  }
  m.markers = (m.markers || []).map(({ notes, ...k }) => (k.entry && !published.has(k.entry) ? { ...k, entry: undefined } : k));
  if (m.routes) m.routes = m.routes.filter((route) => published.has(route.start) && published.has(route.end));
  return m;
}
