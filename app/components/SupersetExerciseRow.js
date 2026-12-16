'use client';

import { memo } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { DragHandleIcon, TrashIcon } from './icons';
import { NumberStepper, ModeSwitch } from './NumberStepper';

/**
 * Editor row for a sub-exercise inside a superset.
 * Two lines: the name gets a full line to itself, numbers go below.
 * Memoized + sortable: only re-renders when its own exercise changes.
 */
export const SupersetExerciseRow = memo(function SupersetExerciseRow({ exercise, supersetId, onUpdate, onRemove, canRemove }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: exercise.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const set = (field, value) => onUpdate(supersetId, exercise.id, field, value);
  const isTimed = Boolean(exercise.duration) && !exercise.repetition;

  const setTimed = (timed) => {
    if (timed) {
      set('repetition', null);
      set('duration', exercise.duration || 30);
    } else {
      set('duration', null);
      set('repetition', exercise.repetition || 10);
    }
  };

  return (
    <div ref={setNodeRef} style={style} className="flex flex-col gap-2 p-3 rounded-xl bg-raised border border-line">
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="shrink-0 cursor-grab touch-none p-1.5 -m-1 text-muted"
          aria-label="Réordonner"
          {...attributes}
          {...listeners}
        >
          <DragHandleIcon className="size-4" />
        </button>
        <input
          className="field p-2.5 text-base flex-1 min-w-0 !bg-surface"
          type="text"
          value={exercise.name}
          onChange={(e) => set('name', e.target.value)}
          placeholder="Nom"
          aria-label="Nom de l'exercice"
        />
        {canRemove && (
          <button
            type="button"
            className="p-2 text-danger shrink-0"
            onClick={() => onRemove(supersetId, exercise.id)}
            aria-label="Supprimer l'exercice"
          >
            <TrashIcon className="size-4" />
          </button>
        )}
      </div>
      <div className="flex flex-col gap-3 pl-6">
        <ModeSwitch isTimed={isTimed} onChange={setTimed} compact />
        <div className="grid grid-cols-2 gap-2">
          {isTimed ? (
            <NumberStepper
              label="Durée (s)"
              inputLabel="Durée en secondes"
              value={exercise.duration ?? null}
              onChange={(v) => set('duration', v)}
              step={5}
              min={5}
              max={3600}
              start={30}
              emptyBelowMin
              compact
            />
          ) : (
            <NumberStepper
              label="Reps"
              inputLabel="Répétitions"
              value={exercise.repetition ?? null}
              onChange={(v) => set('repetition', v)}
              min={1}
              max={999}
              start={10}
              emptyBelowMin
              compact
            />
          )}
          <NumberStepper
            label="Kg"
            inputLabel="Charge (kg)"
            value={exercise.weight ?? null}
            onChange={(v) => set('weight', v)}
            min={1}
            max={500}
            start={10}
            decimal
            emptyBelowMin
            compact
          />
        </div>
      </div>
    </div>
  );
});
