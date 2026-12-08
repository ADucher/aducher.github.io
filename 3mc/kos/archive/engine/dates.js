// KOSGA date handling.
// Dates are strings with optional precision: "2055", "2055-03" or "2055-03-14".
// A partial date takes effect at the START of its period ("2055" = 2055-01-01).

const RE = /^(-?\d{4,5})(?:-(\d{2})(?:-(\d{2}))?)?$/;

export function utcDate(year, month, day) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date;
}

export function formatDate(year, month, day) {
  const yearText = (year < 0 ? '-' : '') + String(Math.abs(year)).padStart(4, '0');
  return yearText + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
}

export function dateParts(s) {
  const m = RE.exec(s);
  if (!m) throw new Error('Invalid date: ' + s);
  return [Number(m[1]), Number(m[2] || 1), Number(m[3] || 1)];
}

export function isValidDate(s) {
  if (typeof s !== 'string') return false;
  const m = RE.exec(s);
  if (!m) return false;
  const mo = m[2] ? +m[2] : 1, d = m[3] ? +m[3] : 1;
  if (mo < 1 || mo > 12) return false;
  const days = utcDate(+m[1], mo + 1, 0).getUTCDate();
  return d >= 1 && d <= days;
}

// Canonical full date "YYYY-MM-DD" (partial dates padded with 01).
export function dateKey(s) {
  return formatDate(...dateParts(s));
}

export function compareDates(a, b) {
  const left = dateParts(a), right = dateParts(b);
  return Math.sign(left[0] - right[0] || left[1] - right[1] || left[2] - right[2]);
}

// "2055" | "2055-03" | "2055-03-14" -> "year" | "month" | "day"
export function precision(s) {
  const m = RE.exec(s);
  return !m ? null : m[3] ? 'day' : m[2] ? 'month' : 'year';
}

export function inRange(s, min, max) {
  return compareDates(s, min) >= 0 && compareDates(s, max) <= 0;
}
