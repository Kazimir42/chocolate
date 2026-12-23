import { STORAGE_KEYS, DEFAULT_CYCLES_NUMBER } from './constants';
import { getStorageItem, getStorageNumber, setStorageItem, setStorageValue } from './storage';
import { completeCatalogue, namesFromHistory, namesFromSteps, getCatalogue, saveCatalogue, normalizeName } from './catalogue';

/**
 * Data layer of the "carnet": body weight, settings, data version and the
 * full backup (export / import / merge). The program (profiles, steps) and
 * the sessions keep their original localStorage keys: this version only
 * ADDS keys, so the previous app data is never rewritten by the migration.
 */

export const DATA_VERSION = 2;
export const DEFAULT_SETTINGS = { maxMinutes: 45 };

// --- settings ---

export function getSettings() {
  return { ...DEFAULT_SETTINGS, ...(getStorageItem(STORAGE_KEYS.SETTINGS, {}) || {}) };
}

export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  setStorageItem(STORAGE_KEYS.SETTINGS, next);
  return next;
}

// --- body weight ---

export function getMeasures() {
  const list = getStorageItem(STORAGE_KEYS.MEASURES, []);
  return Array.isArray(list) ? list : [];
}

/** One weigh-in per day: a new one on the same date replaces it. Pure. */
export function withMeasure(measures, date, kg) {
  const value = Number(String(kg).replace(',', '.'));
  if (!date || !Number.isFinite(value) || value <= 0) return measures || [];
  const others = (measures || []).filter((m) => m.date !== date);
  return [...others, { date, kg: Math.round(value * 100) / 100 }].sort((a, b) => a.date.localeCompare(b.date));
}

export function addMeasure(date, kg) {
  const next = withMeasure(getMeasures(), date, kg);
  setStorageItem(STORAGE_KEYS.MEASURES, next);
  return next;
}

export function deleteMeasure(date) {
  const next = getMeasures().filter((m) => m.date !== date);
  setStorageItem(STORAGE_KEYS.MEASURES, next);
  return next;
}

// --- migration ---

/**
 * Build what the new version needs from the previous data. Pure.
 * The catalogue is created from every exercise name found in the current
 * program, the saved programs and the history.
 */
export function planMigration({ steps = [], profiles = [], history = [], catalogue = [] }, now = Date.now()) {
  const names = [
    ...namesFromSteps(steps),
    ...(profiles || []).flatMap((p) => namesFromSteps(p.steps)),
    ...namesFromHistory(history),
  ];
  return { catalogue: completeCatalogue(catalogue, names, now), version: DATA_VERSION };
}

/** Run once per launch: cheap when the data is already up to date. */
export function runMigration() {
  if (typeof window === 'undefined') return;
  const stored = getStorageNumber(STORAGE_KEYS.DATA_VERSION, 1);
  const plan = planMigration({
    steps: getStorageItem(STORAGE_KEYS.STEPS, []),
    profiles: getStorageItem(STORAGE_KEYS.PROFILES, []),
    history: getStorageItem(STORAGE_KEYS.HISTORY, []),
    catalogue: getCatalogue(),
  });
  if (plan.catalogue.length !== getCatalogue().length) saveCatalogue(plan.catalogue);
  if (stored < DATA_VERSION) setStorageValue(STORAGE_KEYS.DATA_VERSION, DATA_VERSION);
  // Ask the browser not to evict the data when storage runs low
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
}

// --- rename ---

function renameInSteps(steps, from, to) {
  const key = normalizeName(from);
  const fix = (s) => (normalizeName(s.name) === key ? { ...s, name: to } : s);
  return (steps || []).map((step) =>
    step.type === 'superset' ? { ...step, exercises: (step.exercises || []).map(fix) } : fix(step)
  );
}

/**
 * Rename an exercise everywhere: catalogue, programs and sessions. Pure.
 * Refused (null) when the new name is already another exercise.
 */
export function renameInData(data, from, to) {
  const target = String(to || '').trim();
  const key = normalizeName(from);
  if (!target || !key) return null;
  if (normalizeName(target) !== key && (data.catalogue || []).some((e) => normalizeName(e.nom) === normalizeName(target))) return null;
  return {
    ...data,
    catalogue: (data.catalogue || []).map((e) => (normalizeName(e.nom) === key ? { ...e, nom: target } : e)),
    steps: renameInSteps(data.steps, from, target),
    profiles: (data.profiles || []).map((p) => ({ ...p, steps: renameInSteps(p.steps, from, target) })),
    history: (data.history || []).map((s) => ({
      ...s,
      exercices: (s.exercices || []).map((e) => (normalizeName(e.nom) === key ? { ...e, nom: target } : e)),
    })),
  };
}

// --- full backup ---

export function readAll() {
  return {
    steps: getStorageItem(STORAGE_KEYS.STEPS, []),
    cycles: getStorageNumber(STORAGE_KEYS.CYCLES_NUMBER, DEFAULT_CYCLES_NUMBER),
    profiles: getStorageItem(STORAGE_KEYS.PROFILES, []),
    activeProfileId: getStorageItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, null),
    history: getStorageItem(STORAGE_KEYS.HISTORY, []),
    catalogue: getCatalogue(),
    measures: getMeasures(),
    settings: getSettings(),
    deleted: getStorageItem(STORAGE_KEYS.DELETED, []),
  };
}

