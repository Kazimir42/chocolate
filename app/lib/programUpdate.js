import { STEP_TYPES } from './constants';
import { isRestStep, migrateSteps, repsForSet } from './flattenSteps';
import { parseWeight } from './history';

/**
 * "Mettre à jour la séance": turn what was really done (a recorded session)
 * into the program's new targets — reps per series, durations and weights.
 *
 * Nothing is written here: planProgramUpdate returns the new steps and a
 * readable list of changes, so the user confirms before anything changes.
 * The number of series is never changed (a short session must not shrink
 * the program); only the targets of the series that exist are updated.
 */

function mostFrequent(values) {
  const counts = new Map();
  let best = values[0];
  let bestCount = 0;
  for (const v of values) {
    const c = (counts.get(v) || 0) + 1;
    counts.set(v, c);
    if (c > bestCount) {
      best = v;
      bestCount = c;
    }
  }
  return best;
}

function formatKg(kg) {
  return `${String(kg).replace('.', ',')} kg`;
}

function describe(values, unit, kg) {
  const suffix = unit === 's' ? ' s' : '';
  const allSame = values.every((v) => v === values[0]);
  const series = values.length === 1
    ? `${values[0]}${suffix}`
    : allSame
    ? `${values.length} × ${values[0]}${suffix}`
    : `${values.join(' · ')}${suffix}`;
  return kg !== null && kg !== undefined && kg !== 0 ? `${series} à ${formatKg(kg)}` : series;
}

function recordedWeight(series) {
  const kg = series.find((s) => s.kg !== null && s.kg !== undefined)?.kg;
  return kg === undefined ? undefined : kg;
}

/**
 * steps: the program (as stored); session: the record just saved.
 * Returns { steps, changes: [{ nom, avant, apres }] }.
 */
export function planProgramUpdate(steps, session) {
  const recorded = new Map((session?.exercices || []).map((e) => [e.nom, e]));
  const used = new Map(); // series already matched per exercise name
  const changes = [];

  // One exercise (simple step or superset item) done `sets` times
  const updateOne = (source, sets, allowPerSet) => {
    const nom = (source.name || '').trim();
    const rec = recorded.get(nom);
    if (!rec || isRestStep(source)) return source;

    const offset = used.get(nom) || 0;
    used.set(nom, offset + sets);
    const series = (rec.series || []).slice(offset, offset + sets);
    if (series.length === 0) return source;

    const isTimed = Boolean(source.duration) && !source.repetition;
    if (isTimed !== (rec.unite === 's')) return source; // unit changed since: leave it

    const oldKg = parseWeight(source.weight);
    const doneKg = recordedWeight(series);
    // 0 kg = bodyweight, same as no weight in the program
    const kgChanged = doneKg !== undefined && (oldKg ?? 0) !== (doneKg ?? 0);
    const nextWeight = kgChanged ? (doneKg ? String(doneKg).replace('.', ',') : null) : source.weight ?? null;

    let next = source;
    let before;
    let after;

    if (isTimed) {
      const oldValues = Array.from({ length: sets }, () => source.duration);
      const newDuration = mostFrequent(series.map((s) => s.secondes));
      const newValues = Array.from({ length: sets }, () => newDuration);
      if (newDuration === source.duration && !kgChanged) return source;
      next = { ...source, duration: newDuration, weight: nextWeight };
      before = describe(oldValues, 's', oldKg);
      after = describe(newValues, 's', kgChanged ? doneKg : oldKg);
    } else {
      const oldTargets = Array.from({ length: sets }, (_, i) => repsForSet(source, i));
      const newTargets = oldTargets.map((t, i) => series[i]?.reps ?? t);
      const allSame = newTargets.every((v) => v === newTargets[0]);
      let repetition;
      let repsBySet;
      if (allowPerSet) {
        repetition = allSame ? newTargets[0] : mostFrequent(newTargets);
        repsBySet = allSame ? null : newTargets;
      } else {
        // Supersets keep one target for all series
        repetition = mostFrequent(newTargets);
        repsBySet = null;
      }
      const finalTargets = repsBySet || newTargets.map(() => repetition);
      const repsChanged = finalTargets.some((v, i) => v !== oldTargets[i]);
      if (!repsChanged && !kgChanged) return source;
      next = { ...source, repetition, weight: nextWeight };
      if (allowPerSet) next.repsBySet = repsBySet;
      before = describe(oldTargets, 'reps', oldKg);
      after = describe(finalTargets, 'reps', kgChanged ? doneKg : oldKg);
    }

    changes.push({ nom, avant: before, apres: after });
    return next;
  };

  const nextSteps = migrateSteps(steps || []).map((step) => {
    const sets = Math.max(1, step.sets || 1);
    if (step.type === STEP_TYPES.SUPERSET) {
      const exercises = (step.exercises || []).map((ex) => updateOne(ex, sets, false));
      return exercises.some((ex, i) => ex !== step.exercises[i]) ? { ...step, exercises } : step;
    }
    return updateOne(step, sets, true);
  });

  return { steps: nextSteps, changes };
}
