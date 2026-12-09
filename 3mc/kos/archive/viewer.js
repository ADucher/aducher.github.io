// KOSGA public viewer: MOTHER-style shell (2.1), articles (2.2), search (2.3), timeline (1.3).
// All lore comes from data/archive.json. All styling is in theme.css.
import { CATEGORIES, TYPES, lifespan, visibleAt, articleAt } from './engine/schema.js';
import { stateAt, getPath, displayValue, sortedHistory, fieldTimeline } from './engine/history.js';
import { isValidDate, compareDates, inRange, dateKey } from './engine/dates.js';
import { dayIndex, dateAtIndex, clampDate, addTime, recentEntries, eventMarkers } from './engine/timeline.js';
import { renderMarkdown, plainText } from './engine/markdown.js';
import { backlinks, buildSearchIndex, search, relationsAt } from './engine/links.js';
import { Globe, buildRaster, stylesAt } from './engine/globe.js';
import { ownersAt } from './engine/geo.js';
import { System3D, bodyStates } from './engine/system3d.js';
import { daysSinceJ2000, dateOfDays } from './engine/orbits.js';
import { rgbOf } from './engine/globe.js';

const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// A.all / ALL: every published entry. A.entities / byId: only the entries visible at the selected date (rebuilt by
// setDate). The visible list and index are used for navigation and entry references.
let A = null, byId = new Map(), ALL = new Map(), back = new Map(), searchIndex = null, allMarkers = [];
let timelines = [], chapter;
let factionAbbreviations = new Map();
let D = null, route = '#/', markers = [], playTimer = null, deadOpen = true, smallOpen = true;   // D = selected date, always YYYY-MM-DD

const categoryOf = (e) => TYPES[e.type]?.category;
let showAll = false, dateBeforeShowAll = null;
let classifiedMode = 'false';
let showAllBadge = false, classifiedBadge = false;
const isClassified = (e) => e.type === 'classified' || e.is_classified === true;
function allowsClassification(e) {
  if (classifiedMode === 'only') return e.is_classified === true;
  return classifiedMode === 'true' || !isClassified(e) ||
    (isValidDate(e.declassified_from) && compareDates(D, e.declassified_from) >= 0);
}
function applyVisibility() {
  A.entities = A.all.filter((e) => {
    if (!allowsClassification(e)) return false;
    if (showAll) return true;
    if (!visibleAt(e, D)) return false;
    if (e.type === 'event' && isValidDate(e.fields?.date) && compareDates(D, e.fields.date) < 0) return false;
    if (e.type !== 'faction') return true;
    const { founded } = stateAt(e, D);
    const { from } = lifespan(e);
    return (!isValidDate(founded) || compareDates(D, founded) >= 0) &&
      (!from || compareDates(D, from) >= 0);
  });
  byId = new Map(A.entities.map((e) => [e.id, e]));
  factionAbbreviations = new Map();
  for (const faction of A.entities.filter((e) => e.type === 'faction')) {
    const abbreviation = stateAt(faction, D).abbreviation;
    if (!abbreviation) continue;
    factionAbbreviations.set(abbreviation, factionAbbreviations.has(abbreviation) ? null : faction.id);
  }
  markers = allMarkers.filter((m) => inRange(m.date, MIN(), MAX()) && allowsClassification(ALL.get(m.id)));
  const c = document.getElementById('reccount'); if (c) c.textContent = `${A.entities.length} RECORD${A.entities.length === 1 ? '' : 'S'}`;
}
const catName = (id) => CATEGORIES.find((c) => c[0] === id)?.[1] || id;
const titleAt = (e) => (['person', 'location'].includes(e.type) ? stateAt(e, D).name || e.title : e.title);
const link = (id, label) => (byId.has(id) ? `<a href="#/e/${id}">${esc(label || titleAt(byId.get(id)))}</a>` : `<span class="dim">${esc(label || 'NO RECORD')}</span>`);
const mdOpts = { link, abbreviation: (word) => {
  const id = factionAbbreviations.get(word);
  return id ? link(id, word) : null;
} };

