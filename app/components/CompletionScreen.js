'use client';

import { useState } from 'react';
import Link from 'next/link';

/**
 * Offer to copy what was really done into the program, after a check of
 * every change. Nothing is applied without the confirm tap.
 */
function ProgramUpdate({ update }) {
  const [isOpen, setIsOpen] = useState(false);
  if (!update) return null;

  if (update.applied) {
    return <p className="btn bg-bg/20 text-bg">Séance mise à jour ✓</p>;
  }
  if (update.changes.length === 0) {
    return <p className="text-sm text-bg/80">Le programme correspond déjà à ce que tu as fait.</p>;
  }
  if (!isOpen) {
    return (
      <button type="button" className="btn bg-bg text-ink" onClick={() => setIsOpen(true)}>
        Mettre à jour la séance
      </button>
    );
  }

  return (
    <div className="card p-4 flex flex-col gap-3 text-left">
      <span className="eyebrow">Nouveaux objectifs du programme</span>
      <ul className="flex flex-col gap-2">
        {update.changes.map((c, i) => (
          <li key={`${c.nom}-${i}`} className="flex flex-col">
            <span className="text-ink font-medium">{c.nom}</span>
            <span className="text-sm text-muted digits">
              {c.avant} <span aria-hidden="true">→</span><span className="sr-only">devient</span>{' '}
              <span className="text-ink">{c.apres}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">Le nombre de séries ne change pas.</p>
      <div className="flex gap-2">
        <button type="button" className="btn btn-ghost flex-1" onClick={() => setIsOpen(false)}>
          Annuler
        </button>
        <button type="button" className="btn btn-primary flex-1" onClick={update.onApply}>
          Appliquer
        </button>
      </div>
    </div>
  );
}

/**
 * Screen displayed when workout is complete.
 * The work color floods the screen: the loudest state of all.
 */
export function CompletionScreen({ onRestart, onRecord, isSaved = false, update = null }) {
  return (
    <div className="min-h-dvh w-full bg-work flex flex-col items-center justify-center p-8 gap-8 text-center">
      <span className="eyebrow !text-bg/70">Séance complète</span>
      <h1 className="display-name text-7xl md:text-8xl text-bg">
        Terminé.
      </h1>
      <div className="flex flex-col gap-3 w-full max-w-xs">
        {onRecord && (
          isSaved ? (
            <p className="btn bg-bg/20 text-bg">Séance enregistrée ✓</p>
          ) : (
            <button
              type="button"
              className="btn bg-bg text-ink"
              onClick={onRecord}
            >
              Enregistrer la séance
            </button>
          )
        )}
        {isSaved && <ProgramUpdate update={update} />}
        {onRestart && (
          <button
            type="button"
            className={`btn ${onRecord ? 'border border-bg/40 text-bg' : 'bg-bg text-ink'}`}
            onClick={onRestart}
          >
            {isSaved ? 'Retour à l’accueil' : 'Recommencer sans enregistrer'}
          </button>
        )}
        <Link href="/progres" className="btn border border-bg/40 text-bg">
          Voir mes progrès
        </Link>
      </div>
    </div>
  );
}
