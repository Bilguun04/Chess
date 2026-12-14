/**
 * Game review: turns raw engine evaluations into move classifications, accuracy and a
 * summary (pipeline steps 8–12 in AGENTS.md). Pure and deterministic: the same game and
 * evaluations always give the same result.
 */
import { Chess } from 'chess.js';
import type {
  ClassificationCounts,
  EngineEvaluation,
  GameAnalysis,
  GameEvaluation,
  MoveAnalysis,
  MoveClassification,
  PositionScore,
} from '../types/analysis.ts';
import type { ChessMove, ParsedGame } from '../types/chess.ts';
import { gameAccuracy, moveAccuracy } from './accuracy.ts';
import { isBrilliantMove } from './brilliant.ts';
import { classifyByCpLoss, scoreMove } from './classification.ts';
import { REVIEW_CONFIG, type ReviewConfig } from './config.ts';
import { forMover, normalizeScore, scoreToCp, sideToMove, winPercentFromCp } from './evaluation.ts';
import { isGreatMove } from './great.ts';

export function reviewGame(
  game: ParsedGame,
  evaluation: GameEvaluation,
  config: ReviewConfig = REVIEW_CONFIG,
): GameAnalysis {
  const evaluations = evaluation.positions;
  if (evaluations.length !== game.moves.length + 1) {
    throw new Error(
      `Expected ${String(game.moves.length + 1)} position evaluations, got ${String(evaluations.length)}`,
    );
  }

  const positions = evaluations.map((position) => positionScore(position, config));
  const moves = game.moves.map((move, index) =>
    analyzeMove(move, index, game.moves, evaluations, positions, config),
  );
  const accuracy = gameAccuracy(
    positions.map((position) => position.winPercent),
    sideToMove(game.startFen),
  );

  const whiteMoves = moves.filter((move) => move.color === 'w');
  const blackMoves = moves.filter((move) => move.color === 'b');
  return {
    depth: evaluation.depth,
    multiPv: evaluation.multiPv,
    positions,
    moves,
    accuracy: {
      white: { accuracy: accuracy.white, moves: whiteMoves.length },
      black: { accuracy: accuracy.black, moves: blackMoves.length },
    },
    counts: { white: countClassifications(whiteMoves), black: countClassifications(blackMoves) },
  };
}

function analyzeMove(
  move: ChessMove,
  index: number,
  allMoves: readonly ChessMove[],
  evaluations: readonly EngineEvaluation[],
  positions: readonly PositionScore[],
  config: ReviewConfig,
): MoveAnalysis {
  const before = required(evaluations[index]);
  const after = required(evaluations[index + 1]);
  const ceiling = config.evalCeilingCp;

  const score = scoreMove(move.uci, before, after, ceiling);
  const position = new Chess(move.fenBefore);
  const forced = position.moves().length === 1;
  const inCheck = position.inCheck();
  const winBefore = forMover(required(positions[index]), move.color).winPercent;
  const winAfter = forMover(required(positions[index + 1]), move.color).winPercent;

  const brilliant = isBrilliantMove(
    {
      fenBefore: move.fenBefore,
      uci: move.uci,
      before,
      after,
      forced,
      inCheck,
      cpLoss: score.cpLoss,
      gameReply: gameReply(allMoves, evaluations, index),
      winBefore,
      // The played move's own (same-search when available) score, from the mover's side.
      winAfter: winPercentFromCp(score.playedCp, ceiling),
    },
    config,
  );
  const base = classifyByCpLoss(score.cpLoss, score.isBest, config.cpLoss);
  const great =
    !brilliant &&
    base === 'best' &&
    isGreatMove(
      { move, previousMove: allMoves[index - 1] ?? null, before, forced, inCheck },
      config,
    );

  return {
    ply: move.ply,
    moveNumber: move.moveNumber,
    color: move.color,
    san: move.san,
    uci: move.uci,
    classification: brilliant ? 'brilliant' : great ? 'great' : base,
    forced,
    cpLoss: score.cpLoss,
    winBefore,
    winAfter,
    accuracy: moveAccuracy(winBefore, winAfter),
    bestMove: before.bestMove,
    bestMoveSan: before.bestMove ? uciToSan(move.fenBefore, before.bestMove) : null,
    bestLine: before.lines[0]?.moves ?? [],
    depth: before.depth,
  };
}

/** The opponent's actual reply to move `index` and the engine's best line after it. */
function gameReply(
  allMoves: readonly ChessMove[],
  evaluations: readonly EngineEvaluation[],
  index: number,
): { uci: string; continuation: string[] } | null {
  const reply = allMoves[index + 1];
  if (!reply) return null;
  return { uci: reply.uci, continuation: evaluations[index + 2]?.lines[0]?.moves ?? [] };
}

function positionScore(position: EngineEvaluation, config: ReviewConfig): PositionScore {
  const best = position.lines[0];
  if (!best) throw new Error(`No engine evaluation for position ${position.fen}`);
  const score = normalizeScore(best.score, sideToMove(position.fen));
  const cp = scoreToCp(score, config.evalCeilingCp);
  return { score, cp, winPercent: winPercentFromCp(cp, config.evalCeilingCp) };
}

const CLASSIFICATIONS: readonly MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'inaccuracy',
  'mistake',
  'blunder',
];

function countClassifications(moves: readonly MoveAnalysis[]): ClassificationCounts {
  const counts = Object.fromEntries(CLASSIFICATIONS.map((c) => [c, 0])) as ClassificationCounts;
  for (const move of moves) counts[move.classification] += 1;
  return counts;
}

function uciToSan(fen: string, uci: string): string | null {
  try {
    return new Chess(fen).move(uci).san;
  } catch {
    return null;
  }
}

function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('Missing position evaluation');
  return value;
}
