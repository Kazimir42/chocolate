'use client';

import { useState } from 'react';
import { suggestExercises } from '../lib/catalogue';

/**
 * Free typing with suggestions: the user's own exercises first, then the
 * shipped list. An unknown name is simply kept (classified later).
 */
export function ExerciseNameInput({ value, onChange, catalogue, placeholder = "Nom de l'exercice", className = '' }) {
  const [focused, setFocused] = useState(false);
  const suggestions = focused ? suggestExercises(value, catalogue) : [];
  return (
    <div className="flex flex-col gap-2">
      <input
        className={`field p-3 text-lg w-full ${className}`}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        // Delay so a tap on a suggestion lands before the list goes away
        onBlur={() => setTimeout(() => setFocused(false), 150)}
        placeholder={placeholder}
        aria-label="Nom de l'exercice"
        autoComplete="off"
      />
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {suggestions.map((nom) => (
            <button
              key={nom}
              type="button"
              className="rounded-full border border-line bg-raised px-3 min-h-[36px] text-xs text-ink"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange(nom);
                setFocused(false);
              }}
            >
              {nom}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
