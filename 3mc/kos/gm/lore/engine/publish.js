// Builds the PUBLIC archive from the full workspace data. Pure function: no file access.
// Anything not explicitly published never leaves the workspace.
import { SCHEMA_VERSION } from './schema.js';

// ||secret|| -> blocks (same visible length, the text itself is gone)
export function redact(text) {
  return String(text ?? '').replace(/\|\|([\s\S]*?)\|\|/g, (_, s) => s.replace(/\S/g, '█'));
}

export function buildPublicArchive(entities, config) {
  const pub = entities.filter((e) => e.status === 'published');
  const ok = new Set(pub.map((e) => e.id));
  const hidden = new Set(entities.filter((e) => !ok.has(e.id)).map((e) => e.id));

  const cleanText = (s) => redact(s).replace(/\[\[([a-z0-9-]+)(?:\|([^\]]*))?\]\]/g,
    (m, id, label) => (ok.has(id) ? m : (label || '[NO RECORD]')));
  const cleanSections = (sections) => Object.fromEntries(Object.entries(sections || {})
    .filter(([, text]) => typeof text === 'string').map(([key, text]) => [key, cleanText(text)]));

  const cleanAccount = (account) => account && typeof account.text === 'string'
    ? { ...account, text: cleanText(account.text) } : account;

  // References to unpublished entities become NO RECORD (key removed), never null:
  // null would publicly state "none", which the data does not say. Clean text strings.
  const DROP = Symbol('drop');
  const cleanRefs = (v) => {
    if (typeof v === 'string') return hidden.has(v) ? DROP : v;
    if (Array.isArray(v)) { const l = v.map(cleanRefs).filter((x) => x !== DROP); return l.length || !v.length ? l : DROP; }  // all hidden: no record, not an empty list
    if (v && typeof v === 'object') {
      const o = {};
      for (const [k, x] of Object.entries(v)) {
        if (hidden.has(k)) continue;
        const c = cleanRefs(x);
        if (c !== DROP) o[k] = c;
      }
      return o;
    }
    return v;
  };
  // A history change pointing to an unpublished entity turns that value into NO RECORD from its date.
  const cleanChange = (h) => {
    const x = { date: h.date, set: {} };
    const unset = (Array.isArray(h.unset) ? h.unset : []).filter((p) => !p.split('.').some((k) => hidden.has(k)));
    for (const [path, val] of Object.entries(h.set || {})) {
      if (path.split('.').some((k) => hidden.has(k))) continue;   // about a hidden entity: drop entirely
      const c = cleanRefs(val);
      if (c === DROP) unset.push(path);
      else if (path === 'article_sections') x.set[path] = cleanSections(c);
      else if (path.startsWith('article_sections.') && typeof c === 'string') x.set[path] = cleanText(c);
      else if (path === 'accounts' && Array.isArray(c)) x.set[path] = c.map(cleanAccount);
      else if (/^accounts\.\d+$/.test(path)) x.set[path] = cleanAccount(c);
      else if (/^accounts\.\d+\.text$/.test(path) && typeof c === 'string') x.set[path] = cleanText(c);
      else x.set[path] = c;
    }
    if (unset.length) x.unset = unset;
    return x;
  };

  const out = pub.map((e) => {
    const c = structuredClone(e);
    delete c.notes;                                   // private notes never exported
    c.body = cleanText(c.body);
    c.summary = cleanText(c.summary);
    c.related = (c.related || []).filter((id) => ok.has(id));
    c.fields = cleanRefs(c.fields || {});
    if ('article_sections' in c.fields) c.fields.article_sections = cleanSections(c.fields.article_sections);
    if (Array.isArray(c.fields.accounts)) c.fields.accounts = c.fields.accounts.map(cleanAccount);
    c.history = (c.history || []).map((h) => {
      const x = cleanChange(h);
      if (h.event && ok.has(h.event)) x.event = h.event;
      return x;                                         // h.note is private
    });
    return c;
  });

  return {
    schema: SCHEMA_VERSION,
    generated: new Date().toISOString(),
    config: { title: config.title, minDate: config.minDate, maxDate: config.maxDate, startDate: config.startDate, archiveMinDate: config.archiveMinDate, archiveMaxDate: config.archiveMaxDate, timelines: config.timelines },
    entities: out,
  };
}
