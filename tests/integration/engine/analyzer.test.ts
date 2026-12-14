import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { analyzeGame, type PositionEvaluator } from '../../../src/engine/analyzer.ts';
import type { EngineEvaluation, EvaluateOptions } from '../../../src/types/analysis.ts';
import type { ParsedGame } from '../../../src/types/chess.ts';
import { parsePgn } from '../../../src/utils/pgn.ts';

function game(pgn: string): ParsedGame {
  const result = parsePgn(pgn);
  if (!result.ok) throw new Error(result.error.code);
  return result.game;
}

function fixture(name: string): ParsedGame {
  return game(readFileSync(new URL(`../../fixtures/pgn/${name}`, import.meta.url), 'utf8'));
}

/** Deterministic fake engine: the score encodes how many searches have run. */
function fakeEvaluator(onEvaluate?: (call: number) => void) {
  let calls = 0;
  const evaluate = vi.fn((fen: string, options: EvaluateOptions): Promise<EngineEvaluation> => {
    calls += 1;
    onEvaluate?.(calls);
    return Promise.resolve({
      fen,
      depth: options.depth,
      bestMove: 'e2e4',
      lines: [
        {
          rank: 1,
          depth: options.depth,
          score: { kind: 'cp', value: calls },
          bound: 'exact',
          moves: ['e2e4'],
        },
      ],
      terminal: null,
    });
  });
  const newGame = vi.fn(() => Promise.resolve());
  const evaluator: PositionEvaluator = { evaluate, newGame };
  return { evaluator, evaluate, newGame };
}

describe('analyzeGame', () => {
  it('evaluates the start position and the position after every move, in order', async () => {
    const parsed = fixture('resignation-midgame.pgn');
    const { evaluator, evaluate, newGame } = fakeEvaluator();

    const result = await analyzeGame(parsed, evaluator, { depth: 12, multiPv: 2 });

    expect(newGame).toHaveBeenCalledTimes(1);
    expect(result.depth).toBe(12);
    expect(result.multiPv).toBe(2);
    expect(result.positions).toHaveLength(parsed.moves.length + 1);
    expect(result.positions[0]?.fen).toBe(parsed.startFen);
    expect(result.positions.slice(1).map((p) => p.fen)).toEqual(
      parsed.moves.map((m) => m.fenAfter),
    );
    expect(evaluate).toHaveBeenCalledTimes(parsed.moves.length + 1);
    expect(evaluate.mock.calls[0]?.[1]).toEqual({ depth: 12, multiPv: 2 });
  });

  it('passes the per-position time cap to the engine', async () => {
    const { evaluator, evaluate } = fakeEvaluator();

    await analyzeGame(fixture('checkmate.pgn'), evaluator, {
      depth: 16,
      maxTimeMs: 3000,
      multiPv: 2,
    });

    expect(evaluate.mock.calls[0]?.[1]).toEqual({ depth: 16, maxTimeMs: 3000, multiPv: 2 });
  });

  it('reuses evaluations for repeated positions, ignoring move counters', async () => {
    // Positions after ply 4 and ply 8 equal the start position; ply 5 equals ply 1, etc.
    const parsed = game('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 1/2-1/2');
    const { evaluator, evaluate } = fakeEvaluator();

    const result = await analyzeGame(parsed, evaluator, { depth: 10, multiPv: 1 });

    expect(evaluate).toHaveBeenCalledTimes(4);
    expect(result.positions).toHaveLength(9);
    expect(result.positions[4]?.lines).toEqual(result.positions[0]?.lines);
    // Each entry still carries the exact FEN of its own position.
    expect(result.positions[4]?.fen).toBe(parsed.moves[3]?.fenAfter);
    expect(result.positions[4]?.fen).not.toBe(result.positions[0]?.fen);
  });

  it('scores a final checkmate without calling the engine', async () => {
    const parsed = fixture('checkmate.pgn');
    const { evaluator, evaluate } = fakeEvaluator();

    const result = await analyzeGame(parsed, evaluator, { depth: 12, multiPv: 2 });

    expect(evaluate).toHaveBeenCalledTimes(parsed.moves.length);
    expect(result.positions.at(-1)).toEqual({
      fen: parsed.finalFen,
      depth: 0,
      bestMove: null,
      terminal: 'checkmate',
      lines: [{ rank: 1, depth: 0, score: { kind: 'mate', value: 0 }, bound: 'exact', moves: [] }],
    });
  });

  it('scores a final stalemate as a draw without calling the engine', async () => {
    const parsed = fixture('stalemate.pgn');
    const { evaluator } = fakeEvaluator();

    const result = await analyzeGame(parsed, evaluator, { depth: 12, multiPv: 2 });

    expect(result.positions.at(-1)).toMatchObject({
      terminal: 'draw',
      bestMove: null,
      lines: [{ score: { kind: 'cp', value: 0 } }],
    });
  });

  it('reports progress after every position, including reused ones', async () => {
    const parsed = game('1. Nf3 Nf6 2. Ng1 Ng8 1/2-1/2');
    const { evaluator } = fakeEvaluator();
    const onProgress = vi.fn();

    await analyzeGame(parsed, evaluator, { depth: 10, multiPv: 1, onProgress });

    expect(onProgress.mock.calls.map(([p]: unknown[]) => p)).toEqual([
      { completed: 0, total: 5 },
      { completed: 1, total: 5 },
      { completed: 2, total: 5 },
      { completed: 3, total: 5 },
      { completed: 4, total: 5 },
      { completed: 5, total: 5 },
    ]);
  });

  it('stops between positions when cancelled', async () => {
    const parsed = fixture('kasparov-topalov-1999.pgn');
    const controller = new AbortController();
    const { evaluator, evaluate } = fakeEvaluator((call) => {
      if (call === 3) controller.abort();
    });

    await expect(
      analyzeGame(parsed, evaluator, { depth: 12, multiPv: 2, signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(evaluate).toHaveBeenCalledTimes(3);
    expect(evaluate.mock.calls[0]?.[1].signal).toBe(controller.signal);
  });

  it('does not start when already cancelled', async () => {
    const { evaluator, evaluate, newGame } = fakeEvaluator();

    await expect(
      analyzeGame(fixture('checkmate.pgn'), evaluator, {
        depth: 12,
        multiPv: 2,
        signal: AbortSignal.abort(),
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(newGame).not.toHaveBeenCalled();
    expect(evaluate).not.toHaveBeenCalled();
  });

  it('propagates engine failures', async () => {
    const { evaluator } = fakeEvaluator((call) => {
      if (call === 2) throw new Error('engine crashed');
    });

    await expect(
      analyzeGame(fixture('checkmate.pgn'), evaluator, { depth: 12, multiPv: 2 }),
    ).rejects.toThrow('engine crashed');
  });
});
