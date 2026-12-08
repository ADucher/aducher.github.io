// KOSGA timeline helpers (pure functions, used by the viewer's timeline control).
import { isValidDate, dateKey, compareDates, dateParts, formatDate, utcDate } from './dates.js';

const DAY = 86400000;
const ms = (date) => utcDate(...dateParts(date)).getTime();
const fromMs = (time) => {
  const date = new Date(time);
  return formatDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
};

// Day number of `date` counted from `min` (both dates, any precision).
export const dayIndex = (date, min) => Math.round((ms(date) - ms(min)) / DAY);
export const dateAtIndex = (i, min) => fromMs(ms(min) + i * DAY);

// Keep a date inside [min, max]; returns a full YYYY-MM-DD date.
export function clampDate(date, min, max) {
  if (!isValidDate(date)) return dateKey(min);
  if (compareDates(date, min) < 0) return dateKey(min);
  if (compareDates(date, max) > 0) return dateKey(max);
  return dateKey(date);
}

// Move a date by n days, months or years (month/year steps keep the day when it exists, else the month's last day).
export function addTime(date, n, unit) {
  const [y, m, d] = dateParts(date);
  if (unit === 'day') return fromMs(ms(date) + n * DAY);
  const months = (y * 12 + m - 1) + (unit === 'year' ? 12 * n : n);
  const ny = Math.floor(months / 12), nm = months - ny * 12 + 1;
  const last = utcDate(ny, nm + 1, 0).getUTCDate();
  return formatDate(ny, nm, Math.min(d, last));
}

// Event markers: every event entry with a valid `fields.date`, sorted. { date, end, id, title }
export function eventMarkers(entities) {
  return entities
    .filter((e) => e.type === 'event' && e.timeline_marker !== false && isValidDate(e.fields?.date))
    .map((e) => ({ date: dateKey(e.fields.date), end: isValidDate(e.fields.end) ? dateKey(e.fields.end) : null, id: e.id, title: e.title }))
    .sort((a, b) => compareDates(a.date, b.date) || a.title.localeCompare(b.title));
}

// Next / previous marker date strictly after / before `date` (null if none).
export function nextMarker(markers, date) { return markers.find((x) => compareDates(x.date, date) > 0)?.date ?? null; }
export function prevMarker(markers, date) {
  for (let i = markers.length - 1; i >= 0; i--) if (compareDates(markers[i].date, date) < 0) return markers[i].date;
  return null;
}

// Recent records are ordered by their first appearance in archive chronology.
export function recentEntries(entities, selectedDate, limit = 6) {
  return entities.flatMap((entry) => {
    if (isValidDate(entry.hidden_from) && compareDates(entry.hidden_from, selectedDate) <= 0) return [];
    const { date, founded, born } = entry.fields || {};
    const dates = [entry.visible_from, entry.valid?.from, date, founded, born]
      .filter(isValidDate).sort(compareDates);
    const appearance = dates.at(-1);
    if (!appearance || compareDates(appearance, selectedDate) > 0) return [];
    return [{ entry, appearance }];
  }).sort((a, b) => compareDates(b.appearance, a.appearance) || a.entry.title.localeCompare(b.entry.title))
    .slice(0, limit).map(({ entry }) => entry);
}
