/**
 * Great move detection (heuristic): the one move that keeps the position together.
 *
 * A move is great when it is the engine's first choice and the second-best line is much
 * worse for the mover: the gap in winning chances is at least `minWinGap` points. Measuring
 * the gap in winning chances (not centipawns) means a choice between +9 and +6 is not
 * "great", while the only move that holds a balanced position is.
 *
 * Excluded: forced moves (no alternative exists), moves out of check (forced responses,
 * often the only legal king move), obvious recaptures (a capture on the square the opponent
 * just moved to, which is usually the only sensible move anyway), and verdicts from searches
 * shallower than `minDepth`.
 *
 * Known limitations: needs MultiPV ≥ 2; only the two best lines are compared; with the time
 * cap a hard position may not reach `minDepth`, so its great move is missed.
 */
import type { EngineEvaluation } from '../types/analysis.ts';
import type { ChessMove } from '../types/chess.ts';
import type { ReviewConfig } from './config.ts';
import { sideToMoveWinPercent } from './evaluation.ts';

export interface GreatMoveInput {
  move: Pick<ChessMove, 'uci' | 'san'>;
  previousMove: Pick<ChessMove, 'uci'> | null;
  before: EngineEvaluation;
  forced: boolean;
  /** The mover was in check before the move. */
  inCheck: boolean;
}

export function isGreatMove(input: GreatMoveInput, config: ReviewConfig): boolean {
  const { move, previousMove, before, forced, inCheck } = input;
  const [best, second] = before.lines;
  if (forced || inCheck || !best || !second) return false;
  if (before.depth < config.great.minDepth) return false;
  if (best.moves[0] !== move.uci) return false;
  if (isRecapture(move, previousMove)) return false;

  const gap =
    sideToMoveWinPercent(best.score, config.evalCeilingCp) -
    sideToMoveWinPercent(second.score, config.evalCeilingCp);
  return gap >= config.great.minWinGap;
}

function isRecapture(
  move: Pick<ChessMove, 'uci' | 'san'>,
  previousMove: Pick<ChessMove, 'uci'> | null,
): boolean {
  if (!previousMove || !move.san.includes('x')) return false;
  return move.uci.slice(2, 4) === previousMove.uci.slice(2, 4);
}
