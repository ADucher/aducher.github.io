// KOSGA data model, version 1. See SCHEMA.md for the full description.
import { isValidDate, inRange, compareDates, dateKey } from './dates.js';
import { stateAt, sortedHistory } from './history.js';

export const SCHEMA_VERSION = 2;

// Visibility dates describe the archive, independently of the subject's lifespan.
export function visibleAt(entry, date) {
  return (!isValidDate(entry.visible_from) || compareDates(date, entry.visible_from) >= 0)
    && (!isValidDate(entry.hidden_from) || compareDates(date, entry.hidden_from) < 0);
}

// Named Markdown sections can be added, changed, or removed through dated history.
const articleSections = (sections) => Object.values(sections || {}).filter((text) => typeof text === 'string');

function articleSectionVersions(entry) {
  return [...articleSections(entry.fields?.article_sections), ...(entry.history || []).flatMap(({ set }) =>
    Object.entries(set || {}).flatMap(([key, value]) => key === 'article_sections' ? articleSections(value) :
      key.startsWith('article_sections.') && typeof value === 'string' ? [value] : []))];
}

export function articleAt(entry, date, { includeConfidential = true } = {}) {
  if (!entry.fields?.article_sections && !entry.history?.some(({ set }) => Object.keys(set || {}).some((key) =>
    key === 'article_sections' || key.startsWith('article_sections.')))) return entry.body || '';
  const sections = Object.entries(stateAt(entry, date).article_sections || {})
    .filter(([name]) => includeConfidential || !name.startsWith('confidential_'))
    .map(([, text]) => text)
    .filter((text) => typeof text === 'string');
  return [entry.body, ...sections].filter(Boolean).join('\n\n');
}