// ---------- category tiles: white line drawings (SVG, drawn in code) + description ----------
const SVG = (inner) => `<svg class="draw" viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const CAT = {
  'solar-system': ['ORBITAL MAP · BODIES · JURISDICTIONS', SVG('<circle cx="32" cy="32" r="4"/><ellipse cx="32" cy="32" rx="13" ry="13"/><ellipse cx="32" cy="32" rx="22" ry="22" stroke-dasharray="2 3"/><ellipse cx="32" cy="32" rx="30" ry="30"/><circle cx="45" cy="32" r="2" fill="currentColor"/><circle cx="16.5" cy="16.5" r="2.5"/><circle cx="53" cy="53" r="1.5" fill="currentColor"/>')],
  factions: ['DOSSIERS · RELATIONS · TERRITORY', SVG('<path d="M14 58V6"/><path d="M14 8c8-4 14 4 22 0s12-2 16 0v22c-4-2-8-4-16 0s-14-4-22 0"/><path d="M10 58h10"/><circle cx="33" cy="19" r="5"/>')],
  history: ['EVENTS · ACCOUNTS · CHRONOLOGY', SVG('<path d="M18 6h28M18 58h28"/><path d="M21 6c0 14 22 16 22 26S21 44 21 58M43 6c0 14-22 16-22 26s22 12 22 26"/><path d="M27 52c2-3 8-3 10 0" /><path d="M28 16h8"/>')],
  locations: ['SETTLEMENTS · STATIONS · SITES', SVG('<path d="M32 40s-12-12-12-22a12 12 0 0 1 24 0c0 10-12 22-12 22z"/><circle cx="32" cy="18" r="4"/><path d="M6 50l14-6 12 6 12-6 14 6M6 58l14-6 12 6 12-6 14 6" stroke-dasharray="3 2"/>')],
  personnel: ['INDIVIDUAL RECORDS', SVG('<rect x="8" y="10" width="48" height="44"/><circle cx="25" cy="27" r="7"/><path d="M13 48c2-8 22-8 24 0"/><path d="M40 22h10M40 30h10M40 38h7"/>')],
  technology: ['SYSTEMS · VESSELS · ARMAMENTS', SVG('<path d="M32 4c8 8 10 20 8 34H24c-2-14 0-26 8-34z"/><circle cx="32" cy="20" r="4"/><path d="M24 30l-8 10v8l8-6M40 30l8 10v8l-8-6"/><path d="M27 42l-1 8M32 42v14M37 42l1 8"/>')],
  species: ['BIOLOGICAL RECORDS', SVG('<path d="M20 4c0 14 24 14 24 28S20 46 20 60M44 4c0 14-24 14-24 28s24 14 24 28"/><path d="M23 12h18M26 20h12M26 44h12M23 52h18M30 32h4"/>')],
  documents: ['PRIMARY SOURCES · TRANSMISSIONS', SVG('<path d="M14 4h26l10 10v46H14z"/><path d="M40 4v10h10"/><path d="M20 22h24M20 29h24M20 36h18M20 43h24M20 50h12"/>')],
  classified: ['█████ ███ ████████', SVG('<path d="M6 16h18l4 5h30v35H6z"/><path d="M14 30h20" stroke-width="4"/><path d="M14 40h30" stroke-width="4"/><path d="M14 49h12" stroke-width="4"/>')],
};

// ---------- shell ----------
function shell() {
  return `<header class="top">
    <a href="../" class="back-btn">Back</a>
    <a href="#/" class="brand"><img class="kos" src="kos-icon.png" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'kos ph',textContent:'[KOS]'}))">
      <span><span class="t1">KINGDOM OF SOL</span><span class="t2">GALACTIC ARCHIVES</span></span></a>
    <div class="terminal-controls"><div class="terminal-modes" hidden><button type="button" data-mode="showall" aria-pressed="false" hidden>[ShowAll]</button><button type="button" data-mode="classified" hidden></button></div></div>
  </header>
  <section class="timeline" aria-label="Timeline">
    <select class="tl-chapter" id="tl-chapter" aria-label="Timeline chapter"${timelines.length < 2 ? ' hidden' : ''}>${timelines.map((item) => `<option value="${esc(item.id)}">${esc(item.title)}</option>`).join('')}</select>
    <div class="tl-top">
      <div class="tl-ctrl">
        <button type="button" data-a="prevEvt" title="Previous event" aria-label="Previous event">|&lt;</button>
        <button type="button" data-a="play" id="tl-play" title="Play / pause">PLAY</button>
        <select id="tl-speed" title="Playback speed" aria-label="Playback speed"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select>
        <button type="button" data-a="nextEvt" title="Next event" aria-label="Next event">&gt;|</button>
        <button type="button" data-zoom="-1" aria-label="Zoom out" title="Zoom out" disabled>−</button>
        <button type="button" data-zoom="1" aria-label="Zoom in" title="Zoom in">+</button>
        <input id="tl-input" size="10" aria-label="Date" title="Type a date: YYYY, YYYY-MM or YYYY-MM-DD">
      </div>
    </div>
    <div class="tl-track"><div class="tl-ticks"></div><input type="range" id="tl-range" min="0" step="1" aria-label="Timeline"></div>
    <div class="tl-eras" aria-hidden="true"></div>
    <label class="tl-pan" hidden><span>PAN</span><input type="range" id="tl-pan" min="0" step="1" aria-label="Pan timeline"></label>
    <div class="tl-era" id="tl-era"></div>
    <div class="tl-now" id="tl-now"></div>
  </section>
  <form class="query" id="qform" role="search">
    <input id="q" aria-label="Search records" placeholder="SEARCH ALL RECORDS_" autocomplete="off"><button type="submit">ENTER</button></form>
  <main id="content"></main>
  <footer class="foot"><span id="reccount">${A.entities.length} RECORD${A.entities.length === 1 ? '' : 'S'}</span></footer>`;
}

// ---------- pages ----------
function home() {
  const tiles = CATEGORIES.filter(([id]) => id !== 'classified').map(([id, name]) => {
    const n = A.entities.filter((e) => categoryOf(e) === id).length;
    return `<a class="tile" href="#/c/${id}"><span class="tile-heading">${CAT[id][1]}<span class="n">${n} RECORD${n === 1 ? '' : 'S'}</span></span>
      <span class="name">${esc(name)}</span><span class="desc">${esc(CAT[id][0])}</span></a>`;
  }).join('');
  const recent = recentEntries(A.entities, D);
  const visibleMarkers = markers.filter((m) => byId.has(m.id));
  const latestDate = visibleMarkers.findLast((m) => compareDates(m.date, D) <= 0)?.date;
  const latest = visibleMarkers.filter((m) => m.date === latestDate);
  return `<div class="home"><div class="home-main"><nav class="tiles" aria-label="Archive sections">${tiles}</nav></div>
    <aside class="side">
      <div class="panel"><div class="label">LATEST ${latest.length > 1 ? 'EVENTS' : 'EVENT'}</div><div>${latest.length ? latest.map((m) => `<div><span class="dim">${esc(byId.get(m.id).fields.date)}</span> ${link(m.id)}</div>`).join('') : '<span class="dim">NO EARLIER EVENT ON RECORD.</span>'}</div></div>
      <div class="panel dimline"><div class="label">RECENT ENTRIES</div><div>${recent.map((e) => link(e.id)).join('<br>') || '<span class="dim">NO RECORDS.</span>'}</div></div>
    </aside></div>`;
}

function existsNote(e) {
  const L = lifespan(e);
  if (L.from && compareDates(D, L.from) < 0) return `UNKNOWN IN ${D}`;
  if (L.to && (e.type === 'faction' ? compareDates(D, L.to) >= 0 : compareDates(D, L.to) > 0))
    return `NO LONGER IN EXISTENCE AT ${D}`;
  return '';
}
const isEmblemPath = (path) => typeof path === 'string' && /^media\/[^"<>]+\.(png|jpe?g|gif|webp|svg)$/i.test(path);
function factionThumbnail(e) {
  const emblem = stateAt(e, D).emblem;
  return isEmblemPath(emblem) ? `<img class="faction-thumbnail" src="${esc(emblem)}" alt="">` : '';
}
const entryRow = (e, emblemFaction) => { const x = existsNote(e);
  const factions = e.type === 'location' ? locationJurisdictions(stateAt(e, D)).map((id) => byId.get(id)).filter(Boolean) : emblemFaction ? [emblemFaction] : [];
  const name = `<span class="faction-label">${factions.map(factionThumbnail).join('')}${esc(titleAt(e))}</span>`;
  return `<a href="#/e/${e.id}" class="${x ? 'gone' : ''}">${name}<span class="dim">${esc(e.summary || '')}${x ? ` · ${x}` : ''}</span></a>`; };
const sortT = (l) => [...l].sort((a, b) => titleAt(a).localeCompare(titleAt(b)));

function factionRoster(items, selection) {
  const entries = items.filter((e) => {
    const { from } = lifespan(e);
    return !from || compareDates(D, from) >= 0;
  });
  const parents = new Map(entries.map((e) => [e.id, stateAt(e, D).parent_faction]));
  const children = new Map();
  const roots = [];
  for (const e of entries) {
    const seen = new Set([e.id]);
    let ancestor = parents.get(e.id);
    while (parents.has(ancestor) && !seen.has(ancestor)) {
      seen.add(ancestor);
      ancestor = parents.get(ancestor);
    }
    const parent = parents.get(e.id);
    if (!parents.has(parent) || seen.has(ancestor)) roots.push(e);
    else (children.get(parent) || children.set(parent, []).get(parent)).push(e);
  }
  const isSmall = (e) => e.tags?.includes('small-faction');
  const isDissolved = (e) => !showAll && !!existsNote(e);
  const isActive = (e) => !isDissolved(e);
  const groups = entries.filter((e) => isActive(e) && !isSmall(e) &&
    (e.tags?.includes('main-faction') || (roots.includes(e) && children.has(e.id))));
  const selectedParty = entries.find((e) => e.id === selection && isActive(e) && e.tags?.includes('political-party'));
  const selected = groups.find((e) => e.id === (selectedParty ? parents.get(selectedParty.id) : selection));
  const tab = (path, label, current, thumbnail = '') => `<a href="${path}"${current ? ' aria-current="page"' : ''}>${thumbnail}${esc(label)}</a>`;
  const tabs = `<nav class="faction-tabs" aria-label="Faction groups">${tab('#/c/factions', 'Main factions', !selected)}${groups.map((e) => tab('#/c/factions/' + e.id, e.title, e === selected, factionThumbnail(e))).join('')}</nav>`;
  const row = (e, sameGroup = () => true) => {
    const descendants = (children.get(e.id) || []).filter(sameGroup);
    const sections = new Map();
    for (const child of descendants) {
      const group = stateAt(child, D).roster_group || '';
      if (!sections.has(group)) sections.set(group, []);
      sections.get(group).push(child);
    }
    const rows = [...sections].map(([group, members]) => {
      const content = members.map((child) => row(child, sameGroup)).join('');
      return group ? `<section class="directory-group"><h2 class="label">${esc(group)}</h2>${content}</section>` : content;
    }).join('');
    return `<div data-faction="${esc(e.id)}">${entryRow(e, e)}${rows ? `<div class="faction-children">${rows}</div>` : ''}</div>`;
  };
  if (selected) {
    const parties = (children.get(selected.id) || []).filter((e) => isActive(e) && e.tags?.includes('political-party'));
    const partyTabs = parties.length
      ? `<nav class="faction-tabs" aria-label="Political parties">${tab('#/c/factions/' + selected.id, 'All ' + selected.title, !selectedParty)}${parties.map((e) => tab('#/c/factions/' + e.id, e.title, e === selectedParty, factionThumbnail(e))).join('')}</nav>` : '';
    return `${tabs}${partyTabs}<div class="list">${row(selectedParty || selected)}</div>`;
  }

  const sectionRoots = { active: [], dissolved: [] };
  const collect = (e, parentGroup) => {
    const group = isDissolved(e) ? 'dissolved' : 'active';
    if (group !== parentGroup) sectionRoots[group].push(e);
    for (const child of children.get(e.id) || []) collect(child, group);
  };
  roots.forEach((e) => collect(e));
  const active = sectionRoots.active.filter((e) => !isSmall(e));
  const dissolved = sectionRoots.dissolved;
  const small = sectionRoots.active.filter(isSmall);
  const rows = (items, filter) => items.map((e) => row(e, filter)).join('');
  return `${tabs}<div class="list">${rows(active, isActive) || '<p class="dim">NO ACTIVE MAIN FACTIONS.</p>'}</div>${dissolved.length ?
    `<details class="deadtab"${deadOpen ? ' open' : ''}><summary>DISSOLVED FACTIONS (${dissolved.length})</summary><div class="list">${rows(dissolved, isDissolved)}</div></details>` : ''}${small.length ?
    `<details class="smalltab"${smallOpen ? ' open' : ''}><summary>SMALL FACTIONS (${small.length})</summary><div class="list">${rows(small, isActive)}</div></details>` : ''}`;
}

function factionChain(id) {
  const chain = [];
  const seen = new Set();
  let faction = byId.get(id);
  while (faction?.type === 'faction' && !seen.has(faction.id)) {
    const { from } = lifespan(faction);
    if (from && compareDates(D, from) < 0) break;
    chain.unshift(faction);
    seen.add(faction.id);
    faction = byId.get(stateAt(faction, D).parent_faction);
  }
  return chain;
}

const locationJurisdictions = (state) => state.jurisdictions?.length ? state.jurisdictions : state.jurisdiction ? [state.jurisdiction] : [];

function groupedDirectory(items, kind, selection) {
  const roots = new Map(), groups = new Map(), ungrouped = [];
  const personnel = kind === 'personnel';
  for (const entry of items) {
    const { from } = lifespan(entry);
    if (from && compareDates(D, from) < 0) continue;
    const state = stateAt(entry, D);
    const body = byId.get(state.body);
    const path = personnel ? factionChain(state.faction)
      : [...(body?.type === 'body' ? [body] : []), ...(state.jurisdictions?.length > 1 ? [] : factionChain(locationJurisdictions(state)[0]).slice(-1))];
    let branches = roots, group, key = '';
    for (const parent of path) {
      key = key ? `${key}~${parent.id}` : parent.id;
      group = branches.get(parent.id);
      if (!group) {
        group = { key, parent, children: new Map(), entries: [] };
        branches.set(parent.id, group);
        groups.set(key, group);
      }
      branches = group.children;
    }
    (group?.entries || ungrouped).push(entry);
  }

  const since = (e) => e.visible_from || lifespan(e).from || A.config.minDate;
  const ordered = (branches) => [...branches.values()].sort(({ parent: a }, { parent: b }) =>
    (personnel ? compareDates(since(a), since(b)) : 0) || a.title.localeCompare(b.title));
  const list = (entries, faction) => entries.map((e) => entryRow(e, faction)).join('');
  const groupFlag = (group) => group.parent.type === 'faction' ? factionThumbnail(group.parent) : '';
  const row = (group) => {
    const children = ordered(group.children).map(row).join('');
    const faction = group.parent.type === 'faction' ? group.parent : undefined;
    let contents = children + list(group.entries, faction);
    if (personnel) {
      const leaders = stateAt(group.parent, D).leaders ?? [];
      const rank = new Map(leaders.map((id, index) => [id, index]));
      const entries = [...group.entries].sort((a, b) =>
        (rank.get(a.id) ?? leaders.length) - (rank.get(b.id) ?? leaders.length));
      contents = list(entries, group.parent) + children;
    }
    return `<section class="directory-group" data-group="${esc(group.key)}"><h2 class="label${faction ? ' faction-label' : ''}">${groupFlag(group)}${link(group.parent.id)}</h2><div class="faction-children">${contents}</div></section>`;
  };
  const chosen = groups.get(selection);
  const path = `#/c/${kind}`;
  const groupTabs = (branches) => ordered(branches).map((group) => `<a href="${path}/${group.key}"${group === chosen ? ' aria-current="page"' : ''}>${groupFlag(group)}${esc(group.parent.title)}</a>${personnel ? groupTabs(group.children) : ''}`).join('');
  const tabs = groups.size ? `<nav class="faction-tabs" aria-label="${personnel ? 'Personnel by faction' : 'Locations by body'}"><a href="${path}"${chosen ? '' : ' aria-current="page"'}>All ${personnel ? 'personnel' : 'locations'}</a>${groupTabs(roots)}</nav>` : '';
  return `${tabs}<div class="list">${chosen ? row(chosen) : ordered(roots).map(row).join('')}${!chosen && ungrouped.length ?
    `<section class="directory-group"><h2 class="label">${personnel ? 'NO FACTION ON RECORD' : 'NO BODY OR JURISDICTION ON RECORD'}</h2>${list(ungrouped)}</section>` : ''}${
    !groups.size && !ungrouped.length ? '<p class="dim">NO RECORDS.</p>' : ''}</div>`;
}

