/**
 * Runs the real vendored Stockfish build (in Node). Kept small and at low depth:
 * algorithm tests use deterministic fake evaluations instead.
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { createNodeEngineTransport } from '../../../scripts/node-engine-transport.ts';
import { analyzeGame } from '../../../src/engine/analyzer.ts';
import { reviewGame } from '../../../src/engine/review.ts';
import { StockfishEngine } from '../../../src/engine/stockfish.ts';
import { parsePgn } from '../../../src/utils/pgn.ts';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MATE_IN_ONE = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1';

let engine: StockfishEngine | null = null;

async function startEngine(): Promise<StockfishEngine> {
  engine = new StockfishEngine(createNodeEngineTransport, { initTimeoutMs: 20_000 });
  await engine.init();
  return engine;
}

afterEach(() => {
  engine?.dispose();
  engine = null;
});

describe('real Stockfish (lite, single-threaded)', { timeout: 30_000 }, () => {
  it('returns two ranked lines for the start position', async () => {
    const sf = await startEngine();

    const evaluation = await sf.evaluate(START_FEN, { depth: 10, multiPv: 2 });

    expect(evaluation.depth).toBe(10);
    expect(evaluation.lines.map((line) => line.rank)).toEqual([1, 2]);
    expect(evaluation.bestMove).toBe(evaluation.lines[0]?.moves[0]);
    expect(evaluation.lines[0]?.score.kind).toBe('cp');
  });

  it('finds a mate in one', async () => {
    const sf = await startEngine();

    const evaluation = await sf.evaluate(MATE_IN_ONE, { depth: 8, multiPv: 1 });

    expect(evaluation.bestMove).toBe('a1a8');
    expect(evaluation.lines[0]?.score).toEqual({ kind: 'mate', value: 1 });
  });

  it('can be cancelled mid-search and then reused', async () => {
    const sf = await startEngine();
    const controller = new AbortController();

    const deep = sf.evaluate(START_FEN, { depth: 60, multiPv: 1, signal: controller.signal });
    setTimeout(() => {
      controller.abort();
    }, 100);

    await expect(deep).rejects.toMatchObject({ name: 'AbortError' });
    const next = await sf.evaluate(MATE_IN_ONE, { depth: 6, multiPv: 1 });
    expect(next.bestMove).toBe('a1a8');
  });

  it('analyzes a complete game', async () => {
    const sf = await startEngine();
    const pgn = readFileSync(new URL('../../fixtures/pgn/checkmate.pgn', import.meta.url), 'utf8');
    const parsed = parsePgn(pgn);
    if (!parsed.ok) throw new Error(parsed.error.code);

    const result = await analyzeGame(parsed.game, sf, { depth: 8, multiPv: 2 });

    expect(result.positions).toHaveLength(8);
    expect(result.positions.at(-1)?.terminal).toBe('checkmate');
    // Before 4. Qxf7#, White to move has a forced mate in one.
    expect(result.positions[6]?.lines[0]?.score).toEqual({ kind: 'mate', value: 1 });
    expect(result.positions[6]?.bestMove).toBe('h5f7');
  });

  it('runs the whole pipeline: real evaluations through to a review', async () => {
    const sf = await startEngine();
    const pgn = readFileSync(new URL('../../fixtures/pgn/checkmate.pgn', import.meta.url), 'utf8');
    const parsed = parsePgn(pgn);
    if (!parsed.ok) throw new Error(parsed.error.code);

    const review = reviewGame(
      parsed.game,
      await analyzeGame(parsed.game, sf, { depth: 10, multiPv: 2 }),
    );

    const bySan = new Map(review.moves.map((move) => [`${move.color}${move.san}`, move]));
    // 3... Nf6?? allows mate in one; 4. Qxf7# takes it.
    expect(bySan.get('bNf6')?.classification).toBe('blunder');
    expect(bySan.get('bNf6')?.bestMoveSan).not.toBe('Nf6');
    expect(['best', 'great']).toContain(bySan.get('wQxf7#')?.classification);
    expect(review.positions.at(-1)?.score).toEqual({ kind: 'mate', winner: 'w', moves: 0 });
    const { white, black } = review.accuracy;
    expect(white.moves).toBe(4);
    expect(black.moves).toBe(3);
    expect(white.accuracy).not.toBeNull();
    expect(black.accuracy).not.toBeNull();
    expect(white.accuracy ?? 0).toBeGreaterThan(black.accuracy ?? 100);
  });
});
