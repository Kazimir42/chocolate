import { STORAGE_KEYS } from './constants';
import { getStorageItem, setStorageItem } from './storage';

/**
 * Exercise catalogue: every exercise name used in the program or in a
 * session is an entry with a muscle group and a load type. Typing stays
 * free: an unknown name becomes an entry "à classer".
 *
 * The program and the sessions keep the exercise NAME (the JSON export
 * stays readable); the catalogue is matched on a normalised name.
 */

export const GROUPS = [
  { id: 'pectoraux', label: 'Pectoraux' },
  { id: 'dos', label: 'Dos' },
  { id: 'epaules', label: 'Épaules' },
  { id: 'biceps', label: 'Biceps' },
  { id: 'triceps', label: 'Triceps' },
  { id: 'quadriceps', label: 'Quadriceps' },
  { id: 'ischios', label: 'Ischios' },
  { id: 'fessiers', label: 'Fessiers' },
  { id: 'mollets', label: 'Mollets' },
  { id: 'abdos', label: 'Abdos' },
];

export const LOADS = [
  { id: 'haltere', label: 'Haltères (par main)' },
  { id: 'barre', label: 'Barre' },
  { id: 'machine', label: 'Machine ou poulie' },
  { id: 'corps', label: 'Poids du corps' },
  { id: 'duree', label: 'Au temps' },
];

const B = (nom, groupe, charge) => ({ nom, groupe, charge });

// Shipped list: common exercises, already classified
export const BASE_EXERCISES = [
  B('Développé couché haltères', 'pectoraux', 'haltere'),
  B('Développé couché', 'pectoraux', 'barre'),
  B('Développé incliné haltères', 'pectoraux', 'haltere'),
  B('Développé incliné', 'pectoraux', 'barre'),
  B('Développé incliné guidé', 'pectoraux', 'machine'),
  B('Écartés haltères', 'pectoraux', 'haltere'),
  B('Pompes', 'pectoraux', 'corps'),
  B('Dips', 'pectoraux', 'corps'),
  B('Tractions', 'dos', 'corps'),
  B('Rowing haltère', 'dos', 'haltere'),
  B('Rowing barre', 'dos', 'barre'),
  B('Tirage vertical', 'dos', 'machine'),
  B('Tirage horizontal', 'dos', 'machine'),
  B('Soulevé de terre', 'dos', 'barre'),
  B('Développé militaire haltères', 'epaules', 'haltere'),
  B('Développé militaire', 'epaules', 'barre'),
  B('Élévations latérales', 'epaules', 'haltere'),
  B('Oiseau haltères', 'epaules', 'haltere'),
  B('Face pull', 'epaules', 'machine'),
  B('Curl haltères', 'biceps', 'haltere'),
  B('Curl marteau', 'biceps', 'haltere'),
  B('Curl barre', 'biceps', 'barre'),
  B('Extension triceps poulie', 'triceps', 'machine'),
  B('Triceps poulie', 'triceps', 'machine'),
  B('Extension triceps haltère', 'triceps', 'haltere'),
  B('Barre au front', 'triceps', 'barre'),
  B('Goblet squat', 'quadriceps', 'haltere'),
  B('Squat', 'quadriceps', 'barre'),
  B('Presse à cuisses', 'quadriceps', 'machine'),
  B('Fentes bulgares', 'quadriceps', 'haltere'),
  B('Fentes', 'quadriceps', 'haltere'),
  B('Leg extension', 'quadriceps', 'machine'),
  B('Soulevé de terre roumain haltères', 'ischios', 'haltere'),
  B('Soulevé de terre roumain', 'ischios', 'barre'),
  B('Leg curl', 'ischios', 'machine'),
  B('Hip thrust', 'fessiers', 'barre'),
  B('Pont fessier', 'fessiers', 'corps'),
  B('Mollets debout', 'mollets', 'corps'),
  B('Mollets assis', 'mollets', 'machine'),
  B('Crunch', 'abdos', 'corps'),
  B('Crunch lesté', 'abdos', 'haltere'),
  B('Gainage', 'abdos', 'duree'),
  B('Relevé de jambes', 'abdos', 'corps'),
];

