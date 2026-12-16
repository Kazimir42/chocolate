'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { getHistory, historyToJson, importSessions, recentSessions, sessionsToMarkdown, localDate, markExported, backupStatus } from '../lib/history';

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for browsers without the async clipboard API
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(area);
    return ok;
  }
}

/**
 * Share the file when the device can (iOS share sheet: Mail, Fichiers…),
 * otherwise download it.
 */
async function shareOrDownload(filename, content) {
  const file = new File([content], filename, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return 'partagé';
    } catch (e) {
      if (e?.name === 'AbortError') return null;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'téléchargé';
}

const DAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

export function formatDay(date) {
  const [y, m, d] = (date || '').split('-').map(Number);
  if (!y || !m || !d) return date;
  return `${DAYS[new Date(y, m - 1, d).getDay()]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}

/**
 * Warning shown when recorded sessions exist only on this phone.
 */
export function BackupNotice({ history }) {
  const { days, unsaved, needsBackup } = backupStatus(history);
  if (!needsBackup) return null;
  return (
    <p className="text-xs text-work border border-work/40 rounded-lg px-3 py-2">
      {days === null
        ? 'Jamais sauvegardé : ton historique n’existe que sur ce téléphone.'
        : `Dernière sauvegarde il y a ${days} jours · ${unsaved} séance${unsaved > 1 ? 's' : ''} non sauvegardée${unsaved > 1 ? 's' : ''}.`}{' '}
      Exporte le JSON.
    </p>
  );
}

/**
 * Programme page: a short summary and the way in to the history.
 */
export function HistoryPanel() {
  const [history, setHistory] = useState([]);

  useEffect(() => {
    setHistory(getHistory());
  }, []);

  const last = history[history.length - 1];

  return (
    <div className="card p-4 flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span className="eyebrow">Historique</span>
        <p className="text-sm text-ink">
          {history.length === 0
            ? 'Aucune séance enregistrée'
            : `${history.length} séance${history.length > 1 ? 's' : ''} · dernière ${formatDay(last.date)}${last.profil ? ` (${last.profil})` : ''}`}
        </p>
      </div>
      <BackupNotice history={history} />
      <Link href="/history" className="btn btn-ghost text-center">
        Voir l&apos;historique et sauvegarder
      </Link>
    </div>
  );
}

/**
 * History page, "Sauvegarde" tab: exports and import.
 */
export function HistoryTools({ history, onChange }) {
  const [message, setMessage] = useState('');
  const [, setTick] = useState(0);
  const fileInputRef = useRef(null);

  const flash = (text) => {
    setMessage(text);
    setTimeout(() => setMessage(''), 3000);
  };

  const exported = () => {
    markExported();
    setTick((t) => t + 1);
  };

  const { days } = backupStatus(history);

  const handleCopyMarkdown = async () => {
    const sessions = recentSessions(history, 7);
    if (sessions.length === 0) {
      flash('Aucune séance ces 7 derniers jours');
      return;
    }
    const ok = await copyText(sessionsToMarkdown(sessions));
    flash(ok ? `${sessions.length} séance(s) copiée(s)` : 'Copie impossible');
  };

  const handleExportJson = async () => {
    const result = await shareOrDownload(`seances-${localDate()}.json`, historyToJson(history));
    if (result) {
      exported();
      flash(`Fichier ${result}`);
    }
  };

  const handleCopyJson = async () => {
    const ok = await copyText(historyToJson(history));
    if (ok) exported();
    flash(ok ? 'JSON copié' : 'Copie impossible');
  };

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const sessions = Array.isArray(data) ? data : data?.seances;
      const added = importSessions(sessions);
      onChange?.();
      flash(`${added} séance(s) importée(s)`);
    } catch {
      flash('Fichier illisible');
    }
  };

  const empty = history.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-4 flex flex-col gap-3">
        <span className="eyebrow">Sauvegarder</span>
        <p className="text-xs text-muted">
          {days === null ? (empty ? 'Jamais exporté.' : 'Jamais exporté : ton historique n’existe que sur ce téléphone.') : days === 0 ? 'Dernier export aujourd’hui.' : `Dernier export il y a ${days} jour${days > 1 ? 's' : ''}.`}
          {' '}Le JSON contient tout l’historique : garde-le dans Fichiers ou envoie-le toi.
        </p>
        <button type="button" className="btn btn-primary disabled:opacity-40" onClick={handleExportJson} disabled={empty}>
          Exporter le JSON
        </button>
        <button type="button" className="btn btn-ghost text-sm disabled:opacity-40" onClick={handleCopyJson} disabled={empty}>
          Copier le JSON
        </button>
      </div>

      <div className="card p-4 flex flex-col gap-3">
        <span className="eyebrow">Pour Obsidian</span>
        <p className="text-xs text-muted">Les séances des 7 derniers jours, en Markdown.</p>
        <button type="button" className="btn btn-ghost disabled:opacity-40" onClick={handleCopyMarkdown} disabled={empty}>
          Copier en MD
        </button>
      </div>

      <div className="card p-4 flex flex-col gap-3">
        <span className="eyebrow">Restaurer</span>
        <p className="text-xs text-muted">Ajoute les séances d’un JSON exporté. Les séances déjà présentes ne sont pas doublées.</p>
        <button type="button" className="btn btn-ghost" onClick={() => fileInputRef.current?.click()}>
          Importer un JSON
        </button>
        <input ref={fileInputRef} type="file" accept="application/json,.json" className="hidden" onChange={handleImport} />
      </div>

      <p className={`text-xs text-center transition-opacity ${message ? 'text-work opacity-100' : 'opacity-0'}`} aria-live="polite">
        {message || '·'}
      </p>
    </div>
  );
}
