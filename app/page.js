'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useWorkout, useProfiles } from './hooks';
import { getHistory, lastWeights, weightForStep } from './lib/history';
import { planProgramUpdate } from './lib/programUpdate';
import { StepDisplay, ProgressInfo, CompletionScreen, RecordSession, LoadingScreen, ListIcon, SkipIcon, PreviousIcon, RestartIcon, SoundOnIcon, SoundOffIcon } from './components';

export default function Home() {
  const { profiles, activeProfileId, loadProfile, replaceProfileSteps } = useProfiles();
  const activeProfile = profiles.find((p) => p.id === activeProfileId);

  const {
    steps,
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

  const handleRecorded = (session) => {
    markRecorded();
    setIsEditingRecord(false);
    setProgramUpdate({ ...planProgramUpdate(steps, session), applied: false });
  };

  const applyProgramUpdate = () => {
    if (!programUpdate) return;
    replaceSteps(programUpdate.steps);
    if (activeProfileId) replaceProfileSteps(activeProfileId, programUpdate.steps);
    setProgramUpdate({ ...programUpdate, applied: true });
  };

  // Weight to show for each exercise: last recorded, else the config one.
  // Recomputed after a save so the next round shows the new weights.
  const weights = useMemo(
    () => (isLoaded ? lastWeights(getHistory(), activeProfileId) : new Map()),
    // isRecorded is a trigger: history lives in localStorage, not in React state
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isLoaded, activeProfileId, isRecorded]
  );

  // Pick the workout from the home screen, as long as it hasn't started
  const canSwitchProfile = isPristine && !timer.isRunning && timer.elapsed === 0 && profiles.length > 1;
  const handleSwitchProfile = (id) => {
    const profile = loadProfile(id);
    if (profile) loadProgram(profile.steps, profile.cyclesNumber);
  };

  const handleRestart = () => {
    setIsEditingRecord(false);
    setProgramUpdate(null);
    restartWorkout();
  };

  if (!isLoaded) {
    return <LoadingScreen />;
  }

  if (steps.length === 0) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center bg-bg p-4 gap-6 text-center">
        <h1 className="display-name text-4xl text-ink">Aucun exercice</h1>
        <p className="text-muted text-sm">Le programme est vide pour l&apos;instant.</p>
        <Link href="/steps" className="btn btn-primary">
          Configurer mon programme
        </Link>
      </main>
    );
  }

  if (isEnded) {
    if (isEditingRecord && !isRecorded) {
      return (
        <main className="flex min-h-dvh flex-col items-center bg-bg">
          <RecordSession
            steps={steps}
            cyclesNumber={cyclesNumber}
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
            <Link
              className="p-3 text-muted"
              href="/steps"
              onClick={(e) => e.stopPropagation()}
              aria-label="Programme"
            >
              <ListIcon />
            </Link>
            <button
              className="p-3 text-muted"
              onClick={(e) => {
                e.stopPropagation();
                handleRestart();
              }}
              aria-label="Recommencer"
            >
              <RestartIcon />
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
            {canSwitchProfile && (
              <select
                className="field eyebrow !text-ink py-1.5 pl-2 pr-1 max-w-[11rem]"
                value={activeProfileId || ''}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
                onChange={(e) => handleSwitchProfile(e.target.value)}
                aria-label="Choisir la séance"
              >
                {!activeProfileId && <option value="">Séance</option>}
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            )}
            <ProgressInfo
              currentExercise={currentExercise}
              totalExercises={totalExercises}
              currentCycle={currentCycle}
              totalCycles={cyclesNumber}
              profileName={canSwitchProfile ? null : activeProfile?.name}
            />
          </div>
        </div>

        {/* Central step display */}
        <div className="flex-1 min-h-0 flex items-center justify-center px-4 w-full">
          <StepDisplay
            step={currentStep}
            remaining={timer.remaining}
            size="large"
            isRunning={timer.isRunning}
            weight={weightForStep(currentStep, weights)}
          />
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
          <StepDisplay step={upcoming} remaining={null} size="small" weight={weightForStep(upcoming, weights)} />
        ) : (
          <p className="display-name text-2xl text-work">Fin de la séance</p>
        )}
      </div>
    </main>
  );
}
