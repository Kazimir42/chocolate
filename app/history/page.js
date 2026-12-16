'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BackIcon, TrashIcon, HistoryTools, BackupNotice, formatDay as formatDate } from '../components';
import { getHistory, deleteSession, exerciseNames, exerciseTimeline, formatWeight, renameExercise } from '../lib/history';

function seriesText(ex) {
  const key = ex.unite === 's' ? 'secondes' : 'reps';
  const values = (ex.series || []).map((s) => s[key]).join(' · ');
  return ex.unite === 's' ? `${values} s` : values;
}

function exerciseWeight(ex) {
  const kgs = [...new Set((ex.series || []).map((s) => s.kg).filter((k) => k !== null && k !== undefined && k !== 0))];
  return kgs.length === 1 ? formatWeight(kgs[0]) : kgs.length > 1 ? kgs.map((k) => String(k).replace('.', ',')).join(' / ') + ' kg' : null;
}

const TREND = {
  up: { symbol: '▲', className: 'text-work' },
  down: { symbol: '▼', className: 'text-rest' },
  same: { symbol: '=', className: 'text-muted' },
};

function SessionCard({ session, onDelete }) {
  return (
    <div className="card p-4 flex flex-col gap-3">
      <div className="flex items-start gap-2">
        <div className="flex flex-col gap-0.5 flex-1 min-w-0">
          <span className="eyebrow">
            {formatDate(session.date)}
            {session.heure ? ` · ${session.heure}` : ''}
            {session.duree_min ? ` · ${session.duree_min} min` : ''}
          </span>
          <span className="display-name text-2xl text-ink truncate">{session.profil || 'Séance'}</span>
        </div>
        <button
          type="button"
          className="btn-ghost rounded-lg p-2.5 text-danger shrink-0"
          onClick={() => onDelete(session)}
          aria-label="Supprimer la séance"
        >
          <TrashIcon className="size-5" />
        </button>
      </div>

      <ul className="flex flex-col gap-1.5">
        {(session.exercices || []).map((ex) => {
          const weight = exerciseWeight(ex);
          return (
            <li key={ex.nom} className="flex items-baseline gap-3 text-sm">
              <span className="text-ink flex-1 min-w-0 truncate">{ex.nom}</span>
              <span className="digits text-ink shrink-0">{seriesText(ex)}</span>
              {weight && <span className="digits text-muted shrink-0">{weight}</span>}
            </li>
          );
        })}
      </ul>

      {session.note && <p className="text-xs text-muted border-t border-line pt-2">{session.note}</p>}
    </div>
  );
}

