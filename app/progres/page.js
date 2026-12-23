'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useData } from '../hooks';
import { records, recentChanges, weeklyVolume, weekStart } from '../lib/progress';
import { localDate } from '../lib/history';
import { fr, shortDate, valuesLabel, loadLabel, plural } from '../lib/format';
import { Screen, Row, LoadingScreen } from '../components';

const LOW = 10;
const HIGH = 20;

function shiftWeek(monday, delta) {
  const [y, m, d] = monday.split('-').map(Number);
  const date = new Date(y, m - 1, d + delta * 7);
  return localDate(date);
}

function changeText(c) {
  if (c.delta === null) return { text: `charge ${fr(c.kgFrom)} → ${fr(c.kgTo)} kg`, cls: c.kgTo > c.kgFrom ? 'text-work' : 'text-rest' };
  const unit = c.unite === 's' ? ' s' : c.delta === 1 || c.delta === -1 ? ' rep' : ' reps';
  if (c.delta > 0) return { text: `+${c.delta}${unit}`, cls: 'text-work' };
  if (c.delta < 0) return { text: `−${-c.delta}${unit}`, cls: 'text-rest' };
  return { text: 'pareil', cls: 'text-muted' };
}

export default function ProgresPage() {
  const { data } = useData();
  const thisWeek = weekStart(localDate());
  const [week, setWeek] = useState(thisWeek);

  const volume = useMemo(() => (data ? weeklyVolume(data.history, data.catalogue, week) : null), [data, week]);
  const best = useMemo(() => (data ? records(data.history) : []), [data]);
  const changes = useMemo(() => (data ? recentChanges(data.history, 5) : []), [data]);

  if (!data) return <LoadingScreen />;

  const lastWeight = data.measures[data.measures.length - 1];
  const scale = Math.max(HIGH + 4, ...volume.groups.map((g) => g.sets));
  const empty = data.history.length === 0;

  return (
    <Screen title="Progrès">
      {empty && (
        <div className="card p-4 text-sm text-muted">
          Rien à montrer pour l’instant : enregistre une séance, tes records et ton volume apparaîtront ici.
        </div>
      )}

      <section className="card p-3.5 flex flex-col gap-3" aria-label="Séries par muscle">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <p className="eyebrow">Séries par muscle</p>
            <p className="text-[13px] text-ink">{week === thisWeek ? 'Cette semaine' : `Semaine du ${shortDate(week)}`}</p>
          </div>
          <div className="flex gap-1">
            <button type="button" className="btn-ghost rounded-lg size-11 text-ink" onClick={() => setWeek(shiftWeek(week, -1))} aria-label="Semaine précédente">
              ‹
            </button>
            <button type="button" className="btn-ghost rounded-lg size-11 text-ink disabled:opacity-30" onClick={() => setWeek(shiftWeek(week, 1))} disabled={week >= thisWeek} aria-label="Semaine suivante">
              ›
            </button>
          </div>
        </div>
        <ul className="flex flex-col gap-2">
          {volume.groups.map((g) => {
            const inRange = g.sets >= LOW && g.sets <= HIGH;
            return (
              <li key={g.id} className="flex items-center gap-2.5">
                <span className="text-[12px] text-ink w-[84px] shrink-0">{g.label}</span>
                <span className="relative flex-1 h-3 rounded bg-raised overflow-hidden" aria-hidden="true">
                  {/* Usual range, 10 to 20 sets a week */}
                  <span className="absolute inset-y-0 border-x border-line bg-line/60" style={{ left: `${(LOW / scale) * 100}%`, width: `${((HIGH - LOW) / scale) * 100}%` }} />
                  <span className={`absolute inset-y-0 left-0 rounded ${inRange ? 'bg-work' : 'bg-muted'}`} style={{ width: `${(g.sets / scale) * 100}%` }} />
                </span>
                <span className="digits text-[13px] text-ink w-6 text-right shrink-0">{g.sets}</span>
              </li>
            );
          })}
        </ul>
        <p className="text-[11px] leading-snug text-muted">
          Zone grisée : le repère habituel de {LOW} à {HIGH} séries par semaine. Barre orange = dans le repère.
        </p>
        {volume.unclassified > 0 && (
          <Link href="/catalogue" className="text-[12px] text-rest underline underline-offset-2 min-h-[44px] flex items-center">
            {plural(volume.unclassified, 'série')} non comptée{volume.unclassified > 1 ? 's' : ''} : exercices à classer
          </Link>
        )}
      </section>

      {changes.length > 0 && (
        <section className="card" aria-label="Depuis la dernière fois">
          <p className="eyebrow px-3.5 pt-3.5 pb-2">Depuis la dernière fois</p>
          {changes.map((c, i) => {
            const t = changeText(c);
            return (
              <Row key={c.nom} href={`/exercice?nom=${encodeURIComponent(c.nom)}`} last={i === changes.length - 1} className="border-t !border-b-0 border-line">
                <span className="flex flex-col gap-0.5 flex-1 min-w-0">
                  <span className="text-[13px] text-ink truncate">{c.nom}</span>
                  <span className="text-[11px] text-muted">
                    {valuesLabel(c.values, c.unite)} · {loadLabel(c.kg)} · {shortDate(c.date)}
                  </span>
                </span>
                <span className={`digits text-[13px] shrink-0 ${t.cls}`}>{t.text}</span>
              </Row>
            );
          })}
        </section>
      )}

      {best.length > 0 && (
        <section className="card" aria-label="Records">
          <p className="eyebrow px-3.5 pt-3.5 pb-2">Records</p>
          {best.map((r) => (
            <Row key={r.nom} href={`/exercice?nom=${encodeURIComponent(r.nom)}`} className="border-t !border-b-0 border-line">
              <span className="flex flex-col gap-0.5 flex-1 min-w-0">
                <span className="text-[13px] text-ink truncate">{r.nom}</span>
                <span className="text-[11px] text-muted">{shortDate(r.date)}</span>
              </span>
              <span className="digits text-[13px] text-ink shrink-0">
                {r.unite === 's' ? `${r.value} s` : `${r.value} reps`}
                {r.kg ? ` · ${fr(r.kg)} kg` : ''}
              </span>
            </Row>
          ))}
        </section>
      )}

      <section className="card">
        <Row href="/seances">
          <span className="text-[13px] text-ink flex-1">Séances passées</span>
          <span className="text-[12px] text-muted">{data.history.length}</span>
        </Row>
        <Row href="/poids" last>
          <span className="text-[13px] text-ink flex-1">Poids du corps</span>
          <span className="digits text-[13px] text-muted">{lastWeight ? `${fr(lastWeight.kg)} kg` : 'à saisir'}</span>
        </Row>
      </section>
    </Screen>
  );
}
