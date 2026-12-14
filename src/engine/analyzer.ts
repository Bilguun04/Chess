/**
 * Runs the engine over every position of a game (pipeline steps 3–6 in AGENTS.md):
 * the start position, then the position after each move. Turning these raw
 * evaluations into move classifications and accuracy is a separate, pure step.
 */
import { Chess } from 'chess.js';
import type {
  AnalysisProgress,
  EngineEvaluation,
  EvaluateOptions,
  GameEvaluation,
} from '../types/analysis.ts';
import type { ParsedGame } from '../types/chess.ts';

/** The engine operations the analyzer needs; StockfishEngine satisfies this. */
export interface PositionEvaluator {
  newGame(): Promise<void>;
  evaluate(fen: string, options: EvaluateOptions): Promise<EngineEvaluation>;
}

export interface AnalyzeGameOptions {
  depth: number;
  maxTimeMs?: number;
  multiPv: number;
  signal?: AbortSignal;
  onProgress?: (progress: AnalysisProgress) => void;
}

export async function analyzeGame(
  game: ParsedGame,
  evaluator: PositionEvaluator,
  options: AnalyzeGameOptions,
): Promise<GameEvaluation> {
  const { depth, maxTimeMs, multiPv, signal, onProgress } = options;
  const searchOptions: EvaluateOptions = {
    depth,
    multiPv,
    ...(maxTimeMs === undefined ? {} : { maxTimeMs }),
    ...(signal ? { signal } : {}),
  };
  const fens = [game.startFen, ...game.moves.map((move) => move.fenAfter)];
  const total = fens.length;
  const cache = new Map<string, EngineEvaluation>();
  const positions: EngineEvaluation[] = [];

  signal?.throwIfAborted();
  onProgress?.({ completed: 0, total });
  await evaluator.newGame();

  for (const fen of fens) {
    signal?.throwIfAborted();
    const key = positionKey(fen);
    let evaluation = cache.get(key) ?? terminalEvaluation(fen);
    if (!evaluation) {
      evaluation = await evaluator.evaluate(fen, searchOptions);
    }
    cache.set(key, evaluation);
    positions.push({ ...evaluation, fen });
    onProgress?.({ completed: positions.length, total });
  }

  return { depth, multiPv, positions };
}

/**
 * Identifies a position for reuse: piece placement, side to move, castling rights and
 * en passant square. The halfmove and fullmove counters do not change the evaluation
 * at the depths used here, so repeated positions are searched only once.
 */
function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

/**
 * Positions that end the game are scored without a search: checkmate as "mate 0" for
 * the side to move, stalemate and insufficient material as a draw. Repetition draws
 * cannot be detected from a single FEN and are left to the engine.
 */
function terminalEvaluation(fen: string): EngineEvaluation | null {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) {
    return terminal(fen, 'checkmate', { kind: 'mate', value: 0 });
  }
  if (chess.isStalemate() || chess.isInsufficientMaterial()) {
    return terminal(fen, 'draw', { kind: 'cp', value: 0 });
  }
  return null;
}

function terminal(
  fen: string,
  state: 'checkmate' | 'draw',
  score: EngineEvaluation['lines'][number]['score'],
): EngineEvaluation {
  return {
    fen,
    depth: 0,
    bestMove: null,
    terminal: state,
    lines: [{ rank: 1, depth: 0, score, bound: 'exact', moves: [] }],
  };
}