// One entry per entity type. `folder` is the folder under data/, `prefix` starts every id,
// `category` is the archive section it appears in, `form` describes the type's fields (editor form + viewer infobox),
// `fields` is the template for a new entry. Templates hold NO values: a key left out means "no record",
// so nothing is ever assumed (null would mean "explicitly none").
// Field kinds: text, number, date, select (options), color, ref (of: type), refs (list of ids),
// map (object keyed by ids of `of`, e.g. relations), accounts (sourced accounts of an event), json (raw JSON).
const KINDS_BODY = ['star', 'planet', 'dwarf', 'moon', 'asteroid', 'station', 'other'];
export const TYPES = {
  body:       { folder: 'bodies',     prefix: 'bod', category: 'solar-system', label: 'Celestial body / station', fields: {},
                form: [{ k: 'kind', t: 'select', options: KINDS_BODY }, { k: 'parent', t: 'ref', of: 'body', label: 'Orbits' },
                       { k: 'surface', t: 'select', options: ['solid', 'gas', 'none'] }, { k: 'radius_km', t: 'number', label: 'Radius (km)' },
                       { k: 'orbit.a_km', t: 'number', label: 'Orbit: semi-major axis (km)' }, { k: 'orbit.e', t: 'number', label: 'Orbit: eccentricity' },
                       { k: 'orbit.i_deg', t: 'number', label: 'Orbit: inclination (°)' }, { k: 'orbit.period_days', t: 'number', label: 'Orbit: period (days)' },
                       { k: 'orbit.phase_deg', t: 'number', label: 'Orbit: mean anomaly at J2000 (°)' },
                       { k: 'orbit.node_deg', t: 'number', label: 'Orbit: ascending node (°)' }, { k: 'orbit.peri_deg', t: 'number', label: 'Orbit: argument of periapsis (°)' }] },
  faction:    { folder: 'factions',   prefix: 'fac', category: 'factions', label: 'Faction / organization', fields: { relations: {} },
                form: [{ k: 'name', t: 'text', label: 'Official name' }, { k: 'abbreviation', t: 'text' }, { k: 'color', t: 'color' }, { k: 'emblem', t: 'text', label: 'Emblem (media path)' },
                       { k: 'ideology', t: 'text' }, { k: 'government', t: 'text' }, { k: 'currency', t: 'text' }, { k: 'leaders', t: 'refs', of: 'person' },
                       { k: 'parent_faction', t: 'ref', of: 'faction', label: 'Part of' }, { k: 'affiliation', t: 'text' },
                       { k: 'operating_worlds', t: 'refs', of: 'body', label: 'Operating worlds' },
                       { k: 'founder', t: 'ref', of: 'person' }, { k: 'founded', t: 'date' }, { k: 'dissolved', t: 'date' },
                       { k: 'relations', t: 'map', of: 'faction', values: ['alliance', 'war', 'rivalry', 'trade'] }] },
  event:      { folder: 'events',     prefix: 'evt', category: 'history', label: 'Historical event', fields: { participants: [], accounts: [] },
                form: [{ k: 'date', t: 'date', label: 'Start' }, { k: 'end', t: 'date' }, { k: 'participants', t: 'refs' },
                       { k: 'accounts', t: 'accounts', label: 'Accounts' }] },
  location:   { folder: 'locations',  prefix: 'loc', category: 'locations', label: 'Location', fields: {},
                form: [{ k: 'name', t: 'text', label: 'Display name' }, { k: 'kind', t: 'text' }, { k: 'body', t: 'ref', of: 'body', label: 'On body' },
                       { k: 'jurisdiction', t: 'ref', of: 'faction' }, { k: 'jurisdictions', t: 'refs', of: 'faction', label: 'Jurisdiction' }, { k: 'government', t: 'text' },
                       { k: 'lon', t: 'number', label: 'Longitude' }, { k: 'lat', t: 'number', label: 'Latitude' }] },
  person:     { folder: 'personnel',  prefix: 'per', category: 'personnel', label: 'Person', fields: {},
                form: [{ k: 'name', t: 'text', label: 'Display name' }, { k: 'born', t: 'date' }, { k: 'died', t: 'date' },
                       { k: 'faction', t: 'ref', of: 'faction' }, { k: 'role', t: 'text' },
                       { k: 'political_party', t: 'ref', of: 'faction', label: 'Political party' }] },
  technology: { folder: 'technology', prefix: 'tec', category: 'technology', label: 'Technology', fields: {}, form: [] },
  species:    { folder: 'species',    prefix: 'spe', category: 'species', label: 'Sentient species', fields: {},
                form: [{ k: 'origin', t: 'text' }, { k: 'findings', t: 'text' }] },
  document:   { folder: 'documents',  prefix: 'doc', category: 'documents', label: 'In-universe document', fields: {},
                form: [{ k: 'kind', t: 'text' }, { k: 'author', t: 'ref', of: 'person' }, { k: 'origin', t: 'ref', of: 'faction' },
                       { k: 'date', t: 'date' }, { k: 'classification', t: 'text', label: 'Classification (in-universe)' }] },
  classified: { folder: 'classified', prefix: 'cla', category: 'classified', label: 'Classified / conspiracy', fields: {},
                form: [{ k: 'concerns', t: 'refs', label: 'Concerns (entries)' }, { k: 'claimed_by', t: 'refs', label: 'Claimed by' },
                       { k: 'date', t: 'date', label: 'First recorded' }] },
};
// `keys`: field names (map fields as "relations.<faction-id>"), used for hints, history suggestions and the record view.
for (const t of Object.values(TYPES)) {
  t.keys = t.form.map((f) => (f.t === 'map' ? `${f.k}.<${f.of}-id>` : f.k));
  for (const f of t.form) f.label ??= f.k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
}
export const typeOfId = (id) => Object.keys(TYPES).find((ty) => typeof id === 'string' && id.startsWith(TYPES[ty].prefix + '-')) || null;
const ID_RE = /^(bod|fac|evt|loc|per|tec|spe|doc|cla)-[a-z0-9-]+$/;
export const looksLikeId = (v) => typeof v === 'string' && ID_RE.test(v);

