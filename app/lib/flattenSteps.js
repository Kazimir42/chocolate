import { STEP_TYPES } from './constants';

/**
 * Detect if a step is a rest (auto-generated or named "Repos" by the user)
 */
export function isRestStep(step) {
  return Boolean(step?.isRest || /^repos/i.test(step?.name || ''));
}

/**
 * Migrate legacy steps to the current shape:
 * - add type: 'exercise' when missing
 * - add sets / rest fields when missing
 */
export function migrateSteps(steps) {
  return steps.map((step) => {
    if (step.type === STEP_TYPES.SUPERSET) {
      return {
        sets: 1,
        restBetweenExercises: null,
        restBetweenSets: null,
        ...step,
      };
    }
    return {
      type: STEP_TYPES.EXERCISE,
      sets: 1,
      restBetweenSets: null,
      ...step,
    };
  });
}

/**
 * Target reps of one series: the per-series value when the exercise is
 * detailed by series (repsBySet), else the common repetition.
 */
export function repsForSet(step, setIndex) {
  const own = Array.isArray(step?.repsBySet) ? step.repsBySet[setIndex] : null;
  return own ?? step?.repetition ?? null;
}

/**
 * Resize the per-series reps to a new number of series: extra series take
 * the last value, removed ones are dropped. null stays null.
 */
export function resizeRepsBySet(repsBySet, sets, fallback) {
  if (!Array.isArray(repsBySet)) return null;
  const count = Math.max(1, sets || 1);
  const result = repsBySet.slice(0, count);
  while (result.length < count) result.push(result[result.length - 1] ?? fallback ?? null);
  return result;
}

function makeRest(id, duration, meta = {}) {
  return {
    type: STEP_TYPES.EXERCISE,
    id,
    name: 'Repos',
    duration,
    repetition: null,
    isRest: true,
    in_progress: false,
    ...meta,
  };
}

/**
 * Flatten steps for workout execution.
 * - Exercise steps with sets > 1 are repeated, with rests injected between sets
 * - Superset steps are expanded set by set, with rests injected between
 *   exercises and between sets
 *
 * Flattened sub-steps carry metadata for display:
 *   _superset: { parentId, parentName, exerciseIndex, exerciseCount, setIndex, setCount }
 *   _set: { setIndex, setCount, parentName } (simple exercise repeated in sets)
 *   _stepIndex: index of the step it comes from in the program
 */
export function flattenSteps(steps) {
  const result = [];

  steps.forEach((step, stepIndex) => {
    const start = result.length;
    if (step.type === STEP_TYPES.SUPERSET) {
      const exercises = step.exercises || [];
      const count = exercises.length;
      const sets = Math.max(1, step.sets || 1);
      const restEx = step.restBetweenExercises || null;
      const restSets = step.restBetweenSets || null;

      for (let s = 0; s < sets; s++) {
        exercises.forEach((ex, i) => {
          result.push({
            ...ex,
            type: STEP_TYPES.EXERCISE,
            id: `${step.id}_s${s}_ex_${ex.id}`,
            in_progress: false,
            _superset: {
              parentId: step.id,
              parentName: step.name,
              exerciseIndex: i,
              exerciseCount: count,
              setIndex: s,
              setCount: sets,
            },
          });
          if (restEx && i < count - 1) {
            result.push(makeRest(`${step.id}_s${s}_rest_${ex.id}`, restEx, {
              _superset: {
                parentId: step.id,
                parentName: step.name,
                exerciseIndex: i,
                exerciseCount: count,
                setIndex: s,
                setCount: sets,
              },
            }));
          }
        });
        if (restSets && s < sets - 1) {
          result.push(makeRest(`${step.id}_s${s}_setrest`, restSets, {
            _superset: {
              parentId: step.id,
              parentName: step.name,
              exerciseIndex: count - 1,
              exerciseCount: count,
              setIndex: s,
              setCount: sets,
            },
          }));
        }
      }
    } else {
      const sets = Math.max(1, step.sets || 1);
      const restSets = step.restBetweenSets || null;

      // Timed exercises keep their duration; reps can differ per series
      const repsAt = (s) => (step.repetition ? repsForSet(step, s) : step.repetition);

      if (sets === 1) {
        result.push({ ...step, type: step.type || STEP_TYPES.EXERCISE, repetition: repsAt(0) });
      } else {
        for (let s = 0; s < sets; s++) {
          result.push({
            ...step,
            type: STEP_TYPES.EXERCISE,
            repetition: repsAt(s),
            id: `${step.id}_s${s}`,
            _set: { setIndex: s, setCount: sets, parentName: step.name },
          });
          if (restSets) {
            result.push(makeRest(`${step.id}_s${s}_rest`, restSets, {
              _set: { setIndex: s, setCount: sets, parentName: step.name },
            }));
          }
        }
      }
    }
    for (let i = start; i < result.length; i++) result[i]._stepIndex = stepIndex;
  });

  return result;
}
