import { STEP_TYPES } from './constants';
import { isRestStep, migrateSteps, repsForSet } from './flattenSteps';
import { parseWeight } from './history';
import { dayTarget, occurrences } from './progress';

/**
 * Today's workout: the program with the targets of the day applied, and
 * what was really done set by set (the "log") while the timer runs.
 */

const isTimed = (source) => Boolean(source?.duration) && !source?.repetition;

function planOf(source, sets) {
  const timed = isTimed(source);
  return {
    sets,
    unite: timed ? 's' : 'reps',
    targets: Array.from({ length: sets }, (_, i) => (timed ? source.duration : repsForSet(source, i))),
    kg: parseWeight(source.weight),
    min: source.min ? Number(source.min) : null,
    max: source.max ? Number(source.max) : null,
    palier: parseWeight(source.palier),
    chargeMax: parseWeight(source.chargeMax),
  };
}

function targetFor(source, sets, history) {
  const nom = (source.name || '').trim();
  const occ = occurrences(history, nom);
  const last = occ.length ? occ[occ.length - 1] : null;
  const plan = planOf(source, sets);
  // A session logged in another unit (reps vs seconds) is not comparable
  const comparable = last && (last.ex.unite === 's') === (plan.unite === 's') ? last.ex : null;
  return { nom, unite: plan.unite, max: plan.max, lastDate: comparable ? last.session.date : null, ...dayTarget(plan, comparable) };
}

/** Targets of the day for every exercise of the program, in order. */
export function dayTargets(steps, history) {
  const out = [];
  for (const step of migrateSteps(steps || [])) {
    const sets = Math.max(1, step.sets || 1);
    if (step.type === STEP_TYPES.SUPERSET) {
      for (const ex of step.exercises || []) {
        if ((ex.name || '').trim()) out.push({ ...targetFor(ex, sets, history), superset: step.name || 'Superset' });
      }
    } else if (!isRestStep(step) && (step.name || '').trim()) {
      out.push(targetFor(step, sets, history));
    }
  }
  return out;
}

const weightText = (kg, fallback) => (kg === null || kg === undefined ? fallback ?? null : String(kg).replace('.', ','));

function withTarget(source, sets, history) {
  const target = targetFor(source, sets, history);
  const weight = weightText(target.kg, source.weight);
  if (target.unite === 's') return { ...source, duration: target.values[0] ?? source.duration, weight };
  const values = target.values.map((v, i) => v ?? repsForSet(source, i));
  const same = values.every((v) => v === values[0]);
  return { ...source, repetition: values[0] ?? source.repetition, repsBySet: same ? null : values, weight };
}

/** The program as it should be done today. Pure: the saved program is untouched. */
export function applyTargets(steps, history) {
  return migrateSteps(steps || []).map((step) => {
    const sets = Math.max(1, step.sets || 1);
    if (step.type === STEP_TYPES.SUPERSET) {
      return { ...step, exercises: (step.exercises || []).map((ex) => ((ex.name || '').trim() ? withTarget(ex, sets, history) : ex)) };
    }
    if (isRestStep(step) || !(step.name || '').trim()) return step;
    return withTarget(step, sets, history);
  });
}

/** Key of one set of the running workout in the log. */
export function logKey(cycle, flatStep) {
  if (!flatStep) return null;
  const ex = flatStep._superset?.exerciseIndex ?? 0;
  const set = flatStep._superset?.setIndex ?? flatStep._set?.setIndex ?? 0;
  return `${cycle}|${flatStep._stepIndex ?? 0}|${ex}|${set}`;
}

/**
 * Load of a set: the one noted on it, else the one noted on an earlier set
 * of the same exercise today (picked heavier dumbbells at set 1 → sets 2
 * and 3 follow), else the planned one.
 */
export function carriedKg(log, cycle, stepIndex, exIndex, setIndex, plannedKg) {
  for (let s = setIndex; s >= 0; s--) {
    const kg = log?.[`${cycle}|${stepIndex}|${exIndex}|${s}`]?.kg;
    if (kg !== undefined && kg !== null) return kg;
  }
  return plannedKg;
}

/** What to show for a flattened step: planned value, load carried from the log. */
export function currentSet(log, cycle, flatStep) {
  const planned = plannedSet(flatStep);
  const ex = flatStep._superset?.exerciseIndex ?? 0;
  const set = flatStep._superset?.setIndex ?? flatStep._set?.setIndex ?? 0;
  const own = log?.[logKey(cycle, flatStep)];
  return {
    unite: planned.unite,
    value: own?.value ?? planned.value,
    kg: carriedKg(log, cycle, flatStep._stepIndex ?? 0, ex, set, planned.kg),
  };
}

/** Planned value and load of a flattened step. */
export function plannedSet(flatStep) {
  const timed = isTimed(flatStep);
  return {
    unite: timed ? 's' : 'reps',
    value: timed ? Number(flatStep.duration) : flatStep.repetition ?? null,
    kg: parseWeight(flatStep.weight),
  };
}

/**
 * Rows of the end-of-workout form: what was logged during the workout,
 * else the target of the day. One load per set.
 */
export function formFromLog(daySteps, cyclesNumber, log = {}) {
  const byName = new Map();
  const add = (source, cycle, stepIndex, exIndex, sets) => {
    const nom = (source.name || '').trim();
    if (!nom || isRestStep(source)) return;
    const timed = isTimed(source);
    if (!byName.has(nom)) byName.set(nom, { nom, unite: timed ? 's' : 'reps', valeurs: [], kgs: [], cibles: [], source: { type: 'cible' } });
    const row = byName.get(nom);
    const kg = parseWeight(source.weight);
    for (let s = 0; s < sets; s++) {
      const planned = timed ? source.duration : repsForSet(source, s);
      const done = log[`${cycle}|${stepIndex}|${exIndex}|${s}`];
      row.cibles.push(planned ?? null);
      row.valeurs.push(String(done?.value ?? planned ?? ''));
      const load = carriedKg(log, cycle, stepIndex, exIndex, s, kg);
      row.kgs.push(load === null || load === undefined ? '' : String(load));
    }
  };
  const cycles = Math.max(1, cyclesNumber || 1);
  for (let c = 1; c <= cycles; c++) {
    migrateSteps(daySteps || []).forEach((step, stepIndex) => {
      const sets = Math.max(1, step.sets || 1);
      if (step.type === STEP_TYPES.SUPERSET) (step.exercises || []).forEach((ex, i) => add(ex, c, stepIndex, i, sets));
      else add(step, c, stepIndex, 0, sets);
    });
  }
  return [...byName.values()];
}
