import type { AnalysisDepthPreset, AnalysisPreset } from '../types/analysis.ts';

export const ENGINE_CONFIG = {
  /** Vendored Stockfish build (see public/stockfish/SOURCE.md). Served next to its .wasm. */
  scriptUrl: '/stockfish/stockfish-19-lite-single.js',
  /** How long to wait for the engine to load and answer `uci` / `isready`. */
  initTimeoutMs: 20_000,
  /** Two lines: the best move plus the runner-up, used later for "great move" detection. */
  multiPv: 2,
} as const;

/**
 * Depths from AGENTS.md, each with a per-position time cap so a single sharp position
 * cannot stall the analysis. Measured timings: docs/engine-benchmark.md.
 */
export const ANALYSIS_PRESETS: Record<AnalysisDepthPreset, AnalysisPreset> = {
  quick: { depth: 12, maxTimeMs: 1_000 },
  standard: { depth: 16, maxTimeMs: 3_000 },
  deep: { depth: 20, maxTimeMs: 10_000 },
};

/**
 * Tunable thresholds for the game review. These are provisional starting points and are
 * NOT Chess.com's (unpublished) algorithm.
 */
export interface ReviewConfig {
  evalCeilingCp: number;
  cpLoss: { excellent: number; good: number; inaccuracy: number; mistake: number };
  great: { minWinGap: number; minDepth: number };
  brilliant: {
    minSacrifice: number;
    horizonPlies: number;
    maxCpLoss: number;
    minWinAfter: number;
    maxWinBefore: number;
    minDepth: number;
  };
}

export const REVIEW_CONFIG: ReviewConfig = {
  /** Centipawn evaluations are clamped to ±this; mates count as ±this. */
  evalCeilingCp: 1000,
  /** Upper bound (inclusive) of centipawn loss for each classification; above `mistake` is a blunder. */
  cpLoss: { excellent: 10, good: 50, inaccuracy: 100, mistake: 200 },
  great: {
    /** Minimum gap, in win-percentage points, between the best and second-best line. */
    minWinGap: 20,
    minDepth: 10,
  },
  brilliant: {
    /** Material (pawn = 1, knight/bishop = 3, rook = 5, queen = 9) that must stay sacrificed. */
    minSacrifice: 2,
    /** How many plies of the engine line, starting with the move itself, are inspected. */
    horizonPlies: 6,
    /** The move must be the best move or lose at most this many centipawns. */
    maxCpLoss: 10,
    /** Mover's winning chances after the move must be at least this (0–100): not losing. */
    minWinAfter: 40,
    /** Positions already this clearly won (0–100) are excluded: any sacrifice works there. */
    maxWinBefore: 90,
    minDepth: 12,
  },
};
