'use client';

/**
 * One line per set: value (reps or seconds) and load. "+ Une série" copies
 * the previous line, so a regular exercise is three taps.
 *
 * row: { nom, unite: 'reps' | 's', valeurs: [..], kgs: [..] }
 */
export function SetsEditor({ row, onChange }) {
  const unit = row.unite === 's' ? 's' : 'reps';
  const kgs = row.kgs || row.valeurs.map(() => row.kg ?? '');

  const setAt = (field, i, value) => {
    const next = [...(field === 'valeurs' ? row.valeurs : kgs)];
    next[i] = value;
    onChange({ ...row, kgs, [field]: next });
  };
  const add = () => {
    const last = row.valeurs.length - 1;
    onChange({ ...row, valeurs: [...row.valeurs, row.valeurs[last] ?? ''], kgs: [...kgs, kgs[last] ?? ''] });
  };
  const remove = (i) => {
    onChange({ ...row, valeurs: row.valeurs.filter((_, k) => k !== i), kgs: kgs.filter((_, k) => k !== i) });
  };

  return (
    <div className="flex flex-col gap-2">
      {row.valeurs.map((value, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="eyebrow w-6 shrink-0">S{i + 1}</span>
          <input
            className="field w-16 p-2 text-center text-lg digits"
            type="number"
            inputMode="numeric"
            min={0}
            value={value}
            onChange={(e) => setAt('valeurs', i, e.target.value)}
            aria-label={`${row.nom || 'Exercice'}, série ${i + 1} : ${unit === 's' ? 'secondes' : 'répétitions'}`}
          />
          <span className="text-sm text-muted w-8 shrink-0">{unit === 's' ? 's' : 'reps'}</span>
          <input
            className="field w-[72px] p-2 text-center text-lg digits"
            type="text"
            inputMode="decimal"
            maxLength={6}
            placeholder="–"
            value={String(kgs[i] ?? '').replace('.', ',')}
            onChange={(e) => setAt('kgs', i, e.target.value.replace(/[^0-9.,]/g, ''))}
            aria-label={`${row.nom || 'Exercice'}, série ${i + 1} : charge en kg`}
          />
          <span className="text-sm text-muted flex-1">kg</span>
          <button
            type="button"
            className="btn-ghost rounded-lg size-11 text-muted text-lg leading-none shrink-0 disabled:opacity-30"
            onClick={() => remove(i)}
            disabled={row.valeurs.length <= 1}
            aria-label={`Retirer la série ${i + 1}`}
          >
            ×
          </button>
        </div>
      ))}
      <button type="button" className="btn-ghost rounded-lg min-h-[44px] text-sm text-ink self-start px-4" onClick={add}>
        + Une série
      </button>
    </div>
  );
}
