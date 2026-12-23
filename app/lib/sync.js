import { STORAGE_KEYS } from './constants';
import { getStorageItem, setStorageItem } from './storage';
import { readAll, writeAll, toBackup, fromBackup, mergeData } from './data';

/**
 * Sync without an account. The data stays on the phone first; with a sync
 * code it is also merged with the online copy, so a second device (or a
 * new phone) gets everything by typing the same code.
 */

export const DATA_EVENT = 'chocolate:data';
// No 0/O, 1/I: the code is read on one screen and typed on another
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function getSyncState() {
  return { code: null, lastSync: null, error: null, ...(getStorageItem(STORAGE_KEYS.SYNC, {}) || {}) };
}

function saveSyncState(patch) {
  const next = { ...getSyncState(), ...patch };
  setStorageItem(STORAGE_KEYS.SYNC, next);
  return next;
}

export function cleanCode(text) {
  return String(text || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export function isValidCode(text) {
  const code = cleanCode(text);
  return code.length === 16 && [...code].every((c) => ALPHABET.includes(c));
}

/** "ABCD-EFGH-JKLM-NPQR" */
export function formatCode(code) {
  return cleanCode(code).replace(/(.{4})(?=.)/g, '$1-');
}

export function newCode() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
}

export function setCode(code) {
  return saveSyncState({ code: code ? cleanCode(code) : null, lastSync: null, error: null });
}

const CALL_TIMEOUT_MS = 12000;

async function callOnce(body) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), CALL_TIMEOUT_MS);
  let response;
  try {
    response = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: abort.signal,
    });
  } catch (error) {
    throw new Error(error?.name === 'AbortError' ? 'trop_long' : 'hors_ligne');
  } finally {
    clearTimeout(timer);
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `erreur_${response.status}`);
  return result;
}

// Pull and push are both safe to repeat: one more try when the server is slow
const RETRY = ['trop_long', 'stockage_lent', 'stockage_indisponible', 'erreur_502', 'erreur_504'];

async function call(body) {
  try {
    return await callOnce(body);
  } catch (error) {
    if (!RETRY.includes(error.message)) throw error;
    return callOnce(body);
  }
}

const ERRORS = {
  stockage_indisponible: 'La sauvegarde en ligne ne répond pas. Tes données restent sur ce téléphone.',
  stockage_lent: 'La sauvegarde en ligne est trop lente à répondre. Tes données restent sur ce téléphone, réessaie dans une minute.',
  trop_long: 'Le serveur met trop de temps à répondre. Tes données restent sur ce téléphone, réessaie dans une minute.',
  hors_ligne: 'Pas de connexion : la synchro reprendra plus tard.',
  code_invalide: 'Ce code n’est pas valide.',
  trop_gros: 'Le carnet est trop gros pour la sauvegarde en ligne.',
};

/**
 * Pull the online copy, merge it with the local data, push the result.
 * → { ok, added, programChanged } | { ok: false, error }
 */
export async function syncNow() {
  const { code } = getSyncState();
  if (!code) return { ok: false, error: 'Aucun code de synchro.' };
  try {
    const { data } = await call({ action: 'pull', code });
    const local = readAll();
    const remote = data ? fromBackup(data) : null;
    const merged = remote ? mergeData(local, remote) : local;
    const programChanged =
      JSON.stringify([local.steps, local.profiles, local.activeProfileId]) !==
      JSON.stringify([merged.steps, merged.profiles, merged.activeProfileId]);
    if (remote) writeAll(merged);
    await call({ action: 'push', code, data: toBackup(merged) });
    saveSyncState({ lastSync: Date.now(), error: null });
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(DATA_EVENT));
    return { ok: true, added: merged.history.length - local.history.length, total: merged.history.length, programChanged };
  } catch (error) {
    // An unknown failure is shown as it is, never dressed up as a network cut
    const message = ERRORS[error.message] || `La synchro a échoué (${error.message || 'erreur inconnue'}). Tes données restent sur ce téléphone.`;
    saveSyncState({ error: message });
    return { ok: false, error: message };
  }
}

/** Fire-and-forget sync after a change (no code → nothing happens). */
export function syncSoon() {
  if (typeof window === 'undefined' || !getSyncState().code) return;
  setTimeout(() => {
    syncNow();
  }, 400);
}
