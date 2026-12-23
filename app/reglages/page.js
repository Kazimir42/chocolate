'use client';

import { useEffect, useRef, useState } from 'react';
import { useData } from '../hooks';
import { readAll, writeAll, toBackup, fromBackup, mergeData, saveSettings } from '../lib/data';
import { markExported, backupStatus, localDate } from '../lib/history';
import { getSyncState, setCode, newCode, formatCode, isValidCode, syncNow } from '../lib/sync';
import { fr, plural } from '../lib/format';
import { Screen, Row, LoadingScreen } from '../components';

function ago(ms) {
  if (!ms) return null;
  const min = Math.floor((Date.now() - ms) / 60000);
  if (min < 1) return 'à l’instant';
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  return `il y a ${plural(Math.floor(h / 24), 'jour')}`;
}

function SyncCard() {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  const [joining, setJoining] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => setState(getSyncState()), []);
  if (!state) return null;

  const run = async (label) => {
    setBusy(true);
    setMessage('');
    const result = await syncNow();
    setState(getSyncState());
    setBusy(false);
    if (!result.ok) return setMessage(result.error);
    if (result.programChanged) {
      // The program came from the other device: reload so every screen sees it
      window.location.reload();
      return;
    }
    setMessage(result.added > 0 ? `${label} · ${plural(result.added, 'séance')} récupérée${result.added > 1 ? 's' : ''}` : label);
  };

  const activate = () => {
    setState(setCode(newCode()));
    run('Synchro activée');
  };
  const join = () => {
    if (!isValidCode(typed)) return setMessage('Ce code n’est pas valide : 16 lettres et chiffres.');
    setState(setCode(typed));
    setJoining(false);
    setTyped('');
    run('Appareil relié');
  };
  const renew = () => {
    setState(setCode(newCode()));
    run('Nouveau code créé');
  };
  const stop = () => {
    setState(setCode(null));
    setMessage('Synchro arrêtée sur cet appareil. Tes données restent ici.');
  };

  return (
    <section className="card p-3.5 flex flex-col gap-3" aria-label="Synchronisation">
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow">Synchronisation</p>
        <span className={`text-[11px] ${state.code ? (state.error ? 'text-danger' : 'text-work') : 'text-muted'}`}>
          {state.code ? (state.error ? 'en attente' : state.lastSync ? `à jour · ${ago(state.lastSync)}` : 'jamais faite') : 'désactivée'}
        </span>
      </div>

      {state.code ? (
        <>
          <div className="flex flex-col gap-1">
            <p className="text-[11px] text-muted">Code de synchro</p>
            <p className="digits text-lg text-ink select-all break-all">{formatCode(state.code)}</p>
            <p className="text-[11px] leading-snug text-muted">
              Saisis ce code sur un autre appareil pour y retrouver tes séances. Qui a le code a accès au carnet : ne le partage pas.
            </p>
          </div>
          <button type="button" className="btn btn-primary disabled:opacity-40" disabled={busy} onClick={() => run('Synchronisé')}>
            {busy ? 'Synchronisation…' : 'Synchroniser maintenant'}
          </button>
          <div className="flex gap-2">
            <button type="button" className="btn btn-ghost flex-1 text-sm" disabled={busy} onClick={renew}>
              Changer de code
            </button>
            <button type="button" className="btn btn-ghost flex-1 text-sm" disabled={busy} onClick={stop}>
              Arrêter
            </button>
          </div>
        </>
      ) : joining ? (
        <>
          <input
            className="field p-3 text-lg digits uppercase"
            type="text"
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="XXXX-XXXX-XXXX-XXXX"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            aria-label="Code de synchro"
          />
          <div className="flex gap-2">
            <button type="button" className="btn btn-ghost flex-1" onClick={() => setJoining(false)}>
              Annuler
            </button>
            <button type="button" className="btn btn-primary flex-1" onClick={join}>
              Relier
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-[12px] leading-snug text-muted">
            Sans compte : un code aléatoire relie tes appareils et garde une copie en ligne. Sans synchro, tout reste sur ce téléphone.
          </p>
          <button type="button" className="btn btn-primary" onClick={activate}>
            Activer la synchro
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setJoining(true)}>
            J’ai déjà un code
          </button>
        </>
      )}
      {(message || state.error) && (
        <p className="text-[12px] text-muted" role="status">
          {message || state.error}
        </p>
      )}
    </section>
  );
}

