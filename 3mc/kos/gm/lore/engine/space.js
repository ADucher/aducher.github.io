// KOSGA space territories (Phase 5.4). One file: data/space/territories.json
// { "schema": 1, "nextId": 5, "items": [ ... ] }. Every item:
//   id ("spc-<n>", permanent), kind, name, center (body id), fields (owners, base state), history, notes (private)
// kinds:
//   ring    orbital jurisdiction around `center`: inner_km, outer_km (distance from the center body's centre)
//   sphere  sphere of influence: radius_km around `center`
//   region  custom region in `center`'s plane: shape [[r_km, angle_deg], ...], elevation_km (above the plane,
//           negative = below), depth_km (thickness)
//   route   trade route: stops [body ids], in order
// Owners in `fields` (same history mechanism as entries): sovereign, claimants [ids], occupier (military),
// economic (economic influence: space and trade only). Missing = NO RECORD, null = none / unclaimed.
import { isValidDate } from './dates.js';

export const SPACE_SCHEMA = 1;
export const SPACE_KINDS = ['ring', 'sphere', 'region', 'route'];
export const SPACE_OWNERS = ['sovereign', 'claimants', 'occupier', 'economic'];
export const newSpace = () => ({ schema: SPACE_SCHEMA, nextId: 1, items: [] });
export function newItem(space, kind, center) {
  const it = { id: `spc-${space.nextId++}`, kind, name: `New ${kind}`, center: center || null, fields: {}, history: [] };
  if (kind === 'ring') Object.assign(it, { inner_km: null, outer_km: null });
  if (kind === 'sphere') it.radius_km = null;
  if (kind === 'region') Object.assign(it, { shape: [], elevation_km: 0, depth_km: 0 });
  if (kind === 'route') { it.stops = []; delete it.center; }
  space.items.push(it);
  return it;
}

export function validateSpace(space, ids = new Map()) {
  const out = [], add = (level, id, msg) => out.push({ level, id: id || 'space', msg });
  if (!space || !Array.isArray(space.items)) return [{ level: 'error', id: 'space', msg: 'not a space territories file' }];
  const seen = new Set();
  const ref = (it, label, v, type) => {
    if (v == null || v === '') return;
    const e = ids.get(v);
    if (ids.size && !e) add('error', it.id, `${label}: unknown id "${v}"`);
    else if (e && type && e.type !== type) add('warning', it.id, `${label}: "${v}" is a ${e.type}, expected a ${type}`);
  };
  const owners = (it, o, where) => {
    for (const k of ['sovereign', 'occupier', 'economic']) if (k in o) ref(it, where + k, o[k], 'faction');
    if (o.claimants != null) (Array.isArray(o.claimants) ? o.claimants : [o.claimants]).forEach((c) => ref(it, where + 'claimants', c, 'faction'));
  };
  const pos = (v) => typeof v === 'number' && v > 0;
  for (const it of space.items) {
    if (!it.id) add('error', null, 'an item has no id');
    if (seen.has(it.id)) add('error', it.id, 'duplicate id'); seen.add(it.id);
    if (!SPACE_KINDS.includes(it.kind)) { add('error', it.id, `unknown kind "${it.kind}"`); continue; }
    if (it.kind !== 'route') { if (!it.center) add('error', it.id, 'no center body'); else ref(it, 'center', it.center, 'body'); }
    if (it.kind === 'ring') {
      if (!pos(it.inner_km) && it.inner_km !== 0) add('error', it.id, 'inner radius missing');
      if (!pos(it.outer_km)) add('error', it.id, 'outer radius missing');
      if (pos(it.outer_km) && it.inner_km >= it.outer_km) add('error', it.id, 'inner radius must be smaller than the outer radius');
    }
    if (it.kind === 'sphere' && !pos(it.radius_km)) add('error', it.id, 'radius missing');
    if (it.kind === 'region') {
      if (!Array.isArray(it.shape) || it.shape.length < 3) add('error', it.id, 'a region needs at least 3 corners');
      else if (it.shape.some((p) => !Array.isArray(p) || !(p[0] >= 0) || typeof p[1] !== 'number')) add('error', it.id, 'corners must be [distance_km, angle_deg]');
      if (typeof it.depth_km !== 'number' || it.depth_km < 0) add('error', it.id, 'depth must be 0 or more (km)');
    }
    if (it.kind === 'route') {
      if (!Array.isArray(it.stops) || it.stops.length < 2) add('error', it.id, 'a route needs at least 2 stops');
      else it.stops.forEach((s) => ref(it, 'stop', s, 'body'));
    }
    owners(it, it.fields || {}, '');
    for (const h of it.history || []) {
      if (!isValidDate(h.date)) add('error', it.id, `history: invalid date "${h.date}"`);
      owners(it, h.set || {}, `history ${h.date} `);
      if (h.event) ref(it, `history ${h.date} event`, h.event, 'event');
    }
  }
  return out;
}

// Public copy: only items whose bodies are published; notes, history notes and unpublished owners removed
// (unpublished owners become NO RECORD, never null).
export function publicSpace(space, published) {
  const s = structuredClone(space);
  const clean = (o, unset) => {
    for (const k of ['sovereign', 'occupier', 'economic']) if (k in o && o[k] !== null && !published.has(o[k])) { delete o[k]; unset?.push(k); }
    if (Array.isArray(o.claimants)) { const l = o.claimants.filter((c) => published.has(c)); if (l.length || !o.claimants.length) o.claimants = l; else { delete o.claimants; unset?.push('claimants'); } }
  };
  s.items = s.items.filter((it) => (it.kind === 'route' ? (it.stops || []).every((b) => published.has(b)) : published.has(it.center))).map((it) => {
    delete it.notes; it.fields = it.fields || {}; clean(it.fields);
    it.history = (it.history || []).map((h) => {
      const x = { date: h.date, set: { ...(h.set || {}) } }, unset = Array.isArray(h.unset) ? [...h.unset] : [];
      clean(x.set, unset);
      if (unset.length) x.unset = unset;
      if (h.event && published.has(h.event)) x.event = h.event;
      return x;
    });
    return it;
  });
  return s;
}
