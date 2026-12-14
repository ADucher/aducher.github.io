import { articleAt, visibleAt } from '../lore/engine/schema.js';
import { compareDates, dateKey, isValidDate } from '../lore/engine/dates.js';
import { sortedHistory, stateAt } from '../lore/engine/history.js';
import { renderMarkdown } from '../lore/engine/markdown.js';

const list = document.querySelector('#locations');
const esc = value => String(value).replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const entryUrl = (id, date) => `../lore/#/e/${encodeURIComponent(id)}?d=${encodeURIComponent(date)}`;
const params = new URLSearchParams(location.search);
function locationQuery(id, date, era = params.get('era')) {
  const query = new URLSearchParams();
  if (id) query.set('id', id);
  if (date) query.set('date', date);
  if (era) query.set('era', era);
  return query.size ? '?' + query : './';
}
const locationAffiliations = {
  'loc-baikonur-cosmodrome': ['fac-russian-federation'],
  'loc-brussels': ['fac-nato', 'fac-european-union'],
  'loc-un-headquarters': ['fac-united-nations'],
};
// Earth's old cities stay in the archive; ships and arks around the Earth Rubble are playable locations.
const includedLocation = fields => fields.body !== 'bod-earth' || /ship|station|^ark$/i.test(fields.kind || '');
const newConcordFactions = [
  'fac-civic-union-party',
  'fac-democratic-armed-forces',
  'fac-democratic-republic-of-sol',
  'fac-home-rule-party',
  'fac-new-concord-police-department',
  'fac-republic-intelligence-bureau',
  'fac-the-gentlemen',
  'fac-palamara-mafia',
  'fac-the-rippers',
];
const redMeridianFactions = [
  'fac-state-vigilance',
  'fac-red-army-of-sol',
  'fac-red-meridian-militsiya',
  'fac-social-communist-federation',
];
const cityBasics = ['Simulator room', 'Dojo', 'Shooting range', 'Gym', 'Medtech', 'Inn', 'Temple'];
const maggiesMallDecks = [
  [
    ['The Brass Gate', 'Shuttle arrivals and docking berths.'],
    ['The Promenade', 'Three-level glass atrium with a kinetic sculpture and lifts serving all decks.'],
    ['The Glass Horizon', 'Simulation room for piloting, zero-gravity training, and immersive art.'],
    ['Lantern Medtech', 'Walk-in clinic and recovery rooms.'],
    ['Stillpoint Range', 'Indoor sport shooting and target practice.'],
    ['Chapel of the Quiet Star', 'A quiet temple and meditation room.'],
  ],
  [
    ['The Velvet Orbit', 'Grand theater for opera, touring musicals, and low-gravity ballet.'],
    ['The Pocket', 'Black-box theater for independent films, experimental performances, and late cabaret.'],
    ['The Turning Rooms', 'Art galleries and working studios, including a glass artist’s workshop.'],
    ['Needle & Thread', 'Record shop with a door into The Pocket and a secondhand stage-costume counter.'],
    ['The Arcade', 'Bespoke tailoring, antique watches, art books, and perfume blended to order.'],
    ['Maggie’s Costume Shop', 'Maggie’s original shop, still taking repairs for the station’s performers.'],
  ],
  [
    ['The Halcyon', 'Luxury tower hotel with planet-facing suites and deep soaking tubs.'],
    ['The Marigold', 'Boutique hotel with artist-designed rooms, a citrus courtyard, and breakfast service.'],
    ['The Gilded Hour', 'The Halcyon’s piano bar and supper club, open through the last curtain call.'],
    ['The Violet Room', 'Cocktail bar with plum velvet booths and a view of Saturn.'],
    ['Counterweight Athletic Club', 'Gym with cardio machines, free weights, and resistance training.'],
    ['The Copper Crane', 'Dojo for martial arts instruction and sparring.'],
  ],
];

