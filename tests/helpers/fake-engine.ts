import { Chess } from 'chess.js';
import { EngineError } from '../../src/engine/stockfish.ts';
import type { AnalysisEngine } from '../../src/hooks/useAnalysis.ts';
import type { EngineEvaluation, EvaluateOptions } from '../../src/types/analysis.ts';
import { evaluation } from './evaluations.ts';

export interface FakeEngineOptions {
  /** Searches never finish on their own; only cancellation ends them. */
  hang?: boolean;
  failInit?: boolean;
}

/**
 * Deterministic stand-in for Stockfish: in every position the first legal move is best
 * (score 0) and the second is slightly worse. No Web Worker is involved.
 */
export class FakeEngine implements AnalysisEngine {
  readonly options: FakeEngineOptions;
  evaluated = 0;
  disposed = false;

  constructor(options: FakeEngineOptions = {}) {
    this.options = options;
  }

  init(): Promise<void> {
    return this.options.failInit
      ? Promise.reject(new EngineError('INIT_FAILED', 'Engine could not start.'))
      : Promise.resolve();
  }

  newGame(): Promise<void> {
    return Promise.resolve();
  }

  evaluate(fen: string, options: EvaluateOptions): Promise<EngineEvaluation> {
    const { signal } = options;
    if (this.options.hang) {
      return new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => {
          reject(signal.reason as Error);
        });
      });
    }
    this.evaluated += 1;
    const legal = new Chess(fen).moves({ verbose: true }).map((move) => move.lan);
    const [best = '', second] = legal;
    return Promise.resolve(
      evaluation(
        fen,
        second
          ? [
              [best, 0],
              [second, -10],
            ]
          : [[best, 0]],
      ),
    );
  }

  dispose(): void {
    this.disposed = true;
  }
}
