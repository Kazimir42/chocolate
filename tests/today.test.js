import { describe, it, expect } from 'vitest';
import { dayTargets, applyTargets, formFromLog, logKey, plannedSet, currentSet } from '../app/lib/today';
import { flattenSteps } from '../app/lib/flattenSteps';

const steps = [
  { id: 1, type: 'exercise', name: 'Tractions', repetition: 6, sets: 3, restBetweenSets: 120, max: 10 },
  { id: 2, type: 'exercise', name: 'Développé couché haltères', repetition: 10, weight: '22', sets: 3, max: 20 },
  { id: 3, type: 'superset', name: 'Fin', sets: 2, exercises: [{ id: 1, name: 'Mollets debout', repetition: 15 }, { id: 2, name: 'Gainage', duration: 30, max: 45 }] },
];
const history = [
  { id: 'a', date: '2026-12-14', exercices: [
    { nom: 'Tractions', unite: 'reps', series: [{ reps: 8, kg: 0 }, { reps: 8, kg: 0 }, { reps: 7, kg: 0 }] },
    { nom: 'Développé couché haltères', unite: 'reps', series: [{ reps: 12, kg: 24 }, { reps: 12, kg: 24 }, { reps: 12, kg: 24 }] },
    { nom: 'Gainage', unite: 's', series: [{ secondes: 35 }, { secondes: 35 }] },
  ] },
];

describe('targets of the day', () => {
  it('computes one target per exercise of the program', () => {
    const t = Object.fromEntries(dayTargets(steps, history).map((x) => [x.nom, x]));
    expect(t['Tractions']).toMatchObject({ values: [8, 8, 8], source: 'egaliser', lastDate: '2026-12-14' });
    expect(t['Développé couché haltères']).toMatchObject({ values: [13, 13, 13], kg: 24, source: 'plus' });
    expect(t['Mollets debout']).toMatchObject({ values: [15, 15], source: 'programme', superset: 'Fin' });
    expect(t['Gainage']).toMatchObject({ unite: 's', values: [40, 40] });
  });

  it('applies them to the program without touching it', () => {
    const day = applyTargets(steps, history);
    expect(day[0].repetition).toBe(8);
    expect(day[1]).toMatchObject({ repetition: 13, weight: '24' });
    expect(day[2].exercises[1].duration).toBe(40);
    expect(steps[1]).toMatchObject({ repetition: 10, weight: '22' });
    const flat = flattenSteps(day);
    expect(plannedSet(flat.find((s) => s.name === 'Développé couché haltères'))).toEqual({ unite: 'reps', value: 13, kg: 24 });
  });

  it('keeps the program when there is no history', () => {
    expect(applyTargets(steps, [])[1]).toMatchObject({ repetition: 10, weight: '22', repsBySet: null });
  });
});

describe('workout log', () => {
  it('prefills the form with what was logged, else the target', () => {
    const day = applyTargets(steps, history);
    const flat = flattenSteps(day);
    const dc = flat.filter((s) => s.name === 'Développé couché haltères');
    const log = { [logKey(1, dc[2])]: { value: 11, kg: 22 } };
    const form = formFromLog(day, 1, log);
    const row = form.find((r) => r.nom === 'Développé couché haltères');
    expect(row.valeurs).toEqual(['13', '13', '11']);
    expect(row.kgs).toEqual(['24', '24', '22']);
    const gainage = form.find((r) => r.nom === 'Gainage');
    expect(gainage).toMatchObject({ unite: 's', valeurs: ['40', '40'], kgs: ['', ''] });
    expect(logKey(1, flat.find((s) => s.name === 'Gainage'))).toBe('1|2|1|0');
  });

  it('carries a corrected load to the following sets of the exercise', () => {
    const day = applyTargets(steps, history);
    const dc = flattenSteps(day).filter((s) => s.name === 'Développé couché haltères');
    const log = { [logKey(1, dc[0])]: { value: 13, kg: 22 } };
    expect(currentSet(log, 1, dc[1])).toEqual({ unite: 'reps', value: 13, kg: 22 });
    expect(currentSet({}, 1, dc[1]).kg).toBe(24);
    expect(formFromLog(day, 1, log).find((r) => r.nom === 'Développé couché haltères').kgs).toEqual(['22', '22', '22']);
  });
});