const dateOf = (e) => (isValidDate(e.fields?.date) ? e.fields.date : null);
function category(id, selection) {
  let items = sortT(A.entities.filter((e) => id === 'classified' ? isClassified(e) : categoryOf(e) === id));
  let rows;
  if (id === 'history' || id === 'documents') {         // chronological, with dates
    items = [...items].sort((a, b) => (dateOf(a) && dateOf(b) ? compareDates(dateOf(a), dateOf(b)) : dateOf(a) ? -1 : dateOf(b) ? 1 : 0));
    rows = items.map((e) => `<a href="#/e/${e.id}"><span><span class="dim">${esc(dateOf(e) || 'UNDATED')}</span> ${esc(e.title)}</span><span class="dim">${esc(e.summary || '')}</span></a>`);
  } else if (id === 'solar-system') {               // what orbits what, at the selected date
    const states = orbitalStates();
    items = items.filter((e) => states.has(e.id));
    const par = new Map(items.map((e) => [e.id, states.get(e.id).parent]));
    const kids = new Map(); for (const e of items) { const p = par.get(e.id); const k = p && byId.has(p) && p !== e.id ? p : ''; (kids.get(k) || kids.set(k, []).get(k)).push(e); }
    const a = (e) => stateAt(e, D).orbit?.a_km ?? Infinity;
    const tree = (k, depth) => (kids.get(k) || []).sort((x, y) => a(x) - a(y) || x.title.localeCompare(y.title)).map((e) => {
      const n = (kids.get(e.id) || []).length, sub = depth < 8 && n ? `<ul>${tree(e.id, depth + 1)}</ul>` : '';
      return `<li><button type="button" class="focusbtn" data-focus="${e.id}" title="Focus the 3D view on ${esc(e.title)}" aria-label="Focus on ${esc(e.title)}">◎</button> <a href="#/e/${e.id}">${esc(e.title)}</a> <span class="dim">${esc(stateAt(e, D).kind || '')}</span>${
        n > 12 ? `<details><summary class="dim">${n} IN ORBIT</summary>${sub}</details>` : sub}</li>`;
    }).join('');
    rows = [`<div id="sys-slot"></div><div class="label" style="margin-top:16px">WHAT ORBITS WHAT AT ${D}</div><ul class="tree">${tree('', 0)}</ul>`];
  } else if (id === 'classified') {
    rows = items.map((e, i) => `<a href="#/e/${e.id}" class="file"><span><span class="dim">FILE ${String(i + 1).padStart(3, '0')}</span> ${esc(e.title)}</span><span class="dim">${esc(e.summary || '')}</span></a>`);
  } else if (!['factions', 'personnel', 'locations'].includes(id)) rows = items.map((e) => entryRow(e));
  const extra = id === 'factions' ? '<p><a href="#/g">&gt; DIPLOMATIC GRAPH AT THIS DATE</a></p>'
    : id === 'classified' ? '<p class="dim caps">CONSPIRACY FILES. THE ARCHIVE RECORDS CLAIMS; IT DOES NOT CONFIRM THEM.</p>' : '';
  return `<div class="crumb"><a href="#/">ARCHIVE</a> / ${esc(catName(id))}</div>
    <div class="cathead">${CAT[id]?.[1] || ''}<div><h1>${esc(catName(id))}</h1><div class="dim">${esc(CAT[id]?.[0] || '')}</div></div></div>
    ${extra}${id === 'factions' ? factionRoster(items, selection) : id === 'personnel' || id === 'locations' ? groupedDirectory(items, id, selection)
      : `<div class="list">${rows.join('') || '<p class="dim">NO RECORDS.</p>'}</div>`}`;
}

