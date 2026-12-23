import { STORAGE_KEYS, STEP_TYPES } from './constants';
import { getStorageItem, setStorageItem } from './storage';
import { isRestStep, migrateSteps, repsForSet } from './flattenSteps';

/**
 * Workout history: completed sessions saved locally, exportable as JSON
 * (full backup) or as Markdown (ready to paste into Obsidian).
 *
 * A session:
 * {
 *   id, date: 'YYYY-MM-DD', heure: 'HH:MM', profil, profileId, duree_min, note,
 *   exercices: [{ nom, unite: 'reps' | 's', series: [{ reps, kg } | { secondes, kg? }] }]
 * }
 */

export const HISTORY_VERSION = 1;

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
 * Rename an exercise in every session (after renaming it in the program).
 * A session that already has the new name keeps both untouched.
 * Returns the number of sessions changed.
 */
export function renameExercise(oldName, newName) {
  const target = (newName || '').trim();
  if (!target || target === oldName) return 0;
  let changed = 0;
  const updated = getHistory().map((session) => {
    const exercices = session.exercices || [];
    if (!exercices.some((e) => e.nom === oldName) || exercices.some((e) => e.nom === target)) return session;
    changed++;
    return { ...session, exercices: exercices.map((e) => (e.nom === oldName ? { ...e, nom: target } : e)) };
  });
  if (changed) setStorageItem(STORAGE_KEYS.HISTORY, updated);
  return changed;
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

/**
 * Every exercise name found in the history, most recently done first.
 */
export function exerciseNames(history) {
  const names = [];
  for (let i = history.length - 1; i >= 0; i--) {
    for (const ex of history[i].exercices || []) {
      if (!names.includes(ex.nom)) names.push(ex.nom);
    }
  }
  return names;
}

/**
 * Timeline of one exercise, newest first, with the total of reps (or
 * seconds) and its change versus the previous time it was done.
 */
export function exerciseTimeline(history, nom) {
  const rows = [];
  for (const session of history) {
    const ex = (session.exercices || []).find((e) => e.nom === nom);
    if (!ex) continue;
    const key = ex.unite === 's' ? 'secondes' : 'reps';
    const valeurs = (ex.series || []).map((s) => s[key] ?? 0);
    const total = valeurs.reduce((a, b) => a + b, 0);
    const kg = (ex.series || []).find((s) => s.kg !== null && s.kg !== undefined)?.kg ?? null;
    rows.push({ id: session.id, date: session.date, profil: session.profil, unite: ex.unite, valeurs, total, kg });
  }
  return rows
    .map((row, i) => {
      const prev = rows[i - 1];
      let trend = null;
      if (prev) {
        if (row.kg !== prev.kg && row.kg !== null && prev.kg !== null) trend = row.kg > prev.kg ? 'up' : 'down';
        else trend = row.total > prev.total ? 'up' : row.total < prev.total ? 'down' : 'same';
      }
      return { ...row, trend };
    })
    .reverse();
}

/**
 * Merge imported sessions into the local history (dedup by id), sorted by date.
 * Returns the number of sessions actually added.
 */
export function importSessions(sessions) {
  if (!Array.isArray(sessions)) return 0;
  const history = getHistory();
  const known = new Set(history.map((s) => s.id));
  const added = sessions.filter((s) => s && s.id && Array.isArray(s.exercices) && !known.has(s.id));
  const merged = [...history, ...added].sort((a, b) =>
    `${a.date} ${a.heure || ''}`.localeCompare(`${b.date} ${b.heure || ''}`)
  );
  setStorageItem(STORAGE_KEYS.HISTORY, merged);
  return added.length;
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

function findLastExercise(history, nom, profileId) {
  for (let i = history.length - 1; i >= 0; i--) {
    const session = history[i];
    if (profileId && session.profileId !== profileId) continue;
    const ex = (session.exercices || []).find((e) => e.nom === nom);
    if (ex) return { session, ex };
  }
  return null;
}

/**
 * Prefill each exercise with what was done last time (same profile first,
 * then any session), falling back to the program targets.
 */
export function prefillExercises(exercises, history, profileId) {
  return exercises.map(({ nom, unite, cibles, poids }) => {
    const found =
      (profileId && findLastExercise(history, nom, profileId)) ||
      findLastExercise(history, nom, null);

    if (found) {
      const last = found.ex.series || [];
      const key = unite === 's' ? 'secondes' : 'reps';
      const values = cibles.map((cible, i) => {
        const s = last[i] ?? last[last.length - 1];
        return s?.[key] ?? cible ?? '';
      });
      // No weight recorded last time → the program's weight, if any
      const kg = last.find((s) => s.kg !== undefined && s.kg !== null)?.kg ?? poids ?? '';
      return {
        nom,
        unite,
        kg,
        valeurs: values,
        source: { type: 'derniere', date: found.session.date, valeurs: last.map((s) => s[key]) },
      };
    }

    return {
      nom,
      unite,
      kg: poids !== null ? poids : '',
      valeurs: cibles.map((c) => c ?? ''),
      source: { type: 'programme' },
    };
  });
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

/**
 * Last recorded weight per exercise name: the active profile's sessions
 * win over the others. Bodyweight (0 kg) is kept, so it hides the config.
 */
export function lastWeights(history, profileId) {
  const weights = new Map();
  const collect = (session) => {
    for (const ex of session.exercices || []) {
      if (weights.has(ex.nom)) continue;
      const kg = (ex.series || []).find((s) => s.kg !== null && s.kg !== undefined)?.kg;
      if (kg !== undefined) weights.set(ex.nom, kg);
    }
  };
  for (let i = history.length - 1; i >= 0; i--) {
    if (profileId && history[i].profileId === profileId) collect(history[i]);
  }
  for (let i = history.length - 1; i >= 0; i--) collect(history[i]);
  return weights;
}

/**
 * Weight to show for a step: last recorded one, else the config one.
 */
export function weightForStep(step, weights) {
  const nom = (step?.name || '').trim();
  if (!nom) return null;
  if (weights?.has(nom)) return weights.get(nom);
  return parseWeight(step.weight);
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
    heure: base ? base.heure ?? null : localTime(now),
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

export function historyToJson(history) {
  return JSON.stringify(
    { version: HISTORY_VERSION, exporte_le: new Date().toISOString(), seances: history },
    null,
    2
  );
}

function formatKg(kg) {
  return String(kg).replace('.', ',');
}

function exerciseLine(ex) {
  const series = ex.series || [];
  const reps = ex.unite === 's'
    ? series.map((s) => `${s.secondes} s`).join(' / ')
    : series.map((s) => s.reps).join(' / ');
  // 0 kg = bodyweight: not worth printing
  const kgs = [...new Set(series.map((s) => s.kg).filter((k) => k !== null && k !== undefined && k !== 0))];
  const kgText = kgs.length === 1 ? ` × ${formatKg(kgs[0])} kg` : kgs.length > 1
    ? ` (${series.map((s) => (s.kg ?? '–')).map(formatKg).join(' / ')} kg)`
    : '';
  return `- ${ex.nom} : ${reps}${kgText}`;
}

/**
 * Markdown for Obsidian: one block per session.
 */
export function sessionsToMarkdown(sessions) {
  return sessions
    .map((s) => {
      const title = [s.date, s.profil].filter(Boolean).join(' · ');
      const duration = s.duree_min ? ` (${s.duree_min} min)` : '';
      const lines = [`### ${title}${duration}`, ...(s.exercices || []).map(exerciseLine)];
      if (s.note) lines.push(`- Note : ${s.note}`);
      return lines.join('\n');
    })
    .join('\n\n');
}

/**
 * Sessions of the last `days` days (today included).
 */
export function recentSessions(history, days = 7, now = new Date()) {
  const from = new Date(now);
  from.setDate(from.getDate() - (days - 1));
  const fromDate = localDate(from);
  return history.filter((s) => s.date >= fromDate);
}
