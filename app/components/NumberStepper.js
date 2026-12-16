'use client';

/**
 * Number field with − / + buttons, so values change with a tap instead of
 * erase-and-retype. The field stays typeable for big jumps.
 *
 * value: number | string ("22,5" for decimals) | null (empty)
 * onChange: receives a number, a decimal string, or null
 */
export function NumberStepper({
  id,
  label,
  value,
  onChange,
  step = 1,
  min = 0,
  max = 9999,
  start = null,
  decimal = false,
  emptyBelowMin = false,
  compact = false,
  inputLabel,
}) {
  const toNumber = (v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(String(v).replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  };
  const output = (n) => (decimal ? String(Math.round(n * 100) / 100).replace('.', ',') : n);

  const current = toNumber(value);

  const bump = (direction) => {
    if (current === null) {
      if (direction > 0) onChange(output(start ?? min));
      return;
    }
    const next = Math.round((current + direction * step) * 100) / 100;
    if (next < min) {
      onChange(emptyBelowMin ? null : output(min));
      return;
    }
    onChange(output(Math.min(max, next)));
  };

  const handleType = (raw) => {
    if (decimal) {
      const cleaned = raw.replace(/[^0-9.,]/g, '');
      onChange(cleaned === '' ? null : cleaned);
      return;
    }
    if (raw === '') {
      onChange(emptyBelowMin ? null : min);
      return;
    }
    const n = parseInt(raw, 10);
    if (!Number.isNaN(n)) onChange(Math.min(max, Math.max(0, n)));
  };

  const size = compact ? 'h-10 w-9 text-lg' : 'h-12 w-11 text-xl';
  const field = compact ? 'h-10 text-base' : 'h-12 text-lg';
  const displayed = value === null || value === undefined ? '' : decimal ? String(value).replace('.', ',') : value;
  const name = inputLabel || label;

  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      {label && (
        <label className="eyebrow leading-tight" htmlFor={id}>
          {label}
        </label>
      )}
      <div className="flex items-stretch gap-1">
        <button
          type="button"
          className={`btn-ghost rounded-lg shrink-0 leading-none text-muted disabled:opacity-30 ${size}`}
          onClick={() => bump(-1)}
          disabled={current === null}
          aria-label={`${name} : moins ${String(step).replace('.', ',')}`}
        >
          −
        </button>
        <input
          id={id}
          className={`field text-center w-full min-w-0 digits ${field}`}
          type="text"
          inputMode={decimal ? 'decimal' : 'numeric'}
          maxLength={6}
          value={displayed}
          onChange={(e) => handleType(e.target.value)}
          placeholder="—"
          aria-label={name}
        />
        <button
          type="button"
          className={`btn-ghost rounded-lg shrink-0 leading-none text-muted ${size}`}
          onClick={() => bump(1)}
          aria-label={`${name} : plus ${String(step).replace('.', ',')}`}
        >
          +
        </button>
      </div>
    </div>
  );
}

/**
 * Reps / Time switch: an exercise is counted in reps or timed, never both.
 */
export function ModeSwitch({ isTimed, onChange, compact = false }) {
  const base = compact ? 'py-1.5 text-xs' : 'py-2 text-sm';
  return (
    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-raised border border-line" role="radiogroup" aria-label="Type d'exercice">
      {[
        { timed: false, label: 'Répétitions' },
        { timed: true, label: 'Temps' },
      ].map((opt) => (
        <button
          key={opt.label}
          type="button"
          role="radio"
          aria-checked={isTimed === opt.timed}
          className={`rounded-lg font-semibold ${base} ${isTimed === opt.timed ? 'bg-work text-bg' : 'text-muted'}`}
          onClick={() => isTimed !== opt.timed && onChange(opt.timed)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Seconds shown as m:ss next to a label, e.g. "Repos (1:30)".
 */
export function secondsHint(seconds) {
  if (!seconds || seconds < 60) return '';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return ` · ${m}:${String(s).padStart(2, '0')}`;
}
