/**
 * French display helpers.
 */

const DAYS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

function parse(date) {
  const [y, m, d] = String(date || '').split('-').map(Number);
  return new Date(y || 1970, (m || 1) - 1, d || 1);
}

/** 81.05 → "81,05" */
export function fr(n) {
  if (n === null || n === undefined || n === '') return '';
  return String(n).replace('.', ',');
}

/** '2026-12-16' → "16/12" */
export function shortDate(date) {
  const [, m, d] = String(date || '').split('-');
  return d && m ? `${d}/${m}` : String(date || '');
}

/** '2026-12-16' → "Mer 16" */
export function dayLabel(date) {
  const d = parse(date);
  return `${DAYS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}`;
}

/** '2026-12-16' → "Mer 16 décembre" */
export function longDate(date) {
  const d = parse(date);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** '2026-12' → "Décembre 2026" */
export function monthLabel(month) {
  const [y, m] = String(month).split('-').map(Number);
  const name = MONTHS[(m || 1) - 1];
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${y}`;
}

/** 560 → "9 h 20", 45 → "45 min" */
export function minutesLabel(min) {
  if (!min) return '0 min';
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}

/** [12, 12, 12] → "3 × 12", [8, 8, 7] → "8 · 8 · 7" (with " s" for seconds) */
export function valuesLabel(values, unite = 'reps') {
  const list = (values || []).filter((v) => v !== null && v !== undefined && v !== '');
  if (list.length === 0) return '–';
  const suffix = unite === 's' ? ' s' : '';
  if (list.length > 1 && list.every((v) => v === list[0])) return `${list.length} × ${list[0]}${suffix}`;
  return `${list.join(' · ')}${suffix}`;
}

/** 24 → "24 kg", 0 / null → "poids du corps" */
export function loadLabel(kg, bodyweight = 'poids du corps') {
  return kg ? `${fr(kg)} kg` : bodyweight;
}

export function plural(n, word) {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}
