/**
 * Lifecycle and UCI conversation with a single Stockfish instance.
 *
 * Guarantees:
 *  - one operation at a time: an overlapping request is rejected with `BUSY`, never queued;
 *  - cancellation through AbortSignal: `stop` is sent, the engine's final `bestmove` is
 *    awaited, then the call rejects with the signal's reason; the engine stays usable;
 *  - failures (load error, crash, timeout) reject the pending call and terminate the engine;
 *  - `dispose()` sends `quit` and terminates the engine.
 */
import type {
  EngineEvaluation,
  EvaluateOptions,
  PrincipalVariation,
  TerminalState,
} from '../types/analysis.ts';
import type { EngineTransport, EngineTransportFactory } from './transport.ts';
import { parseUciLine, type UciInfo } from './uci.ts';

export type EngineErrorCode =
  'INIT_FAILED' | 'INIT_TIMEOUT' | 'NOT_READY' | 'BUSY' | 'CRASHED' | 'DISPOSED';

export class EngineError extends Error {
  readonly code: EngineErrorCode;

  constructor(code: EngineErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'EngineError';
    this.code = code;
  }
}

export interface StockfishEngineOptions {
  initTimeoutMs: number;
}

type State = 'created' | 'initializing' | 'ready' | 'crashed' | 'disposed';
type Expected = 'uciok' | 'readyok' | 'bestmove';

interface PendingReply {
  expected: Expected;
  resolve: (bestMove: string | null) => void;
  reject: (error: unknown) => void;
}

export class StockfishEngine {
  private readonly createTransport: EngineTransportFactory;
  private readonly options: StockfishEngineOptions;
  private transport: EngineTransport | null = null;
  private state: State = 'created';
  private initPromise: Promise<void> | null = null;
  private pending: PendingReply | null = null;
  private multiPv: number | null = null;
  /** Latest line per MultiPV rank for the search in progress. */
  private searchLines = new Map<number, PrincipalVariation>();

  constructor(createTransport: EngineTransportFactory, options: StockfishEngineOptions) {
    this.createTransport = createTransport;
    this.options = options;
  }

  init(): Promise<void> {
    if (this.state === 'disposed') return Promise.reject(this.error('DISPOSED'));
    this.initPromise ??= this.initialize();
    return this.initPromise;
  }

  /** Clears engine state (hash) before analyzing an unrelated game. */
  async newGame(): Promise<void> {
    this.assertIdle();
    this.send('ucinewgame');
    await this.request('isready', 'readyok');
  }