// ---------- 3.2 diplomatic graph at the selected date ----------
const REL_STYLE = { alliance: '', war: '8 4', rivalry: '2 4', trade: '12 3 2 3' };
const relLabel = (v) => (v === null ? 'NONE' : v === undefined ? '—' : String(v));
function graph() {
  const facs = sortT(A.entities.filter((e) => e.type === 'faction' && !existsNote(e)));
  const pairs = relationsAt(A.entities, D).filter((p) => facs.some((f) => f.id === p.a) && facs.some((f) => f.id === p.b));
  const n = facs.length, R = 300, C = 400, pos = new Map();
  facs.forEach((f, i) => { const t = (i / Math.max(n, 1)) * 2 * Math.PI - Math.PI / 2; pos.set(f.id, [C + R * Math.cos(t), C + R * Math.sin(t), t]); });
  const lines = pairs.map((p) => {
    const [x1, y1] = pos.get(p.a), [x2, y2] = pos.get(p.b);
    const disputed = p.ab !== undefined && p.ba !== undefined && p.ab !== p.ba;
    const v = p.ab !== undefined ? p.ab : p.ba;
    const none = v === null || v === '';
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="rel${disputed ? ' disputed' : ''}${none ? ' none' : ''}"
      stroke-dasharray="${disputed ? '1 3' : REL_STYLE[v] ?? '4 2 1 2'}"><title>${esc(byId.get(p.a).title)} ↔ ${esc(byId.get(p.b).title)}: ${esc(disputed ? `${relLabel(p.ab)} / ${relLabel(p.ba)}` : relLabel(v))}</title></line>`;
  }).join('');
  const nodes = facs.map((f) => {
    const [x, y, t] = pos.get(f.id), st = stateAt(f, D), lab = st.abbreviation || st.name || f.title;
    const col = /^#[0-9a-f]{3,8}$/i.test(st.color || '') ? st.color : 'currentColor';
    const anchor = Math.cos(t) > 0.3 ? 'start' : Math.cos(t) < -0.3 ? 'end' : 'middle';
    const lx = x + 14 * Math.cos(t), ly = y + 14 * Math.sin(t) + (Math.sin(t) > 0.3 ? 10 : Math.sin(t) < -0.3 ? -4 : 4);
    return `<a href="#/e/${f.id}"><circle cx="${x}" cy="${y}" r="6" fill="${esc(col)}" stroke="currentColor"/><text x="${lx}" y="${ly}" text-anchor="${anchor}">${esc(lab)}</text><title>${esc(f.title)}</title></a>`;
  }).join('');
  const table = pairs.map((p) => `<tr><td>${link(p.a)}</td><td>${link(p.b)}</td><td>${esc(relLabel(p.ab))}</td><td>${esc(relLabel(p.ba))}</td></tr>`).join('');
  return `<div class="crumb"><a href="#/">ARCHIVE</a> / <a href="#/c/factions">FACTIONS</a> / GRAPH</div>
    <h1>DIPLOMATIC GRAPH</h1><p class="dim">RELATIONS AT ${D}, AS STATED BY EACH FACTION. ${facs.length} FACTIONS IN EXISTENCE.</p>
    <div class="legend">${Object.entries(REL_STYLE).map(([k, d]) => `<span><svg width="40" height="8" aria-hidden="true"><line x1="0" y1="4" x2="40" y2="4" class="rel" stroke-dasharray="${d}"/></svg>${k.toUpperCase()}</span>`).join('')}
      <span><svg width="40" height="8" aria-hidden="true"><line x1="0" y1="4" x2="40" y2="4" class="rel disputed" stroke-dasharray="1 3"/></svg>SIDES DISAGREE</span></div>
    <svg class="graph" viewBox="0 0 800 800" role="img" aria-label="Diplomatic graph">${lines}${nodes}</svg>
    ${pairs.length ? `<div class="tablewrap"><table class="rels"><thead><tr><th>A</th><th>B</th><th>A STATES</th><th>B STATES</th></tr></thead><tbody>${table}</tbody></table></div>`
      : '<p class="dim">NO RELATION ON RECORD AT THIS DATE.</p>'}`;
}

function tagPage(tag) {
  const items = sortT(A.entities.filter((e) => (e.tags || []).includes(tag)));
  return `<div class="crumb"><a href="#/">ARCHIVE</a> / TAG</div><h1>#${esc(tag)}</h1>
    <div class="list">${items.map((e) => entryRow(e)).join('') || '<p class="dim">NO RECORDS.</p>'}</div>`;
}

async function searchRecords(q) {
  if (!searchIndex) {
    searchIndex = await fetch('data/search.json').then((r) => (r.ok ? r.json() : null)).catch(() => null) || buildSearchIndex(A.all);
  }
  const visibleIndex = searchIndex.filter((r) => byId.has(r.id)).map((r) => {
    const e = byId.get(r.id);
    const body = articleAt(e, D, { includeConfidential: classifiedMode !== 'false' });
    const accounts = e.type === 'event' ? stateAt(e, D).accounts : null;
    const text = Array.isArray(accounts) ? [body, ...accounts.map((account) => account?.text)].filter(Boolean).join('\n\n') : body;
    return { ...r, title: titleAt(e), text: text === (e.body || '') ? r.text : plainText(text) };
  });
  return search(visibleIndex, q, visibleIndex.length);
}

async function searchPage(q) {
  const res = await searchRecords(q);
  return `<div class="crumb"><a href="#/">ARCHIVE</a> / QUERY</div><h1>&gt; ${esc(q)}</h1>
    <p class="dim">${res.length} RESULT${res.length === 1 ? '' : 'S'}</p>
    <div class="list">${res.map((r) => `<a href="#/e/${r.id}"><span>${esc(r.title)} <span class="dim">· ${esc(catName(TYPES[r.type]?.category))}</span></span>
      <span class="dim">${esc(r.snippet || r.summary)}</span></a>`).join('') || '<p class="dim">NO RECORD MATCHES THIS QUERY.</p>'}</div>`;
}

// value at the selected date, for the infobox
function cell(f, st) {
  if (f.k === 'operating_worlds' && (st.operating_region || st.recorded_operating_region)) {
    return [...(st.operating_worlds || []).map((id) => link(id)),
      ...[st.operating_region, st.recorded_operating_region].filter(Boolean).map(esc)].join(', ');
  }
  if (f.k === 'parent_faction' && st.parent_faction_label) {
    return byId.has(st.parent_faction) ? link(st.parent_faction, st.parent_faction_label) : esc(st.parent_faction_label);
  }
  if (f.k === 'founded' && st.confidential_founded) {
    return classifiedMode === 'false' ? '<span class="dim">Unknown</span>' : esc(st.confidential_founded);
  }
  if (f.k === 'leaders' && classifiedMode !== 'false' && st.confidential_leader) {
    return link(st.confidential_leader);
  }
  if (f.k === 'leaders' && !st.leaders?.length) {
    if (st.leadership_status === 'unknown') return '<span class="dim">Unknown</span>';
    if (st.leadership_status) return esc(st.leadership_status);
    if (Array.isArray(st.leaders)) return '<span class="dim">N/A</span>';
  }
  if (f.t === 'json' || f.t === 'accounts') { const v = getPath(st, f.k); return v.has && Array.isArray(v.value) ? `${v.value.length} ON RECORD` : `<span class="dim">${displayValue(v)}</span>`; }
  const v = getPath(st, f.k);
  if (!v.has || v.value === null || v.value === '') return `<span class="dim">${!v.has || v.value === '' ? 'NO RECORD' : 'NONE'}</span>`;
  const x = v.value;
  if (f.k === 'jurisdictions') return x.map((id) => byId.has(id)
    ? `<span class="faction-label">${factionThumbnail(byId.get(id))}${link(id)}</span>` : link(id)).join(' ');
  if (f.k === 'jurisdiction' && byId.get(x)?.type === 'faction')
    return `<span class="faction-label">${factionThumbnail(byId.get(x))}${link(x)}</span>`;
  if (f.t === 'ref') return link(x);
  if (f.t === 'refs') return Array.isArray(x) && x.length ? x.map((id) => link(id)).join(', ') : '<span class="dim">NONE</span>';
  if (f.k === 'emblem' && isEmblemPath(x)) return `<img class="emblem" src="${esc(x)}" alt="Emblem">`;
  if (f.t === 'color') return `<span class="swatch" style="background:${esc(/^#[0-9a-f]{3,8}$/i.test(x) ? x : 'transparent')}"></span>${esc(x)}`;
  if (f.t === 'number' && typeof x === 'number') return esc(x.toLocaleString('en-US', { maximumFractionDigits: 6 }));
  if (typeof x === 'object') return esc(JSON.stringify(x));
  return esc(x);
}

function infobox(e) {
  const form = TYPES[e.type]?.form || [];
  const st = stateAt(e, D), rows = [];
  for (const f of form) {
    if (f.k === 'abbreviation' || e.hidden_infobox_fields?.includes(f.k)) continue;
    if (f.k === 'founder' && !st.founder) continue;
    if (f.k === 'currency' && !st.currency) continue;
    if (f.k === 'jurisdictions' && !st.jurisdictions?.length) continue;
    if (f.k === 'jurisdiction' && st.jurisdictions?.length) continue;
    if (e.type === 'location' && f.k === 'name' && !st.name) continue;
    if (e.type === 'location' && f.k === 'government' && !st.government) continue;
    if (f.k === 'dissolved' && (!st.dissolved || compareDates(D, st.dissolved) < 0)) continue;
    if (f.t === 'map') {
      const m = getPath(st, f.k);
      const entries = m.has && m.value && typeof m.value === 'object' ? Object.entries(m.value) : [];
      for (const [id, v] of entries) rows.push([`${f.label} · ${byId.get(id)?.title || id}`, v === null ? '<span class="dim">NONE</span>' : esc(v)]);
      continue;
    }
    const value = cell(f, st);
    if (value !== '<span class="dim">NO RECORD</span>') rows.push([f.label, value]);
  }
  const note = existsNote(e);
  const img = e.image ? `<img class="infoimg" src="${esc(e.image)}" alt="">` : '';
  return `<aside class="infobox">${img}<div class="label">${esc(TYPES[e.type].label)}</div>
    ${note ? `<div class="warn">${note}</div>` : ''}
    ${rows.length ? `<table>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${v}</td></tr>`).join('')}</table>` : ''}
    <div class="label small">RECORD AT ${D}</div></aside>`;
}

// ---------- 3.1 faction dossier ----------
// One value of a dossier timeline: entry ids become links (one or a list, e.g. several leaders).
const showOne = (x) => (typeof x === 'string' && byId.has(x) ? link(x) : esc(typeof x === 'object' && x !== null ? JSON.stringify(x) : x));
const showRaw = (v) => (!v.has ? '<span class="dim">NO RECORD</span>' : v.value === null ? '<span class="dim">NONE</span>'
  : Array.isArray(v.value) ? (v.value.length ? v.value.map(showOne).join(', ') : '<span class="dim">NONE</span>') : showOne(v.value));
function dossier(e) {
  const keys = [['name', 'NAME'], ['government', 'GOVERNMENT'], ['leaders', 'LEADERS'], ['ideology', 'IDEOLOGY']];
  const time = keys.filter(([key]) => !e.hidden_infobox_fields?.includes(key)).map(([k, label]) => {
    const tl = fieldTimeline(e, k).filter((p) =>
      (p.v.has || p.from) && (k !== 'leaders' || !p.from || compareDates(p.from, D) <= 0));
    if (!tl.length || (tl.length === 1 && !tl[0].v.has)) return '';
    return `<div class="tl-field"><div class="label">${label}</div>${tl.map((p) => `<div>${p.from ? `<button type="button" class="linkbtn" data-d="${p.from}">${p.from}</button>` : '<span class="dim">ORIGIN</span>'}
      <span class="dim">→ ${p.to && (k !== 'leaders' || compareDates(p.to, D) <= 0) ? p.to : '…'}</span> ${showRaw(p.v)}</div>`).join('')}</div>`;
  }).join('');
  const people = sortT(A.entities.filter((p) => p.type === 'person' && stateAt(p, D).faction === e.id && !existsNote(p)));
  const organizations = sortT(A.entities.filter((o) => o.type === 'faction' && !existsNote(o) && stateAt(o, D).parent_faction === e.id));
  const rels = relationsAt(A.entities, D).filter((p) => p.a === e.id || p.b === e.id).map((p) => {
    const other = p.a === e.id ? p.b : p.a, mine = p.a === e.id ? p.ab : p.ba, theirs = p.a === e.id ? p.ba : p.ab;
    return `<tr><td>${link(other)}</td><td>${esc(relLabel(mine))}</td><td>${esc(relLabel(theirs))}</td></tr>`;
  }).join('');
  return `${time ? `<section class="sect"><div class="label">RECORD OVER TIME</div>${time}</section>` : ''}
    ${organizations.length ? `<section class="sect"><div class="label">ORGANIZATIONS AT ${D}</div>${organizations.map((o) => link(o.id)).join(' · ')}</section>` : ''}
    <section class="sect"><div class="label">RELATIONS AT ${D} · <a href="#/g">GRAPH</a></div>${rels
      ? `<div class="tablewrap"><table class="rels"><thead><tr><th>WITH</th><th>STATED BY ${esc((stateAt(e, D).abbreviation || e.title).toUpperCase())}</th><th>STATED BY THE OTHER</th></tr></thead><tbody>${rels}</tbody></table></div>`
      : '<span class="dim">NO RELATION ON RECORD.</span>'}</section>
    <section class="sect"><div class="label">PERSONNEL AT ${D}</div>${people.length ? people.map((p) => link(p.id)).join(' · ') : '<span class="dim">NO RECORD.</span>'}</section>`;
}

// ---------- 3.3 events: sourced accounts + effects ----------
function eventSections(e) {
  const st = stateAt(e, D);
  const accounts = (Array.isArray(st.accounts) ? st.accounts : []).map((a, i) => `<div class="account">
    <div class="label">ACCOUNT ${i + 1} · SOURCE: ${a.source === 'archive' ? 'THE ARCHIVE' : a.source ? link(a.source) : 'NO RECORD'}</div>
    <div class="body">${renderMarkdown(a.text, mdOpts).html || '<p class="dim">NO TEXT.</p>'}</div>
    ${(a.documents || []).length ? `<div class="dim">DOCUMENTS: ${a.documents.map((d) => link(d)).join(' · ')}</div>` : ''}</div>`).join('');
  const effects = [];
  for (const o of A.entities) for (const h of sortedHistory(o)) if (h.event === e.id) {
    const what = [...Object.keys(h.set || {}), ...(h.unset || [])].map((k) => k.replace(/^relations\.(.+)$/, (_, f) => 'relation · ' + (byId.get(f)?.title || f)));
    effects.push(`<li><button type="button" class="linkbtn" data-d="${esc(h.date)}">${esc(h.date)}</button> ${link(o.id)}: ${esc(what.join(', '))}</li>`);
  }
  return `${accounts ? `<section class="sect"><div class="label">ACCOUNTS (${st.accounts.length})</div>${accounts}</section>` : ''}
    ${effects.length ? `<section class="sect"><div class="label">EFFECTS ON RECORD</div><ul class="changes">${effects.join('')}</ul></section>` : ''}`;
}

function article(id) {
  const e = byId.get(id);
  if (!e) return `<div class="crumb"><a href="#/">ARCHIVE</a></div><p class="caps">${ALL.has(id) ? 'NO RECORD AT THIS DATE.' : 'NO RECORD.'}</p>`;
  const { html, toc } = renderMarkdown(articleAt(e, D, { includeConfidential: classifiedMode !== 'false' }), mdOpts);
  const rel = new Set((e.related || []).filter((r) => byId.has(r)));
  for (const o of A.entities) if ((o.related || []).includes(id)) rel.add(o.id);   // related is bidirectional
  const from = [...(back.get(id) || [])].filter((x) => byId.has(x) && !rel.has(x));
  const group = (ids) => {
    const by = {};
    for (const x of ids) (by[categoryOf(byId.get(x))] ||= []).push(byId.get(x));
    return CATEGORIES.filter(([c]) => by[c]).map(([c, name]) => `<div class="grp"><span class="dim">${esc(name)}</span> ${sortT(by[c]).map((o) => link(o.id)).join(' · ')}</div>`).join('');
  };
  const changes = sortedHistory(e).filter((h) => compareDates(h.date, D) <= 0).map((h) => {
    const paths = [...Object.keys(h.set || {}), ...(h.unset || []).map((k) => k + ' → NO RECORD')];
    const what = paths.filter((k) => !/^article_sections(?:\.|\s|$)/.test(k))
      .map((k) => k.replace(/^relations\.(.+)$/, (_, f) => 'relation · ' + (byId.get(f)?.title || f)));
    if (!what.length) return '';
    return `<li><button type="button" class="linkbtn" data-d="${esc(h.date)}">${esc(h.date)}</button> ${esc(what.join(', '))}${h.event ? ' · ' + link(h.event) : ''}</li>`;
  }).join('');
  const extra = e.type === 'faction' ? dossier(e) : e.type === 'event' ? eventSections(e) : '';
  const st = stateAt(e, D);
  const known = e.type === 'faction' && st.name && st.name !== e.title ? `<p class="caps dim">KNOWN AT ${D} AS: <span class="fg">${esc(st.name)}</span></p>` : '';
  let bodyHtml = html || '<p class="dim">NO TEXT ON RECORD.</p>';
  if (e.type === 'document') {
    const row = (k, v) => `<div><span class="dim">${k}</span> ${v}</div>`;
    bodyHtml = `<div class="docsheet"><div class="dochead">${row('DOCUMENT', esc(st.kind || '—'))}${row('AUTHOR', st.author ? link(st.author) : 'NO RECORD')}
      ${row('ORIGIN', st.origin ? link(st.origin) : 'NO RECORD')}${row('DATE', esc(st.date || 'NO RECORD'))}${row('CLASSIFICATION', esc(st.classification || 'NONE ON RECORD'))}</div>${bodyHtml}</div>`;
  }
  const stamp = (e.type === 'classified' ? '<div class="stamp">CLASSIFIED // CONSPIRACY FILE</div>' : '') + (isClassified(e) ? '<div class="gm-warn" role="note"><b>GM only.</b> This information is not meant for the players to know. It is here to give the most curious Game Masters a better understanding of the game\'s lore.</div>' : '');
  const tags = (e.tags || []).map((t) => `<a class="tag" href="#/t/${encodeURIComponent(t)}">#${esc(t)}</a>`).join(' ');
  return `<div class="crumb"><a href="#/">ARCHIVE</a> / <a href="#/c/${categoryOf(e)}">${esc(catName(categoryOf(e)))}</a></div>
    <div class="article" data-entry="${esc(e.id)}">
      <article>
        ${stamp}<h1>${esc(titleAt(e))}</h1>${known}
        ${e.summary ? `<p class="summary">${renderMarkdown(e.summary, mdOpts).html.replace(/^<p>|<\/p>$/g, '')}</p>` : ''}
        ${tags ? `<div class="tags">${tags}</div>` : ''}
        ${toc.length >= 2 ? `<nav class="toc" aria-label="Contents"><div class="label">CONTENTS</div><ol>${toc.map((t) => `<li class="l${t.level}"><a href="#${t.id}" data-anchor="${t.id}">${esc(t.text)}</a></li>`).join('')}</ol></nav>` : ''}
        <div class="body">${bodyHtml}</div>${hasSurface(e) ? `<section class="sect"><div class="label">SURFACE AT ${D}${(A.maps || []).includes(e.id) ? '' : ' · NO BORDERS ON RECORD'}</div><div id="globe-slot"></div></section>` : ''}${e.type === 'body' ? spaceSections(e) : ''}${extra}
        ${changes ? `<section class="sect"><div class="label">CHANGES ON RECORD</div><ul class="changes">${changes}</ul></section>` : ''}
        ${rel.size ? `<section class="sect"><div class="label">RELATED</div>${group(rel)}</section>` : ''}
        ${from.length ? `<section class="sect"><div class="label">LINKED FROM</div>${group(from)}</section>` : ''}
      </article>
      ${infobox(e)}
    </div>`;
}

// ---------- 5.3 / 5.5 / 5.6 the 3D system (one cached view; its orbital clock is independent of the timeline) ----------
const SYS = { node: null, sys: null, key: undefined, t: null, playing: false, last: 0, raf: 0 };
const LAYER_KEY = { sovereignty: 'sovereign', military: 'occupier', economic: 'economic' };
const spaceItems = () => A.space?.items || [];
// Bodies with a solid surface get a globe (blank until borders are drawn in the map editor). Gas giants, stars and
// stations don't. A moon without a surface on record still gets one.
const hasSurface = (e) => { const s = stateAt(e, D); return e.type === 'body' && !['gas', 'none'].includes(s.surface) && !['star', 'station'].includes(s.kind); };
function spaceSections(e) {
  const st = stateAt(e, D);
  if (st.orbital_view === false) return '';
  const local = spaceItems().filter((it) => it.center === e.id || (it.stops || []).includes(e.id));
  const owners = (it) => { const s = ownersAt(it, D), one = (k) => (!(k in s) ? 'NO RECORD' : s[k] === null ? 'NONE' : link(s[k]));
    return `SOVEREIGN ${one('sovereign')} · MILITARY ${one('occupier')} · ECONOMIC ${one('economic')}`; };
  const juris = local.length ? `<section class="sect"><div class="label">SPACE TERRITORIES AT ${D}</div>${local.map((it) =>
    `<div><span class="fg">${esc(it.name)}</span> <span class="dim">${esc(it.kind.toUpperCase())}</span> · ${owners(it)}</div>`).join('')}</section>` : '';
  if (st.surface !== 'gas') return `<section class="sect"><div class="label">IN SPACE · ORBITAL VIEW</div><div id="sys-slot"></div></section>${juris}`;
  const inst = A.entities.filter((o) => !existsNote(o) && ((o.type === 'body' && stateAt(o, D).parent === e.id && stateAt(o, D).kind === 'station') || (o.type === 'location' && stateAt(o, D).body === e.id)));
  return `<section class="sect"><div class="label">LOCAL SYSTEM AT ${D} · GAS GIANT: NO SURFACE</div><div id="sys-slot"></div></section>
    <section class="sect"><div class="label">INSTALLATIONS</div>${inst.length ? inst.map((o) => link(o.id)).join(' · ') : '<span class="dim">NO RECORD.</span>'}</section>${juris}`;
}
let _pat = {};
function pattern(ctx, a, b) {
  const key = a + b; if (_pat[key]) return _pat[key];
  const c = document.createElement('canvas'); c.width = c.height = 12; const g = c.getContext('2d');
  if (b) { g.fillStyle = a; g.fillRect(0, 0, 12, 12); g.strokeStyle = b; g.lineWidth = 4; g.beginPath(); g.moveTo(-3, 15); g.lineTo(15, -3); g.stroke(); }
  else { g.strokeStyle = a; g.beginPath(); g.moveTo(0, 12); g.lineTo(12, 0); g.stroke(); }
  return (_pat[key] = ctx.createPattern(c, 'repeat'));
}
function itemStyle(it) {
  const key = LAYER_KEY[SYS.node.querySelector('[data-s=layer]').value], s = ownersAt(it, D), ctx = SYS.sys.ctx;
  const rgba = (id, al) => { const [r, g, b] = rgbOf(factionColor(id)); return `rgba(${r},${g},${b},${al})`; };
  if (!(key in s)) return { stroke: '#777', fill: pattern(ctx, 'rgba(140,140,140,0.5)') };
  if (s[key] === null) return { stroke: '#555', fill: null };
  const claim = key === 'sovereign' && (Array.isArray(s.claimants) ? s.claimants : []).find((c) => c && c !== s[key]);
  return { stroke: rgba(s[key], 1), fill: claim ? pattern(ctx, rgba(s[key], 0.3), rgba(claim, 0.45)) : rgba(s[key], 0.22) };
}
function mountSystem(focusId) {
  const slot = document.getElementById('sys-slot'); if (!slot) return;
  if (!SYS.node) {
    const node = document.createElement('div'); node.className = 'syswrap';
    node.innerHTML = `<canvas class="system" aria-label="3D view of the solar system: drag to rotate, Shift+drag to move, scroll or pinch to zoom, click a body or territory"></canvas>
      <div class="gctl"><span class="dim">ORBITAL TIME</span> <span class="fg" data-s="tdate"></span>
        <button type="button" data-s="play">PLAY</button><select data-s="speed" aria-label="Orbital speed"><option value="1">1 DAY/S</option><option value="30" selected>1 MONTH/S</option><option value="365">1 YEAR/S</option></select>
        <button type="button" data-s="sync" title="Set the orbital time to the selected historical date">SYNC TO ${'<span data-s="hd"></span>'}</button></div>
      <div class="gctl"><select data-s="layer" aria-label="Layer"><option value="sovereignty">SOVEREIGNTY</option><option value="military">MILITARY</option><option value="economic">ECONOMIC</option></select>
        ${['orbits', 'labels', 'territories', 'spheres', 'routes'].map((k) => `<label><input type="checkbox" data-l="${k}" checked> ${k.toUpperCase()}</label>`).join('')}</div>
      <div class="gctl"><select data-s="focus" aria-label="Focus on"></select><button type="button" data-s="top">TOP VIEW</button><button type="button" data-s="in" aria-label="Zoom in">+</button><button type="button" data-s="out" aria-label="Zoom out">−</button><button type="button" data-s="reset">RESET</button></div>
      <div class="ginfo dim" data-s="info">ORBITAL TIME IS INDEPENDENT OF THE TIMELINE. CLICK A BODY OR A TERRITORY.</div>`;
    const sys = new System3D(node.querySelector('canvas'), { itemStyle: (it) => itemStyle(it) });
    SYS.node = node; SYS.sys = sys;
    sys.onPick = (h) => sysPick(h);
    node.addEventListener('change', (ev) => {
      const t = ev.target;
      if (t.dataset.l) sys.layers[t.dataset.l] = t.checked;
      if (t.dataset.s === 'focus') sys.fitTo(t.value || null);
      paintSystem();
    });
    node.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-s]'); if (!b) return;
      const a = b.dataset.s;
      if (a === 'play') { SYS.playing = !SYS.playing; b.textContent = SYS.playing ? 'PAUSE' : 'PLAY'; SYS.last = performance.now(); if (SYS.playing) tick(); }
      else if (a === 'sync') { SYS.t = daysSinceJ2000(D); paintSystem(); }
      else if (a === 'top') { sys.top = !sys.top; b.classList.toggle('on', sys.top); sys.render(); }
      else if (a === 'in') { sys.dist /= 1.5; sys.render(); } else if (a === 'out') { sys.dist *= 1.5; sys.render(); }
      else if (a === 'reset') { sys.fitTo(sys.focus); sys.yaw = 20; sys.pitch = 35; sys.top = false; sys.render(); }
      else if (a === 'focusbtn') { sys.fitTo(b.dataset.id); node.querySelector('[data-s=focus]').value = b.dataset.id; paintSystem(); }
    });
  }
  if (SYS.t === null) SYS.t = daysSinceJ2000(D);
  slot.replaceWith(SYS.node);
  const moved = SYS.key !== focusId;
  if (moved) { SYS.key = focusId; SYS.sys.selected = null; }
  paintSystem();
  if (moved) { SYS.sys.fitTo(focusId); paintSystem(); sysPick(null); }
}
function tick() {
  if (!SYS.playing || !SYS.node?.isConnected) { SYS.playing = false; if (SYS.node) SYS.node.querySelector('[data-s=play]').textContent = 'PLAY'; return; }
  const now = performance.now(); SYS.t += ((now - SYS.last) / 1000) * +SYS.node.querySelector('[data-s=speed]').value; SYS.last = now;
  paintSystem(); SYS.raf = requestAnimationFrame(tick);
}
function orbitalStates() {
  const states = bodyStates(A.entities, stateAt, D, (e) => !existsNote(e));
  const excluded = new Set();
  for (const e of A.entities) {
    if (states.has(e.id) && stateAt(e, D).orbital_view === false) excluded.add(e.id);
  }
  if (!excluded.size) return states;
  for (const id of states.keys()) {
    let current = id;
    const visited = new Set();
    while (current && !visited.has(current)) {
      if (excluded.has(current)) { excluded.add(id); break; }
      visited.add(current);
      current = states.get(current)?.parent;
    }
  }
  for (const id of excluded) states.delete(id);
  return states;
}
function paintSystem() {
  const n = SYS.node, s = SYS.sys; if (!n) return;
  s.states = orbitalStates();
  if (s.focus && !s.states.has(s.focus)) { s.fitTo(null); sysPick(null); }
  s.titles = new Map(A.entities.filter((e) => e.type === 'body').map((e) => [e.id, e.title]));
  s.items = spaceItems().filter((it) => it.kind === 'route' ? (it.stops || []).every((id) => s.states.has(id)) : s.states.has(it.center));
  s.t = SYS.t;
  n.querySelector('[data-s=tdate]').textContent = dateOfDays(SYS.t);
  n.querySelector('[data-s=hd]').textContent = D;
  const f = n.querySelector('[data-s=focus]');
  if (f.options.length !== s.states.size + 1) f.innerHTML = '<option value="">WHOLE SYSTEM</option>' + sortT(A.entities.filter((e) => s.states.has(e.id))).map((e) => `<option value="${e.id}">${esc(e.title.toUpperCase())}</option>`).join('');
  f.value = s.focus || '';
  s.render();
}
function sysPick(h) {
  const box = SYS.node.querySelector('[data-s=info]');
  SYS.sys.selected = h ? h.body || h.item.id : null; SYS.sys.render();
  if (!h) { box.innerHTML = 'ORBITAL TIME IS INDEPENDENT OF THE TIMELINE. CLICK A BODY OR A TERRITORY.'; return; }
  if (h.body) { const st = stateAt(byId.get(h.body), D); box.innerHTML = `${link(h.body)} · ${esc((st.kind || '').toUpperCase())}${st.parent ? ' · ORBITS ' + link(st.parent) : ''} · <button type="button" class="linkbtn" data-s="focusbtn" data-id="${h.body}">FOCUS</button>`; return; }
  const it = h.item, s = ownersAt(it, D), one = (k) => (!(k in s) ? 'NO RECORD' : s[k] === null ? 'NONE' : link(s[k]));
  const where = it.kind === 'route' ? (it.stops || []).map((x) => link(x)).join(' → ') : link(it.center);
  box.innerHTML = `<span class="fg">${esc(it.name)}</span> · ${esc(it.kind.toUpperCase())} · ${where} · SOVEREIGN ${one('sovereign')} · MILITARY ${one('occupier')} · ECONOMIC ${one('economic')}${Array.isArray(s.claimants) && s.claimants.length ? ' · CLAIMANTS ' + s.claimants.map((c) => link(c)).join(', ') : ''}`;
}

