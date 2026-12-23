'use client';

import { useMemo, useState } from 'react';
import { buildSession, saveSession } from '../lib/history';
import { formFromLog } from '../lib/today';
import { ensureNames } from '../lib/catalogue';
import { valuesLabel } from '../lib/format';
import { SetsEditor } from './SetsEditor';

/**
 * End-of-workout form: every set is prefilled with what was noted during
 * the workout (else the target of the day), so only what differs needs a tap.
 */
export function RecordSession({ steps, cyclesNumber, log, profile, durationMin, onCancel, onSaved }) {
  const initial = useMemo(() => formFromLog(steps, cyclesNumber, log), [steps, cyclesNumber, log]);
  const [exercises, setExercises] = useState(initial);
  const [duration, setDuration] = useState(durationMin ?? '');
  const [note, setNote] = useState('');

  const updateExercise = (index, next) => {
    setExercises((prev) => prev.map((ex, i) => (i === index ? next : ex)));
  };

  const handleSave = () => {
    const session = buildSession({ exercises, profile, durationMin: duration, note });
    saveSession(session);
    ensureNames(session.exercices.map((e) => e.nom));
    onSaved(session);
  };

  return (
    <div className="w-full max-w-md flex flex-col gap-4 p-4 pb-10">
      <div className="flex flex-col gap-1 pt-2">
        <span className="eyebrow">Enregistrer la séance</span>
        <h1 className="display-name text-4xl text-ink">{profile?.name || 'Séance'}</h1>
        <p className="text-sm text-muted">Tout est prérempli : ne change que ce qui diffère.</p>
      </div>

      {exercises.length === 0 && <p className="text-muted text-sm">Aucun exercice dans ce programme.</p>}

      {exercises.map((ex, i) => (
        <div key={ex.nom} className="card p-4 flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <span className="display-name text-2xl text-ink">{ex.nom}</span>
            <span className="text-xs text-muted">Cible du jour : {valuesLabel(ex.cibles, ex.unite)}</span>
          </div>
          <SetsEditor row={ex} onChange={(next) => updateExercise(i, next)} />
        </div>
      ))}

      <div className="card p-4 flex flex-col gap-3">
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
          <textarea
            className="field p-3 text-sm"
            rows={2}
            maxLength={300}
            placeholder="Ressenti, sommeil…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      </div>

      <div className="flex gap-2">
        <button type="button" className="btn btn-ghost flex-1" onClick={onCancel}>
          Annuler
        </button>
        <button type="button" className="btn btn-primary flex-1 disabled:opacity-40" onClick={handleSave} disabled={exercises.length === 0}>
          Enregistrer
        </button>
      </div>
    </div>
  );
}