export default function ReglagesPage() {
  const { data, reload } = useData();
  const fileRef = useRef(null);
  const [info, setInfo] = useState('');
  const [backup, setBackup] = useState(null);

  useEffect(() => {
    if (data) setBackup(backupStatus(data.history));
  }, [data]);

  if (!data) return <LoadingScreen />;

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(toBackup(readAll()), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chocolate-${localDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    markExported();
    setBackup(backupStatus(data.history));
    setInfo('Fichier exporté.');
  };

  const importJson = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const incoming = fromBackup(JSON.parse(await file.text()));
      if (!incoming) return setInfo('Ce fichier n’est pas un export de Chocolate.');
      const local = readAll();
      const merged = mergeData(local, incoming);
      writeAll(merged);
      reload();
      const added = merged.history.length - local.history.length;
      setInfo(added > 0 ? `${plural(added, 'séance')} ajoutée${added > 1 ? 's' : ''}.` : 'Rien de nouveau dans ce fichier.');
    } catch {
      setInfo('Fichier illisible.');
    }
  };

  const max = data.settings.maxMinutes;
  const setMax = (value) => {
    saveSettings({ maxMinutes: value });
    reload();
  };
  const toClassify = data.catalogue.filter((e) => e.aClasser).length;
  const lastWeight = data.measures[data.measures.length - 1];
  const days = backup?.days ?? null;

  return (
    <Screen title="Réglages">
      <SyncCard />

      <section className="card p-3.5 flex flex-col gap-3" aria-label="Sauvegarde">
        <p className="eyebrow">Mes données</p>
        <p className="text-[12px] leading-snug text-muted">
          Un fichier JSON avec tout le carnet : séances, pesées, programmes. C’est ce fichier que tu donnes à Claude pour ton suivi.
        </p>
        <button type="button" className="btn btn-ghost" onClick={exportJson}>
          Exporter en JSON
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
          Importer un fichier
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={importJson} aria-label="Fichier à importer" />
        <p className="text-[11px] text-muted" role="status">
          {info || (days === null ? 'Jamais exporté.' : days === 0 ? 'Dernier export aujourd’hui.' : `Dernier export il y a ${plural(days, 'jour')}.`)}
        </p>
      </section>

      <section className="card p-3.5 flex flex-col gap-3" aria-label="Durée maximale">
        <p className="eyebrow">Séance</p>
        <label className="flex items-center justify-between gap-3 min-h-[44px]">
          <span className="text-[13px] text-ink">Afficher une durée maximale</span>
          <input type="checkbox" className="size-5 accent-[#FF5B24]" checked={Boolean(max)} onChange={(e) => setMax(e.target.checked ? 45 : null)} />
        </label>
        {Boolean(max) && (
          <label className="flex items-center justify-between gap-3">
            <span className="text-[13px] text-ink">Durée maximale</span>
            <span className="flex items-center gap-2">
              <input
                className="field w-20 p-2 text-center text-lg digits"
                type="number"
                inputMode="numeric"
                min={5}
                max={240}
                value={max}
                onChange={(e) => setMax(Math.max(1, Math.min(240, Number(e.target.value) || 1)))}
                aria-label="Durée maximale en minutes"
              />
              <span className="text-sm text-muted">min</span>
            </span>
          </label>
        )}
        <p className="text-[11px] leading-snug text-muted">Pendant la séance, le temps écoulé passe en rouge une fois cette durée atteinte.</p>
      </section>

      <section className="card">
        <Row href="/poids">
          <span className="text-[13px] text-ink flex-1">Poids du corps</span>
          <span className="digits text-[13px] text-muted">{lastWeight ? `${fr(lastWeight.kg)} kg` : 'à saisir'}</span>
        </Row>
        <Row href="/catalogue" last>
          <span className="text-[13px] text-ink flex-1">Catalogue d’exercices</span>
          <span className={`text-[12px] ${toClassify ? 'text-rest' : 'text-muted'}`}>{toClassify ? `${toClassify} à classer` : data.catalogue.length}</span>
        </Row>
      </section>
    </Screen>
  );
}
