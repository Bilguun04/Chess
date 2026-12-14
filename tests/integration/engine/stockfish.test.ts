import { afterEach, describe, expect, it, vi } from 'vitest';
import { EngineError, StockfishEngine } from '../../../src/engine/stockfish.ts';
import type { EngineTransport } from '../../../src/engine/transport.ts';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

type Script = (command: string, emit: (line: string) => void) => void;

/** Fake engine: replies to commands according to a script, asynchronously like a real worker. */
class FakeTransport implements EngineTransport {
  readonly sent: string[] = [];
  terminated = false;
  private lineListener: (line: string) => void = () => undefined;
  private errorListener: (error: Error) => void = () => undefined;

  private readonly script: Script;

  constructor(script: Script) {
    this.script = script;
  }

  send(command: string): void {
    this.sent.push(command);
    this.script(command, (line) => {
      setTimeout(() => {
        this.lineListener(line);
      }, 0);
    });
  }
  onLine(listener: (line: string) => void): void {
    this.lineListener = listener;
  }
  onError(listener: (error: Error) => void): void {
    this.errorListener = listener;
  }
  terminate(): void {
    this.terminated = true;
  }
  crash(message: string): void {
    this.errorListener(new Error(message));
  }
}

/** Standard handshake plus a canned two-line search result. */
const healthyScript: Script = (command, emit) => {
  if (command === 'uci') {
    emit('id name Fake');
    emit('uciok');
  } else if (command === 'isready') {
    emit('readyok');
  } else if (command.startsWith('go depth')) {
    emit('info depth 1 multipv 1 score cp 10 pv d2d4');
    emit('info depth 12 seldepth 18 multipv 1 score cp 31 nodes 100 pv e2e4 e7e5 g1f3');
    emit('info depth 12 seldepth 16 multipv 2 score cp 22 nodes 100 pv d2d4 d7d5');
    emit('bestmove e2e4 ponder e7e5');
  }
};

