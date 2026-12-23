import { describe, it, expect } from 'vitest';
import { planMigration, renameInData, toBackup, fromBackup, mergeData, withMeasure, DATA_VERSION } from '../app/lib/data';
import { ensureEntry, findEntry, suggestExercises, normalizeName } from '../app/lib/catalogue';

const steps = [
  { id: 1, type: 'exercise', name: 'Tractions', repetition: 8, sets: 3 },
  { id: 2, type: 'exercise', name: 'Repos', duration: 60 },
  { id: 3, type: 'superset', name: 'Mollets et abdos', sets: 3, exercises: [{ id: 1, name: 'Mollets debout', repetition: 15 }, { id: 2, name: 'Crunch lesté', repetition: 12 }] },
];
const history = [
  { id: 'seance_1', date: '2026-11-29', exercices: [{ nom: 'DC haltères', unite: 'reps', series: [{ reps: 12, kg: 24 }] }] },
];

describe('catalogue', () => {
  it('matches a typed name whatever the case and accents', () => {
    expect(normalizeName('  Développé   Couché ')).toBe('developpe couche');
    const { catalogue, entry } = ensureEntry([], 'curl MARTEAU');
    expect(entry).toMatchObject({ groupe: 'biceps', charge: 'haltere', aClasser: false, nom: 'curl MARTEAU' });
    expect(ensureEntry(catalogue, 'Curl marteau').catalogue).toHaveLength(1);
  });

  it('creates an unknown exercise on the fly, to be classified', () => {
    const { entry } = ensureEntry([], 'Machine du coach');
    expect(entry).toMatchObject({ groupe: null, aClasser: true });
  });

  it('suggests the user exercises first, then the shipped list', () => {
    const { catalogue } = ensureEntry([], 'Curl du coach');
    const out = suggestExercises('curl', catalogue);
    expect(out[0]).toBe('Curl du coach');
    expect(out).toContain('Curl marteau');
    expect(suggestExercises('', catalogue)).toEqual(['Curl du coach']);
  });
});

describe('migration', () => {
  it('builds the catalogue from the program, the saved programs and the history', () => {
    const plan = planMigration({ steps, profiles: [{ id: 'p', steps: [{ id: 1, name: 'Goblet squat' }] }], history });
    const names = plan.catalogue.map((e) => e.nom);
    expect(names).toEqual(['Tractions', 'Mollets debout', 'Crunch lesté', 'Goblet squat', 'DC haltères']);
    expect(findEntry(plan.catalogue, 'DC haltères').aClasser).toBe(true);
    expect(findEntry(plan.catalogue, 'tractions').groupe).toBe('dos');
    expect(plan.version).toBe(DATA_VERSION);
  });

  it('is stable when run twice', () => {
    const first = planMigration({ steps, history });
    const second = planMigration({ steps, history, catalogue: first.catalogue });
    expect(second.catalogue).toEqual(first.catalogue);
  });
});

describe('rename', () => {
  it('renames in the catalogue, the programs and the sessions', () => {
    const data = { ...planMigration({ steps, history }), steps, profiles: [{ id: 'p', steps }], history };
    const next = renameInData(data, 'DC haltères', 'Développé couché haltères');
    expect(next.history[0].exercices[0].nom).toBe('Développé couché haltères');
    const sup = renameInData(data, 'crunch lesté', 'Crunch avec poids');
    expect(sup.steps[2].exercises[1].name).toBe('Crunch avec poids');
    expect(sup.profiles[0].steps[2].exercises[1].name).toBe('Crunch avec poids');
  });

  it('refuses a name already used by another exercise', () => {
    const data = { ...planMigration({ steps, history }), steps, history };
    expect(renameInData(data, 'DC haltères', 'Tractions')).toBeNull();
  });
});

describe('backup', () => {
  const local = { steps, cycles: 1, profiles: [{ id: 'p1', name: 'Haut', steps }], activeProfileId: 'p1', history, catalogue: planMigration({ steps, history }).catalogue, measures: [{ date: '2026-12-20', kg: 81.05 }], settings: { maxMinutes: 45 } };

  it('round-trips through the backup file with names in clear text', () => {
    const file = JSON.parse(JSON.stringify(toBackup(local, new Date('2026-12-23T10:00:00Z'))));
    expect(file.version).toBe(2);
    expect(file.seances[0].exercices[0].nom).toBe('DC haltères');
    const back = fromBackup(file);
    expect(back.history).toEqual(history);
    expect(back.measures).toEqual(local.measures);
    expect(back.steps).toEqual(steps);
  });

  it('reads the export of the previous version', () => {
    const back = fromBackup({ version: 1, exporte_le: 'x', seances: history });
    expect(back.history).toHaveLength(1);
    expect(back.measures).toEqual([]);
    expect(back.steps).toBeNull();
    expect(fromBackup({ foo: 1 })).toBeNull();
  });

  it('merges two devices without doubling or losing sessions', () => {
    const other = {
      history: [
        { ...history[0], modifie_le: 9999999999999, exercices: [{ nom: 'DC haltères', unite: 'reps', series: [{ reps: 13, kg: 24 }] }] },
        { id: 'seance_2', date: '2026-12-14', exercices: [{ nom: 'Tractions', unite: 'reps', series: [{ reps: 8, kg: 0 }] }] },
      ],
      measures: [{ date: '2026-12-13', kg: 80.6 }, { date: '2026-12-20', kg: 81.1 }],
      catalogue: [{ id: 'x', nom: 'dc haltères', groupe: 'pectoraux', charge: 'haltere', aClasser: false }],
      profiles: [{ id: 'p2', name: 'Jambes', steps: [] }],
      steps: [{ id: 9, name: 'Autre' }],
    };
    const merged = mergeData(local, other);
    expect(merged.history.map((s) => s.id)).toEqual(['seance_1', 'seance_2']);
    expect(merged.history[0].exercices[0].series[0].reps).toBe(13);
    expect(merged.measures).toEqual([{ date: '2026-12-13', kg: 80.6 }, { date: '2026-12-20', kg: 81.1 }]);
    expect(findEntry(merged.catalogue, 'DC haltères')).toMatchObject({ groupe: 'pectoraux', aClasser: false });
    expect(merged.profiles.map((p) => p.id).sort()).toEqual(['p1', 'p2']);
    expect(merged.steps).toEqual(steps);
  });

  it('keeps a deleted session deleted', () => {
    const merged = mergeData({ ...local, deleted: ['seance_1'], history: [] }, { history });
    expect(merged.history).toEqual([]);
  });

  it('takes the incoming program on an empty device', () => {
    const merged = mergeData({ steps: [], history: [] }, { ...local });
    expect(merged.steps).toEqual(steps);
    expect(merged.activeProfileId).toBe('p1');
  });
});

describe('measures', () => {
  it('keeps one weigh-in per day, sorted', () => {
    let m = withMeasure([], '2026-12-20', '81,05');
    m = withMeasure(m, '2026-12-13', 80.6);
    m = withMeasure(m, '2026-12-20', 81.2);
    expect(m).toEqual([{ date: '2026-12-13', kg: 80.6 }, { date: '2026-12-20', kg: 81.2 }]);
    expect(withMeasure(m, '2026-12-21', 'abc')).toEqual(m);
  });
});
