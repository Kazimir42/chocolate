'use client';

import { fr } from '../lib/format';

function Stepper({ label, text, onMinus, onPlus, minusLabel, plusLabel }) {
  const stop = (fn) => (e) => {
    e.stopPropagation();
    fn();
  };
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" className="btn-ghost rounded-lg size-11 text-xl leading-none text-ink bg-surface" onClick={stop(onMinus)} aria-label={minusLabel}>
        −
      </button>
      <div className="flex flex-col items-center min-w-[64px]">
        <span className="digits text-xl text-ink">{text}</span>
        <span className="eyebrow !text-[9px]">{label}</span>
      </div>
      <button type="button" className="btn-ghost rounded-lg size-11 text-xl leading-none text-ink bg-surface" onClick={stop(onPlus)} aria-label={plusLabel}>
        +
      </button>
    </div>
  );
}

/**
 * Correct what was really done on one set, without leaving the timer:
 * reps (or seconds held) and load. Sits inside the big "tap to advance"
 * zone, so every tap is stopped here.
 */
export function SetAdjust({ title, unite, value, kg, onChange }) {
  const timed = unite === 's';
  const stepValue = timed ? 5 : 1;
  const v = value ?? 0;
  const load = kg ?? 0;
  // Dumbbells and plates move by 1 kg here; finer loads are typed at the end
  return (
    <div
      className="flex flex-col items-center gap-2"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      role="group"
      aria-label={title}
    >
      <span className="eyebrow">{title}</span>
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
        <Stepper
          label={timed ? 'secondes' : 'reps'}
          text={timed ? `${v} s` : String(v)}
          onMinus={() => onChange({ value: Math.max(0, v - stepValue) })}
          onPlus={() => onChange({ value: v + stepValue })}
          minusLabel={timed ? 'Moins 5 secondes' : 'Une répétition de moins'}
          plusLabel={timed ? 'Plus 5 secondes' : 'Une répétition de plus'}
        />
        <Stepper
          label="charge"
          text={load ? `${fr(load)} kg` : '– kg'}
          onMinus={() => onChange({ kg: Math.max(0, load - 1) })}
          onPlus={() => onChange({ kg: load + 1 })}
          minusLabel="Un kilo de moins"
          plusLabel="Un kilo de plus"
        />
      </div>
    </div>
  );
}
