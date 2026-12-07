// KOSGA links: every reference between entries (for "linked from" and related lists), and search.
import { extractLinks } from './schema.js';
import { plainText } from './markdown.js';
import { stateAt } from './history.js';

// All ids an entry points to (text links, related, any id in fields or history).
export function refsOf(e, ids) {
  const out = new Set();
  const walk = (v) => {
    if (typeof v === 'string') { if (ids.has(v)) out.add(v); }
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (ids.has(k)) out.add(k); walk(x); }
  };
  for (const l of extractLinks(e.body)) if (ids.has(l)) out.add(l);
  walk(e.related); walk(e.fields);
  for (const h of e.history || []) { walk(h.set); if (ids.has(h.event)) out.add(h.event); }
  out.delete(e.id);
  return out;
}

// Map id -> Set of ids that point to it.
export function backlinks(entities) {
  const ids = new Set(entities.map((e) => e.id));
  const back = new Map(entities.map((e) => [e.id, new Set()]));
  for (const e of entities) for (const r of refsOf(e, ids)) back.get(r).add(e.id);
  return back;
}

// Search index: one compact record per entry. Built at export from PUBLIC data only (redactions already removed).
export function buildSearchIndex(entities) {
  return entities.map((e) => ({
    id: e.id, type: e.type, title: e.title, summary: e.summary || '', tags: e.tags || [],
    text: plainText(e.body),
  }));
}

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

// Every word of the query must match somewhere. Title matches rank first. Returns [{ ...record, score, snippet }].
export function search(index, query, max = 50) {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const res = [];
  for (const r of index) {
    const title = norm(r.title), sum = norm(r.summary), tags = r.tags.map(norm), text = norm(r.text), id = r.id;
    let score = 0, ok = true;
    for (const w of words) {
      let s = 0;
      if (title === w) s += 100; else if (title.startsWith(w)) s += 50; else if (title.includes(w)) s += 30;
      if (tags.some((t) => t === w)) s += 20; else if (tags.some((t) => t.includes(w))) s += 10;
      if (sum.includes(w)) s += 8;
      if (id.includes(w)) s += 5;
      if (text.includes(w)) s += 3;
      if (!s) { ok = false; break; }
      score += s;
    }
    if (!ok) continue;
    const at = text.indexOf(words[0]);
    const snippet = at < 0 ? '' : (at > 40 ? '…' : '') + r.text.slice(Math.max(0, at - 40), at + 120) + (at + 120 < r.text.length ? '…' : '');
    res.push({ ...r, score, snippet });
  }
  return res.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, max);
}

// Diplomatic relations at a date. Each faction states its own relations; both sides are kept.
// Returns [{ a, b, ab, ba }]: ab = what a states about b (undefined = nothing stated), ba = the reverse.
export function relationsAt(entities, date) {
  const facs = entities.filter((e) => e.type === 'faction');
  const ids = new Set(facs.map((f) => f.id));
  const pairs = new Map();
  for (const f of facs) {
    let rel = {};
    try { rel = stateAt(f, date).relations || {}; } catch { /* invalid date */ }
    for (const [other, v] of Object.entries(rel)) {
      if (!ids.has(other) || other === f.id) continue;
      const [a, b] = [f.id, other].sort();
      const p = pairs.get(a + '|' + b) || { a, b };
      if (f.id === a) p.ab = v; else p.ba = v;
      pairs.set(a + '|' + b, p);
    }
  }
  return [...pairs.values()];
}