function ExerciseView({ history, onChange }) {
  const names = useMemo(() => exerciseNames(history), [history]);
  const [selected, setSelected] = useState('');
  const [renaming, setRenaming] = useState(null);
  const [info, setInfo] = useState('');
  const current = names.includes(selected) ? selected : names[0] || '';
  const rows = useMemo(() => (current ? exerciseTimeline(history, current) : []), [history, current]);

  if (names.length === 0) return null;

  const confirmRename = () => {
    const target = (renaming || '').trim();
    const changed = renameExercise(current, target);
    setRenaming(null);
    if (changed) {
      setSelected(target);
      setInfo(`Renommé dans ${changed} séance${changed > 1 ? 's' : ''}`);
      onChange();
    } else {
      setInfo(target && target !== current ? 'Rien à renommer (nom déjà utilisé dans ces séances)' : '');
    }
    setTimeout(() => setInfo(''), 3000);
  };

  return (
    <div className="flex flex-col gap-4">
      {renaming === null ? (
        <div className="flex gap-2">
          <select className="field p-3 flex-1 min-w-0" value={current} onChange={(e) => setSelected(e.target.value)} aria-label="Exercice">
            {names.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
          <button type="button" className="btn btn-ghost text-sm shrink-0" onClick={() => setRenaming(current)}>
            Renommer
          </button>
        </div>
      ) : (
        <div className="card p-4 flex flex-col gap-3">
          <span className="eyebrow">Renommer « {current} »</span>
          <p className="text-xs text-muted">
            Si tu as renommé l’exercice dans ton programme, donne-lui ici le même nom pour garder son suivi.
          </p>
          <input
            className="field p-3 w-full"
            type="text"
            value={renaming}
            onChange={(e) => setRenaming(e.target.value)}
            aria-label="Nouveau nom"
            autoFocus
          />
          <div className="flex gap-2">
            <button type="button" className="btn btn-ghost flex-1" onClick={() => setRenaming(null)}>
              Annuler
            </button>
            <button type="button" className="btn btn-primary flex-1" onClick={confirmRename}>
              Renommer
            </button>
          </div>
        </div>
      )}
      {info && <p className="text-xs text-work text-center" aria-live="polite">{info}</p>}

      <div className="card divide-y divide-line">
        {rows.map((row) => {
          const trend = row.trend ? TREND[row.trend] : null;
          return (
            <div key={row.id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <div className="flex flex-col w-20 shrink-0">
                <span className="text-ink">{formatDate(row.date)}</span>
                {row.profil && <span className="text-[11px] text-muted truncate">{row.profil}</span>}
              </div>
              <span className="digits text-ink flex-1">
                {row.valeurs.join(' · ')}{row.unite === 's' ? ' s' : ''}
              </span>
              {row.kg !== null && row.kg !== 0 && <span className="digits text-muted shrink-0">{formatWeight(row.kg)}</span>}
              <span className={`w-4 text-center shrink-0 ${trend ? trend.className : ''}`} aria-label={row.trend || ''}>
                {trend ? trend.symbol : ''}
              </span>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted text-center">
        ▲ / ▼ : plus ou moins que la fois précédente (charge, sinon total de {rows[0]?.unite === 's' ? 'secondes' : 'reps'})
      </p>
    </div>
  );
}

const TABS = [
  { id: 'seances', label: 'Séances' },
  { id: 'exercices', label: 'Par exercice' },
  { id: 'sauvegarde', label: 'Sauvegarde' },
];

export default function HistoryPage() {
  const router = useRouter();
  const [history, setHistory] = useState([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [tab, setTab] = useState('seances');
  const [toDelete, setToDelete] = useState(null);

  useEffect(() => {
    setHistory(getHistory());
    setIsLoaded(true);
  }, []);

  const sessions = useMemo(() => [...history].reverse(), [history]);
  const reload = () => setHistory(getHistory());

  const goBack = () => {
    if (window.history.length > 1) router.back();
    else router.push('/');
  };

  const confirmDelete = () => {
    if (!toDelete) return;
    setHistory(deleteSession(toDelete.id));
    setToDelete(null);
  };

  return (
    <main className="flex min-h-dvh flex-col items-center bg-bg p-4 gap-6">
      <div className="w-full max-w-md flex items-center justify-between">
        <button type="button" className="p-3 -ml-3 text-muted" onClick={goBack} aria-label="Retour">
          <BackIcon />
        </button>
        <h1 className="display-name text-3xl text-ink">Historique</h1>
        <div className="w-9"></div>
      </div>

      <section className="w-full max-w-md flex flex-col gap-4 pb-8">
        <div className="grid grid-cols-3 gap-2" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`btn !px-2 text-sm ${tab === t.id ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab !== 'sauvegarde' && <BackupNotice history={history} />}

        {tab === 'sauvegarde' ? (
          <HistoryTools history={history} onChange={reload} />
        ) : isLoaded && history.length === 0 ? (
          <p className="text-muted text-sm text-center px-6 pt-4">
            Aucune séance enregistrée. En fin de séance, appuie sur « Enregistrer la séance ».
            Pour récupérer un ancien historique, va dans Sauvegarde.
          </p>
        ) : tab === 'seances' ? (
          sessions.map((s) => <SessionCard key={s.id} session={s} onDelete={setToDelete} />)
        ) : (
          <ExerciseView history={history} onChange={reload} />
        )}
      </section>

      {toDelete && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-label="Supprimer la séance">
          <div className="card p-6 w-full max-w-sm flex flex-col gap-4">
            <h2 className="display-name text-2xl text-center text-ink">Supprimer la séance</h2>
            <p className="text-center text-muted text-sm">
              Supprimer la séance du {formatDate(toDelete.date)}{toDelete.profil ? ` (${toDelete.profil})` : ''} ? Exporte ton JSON avant si tu veux la garder.
            </p>
            <div className="flex gap-2">
              <button type="button" className="btn btn-ghost flex-1" onClick={() => setToDelete(null)}>
                Annuler
              </button>
              <button type="button" className="btn btn-danger flex-1" onClick={confirmDelete}>
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
