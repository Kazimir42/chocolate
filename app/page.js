'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useWorkout, useProfiles } from './hooks';
import { getHistory, parseWeight } from './lib/history';
import { planProgramUpdate } from './lib/programUpdate';
import { dayTargets, logKey, currentSet } from './lib/today';
import { estimateMinutes } from './lib/progress';
import { getSettings, runMigration } from './lib/data';
import { syncSoon, syncNow, getSyncState } from './lib/sync';
import { isRestStep } from './lib/flattenSteps';
import { longDate, valuesLabel, loadLabel, shortDate } from './lib/format';
import { localDate } from './lib/history';
import { StepDisplay, ProgressInfo, CompletionScreen, RecordSession, LoadingScreen, Screen, SetAdjust, SkipIcon, PreviousIcon, RestartIcon, SoundOnIcon, SoundOffIcon } from './components';

const HINTS = {
  programme: () => 'Première fois : les valeurs du programme',
  egaliser: (t) => `Amène toutes les séries au niveau de la meilleure (dernière fois ${valuesLabel(t.last, t.unite)})`,
  plus: (t) => (t.unite === 's' ? '5 secondes de plus par série' : 'Une répétition de plus par série'),
  max: () => 'Haut de la fourchette atteint : monte la charge si tu peux',
};

/** Minutes since the workout started, against the maximum set in Réglages. */
function Elapsed({ startedAt, maxMinutes }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(id);
  }, []);
  if (!startedAt) return null;
  const minutes = Math.max(0, Math.floor((now - startedAt) / 60000));
  const over = maxMinutes && minutes >= maxMinutes;
  return (
    <span className={over ? 'text-danger' : 'text-muted'}>
      <span className={over ? '' : 'text-ink'}>{minutes} min</span>
      {maxMinutes ? ` / ${maxMinutes}` : ''}
    </span>
  );
}

