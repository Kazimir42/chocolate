'use client';

import { memo } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { DragHandleIcon, TrashIcon, CopyIcon } from './icons';
import { NumberStepper, ModeSwitch, secondsHint } from './NumberStepper';
import { isRestStep } from '../lib/flattenSteps';

/**
 * Card component for editing a workout step.
 * Memoized + sortable: only re-renders when its own step changes.
 */
export const StepCard = memo(function StepCard({ step, onUpdate, onDelete, onDuplicate }) {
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
      set('duration', step.duration || 30);
    } else {
      set('duration', null);
      set('repetition', step.repetition || 8);
    }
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

      {/* Name gets the full width */}
      <input
        className="field p-3 text-lg w-full"
        type="text"
        value={step.name}
        onChange={(e) => set('name', e.target.value)}
        placeholder="Nom de l'exercice"
        aria-label="Nom"
      />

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
          ) : (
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
          <NumberStepper
            id={`step-sets-${step.id}`}
            label="Séries"
            value={step.sets ?? 1}
            onChange={(v) => set('sets', Math.max(1, v || 1))}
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