function setup(script: Script = healthyScript) {
  const transport = new FakeTransport(script);
  const engine = new StockfishEngine(() => transport, { initTimeoutMs: 200 });
  return { transport, engine };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('StockfishEngine', () => {
  it('initializes with the UCI handshake and waits for readiness', async () => {
    const { engine, transport } = setup();

    await engine.init();

    expect(transport.sent).toEqual(['uci', 'isready']);
  });

  it('shares a single initialization between concurrent callers', async () => {
    const factory = vi.fn(() => new FakeTransport(healthyScript));
    const engine = new StockfishEngine(factory, { initTimeoutMs: 200 });

    await Promise.all([engine.init(), engine.init()]);

    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('evaluates a position and returns ranked principal variations', async () => {
    const { engine, transport } = setup();
    await engine.init();

    const evaluation = await engine.evaluate(START_FEN, { depth: 12, multiPv: 2 });

    expect(transport.sent.slice(2)).toEqual([
      'setoption name MultiPV value 2',
      `position fen ${START_FEN}`,
      'go depth 12',
    ]);
    expect(evaluation).toEqual({
      fen: START_FEN,
      depth: 12,
      bestMove: 'e2e4',
      terminal: null,
      lines: [
        {
          rank: 1,
          depth: 12,
          score: { kind: 'cp', value: 31 },
          bound: 'exact',
          moves: ['e2e4', 'e7e5', 'g1f3'],
        },
        {
          rank: 2,
          depth: 12,
          score: { kind: 'cp', value: 22 },
          bound: 'exact',
          moves: ['d2d4', 'd7d5'],
        },
      ],
    });
  });

  it('caps the search time when maxTimeMs is set', async () => {
    const { engine, transport } = setup();
    await engine.init();

    await engine.evaluate(START_FEN, { depth: 16, maxTimeMs: 3000, multiPv: 2 });

    expect(transport.sent.at(-1)).toBe('go depth 16 movetime 3000');
  });

  it('only resends MultiPV when it changes', async () => {
    const { engine, transport } = setup();
    await engine.init();

    await engine.evaluate(START_FEN, { depth: 12, multiPv: 2 });
    await engine.evaluate(START_FEN, { depth: 12, multiPv: 2 });

    expect(transport.sent.filter((c) => c.startsWith('setoption'))).toHaveLength(1);
  });

  it('keeps an exact score over a later bound score at the same rank', async () => {
    const { engine } = setup((command, emit) => {
      healthyScript(command, (line) => {
        if (!line.startsWith('info') && !line.startsWith('bestmove')) emit(line);
      });
      if (command.startsWith('go')) {
        emit('info depth 14 multipv 1 score cp 50 pv e2e4');
        emit('info depth 15 multipv 1 score cp 90 lowerbound pv e2e4');
        emit('bestmove e2e4');
      }
    });
    await engine.init();

    const evaluation = await engine.evaluate(START_FEN, { depth: 15, multiPv: 1 });

    expect(evaluation.lines[0]).toMatchObject({ depth: 14, score: { value: 50 }, bound: 'exact' });
  });

  it.each([
    ['score mate 0', 'checkmate'],
    ['score cp 0', 'draw'],
  ])('marks a position without legal moves (%s) as %s', async (score, terminal) => {
    const { engine } = setup((command, emit) => {
      if (command === 'uci') emit('uciok');
      if (command === 'isready') emit('readyok');
      if (command.startsWith('go')) {
        emit(`info depth 0 ${score}`);
        emit('bestmove (none)');
      }
    });
    await engine.init();

    const evaluation = await engine.evaluate(START_FEN, { depth: 10, multiPv: 2 });

    expect(evaluation).toMatchObject({
      bestMove: null,
      depth: 0,
      terminal,
      lines: [{ moves: [] }],
    });
  });

  it('sends ucinewgame and waits for readiness', async () => {
    const { engine, transport } = setup();
    await engine.init();

    await engine.newGame();

    expect(transport.sent.slice(-2)).toEqual(['ucinewgame', 'isready']);
  });

  describe('concurrency and cancellation', () => {
    /** Search never finishes on its own; it ends only after `stop`. */
    const stoppableScript: Script = (command, emit) => {
      if (command === 'uci') emit('uciok');
      if (command === 'isready') emit('readyok');
      if (command.startsWith('go')) emit('info depth 5 multipv 1 score cp 12 pv e2e4');
      if (command === 'stop') emit('bestmove e2e4');
    };

    it('rejects an overlapping evaluation', async () => {
      const { engine } = setup(stoppableScript);
      await engine.init();
      const controller = new AbortController();
      const first = engine.evaluate(START_FEN, {
        depth: 30,
        multiPv: 1,
        signal: controller.signal,
      });

      await expect(engine.evaluate(START_FEN, { depth: 10, multiPv: 1 })).rejects.toMatchObject({
        code: 'BUSY',
      });

      controller.abort();
      await expect(first).rejects.toMatchObject({ name: 'AbortError' });
    });

    it('stops the search on abort and stays usable afterwards', async () => {
      const { engine, transport } = setup(stoppableScript);
      await engine.init();
      const controller = new AbortController();

      const pending = engine.evaluate(START_FEN, {
        depth: 30,
        multiPv: 1,
        signal: controller.signal,
      });
      controller.abort();

      await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
      expect(transport.sent).toContain('stop');

      const again = engine.evaluate(START_FEN, {
        depth: 5,
        multiPv: 1,
        signal: AbortSignal.timeout(50),
      });
      await expect(again).rejects.toMatchObject({ name: 'TimeoutError' });
    });

    it('rejects immediately when the signal is already aborted', async () => {
      const { engine, transport } = setup();
      await engine.init();
      const sentBefore = transport.sent.length;

      await expect(
        engine.evaluate(START_FEN, { depth: 5, multiPv: 1, signal: AbortSignal.abort() }),
      ).rejects.toMatchObject({ name: 'AbortError' });
      expect(transport.sent).toHaveLength(sentBefore);
    });
  });

  describe('failures and cleanup', () => {
    it('rejects evaluation before initialization', async () => {
      const { engine } = setup();

      await expect(engine.evaluate(START_FEN, { depth: 5, multiPv: 1 })).rejects.toMatchObject({
        code: 'NOT_READY',
      });
    });

    it('times out when the engine never answers, and terminates it', async () => {
      const { engine, transport } = setup(() => undefined);

      await expect(engine.init()).rejects.toMatchObject({ code: 'INIT_TIMEOUT' });
      expect(transport.terminated).toBe(true);
    });

    it('reports a failure to create the engine', async () => {
      const engine = new StockfishEngine(
        () => {
          throw new Error('Worker blocked');
        },
        { initTimeoutMs: 200 },
      );

      const error: unknown = await engine.init().catch((e: unknown) => e);

      expect(error).toBeInstanceOf(EngineError);
      expect(error).toMatchObject({ code: 'INIT_FAILED' });
    });

    it('rejects the pending evaluation when the engine crashes', async () => {
      const { engine, transport } = setup((command, emit) => {
        if (command === 'uci') emit('uciok');
        if (command === 'isready') emit('readyok');
      });
      await engine.init();

      const pending = engine.evaluate(START_FEN, { depth: 10, multiPv: 1 });
      transport.crash('wasm trap');

      await expect(pending).rejects.toMatchObject({ code: 'CRASHED' });
      expect(transport.terminated).toBe(true);
      await expect(engine.evaluate(START_FEN, { depth: 10, multiPv: 1 })).rejects.toMatchObject({
        code: 'CRASHED',
      });
    });

    it('quits, terminates and rejects pending work on dispose', async () => {
      const { engine, transport } = setup((command, emit) => {
        if (command === 'uci') emit('uciok');
        if (command === 'isready') emit('readyok');
      });
      await engine.init();
      const pending = engine.evaluate(START_FEN, { depth: 10, multiPv: 1 });

      engine.dispose();

      await expect(pending).rejects.toMatchObject({ code: 'DISPOSED' });
      expect(transport.sent).toContain('quit');
      expect(transport.terminated).toBe(true);
      await expect(engine.init()).rejects.toMatchObject({ code: 'DISPOSED' });
    });

    it('ignores output that arrives after dispose', async () => {
      const { engine } = setup();
      await engine.init();
      const evaluation = engine.evaluate(START_FEN, { depth: 12, multiPv: 2 });

      engine.dispose();

      await expect(evaluation).rejects.toMatchObject({ code: 'DISPOSED' });
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  });
});
