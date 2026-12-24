'use client';

import { memo } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { DragHandleIcon, TrashIcon, CopyIcon } from './icons';
import { NumberStepper, ModeSwitch, secondsHint } from './NumberStepper';
import { isRestStep, resizeRepsBySet } from '../lib/flattenSteps';
import { ExerciseNameInput } from './ExerciseNameInput';

/**
 * Card component for editing a workout step.
 * Memoized + sortable: only re-renders when its own step changes.
 */
export const StepCard = memo(function StepCard({ step, catalogue, onUpdate, onDelete, onDuplicate }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: step.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const set = (field, value) => onUpdate(step.id, field, value);
  const isTimed = Boolean(step.duration) && !step.repetition;

  // Switching mode clears the other value: reps and time never coexist
  const setTimed = (timed) => {
    if (timed) {
      set('repetition', null);
      set('repsBySet', null);
      set('duration', step.duration || 30);
    } else {
      set('duration', null);
      set('repetition', step.repetition || 8);
    }
  };

  // Reps per series: an option, off by default (one value for all series)
  const sets = Math.max(1, step.sets || 1);
  const perSet = Array.isArray(step.repsBySet);

  const detailBySet = () => set('repsBySet', Array.from({ length: sets }, () => step.repetition || 8));
  const sameForAll = () => {
    set('repetition', step.repsBySet?.find((v) => v) || step.repetition || 8);
    set('repsBySet', null);
  };
  const setSeriesReps = (index, value) => {
    const next = [...step.repsBySet];
    next[index] = value;
    set('repsBySet', next);
    // The common value stays filled: it marks the exercise as counted in reps
    set('repetition', next.find((v) => v) || step.repetition || 8);
  };
  const setSets = (value) => {
    const count = Math.max(1, value || 1);
    set('sets', count);
    if (!perSet) return;
    if (count === 1) sameForAll();
    else set('repsBySet', resizeRepsBySet(step.repsBySet, count, step.repetition));
  };

  return (
    <div ref={setNodeRef} style={style} className="card p-4 flex flex-col gap-4">
      {/* Header: handle, type, actions */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="cursor-grab touch-none p-2 -m-1 text-muted"
          aria-label="Réordonner"
          {...attributes}
          {...listeners}
        >
          <DragHandleIcon />
        </button>
        <span className="eyebrow">{isRestStep(step) ? 'Repos' : 'Exercice'}</span>
        <div className="flex-1" />
        <button
          type="button"
          className="btn-ghost rounded-lg p-2.5 text-muted"
          onClick={() => onDuplicate(step.id)}
          aria-label={isRestStep(step) ? 'Dupliquer le repos' : "Dupliquer l'exercice"}
        >
          <CopyIcon />
        </button>
        <button
          type="button"
          className="btn-ghost rounded-lg p-2.5 text-danger"
          onClick={() => onDelete(step.id)}
          aria-label={isRestStep(step) ? 'Supprimer le repos' : "Supprimer l'exercice"}
        >
          <TrashIcon />
        </button>
      </div>

      {/* Name gets the full width; exercises get suggestions from the catalogue */}
      {isRestStep(step) ? (
        <input
          className="field p-3 text-lg w-full"
          type="text"
          value={step.name}
          onChange={(e) => set('name', e.target.value)}
          placeholder="Nom"
          aria-label="Nom"
        />
      ) : (
        <ExerciseNameInput value={step.name} onChange={(v) => set('name', v)} catalogue={catalogue} />
      )}

      {isRestStep(step) ? (
        // A rest only needs its duration
        <div className="grid grid-cols-2 gap-x-3">
          <NumberStepper
            id={`step-duration-${step.id}`}
            label={`Durée (s)${secondsHint(step.duration)}`}
            inputLabel="Durée du repos en secondes"
            value={step.duration ?? null}
            onChange={(v) => set('duration', v)}
            step={15}
            min={15}
            max={3600}
            start={60}
            emptyBelowMin
          />
        </div>
      ) : (
        <>
        <ModeSwitch isTimed={isTimed} onChange={setTimed} />

        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
          {isTimed ? (
            <NumberStepper
              id={`step-duration-${step.id}`}
              label={`Durée (s)${secondsHint(step.duration)}`}
              inputLabel="Durée en secondes"
              value={step.duration ?? null}
              onChange={(v) => set('duration', v)}
              step={5}
              min={5}
              max={3600}
              start={30}
              emptyBelowMin
            />
          ) : perSet ? (
            <div className="col-span-2 flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="eyebrow">Répétitions par série</span>
                <button type="button" className="text-xs text-muted underline underline-offset-2 py-1" onClick={sameForAll}>
                  Mêmes reps partout
                </button>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                {step.repsBySet.map((reps, i) => (
                  <NumberStepper
                    key={i}
                    id={`step-repetition-${step.id}-${i}`}
                    label={`S${i + 1}`}
                    inputLabel={`Répétitions de la série ${i + 1}`}
                    value={reps ?? null}
                    onChange={(v) => setSeriesReps(i, v)}
                    min={1}
                    max={999}
                    start={step.repetition || 8}
                    emptyBelowMin
                    compact
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              <NumberStepper
                id={`step-repetition-${step.id}`}
                label="Répétitions"
                value={step.repetition ?? null}
                onChange={(v) => set('repetition', v)}
                min={1}
                max={999}
                start={8}
                emptyBelowMin
              />
              {sets > 1 && (
                <button type="button" className="self-start text-xs text-muted underline underline-offset-2 py-1" onClick={detailBySet}>
                  Détailler par série
                </button>
              )}
            </div>
          )}
          <NumberStepper
              id={`step-weight-${step.id}`}
              label="Charge (kg)"
              inputLabel="Charge (kg)"
              value={step.weight ?? null}
              onChange={(v) => set('weight', v)}
              step={1}
              min={1}
              max={500}
              start={10}
              decimal
              emptyBelowMin
            />
          {!isTimed && (
            <NumberStepper
              id={`step-min-${step.id}`}
              label="De (reps)"
              inputLabel="Bas de la fourchette en répétitions"
              value={step.min ?? null}
              onChange={(v) => set('min', v)}
              min={1}
              max={999}
              start={step.repetition || 8}
              emptyBelowMin
            />
          )}
          <NumberStepper
            id={`step-max-${step.id}`}
            label={isTimed ? 'Jusqu’à (s)' : 'Jusqu’à (reps)'}
            inputLabel={isTimed ? 'Haut de la fourchette en secondes' : 'Haut de la fourchette en répétitions'}
            value={step.max ?? null}
            onChange={(v) => set('max', v)}
            step={isTimed ? 5 : 1}
            min={1}
            max={999}
            start={isTimed ? (step.duration || 30) + 15 : (step.repetition || 8) + 4}
            emptyBelowMin
          />
          {!isTimed && (
            <>
              <NumberStepper
                id={`step-palier-${step.id}`}
                label="Palier (kg)"
                inputLabel="Kilos ajoutés quand le haut de la fourchette est atteint"
                value={step.palier ?? null}
                onChange={(v) => set('palier', v)}
                step={0.5}
                min={0.5}
                max={50}
                start={2}
                decimal
                emptyBelowMin
              />
              <NumberStepper
                id={`step-chargemax-${step.id}`}
                label="Charge max (kg)"
                inputLabel="Charge la plus lourde disponible en kilos"
                value={step.chargeMax ?? null}
                onChange={(v) => set('chargeMax', v)}
                step={1}
                min={1}
                max={500}
                start={step.weight ? Number(String(step.weight).replace(',', '.')) || 24 : 24}
                decimal
                emptyBelowMin
              />
            </>
          )}
          <NumberStepper
            id={`step-sets-${step.id}`}
            label="Séries"
            value={step.sets ?? 1}
            onChange={setSets}
            min={1}
            max={99}
          />
          <NumberStepper
            id={`step-rest-${step.id}`}
            label={`Repos (s)${secondsHint(step.restBetweenSets)}`}
            inputLabel="Repos entre séries en secondes"
            value={step.restBetweenSets ?? null}
            onChange={(v) => set('restBetweenSets', v)}
            step={15}
            min={15}
            max={3600}
            start={90}
            emptyBelowMin
          />
        </div>
        </>
      )}
    </div>
  );
});
