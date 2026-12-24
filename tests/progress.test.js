import { describe, it, expect } from 'vitest';
import { bestSeries, records, changeSinceLast, dayTarget, weekStart, weeklyVolume, monthSessions, weightTrend, shiftMonth } from '../app/lib/progress';
import { completeCatalogue } from '../app/lib/catalogue';

const reps = (values, kg) => values.map((r) => ({ reps: r, kg }));
const session = (id, date, exercices, extra = {}) => ({ id, date, exercices, ...extra });
const ex = (nom, series, unite = 'reps') => ({ nom, unite, series });

// Rémi's real numbers (maquettes): DC 3 × 12 à 24 kg, tractions 8 · 8 · 7, coach du 16/12
const history = [
  session('s1', '2026-11-22', [ex('Développé couché haltères', reps([11, 11, 10], 24))]),
  session('s2', '2026-11-29', [
    ex('Développé couché haltères', reps([12, 12, 12], 24)),
    ex('Rowing haltère', reps([13, 13, 13], 24)),
  ]),
  session('s3', '2026-12-14', [ex('Tractions', reps([8, 8, 7], 0))]),
  session('s4', '2026-12-16', [
    ex('Développé incliné guidé', reps([12, 12, 12], 60)),
    ex('Tirage vertical', reps([15, 15, 15], 45)),
    ex('Élévations latérales', reps([12, 12, 12], 8)),
    ex('Curl marteau', reps([12, 12, 12], 12)),
  ], { libre: true }),
  session('s5', '2026-12-19', [ex('Développé incliné guidé', reps([12, 12, 12], 65))], { libre: true }),
];

describe('records', () => {
  it('keeps the heaviest series, then the most reps', () => {
    expect(bestSeries(ex('x', [{ reps: 12, kg: 12 }, { reps: 10, kg: 14 }]))).toEqual({ kg: 14, value: 10 });
    expect(bestSeries(ex('x', reps([8, 9, 7], 20)))).toEqual({ kg: 20, value: 9 });
  });

  it('finds the records of the mockups', () => {
    const byName = Object.fromEntries(records(history).map((r) => [r.nom, r]));
    expect(byName['Développé incliné guidé']).toMatchObject({ kg: 65, value: 12, date: '2026-12-19' });
    expect(byName['Tractions']).toMatchObject({ kg: 0, value: 8, date: '2026-12-14', values: [8, 8, 7] });
    expect(byName['Développé couché haltères']).toMatchObject({ kg: 24, value: 12, date: '2026-11-29' });
  });

  it('handles timed exercises', () => {
    const r = records([session('a', '2026-12-18', [ex('Gainage', [{ secondes: 30 }, { secondes: 40 }], 's')])]);
    expect(r[0]).toMatchObject({ unite: 's', value: 40 });
  });
});

describe('changeSinceLast', () => {
  it('counts reps at the same load', () => {
    expect(changeSinceLast(history, 'Développé couché haltères')).toEqual({ delta: 4, unite: 'reps' });
  });

  it('is null the first time', () => {
    expect(changeSinceLast(history, 'Tractions')).toBeNull();
  });

  it('does not read a heavier load as fewer reps', () => {
    expect(changeSinceLast(history, 'Développé incliné guidé')).toEqual({ delta: null, unite: 'reps', kgFrom: 60, kgTo: 65 });
  });

  it('compares only the series done at a shared load', () => {
    const h = [
      session('a', '2026-12-01', [ex('Curl marteau', reps([12, 12, 12], 12))]),
      session('b', '2026-12-08', [ex('Curl marteau', [{ reps: 12, kg: 12 }, { reps: 12, kg: 12 }, { reps: 10, kg: 14 }])]),
    ];
    expect(changeSinceLast(h, 'Curl marteau')).toEqual({ delta: -12, unite: 'reps' });
  });
});