export const CATEGORIES = [
  ['solar-system', 'Solar System'], ['factions', 'Factions'], ['history', 'History'],
  ['locations', 'Locations'], ['personnel', 'Personnel'], ['technology', 'Technology'],
  ['species', 'Sentient Species'], ['documents', 'Documents'], ['classified', 'Classified'],
];

export const STATUSES = ['draft', 'published'];

export function slugify(title) {
  return String(title).normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'untitled';
}

export function makeId(type, title, existingIds = new Set()) {
  const base = `${TYPES[type].prefix}-${slugify(title)}`;
  let id = base, n = 2;
  while (existingIds.has(id)) id = `${base}-${n++}`;
  return id;
}

// Upgrades an entry written with an older schema version (in place). Returns true if it changed.
// v1 -> v2: faction `leader` (one person) became `leaders` (a list), in fields and in history.
export function migrate(e) {
  if (!e || (e.schema ?? 1) >= SCHEMA_VERSION) return false;
  if ((e.schema ?? 1) < 2 && e.type === 'faction') {
    const toList = (v) => (v === null ? null : [v]);
    if (e.fields && 'leader' in e.fields) { e.fields.leaders = toList(e.fields.leader); delete e.fields.leader; }
    for (const h of e.history || []) {
      if (h.set && 'leader' in h.set) { h.set.leaders = toList(h.set.leader); delete h.set.leader; }
      if (Array.isArray(h.unset)) h.unset = h.unset.map((k) => (k === 'leader' ? 'leaders' : k));
    }
  }
  e.schema = SCHEMA_VERSION;
  return true;
}

export function newEntity(type, title, existingIds) {
  const now = new Date().toISOString();
  return {
    id: makeId(type, title, existingIds), type, schema: SCHEMA_VERSION,
    title, status: 'draft', summary: '', tags: [], image: null,
    valid: { from: null, to: null },
    fields: structuredClone(TYPES[type].fields),
    history: [], related: [], notes: '',
    created: now, updated: now,
  };
}

// Finds [[id]] and [[id|label]] links in markdown.
export function extractLinks(md) {
  const out = [];
  for (const m of String(md || '').matchAll(/\[\[([a-z0-9-]+)(?:\|[^\]]*)?\]\]/g)) out.push(m[1]);
  return out;
}

// Media paths used by an entry: `image`, faction `emblem`, and ![alt](media/...) in its text.
export function mediaOf(e) {
  const out = [];
  if (e.image) out.push(e.image);
  if (e.fields?.emblem) out.push(e.fields.emblem);
  for (const text of [e.body || '', ...articleSectionVersions(e)]) {
    for (const m of text.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)) if (!/^https?:/.test(m[1])) out.push(m[1]);
  }
  return out;
}

