import { describe, expect, it } from 'vitest';
import { gameAccuracy, moveAccuracy } from '../../../src/engine/accuracy.ts';
import { winPercentFromCp } from '../../../src/engine/evaluation.ts';
import type { Color } from '../../../src/types/chess.ts';

/** Initial-position evaluation used by the reference cases. */
const INITIAL_CP = 15;

/** Game accuracy for a sequence of White-perspective centipawn evaluations after each move. */
function compute(cps: number[], startColor: Color = 'w') {
  const winPercents = [INITIAL_CP, ...cps].map((cp) => winPercentFromCp(cp, 1000));
  return gameAccuracy(winPercents, startColor);
}

function repeat<T>(times: number, items: T[]): T[] {
  return Array.from({ length: times }, () => items).flat();
}

describe('moveAccuracy', () => {
  it('is 100 when the mover’s winning chances do not drop', () => {
    expect(moveAccuracy(60, 60)).toBe(100);
    expect(moveAccuracy(40, 55)).toBe(100);
  });

  it('decreases as winning chances drop, within 0–100', () => {
    const small = moveAccuracy(60, 55);
    const large = moveAccuracy(60, 20);
    expect(small).toBeLessThan(100);
    expect(large).toBeLessThan(small);
    expect(moveAccuracy(100, 0)).toBe(0);
  });

  it('matches the fitted curve (including the +1 uncertainty bonus)', () => {
    // 103.1668 * exp(-0.04354 * 10) - 3.1669 + 1
    expect(moveAccuracy(70, 60)).toBeCloseTo(64.6, 1);
  });
});

// Expected values and tolerances mirror the reference cases in Lichess's
// AccuracyPercentTest (lila, modules/analyse/src/test/AccuracyPercentTest.scala).
describe('gameAccuracy', () => {
  it('returns null for both players in a game without moves', () => {
    expect(compute([])).toEqual({ white: null, black: null });
  });

  it('returns null for a player who made no moves', () => {
    const result = compute([15]);
    expect(result.white).toBeCloseTo(100, 0);
    expect(result.black).toBeNull();
  });

  it.each<[string, number[], [number, number], [number, number]]>([
    ['two good moves', [15, 15], [100, 1], [100, 1]],
    ['White blunders on the first move', [-900, -900], [10, 5], [100, 1]],
    ['Black blunders on the first move', [15, 900], [100, 1], [10, 5]],
    ['both blunder on the first move', [-900, 0], [10, 5], [10, 5]],
    ['20 perfect moves', repeat(20, [15]), [100, 1], [100, 1]],
    ['20 perfect moves and a White blunder', [...repeat(20, [15]), -900], [50, 5], [100, 1]],
    ['21 perfect moves and a Black blunder', [...repeat(21, [15]), 900], [100, 1], [50, 5]],
    ['5 average moves (65 cpl) each', repeat(5, [-50, 15]), [76, 8], [76, 8]],
    ['50 average moves (65 cpl) each', repeat(50, [-50, 15]), [76, 8], [76, 8]],
    ['50 mediocre moves (150 cpl) each', repeat(50, [-135, 15]), [54, 8], [54, 8]],
    ['50 terrible moves (500 cpl) each', repeat(50, [-435, 15]), [20, 8], [20, 8]],
  ])('%s', (_label, cps, [white, whiteTolerance], [black, blackTolerance]) => {
    const result = compute(cps);

    expect(Math.abs((result.white ?? NaN) - white)).toBeLessThanOrEqual(whiteTolerance);
    expect(Math.abs((result.black ?? NaN) - black)).toBeLessThanOrEqual(blackTolerance);
  });

  it.each([
    ['two good moves', [15, 15], 100, 100],
    ['Black blunders on the first move', [900, 900], 10, 100],
  ])('when Black moves first: %s', (_label, cps, black, white) => {
    const result = compute(cps, 'b');

    expect(Math.abs((result.black ?? NaN) - black)).toBeLessThanOrEqual(black === 100 ? 1 : 5);
    expect(Math.abs((result.white ?? NaN) - white)).toBeLessThanOrEqual(1);
  });

  it('is deterministic and treats colors symmetrically', () => {
    const winPercents = [INITIAL_CP, 30, -40, 200, 150, -300, -280, 10].map((cp) =>
      winPercentFromCp(cp, 1000),
    );
    // The same game seen from the other side: chances mirrored and the other color moving first.
    const mirrored = winPercents.map((w) => 100 - w);

    const original = gameAccuracy(winPercents, 'w');
    const swapped = gameAccuracy(mirrored, 'b');

    expect(gameAccuracy(winPercents, 'w')).toEqual(original);
    expect(swapped.black).toBeCloseTo(original.white ?? NaN, 10);
    expect(swapped.white).toBeCloseTo(original.black ?? NaN, 10);
  });
});