describe('dayTarget', () => {
  const plan = { sets: 3, unite: 'reps', targets: [10, 10, 10], kg: 24, max: 20 };

  it('uses the program when the exercise was never done', () => {
    expect(dayTarget(plan, null)).toMatchObject({ values: [10, 10, 10], kg: 24, source: 'programme' });
  });

  it('first brings every series to the best one (8 · 8 · 7 → 8 · 8 · 8)', () => {
    expect(dayTarget({ ...plan, kg: 0 }, ex('Tractions', reps([8, 8, 7], 0)))).toMatchObject({ values: [8, 8, 8], source: 'egaliser' });
  });

  it('then adds one rep to each (3 × 12 → 3 × 13)', () => {
    expect(dayTarget(plan, ex('DC', reps([12, 12, 12], 24)))).toMatchObject({ values: [13, 13, 13], kg: 24, source: 'plus' });
  });

  it('stops at the top of the range and asks for more load', () => {
    expect(dayTarget(plan, ex('DC', reps([20, 20, 20], 24)))).toMatchObject({ values: [20, 20, 20], source: 'max' });
  });

  it('raises the load and goes back to the bottom of the range', () => {
    const range = { ...plan, kg: 20, min: 8, max: 12, palier: 2 };
    expect(dayTarget(range, ex('DC', reps([12, 12, 12], 20)))).toMatchObject({ values: [8, 8, 8], kg: 22, source: 'charge', lastKg: 20 });
    expect(dayTarget(range, ex('DC', reps([8, 8, 8], 22)))).toMatchObject({ values: [9, 9, 9], kg: 22, source: 'plus' });
  });

  it('counts uneven series above the top as the top reached', () => {
    const range = { ...plan, kg: 24, min: 8, max: 12, palier: 2 };
    expect(dayTarget(range, ex('DC', reps([12, 12, 13], 24)))).toMatchObject({ values: [8, 8, 8], kg: 26, source: 'charge' });
    expect(dayTarget(range, ex('DC', reps([11, 12, 13], 24)))).toMatchObject({ values: [12, 12, 12], kg: 24, source: 'egaliser' });
  });

  it('falls back to the program reps when the bottom is not set', () => {
    const range = { ...plan, kg: 20, max: 12, palier: 2.5 };
    expect(dayTarget(range, ex('DC', reps([12, 12, 12], 20)))).toMatchObject({ values: [10, 10, 10], kg: 22.5, source: 'charge' });
  });

  it('keeps adding reps at the heaviest load available', () => {
    const range = { ...plan, min: 8, max: 20, palier: 2, chargeMax: 24 };
    expect(dayTarget(range, ex('DC', reps([20, 20, 20], 24)))).toMatchObject({ values: [20, 20, 20], kg: 24, source: 'max' });
    expect(dayTarget(range, ex('DC', reps([20, 20, 20], 22)))).toMatchObject({ values: [8, 8, 8], kg: 24, source: 'charge' });
  });

  it('never raises the load of a bodyweight or timed exercise', () => {
    expect(dayTarget({ ...plan, kg: 0, max: 10, palier: 2 }, ex('Tractions', reps([10, 10, 10], 0))).source).toBe('max');
    const timed = { sets: 2, unite: 's', targets: [30, 30], kg: 5, max: 45, palier: 2 };
    expect(dayTarget(timed, ex('Gainage', [{ secondes: 45, kg: 5 }, { secondes: 45, kg: 5 }], 's')).source).toBe('max');
  });

  it('adds 5 seconds to a timed exercise', () => {
    const timed = { sets: 2, unite: 's', targets: [30, 30], kg: null, max: 45 };
    expect(dayTarget(timed, ex('Gainage', [{ secondes: 35 }, { secondes: 35 }], 's')).values).toEqual([40, 40]);
  });

  it('starts from the load of the first series of last time', () => {
    const last = ex('Curl', [{ reps: 12, kg: 12 }, { reps: 12, kg: 12 }, { reps: 10, kg: 14 }]);
    expect(dayTarget(plan, last)).toMatchObject({ kg: 12, values: [12, 12, 12], source: 'egaliser' });
  });

  it('equalises when fewer series were done than planned', () => {
    expect(dayTarget(plan, ex('DC', reps([12, 12], 24)))).toMatchObject({ values: [12, 12, 12], source: 'egaliser' });
  });
});

describe('weeks', () => {
  it('starts weeks on Monday', () => {
    expect(weekStart('2026-12-16')).toBe('2026-12-14');
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
    expect(weekStart('2026-12-20')).toBe('2026-12-14');
    expect(weekStart('2026-12-21')).toBe('2026-12-21');
  });

  it('counts sets per muscle group and leaves unclassified exercises out', () => {
    const catalogue = completeCatalogue([], ['Tractions', 'Développé incliné guidé', 'Tirage vertical', 'Élévations latérales', 'Curl marteau']);
    const h = [...history, session('s6', '2026-12-18', [ex('Machine inconnue', reps([10, 10], 30))])];
    const volume = weeklyVolume(h, completeCatalogue(catalogue, ['Machine inconnue']), '2026-12-14');
    const by = Object.fromEntries(volume.groups.map((g) => [g.id, g.sets]));
    expect(by).toMatchObject({ dos: 6, pectoraux: 6, epaules: 3, biceps: 3, triceps: 0 });
    expect(volume.unclassified).toBe(2);
    expect(volume.groups).toHaveLength(10);
  });

  it('groups a month by week, newest first', () => {
    const month = monthSessions(history, '2026-12');
    expect(month.count).toBe(3);
    expect(month.weeks).toHaveLength(1);
    expect(month.weeks[0]).toMatchObject({ start: '2026-12-14', sets: 18 });
    expect(month.weeks[0].sessions.map((s) => s.id)).toEqual(['s5', 's4', 's3']);
    expect(shiftMonth('2026-12', -1)).toBe('2026-11');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });
});

describe('weightTrend', () => {
  it('averages the last four weigh-ins', () => {
    const t = weightTrend([
      { date: '2026-11-22', kg: 82 },
      { date: '2026-12-06', kg: 82.7 },
      { date: '2026-12-13', kg: 80.6 },
      { date: '2026-12-20', kg: 81.05 },
    ]);
    expect(t[t.length - 1].trend).toBe(81.59);
    expect(t[0].trend).toBe(82);
  });
});