// 2.5: links, references and media of ONE entry. `ids` = Map id -> entity, `media` = Set of "media/<file>" (optional).
// Unknown id / missing media = error; a published entry pointing to a draft = warning (shown as NO RECORD publicly).
export function linkIssues(e, ids, media, config) {
  const out = [];
  const add = (level, msg) => out.push({ level, id: e.id, msg });
  const chapters = config?.timelines?.length ? config.timelines : config ? [config] : [];
  const ranges = chapters.filter(({ minDate, maxDate }) => isValidDate(minDate) && isValidDate(maxDate));
  const ref = (label, r, want, changeDate) => {
    if (r == null || r === '' || r === 'archive') return;
    const t = ids.get(r);
    if (!t) return add('error', `${label}: unknown id "${r}"`);
    if (want && t.type !== want) add('warning', `${label}: "${r}" is a ${t.type}, expected a ${want}`);
    if (e.status === 'published' && t.status !== 'published') add('warning', `${label}: links to draft "${r}" (shown as NO RECORD publicly)`);
    // Related links are omitted until the target is visible.
    if (label === 'related') return;
    // the target only becomes visible later than this entry: the link shows as plain text until then
    const sourceDates = [e.visible_from, e.type === 'event' ? e.fields?.date : undefined, changeDate].filter(isValidDate);
    if (isValidDate(t.visible_from) &&
        (!ranges.length || ranges.some(({ minDate, maxDate }) => inRange(t.visible_from, minDate, maxDate))) &&
        sourceDates.every((date) => compareDates(date, t.visible_from) < 0))
      add('warning', `${label}: "${r}" is only visible from ${t.visible_from}; before that the link shows as plain text (check this text doesn't reveal it)`);
  };
  for (const r of e.related || []) ref('related', r);
  for (const l of extractLinks(e.body)) ref('link in text', l);
  for (const [key, text] of Object.entries(e.fields?.article_sections || {})) {
    for (const l of extractLinks(text)) ref('article section ' + key, l);
  }
  for (const l of extractLinks(e.summary)) ref('link in summary', l);
  const form = TYPES[e.type]?.form || [];
  const checkFields = (where, obj, only, date) => {
    for (const f of form) {
      if (only && !only.has(f.k) && !(f.t === 'map' && [...only].some((k) => k.startsWith(f.k + '.')))) continue;
      const v = only ? obj[f.k] : f.k.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
      if (f.t === 'ref') ref(`${where}${f.k}`, v, f.of, date);
      else if (f.t === 'refs' && Array.isArray(v)) v.forEach((x) => ref(`${where}${f.k}`, x, f.of, date));
      else if (f.t === 'map') {
        if (only) { for (const k of only) if (k.startsWith(f.k + '.')) ref(`${where}${k}`, k.slice(f.k.length + 1), f.of, date); }
        else if (v && typeof v === 'object') for (const k of Object.keys(v)) ref(`${where}${f.k}`, k, f.of, date);
      }
    }
  };
  checkFields('fields.', e.fields || {});
  (e.fields?.accounts || []).forEach((a, i) => {
    if (!a?.source) add('warning', `account ${i + 1}: no source (every account needs one: a faction, a person or "archive")`);
    else { ref(`account ${i + 1} source`, a.source); const st = ids.get(a.source)?.type; if (st && !['faction', 'person'].includes(st)) add('warning', `account ${i + 1}: source "${a.source}" is a ${st}, expected a faction or person`); }
    for (const d of a?.documents || []) ref(`account ${i + 1} document`, d, 'document');
  });
  for (const k of Object.keys(e.fields?.relations || {})) if (k === e.id) add('warning', 'relations: a faction has a relation with itself');
  (e.history || []).forEach((h) => {
    if (h?.set && typeof h.set === 'object') {
      checkFields(`history ${h.date} `, h.set, new Set(Object.keys(h.set)), h.date);
      const sections = { ...h.set.article_sections };
      for (const [key, text] of Object.entries(h.set)) {
        if (key.startsWith('article_sections.')) sections[key.slice('article_sections.'.length)] = text;
      }
      for (const [key, text] of Object.entries(sections)) {
        for (const id of extractLinks(text)) ref(`history ${h.date} article section ${key}`, id, undefined, h.date);
      }
    }
    ref(`history ${h?.date} event`, h?.event, 'event', h?.date);
  });
  if (media) {
    for (const m of mediaOf(e)) {
      if (!m.startsWith('media/')) add('warning', `image "${m}" is not in the media folder`);
      else if (!media.has(m)) add('error', `missing media file "${m}"`);
    }
  }
  return out;
}

