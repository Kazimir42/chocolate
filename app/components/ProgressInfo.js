/**
 * Display current round and cycle progress
 */
export function ProgressInfo({ currentExercise, totalExercises, currentCycle, totalCycles, profileName }) {
  return (
    <div className="flex flex-col items-end gap-0.5 font-mono text-xs">
      {profileName && (
        <span className="eyebrow text-ink">{profileName}</span>
      )}
      <span className="text-muted">
        Exercice <span className="text-ink">{currentExercise}/{totalExercises}</span>
      </span>
      {totalCycles > 1 && (
        <span className="text-muted">
          Cycle <span className="text-ink">{currentCycle}/{totalCycles}</span>
        </span>
      )}
    </div>
  );
}
