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

/** Stored weigh-ins, deleted ones included ({ date, supprime: true }). */
function rawMeasures() {
  const list = getStorageItem(STORAGE_KEYS.MEASURES, []);
  return Array.isArray(list) ? list : [];
}

export const liveMeasures = (measures) => (measures || []).filter((m) => !m.supprime && Number.isFinite(m.kg));

export function getMeasures() {
  return liveMeasures(rawMeasures());
}

const byDate = (a, b) => a.date.localeCompare(b.date);

/** One weigh-in per day: a new one on the same date replaces it. Pure. */
export function withMeasure(measures, date, kg, now = Date.now()) {
  const value = Number(String(kg).replace(',', '.'));
  if (!date || !Number.isFinite(value) || value <= 0) return measures || [];
  const others = (measures || []).filter((m) => m.date !== date);
  return [...others, { date, kg: Math.round(value * 100) / 100, maj: now }].sort(byDate);
}

/** A deleted weigh-in leaves a marker, so a sync does not bring it back. Pure. */
export function withoutMeasure(measures, date, now = Date.now()) {
  const others = (measures || []).filter((m) => m.date !== date);
  return [...others, { date, supprime: true, maj: now }].sort(byDate);
}

export function addMeasure(date, kg) {
  const next = withMeasure(rawMeasures(), date, kg);
  setStorageItem(STORAGE_KEYS.MEASURES, next);
  return liveMeasures(next);
}

export function deleteMeasure(date) {
  const next = withoutMeasure(rawMeasures(), date);
  setStorageItem(STORAGE_KEYS.MEASURES, next);
  return liveMeasures(next);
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
export function renameInData(data, from, to, now = Date.now()) {
  const target = String(to || '').trim();
  const key = normalizeName(from);
  if (!target || !key) return null;
  if (normalizeName(target) !== key && (data.catalogue || []).some((e) => normalizeName(e.nom) === normalizeName(target))) return null;
  // Everything touched is dated, so the new name wins on the other devices
  // at the next sync instead of the old one coming back
  const uses = (steps) => namesFromSteps(steps).some((n) => normalizeName(n) === key);
  return {
    ...data,
    catalogue: (data.catalogue || []).map((e) => (normalizeName(e.nom) === key ? { ...e, nom: target, maj: now } : e)),
    steps: renameInSteps(data.steps, from, target),
    profiles: (data.profiles || []).map((p) => (uses(p.steps) ? { ...p, steps: renameInSteps(p.steps, from, target), updatedAt: now } : p)),
    history: (data.history || []).map((s) =>
      (s.exercices || []).some((e) => normalizeName(e.nom) === key)
        ? { ...s, modifie_le: now, exercices: s.exercices.map((e) => (normalizeName(e.nom) === key ? { ...e, nom: target } : e)) }
        : s
    ),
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
    measures: rawMeasures(),
    settings: getSettings(),
    deleted: getStorageItem(STORAGE_KEYS.DELETED, []),
    deletedProfiles: getStorageItem(STORAGE_KEYS.DELETED_PROFILES, []),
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
  setStorageItem(STORAGE_KEYS.DELETED_PROFILES, data.deletedProfiles || []);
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
    programmes_supprimes: data.deletedProfiles || [],
  };
}

/** Accepts the v1 export ({ version: 1, seances }) and the v2 backup. */
export function fromBackup(file) {
  if (!file || typeof file !== 'object') return null;
  if (!Array.isArray(file.seances)) return null;
  return {
    history: file.seances.filter((s) => s && s.id && Array.isArray(s.exercices)),
    measures: Array.isArray(file.mesures) ? file.mesures.filter((m) => m && m.date && (m.supprime || Number.isFinite(m.kg))) : [],
    catalogue: Array.isArray(file.catalogue) ? file.catalogue.filter((e) => e && e.nom) : [],
    profiles: Array.isArray(file.programmes) ? file.programmes.filter((p) => p && p.id) : [],
    steps: Array.isArray(file.programme_actif?.etapes) ? file.programme_actif.etapes : null,
    cycles: file.programme_actif?.cycles ?? null,
    activeProfileId: file.programme_actif?.id ?? null,
    settings: file.reglages && typeof file.reglages === 'object' ? file.reglages : null,
    deleted: Array.isArray(file.seances_supprimees) ? file.seances_supprimees : [],
    deletedProfiles: Array.isArray(file.programmes_supprimes) ? file.programmes_supprimes : [],
  };
}

const sessionStamp = (s) => s.modifie_le || Number(String(s.id || '').replace(/\D/g, '')) || 0;

/**
 * Merge an incoming backup into the local data. Pure.
 * - sessions: union by id, the most recently changed version wins;
 *   ids listed in `deleted` (either side) are dropped
 * - weigh-ins: union by date, the most recently changed wins (deletions included)
 * - catalogue: union by name, a classified entry beats an unclassified one
 * - programs: union by id minus the deleted ones, the most recently edited
 *   version wins; the local program in use is kept unless empty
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

  // Same day on both sides: the most recently changed wins (a deletion is a change)
  const measures = new Map();
  for (const m of [...(local.measures || []), ...(incoming.measures || [])]) {
    const known = measures.get(m.date);
    if (!known || (m.maj || 0) >= (known.maj || 0)) measures.set(m.date, m);
  }

  // Catalogue: the same entry (id) keeps its most recently changed version
  // (rename, classification), then entries are united by name
  const byId = new Map();
  for (const e of [...(local.catalogue || []), ...(incoming.catalogue || [])]) {
    const known = byId.get(e.id);
    if (!known || (e.maj || 0) > (known.maj || 0)) byId.set(e.id, e);
  }
  const catalogue = new Map();
  for (const e of byId.values()) {
    const key = normalizeName(e.nom);
    const known = catalogue.get(key);
    if (!known || (known.aClasser && !e.aClasser)) catalogue.set(key, known ? { ...e, id: known.id } : e);
  }

  const deletedProfiles = new Set([...(local.deletedProfiles || []), ...(incoming.deletedProfiles || [])]);
  // Same program on both sides: the most recently edited wins (local on a tie)
  const stamp = (p) => p.updatedAt || p.createdAt || 0;
  const profiles = new Map();
  for (const p of [...(local.profiles || []), ...(incoming.profiles || [])]) {
    if (deletedProfiles.has(p.id)) continue;
    const known = profiles.get(p.id);
    if (!known || stamp(p) > stamp(known)) profiles.set(p.id, p);
  }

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
    deletedProfiles: [...deletedProfiles],
  };
  // The program in use was edited more recently on the other device: follow it
  const active = merged.activeProfileId ? profiles.get(merged.activeProfileId) : null;
  const localActive = (local.profiles || []).find((p) => p.id === merged.activeProfileId);
  if (active && localActive && active !== localActive) {
    merged.steps = active.steps;
    merged.cycles = active.cyclesNumber || merged.cycles;
  }
  // The program in use was deleted on the other device: it stays as an unnamed program
  if (merged.activeProfileId && deletedProfiles.has(merged.activeProfileId)) merged.activeProfileId = null;
  const used = [
    ...namesFromHistory(history),
    ...namesFromSteps(merged.steps),
    ...merged.profiles.flatMap((p) => namesFromSteps(p.steps)),
  ];
  // An entry nothing uses any more is a name that was renamed elsewhere
  const usedKeys = new Set(used.map(normalizeName));
  merged.catalogue = completeCatalogue([...catalogue.values()].filter((e) => usedKeys.has(normalizeName(e.nom))), used);
  return merged;
}
