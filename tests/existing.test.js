import { describe, it, expect } from 'vitest';
import { flattenSteps, repsForSet } from '../app/lib/flattenSteps';
import { buildExercisesFromSteps, buildSession } from '../app/lib/history';
import { planProgramUpdate } from '../app/lib/programUpdate';

// Safety net on the calculations that existed before the rework
const steps = [
  { id: 1, type: 'exercise', name: 'Tractions', repetition: 8, repsBySet: [8, 8, 7], sets: 3, restBetweenSets: 120 },
  { id: 2, type: 'superset', name: 'Fin', sets: 2, restBetweenSets: 60, exercises: [{ id: 1, name: 'Mollets debout', repetition: 15 }, { id: 2, name: 'Gainage', duration: 30 }] },
];

describe('existing calculations', () => {
  it('flattens sets, supersets and rests in order', () => {
    const flat = flattenSteps(steps);
    expect(flat.map((s) => s.name)).toEqual(['Tractions', 'Repos', 'Tractions', 'Repos', 'Tractions', 'Repos', 'Mollets debout', 'Gainage', 'Repos', 'Mollets debout', 'Gainage']);
    expect(flat[4].repetition).toBe(7);
    expect(repsForSet(steps[0], 2)).toBe(7);
  });

  it('lists the exercises of a program with their targets', () => {
    const list = buildExercisesFromSteps(steps, 1);
    expect(list.map((e) => [e.nom, e.unite, e.cibles])).toEqual([
      ['Tractions', 'reps', [8, 8, 7]],
      ['Mollets debout', 'reps', [15, 15]],
      ['Gainage', 's', [30, 30]],
    ]);
  });

  it('turns the recording form into a session', () => {
    const s = buildSession({ exercises: [{ nom: 'Tractions', unite: 'reps', kg: '', valeurs: ['8', '8', ''] }], profile: { id: 'p', name: 'Haut' }, durationMin: '41', note: ' ', now: new Date(2026, 11, 14, 18, 5) });
    expect(s).toMatchObject({ date: '2026-12-14', heure: '18:05', profil: 'Haut', duree_min: 41, note: null });
    expect(s.exercices[0].series).toEqual([{ reps: 8, kg: null }, { reps: 8, kg: null }]);
  });

  it('updates the program from what was done', () => {
    const session = { exercices: [{ nom: 'Tractions', unite: 'reps', series: [{ reps: 8, kg: 0 }, { reps: 8, kg: 0 }, { reps: 8, kg: 0 }] }] };
    const { steps: next, changes } = planProgramUpdate(steps, session);
    expect(next[0].repetition).toBe(8);
    expect(next[0].repsBySet).toBeNull();
    expect(changes).toHaveLength(1);
  });
});
