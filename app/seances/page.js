'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useData } from '../hooks';
import { monthSessions, shiftMonth, sessionSets, weekStart } from '../lib/progress';
import { localDate } from '../lib/history';
import { dayLabel, monthLabel, minutesLabel, shortDate, plural } from '../lib/format';
import { Screen, LoadingScreen } from '../components';

export default function SeancesPage() {
  const { data } = useData();
  const today = localDate();
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);

  const view = useMemo(() => (data ? monthSessions(data.history, month) : null), [data, month]);
  if (!data) return <LoadingScreen />;

  const thisWeek = weekStart(today);
  const hasOlder = data.history.some((s) => String(s.date).slice(0, 7) < month);

  return (
    <Screen back={{ href: '/progres', label: 'Progrès' }} title="Séances passées">
      <div className="card flex items-center justify-between p-1.5">
        <button type="button" className="size-11 text-ink text-xl disabled:opacity-30" onClick={() => setMonth(shiftMonth(month, -1))} disabled={!hasOlder} aria-label="Mois précédent">
          ‹
        </button>
        <div className="flex flex-col items-center gap-0.5">
          <span className="text-[14px] text-ink">{monthLabel(month)}</span>
          <span className="text-[11px] text-muted">
            {plural(view.count, 'séance')}
            {view.minutes ? ` · ${minutesLabel(view.minutes)}` : ''}
          </span>
        </div>
        <button type="button" className="size-11 text-ink text-xl disabled:opacity-30" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= thisMonth} aria-label="Mois suivant">
          ›
        </button>
      </div>

      {view.count === 0 && <p className="text-sm text-muted px-1">Aucune séance enregistrée ce mois-ci.</p>}

      {view.weeks.map((week) => (
        <section key={week.start} className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between px-1">
            <p className="eyebrow">{week.start === thisWeek ? 'Cette semaine' : `Semaine du ${shortDate(week.start)}`}</p>
            <p className="text-[11px] text-muted">
              {plural(week.sessions.length, 'séance')} · {plural(week.sets, 'série')}
            </p>
          </div>
          <div className="card">
            {week.sessions.map((s, i) => (
              <Link key={s.id} href={`/seances/detail?id=${s.id}`} className={`flex items-center gap-3 px-3.5 py-3 min-h-[52px] ${i ? 'border-t border-line' : ''}`}>
                <span className={`size-2 rounded-full shrink-0 ${s.libre ? 'bg-rest' : 'bg-work'}`} aria-hidden="true" />
                <span className="text-[12px] text-muted w-14 shrink-0">{dayLabel(s.date)}</span>
                <span className="flex flex-col gap-0.5 flex-1 min-w-0">
                  <span className="text-[13px] text-ink truncate">{s.profil || (s.libre ? 'Séance libre' : 'Séance')}</span>
                  <span className="text-[11px] text-muted">
                    {plural((s.exercices || []).length, 'exercice')} · {plural(sessionSets(s), 'série')}
                    {s.duree_min ? ` · ${s.duree_min} min` : ''}
                  </span>
                </span>
                <span className="text-muted" aria-hidden="true">›</span>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <p className="text-[11px] text-muted px-1">
        <span className="inline-block size-2 rounded-full bg-work mr-1.5" aria-hidden="true" />
        séance du programme
        <span className="inline-block size-2 rounded-full bg-rest ml-3 mr-1.5" aria-hidden="true" />
        séance libre
      </p>
    </Screen>
  );
}