function cityDesignEras(chapter) {
  const campaign = (chapter.eras || []).slice(-4);
  return [{ name: 'Early Settlement', years: '2017–2023', start: '2017-01-01', end: '2022-12-31' },
    ...campaign.map(era => ({ ...era, years: `${era.start.slice(0, 4)}–${era.end.slice(0, 4)}` }))];
}

function cityFacilities(split, era) {
  const basics = cityBasics.map(basic => `<li>${esc(basic)}</li>`).join('');
  const districts = split
    ? [['DRS · West Services', 'Freight customs, public market, and hauler dispatch.'],
      ['SCF · East Services', 'Machine shops, ore handling, and the utility works.']]
    : [['City services', 'Crew housing, a freight yard, machine shops, and ore handling.']];
  const growth = {
    'Settled Era': 'The DRS adds a transit terminal, North Housing, air filtration, a supply warehouse, an emergency shelter, and water recycling. The SCF adds a materials lab, East Housing, tool works, a rescue station, a utility annex, and a community hall.',
  };
  return `<section class="location-section"><h2>${split ? 'Sector facilities' : 'Settlement facilities'}</h2>
    <div class="sector-services">${districts.map(([name, flavor]) => `<section><h3>${esc(name)}</h3>
      <ul>${basics}</ul><p class="meta">${esc(flavor)}</p></section>`).join('')}</div>
    ${growth[era] ? `<p class="meta">${esc(growth[era])}</p>` : ''}</section>`;
}

function locationFlags(entry, fields, entities, date) {
  const jurisdictions = fields.jurisdictions || [fields.jurisdiction];
  const owners = fields.affiliations || locationAffiliations[entry.id] || jurisdictions;
  const emblems = fields.emblem
    ? [{ name: fields.name || entry.title, emblem: fields.emblem }]
    : [...new Set(owners)].map(id => entities.get(id)).filter(Boolean).map(faction => {
      const { name, emblem } = stateAt(faction, date);
      return { name: name || faction.title, emblem };
    });
  return emblems.filter(({ emblem }) => /^media\/[\w.-]+$/i.test(emblem))
    .map(({ name, emblem }) => `<img class="location-flag" src="../lore/${esc(emblem)}" alt="${esc(name)}" title="${esc(name)}">`)
    .join('');
}

function locationDates(entry, chapter) {
  const start = [chapter.minDate, entry.visible_from].filter(isValidDate).sort(compareDates).at(-1);
  const dates = new Map([[dateKey(start), entry.visible_from || start]]);
  for (const { date } of sortedHistory(entry)) {
    if (compareDates(date, start) >= 0 && compareDates(date, chapter.maxDate) <= 0 && visibleAt(entry, date)) {
      dates.set(dateKey(date), date);
    }
  }
  if (entry.id === 'loc-vesperite-city') {
    for (const date of ['2019-01-01', ...cityDesignEras(chapter).map(era => era.start)]) {
      if (visibleAt(entry, date) && !dates.has(date)) dates.set(date, date);
    }
  }
  return dates;
}

function locationCard(entry, entities, date, era) {
  const fields = stateAt(entry, date);
  const card = document.createElement('a');
  card.className = 'location-card';
  card.href = locationQuery(entry.id, date, era);
  card.innerHTML = `<span class="location-flags">${locationFlags(entry, fields, entities, date)}</span>
    <span>${esc(fields.name || entry.title)}${entry.visible_from ? ` <span class="meta">· ${esc(entry.visible_from)}</span>` : ''}</span>`;
  return card;
}

// GM Engine: a location card that folds open in place instead of opening a page.
function locationFold(entry, entities, date, chapter, maps) {
  const fold = document.createElement('details');
  fold.className = 'location-fold';
  fold.dataset.location = entry.id;
  const card = locationCard(entry, entities, date);
  const summary = document.createElement('summary');
  summary.className = 'location-card';
  summary.innerHTML = card.innerHTML;
  const body = document.createElement('div');
  body.className = 'fold-body';
  fold.append(summary, body);
  fold.addEventListener('toggle', () => {
    if (fold.open && !body.childElementCount) showLocation(entry, entities, chapter, maps, { target: body, date: fold.dataset.date || date });
  });
  return fold;
}

