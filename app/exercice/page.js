'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useData, useQueryParam } from '../hooks';
import { occurrences, records, seriesValues, bestSeries } from '../lib/progress';
import { dayTargets } from '../lib/today';
import { findEntry, groupLabel } from '../lib/catalogue';
import { readAll } from '../lib/data';
import { fr, shortDate, valuesLabel, loadLabel } from '../lib/format';
import { Screen, LoadingScreen } from '../components';

const sum = (list) => list.reduce((a, b) => a + (Number(b) || 0), 0);

export default function ExercicePage() {
  const { data } = useData();
  const nom = useQueryParam('nom');

  const view = useMemo(() => {
    if (!data || !nom) return null;
    const occ = occurrences(data.history, nom);
    const record = records(data.history).find((r) => r.nom === nom) || null;
    // Next target: only when the exercise is in a program of this phone
    const all = readAll();
    const programs = [all.steps, ...(all.profiles || []).map((p) => p.steps)];
    let target = null;
    for (const steps of programs) {
      target = dayTargets(steps, data.history).find((t) => t.nom === nom) || null;
      if (target) break;
    }
    return { occ, record, target, entry: findEntry(data.catalogue, nom) };
  }, [data, nom]);

  if (!data || nom === undefined) return <LoadingScreen />;
  if (!nom || !view) {
    return (
      <Screen back={{ href: '/progres', label: 'Progrès' }} title="Exercice">
        <p className="text-sm text-muted">Exercice introuvable.</p>
      </Screen>
    );
  }

  const { occ, record, target, entry } = view;
  const unite = occ.length ? (occ[occ.length - 1].ex.unite === 's' ? 's' : 'reps') : 'reps';
  const bars = occ.slice(-10).map(({ session, ex }) => ({ date: session.date, total: sum(seriesValues(ex)), kg: bestSeries(ex)?.kg ?? 0 }));
  const top = Math.max(1, ...bars.map((b) => b.total));

  return (
    <Screen
      back={{ href: '/progres', label: 'Progrès' }}
      eyebrow={entry?.groupe ? groupLabel(entry.groupe) : 'À classer'}
      title={nom}
    >
      {!entry?.groupe && (
        <Link href="/catalogue" className="card p-3.5 text-[12px] text-rest">
          Cet exercice n’a pas de groupe musculaire : il ne compte pas dans les séries par muscle. Le classer →
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="card p-3.5 flex flex-col gap-1.5">
          <p className="eyebrow">Record</p>
          {record ? (
            <>
              <p className="digits text-2xl text-ink">
                {record.unite === 's' ? `${record.value} s` : `${record.value} reps`}
              </p>
              <p className="text-[11px] text-muted">
                {loadLabel(record.kg)} · {shortDate(record.date)}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted">–</p>
          )}
        </div>
        <div className="card p-3.5 flex flex-col gap-1.5">
          <p className="eyebrow">Prochaine cible</p>
          {target ? (
            <>
              <p className="digits text-2xl text-work">{valuesLabel(target.values, target.unite)}</p>
              <p className="text-[11px] text-muted">
                {loadLabel(target.kg, 'sans charge')}
                {target.source === 'max' ? (target.capped ? ' · charge max atteinte' : ' · monte la charge') : ''}
                {target.source === 'charge' ? ' · charge montée' : ''}
              </p>
            </>
          ) : (
            <p className="text-[12px] text-muted">Hors programme : pas de cible.</p>
          )}
        </div>
      </div>

      {bars.length > 0 && (
        <section className="card p-3.5 flex flex-col gap-3">
          <p className="eyebrow">{unite === 's' ? 'Secondes par séance' : 'Répétitions par séance'}</p>
          <div className="flex items-end gap-1.5 h-28" role="img" aria-label={`Total par séance sur les ${bars.length} dernières séances`}>
            {bars.map((b, i) => (
              <div key={`${b.date}-${i}`} className="flex-1 flex flex-col items-center justify-end gap-1 h-full min-w-0">
                <span className="digits text-[10px] text-ink">{b.total}</span>
                <span className={`w-full rounded-sm ${i === bars.length - 1 ? 'bg-work' : 'bg-muted/60'}`} style={{ height: `${Math.max(4, (b.total / top) * 72)}px` }} />
              </div>
            ))}
          </div>
          <div className="flex gap-1.5">
            {bars.map((b, i) => (
              <span key={`${b.date}-${i}`} className="flex-1 text-center text-[9px] text-muted min-w-0 truncate">
                {b.kg ? fr(b.kg) : '–'}
              </span>
            ))}
          </div>
          <p className="text-[11px] text-muted">Sous chaque barre : la charge la plus lourde de la séance, en kg.</p>
        </section>
      )}

      <section className="card">
        <p className="eyebrow px-3.5 pt-3.5 pb-2">Toutes les fois</p>
        {occ.length === 0 && <p className="px-3.5 pb-3.5 text-sm text-muted">Jamais enregistré.</p>}
        {[...occ].reverse().map(({ session, ex }) => (
          <Link key={session.id} href={`/seances/detail?id=${session.id}`} className="flex items-baseline gap-3 px-3.5 py-3 border-t border-line min-h-[44px]">
            <span className="text-[12px] text-muted w-12 shrink-0">{shortDate(session.date)}</span>
            <span className="digits text-[13px] text-ink flex-1 min-w-0 truncate">{valuesLabel(seriesValues(ex), ex.unite)}</span>
            <span className="digits text-[12px] text-muted shrink-0">
              {[...new Set((ex.series || []).map((s) => s.kg ?? 0))].map((kg) => (kg ? fr(kg) : '0')).join(' / ')} kg
            </span>
          </Link>
        ))}
      </section>
    </Screen>
  );
}
