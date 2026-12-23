'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useData, useQueryParam } from '../hooks';
import { buildSession, insertSession, replaceSession, sessionToForm, localDate } from '../lib/history';
import { ensureNames, findEntry } from '../lib/catalogue';
import { syncSoon } from '../lib/sync';
import { Screen, SetsEditor, ExerciseNameInput, LoadingScreen } from '../components';

const emptyRow = () => ({ nom: '', unite: 'reps', valeurs: [''], kgs: [''] });

/**
 * Free session (no program, no timer) — and the edit form of any saved
 * session with ?id=.
 */
export default function LibrePage() {
  const router = useRouter();
  const { data } = useData();
  const id = useQueryParam('id');
  const [base, setBase] = useState(null);
  const [date, setDate] = useState(() => localDate());
  const [rows, setRows] = useState([emptyRow()]);
  const [duration, setDuration] = useState('');
  const [note, setNote] = useState('');

  // Edit mode: load the session once
  useEffect(() => {
    if (!data || !id || base) return;
    const session = data.history.find((s) => s.id === id);
    if (!session) return;
    setBase(session);
    setDate(session.date);
    setRows(sessionToForm(session));
    setDuration(session.duree_min ?? '');
    setNote(session.note ?? '');
  }, [data, id, base]);

  if (!data || id === undefined) return <LoadingScreen />;

  const update = (index, next) => setRows((prev) => prev.map((r, i) => (i === index ? next : r)));
  const setName = (index, nom) => {
    const row = rows[index];
    // A known timed exercise (gainage…) switches the unit by itself
    const timed = findEntry(data.catalogue, nom)?.charge === 'duree';
    update(index, { ...row, nom, unite: timed ? 's' : row.unite });
  };

  const filled = rows.filter((r) => r.nom.trim() && r.valeurs.some((v) => v !== ''));

  const save = () => {
    const session = buildSession({ exercises: rows, durationMin: duration, note, date, libre: !base, base });
    if (base) replaceSession(session);
    else insertSession(session);
    ensureNames(session.exercices.map((e) => e.nom));
    syncSoon();
    router.push(`/seances/detail?id=${session.id}`);
  };

  return (
    <Screen
      back={base ? { href: `/seances/detail?id=${base.id}`, label: 'Séance' } : { href: '/', label: 'Séance' }}
      eyebrow={base ? 'Modifier' : 'Sans programme ni chrono'}
      title={base ? base.profil || 'Séance libre' : 'Séance libre'}
    >
      <label className="card p-3.5 flex items-center justify-between gap-3">
        <span className="eyebrow">Date</span>
        <input
          className="field p-2 digits"
          type="date"
          value={date}
          max={localDate()}
          onChange={(e) => setDate(e.target.value || localDate())}
          aria-label="Date de la séance"
        />
      </label>

      {rows.map((row, i) => (
        <div key={i} className="card p-3.5 flex flex-col gap-3">
          <ExerciseNameInput value={row.nom} onChange={(nom) => setName(i, nom)} catalogue={data.catalogue} />
          <SetsEditor row={row} onChange={(next) => update(i, next)} />
          <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
            <button
              type="button"
              className="text-xs text-muted underline underline-offset-2 min-h-[44px]"
              onClick={() => update(i, { ...row, unite: row.unite === 's' ? 'reps' : 's' })}
            >
              {row.unite === 's' ? 'Compter en répétitions' : 'Compter en secondes'}
            </button>
            {rows.length > 1 && (
              <button
                type="button"
                className="text-xs text-danger min-h-[44px] px-2"
                onClick={() => setRows((prev) => prev.filter((_, k) => k !== i))}
              >
                Retirer l’exercice
              </button>
            )}
          </div>
        </div>
      ))}

      <button type="button" className="btn btn-ghost" onClick={() => setRows((prev) => [...prev, emptyRow()])}>
        + Un exercice
      </button>

      <div className="card p-3.5 flex flex-col gap-3">
        <label className="flex items-center gap-2">
          <span className="eyebrow">Durée</span>
          <input
            className="field w-20 p-2 text-center digits"
            type="number"
            inputMode="numeric"
            min={0}
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            aria-label="Durée en minutes"
          />
          <span className="text-sm text-muted">min</span>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="eyebrow">Note</span>
          <textarea className="field p-3 text-sm" rows={2} maxLength={300} placeholder="Ressenti, sommeil…" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>

      <button type="button" className="btn btn-primary disabled:opacity-40" disabled={filled.length === 0} onClick={save}>
        {base ? 'Enregistrer les changements' : 'Enregistrer la séance'}
      </button>
    </Screen>
  );
}