// ---------- 4.6 globe on body pages (one cached globe: rotation and zoom survive date changes) ----------
const G = { body: null, node: null, globe: null, map: null };
async function mountGlobe(id) {
  const slot = document.getElementById('globe-slot'); if (!slot) return;
  if (G.body !== id) {
    G.body = id; G.node = null;
    const map = (A.maps || []).includes(id) ? await fetch(`data/maps/${id}.json`).then((r) => r.json()).catch(() => null) : { body: id, points: [], provinces: [], markers: [] };
    if (!map || G.body !== id) return;
    G.map = map;
    const node = document.createElement('div'); node.className = 'globewrap';
    node.innerHTML = `<div class="gplaces" aria-label="Mapped locations" hidden></div><canvas class="globe" aria-label="Globe of ${esc(byId.get(id)?.title || id)}: drag to rotate, scroll or pinch to zoom, click a territory"></canvas>
      <div class="gctl"><select data-g="layer" aria-label="Layer"><option value="sovereign">SOVEREIGNTY</option><option value="occupier">MILITARY OCCUPATION</option></select>
      <label><input type="checkbox" data-g="prov" checked> PROVINCES</label><label><input type="checkbox" data-g="mk" checked> MARKERS</label>
      <button type="button" data-g="in" aria-label="Zoom in">+</button><button type="button" data-g="out" aria-label="Zoom out">−</button><button type="button" data-g="reset">RESET</button></div>
      <div class="ginfo dim">DRAG TO ROTATE · CLICK A TERRITORY</div>
      <div class="glegend dim">FILL = SOVEREIGN · STRIPES = DISPUTED · HATCHED = NO RECORD · BLACK = UNCLAIMED</div>`;
    const g = new Globe(node.querySelector('canvas'), buildRaster(map, map.provinces.length > 300 ? 4096 : 2048));
    g.onPick = (h) => showPick(h);
    node.addEventListener('change', () => paintGlobe());
    node.addEventListener('click', (ev) => {
      const focus = ev.target.closest('button[data-globe-place]');
      if (focus) {
        const place = g.markers.find((marker) => marker.entry === focus.dataset.globePlace);
        if (!place) return;
        g.lon0 = place.lon; g.lat0 = place.lat; g.zoom = Math.max(g.zoom, 3);
        g.render();
        return;
      }
      const b = ev.target.closest('button[data-g]'); if (!b) return;
      if (b.dataset.g === 'in') g.zoom = Math.min(40, g.zoom * 1.5); else if (b.dataset.g === 'out') g.zoom = Math.max(0.8, g.zoom / 1.5); else { g.zoom = 1; g.lon0 = 0; g.lat0 = 20; }
      g.render();
    });
    G.node = node; G.globe = g;
  }
  const s2 = document.getElementById('globe-slot');
  if (s2 && G.node) { s2.replaceWith(G.node); paintGlobe(); }
}
const factionColor = (id) => { const f = byId.get(id); return f ? stateAt(f, D).color || null : null; };
function paintGlobe() {
  const n = G.node, g = G.globe; if (!n || !g) return;
  const layer = n.querySelector('[data-g=layer]').value;
  Object.assign(g, stylesAt(G.map, D, layer, factionColor));
  g.showProvinces = n.querySelector('[data-g=prov]').checked;
  const locs = A.entities.filter((e) => e.type === 'location' && !existsNote(e)).map((e) => ({ e, s: stateAt(e, D) }))
    .filter(({ s }) => s.body === G.body && typeof s.lon === 'number' && typeof s.lat === 'number').map(({ e, s }) => ({ name: titleAt(e), lon: s.lon, lat: s.lat, entry: e.id }));
  const mapMarkers = (G.map.markers || []).filter((marker) => !ALL.has(marker.entry) || byId.has(marker.entry));
  const showMarkers = n.querySelector('[data-g=mk]').checked;
  g.markers = showMarkers ? [...mapMarkers, ...locs] : [];
  const locations = new Map(locs.map((marker) => [marker.entry, marker]));
  g.routes = showMarkers ? (G.map.routes || []).filter((route) =>
    compareDates(D, route.from) >= 0 && locations.has(route.start) && locations.has(route.end))
    .map((route) => ({ name: route.name, start: locations.get(route.start), end: locations.get(route.end) })) : [];
  const places = n.querySelector('.gplaces');
  places.hidden = !showMarkers || !locs.length;
  places.innerHTML = locs.map(({ entry, name }) => `<button type="button" data-globe-place="${esc(entry)}" title="Locate ${esc(name)} on the globe">${esc(name)}</button>`).join('');
  g.render();
}
function showPick(h) {
  const box = G.node?.querySelector('.ginfo'); if (!box) return;
  if (!h) { box.innerHTML = 'DRAG TO ROTATE · CLICK A TERRITORY'; return; }
  if (h.marker) { if (h.marker.entry && byId.has(h.marker.entry)) { location.hash = `#/e/${h.marker.entry}`; return; } box.innerHTML = `<span class="fg">${esc(h.marker.name)}</span> · ${esc((h.marker.kind || '').toUpperCase())}`; return; }
  const p = G.map.provinces[h.province];
  G.globe.selected = h.province; G.globe.render();
  if (!p) { box.innerHTML = `${h.lat.toFixed(2)}°, ${h.lon.toFixed(2)}° · NO TERRITORY`; return; }
  const s = ownersAt(p, D), one = (k) => (!(k in s) ? 'NO RECORD' : s[k] === null ? (k === 'sovereign' ? 'UNCLAIMED' : 'NONE') : link(s[k]));
  const cl = Array.isArray(s.claimants) && s.claimants.length ? s.claimants.map((c) => link(c)).join(', ') : 'NONE';
  box.innerHTML = `<span class="fg">${esc(p.name || p.id)}</span> · SOVEREIGN ${one('sovereign')} · CLAIMANTS ${cl} · OCCUPIER ${one('occupier')}`;
}

