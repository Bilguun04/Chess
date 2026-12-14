/**
 * Evaluation normalization: converts side-to-move engine scores into White's perspective,
 * and centipawns into winning chances.
 *
 * The winning-chances curve and the ±1000 cp ceiling follow Lichess (scalachess,
 * MIT licensed: https://github.com/lichess-org/scalachess, `eval.scala`), whose constant
 * was fitted to game outcomes (https://github.com/lichess-org/lila/pull/11148).
 */
import type { EngineScore, NormalizedScore } from '../types/analysis.ts';
import type { Color } from '../types/chess.ts';

const WIN_CURVE_MULTIPLIER = -0.00368208;

/** Converts a UCI score (side to move's perspective) into White's perspective. */
export function normalizeScore(score: EngineScore, turn: Color): NormalizedScore {
  if (score.kind === 'cp') {
    return { kind: 'cp', cp: turn === 'w' ? score.value : -score.value };
  }
  // Positive: the side to move mates. Zero or negative: the side to move gets mated.
  const winner: Color = score.value > 0 ? turn : opposite(turn);
  return { kind: 'mate', winner, moves: Math.abs(score.value) };
}

/** White-perspective centipawns, clamped to ±ceiling; mates count as ±ceiling. */
export function scoreToCp(score: NormalizedScore, ceiling: number): number {
  if (score.kind === 'mate') return score.winner === 'w' ? ceiling : -ceiling;
  return Math.max(-ceiling, Math.min(ceiling, score.cp));
}

/** White's winning chances (0–100) for a White-perspective centipawn value. */
export function winPercentFromCp(cp: number, ceiling: number): number {
  const clamped = Math.max(-ceiling, Math.min(ceiling, cp));
  const chances = 2 / (1 + Math.exp(WIN_CURVE_MULTIPLIER * clamped)) - 1;
  return 50 + 50 * chances;
}

export function winPercent(score: NormalizedScore, ceiling: number): number {
  return winPercentFromCp(scoreToCp(score, ceiling), ceiling);
}

/** Converts White-perspective values to the perspective of `color`. */
export function forMover(
  value: { cp: number; winPercent: number },
  color: Color,
): { cp: number; winPercent: number } {
  return color === 'w' ? value : { cp: -value.cp, winPercent: 100 - value.winPercent };
}

export function sideToMove(fen: string): Color {
  const turn = fen.split(' ')[1];
  if (turn !== 'w' && turn !== 'b') throw new Error(`Invalid FEN side to move: ${fen}`);
  return turn;
}

export function opposite(color: Color): Color {
  return color === 'w' ? 'b' : 'w';
}

/** Winning chances (0–100) of the side to move for a UCI score (already from its perspective). */
export function sideToMoveWinPercent(score: EngineScore, ceiling: number): number {
  const cp = score.kind === 'cp' ? score.value : score.value > 0 ? ceiling : -ceiling;
  return winPercentFromCp(cp, ceiling);
}