// Returns a list of { level: 'error'|'warning', id, msg }. `media`: optional Set of "media/<file>" that exist.
export function validateAll(entities, config, media) {
  const issues = [];
  const add = (level, id, msg) => issues.push({ level, id, msg });
  const ids = new Map(entities.map((e) => [e.id, e]));
  const min = config.archiveMinDate || config.minDate, max = config.archiveMaxDate || config.maxDate;
  // origins (founded, born, exists from) may be before the archive starts: real history up to 2000
  const checkDate = (id, label, d, originOk = false) => {
    if (d == null || d === '') return;
    if (!isValidDate(d)) add('error', id, `${label}: invalid date "${d}" (use YYYY, YYYY-MM or YYYY-MM-DD)`);
    else if (min && max && !inRange(d, min, max) && !(originOk && !config.archiveMinDate && compareDates(d, max) <= 0)) add('warning', id, `${label}: ${d} is outside ${min}–${max}`);
  };

  for (const e of entities) {
    const t = TYPES[e.type];
    if (!t) { add('error', e.id, `unknown type "${e.type}"`); continue; }
    if (!e.id || !e.id.startsWith(t.prefix + '-')) add('error', e.id, `id must start with "${t.prefix}-"`);
    if (!e.title) add('error', e.id, 'missing title');
    if (!STATUSES.includes(e.status)) add('error', e.id, `invalid status "${e.status}"`);
    if (e.is_classified !== undefined && typeof e.is_classified !== 'boolean')
      add('error', e.id, 'is_classified must be a boolean');
    if (e.schema !== SCHEMA_VERSION) add('warning', e.id, `schema version ${e.schema}, expected ${SCHEMA_VERSION}`);
    checkDate(e.id, 'valid.from', e.valid?.from, true);
    checkDate(e.id, 'valid.to', e.valid?.to);
    checkDate(e.id, 'visible_from', e.visible_from, true);
    checkDate(e.id, 'hidden_from', e.hidden_from);
    checkDate(e.id, 'declassified_from', e.declassified_from);
    if (isValidDate(e.visible_from) && isValidDate(e.hidden_from) && compareDates(e.visible_from, e.hidden_from) >= 0)
      add('error', e.id, 'hidden_from must be later than visible_from');
    (e.history || []).forEach((h, i) => {
      if (!h.date) add('error', e.id, `history[${i}]: missing date`);
      else checkDate(e.id, `history[${i}]`, h.date);
      const hasUnset = Array.isArray(h.unset) && h.unset.length > 0;
      if (h.unset !== undefined && (!Array.isArray(h.unset) || h.unset.some((k) => typeof k !== 'string' || !k)))
        add('error', e.id, `history[${i}]: "unset" must be a list of field names`);
      if ((!h.set || typeof h.set !== 'object') && !hasUnset) add('error', e.id, `history[${i}]: needs "set" or "unset"`);
      for (const k of hasUnset ? h.unset : []) if (h.set && k in h.set) add('error', e.id, `history[${i}]: "${k}" is both set and unset`);
    });
    const f = e.fields || {};
    for (const k of ['founded', 'born']) checkDate(e.id, `fields.${k}`, f[k], true);
    for (const k of ['dissolved', 'date', 'end', 'died']) checkDate(e.id, `fields.${k}`, f[k]);
    issues.push(...linkIssues(e, ids, media, config));
  }
  consistency(entities, ids, add, max);
  return issues;
}

// ---------- 1.4 consistency checks (all warnings unless the data contradicts itself) ----------
const LIFE_KEYS = { faction: ['founded', 'dissolved'], person: ['born', 'died'], event: ['date', 'end'] };
const ok = (d) => typeof d === 'string' && isValidDate(d);

// When an entity exists: { from, to, fromLabel, toLabel } (null = unknown, no check made).
// Uses `valid`, then type dates (founded/dissolved, born/died, date/end) as they stand at the end of history.
export function lifespan(e, maxDate = '2101-01-01') {
  let f = {};
  try { f = stateAt(e, maxDate); } catch { /* invalid date already reported */ }
  const [a, b] = LIFE_KEYS[e.type] || [];
  const from = ok(e.valid?.from) ? e.valid.from : ok(f[a]) ? f[a] : null;
  const to = ok(e.valid?.to) ? e.valid.to : ok(f[b]) ? f[b] : null;
  return { from, to, fromLabel: ok(e.valid?.from) ? 'valid.from' : a, toLabel: ok(e.valid?.to) ? 'valid.to' : b };
}