export function writeAll(data) {
  setStorageItem(STORAGE_KEYS.STEPS, data.steps || []);
  setStorageValue(STORAGE_KEYS.CYCLES_NUMBER, data.cycles || DEFAULT_CYCLES_NUMBER);
  setStorageItem(STORAGE_KEYS.PROFILES, data.profiles || []);
  setStorageItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, data.activeProfileId ?? null);
  setStorageItem(STORAGE_KEYS.HISTORY, data.history || []);
  saveCatalogue(data.catalogue || []);
  setStorageItem(STORAGE_KEYS.MEASURES, data.measures || []);
  setStorageItem(STORAGE_KEYS.SETTINGS, data.settings || DEFAULT_SETTINGS);
  setStorageItem(STORAGE_KEYS.DELETED, data.deleted || []);
}

/** The backup file: French keys, exercise names in clear text. */
export function toBackup(data, now = new Date()) {
  return {
    version: DATA_VERSION,
    exporte_le: now.toISOString(),
    seances: data.history || [],
    mesures: data.measures || [],
    catalogue: data.catalogue || [],
    programmes: data.profiles || [],
    programme_actif: { id: data.activeProfileId ?? null, etapes: data.steps || [], cycles: data.cycles || 1 },
    reglages: data.settings || DEFAULT_SETTINGS,
    seances_supprimees: data.deleted || [],
  };
}

/** Accepts the v1 export ({ version: 1, seances }) and the v2 backup. */
export function fromBackup(file) {
  if (!file || typeof file !== 'object') return null;
  if (!Array.isArray(file.seances)) return null;
  return {
    history: file.seances.filter((s) => s && s.id && Array.isArray(s.exercices)),
    measures: Array.isArray(file.mesures) ? file.mesures.filter((m) => m && m.date && Number.isFinite(m.kg)) : [],
    catalogue: Array.isArray(file.catalogue) ? file.catalogue.filter((e) => e && e.nom) : [],
    profiles: Array.isArray(file.programmes) ? file.programmes.filter((p) => p && p.id) : [],
    steps: Array.isArray(file.programme_actif?.etapes) ? file.programme_actif.etapes : null,
    cycles: file.programme_actif?.cycles ?? null,
    activeProfileId: file.programme_actif?.id ?? null,
    settings: file.reglages && typeof file.reglages === 'object' ? file.reglages : null,
    deleted: Array.isArray(file.seances_supprimees) ? file.seances_supprimees : [],
  };
}

const sessionStamp = (s) => s.modifie_le || Number(String(s.id || '').replace(/\D/g, '')) || 0;

/**
 * Merge an incoming backup into the local data. Pure.
 * - sessions: union by id, the most recently changed version wins;
 *   ids listed in `deleted` (either side) are dropped
 * - weigh-ins: union by date, the incoming one wins on the same day
 * - catalogue: union by name, a classified entry beats an unclassified one
 * - programs: union by id; the local program in use is kept unless empty
 */
export function mergeData(local, incoming) {
  const deleted = new Set([...(local.deleted || []), ...(incoming.deleted || [])]);
  const sessions = new Map();
  for (const s of [...(local.history || []), ...(incoming.history || [])]) {
    if (deleted.has(s.id)) continue;
    const known = sessions.get(s.id);
    if (!known || sessionStamp(s) > sessionStamp(known)) sessions.set(s.id, s);
  }
  const history = [...sessions.values()].sort((a, b) =>
    `${a.date} ${a.heure || ''}`.localeCompare(`${b.date} ${b.heure || ''}`)
  );

  const measures = new Map();
  for (const m of [...(local.measures || []), ...(incoming.measures || [])]) measures.set(m.date, m);

  const catalogue = new Map();
  for (const e of [...(local.catalogue || []), ...(incoming.catalogue || [])]) {
    const key = normalizeName(e.nom);
    const known = catalogue.get(key);
    if (!known || (known.aClasser && !e.aClasser)) catalogue.set(key, known ? { ...e, id: known.id } : e);
  }

  const profiles = new Map();
  for (const p of [...(incoming.profiles || []), ...(local.profiles || [])]) profiles.set(p.id, p);

  const localEmpty = (local.steps || []).length === 0;
  const merged = {
    ...local,
    history,
    measures: [...measures.values()].sort((a, b) => a.date.localeCompare(b.date)),
    profiles: [...profiles.values()],
    steps: localEmpty && incoming.steps ? incoming.steps : local.steps || [],
    cycles: localEmpty && incoming.cycles ? incoming.cycles : local.cycles,
    activeProfileId: localEmpty && incoming.activeProfileId ? incoming.activeProfileId : local.activeProfileId ?? null,
    settings: { ...(incoming.settings || {}), ...(local.settings || {}) },
    deleted: [...deleted],
  };
  merged.catalogue = completeCatalogue([...catalogue.values()], [
    ...namesFromHistory(history),
    ...namesFromSteps(merged.steps),
    ...merged.profiles.flatMap((p) => namesFromSteps(p.steps)),
  ]);
  return merged;
}