function showLocation(entry, entities, chapter, maps, view = {}) {
  // view.target: render inside a GM Engine fold-out instead of the whole page.
  const target = view.target || list;
  const standalone = !view.target;
  const dates = locationDates(entry, chapter);
  const requested = view.date ?? params.get('date');
  const validRequest = isValidDate(requested) && compareDates(requested, chapter.minDate) >= 0
    && compareDates(requested, chapter.maxDate) <= 0 && visibleAt(entry, requested)
    && includedLocation(stateAt(entry, requested));
  const date = validRequest ? dateKey(requested) : [...dates.keys()].sort(compareDates).at(-1);
  if (!dates.has(date)) dates.set(date, date);
  const dateLinks = [...dates].filter(([value]) => entry.id !== 'loc-last-stikrok-mothership'
    || !['2024-11-30', '2024-12-08'].includes(value));
  const fields = stateAt(entry, date);
  const name = fields.name || entry.title;
  const body = entities.get(fields.body);
  let services = '';
  let cityEraNav = '';
  const deckMaps = [];
  let cityMap = entry.id === 'loc-breakline'
    ? { file: name === 'Anhydrite Station' ? 'the-bastion.svg#anhydrite' : 'the-bastion.svg', label: name } : null;
  if (entry.id === 'loc-new-concord') {
    cityMap = { file: 'new-concord-districts.svg', label: 'New Concord districts' };
  }
  if (entry.id === 'loc-red-meridian') {
    cityMap = { file: 'red-meridian.png', label: 'Red Meridian' };
  }
  if (entry.id === 'loc-star-base-i') {
    cityMap = { file: 'star-base-i-exterior.png', label: name };
    deckMaps.push({ file: 'star-base-i-interior.png', label: 'Interior decks 1–3' });
  }
  if (entry.id === 'loc-star-base-ii') {
    cityMap = { file: 'star-base-ii-exterior.png', label: name };
    deckMaps.push({ file: 'star-base-ii-interior.png', label: 'Interior decks 1–5' });
  }
  if (entry.id === 'loc-star-base-iii') {
    cityMap = { file: 'star-base-iii-exterior.png', label: name };
  }
  if (['loc-maggies-mall', 'loc-mercury-temple', 'loc-stikrok-lab', 'loc-the-arch', 'loc-the-threshold', 'loc-cas-atlas', 'loc-solace', 'loc-the-oathkeep'].includes(entry.id) && entry.image) {
    cityMap = { src: '../lore/' + entry.image, label: name + ' exterior' };
  }
  if (entry.id === 'loc-mercury-temple') {
    deckMaps.push(fields.interior_map === 'knights-of-sol'
      ? { file: 'mercury-temple-knights-of-sol.png', label: 'Interior · Knights of Sol Occupation' }
      : { file: 'mercury-temple-syndicate.png', label: 'Interior · Original Syndicate Temple' });
  }
  if (entry.id === 'loc-stikrok-lab') {
    deckMaps.push(fields.interior_map === 'abandoned'
      ? { file: 'stikrok-lab-interior.png', label: 'Interior Cutaway · Abandoned' }
      : { file: 'stikrok-lab-operational.png', label: 'Interior Cutaway · Operational' });
  }
  if (entry.id === 'loc-maggies-mall') {
    deckMaps.push(
      { file: 'maggies-mall-deck-1.png', label: 'Deck 1 · Arrivals & Services' },
      { file: 'maggies-mall-deck-2.png', label: 'Deck 2 · Arts & Shopping' },
      { file: 'maggies-mall-deck-3.png', label: 'Deck 3 · Hotels & Nightlife' },
    );
  }
  if (entry.id === 'loc-jupiter-hokushin-fortress' || entry.id === 'loc-saturn-hokushin-fortress') {
    cityMap = { file: 'hokushin-fortress.png', label: name };
    deckMaps.push(
      { file: 'hokushin-fortress-decks-1-3.png', label: 'Decks 1–3' },
      { file: 'hokushin-fortress-decks-4-6.png', label: 'Upper decks 4–6' },
    );
  }
  if (entry.id === 'loc-corven-jupiter-refinery') {
    cityMap = { file: 'corven-venus-refinery.svg', label: name };
  }
  if (entry.id === 'loc-last-stikrok-mothership') {
    cityMap = { file: name === 'The Last Stikrok Mothership' ? 'stikrok-mothership.svg#last' : 'stikrok-mothership.svg', label: name };
  }
  if (entry.id === 'loc-vesperite-city') {
    const eras = cityDesignEras(chapter);
    const era = eras.find(era => compareDates(date, era.start) >= 0 && compareDates(date, era.end) <= 0);
    cityEraNav = `<nav class="controls city-eras" aria-label="Vesperite City eras">${eras.map(option =>
      `<a class="date-link" href="${esc(locationQuery(entry.id, option.end))}"${option === era ? ' aria-current="page"' : ''}>
        <b>${esc(option.name)}</b><span>${esc(option.years)}</span></a>`).join('')}</nav>`;
    const sections = fields.article_sections || {};
    if (era === eras[0]) {
      cityMap = { file: 'vesperite-city-early.svg', label: 'Vesperite City · Early Settlement' };
    } else if (era?.name === 'Founding Era' && sections.iron_curtain) {
      cityMap = { file: 'vesperite-city-founding.svg', label: 'Vesperite City · Founding Era' };
    } else if (era?.name === 'Expansion Era') {
      cityMap = { file: 'vesperite-city-expansion.svg', label: 'Vesperite City · Expansion Era' };
    } else if (era?.name === 'Settled Era' || era?.name === 'Late Era') {
      cityMap = { file: 'vesperite-city-settled.svg', label: 'Vesperite City · Settled and Late Eras' };
    }
    services = cityFacilities(Boolean(sections.handover), era?.name);
  }
  const options = {
    link: (id, label) => `<a href="${entryUrl(id, date)}">${esc(label || entities.get(id)?.title || id)}</a>`,
    media: source => source.startsWith('media/') ? '../lore/' + source : /^https?:\/\//i.test(source) ? source : '#',
  };
  const jurisdictions = (fields.jurisdictions || [fields.jurisdiction]).map(id => entities.get(id)).filter(Boolean);
  const factionIds = {
    'loc-new-concord': newConcordFactions,
    'loc-red-meridian': redMeridianFactions,
  }[entry.id];
  const localFactions = (factionIds || []).map(id => entities.get(id))
    .filter(faction => faction && visibleAt(faction, date));
  if (standalone) {
    document.title = `${name} · Locations · 3MC:KOS`;
    const heading = document.querySelector('#heading');
    heading.innerHTML = `<span class="location-flags">${locationFlags(entry, fields, entities, date)}</span>${esc(name)}`;
    const back = document.querySelector('#back');
    back.href = locationQuery(null, null);
    back.textContent = '◀ Locations';
    document.querySelector('#generate').hidden = true;
    document.querySelector('#catalog-heading').hidden = true;
  }
  target.innerHTML = `
    ${cityEraNav}
    ${cityEraNav ? '' : `<nav class="controls" aria-label="Archive dates">${dateLinks.sort(([a], [b]) => compareDates(a, b)).map(([value, label]) =>
      `<a class="date-link" href="${esc(locationQuery(entry.id, value))}"${value === date ? ' aria-current="page"' : ''}>${esc(label)}</a>`).join('')}</nav>`}
    <article class="article">
      <p class="meta">${[fields.kind, body?.title].filter(Boolean).map(esc).join(' · ')}</p>
      ${jurisdictions.length ? `<p>Jurisdiction · ${jurisdictions.map(j => options.link(j.id, j.title)).join(' · ')}</p>` : ''}
      ${renderMarkdown(entry.summary || '', options).html}
      ${renderMarkdown(articleAt(entry, date), options).html}
      <a href="${entryUrl(entry.id, date)}">Open full KOS:GA entry</a>
    </article>
    ${localFactions.length ? `<section class="location-section">
      <h2>Factions</h2>
      <ul class="location-factions">
        ${localFactions.map(faction => {
          const { name, emblem } = stateAt(faction, date);
          return `<li><a href="${entryUrl(faction.id, date)}">${/^media\/[\w.-]+$/i.test(emblem)
            ? `<img src="../lore/${esc(emblem)}" alt="">` : ''}<span>${esc(name || faction.title)}</span></a></li>`;
        }).join('')}
      </ul>
    </section>` : ''}
    <section class="location-section">
      <h2>Maps</h2>
      ${[cityMap, ...deckMaps].filter(Boolean).map(map => `
        ${map !== cityMap ? `<h3>${esc(map.label)}</h3>` : ''}
        <div class="city-map-view"><button type="button" class="city-map-toggle" aria-label="Zoom ${esc(map.label)}${map.src ? '' : ' map'}" aria-pressed="false"><img src="${esc(map.src || './maps/' + map.file)}" alt="${esc(map.label)}${map.src ? '' : ' map'}"></button></div>`).join('')}
      ${entry.id === 'loc-maggies-mall' ? `<div class="sector-services">${maggiesMallDecks.map((deck, index) => `
        <section><h3>Deck ${index + 1}</h3><ul>${deck.map(([venue, description]) =>
          `<li><strong>${esc(venue)}</strong><div>${esc(description)}</div></li>`).join('')}</ul></section>`).join('')}</div>` : ''}
      ${body ? `<p>${options.link(body.id, maps.includes(body.id) ? `Open ${body.title} map in KOS:GA` : `Open ${body.title} in KOS:GA`)}</p>` : ''}
      ${Number.isFinite(fields.lat) && Number.isFinite(fields.lon) ? `<p class="meta">Latitude ${fields.lat}° · Longitude ${fields.lon}°</p>` : ''}
    </section>
    ${services}
    <section class="location-section">
      <h2>Quests</h2>
      <form class="quests">
        <label for="quest-notes-${esc(entry.id)}">GM quest notes</label>
        <textarea id="quest-notes-${esc(entry.id)}"></textarea>
        <button class="action">Save notes</button> <span class="meta" role="status" class="quest-status">Saved in this browser.</span>
      </form>
    </section>`;
  const key = `kos-location-quests:${entry.id}`;
  for (const toggle of target.querySelectorAll('.city-map-toggle')) {
    const view = toggle.parentElement;
    let drag;
    let dragged = false;
    toggle.addEventListener('dragstart', event => event.preventDefault());
    toggle.addEventListener('pointerdown', event => {
      dragged = false;
      if (event.pointerType !== 'mouse' || event.button !== 0 || toggle.getAttribute('aria-pressed') !== 'true') return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: view.scrollLeft, top: view.scrollTop };
      toggle.setPointerCapture(event.pointerId);
    });
    toggle.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!dragged && Math.hypot(dx, dy) < 4) return;
      dragged = true;
      view.scrollTo(drag.left - dx, drag.top - dy);
    });
    toggle.addEventListener('lostpointercapture', () => { drag = undefined; });
    toggle.addEventListener('click', event => {
      if (event.detail && dragged) {
        dragged = false;
        return;
      }
      const zoomed = toggle.getAttribute('aria-pressed') === 'true';
      if (zoomed) {
        toggle.setAttribute('aria-pressed', 'false');
        view.style.aspectRatio = '';
        view.scrollTo(0, 0);
        return;
      }
      const bounds = toggle.getBoundingClientRect();
      if (!bounds.height) return;
      const x = event.detail ? event.clientX - bounds.left : bounds.width / 2;
      const y = event.detail ? event.clientY - bounds.top : bounds.height / 2;
      view.style.aspectRatio = `${bounds.width} / ${bounds.height}`;
      toggle.setAttribute('aria-pressed', 'true');
      view.scrollTo(x, y);
    });
  }
  const notes = target.querySelector('.quests textarea');
  try { notes.value = localStorage.getItem(key) || ''; } catch {}
  target.querySelector('.quests').addEventListener('submit', event => {
    event.preventDefault();
    const status = target.querySelector('.quest-status');
    try {
      localStorage.setItem(key, notes.value);
      status.textContent = 'Quest notes saved.';
    } catch {
      status.textContent = 'Could not save notes in this browser.';
    }
  });
}