function consistency(entities, ids, add, maxDate) {
  const life = new Map(entities.map((e) => [e.id, lifespan(e, maxDate)]));
  const outside = (L, d) => (L.from && compareDates(d, L.from) < 0) || (L.to && compareDates(d, L.to) > 0);
  const span = (L) => `${L.from || '?'} – ${L.to || '?'}`;
  // ids referenced by a value (strings, arrays, object keys)
  const refsIn = (v, out = []) => {
    if (typeof v === 'string') { if (ids.has(v)) out.push(v); }
    else if (Array.isArray(v)) v.forEach((x) => refsIn(x, out));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (ids.has(k)) out.push(k); refsIn(x, out); }
    return out;
  };
  const checkRefAt = (e, where, ref, d) => {
    const L = life.get(ref);
    if (ref !== e.id && L && outside(L, d)) add('warning', e.id, `${where}: refers to ${ref} on ${d}, but it exists only ${span(L)}`);
  };

  // bodies: what orbits what must not loop (checked at the start and the end of the archive)
  for (const e of entities) if (e.type === 'body') for (const d of ['2000-01-01', '2101-01-01']) {
    const seen = new Set([e.id]); let cur = e;
    while (cur) {
      let par; try { par = stateAt(cur, d).parent; } catch { break; }
      if (!par || !ids.has(par)) break;
      if (seen.has(par)) { add('error', e.id, `orbit loop on ${d}: ${[...seen].join(' → ')} → ${par}`); break; }
      seen.add(par); cur = ids.get(par);
    }
  }

  for (const e of entities) {
    const L = life.get(e.id), f = e.fields || {};
    // order of the entity's own dates
    if (L.from && L.to && compareDates(L.from, L.to) > 0) add('error', e.id, `${L.toLabel} (${L.to}) is before ${L.fromLabel} (${L.from})`);
    for (const [a, b] of [['founded', 'dissolved'], ['born', 'died'], ['date', 'end']]) {
      if (ok(f[a]) && ok(f[b]) && compareDates(f[a], f[b]) > 0) add('error', e.id, `fields.${b} (${f[b]}) is before fields.${a} (${f[a]})`);
    }
    // participants of an event must exist when it starts
    if (e.type === 'event' && ok(f.date)) for (const p of f.participants || []) if (ids.has(p)) checkRefAt(e, 'participant', p, f.date);

    const seen = new Map();
    sortedHistory(e).forEach((h) => {
      const where = `history ${h.date}`;
      const changed = [...Object.keys(h.set || {}), ...(Array.isArray(h.unset) ? h.unset : [])];
      const retrospective = L.to && compareDates(h.date, L.to) > 0 && changed.length > 0 &&
        changed.every((path) => path === 'recorded_operating_region' || path === 'article_sections' || path.startsWith('article_sections.'));
      if (!retrospective && outside(L, h.date)) add('warning', e.id, `${where}: change outside its own existence (${span(L)})`);
      for (const r of refsIn(h.set || {})) checkRefAt(e, where, r, h.date);
      for (const k of Object.keys(h.set || {})) for (const seg of k.split('.')) if (ids.has(seg)) checkRefAt(e, where, seg, h.date);
      const ev = h.event && ids.get(h.event);
      if (ev && ok(ev.fields?.date) && compareDates(ev.fields.date, h.date) > 0) {
        add('warning', e.id, `${where}: caused by ${h.event}, which only starts on ${ev.fields.date}`);
      }
      // the same field changed twice on the same date: the order in the list decides, probably a mistake
      for (const k of changed) {
        const key = `${dateKey(h.date)}|${k}`;
        if (seen.has(key)) add('warning', e.id, `${where}: "${k}" is changed twice on the same date`);
        seen.set(key, true);
      }
    });
  }
}
