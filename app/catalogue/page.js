'use client';

import { useState } from 'react';
import { useData } from '../hooks';
import { GROUPS, LOADS, updateEntry } from '../lib/catalogue';
import { readAll, writeAll, renameInData } from '../lib/data';
import { syncSoon } from '../lib/sync';
import { Screen, LoadingScreen } from '../components';

function Entry({ entry, onChange }) {
  const [name, setName] = useState(entry.nom);
  const [error, setError] = useState('');

  const rename = () => {
    const target = name.trim();
    if (!target || target === entry.nom) return setName(entry.nom);
    const next = renameInData(readAll(), entry.nom, target);
    if (!next) {
      setError('Ce nom est déjà pris par un autre exercice.');
      return setName(entry.nom);
    }
    setError('');
    writeAll(next);
    onChange();
  };

  const patch = (field, value) => {
    updateEntry(entry.id, { [field]: value || null });
    onChange();
  };

  return (
    <div className="card p-3.5 flex flex-col gap-2.5">
      <input
        className="field p-2.5 text-[15px] w-full"
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={rename}
        aria-label={`Nom de l’exercice ${entry.nom}`}
      />
      {error && <p className="text-[11px] text-danger">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <select className={`field p-2.5 text-[13px] min-h-[44px] ${entry.groupe ? '' : '!border-rest'}`} value={entry.groupe || ''} onChange={(e) => patch('groupe', e.target.value)} aria-label={`Groupe musculaire de ${entry.nom}`}>
          <option value="">Groupe à choisir</option>
          {GROUPS.map((g) => (
            <option key={g.id} value={g.id}>{g.label}</option>
          ))}
        </select>
        <select className="field p-2.5 text-[13px] min-h-[44px]" value={entry.charge || ''} onChange={(e) => patch('charge', e.target.value)} aria-label={`Type de charge de ${entry.nom}`}>
          <option value="">Type de charge</option>
          {LOADS.map((l) => (
            <option key={l.id} value={l.id}>{l.label}</option>
          ))}
        </select>
      </div>
    </div>
  );
}

export default function CataloguePage() {
  const { data, reload } = useData();
  if (!data) return <LoadingScreen />;

  const sorted = [...data.catalogue].sort((a, b) => Number(b.aClasser) - Number(a.aClasser) || a.nom.localeCompare(b.nom, 'fr'));
  const toClassify = sorted.filter((e) => e.aClasser).length;
  const changed = () => {
    reload();
    syncSoon();
  };

  return (
    <Screen back={{ href: '/reglages', label: 'Réglages' }} title="Catalogue">
      <p className="text-[12px] leading-snug text-muted">
        Tes exercices. Le groupe musculaire sert au compte des séries par muscle. Renommer ici change le nom partout : programme et séances passées.
      </p>
      {toClassify > 0 && <p className="text-[12px] text-rest">{toClassify} à classer, en premier dans la liste.</p>}
      {sorted.length === 0 && <p className="text-sm text-muted">Aucun exercice pour l’instant.</p>}
      {sorted.map((entry) => (
        <Entry key={`${entry.id}-${entry.nom}`} entry={entry} onChange={changed} />
      ))}
    </Screen>
  );
}
