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