  async evaluate(fen: string, options: EvaluateOptions): Promise<EngineEvaluation> {
    const { signal } = options;
    signal?.throwIfAborted();
    this.assertIdle();

    this.searchLines = new Map();
    if (this.multiPv !== options.multiPv) {
      this.send(`setoption name MultiPV value ${String(options.multiPv)}`);
      this.multiPv = options.multiPv;
    }
    this.send(`position fen ${fen}`);
    const limits =
      options.maxTimeMs === undefined
        ? `depth ${String(options.depth)}`
        : `depth ${String(options.depth)} movetime ${String(options.maxTimeMs)}`;
    const search = this.request(`go ${limits}`, 'bestmove');

    const onAbort = () => {
      this.send('stop');
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    let bestMove: string | null;
    try {
      bestMove = await search;
    } finally {
      signal?.removeEventListener('abort', onAbort);
    }
    // The search was stopped early: its result is incomplete, so it is discarded.
    signal?.throwIfAborted();

    return this.buildEvaluation(fen, bestMove);
  }

  dispose(): void {
    if (this.state === 'disposed') return;
    this.state = 'disposed';
    this.shutdown(this.error('DISPOSED'), true);
  }

  // -------------------------------------------------------------------------

  private async initialize(): Promise<void> {
    this.state = 'initializing';
    try {
      this.transport = this.createTransport();
    } catch (cause) {
      this.state = 'crashed';
      throw new EngineError('INIT_FAILED', 'The chess engine could not be started.', { cause });
    }
    this.transport.onLine((line) => {
      this.handleLine(line);
    });
    this.transport.onError((cause) => {
      this.handleCrash(cause);
    });

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(this.error('INIT_TIMEOUT'));
      }, this.options.initTimeoutMs);
    });

    try {
      await Promise.race([this.handshake(), timeout]);
      this.state = 'ready';
    } catch (error) {
      if (this.state === 'initializing') {
        this.state = 'crashed';
        this.shutdown(error, false);
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  private async handshake(): Promise<void> {
    await this.request('uci', 'uciok');
    await this.request('isready', 'readyok');
  }

  private request(command: string, expected: Expected): Promise<string | null> {
    return new Promise((resolve, reject) => {
      this.pending = { expected, resolve, reject };
      this.send(command);
    });
  }

  private handleLine(line: string): void {
    if (this.state === 'disposed' || this.state === 'crashed') return;
    const message = parseUciLine(line);

    if (message.type === 'info') {
      this.recordLine(message.info);
      return;
    }
    const pending = this.pending;
    if (message.type === 'other' || pending?.expected !== message.type) return;

    this.pending = null;
    pending.resolve(message.type === 'bestmove' ? message.move : null);
  }

  private recordLine(info: UciInfo): void {
    if (this.pending?.expected !== 'bestmove' || !info.score) return;
    const existing = this.searchLines.get(info.multipv);
    // Bound scores come from aspiration-window re-searches and are less reliable than
    // the last exact score, so they only fill a rank that has no exact score yet.
    if (info.bound !== 'exact' && existing?.bound === 'exact') return;
    this.searchLines.set(info.multipv, {
      rank: info.multipv,
      depth: info.depth ?? 0,
      score: info.score,
      bound: info.bound,
      moves: info.pv,
    });
  }

  private buildEvaluation(fen: string, bestMove: string | null): EngineEvaluation {
    const lines = [...this.searchLines.values()].sort((a, b) => a.rank - b.rank);
    let terminal: TerminalState | null = null;
    if (bestMove === null) {
      const score = lines[0]?.score;
      terminal = score?.kind === 'mate' && score.value === 0 ? 'checkmate' : 'draw';
    }
    return {
      fen,
      depth: lines.reduce((max, line) => Math.max(max, line.depth), 0),
      bestMove,
      lines,
      terminal,
    };
  }

  private handleCrash(cause: Error): void {
    if (this.state === 'disposed' || this.state === 'crashed') return;
    this.state = 'crashed';
    this.shutdown(
      new EngineError('CRASHED', 'The chess engine stopped unexpectedly.', { cause }),
      false,
    );
  }

  private shutdown(reason: unknown, sendQuit: boolean): void {
    const pending = this.pending;
    this.pending = null;
    const transport = this.transport;
    this.transport = null;
    if (transport) {
      try {
        if (sendQuit) transport.send('quit');
      } finally {
        transport.terminate();
      }
    }
    pending?.reject(reason);
  }

  private assertIdle(): void {
    if (this.state === 'disposed') throw this.error('DISPOSED');
    if (this.state === 'crashed') throw this.error('CRASHED');
    if (this.state !== 'ready') throw this.error('NOT_READY');
    if (this.pending) throw this.error('BUSY');
  }

  private send(command: string): void {
    this.transport?.send(command);
  }

  private error(code: EngineErrorCode): EngineError {
    const messages: Record<EngineErrorCode, string> = {
      INIT_FAILED: 'The chess engine could not be started.',
      INIT_TIMEOUT: 'The chess engine took too long to start.',
      NOT_READY: 'The chess engine is not ready.',
      BUSY: 'The chess engine is already analyzing a position.',
      CRASHED: 'The chess engine stopped unexpectedly.',
      DISPOSED: 'The chess engine has been shut down.',
    };
    return new EngineError(code, messages[code]);
  }
}
