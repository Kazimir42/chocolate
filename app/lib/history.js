import { STORAGE_KEYS, STEP_TYPES } from './constants';
import { getStorageItem, setStorageItem } from './storage';
import { isRestStep, migrateSteps, repsForSet } from './flattenSteps';

/**
 * Workout history: completed sessions saved locally. The export and the
 * import of the whole data live in data.js.
 *
 * A session:
 * {
 *   id, date: 'YYYY-MM-DD', heure: 'HH:MM', profil, profileId, duree_min, note,
 *   exercices: [{ nom, unite: 'reps' | 's', series: [{ reps, kg } | { secondes, kg? }] }]
 * }
 */

export function getHistory() {
  const history = getStorageItem(STORAGE_KEYS.HISTORY, []);
  return Array.isArray(history) ? history : [];
}

export function saveSession(session) {
  const history = getHistory();
  const updated = [...history, session];
  setStorageItem(STORAGE_KEYS.HISTORY, updated);
  return updated;
}

/**
 * Backups: when the JSON was last exported, and whether sessions were
 * recorded since (session ids carry their creation timestamp).
 */
export function markExported() {
  setStorageItem(STORAGE_KEYS.LAST_EXPORT, Date.now());
}

export function backupStatus(history) {
  const lastExport = getStorageItem(STORAGE_KEYS.LAST_EXPORT, null);
  const created = (s) => Number(String(s.id || '').replace('seance_', '')) || 0;
  const unsaved = lastExport ? history.filter((s) => created(s) > lastExport).length : history.length;
  const days = lastExport ? Math.floor((Date.now() - lastExport) / 86400000) : null;
  return { lastExport, days, unsaved, needsBackup: unsaved > 0 && (days === null || days >= 7) };
}

export function deleteSession(id) {
  const updated = getHistory().filter((s) => s.id !== id);
  setStorageItem(STORAGE_KEYS.HISTORY, updated);
  // Remembered so a sync never brings a deleted session back
  const deleted = getStorageItem(STORAGE_KEYS.DELETED, []);
  if (!deleted.includes(id)) setStorageItem(STORAGE_KEYS.DELETED, [...deleted, id]);
  return updated;
}

function pad(n) {
  return n.toString().padStart(2, '0');
}

export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function localTime(d = new Date()) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Build the list of exercises done in a workout, from the program steps.
 * Rests are skipped; an exercise appearing several times (or in several
 * cycles) is merged into one entry with all its series, in order.
 */
export function buildExercisesFromSteps(steps, cyclesNumber = 1) {
  const cycles = Math.max(1, cyclesNumber || 1);
  const byName = new Map();

  const add = (source, count) => {
    const nom = (source.name || '').trim();
    if (!nom || isRestStep(source)) return;
    const unite = source.repetition ? 'reps' : source.duration ? 's' : 'reps';
    if (!byName.has(nom)) {
      byName.set(nom, { nom, unite, cibles: [], poids: null });
    }
    const entry = byName.get(nom);
    if (entry.poids === null) entry.poids = parseWeight(source.weight);
    for (let i = 0; i < count; i++) {
      entry.cibles.push(unite === 'reps' ? repsForSet(source, i) : source.duration ?? null);
    }
  };

  for (let c = 0; c < cycles; c++) {
    for (const step of migrateSteps(steps || [])) {
      const sets = Math.max(1, step.sets || 1);
      if (step.type === STEP_TYPES.SUPERSET) {
        for (const ex of step.exercises || []) add(ex, sets);
      } else {
        add(step, sets);
      }
    }
  }

  return [...byName.values()];
}

function toNumber(value) {
  if (value === '' || value === null || value === undefined) return null;
  const n = Number(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/**
 * Weight typed in the program config ("22,5", "24", null) → number or null.
 */
export function parseWeight(value) {
  const n = toNumber(value);
  return n !== null && n >= 0 ? n : null;
}

export function formatWeight(kg) {
  return `${String(kg).replace('.', ',')} kg`;
}

/**
 * Turn the edited form into a session record.
 */
export function buildSession({ exercises, profile, durationMin, note, now = new Date(), date = null, libre = false, base = null }) {
  const session = {
    id: base?.id ?? `seance_${now.getTime()}`,
    date: date || base?.date || localDate(now),
    // A session noted afterwards for another day has no known time
    heure: base ? base.heure ?? null : date && date !== localDate(now) ? null : localTime(now),
    profil: base ? base.profil ?? null : profile?.name ?? null,
    profileId: base ? base.profileId ?? null : profile?.id ?? null,
    duree_min: toNumber(durationMin),
    note: note?.trim() || null,
    exercices: exercises.map((ex) => {
      // One load per series when the form gives them, else the common one
      const kgAt = (i) => toNumber(ex.kgs ? ex.kgs[i] : ex.kg);
      return {
        nom: (ex.nom || '').trim(),
        unite: ex.unite,
        series: ex.valeurs
          .map((v, i) => ({ v: toNumber(v), kg: kgAt(i) }))
          .filter((s) => s.v !== null)
          .map(({ v, kg }) => (ex.unite === 's' ? (kg !== null ? { secondes: v, kg } : { secondes: v }) : { reps: v, kg })),
      };
    }).filter((ex) => ex.nom && ex.series.length > 0),
  };
  if (libre || base?.libre) session.libre = true;
  if (base) session.modifie_le = now.getTime();
  return session;
}

/** Replace a session (edit) keeping its place in the history. */
export function replaceSession(session) {
  const updated = getHistory().map((s) => (s.id === session.id ? session : s));
  const sorted = [...updated].sort((a, b) => `${a.date} ${a.heure || ''}`.localeCompare(`${b.date} ${b.heure || ''}`));
  setStorageItem(STORAGE_KEYS.HISTORY, sorted);
  return sorted;
}

/** Insert a session at its date (a free session can be dated in the past). */
export function insertSession(session) {
  const sorted = [...getHistory(), session].sort((a, b) =>
    `${a.date} ${a.heure || ''}`.localeCompare(`${b.date} ${b.heure || ''}`)
  );
  setStorageItem(STORAGE_KEYS.HISTORY, sorted);
  return sorted;
}

/** Form rows of an existing session, to edit it. */
export function sessionToForm(session) {
  return (session?.exercices || []).map((ex) => {
    const key = ex.unite === 's' ? 'secondes' : 'reps';
    return {
      nom: ex.nom,
      unite: ex.unite === 's' ? 's' : 'reps',
      valeurs: (ex.series || []).map((s) => String(s[key] ?? '')),
      kgs: (ex.series || []).map((s) => (s.kg === null || s.kg === undefined ? '' : String(s.kg))),
      source: { type: 'seance' },
    };
  });
}
