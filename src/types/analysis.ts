/**
 * Engine score, always from the perspective of the side to move in the evaluated
 * position (as UCI reports it). Normalization to a fixed perspective is a separate
 * step (Phase 5).
 *  - `cp`: centipawns.
 *  - `mate`: moves until mate. Positive: the side to move mates. Negative: the side
 *    to move gets mated. 0: the side to move is already checkmated.
 */
export type EngineScore = { kind: 'cp'; value: number } | { kind: 'mate'; value: number };

/** `exact` unless the engine reported a fail-high (`lower`) or fail-low (`upper`) bound. */
export type ScoreBound = 'exact' | 'lower' | 'upper';

/** One engine line (MultiPV entry). */
export interface PrincipalVariation {
  /** 1 = best line. */
  rank: number;
  depth: number;
  score: EngineScore;
  bound: ScoreBound;
  /** Moves in UCI notation, starting with this line's first move. */
  moves: string[];
}

export type TerminalState = 'checkmate' | 'draw';

export interface EngineEvaluation {
  fen: string;
  /** Deepest completed depth among the returned lines (0 for terminal positions). */
  depth: number;
  /** Best move in UCI notation, or null when there is no legal move. */
  bestMove: string | null;
  /** Lines ordered by rank, best first. */
  lines: PrincipalVariation[];
  /** Set when the position ends the game, so no engine search was needed. */
  terminal: TerminalState | null;
}

export interface EvaluateOptions {
  /** Target search depth. */
  depth: number;
  /**
   * Upper bound on search time per position. The search ends at whichever limit comes
   * first, so hard positions may finish below the target depth (see EngineEvaluation.depth).
   */
  maxTimeMs?: number;
  multiPv: number;
  signal?: AbortSignal;
}

export interface AnalysisPreset {
  depth: number;
  maxTimeMs: number;
}

export type AnalysisDepthPreset = 'quick' | 'standard' | 'deep';

export interface AnalysisProgress {
  /** Positions evaluated so far (including reused and terminal positions). */
  completed: number;
  total: number;
}

/** Engine evaluations for every position of a game: index 0 is the start position, index n is after ply n. */
export interface GameEvaluation {
  depth: number;
  multiPv: number;
  positions: EngineEvaluation[];
}

// ---------------------------------------------------------------------------
// Game review (Phase 5)
// ---------------------------------------------------------------------------

/**
 * Score from White's perspective, with mates kept separate from centipawns.
 * `mate.moves` is the number of moves until mate (0: the position is checkmate).
 */
export type NormalizedScore =
  { kind: 'cp'; cp: number } | { kind: 'mate'; winner: 'w' | 'b'; moves: number };

export type MoveClassification =
  'brilliant' | 'great' | 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

/** Evaluation of one position, from White's perspective (for the evaluation bar and graph). */
export interface PositionScore {
  score: NormalizedScore;
  /** Centipawns clamped to the evaluation ceiling; mates map to ±ceiling. */
  cp: number;
  /** White's winning chances, 0–100. */
  winPercent: number;
}

export interface MoveAnalysis {
  ply: number;
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  uci: string;
  classification: MoveClassification;
  /** The only legal move in the position. */
  forced: boolean;
  /** Centipawns lost compared with the engine's best move, never negative. */
  cpLoss: number;
  /** Mover's winning chances before and after the move, 0–100. */
  winBefore: number;
  winAfter: number;
  /** Per-move accuracy, 0–100. */
  accuracy: number;
  /** Engine's recommended move in the position before this move. */
  bestMove: string | null;
  bestMoveSan: string | null;
  /** Engine's principal variation from the position before this move (UCI). */
  bestLine: string[];
  /** Search depth of the position before this move. */
  depth: number;
}

export interface PlayerAccuracy {
  /** 0–100, or null when the player made no moves. */
  accuracy: number | null;
  moves: number;
}

export type ClassificationCounts = Record<MoveClassification, number>;

export interface GameAnalysis {
  depth: number;
  multiPv: number;
  /** Index 0 is the start position; index n is the position after ply n. */
  positions: PositionScore[];
  moves: MoveAnalysis[];
  accuracy: { white: PlayerAccuracy; black: PlayerAccuracy };
  counts: { white: ClassificationCounts; black: ClassificationCounts };
}
