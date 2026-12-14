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
