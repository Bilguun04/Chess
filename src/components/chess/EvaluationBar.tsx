import type { PositionScore } from '../../types/analysis.ts';
import { formatEvaluation } from '../../utils/format.ts';

interface EvaluationBarProps {
  /** Evaluation of the displayed position, or null while it is not analyzed yet. */
  score: PositionScore | null;
  orientation: 'white' | 'black';
}

/**
 * Vertical bar showing White's winning chances. White's share grows from the bottom
 * when the board is seen from White's side, and from the top when it is flipped.
 */
export function EvaluationBar({ score, orientation }: EvaluationBarProps) {
  const whitePercent = score?.winPercent ?? 50;
  const label = score ? formatEvaluation(score.score) : '';
  const whiteAhead = whitePercent >= 50;
  const whiteAtBottom = orientation === 'white';
  // The label sits at the end of the bar that belongs to the side that is ahead.
  const labelAtBottom = whiteAhead === whiteAtBottom;

  return (
    <div
      role="meter"
      aria-label="Evaluation"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(whitePercent)}
      aria-valuetext={
        score
          ? `${label} (White's winning chances ${String(Math.round(whitePercent))}%)`
          : 'Not analyzed yet'
      }
      className={`relative flex w-4 shrink-0 overflow-hidden rounded-sm bg-stone-800 ring-1 ring-stone-400 sm:w-6 ${
        whiteAtBottom ? 'flex-col-reverse' : 'flex-col'
      }`}
    >
      <div
        className="w-full bg-white transition-[height] duration-300 motion-reduce:transition-none"
        style={{ height: `${String(whitePercent)}%` }}
      />
      {score && (
        <span
          className={`absolute inset-x-0 text-center text-[9px] font-semibold leading-none sm:text-[11px] ${
            labelAtBottom ? 'bottom-1' : 'top-1'
          } ${whiteAhead ? 'text-stone-800' : 'text-stone-100'}`}
        >
          {label.replace(/^\+/, '')}
        </span>
      )}
    </div>
  );
}
