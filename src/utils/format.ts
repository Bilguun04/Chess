import type { NormalizedScore } from '../types/analysis.ts';
import type { Color } from '../types/chess.ts';

/**
 * Evaluation as shown to the user, from White's point of view: "+1.3", "-0.4", "0.0",
 * "M3" (White mates in 3), "-M2" (Black mates in 2), or the result once a side is mated.
 */
export function formatEvaluation(score: NormalizedScore): string {
  if (score.kind === 'mate') {
    if (score.moves === 0) return score.winner === 'w' ? '1-0' : '0-1';
    return `${score.winner === 'w' ? '' : '-'}M${String(score.moves)}`;
  }
  const pawns = score.cp / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

/** Accuracy with one decimal, or an em dash when the player made no moves. */
export function formatAccuracy(accuracy: number | null): string {
  return accuracy === null ? '—' : accuracy.toFixed(1);
}

/** "12." for White's move, "12..." for Black's. */
export function movePrefix(moveNumber: number, color: Color): string {
  return `${String(moveNumber)}${color === 'w' ? '.' : '...'}`;
}

/** Splits a UCI move ("e7e8q") into its from and to squares. */
export function uciSquares(uci: string): { from: string; to: string } {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4) };
}
