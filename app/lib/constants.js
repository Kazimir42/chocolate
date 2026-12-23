/**
 * Application constants
 */

// LocalStorage keys
export const STORAGE_KEYS = {
  STEPS: 'steps',
  CYCLES_NUMBER: 'cycles_number',
  PROFILES: 'profiles',
  ACTIVE_PROFILE_ID: 'active_profile_id',
  SOUND_ENABLED: 'sound_enabled',
  SESSION: 'workout_session',
  HISTORY: 'workout_history',
  LAST_EXPORT: 'history_last_export',
  CATALOGUE: 'catalogue',
  MEASURES: 'measures',
  SETTINGS: 'settings',
  DATA_VERSION: 'data_version',
  SYNC: 'sync_state',
  DELETED: 'deleted_sessions',
  DELETED_PROFILES: 'deleted_profiles',
  LOG: 'workout_log',
};

// Timer constants
export const TIMER_TICK_MS = 250;

// Step types
export const STEP_TYPES = {
  EXERCISE: 'exercise',
  SUPERSET: 'superset',
};

// Default values
export const DEFAULT_STEP = {
  type: STEP_TYPES.EXERCISE,
  name: 'Exercice',
  duration: null,
  repetition: 8,
  weight: null,
  sets: 1,
  restBetweenSets: null,
  in_progress: false,
};

export const DEFAULT_SUPERSET_EXERCISE = {
  name: 'Exercice',
  duration: null,
  repetition: 8,
  weight: null,
};

export const DEFAULT_SUPERSET = {
  type: STEP_TYPES.SUPERSET,
  name: 'Superset',
  sets: 1,
  restBetweenExercises: null,
  restBetweenSets: null,
  exercises: [],
  in_progress: false,
};

export const DEFAULT_CYCLES_NUMBER = 1;