export default function Home() {
  const { profiles, activeProfileId, loadProfile, replaceProfileSteps } = useProfiles();
  const activeProfile = profiles.find((p) => p.id === activeProfileId);

  const {
    steps,
    daySteps,
    log,
    logSet,
    startedAt,
    executionSteps,
    totalSteps,
    currentStep,
    nextStep,
    currentCycle,
    currentRound,
    currentExercise,
    totalExercises,
    isPristine,
    loadProgram,
    cyclesNumber,
    isEnded,
    isLoaded,
    isResting,
    durationMin,
    isRecorded,
    markRecorded,
    replaceSteps,
    timer,
    soundEnabled,
    toggleSound,
    handleTimerClick,
    skipStep,
    previousStep,
    restartWorkout,
  } = useWorkout();

  // End-of-workout recording form open or not (saved state lives in useWorkout)
  const [isEditingRecord, setIsEditingRecord] = useState(false);
  // "Mettre à jour la séance" offer for the session just recorded
  const [programUpdate, setProgramUpdate] = useState(null); // { steps, changes, applied }
  // "Commencer" was tapped: leave the home screen for the timer
  const [started, setStarted] = useState(false);
  const [settings, setSettings] = useState({ maxMinutes: 45 });

  // Two taps to stop a workout: the button sits next to the sound toggle
  const [confirmStop, setConfirmStop] = useState(false);
  const inSessionRef = useRef(false);

  useEffect(() => {
    runMigration();
    setSettings(getSettings());
    // Other device first: pull at launch, and show what came in — unless a
    // workout is already running on this one
    if (getSyncState().code) {
      syncNow().then((result) => {
        if (result.ok && (result.programChanged || result.added > 0) && !inSessionRef.current) window.location.reload();
      });
    }
  }, []);

  useEffect(() => {
    if (!confirmStop) return undefined;
    const id = setTimeout(() => setConfirmStop(false), 3000);
    return () => clearTimeout(id);
  }, [confirmStop]);

  const handleRecorded = (session) => {
    markRecorded();
    setIsEditingRecord(false);
    setProgramUpdate({ ...planProgramUpdate(steps, session), applied: false });
    syncSoon();
  };

  const applyProgramUpdate = () => {
    if (!programUpdate) return;
    replaceSteps(programUpdate.steps);
    if (activeProfileId) replaceProfileSteps(activeProfileId, programUpdate.steps);
    setProgramUpdate({ ...programUpdate, applied: true });
  };

  // Targets of the day, shown on the home screen before starting
  const targets = useMemo(
    () => (isLoaded ? dayTargets(steps, getHistory()) : []),
    // isRecorded is a trigger: history lives in localStorage, not in React state
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isLoaded, steps, isRecorded]
  );

  const handleSwitchProfile = (id) => {
    const profile = loadProfile(id);
    if (profile) loadProgram(profile.steps, profile.cyclesNumber);
  };

  const handleRestart = () => {
    setConfirmStop(false);
    setIsEditingRecord(false);
    setProgramUpdate(null);
    setStarted(false);
    restartWorkout();
  };

  const handleStart = () => {
    setStarted(true);
    handleTimerClick();
  };

  if (!isLoaded) {
    return <LoadingScreen />;
  }

  if (isEnded) {
    if (isEditingRecord && !isRecorded) {
      return (
        <main className="flex min-h-dvh flex-col items-center bg-bg">
          <RecordSession
            steps={daySteps}
            cyclesNumber={cyclesNumber}
            log={log}
            profile={activeProfile}
            durationMin={durationMin}
            onCancel={() => setIsEditingRecord(false)}
            onSaved={handleRecorded}
          />
        </main>
      );
    }
    return (
      <main className="flex min-h-dvh flex-col items-center bg-bg">
        <CompletionScreen
          onRestart={handleRestart}
          onRecord={() => setIsEditingRecord(true)}
          isSaved={isRecorded}
          update={programUpdate && { ...programUpdate, onApply: applyProgramUpdate }}
        />
      </main>
    );
  }

  // Home of the workout: pick the program, read the targets, start
  const inSession = started || !isPristine || timer.isRunning || timer.elapsed > 0;
  inSessionRef.current = inSession || isEnded;
  if (!inSession) {
    const estimate = estimateMinutes(executionSteps) * Math.max(1, cyclesNumber);
    const tooLong = settings.maxMinutes && estimate > settings.maxMinutes;
    return (
      <Screen eyebrow={longDate(localDate())} title="Séance">
        {profiles.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="eyebrow">Quelle séance aujourd’hui ?</p>
            <div className="flex flex-col gap-2">
              {profiles.map((p) => {
                const active = p.id === activeProfileId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={active}
                    className={`btn text-left flex items-center justify-between gap-3 ${active ? 'bg-work-soft border border-work text-ink' : 'btn-ghost'}`}
                    onClick={() => handleSwitchProfile(p.id)}
                  >
                    <span className="truncate">{p.name}</span>
                    {active && <span className="eyebrow !text-work shrink-0">Choisie</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {steps.length === 0 ? (
          <div className="card p-4 flex flex-col gap-3">
            <p className="text-sm text-muted">Le programme est vide pour l’instant.</p>
            <Link href="/steps" className="btn btn-primary text-center">
              Composer mon programme
            </Link>
          </div>
        ) : (
          <>
            <div className="card">
              <div className="flex items-baseline justify-between gap-3 px-3.5 pt-3.5 pb-2">
                <p className="eyebrow">Cible du jour</p>
                <p className={`text-[11px] ${tooLong ? 'text-danger' : 'text-muted'}`}>
                  ≈ {estimate} min{settings.maxMinutes ? ` · maximum ${settings.maxMinutes}` : ''}
                </p>
              </div>
              {targets.map((t, i) => (
                <div key={`${t.nom}-${i}`} className="flex flex-col gap-1 px-3.5 py-2.5 border-t border-line">
                  <div className="flex items-baseline gap-3">
                    <span className="text-[13px] text-ink flex-1 min-w-0 truncate">{t.nom}</span>
                    <span className="digits text-[15px] text-work shrink-0">{valuesLabel(t.values, t.unite)}</span>
                    <span className="digits text-[13px] text-muted shrink-0">{loadLabel(t.kg, 'sans charge')}</span>
                  </div>
                  <p className="text-[11px] leading-snug text-muted">
                    {HINTS[t.source](t)}
                    {t.lastDate && t.source !== 'egaliser' ? ` · dernière fois le ${shortDate(t.lastDate)} : ${valuesLabel(t.last, t.unite)}` : ''}
                  </p>
                </div>
              ))}
            </div>
            <button type="button" className="btn btn-primary text-lg py-4" onClick={handleStart}>
              Commencer la séance
            </button>
          </>
        )}

        <Link href="/libre" className="btn btn-ghost text-center">
          Noter une séance libre
        </Link>
        {steps.length === 0 && profiles.length === 0 && (
          <Link href="/reglages" className="text-[12px] text-muted underline underline-offset-2 text-center min-h-[44px] flex items-center justify-center">
            J’ai déjà un carnet sur un autre appareil
          </Link>
        )}
      </Screen>
    );
  }

  // Set to correct from the timer: the one being done (reps), or the one
  // just finished while resting
  const execIndex = currentRound - 1;
  let adjustStep = null;
  if (!isResting) {
    if (!currentStep?.duration) adjustStep = currentStep;
  } else {
    for (let i = execIndex - 1; i >= 0; i--) {
      if (!isRestStep(executionSteps[i])) {
        adjustStep = executionSteps[i];
        break;
      }
    }
  }
  const adjustKey = adjustStep ? logKey(currentCycle, adjustStep) : null;
  const adjustSet = adjustStep ? currentSet(log, currentCycle, adjustStep) : null;
  // Load shown under the exercise name: follows a correction made on an earlier set
  const shownKg = (step) => (step && !isRestStep(step) ? currentSet(log, currentCycle, step).kg : null);

  // The accent color encodes the state: orange = work, blue = rest
  const accentBg = isResting ? 'bg-rest' : 'bg-work';

  // Overall progress across the whole workout, including the running timer
  const stepFraction = currentStep?.duration
    ? Math.min(1, timer.elapsed / currentStep.duration)
    : 0;
  const totalUnits = Math.max(1, cyclesNumber * totalSteps);
  const doneUnits = (currentCycle - 1) * totalSteps + (currentRound - 1) + stepFraction;
  const progressPercent = Math.min(100, (doneUnits / totalUnits) * 100);

  // What comes after this step (falls back to the next cycle's first step)
  const upcoming = nextStep || (currentCycle < cyclesNumber ? executionSteps[0] : null);
  const upcomingLabel = nextStep ? 'Suivant' : upcoming ? `Suivant · cycle ${currentCycle + 1}` : 'Dernier effort';

  const hint = !timer.isRunning
    ? (timer.elapsed > 0 ? 'En pause · appuyez pour reprendre' : 'Appuyez pour démarrer')
    : (!currentStep?.duration ? 'Appuyez quand c’est fait' : null);

  return (
    <main className="flex h-dvh flex-col bg-bg overflow-hidden">
      {/* Current Step Section — the whole zone acts as the play/pause button.
          A div with role=button (not <button>) because it contains real buttons. */}
      <div
        role="button"
        tabIndex={0}
        className="flex-1 min-h-0 w-full cursor-pointer relative flex flex-col text-left select-none"
        onClick={handleTimerClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleTimerClick();
          }
        }}
        aria-label={timer.isRunning ? 'Pause' : 'Démarrer'}
      >
        {/* Header with actions and progress */}
        <div className="flex justify-between items-start p-4 w-full">
          <div className="flex gap-0">
            <button
              className="p-3 text-muted"
              onClick={(e) => {
                e.stopPropagation();
                if (confirmStop) handleRestart();
                else setConfirmStop(true);
              }}
              aria-label={confirmStop ? 'Confirmer : arrêter la séance' : 'Arrêter la séance et revenir à l’accueil'}
            >
              {confirmStop ? <span className="eyebrow !text-danger">Arrêter ?</span> : <RestartIcon />}
            </button>
            <button
              className="p-3 text-muted"
              onClick={(e) => {
                e.stopPropagation();
                toggleSound();
              }}
              aria-label={soundEnabled ? 'Couper le son' : 'Activer le son'}
            >
              {soundEnabled ? <SoundOnIcon /> : <SoundOffIcon />}
            </button>
          </div>

          <div className="flex flex-col items-end gap-1">
            <ProgressInfo
              currentExercise={currentExercise}
              totalExercises={totalExercises}
              currentCycle={currentCycle}
              totalCycles={cyclesNumber}
              profileName={activeProfile?.name}
            />
            <span className="font-mono text-xs">
              <Elapsed startedAt={startedAt} maxMinutes={settings.maxMinutes} />
            </span>
          </div>
        </div>

        {/* Central step display */}
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-6 px-4 w-full">
          <StepDisplay
            step={currentStep}
            remaining={timer.remaining}
            size="large"
            isRunning={timer.isRunning}
            weight={shownKg(currentStep)}
          />
          {adjustStep && (
            <SetAdjust
              title={isResting ? `Série faite · ${adjustStep.name}` : 'Ce que tu fais vraiment'}
              unite={adjustSet.unite}
              value={adjustSet.value}
              kg={adjustSet.kg}
              onChange={(entry) => logSet(adjustKey, entry, { value: adjustSet.value, kg: adjustSet.kg })}
            />
          )}
        </div>

        {/* Bottom bar: previous / hint / skip */}
        <div className="flex items-center justify-between px-4 pb-3 w-full">
          <button
            className="p-3 text-muted"
            onClick={(e) => {
              e.stopPropagation();
              previousStep();
            }}
            aria-label="Précédent"
          >
            <PreviousIcon />
          </button>
          <p className={`eyebrow transition-opacity ${hint ? 'opacity-100' : 'opacity-0'}`}>
            {hint || '·'}
          </p>
          <button
            className="p-3 text-muted"
            onClick={(e) => {
              e.stopPropagation();
              skipStep();
            }}
            aria-label="Passer"
          >
            <SkipIcon />
          </button>
        </div>

        {/* Workout progress bar */}
        <div className="w-full h-1 bg-line">
          <div
            className={`h-full ${accentBg}`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Next Step Section */}
      <div className="w-full bg-surface border-t border-line px-5 py-4 flex flex-col gap-2 shrink-0">
        <p className="eyebrow">{upcomingLabel}</p>
        {upcoming ? (
          <StepDisplay step={upcoming} remaining={null} size="small" weight={nextStep ? shownKg(upcoming) : parseWeight(upcoming?.weight)} />
        ) : (
          <p className="display-name text-2xl text-work">Fin de la séance</p>
        )}
      </div>
    </main>
  );
}
