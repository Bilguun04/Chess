import type { MoveAnalysis, PositionScore } from '../../types/analysis.ts';
import type { ChessMove } from '../../types/chess.ts';
import { formatEvaluation, movePrefix } from '../../utils/format.ts';
import { uciLineToSan } from '../../utils/notation.ts';
import { CLASSIFICATION_META } from './classification-meta.ts';

interface MoveClassificationProps {
  /** The move that led to the displayed position, or null at the start. */
  move: ChessMove | null;
  /** Its review, or null while the analysis is not complete. */
  review: MoveAnalysis | null;
  /** Review of the next move: its "best move" is the engine's choice in this position. */
  nextReview: MoveAnalysis | null;
  /** Evaluation of the displayed position. */
  score: PositionScore | null;
  fen: string;
}

const LINE_PREVIEW_MOVES = 6;

/** Verdict on the displayed move and the engine's recommendation from this position. */
export function MoveClassification({
  move,
  review,
  nextReview,
  score,
  fen,
}: MoveClassificationProps) {
  const meta = review ? CLASSIFICATION_META[review.classification] : null;
  const engineLine = nextReview ? uciLineToSan(fen, nextReview.bestLine, LINE_PREVIEW_MOVES) : [];

  return (
    <section aria-label="Current move" aria-live="polite" className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {move ? (
          <span className="font-mono text-base font-semibold">
            {movePrefix(move.moveNumber, move.color)} {move.san}
          </span>
        ) : (
          <span className="text-base font-semibold">Starting position</span>
        )}
        {meta && (
          <span className={`rounded px-2 py-0.5 text-xs font-semibold ${meta.badge}`}>
            {meta.symbol} {meta.label}
          </span>
        )}
        {score && (
          <span className="ml-auto font-mono text-stone-600" title="Evaluation (White's view)">
            {formatEvaluation(score.score)}
          </span>
        )}
      </div>

      {review && <p className="text-stone-700">{verdict(review)}</p>}

      {nextReview?.bestMoveSan && (
        <p className="text-stone-700">
          <span className="font-semibold text-cyan-800">Engine:</span>{' '}
          <span className="font-mono">{engineLine.join(' ') || nextReview.bestMoveSan}</span>
        </p>
      )}
    </section>
  );
}

function verdict(review: MoveAnalysis): string {
  if (review.forced) return 'The only legal move.';
  switch (review.classification) {
    case 'brilliant':
      return 'A sound sacrifice, and the best move.';
    case 'great':
      return 'The only good move in this position.';
    case 'best':
      return "The engine's top choice.";
    default: {
      const best = review.bestMoveSan;
      if (review.cpLoss === 0) {
        return best ? `Just as good as the engine's choice, ${best}.` : 'As good as the best move.';
      }
      const pawns = (review.cpLoss / 100).toFixed(2);
      return best ? `${pawns} pawns worse than ${best}.` : `Loses ${pawns} pawns.`;
    }
  }
}
