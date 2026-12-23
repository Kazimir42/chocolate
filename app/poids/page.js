'use client';

import { useMemo, useState } from 'react';
import { useData } from '../hooks';
import { weightTrend } from '../lib/progress';
import { addMeasure, deleteMeasure } from '../lib/data';
import { localDate } from '../lib/history';
import { syncSoon } from '../lib/sync';
import { fr, shortDate, longDate } from '../lib/format';
import { Screen, LoadingScreen } from '../components';

const W = 320;
const H = 150;
const PAD = { l: 34, r: 8, t: 10, b: 20 };

function Chart({ points }) {
  if (points.length < 2) return <p className="text-sm text-muted">La courbe apparaît à partir de deux pesées.</p>;
  const values = points.flatMap((p) => [p.kg, p.trend]);
  const min = Math.floor(Math.min(...values) - 0.5);
  const max = Math.ceil(Math.max(...values) + 0.5);
  const t0 = new Date(points[0].date).getTime();
  const t1 = new Date(points[points.length - 1].date).getTime();
  const x = (d) => PAD.l + ((new Date(d).getTime() - t0) / Math.max(1, t1 - t0)) * (W - PAD.l - PAD.r);
  const y = (kg) => PAD.t + ((max - kg) / Math.max(1, max - min)) * (H - PAD.t - PAD.b);
  const line = (key) => points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)} ${y(p[key]).toFixed(1)}`).join(' ');
  const ticks = [min, (min + max) / 2, max];
  const last = points[points.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Poids du ${shortDate(points[0].date)} au ${shortDate(last.date)} : dernière pesée ${fr(last.kg)} kg, tendance ${fr(last.trend)} kg`}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="#282C35" strokeWidth="1" />
          <text x={PAD.l - 6} y={y(t) + 3} textAnchor="end" fontSize="9" fill="#858B98">{fr(t)}</text>
        </g>
      ))}
      <path d={line('kg')} fill="none" stroke="#858B98" strokeWidth="1" strokeDasharray="2 3" />
      {points.map((p) => (
        <circle key={p.date} cx={x(p.date)} cy={y(p.kg)} r="2.5" fill="#858B98" />
      ))}
      <path d={line('trend')} fill="none" stroke="#FF5B24" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last.date)} cy={y(last.trend)} r="3.5" fill="#FF5B24" />
      <text x={PAD.l} y={H - 5} fontSize="9" fill="#858B98">{shortDate(points[0].date)}</text>
      <text x={W - PAD.r} y={H - 5} textAnchor="end" fontSize="9" fill="#858B98">{shortDate(last.date)}</text>
    </svg>
  );
}

export default function PoidsPage() {
  const { data, reload } = useData();
  const [date, setDate] = useState(() => localDate());
  const [kg, setKg] = useState('');

  const points = useMemo(() => (data ? weightTrend(data.measures) : []), [data]);
  if (!data) return <LoadingScreen />;

  const last = points[points.length - 1];
  const previous = points[points.length - 2];
  const valid = Number(String(kg).replace(',', '.')) > 0;

  const add = () => {
    addMeasure(date, kg);
    setKg('');
    reload();
    syncSoon();
  };
  const remove = (d) => {
    deleteMeasure(d);
    reload();
    syncSoon();
  };

  return (
    <Screen back={{ href: '/progres', label: 'Progrès' }} title="Poids du corps">
      <div className="grid grid-cols-2 gap-3">
        <div className="card p-3.5 flex flex-col gap-1.5">
          <p className="eyebrow">Dernière pesée</p>
          <p className="digits text-2xl text-ink">{last ? `${fr(last.kg)} kg` : '–'}</p>
          <p className="text-[11px] text-muted">{last ? longDate(last.date) : 'Aucune pesée'}</p>
        </div>
        <div className="card p-3.5 flex flex-col gap-1.5">
          <p className="eyebrow">Tendance</p>
          <p className="digits text-2xl text-work">{last ? `${fr(last.trend)} kg` : '–'}</p>
          <p className="text-[11px] text-muted">
            {previous ? `${last.trend - previous.trend >= 0 ? '+' : '−'}${fr(Math.abs(Math.round((last.trend - previous.trend) * 100) / 100))} kg depuis la pesée d’avant` : 'Moyenne des 4 dernières pesées'}
          </p>
        </div>
      </div>

      <section className="card p-3.5 flex flex-col gap-2">
        <Chart points={points} />
        <p className="text-[11px] text-muted">
          <span className="text-work">Trait orange</span> : moyenne des 4 dernières pesées. Points gris : chaque pesée.
        </p>
      </section>

      <section className="card p-3.5 flex flex-col gap-3">
        <p className="eyebrow">Ajouter une pesée</p>
        <div className="flex items-center gap-2">
          <input className="field p-2 digits flex-1 min-w-0" type="date" value={date} max={localDate()} onChange={(e) => setDate(e.target.value || localDate())} aria-label="Date de la pesée" />
          <input
            className="field w-24 p-2 text-center text-lg digits"
            type="text"
            inputMode="decimal"
            maxLength={6}
            placeholder="81,0"
            value={kg}
            onChange={(e) => setKg(e.target.value.replace(/[^0-9.,]/g, ''))}
            aria-label="Poids en kg"
          />
          <span className="text-sm text-muted">kg</span>
        </div>
        <button type="button" className="btn btn-primary disabled:opacity-40" disabled={!valid} onClick={add}>
          Enregistrer la pesée
        </button>
      </section>

      {points.length > 0 && (
        <section className="card">
          <p className="eyebrow px-3.5 pt-3.5 pb-2">Pesées</p>
          {[...points].reverse().map((p) => (
            <div key={p.date} className="flex items-center gap-3 px-3.5 border-t border-line min-h-[44px]">
              <span className="text-[12px] text-muted flex-1">{longDate(p.date)}</span>
              <span className="digits text-[13px] text-ink">{fr(p.kg)} kg</span>
              <button type="button" className="text-muted size-11 text-lg" onClick={() => remove(p.date)} aria-label={`Supprimer la pesée du ${shortDate(p.date)}`}>
                ×
              </button>
            </div>
          ))}
        </section>
      )}
    </Screen>
  );
}
