'use client';

import { useMemo, useState } from 'react';
import { buildExercisesFromSteps, prefillExercises, getHistory, buildSession, saveSession } from '../lib/history';

function formatShortDate(date) {
  const [, m, d] = (date || '').split('-');
  return d && m ? `${d}/${m}` : date;
}

function SeriesInput({ value, unit, index, onChange }) {
  // − / + change by 1 rep, or by 5 s for timed exercises
  const stepBy = unit === 's' ? 5 : 1;
  const bump = (delta) => {
    const current = parseInt(value, 10);
    const base = Number.isNaN(current) ? 0 : current;
    onChange(String(Math.max(0, base + delta)));
  };
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="eyebrow">S{index + 1}</span>
      <input
        className="field w-[68px] p-2 text-center text-lg digits"
        type="number"
        inputMode="numeric"
        min={0}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={`Série ${index + 1} (${unit})`}
      />
      <div className="flex gap-1">
        <button
          type="button"
          className="btn-ghost rounded-lg w-8 h-9 text-muted text-lg leading-none"
          onClick={() => bump(-stepBy)}
          aria-label={`Série ${index + 1} : moins ${stepBy}`}
        >
          −
        </button>
        <button
          type="button"
          className="btn-ghost rounded-lg w-8 h-9 text-muted text-lg leading-none"
          onClick={() => bump(stepBy)}
          aria-label={`Série ${index + 1} : plus ${stepBy}`}
        >
          +
        </button>
      </div>
    </div>
  );
}

function ExerciseEditor({ exercise, onChange }) {
  const unit = exercise.unite === 's' ? 's' : 'reps';
  const { source } = exercise;

  const setValue = (i, v) => {
    const valeurs = [...exercise.valeurs];
    valeurs[i] = v;
    onChange({ ...exercise, valeurs });
  };

  const addSeries = () => {
    const last = exercise.valeurs[exercise.valeurs.length - 1] ?? '';
    onChange({ ...exercise, valeurs: [...exercise.valeurs, last] });
  };

  const removeSeries = () => {
    if (exercise.valeurs.length === 0) return;
    onChange({ ...exercise, valeurs: exercise.valeurs.slice(0, -1) });
  };

  return (
    <div className="card p-4 flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span className="display-name text-2xl text-ink">{exercise.nom}</span>
        <span className="text-xs text-muted">
          {source.type === 'derniere'
            ? `Dernière fois (${formatShortDate(source.date)}) : ${source.valeurs.join(' · ')}${unit === 's' ? ' s' : ''}`
            : 'Valeurs du programme : à vérifier'}
        </span>
      </div>

      <div className="flex flex-wrap items-start gap-2">
        {exercise.valeurs.map((v, i) => (
          <SeriesInput key={i} index={i} value={v} unit={unit} onChange={(val) => setValue(i, val)} />
        ))}
        <div className="flex flex-col items-center gap-1">
          <span className="eyebrow">Séries</span>
          <div className="flex gap-1">
            <button type="button" className="btn-ghost rounded-lg w-9 h-10 text-muted text-xs" onClick={removeSeries} disabled={exercise.valeurs.length <= 1} aria-label="Retirer une série">−1</button>
            <button type="button" className="btn-ghost rounded-lg w-9 h-10 text-muted text-xs" onClick={addSeries} aria-label="Ajouter une série">+1</button>
          </div>
        </div>
      </div>

      <label className="flex items-center gap-2">
        <span className="eyebrow">Charge</span>
        <input
          className="field w-20 p-2 text-center digits"
          type="text"
          inputMode="decimal"
          maxLength={6}
          placeholder="–"
          value={String(exercise.kg ?? '').replace('.', ',')}
          onChange={(e) => onChange({ ...exercise, kg: e.target.value.replace(/[^0-9.,]/g, '') })}
          aria-label={`Charge en kg pour ${exercise.nom}`}
        />
        <span className="text-sm text-muted">kg{unit === 's' ? ' · séries en secondes' : ''}</span>
      </label>
    </div>
  );
}

/**
 * End-of-workout form: every field is prefilled with what was done last
 * time (or the program targets), so only what changed needs a tap.
 */
export function RecordSession({ steps, cyclesNumber, profile, durationMin, onCancel, onSaved }) {
  const initial = useMemo(
    () => prefillExercises(buildExercisesFromSteps(steps, cyclesNumber), getHistory(), profile?.id ?? null),
    [steps, cyclesNumber, profile?.id]
  );
  const [exercises, setExercises] = useState(initial);
  const [duration, setDuration] = useState(durationMin ?? '');
  const [note, setNote] = useState('');

  const updateExercise = (index, next) => {
    setExercises((prev) => prev.map((ex, i) => (i === index ? next : ex)));
  };

  const handleSave = () => {
    const session = buildSession({ exercises, profile, durationMin: duration, note });
    saveSession(session);
    onSaved(session);
  };

  return (
    <div className="w-full max-w-md flex flex-col gap-4 p-4 pb-10">
      <div className="flex flex-col gap-1 pt-2">
        <span className="eyebrow">Enregistrer la séance</span>
        <h1 className="display-name text-4xl text-ink">{profile?.name || 'Séance'}</h1>
        <p className="text-sm text-muted">Tout est prérempli : ne change que ce qui diffère.</p>
      </div>

      {exercises.length === 0 && (
        <p className="text-muted text-sm">Aucun exercice dans ce programme.</p>
      )}

      {exercises.map((ex, i) => (
        <ExerciseEditor key={ex.nom} exercise={ex} onChange={(next) => updateExercise(i, next)} />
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
            placeholder="Ressenti, douleur, sommeil…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      </div>

      <div className="flex gap-2">
        <button type="button" className="btn btn-ghost flex-1" onClick={onCancel}>
          Annuler
        </button>
        <button
          type="button"
          className="btn btn-primary flex-1 disabled:opacity-40"
          onClick={handleSave}
          disabled={exercises.length === 0}
        >
          Enregistrer
        </button>
      </div>
    </div>
  );
}
