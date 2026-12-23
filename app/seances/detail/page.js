'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useData, useQueryParam } from '../../hooks';
import { deleteSession } from '../../lib/history';
import { sessionSets } from '../../lib/progress';
import { syncSoon } from '../../lib/sync';
import { fr, longDate, plural } from '../../lib/format';
import { Screen, LoadingScreen } from '../../components';

function chip(ex, s) {
  const value = ex.unite === 's' ? `${s.secondes ?? 0} s` : `${s.reps ?? 0}`;
  return s.kg ? `${value} × ${fr(s.kg)} kg` : value;
}

export default function SeanceDetailPage() {
  const router = useRouter();
  const { data } = useData();
  const id = useQueryParam('id');
  const [confirming, setConfirming] = useState(false);

  if (!data || id === undefined) return <LoadingScreen />;
  const session = data.history.find((s) => s.id === id);
  if (!session) {
    return (
      <Screen back={{ href: '/seances', label: 'Séances passées' }} title="Séance">
        <p className="text-sm text-muted">Séance introuvable.</p>
      </Screen>
    );
  }

  const remove = () => {
    deleteSession(session.id);
    syncSoon();
    router.push('/seances');
  };

  return (
    <Screen
      back={{ href: '/seances', label: 'Séances passées' }}
      eyebrow={`${longDate(session.date)}${session.heure ? ` · ${session.heure}` : ''}`}
      title={session.profil || (session.libre ? 'Séance libre' : 'Séance')}
    >
      <p className="text-[12px] text-muted">
        {plural((session.exercices || []).length, 'exercice')} · {plural(sessionSets(session), 'série')}
        {session.duree_min ? ` · ${session.duree_min} min` : ''}
      </p>

      {(session.exercices || []).map((ex) => (
        <Link key={ex.nom} href={`/exercice?nom=${encodeURIComponent(ex.nom)}`} className="card p-3.5 flex flex-col gap-2.5">
          <span className="text-[14px] text-ink">{ex.nom}</span>
          <span className="flex flex-wrap gap-1.5">
            {(ex.series || []).map((s, i) => (
              <span key={i} className="digits text-[12px] text-ink bg-raised border border-line rounded-md px-2 py-1">
                {chip(ex, s)}
              </span>
            ))}
          </span>
        </Link>
      ))}

      {session.note && <p className="card p-3.5 text-[13px] text-muted">{session.note}</p>}

      {confirming ? (
        <div className="card p-3.5 flex flex-col gap-3">
          <p className="text-sm text-ink">Supprimer cette séance ? Elle disparaîtra aussi des records et des écarts.</p>
          <div className="flex gap-2">
            <button type="button" className="btn btn-ghost flex-1" onClick={() => setConfirming(false)}>
              Annuler
            </button>
            <button type="button" className="btn btn-danger flex-1" onClick={remove}>
              Supprimer
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <Link href={`/libre?id=${session.id}`} className="btn btn-ghost flex-1 text-center">
            Modifier
          </Link>
          <button type="button" className="btn btn-danger flex-1" onClick={() => setConfirming(true)}>
            Supprimer
          </button>
        </div>
      )}
    </Screen>
  );
}