let renderVersion = 0;
async function render() {
  const version = ++renderVersion;
  const [, kind, ...rest] = route.split('/');
  const arg = decodeURIComponent(rest.join('/'));
  const [categoryId, selection] = arg.split('/');
  const html = kind === 'g' ? graph() : kind === 'c' ? (categoryId === 'classified' && classifiedMode === 'false' ? home() : category(categoryId, selection)) : kind === 'e' ? article(arg) : kind === 't' ? tagPage(arg)
    : kind === 's' ? await searchPage(arg) : home();
  if (version !== renderVersion) return;
  document.getElementById('content').innerHTML = html;
  if (kind === 'e') mountGlobe(arg);
  if (document.getElementById('sys-slot')) mountSystem(kind === 'e' ? arg : null);
  const q = document.getElementById('q');
  if (kind === 's' && document.activeElement !== q) q.value = arg;
  const t = byId.get(arg);
  document.title = (kind === 'e' && t ? titleAt(t) + ' · ' : kind === 'c' ? catName(categoryId) + ' · ' : '') + 'KOSGA';
}

// ---------- timeline (1.3) ----------
const MIN = () => chapter.minDate, MAX = () => chapter.maxDate;
function updateModeBadges() {
  const badges = document.querySelector('.terminal-modes');
  const all = badges.querySelector('[data-mode="showall"]');
  const classified = badges.querySelector('[data-mode="classified"]');
  badges.hidden = !showAllBadge && !classifiedBadge;
  all.hidden = !showAllBadge;
  all.setAttribute('aria-pressed', String(showAll));
  all.classList.toggle('mode-off', !showAll);
  classified.hidden = !classifiedBadge;
  const label = { only: 'Only', true: 'True', false: 'False' }[classifiedMode];
  classified.textContent = `[ShowConfidential:${label}]`;
  classified.setAttribute('aria-label', `Show Confidential: ${label}. Cycle mode`);
  classified.classList.toggle('mode-off', classifiedMode === 'false');
}
function setShowAll(next, badgeVisible) {
  showAllBadge = badgeVisible;
  if (showAll === next) { updateModeBadges(); return; }
  stop();
  if (next) dateBeforeShowAll = D;
  showAll = next;
  document.querySelector('.timeline').hidden = showAll;
  setDate(showAll ? MAX() : dateBeforeShowAll);
}
function setClassifiedMode(mode, badgeVisible) {
  classifiedMode = mode;
  classifiedBadge = badgeVisible;
  setDate(D);
}

let zoomLevel = 0, windowStart = 0;
const timelineDays = () => dayIndex(MAX(), MIN());
const windowDays = () => Math.min(timelineDays(), Math.max(30, Math.ceil(timelineDays() / 2 ** zoomLevel)));
const clampWindow = (start) => Math.max(0, Math.min(timelineDays() - windowDays(), start));

function changeZoom(direction) {
  const limit = Math.max(0, Math.ceil(Math.log2(timelineDays() / 30)));
  zoomLevel = Math.max(0, Math.min(limit, zoomLevel + direction));
  windowStart = clampWindow(dayIndex(D, MIN()) - Math.floor(windowDays() / 2));
  paintTimelineWindow();
}

function paintTimelineWindow() {
  const days = windowDays(), selected = dayIndex(D, MIN());
  if (selected < windowStart) windowStart = selected;
  if (selected > windowStart + days) windowStart = selected - days;
  windowStart = clampWindow(windowStart);

  const track = document.getElementById('tl-range');
  track.min = windowStart;
  track.max = windowStart + days;
  track.value = selected;

  const pan = document.getElementById('tl-pan');
  pan.max = timelineDays() - days;
  pan.value = windowStart;
  pan.setAttribute('aria-valuetext', `${dateAtIndex(windowStart, MIN())} to ${dateAtIndex(windowStart + days, MIN())}`);
  pan.parentElement.hidden = days === timelineDays();
  document.querySelector('[data-zoom="-1"]').disabled = zoomLevel === 0;
  document.querySelector('[data-zoom="1"]').disabled = days <= 30;

  document.querySelector('.tl-ticks').innerHTML = markers.flatMap((marker) => {
    const offset = dayIndex(marker.date, MIN()) - windowStart;
    if (offset < 0 || offset > days) return [];
    return `<button type="button" class="tick" data-d="${marker.date}" title="${esc(marker.date + ' · ' + marker.title)}" style="left:${offset / (days || 1) * 100}%"></button>`;
  }).join('');
  // era separators under the slider, one at the start of each era after the first
  document.querySelector('.tl-eras').innerHTML = (chapter.eras || []).slice(1).flatMap((era) => {
    const offset = dayIndex(era.start, MIN()) - windowStart;
    if (offset < 0 || offset > days) return [];
    return `<span class="era-sep" title="${esc(era.name)}" style="left:${offset / (days || 1) * 100}%"></span>`;
  }).join('');
}

