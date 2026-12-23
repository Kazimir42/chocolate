'use client';

import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { STORAGE_KEYS, DEFAULT_CYCLES_NUMBER } from '../lib/constants';
import { getStorageItem, getStorageNumber, setStorageItem } from '../lib/storage';
import { flattenSteps, migrateSteps, isRestStep } from '../lib/flattenSteps';
import { getHistory } from '../lib/history';
import { applyTargets } from '../lib/today';
import { useTimer } from './useTimer';
import { useSound } from './useSound';
import { useWakeLock } from './useWakeLock';

/**
 * Hook to manage the entire workout session.
 *
 * The session position (step index, cycle, elapsed time) is persisted to
 * localStorage on every change, so navigating to the edit page, reloading,
 * or a screen lock never loses the current spot in the workout.
 *
 * @returns {Object} Workout state and controls
 */
// A finished, unrecorded workout is kept this long across reloads
const ENDED_TTL_MS = 12 * 60 * 60 * 1000;
// Longer than this, the measured duration is surely wrong
const MAX_DURATION_MIN = 180;

export function useWorkout() {
  const [steps, setSteps] = useState([]);
  const [cyclesNumber, setCyclesNumber] = useState(DEFAULT_CYCLES_NUMBER);
  const [currentExecIndex, setCurrentExecIndex] = useState(0);
  const [currentCycle, setCurrentCycle] = useState(1);
  const [isEnded, setIsEnded] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [shouldAutoStart, setShouldAutoStart] = useState(false);
  // When the workout was first started, to measure its real duration
  const [startedAt, setStartedAt] = useState(null);
  const [durationMin, setDurationMin] = useState(null);
  // Finished workout already saved in the history
  const [isRecorded, setIsRecorded] = useState(false);
  // What was really done, set by set: { [logKey]: { value, kg } }
  const [log, setLog] = useState({});

  const { play: playSound, unlock: unlockSound, soundEnabled, toggleSound } = useSound('/sounds/1081.mp3');
  const { requestWakeLock } = useWakeLock();

  // Guard against rapid clicks causing exercise skips
  const isNavigating = useRef(false);
  // Session state to restore once the timer exists
  const pendingResumeRef = useRef(null);

  // Flatten steps for execution (supersets/sets → individual exercises + rests)
  // The program with today's targets (one more rep, same load as last time…).
  // History lives in localStorage: recomputed when the program changes or a
  // session is recorded.
  const daySteps = useMemo(
    () => (isLoaded ? applyTargets(steps, getHistory()) : steps),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [steps, isLoaded, isRecorded]
  );
  const executionSteps = useMemo(() => flattenSteps(daySteps), [daySteps]);
  const totalSteps = executionSteps.length;

  // Derive current and next step from execution index
  const currentStep = executionSteps[currentExecIndex] || null;
  const nextStep = executionSteps[currentExecIndex + 1] || null;
  const currentRound = currentExecIndex + 1;
  const isResting = isRestStep(currentStep);

  // "Exercice 2/5": counts the program's exercises (not sets nor rests)
  const exerciseIndexes = useMemo(
    () => steps.map((s, i) => (isRestStep(s) ? null : i)).filter((i) => i !== null),
    [steps]
  );
  const totalExercises = exerciseIndexes.length;
  const currentExercise = Math.max(
    1,
    exerciseIndexes.filter((i) => i <= (currentStep?._stepIndex ?? 0)).length
  );
  const isPristine = !isEnded && currentExecIndex === 0 && currentCycle === 1;

  // Handle round completion
  const handleRoundComplete = useCallback(() => {
    if (isNavigating.current) return;
    isNavigating.current = true;

    if (currentExecIndex < totalSteps - 1) {
      // Move to next step
      setCurrentExecIndex((prev) => prev + 1);
      setShouldAutoStart(true);
    } else {
      // End of cycle
      if (currentCycle >= cyclesNumber) {
        setIsEnded(true);
      } else {
        setCurrentExecIndex(0);
        setCurrentCycle((prev) => prev + 1);
        setShouldAutoStart(true);
      }
    }
  }, [currentExecIndex, totalSteps, currentCycle, cyclesNumber]);

  const timer = useTimer({
    targetDuration: currentStep?.duration || null,
    onComplete: handleRoundComplete,
  });

  // Load data + saved session from localStorage
  useEffect(() => {
    const savedSteps = migrateSteps(getStorageItem(STORAGE_KEYS.STEPS, []));
    const savedCycles = getStorageNumber(STORAGE_KEYS.CYCLES_NUMBER, DEFAULT_CYCLES_NUMBER);
    const flat = flattenSteps(applyTargets(savedSteps, getHistory()));
    const session = getStorageItem(STORAGE_KEYS.SESSION, null);

    let execIndex = 0;
    let cycle = 1;
    // A finished workout is kept until it is recorded or restarted, so the
    // end screen survives a reload (iOS kills backgrounded PWAs). It is
    // dropped after 12 h, or when another profile was picked meanwhile
    // (the recording form would list the wrong exercises).
    const activeProfileId = getStorageItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, null);
    const keepEnded = session?.ended
      && !session.recorded
      && Date.now() - (session.savedAt ?? 0) < ENDED_TTL_MS
      && (session.profileId ?? null) === activeProfileId;
    if (keepEnded) {
      setIsEnded(true);
      setStartedAt(session.startedAt ?? null);
      setDurationMin(session.durationMin ?? null);
    } else if (session?.startedAt && !session.ended) {
      setStartedAt(session.startedAt);
    }
    if (session && !session.ended && flat.length > 0) {
      execIndex = Math.min(Math.max(0, session.execIndex ?? 0), flat.length - 1);
      cycle = Math.min(Math.max(1, session.cycle ?? 1), Math.max(1, savedCycles));
      let elapsed = session.elapsed ?? 0;
      if (session.isRunning && session.savedAt) {
        // Time kept flowing while the app was away — catch up
        elapsed += Math.floor((Date.now() - session.savedAt) / 1000);
      }
      pendingResumeRef.current = { elapsed, isRunning: Boolean(session.isRunning) };
    }

    if (keepEnded || (session && !session.ended)) setLog(getStorageItem(STORAGE_KEYS.LOG, {}) || {});
    setSteps(savedSteps);
    setCyclesNumber(savedCycles);
    setCurrentExecIndex(execIndex);
    setCurrentCycle(cycle);
    setIsLoaded(true);
  }, []);

  // Restore the timer state of a saved session
  useEffect(() => {
    if (!isLoaded || !pendingResumeRef.current) return;
    const { elapsed, isRunning } = pendingResumeRef.current;
    pendingResumeRef.current = null;
    if (isRunning) {
      timer.startFrom(elapsed);
    } else if (elapsed > 0) {
      timer.hydrate(elapsed);
    }
  }, [isLoaded, timer]);

  // Persist session position on every change
  useEffect(() => {
    if (!isLoaded) return;
    if (isEnded) {
      // Once recorded there is nothing left to keep: next launch starts fresh
      setStorageItem(STORAGE_KEYS.SESSION, isRecorded ? null : {
        ended: true,
        startedAt,
        durationMin,
        profileId: getStorageItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, null),
        savedAt: Date.now(),
      });
      return;
    }
    setStorageItem(STORAGE_KEYS.SESSION, {
      execIndex: currentExecIndex,
      cycle: currentCycle,
      elapsed: timer.elapsed,
      isRunning: timer.isRunning,
      savedAt: Date.now(),
      startedAt,
    });
  }, [isLoaded, isEnded, isRecorded, durationMin, currentExecIndex, currentCycle, timer.elapsed, timer.isRunning, startedAt]);

  // Persist the log with the session
  useEffect(() => {
    if (isLoaded) setStorageItem(STORAGE_KEYS.LOG, log);
  }, [isLoaded, log]);

  // `planned` fills what was never touched; two quick taps both land
  const logSet = useCallback((key, entry, planned = {}) => {
    if (!key) return;
    setLog((prev) => ({ ...prev, [key]: { ...planned, ...prev[key], ...entry } }));
  }, []);

  // Start the workout clock the first time the timer runs
  useEffect(() => {
    if (isLoaded && timer.isRunning && !startedAt) {
      setStartedAt(Date.now());
    }
  }, [isLoaded, timer.isRunning, startedAt]);

  // Freeze the real duration when the workout ends. A workout left open and
  // finished another day gives an absurd duration: leave it empty instead.
  useEffect(() => {
    if (isEnded && startedAt && durationMin === null) {
      const minutes = Math.max(1, Math.round((Date.now() - startedAt) / 60000));
      if (minutes <= MAX_DURATION_MIN) setDurationMin(minutes);
    }
  }, [isEnded, startedAt, durationMin]);

  // Release navigation guard after state has settled
  useEffect(() => {
    isNavigating.current = false;
  }, [currentExecIndex, currentCycle]);

  // Handle auto-start after step change — always from zero.
  // The whistle marks the START of each new step (rest over → go, exercise
  // over → rest), which is the only moment it's actually useful.
  useEffect(() => {
    if (shouldAutoStart && currentStep) {
      playSound();
      timer.startFrom(0);
      setShouldAutoStart(false);
    }
  }, [shouldAutoStart, currentStep, timer, playSound]);

  // Authorize audio + keep the screen awake; must run inside a user gesture
  const primeDevice = useCallback(() => {
    unlockSound();
    requestWakeLock();
  }, [unlockSound, requestWakeLock]);

  // Handle click on timer area
  const handleTimerClick = useCallback(() => {
    primeDevice();
    const hasNoTimer = !currentStep?.duration || currentStep.duration === '';

    if (hasNoTimer) {
      if (!timer.isRunning) {
        timer.start();
      } else {
        handleRoundComplete();
      }
    } else {
      timer.toggle();
    }
  }, [currentStep, timer, handleRoundComplete, primeDevice]);

  // Skip current step
  const skipStep = useCallback(() => {
    primeDevice();
    timer.reset();
    handleRoundComplete();
  }, [timer, handleRoundComplete, primeDevice]);

  // Go to previous step
  const previousStep = useCallback(() => {
    if (isNavigating.current) return;
    isNavigating.current = true;

    primeDevice();
    timer.reset();

    if (currentExecIndex > 0) {
      setCurrentExecIndex((prev) => prev - 1);
    } else if (currentCycle > 1) {
      setCurrentExecIndex(totalSteps - 1);
      setCurrentCycle((prev) => prev - 1);
    } else {
      isNavigating.current = false;
    }
  }, [timer, currentExecIndex, currentCycle, totalSteps, primeDevice]);

  // Restart workout from beginning
  const restartWorkout = useCallback(() => {
    isNavigating.current = false;
    primeDevice();
    timer.reset();
    setCurrentExecIndex(0);
    setCurrentCycle(1);
    setIsEnded(false);
    setStartedAt(null);
    setDurationMin(null);
    setIsRecorded(false);
    setLog({});
  }, [timer, primeDevice]);

  const markRecorded = useCallback(() => setIsRecorded(true), []);

  // New targets for the same program (after "Mettre à jour la séance"):
  // the current screen stays as it is, the next run uses the new steps
  const replaceSteps = useCallback((newSteps) => {
    const migrated = migrateSteps(newSteps || []);
    setSteps(migrated);
    setStorageItem(STORAGE_KEYS.STEPS, migrated);
  }, []);

  // Switch to another program (profile) before starting
  const loadProgram = useCallback((newSteps, newCycles) => {
    isNavigating.current = false;
    timer.reset();
    setSteps(migrateSteps(newSteps || []));
    setCyclesNumber(Math.max(1, newCycles || DEFAULT_CYCLES_NUMBER));
    setCurrentExecIndex(0);
    setCurrentCycle(1);
    setIsEnded(false);
    setStartedAt(null);
    setDurationMin(null);
    setIsRecorded(false);
    setLog({});
  }, [timer]);

  return {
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
  };
}