/** Lowercase, no accents, single spaces: "Développé  Couché" → "developpe couche" */
export function normalizeName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9°]+/g, ' ')
    .trim();
}

export function groupLabel(id) {
  return GROUPS.find((g) => g.id === id)?.label ?? null;
}

export function findEntry(catalogue, nom) {
  const key = normalizeName(nom);
  if (!key) return null;
  return (catalogue || []).find((e) => normalizeName(e.nom) === key) || null;
}

function findBase(nom) {
  const key = normalizeName(nom);
  const exact = BASE_EXERCISES.find((b) => normalizeName(b.nom) === key);
  if (exact) return exact;
  // Else the longest shipped name the typed one starts with, on a word
  // boundary: "Développé incliné haltères à 30°", "Mollets debout sur une marche"
  let best = null;
  for (const b of BASE_EXERCISES) {
    const base = normalizeName(b.nom);
    if (key.startsWith(`${base} `) && (!best || base.length > normalizeName(best.nom).length)) best = b;
  }
  return best;
}

let counter = 0;
function newId(now) {
  counter += 1;
  return `exo_${now}_${counter}`;
}

/**
 * Entry for a name, creating it when unknown. Pure: returns the (possibly
 * new) catalogue and the entry.
 */
export function ensureEntry(catalogue, nom, now = Date.now()) {
  const list = catalogue || [];
  const clean = String(nom || '').trim();
  if (!clean) return { catalogue: list, entry: null };
  const existing = findEntry(list, clean);
  if (existing) return { catalogue: list, entry: existing };
  const base = findBase(clean);
  const entry = base
    ? { id: newId(now), nom: clean, groupe: base.groupe, charge: base.charge, aClasser: false }
    : { id: newId(now), nom: clean, groupe: null, charge: null, aClasser: true };
  return { catalogue: [...list, entry], entry };
}

/** Every exercise name of a program (supersets included, rests skipped). */
export function namesFromSteps(steps) {
  const names = [];
  const push = (s) => {
    const nom = String(s?.name || '').trim();
    if (nom && !s.isRest && !/^repos/i.test(nom)) names.push(nom);
  };
  for (const step of steps || []) {
    if (step?.type === 'superset') (step.exercises || []).forEach(push);
    else push(step);
  }
  return names;
}

export function namesFromHistory(history) {
  const names = [];
  for (const session of history || []) for (const ex of session.exercices || []) names.push(ex.nom);
  return names;
}

/** Add every missing name to the catalogue. Pure. */
export function completeCatalogue(catalogue, names, now = Date.now()) {
  let list = catalogue || [];
  for (const nom of names) list = ensureEntry(list, nom, now).catalogue;
  return list;
}

/**
 * Suggestions while typing: the user's own exercises first, then the
 * shipped list. No query → the user's exercises only.
 */
export function suggestExercises(query, catalogue, limit = 6) {
  const q = normalizeName(query);
  const own = (catalogue || []).map((e) => e.nom);
  const ownKeys = new Set(own.map(normalizeName));
  const shipped = BASE_EXERCISES.map((b) => b.nom).filter((n) => !ownKeys.has(normalizeName(n)));
  const match = (n) => !q || normalizeName(n).includes(q);
  const exact = (n) => normalizeName(n) === q;
  const out = [...own.filter(match), ...(q ? shipped.filter(match) : [])].filter((n) => !exact(n));
  return out.slice(0, limit);
}

// --- storage ---

export function getCatalogue() {
  const list = getStorageItem(STORAGE_KEYS.CATALOGUE, []);
  return Array.isArray(list) ? list : [];
}

export function saveCatalogue(catalogue) {
  setStorageItem(STORAGE_KEYS.CATALOGUE, catalogue);
}

export function updateEntry(id, patch) {
  const next = getCatalogue().map((e) => {
    if (e.id !== id) return e;
    const merged = { ...e, ...patch, maj: Date.now() };
    return { ...merged, aClasser: !merged.groupe };
  });
  saveCatalogue(next);
  return next;
}

/** Make sure every name has an entry (after saving a session or a program). */
export function ensureNames(names) {
  const current = getCatalogue();
  const next = completeCatalogue(current, names);
  if (next.length !== current.length) saveCatalogue(next);
  return next;
}