function setDate(d, rerender = true) {
  D = showAll ? MAX() : clampDate(d, MIN(), MAX());
  applyVisibility();
  updateModeBadges();
  document.getElementById('tl-input').value = D;
  paintTimelineWindow();
  const era = (chapter.eras || []).find((e) => compareDates(e.start, D) <= 0 && compareDates(e.end, D) >= 0);
  document.getElementById('tl-era').textContent = era ? `ERA: ${era.name}` : '';
  const now = markers.filter((m) => byId.has(m.id) && compareDates(m.date, D) <= 0 && compareDates(m.end || m.date, D) >= 0);
  document.getElementById('tl-now').innerHTML = now.map((m) => `EVENT: <a href="#/e/${m.id}">${esc(m.title)}</a>`).join(' · ');
  history.replaceState(null, '', `${route}?d=${D}`);
  if (rerender) render();
}
function stop() { clearInterval(playTimer); playTimer = null; document.getElementById('tl-play').textContent = 'PLAY'; }
function startPlayback() {
  clearInterval(playTimer);
  const speed = Number(document.getElementById('tl-speed').value);
  playTimer = setInterval(() => {
    setDate(addTime(D, 1, 'month'));
    if (compareDates(D, MAX()) >= 0) stop();
  }, 250 / speed);
}
function openAdjacentEvent(direction) {
  const current = markers.findIndex((marker) => marker.date === D && route === `#/e/${marker.id}`);
  const target = current >= 0 ? markers[current + direction] : direction > 0
    ? markers.find((marker) => compareDates(marker.date, D) > 0)
    : markers.findLast((marker) => compareDates(marker.date, D) < 0);
  if (target) location.hash = `#/e/${target.id}?d=${target.date}`;
}
function act(a) {
  if (a !== 'play') stop();
  if (a === 'prevEvt') openAdjacentEvent(-1);
  else if (a === 'nextEvt') openAdjacentEvent(1);
  else if (a === 'play') {
    if (playTimer) return stop();
    if (compareDates(D, MAX()) >= 0) setDate(MIN());
    document.getElementById('tl-play').textContent = 'PAUSE';
    startPlayback();
  }
}
// Route = the part of the hash before "?d=". A link without a date keeps the selected date.
function onHash() {
  const [r, q] = location.hash.split('?');
  const newRoute = r && r.startsWith('#/') ? r : '#/';
  const d = new URLSearchParams(q || '').get('d');
  const pageChanged = newRoute !== route;
  route = newRoute;
  { const bb = document.querySelector('.back-btn'); if (bb) { window.BACK_OUT = window.BACK_OUT || bb.getAttribute('href'); bb.setAttribute('href', newRoute === '#/' ? window.BACK_OUT : '#/'); } }
  setDate(d && isValidDate(d) ? d : D);
  if (pageChanged) window.scrollTo(0, 0);
}
function initTerminal() {
  const holdMs = 600;
  const loading = document.createElement('div');
  loading.className = 'terminal-loading';
  loading.hidden = true;
  loading.style.setProperty('--terminal-hold', `${holdMs}ms`);
  loading.innerHTML = '<div role="status">Opening Terminal</div><div class="terminal-progress" role="progressbar" aria-label="Loading"><span></span></div>';
  const terminal = document.createElement('dialog');
  terminal.className = 'terminal-screen';
  terminal.setAttribute('aria-label', 'Terminal');
  terminal.innerHTML = `<form class="terminal-titlebar" method="dialog">
    <span>Terminal</span><button type="submit" aria-label="Close terminal">[X]</button>
  </form>
  <div class="terminal-content">
  <pre class="terminal-art" aria-hidden="true">____________________________________________________________

                                                     :%@@##@
                                                   *@@-   +@
                                    +%@@-        #@#.    :@+
                                 .#@#--@=     .#@*.      @#
                               .%@*   @#    .#@*        %%
                              @@+    %%    #@#         %@
                            %@+     @%   *@#          @@
                          +@#     .@%  =@%.         .@%
                        -@%:   . -@* :@@-          :@#
                       @@=     =+@= %@+           =@*
                     =@%      .@@:+@#            #@-
                   .@@:      :@@=@@:            @@:
                  *@*       +@@@@+         +  :@%
                .@@-%+    .%@+@@#       .##  =@*      .-=.
               =@*   @@# =@%@@@@@.    .@@*  #@-     =@@%@%
              %@:     @@@@@@%@@@@#  #@@@* .@%     #@%. :@=
            -@#       +@@@@@@@@@@@@@@@@* +@+    #@#.   @*
           *@=      .%@%@@@@@@@@@@@@@@%.%@:   +@#.   .@#
          @@.      *@#@@%@@@@@@@@@@@@@*@#   =@%.    :@#
        :@%      :@@*@@@@@@@@@@@@@@@@@@@%-.@@-     =@*
       =@+   -*%@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@%#+:*@=
      +@=     *@*-@#+#@@@@@@@@@@@@@@@@@@@%=:     %@:
     *@-    +@#.*@=     %@@@@@@@@@@@@@@@-      :@%
    +@:   +@@..@@       @@@@@@@@@@@@@@%       +@+
   :@:  #@%. =@*       @@@@@@@@@@@@@@@@+     @@.
   %@+%@*.  #@-       #@@@#=%@@@@@@*%@@@=  =@#
   :#*-   .@%.       #@%- +@*#@@@@:   =@@=%@-
         -@#        #%. :@@:  @@%       +@@
        +@=        *   @@=   %@@=      @@:.*
       #@:           +@#   .@@#@.    +@*
      %@.          -@%:   -@# .%   :@@:
     @%          .%@=    +@+   +  #@+
   .@%          %@*     #@-    .+@%
  :@#         #@#      %@.    =@%.
 .@#        *@#.      %@.   -@@-
 @#       *@#.       *@.  =@@-
%%     .#@#         -@- *@@-
-@:   :@@*           =@@@#.
#@:=%@@-

____________________________________________________________</pre>
  <pre class="terminal-art terminal-secret-art" aria-hidden="true" hidden>____________________________________________________________









        =:
         -=
%@%######@%%%%%%%%%%%%%%%%%%%%%%%%%#####***+++======--:.
-=:......*=::::::::::::::::::::::::......
         .+
           :.
                      .=**#**=:
                 :#@@@@@@@@@@@@@@@@*:
              :#@@@@@@@@@@@@@@@@@@@@@@%:
            =@@%#=:  *@@@@@@@@@@%  .=#%@@=
          -%%+.      %@@@@@@@@@@@.     .=%@=
          *@-        %@@@@@@@@@@@.       :%#.
           :#%-      *@@@@@@@@@@%      :#%:
             .+%#-    *@@@@@@@@#    :#@*.
                 -%@@*-=@@@@@@=-*@@%=
                      .:=+**+=-.

                                           =.
                                           .*
.:--==++++++**************#############*******%#******@@-
        ......::::::::::::::::::::::::::::::#-::::::+*.
                                           :=










____________________________________________________________</pre>
  <div class="terminal-banner"><span class="terminal-heading">KOSGA ARCHIVE TERMINAL</span><br>
    Archive Date: <span class="terminal-date"></span><span class="terminal-hint"><br><br>Type HELP for available commands.</span>
  </div>
  <div class="terminal-output" role="log"></div>
  <div class="terminal-output terminal-secret-output" role="log" hidden></div>
  <form class="terminal-input"><label for="terminal-command" aria-hidden="true">&gt;</label><input id="terminal-command" aria-label="Terminal input" autofocus autocomplete="off" spellcheck="false"></form>
  </div>
  <div class="terminal-glitch" aria-hidden="true"></div>`;
  app.append(loading, terminal);

  const dateLabel = terminal.querySelector('.terminal-date');
  const content = terminal.querySelector('.terminal-content');
  const prompt = terminal.querySelector('.terminal-input');
  const input = prompt.querySelector('input');
  const output = terminal.querySelector('.terminal-output');
  const secretOutput = terminal.querySelector('.terminal-secret-output');
  const glitch = terminal.querySelector('.terminal-glitch');
  const publicArt = terminal.querySelector('.terminal-art');
  const secretArt = terminal.querySelector('.terminal-secret-art');
  let secretMode = false;
  let switching = false;
  const setTerminalMode = (secret) => {
    if (secretMode !== secret) clearTerminalHistory();
    secretMode = secret;
    const secretTitle = 'The 3rd Man’s Terminal';
    terminal.setAttribute('aria-label', secret ? secretTitle : 'Terminal');
    terminal.querySelector('.terminal-heading').textContent = secret ? secretTitle : 'KOSGA ARCHIVE TERMINAL';
    publicArt.hidden = secret;
    secretArt.hidden = !secret;
    output.hidden = secret;
    secretOutput.hidden = !secret;
    input.value = '';
  };
  const transitionTerminal = async (secret) => {
    switching = true;
    try {
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const duration = 420;
        const scan = glitch.animate([
          { opacity: 0, transform: 'translateY(-12%)' },
          { opacity: .55, transform: 'translateY(0)', offset: .35 },
          { opacity: .32, transform: 'translateY(6%)', offset: .7 },
          { opacity: 0, transform: 'translateY(12%)' },
        ], { duration });
        const shift = content.animate([
          { transform: 'translateX(0)' },
          { transform: 'translateX(5px)', filter: 'drop-shadow(-3px 0 #fff)' },
          { transform: 'translateX(-4px)', filter: 'drop-shadow(2px 0 #fff)' },
          { transform: 'translateX(0)' },
        ], { duration, easing: 'steps(8, end)' });
        const cancelTransition = () => { scan.cancel(); shift.cancel(); };
        terminal.addEventListener('close', cancelTransition, { once: true });
        try { await Promise.allSettled([scan.finished, shift.finished]); }
        finally { terminal.removeEventListener('close', cancelTransition); }
      }
      if (terminal.open) {
        setTerminalMode(secret);
        content.scrollTop = 0;
        input.focus();
      }
    } finally {
      switching = false;
    }
  };
  const write = (text) => {
    const line = document.createElement('div');
    line.textContent = text;
    (secretMode ? secretOutput : output).append(line);
  };
  const showDate = () => {
    dateLabel.textContent = showAll ? 'Timeline bypassed' : D;
  };
  let results = [];
  let historyVersion = 0;
  const lastCommand = { normal: '', secret: '' };
  const clearPublicHistory = () => {
    historyVersion++;
    output.replaceChildren();
    results = [];
  };
  const clearTerminalHistory = () => {
    clearPublicHistory();
    secretOutput.replaceChildren();
    lastCommand.normal = '';
    lastCommand.secret = '';
    input.value = '';
    content.scrollTop = 0;
  };
  terminal.addEventListener('close', clearTerminalHistory);
  const openRecord = (id) => {
    if (!byId.has(id)) { write('No record available.'); return; }
    terminal.close();
    location.hash = `#/e/${id}`;
  };
  output.addEventListener('click', (event) => {
    const result = event.target.closest('a[data-record]');
    if (!result) return;
    event.preventDefault();
    openRecord(result.dataset.record);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowUp' || switching) return;
    const previous = lastCommand[secretMode ? 'secret' : 'normal'];
    if (!previous) return;
    event.preventDefault();
    input.value = previous;
    input.setSelectionRange(previous.length, previous.length);
  });
  const runSecretCommand = (verb, arg) => {
    switch (verb) {
      case 'help':
        write('RETURN\nOPENCLASSIFIED\nSHOWCONFIDENTIAL <ONLY|TRUE|FALSE>');
        break;
      case 'return':
        return transitionTerminal(false);
      case 'openclassified':
        terminal.close();
        route = '#/c/classified';
        setClassifiedMode(classifiedMode === 'false' ? 'true' : classifiedMode, true);
        window.scrollTo(0, 0);
        break;
      case 'showconfidential': {
        const mode = arg.toLowerCase();
        if (!['only', 'true', 'false'].includes(mode)) { write('Usage: SHOWCONFIDENTIAL <ONLY|TRUE|FALSE>'); break; }
        setClassifiedMode(mode, mode !== 'false');
        write({
          only: 'Showing only confidential records.',
          true: 'Showing confidential and regular records.',
          false: 'Confidential records hidden.',
        }[classifiedMode]);
        break;
      }
      default:
        write('Unknown command. Type HELP.');
    }
  };
  prompt.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (switching) return;
    const text = input.value.trim();
    if (!text) return;
    lastCommand[secretMode ? 'secret' : 'normal'] = text;
    input.value = '';
    const [, verb, arg = ''] = /^(\S+)(?:\s+(.+))?$/.exec(text);
    write(`> ${text}`);
    if (secretMode) {
      await runSecretCommand(verb.toLowerCase(), arg);
      if (terminal.open && secretMode) content.scrollTop = content.scrollHeight;
      return;
    }
    switch (verb.toLowerCase()) {
      case 'help':
        write('HELP\nDATE [YYYY-MM-DD]\nSHOWALL TRUE|FALSE\nSEARCH <query>\nOPEN <record ID or search number>\nCLEAR\nEXIT');
        break;
      case 'date':
        if (!arg) write(showAll ? 'Timeline bypassed.' : D);
        else if (showAll) write('Run SHOWALL FALSE before changing the date.');
        else if (!isValidDate(arg) || compareDates(arg, MIN()) < 0 || compareDates(arg, MAX()) > 0)
          write(`Enter an archive date between ${MIN()} and ${MAX()}.`);
        else { stop(); setDate(arg); showDate(); write(D); }
        break;
      case 'showall': {
        const value = arg.toLowerCase();
        if (value !== 'true' && value !== 'false') { write('Usage: SHOWALL TRUE|FALSE'); break; }
        const next = value === 'true';
        setShowAll(next, next);
        showDate();
        write(showAll ? 'Timeline bypassed.' : `Timeline restored at ${D}.`);
        break;
      }
      case 'search': {
        if (!arg) { write('Usage: SEARCH <query>'); break; }
        const version = historyVersion;
        const matches = await searchRecords(arg);
        if (version !== historyVersion || !terminal.open) return;
        results = matches;
        if (!results.length) write('No records match your search.');
        for (const [i, record] of results.entries()) {
          const row = document.createElement('div');
          const result = document.createElement('a');
          result.href = `#/e/${record.id}`;
          result.dataset.record = record.id;
          result.textContent = record.title;
          row.append(`${i + 1}  `, result, `  ${catName(TYPES[record.type]?.category)}`);
          output.append(row);
        }
        break;
      }
      case '3':
        if (!arg) {
          await transitionTerminal(true);
          return;
        }
        write('Unknown command. Type HELP.');
        break;
      case 'open':
        if (!arg) write('Usage: OPEN <record ID or search number>');
        else openRecord(/^\d+$/.test(arg) ? results[Number(arg) - 1]?.id : arg.toLowerCase());
        break;
      case 'clear': clearPublicHistory(); break;
      case 'exit': terminal.close(); return;
      default: write('Unknown command. Type HELP.');
    }
    if (terminal.open) content.scrollTop = content.scrollHeight;
  });

  const titlebar = terminal.querySelector('.terminal-titlebar');
  let drag = null;
  const moveTerminal = (x, y) => {
    const left = Math.max(0, Math.min(x, innerWidth - terminal.offsetWidth));
    const top = Math.max(0, Math.min(y, innerHeight - terminal.offsetHeight));
    Object.assign(terminal.style, { inset: `${top}px auto auto ${left}px`, margin: '0' });
  };
  titlebar.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('button')) return;
    const { left, top } = terminal.getBoundingClientRect();
    drag = { x: event.clientX - left, y: event.clientY - top };
    titlebar.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  titlebar.addEventListener('pointermove', (event) => {
    if (event.isPrimary && drag) moveTerminal(event.clientX - drag.x, event.clientY - drag.y);
  });
  titlebar.addEventListener('lostpointercapture', () => { drag = null; });
  window.addEventListener('resize', () => {
    if (terminal.open && terminal.style.inset) {
      const { left, top } = terminal.getBoundingClientRect();
      moveTerminal(left, top);
    }
  });

  let timer = null;
  const cancel = () => {
    clearTimeout(timer);
    timer = null;
    loading.hidden = true;
  };
  const startOpening = () => {
    if (timer !== null || terminal.open) return;
    loading.hidden = false;
    timer = setTimeout(() => {
      cancel();
      setTerminalMode(false);
      showDate();
      terminal.showModal();
    }, holdMs);
  };
  app.querySelector('.terminal-launch').addEventListener('click', () => startOpening());
  window.addEventListener('blur', cancel);
  document.addEventListener('visibilitychange', cancel);
}