try {
  const response = await fetch('../lore/data/archive.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error('Archive unavailable');
  const { config, entities, maps = [] } = await response.json();
  const chapter = config.timelines?.[0] || config;
  const byId = new Map(entities.map(entry => [entry.id, entry]));
  const locations = entities.filter(entry => entry.type === 'location' && entry.status === 'published'
    && includedLocation(stateAt(entry, chapter.maxDate)))
    .sort((a, b) => a.title.localeCompare(b.title));
  const requested = params.get('id');
  const inEngine = document.documentElement.classList.contains('in-engine');
  if (requested && !inEngine) {
    const entry = locations.find(location => location.id === requested);
    if (entry) showLocation(entry, byId, chapter, maps);
    else list.textContent = 'Location not found.';
  } else {
    const campaignEras = chapter.eras || [];
    const eras = campaignEras.filter(entry => entry.name !== 'Pre-War Era');
    const requestedEra = campaignEras.find(entry => entry.start === params.get('era'));
    const era = requestedEra?.name === 'Pre-War Era' ? eras[0] : requestedEra || eras.at(-1);
    const date = era?.end || chapter.maxDate;
    const tabs = document.querySelector('#eras');
    tabs.hidden = !eras.length;
    tabs.innerHTML = eras.map(entry => `<a class="date-link era-tab" href="${esc(locationQuery(null, null, entry.start))}"${entry === era ? ' aria-current="page"' : ''}>${esc(entry.name)}<span>${esc(entry.start.slice(0, 4))}–${esc(entry.end.slice(0, 4))}</span></a>`).join('');
    const byRegion = new Map();
    for (const entry of locations) {
      const fields = stateAt(entry, date);
      const region = fields.body || fields.region;
      if (!visibleAt(entry, date) || !includedLocation(fields)) continue;
      if (!byRegion.has(region)) byRegion.set(region, []);
      byRegion.get(region).push(entry);
    }
    const orbitDistance = id => byId.get(id)?.fields?.orbit?.a_km ?? Infinity;
    const distance = id => id === 'Asteroid Belt'
      ? (orbitDistance('bod-mars') + orbitDistance('bod-jupiter')) / 2 : orbitDistance(id);
    const groups = [...byRegion].sort(([a], [b]) => distance(a) - distance(b));
    list.replaceChildren(...groups.map(([bodyId, entries]) => {
      const group = document.createElement('section');
      group.className = 'planet-group';
      const heading = document.createElement('h3');
      heading.textContent = byId.get(bodyId)?.title || bodyId || 'No recorded planet';
      group.append(heading, ...entries.map(entry => inEngine
        ? locationFold(entry, byId, date, chapter, maps) : locationCard(entry, byId, date, era?.start)));
      return group;
    }));
    if (!groups.length) list.textContent = 'No locations recorded in this era.';
    if (inEngine && requested) {
      let fold = [...list.querySelectorAll('.location-fold')].find(item => item.dataset.location === requested);
      const entry = locations.find(location => location.id === requested);
      if (!fold && entry) {
        fold = locationFold(entry, byId, date, chapter, maps);
        list.prepend(fold);
      }
      if (fold) {
        fold.dataset.date = params.get('date') || '';
        fold.open = true;
        setTimeout(() => window.kosHost?.scrollTo(fold, window), 300);
      }
    }
  }
} catch (error) {
  console.error(error);
  list.textContent = 'Could not load KOS:GA locations.';
}
