import { findEntry, GROUPS } from './catalogue';

/**
 * Progress maths. Everything here is pure: it takes the history (sessions
 * as stored, oldest first) and returns numbers, so it is fully testable.
 *
 * A session: { id, date: 'YYYY-MM-DD', exercices: [{ nom, unite: 'reps'|'s',
 *   series: [{ reps, kg } | { secondes, kg? }] }], libre?, duree_min }
 */

const valueKey = (ex) => (ex?.unite === 's' ? 'secondes' : 'reps');
const kgOf = (s) => (s?.kg === null || s?.kg === undefined ? 0 : s.kg);

export function seriesValues(ex) {
  const key = valueKey(ex);
  return (ex?.series || []).map((s) => s[key] ?? 0);
}

/** Sessions containing an exercise, oldest first: [{ session, ex }] */
export function occurrences(history, nom) {
  const out = [];
  for (const session of history || []) {
    const ex = (session.exercices || []).find((e) => e.nom === nom);
    if (ex && (ex.series || []).length > 0) out.push({ session, ex });
  }
  return out;
}

/**
 * Best series of one exercise entry: the heaviest, then the one with the
 * most reps (or the longest hold) at that load.
 */
export function bestSeries(ex) {
  const key = valueKey(ex);
  let best = null;
  for (const s of ex?.series || []) {
    const kg = kgOf(s);
    const value = s[key] ?? 0;
    if (!best || kg > best.kg || (kg === best.kg && value > best.value)) best = { kg, value };
  }
  return best;
}

/**
 * Record of every exercise: [{ nom, unite, kg, value, date, values }],
 * most recently beaten first. `values` are the series of the record
 * session done at the record load.
 */
