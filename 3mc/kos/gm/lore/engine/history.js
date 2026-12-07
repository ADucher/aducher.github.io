// KOSGA history engine.
// State of an entity at date D = its base `fields`, then every `history` change with date <= D,
// applied in date order (changes on the same date keep their order in the list).
// `set` keys may use dots to reach inside objects: "relations.fac-b".
// `unset` (optional list of paths) turns a value back into NO RECORD from that date on
// (applied after `set`; export also uses it when a value points to an unpublished entry).
// A value of null means explicitly NONE / UNCLAIMED. A key that was never set means NO RECORD.
// The engine never fills a gap: it only copies what the data says.

import { isValidDate, compareDates } from './dates.js';

// History changes sorted by date (stable). Entries with a missing or invalid date are skipped
// here; the validator reports them.
export function sortedHistory(entity) {
  return (entity.history || [])
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => c && isValidDate(c.date))
    .sort((x, y) => compareDates(x.c.date, y.c.date) || x.i - y.i)
    .map(({ c }) => c);
}

// Changes that have taken effect at `date` (date <= D).
export function changesUpTo(entity, date) {
  return sortedHistory(entity).filter((c) => compareDates(c.date, date) <= 0);
}

// Read a dotted path. Returns { has: false } when there is no record,
// { has: true, value } otherwise (value may be null = explicitly none).
export function getPath(obj, path) {
  let cur = obj;
  for (const k of path.split('.')) {
    if (cur === null || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, k)) {
      return { has: false };
    }
    cur = cur[k];
  }
  return { has: true, value: cur };
}

// Write a dotted path in place. Missing (or non-object) parents become empty objects.
export function setPath(obj, path, value) {
  const keys = path.split('.');
  let cur = obj;
  for (const k of keys.slice(0, -1)) {
    if (cur[k] === null || typeof cur[k] !== 'object' || Array.isArray(cur[k])) cur[k] = {};
    cur = cur[k];
  }
  cur[keys[keys.length - 1]] = value === undefined ? null : structuredClone(value);
}

// Remove a dotted path in place (the value becomes NO RECORD).
export function unsetPath(obj, path) {
  const keys = path.split('.');
  let cur = obj;
  for (const k of keys.slice(0, -1)) {
    if (cur === null || typeof cur !== 'object' || !(k in cur)) return;
    cur = cur[k];
  }
  if (cur !== null && typeof cur === 'object') delete cur[keys[keys.length - 1]];
}

// The entity's `fields` as they stand at `date`. Never modifies the entity.
export function stateAt(entity, date) {
  if (!isValidDate(date)) throw new Error('Invalid date: ' + date);
  const state = structuredClone(entity.fields || {});
  for (const c of changesUpTo(entity, date)) {
    for (const [path, value] of Object.entries(c.set || {})) setPath(state, path, value);
    for (const path of Array.isArray(c.unset) ? c.unset : []) unsetPath(state, path);
  }
  return state;
}

// A copy of the whole entity with `fields` replaced by its state at `date`.
export function entityAt(entity, date) {
  return { ...entity, fields: stateAt(entity, date) };
}

// One value at a date, with the no-record / none distinction kept: { has, value }.
export function valueAt(entity, path, date) {
  return getPath(stateAt(entity, date), path);
}

// Text for a { has, value } result. NO RECORD and NONE are never shown the same way.
// `noneLabel` lets a view say e.g. "UNCLAIMED" for a territory owner.
export const NO_RECORD = 'NO RECORD';
export function displayValue(v, noneLabel = 'NONE') {
  if (!v || !v.has) return NO_RECORD;
  if (v.value === null) return noneLabel;
  return v.value;
}

// How one field changed over time: [{ from, to, v: { has, value } }], from/to = null for open ends.
// A new period starts at every history change that touches the field (or a part of it).
export function fieldTimeline(entity, path) {
  const touches = (k) => k === path || k.startsWith(path + '.') || path.startsWith(k + '.');
  const dates = [...new Set(sortedHistory(entity)
    .filter((c) => Object.keys(c.set || {}).some(touches) || (Array.isArray(c.unset) ? c.unset : []).some(touches))
    .map((c) => c.date))];
  const out = [];
  const push = (from, v) => {
    const last = out[out.length - 1];
    if (last && last.v.has === v.has && JSON.stringify(last.v.value) === JSON.stringify(v.value)) return;
    if (last) last.to = from;
    out.push({ from, to: null, v });
  };
  push(null, getPath(structuredClone(entity.fields || {}), path));
  for (const d of dates) push(d, valueAt(entity, path, d));
  return out;
}
