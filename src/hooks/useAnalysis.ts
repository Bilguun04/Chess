import { useCallback, useEffect, useRef, useState } from 'react';
import { analyzeGame, type PositionEvaluator } from '../engine/analyzer.ts';
import { ANALYSIS_PRESETS, ENGINE_CONFIG } from '../engine/config.ts';
import { reviewGame } from '../engine/review.ts';
import { EngineError, StockfishEngine } from '../engine/stockfish.ts';
import { createWebWorkerTransport } from '../engine/web-worker-transport.ts';
import type { AnalysisDepthPreset, AnalysisProgress, GameAnalysis } from '../types/analysis.ts';
import type { ParsedGame } from '../types/chess.ts';

/** The engine operations the hook needs; StockfishEngine satisfies this. */
export interface AnalysisEngine extends PositionEvaluator {
  init(): Promise<void>;
  dispose(): void;
}

export type AnalysisStatus = 'idle' | 'running' | 'done' | 'cancelled' | 'error';

export interface AnalysisState {
  status: AnalysisStatus;
  preset: AnalysisDepthPreset | null;
  progress: AnalysisProgress | null;
  analysis: GameAnalysis | null;
  error: string | null;
}

export interface UseAnalysis extends AnalysisState {
  start: (preset: AnalysisDepthPreset) => void;
  cancel: () => void;
}

const INITIAL_STATE: AnalysisState = {
  status: 'idle',
  preset: null,
  progress: null,
  analysis: null,
  error: null,
};

function createStockfish(): AnalysisEngine {
  return new StockfishEngine(() => createWebWorkerTransport(ENGINE_CONFIG.scriptUrl), {
    initTimeoutMs: ENGINE_CONFIG.initTimeoutMs,
  });
}

/**
 * Runs Stockfish over a game in a Web Worker and turns the evaluations into a review.
 *
 * One engine is created on first use and reused across runs. Starting a new run cancels
 * the current one and waits for it to stop, so engine requests never overlap. The engine
 * is released when the component unmounts, and replaced after a failure.
 */
export function useAnalysis(
  game: ParsedGame,
  createEngine: () => AnalysisEngine = createStockfish,
): UseAnalysis {
  const [state, setState] = useState<AnalysisState>(INITIAL_STATE);
  const engineRef = useRef<AnalysisEngine | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const runningRef = useRef<Promise<void>>(Promise.resolve());

  const start = useCallback(
    (preset: AnalysisDepthPreset) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      const isCurrent = () => controllerRef.current === controller;
      setState({
        status: 'running',
        preset,
        progress: { completed: 0, total: game.moves.length + 1 },
        analysis: null,
        error: null,
      });

      const previousRun = runningRef.current;
      const run = async () => {
        // Let a cancelled run release the engine before this one uses it.
        await previousRun;
        try {
          controller.signal.throwIfAborted();
          engineRef.current ??= createEngine();
          const engine = engineRef.current;
          await engine.init();
          const evaluation = await analyzeGame(game, engine, {
            ...ANALYSIS_PRESETS[preset],
            multiPv: ENGINE_CONFIG.multiPv,
            signal: controller.signal,
            onProgress: (progress) => {
              if (isCurrent()) setState((current) => ({ ...current, progress }));
            },
          });
          const analysis = reviewGame(game, evaluation);
          if (isCurrent()) {
            setState((current) => ({ ...current, status: 'done', analysis }));
          }
        } catch (error) {
          if (controller.signal.aborted) {
            if (isCurrent()) setState((current) => ({ ...current, status: 'cancelled' }));
            return;
          }
          // A failed engine is not reused.
          engineRef.current?.dispose();
          engineRef.current = null;
          if (isCurrent()) {
            setState((current) => ({ ...current, status: 'error', error: errorMessage(error) }));
          }
        }
      };
      runningRef.current = run();
    },
    [game, createEngine],
  );

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
  }, []);

  useEffect(
    () => () => {
      controllerRef.current?.abort();
      controllerRef.current = null;
      engineRef.current?.dispose();
      engineRef.current = null;
    },
    [],
  );

  return { ...state, start, cancel };
}

function errorMessage(error: unknown): string {
  if (error instanceof EngineError) {
    switch (error.code) {
      case 'INIT_FAILED':
      case 'INIT_TIMEOUT':
        return 'The chess engine could not start. Try reloading the page, or use a recent version of Chrome, Firefox, Safari or Edge.';
      case 'CRASHED':
        return 'The chess engine stopped unexpectedly. Try again.';
      default:
        return 'The chess engine is unavailable. Try again.';
    }
  }
  return 'Something went wrong while analyzing the game. Try again.';
}

/** Quick analysis on phones and touch devices, Standard elsewhere (docs/engine-benchmark.md). */
export function defaultPreset(): AnalysisDepthPreset {
  const isSmallOrTouch =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 767px), (pointer: coarse)').matches;
  return isSmallOrTouch ? 'quick' : 'standard';
}