export function records(history) {
  const byName = new Map();
  for (const session of history || []) {
    for (const ex of session.exercices || []) {
      const best = bestSeries(ex);
      if (!best) continue;
      const current = byName.get(ex.nom);
      if (!current || best.kg > current.kg || (best.kg === current.kg && best.value > current.value)) {
        const key = valueKey(ex);
        byName.set(ex.nom, {
          nom: ex.nom,
          unite: ex.unite === 's' ? 's' : 'reps',
          kg: best.kg,
          value: best.value,
          date: session.date,
          values: (ex.series || []).filter((s) => kgOf(s) === best.kg).map((s) => s[key] ?? 0),
        });
      }
    }
  }
  return [...byName.values()].sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * Change since the previous time an exercise was done. Only the series
 * done at a load present in both sessions are compared, so moving from
 * 12 kg to 14 kg never reads as "fewer reps".
 * → null (never done twice) | { delta, unite } | { delta: null, kgFrom, kgTo }
 */
export function changeSinceLast(history, nom) {
  const occ = occurrences(history, nom);
  if (occ.length < 2) return null;
  const cur = occ[occ.length - 1].ex;
  const prev = occ[occ.length - 2].ex;
  const key = valueKey(cur);
  const sumByKg = (ex) => {
    const sums = new Map();
    for (const s of ex.series || []) sums.set(kgOf(s), (sums.get(kgOf(s)) || 0) + (s[key] ?? 0));
    return sums;
  };
  const a = sumByKg(prev);
  const b = sumByKg(cur);
  const common = [...b.keys()].filter((kg) => a.has(kg));
  const unite = cur.unite === 's' ? 's' : 'reps';
  if (common.length === 0) {
    return { delta: null, unite, kgFrom: bestSeries(prev).kg, kgTo: bestSeries(cur).kg };
  }
  const delta = common.reduce((sum, kg) => sum + b.get(kg) - a.get(kg), 0);
  return { delta, unite };
}

/** Exercises of the latest sessions with their change, newest first. */
export function recentChanges(history, limit = 5) {
  const seen = new Set();
  const out = [];
  for (let i = (history || []).length - 1; i >= 0 && out.length < limit; i--) {
    for (const ex of history[i].exercices || []) {
      if (seen.has(ex.nom)) continue;
      seen.add(ex.nom);
      const change = changeSinceLast(history, ex.nom);
      if (!change) continue;
      out.push({ nom: ex.nom, date: history[i].date, values: seriesValues(ex), kg: bestSeries(ex)?.kg ?? 0, ...change });
      if (out.length >= limit) break;
    }
  }
  return out;
}

const TIMED_STEP = 5; // seconds added per series for a timed exercise

/**
 * Load to take once the top of the range is reached, or null when the
 * exercise has no load step (`palier`), no load, or is already at its
 * heaviest (`chargeMax`). Timed exercises never get a heavier load.
 */
function nextLoad(plan, kg) {
  const step = Number(plan?.palier) || 0;
  if (plan?.unite === 's' || step <= 0 || !kg || kg <= 0) return null;
  const next = Math.round((kg + step) * 100) / 100;
  const cap = plan?.chargeMax ?? null;
  return cap !== null && next > cap ? null : next;
}

/**
 * Target of the day (double progression).
 *   plan: { sets, unite, targets: [..program values..], kg, min, max, palier, chargeMax }
 *   last: the exercise entry of the last session, or null
 * Rule: bring every series to the best one of last time; once they are all
 * equal, one more rep (5 s for a timed exercise) on each. At the top of the
 * range (`max`), the load goes up by `palier` and the reps go back to the
 * bottom (`min`, else the program values); without a load step, or at the
 * heaviest load, the target stays at the top.
 * → { values, kg, source: 'programme' | 'egaliser' | 'plus' | 'charge' | 'max', last }
 */
export function dayTarget(plan, last) {
  const sets = Math.max(1, plan?.sets || 1);
  const programme = Array.from({ length: sets }, (_, i) => plan?.targets?.[i] ?? plan?.targets?.[0] ?? null);
  if (!last || (last.series || []).length === 0) {
    return { values: programme, kg: plan?.kg ?? null, source: 'programme', last: null };
  }
  const key = valueKey(last);
  // The load of the first series of last time drives the day
  const kg = last.series[0].kg ?? plan?.kg ?? null;
  const sameLoad = last.series.filter((s) => kgOf(s) === kgOf(last.series[0]));
  const done = sameLoad.map((s) => s[key] ?? 0);
  const lastValues = last.series.map((s) => s[key] ?? 0);
  const best = Math.max(...done);
  const full = done.length >= sets && done.slice(0, sets).every((v) => v === best);
  const max = plan?.max ?? null;
  // Every series at or above the top counts as the top reached (12 · 12 · 13 for 8–12)
  const atTop = max !== null && done.length >= sets && done.slice(0, sets).every((v) => v >= max);
  if (!full && !atTop) return { values: programme.map(() => (max !== null ? Math.min(best, max) : best)), kg, source: 'egaliser', last: lastValues };
  if (atTop) {
    const heavier = nextLoad(plan, kg);
    if (heavier !== null) {
      const bottom = plan?.min ?? null;
      return { values: programme.map((v) => bottom ?? v), kg: heavier, source: 'charge', last: lastValues, lastKg: kg };
    }
    const capped = plan?.chargeMax != null && kg != null && kg >= plan.chargeMax;
    return { values: programme.map(() => max), kg, source: 'max', last: lastValues, capped };
  }
  const next = best + (plan?.unite === 's' ? TIMED_STEP : 1);
  return { values: programme.map(() => (max !== null ? Math.min(next, max) : next)), kg, source: 'plus', last: lastValues };
}

// --- weeks ---

function parseDate(date) {
  const [y, m, d] = String(date).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function isoDate(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Monday of the week of a date, as 'YYYY-MM-DD'. */
export function weekStart(date) {
  const d = parseDate(date);
  const shift = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - shift);
  return isoDate(d);
}

export function sessionSets(session) {
  return (session?.exercices || []).reduce((n, ex) => n + (ex.series || []).length, 0);
}

/**
 * Sets per muscle group for the week starting on `monday`.
 * → { groups: [{ id, label, sets }], unclassified } (unclassified = sets of
 * exercises without a group, left out of the bars)
 */
export function weeklyVolume(history, catalogue, monday) {
  const counts = new Map(GROUPS.map((g) => [g.id, 0]));
  let unclassified = 0;
  for (const session of history || []) {
    if (weekStart(session.date) !== monday) continue;
    for (const ex of session.exercices || []) {
      const n = (ex.series || []).length;
      const groupe = findEntry(catalogue, ex.nom)?.groupe;
      if (groupe && counts.has(groupe)) counts.set(groupe, counts.get(groupe) + n);
      else unclassified += n;
    }
  }
  return { groups: GROUPS.map((g) => ({ ...g, sets: counts.get(g.id) })), unclassified };
}

/**
 * Sessions of one month ('YYYY-MM') grouped by week, newest first.
 * → { weeks: [{ start, sessions, sets }], count, minutes }
 */
export function monthSessions(history, month) {
  const inMonth = (history || []).filter((s) => String(s.date).startsWith(month));
  const sorted = [...inMonth].sort((a, b) => `${b.date} ${b.heure || ''}`.localeCompare(`${a.date} ${a.heure || ''}`));
  const weeks = [];
  for (const session of sorted) {
    const start = weekStart(session.date);
    let week = weeks.find((w) => w.start === start);
    if (!week) weeks.push((week = { start, sessions: [], sets: 0 }));
    week.sessions.push(session);
    week.sets += sessionSets(session);
  }
  return {
    weeks,
    count: sorted.length,
    minutes: sorted.reduce((n, s) => n + (Number(s.duree_min) || 0), 0),
  };
}

export function shiftMonth(month, delta) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return isoDate(d).slice(0, 7);
}

// --- body weight ---

/**
 * Trend of the body weight: mean of the last `span` weigh-ins at each point.
 * measures: [{ date, kg }] → sorted [{ date, kg, trend }]
 */
export function weightTrend(measures, span = 4) {
  const sorted = [...(measures || [])].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map((m, i) => {
    const window = sorted.slice(Math.max(0, i - span + 1), i + 1);
    const trend = window.reduce((sum, w) => sum + w.kg, 0) / window.length;
    return { ...m, trend: Math.round(trend * 100) / 100 };
  });
}

/**
 * Estimated duration of a program in minutes: the rests, plus ~75 s per set
 * (the set itself, changing the load, getting in place).
 */
export function estimateMinutes(executionSteps, secondsPerSet = 75) {
  let total = 0;
  for (const step of executionSteps || []) total += step.duration ? Number(step.duration) : secondsPerSet;
  return Math.round(total / 60);
}
