/**
 * Baseline move classification by centipawn loss (AGENTS.md, section 9).
 *
 * The thresholds are provisional and configurable; they are not Chess.com's algorithm.
 * Brilliant and great moves are detected separately (brilliant.ts, great.ts).
 */
import type { EngineEvaluation, EngineScore, MoveClassification } from '../types/analysis.ts';
import type { Color } from '../types/chess.ts';
import type { ReviewConfig } from './config.ts';
import { normalizeScore, scoreToCp, sideToMove } from './evaluation.ts';

export type BaseClassification = Exclude<MoveClassification, 'brilliant' | 'great'>;

export interface MoveScore {
  /** The played move is the engine's top choice. */
  isBest: boolean;
  /** Mover-perspective centipawns (clamped) of the best line and of the played move. */
  bestCp: number;
  playedCp: number;
  /** bestCp − playedCp, never negative; 0 for the engine's move. */
  cpLoss: number;
}

/**
 * Scores a played move against the engine's best line.
 *
 * Engine noise is reduced in three ways:
 *  - if the played move is one of the MultiPV lines, its score comes from the same search
 *    as the best line, instead of a separate search of the next position;
 *  - evaluations are clamped (mates count as the ceiling), so choosing a slower mate or
 *    going from +25 to +15 pawns is not punished;
 *  - a negative loss (the next search liked the move more) is reported as 0.
 */
export function scoreMove(
  uci: string,
  before: EngineEvaluation,
  after: EngineEvaluation,
  ceiling: number,
): MoveScore {
  const mover = sideToMove(before.fen);
  const best = before.lines[0];
  const reply = after.lines[0];
  if (!best || !reply) {
    throw new Error(`No engine evaluation for the position before or after ${uci}`);
  }

  const moverCp = (score: EngineScore, turn: Color): number => {
    const whiteCp = scoreToCp(normalizeScore(score, turn), ceiling);
    return mover === 'w' ? whiteCp : -whiteCp;
  };

  const bestCp = moverCp(best.score, mover);
  const sameSearchLine = before.lines.find((line) => line.moves[0] === uci);
  const playedCp = sameSearchLine
    ? moverCp(sameSearchLine.score, mover)
    : moverCp(reply.score, sideToMove(after.fen));

  const isBest = before.bestMove === uci;
  const cpLoss = isBest ? 0 : Math.max(0, bestCp - playedCp);
  return { isBest, bestCp, playedCp, cpLoss };
}

export function classifyByCpLoss(
  cpLoss: number,
  isBest: boolean,
  thresholds: ReviewConfig['cpLoss'],
): BaseClassification {
  if (isBest) return 'best';
  if (cpLoss <= thresholds.excellent) return 'excellent';
  if (cpLoss <= thresholds.good) return 'good';
  if (cpLoss <= thresholds.inaccuracy) return 'inaccuracy';
  if (cpLoss <= thresholds.mistake) return 'mistake';
  return 'blunder';
}

/** Display symbols (AGENTS.md, section 9). Classifications are always shown with text too. */
export const CLASSIFICATION_SYMBOLS: Record<MoveClassification, string> = {
  brilliant: '!!',
  great: '!',
  best: '★',
  excellent: '✓',
  good: '✓',
  inaccuracy: '?!',
  mistake: '?',
  blunder: '??',
};