function init() {
  timelines = A.config.timelines?.length ? A.config.timelines : [{ ...A.config, id: 'kingdom-of-sol', title: 'Kingdom of Sol' }];
  chapter = timelines[0];
  allMarkers = eventMarkers(A.all);
  back = backlinks(A.all);
  app.innerHTML = shell();
  const timeline = app.querySelector('.timeline');
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--archive-timeline-height', timeline.offsetHeight + 'px');
  }).observe(timeline);
  document.getElementById('tl-chapter').addEventListener('change', (event) => {
    const selected = timelines.find((item) => item.id === event.target.value);
    if (!selected || chapter === selected) return;
    stop();
    chapter = selected;
    zoomLevel = 0;
    windowStart = 0;
    setDate(chapter.startDate || MIN());
  });
  const tl = app.querySelector('.timeline');
  tl.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.zoom) changeZoom(Number(b.dataset.zoom));
    else if (b.dataset.a) act(b.dataset.a);
    else if (b.dataset.d) { stop(); setDate(b.dataset.d); }
  });
  document.getElementById('content').addEventListener('toggle', (ev) => {
    if (ev.target.classList?.contains('deadtab')) deadOpen = ev.target.open;
    if (ev.target.classList?.contains('smalltab')) smallOpen = ev.target.open;
  }, true);
  document.getElementById('content').addEventListener('click', (ev) => {
    const fb = ev.target.closest('button[data-focus]');
    if (fb && SYS.sys) { SYS.sys.fitTo(fb.dataset.focus); SYS.sys.selected = fb.dataset.focus; paintSystem(); sysPick({ body: fb.dataset.focus }); SYS.node.scrollIntoView({ behavior: 'smooth' }); return; }
    const b = ev.target.closest('button[data-d]');
    if (b) { stop(); setDate(b.dataset.d); return; }
    const a = ev.target.closest('a[data-anchor]');   // table of contents: scroll without changing the route
    if (a) { ev.preventDefault(); document.getElementById(a.dataset.anchor)?.scrollIntoView({ behavior: 'smooth' }); }
  });
  const pan = document.getElementById('tl-pan');
  pan.addEventListener('input', () => {
    stop();
    const next = clampWindow(Number(pan.value));
    const date = dateAtIndex(dayIndex(D, MIN()) + next - windowStart, MIN());
    windowStart = next;
    setDate(date);
  });
  const range = document.getElementById('tl-range');
  range.addEventListener('input', () => { stop(); setDate(dateAtIndex(+range.value, MIN())); });
  document.getElementById('tl-speed').addEventListener('change', () => { if (playTimer) startPlayback(); });
  const inp = document.getElementById('tl-input');
  inp.addEventListener('change', () => { stop(); if (isValidDate(inp.value.trim())) setDate(inp.value.trim()); else inp.value = D; });
  const narrowSearch = matchMedia('(max-width: 480px)');
  const updateSearchPlaceholder = () => {
    document.getElementById('q').placeholder = narrowSearch.matches ? 'SEARCH RECORDS' : 'SEARCH ALL RECORDS_';
  };
  updateSearchPlaceholder();
  narrowSearch.addEventListener('change', updateSearchPlaceholder);
  document.getElementById('qform').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const q = document.getElementById('q').value.trim();
    if (q) location.hash = `#/s/${encodeURIComponent(q)}`;
  });
  D = clampDate(chapter.startDate || MIN(), MIN(), MAX());
  route = null;
  onHash();
}

fetch('data/archive.json', { cache: 'no-cache' }).then((r) => r.json()).then((a) => {
  A = a; A.all = a.entities; ALL = new Map(a.entities.map((e) => [e.id, e])); byId = new Map(ALL);
  addEventListener('hashchange', onHash);
  pickEra(() => init());
}).catch((err) => { console.error(err); app.innerHTML = '<p>ARCHIVE UNAVAILABLE.</p>'; });

// ===== Public archive: era picker (added by make_public_archive.py) =====
function pickEra(done) {
  const tl = A.config.timelines[0];
  const eras = (tl.eras || []).filter((e) => !/pre-war|^war/i.test(e.name));
  const dayBefore = (d) => new Date(Date.parse(d + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
  const box = document.createElement('div');
  box.className = 'era-pick';
  box.innerHTML = `<a class="era-back" href="../">Back</a><div class="era-pick-in"><h1>Which Era are you into the campaign?</h1>
    <p class="dim">[Ask the Game Master if you don't know]</p>
    <div class="era-pick-list">${eras.map((e, i) => `<button type="button" data-i="${i}"><b>${esc(e.name)}</b><span class="dim">${e.start.slice(0, 4)}–${e.end.slice(0, 4)}</span></button>`).join('')}</div></div>`;
  const pick = (era) => {
    const cut = dayBefore(era.start);
    tl.maxDate = cut; tl.startDate = cut;
    tl.eras = (tl.eras || []).filter((e) => e.start <= cut);
    box.remove();
    done();
  };
  // ?era=founding (or expansion, settled, late) skips the question
  const want = (new URLSearchParams(location.search).get('era') || '').toLowerCase();
  const pre = want && eras.find((e) => e.name.toLowerCase().startsWith(want));
  if (pre) { pick(pre); return; }
  document.body.appendChild(box);
  box.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    pick(eras[+b.dataset.i]);
  });
}
