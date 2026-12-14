import { describe, expect, it } from 'vitest';
import { classifyByCpLoss, scoreMove } from '../../../src/engine/classification.ts';
import { REVIEW_CONFIG } from '../../../src/engine/config.ts';
import { evaluation } from '../../helpers/evaluations.ts';

const WHITE_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const BLACK_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const AFTER_BLACK_MOVE = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
const CEILING = REVIEW_CONFIG.evalCeilingCp;

describe('classifyByCpLoss', () => {
  it.each([
    [0, false, 'excellent'],
    [10, false, 'excellent'],
    [11, false, 'good'],
    [50, false, 'good'],
    [51, false, 'inaccuracy'],
    [100, false, 'inaccuracy'],
    [101, false, 'mistake'],
    [200, false, 'mistake'],
    [201, false, 'blunder'],
    [2000, false, 'blunder'],
    [0, true, 'best'],
  ] as const)('%i cp lost (engine move: %s) is %s', (cpLoss, isBest, expected) => {
    expect(classifyByCpLoss(cpLoss, isBest, REVIEW_CONFIG.cpLoss)).toBe(expected);
  });

  it('uses configurable thresholds', () => {
    const strict = { excellent: 5, good: 20, inaccuracy: 40, mistake: 80 };
    expect(classifyByCpLoss(30, false, strict)).toBe('inaccuracy');
    expect(classifyByCpLoss(90, false, strict)).toBe('blunder');
  });
});

describe('scoreMove', () => {
  it('gives the engine move zero loss', () => {
    const before = evaluation(WHITE_TO_MOVE, [
      ['e2e4 e7e5', 30],
      ['d2d4 d7d5', 25],
    ]);
    const after = evaluation(BLACK_TO_MOVE, [['e7e5', -20]]);

    expect(scoreMove('e2e4', before, after, CEILING)).toMatchObject({ isBest: true, cpLoss: 0 });
  });

  it('scores a move found in the MultiPV lines with its own line from the same search', () => {
    const before = evaluation(WHITE_TO_MOVE, [
      ['e2e4 e7e5', 30],
      ['d2d4 d7d5', 25],
    ]);
    // The deeper look after the move disagrees; the same-search score is preferred.
    const after = evaluation(BLACK_TO_MOVE, [['d7d5', 60]]);

    expect(scoreMove('d2d4', before, after, CEILING)).toMatchObject({
      isBest: false,
      bestCp: 30,
      playedCp: 25,
      cpLoss: 5,
    });
  });

  it('scores any other move with the evaluation after it, from the mover’s perspective', () => {
    const before = evaluation(WHITE_TO_MOVE, [
      ['e2e4 e7e5', 30],
      ['d2d4 d7d5', 25],
    ]);
    const after = evaluation(BLACK_TO_MOVE, [['e7e5', 150]]); // Black is better by 150.

    expect(scoreMove('g2g4', before, after, CEILING)).toMatchObject({
      playedCp: -150,
      cpLoss: 180,
    });
  });

  it('computes Black’s loss from Black’s perspective', () => {
    const before = evaluation(BLACK_TO_MOVE, [
      ['e7e5 g1f3', -20],
      ['c7c5', -30],
    ]);
    const after = evaluation(AFTER_BLACK_MOVE, [['g1f3', 400]]); // White is up 400 after Black's move.

    // Black's best line is -20 for Black; after f6 Black is -400.
    expect(scoreMove('f7f6', before, after, CEILING)).toMatchObject({
      bestCp: -20,
      playedCp: -400,
      cpLoss: 380,
    });
  });

  it('never reports a negative loss when the position looks better after the move', () => {
    const before = evaluation(WHITE_TO_MOVE, [['e2e4', 30]]);
    const after = evaluation(BLACK_TO_MOVE, [['e7e5', -90]]); // White +90 after a non-engine move.

    expect(scoreMove('c2c4', before, after, CEILING).cpLoss).toBe(0);
  });

  it('clamps large evaluations so a still-winning move is not over-penalized', () => {
    const before = evaluation(WHITE_TO_MOVE, [['e2e4', 2500]]);
    const after = evaluation(BLACK_TO_MOVE, [['e7e5', -1500]]); // White still +1500.

    expect(scoreMove('d2d4', before, after, CEILING).cpLoss).toBe(0);
  });

  it('treats a slower mate as no loss', () => {
    const before = evaluation(WHITE_TO_MOVE, [['e2e4', { mate: 3 }]]);
    const after = evaluation(BLACK_TO_MOVE, [['e7e5', { mate: -5 }]]); // White still mates in 5.

    expect(scoreMove('d2d4', before, after, CEILING).cpLoss).toBe(0);
  });

  it('treats throwing away a forced mate into a losing position as a blunder-sized loss', () => {
    const before = evaluation(WHITE_TO_MOVE, [['e2e4', { mate: 2 }]]);
    const after = evaluation(BLACK_TO_MOVE, [['e7e5', { mate: 4 }]]); // Now Black mates.

    expect(scoreMove('d2d4', before, after, CEILING).cpLoss).toBe(2 * CEILING);
  });

  it('scores a move that delivers checkmate as a win', () => {
    const before = evaluation(WHITE_TO_MOVE, [['h5f7', { mate: 1 }]]);
    const mated = {
      ...evaluation(BLACK_TO_MOVE, [['', { mate: 0 }]], 0),
      terminal: 'checkmate' as const,
    };

    expect(scoreMove('h5f7', before, mated, CEILING)).toMatchObject({
      playedCp: CEILING,
      cpLoss: 0,
    });
  });

  it('rejects a position without engine lines', () => {
    const before = evaluation(WHITE_TO_MOVE, []);
    const after = evaluation(BLACK_TO_MOVE, [['e7e5', 0]]);

    expect(() => scoreMove('e2e4', before, after, CEILING)).toThrow(/no engine evaluation/i);
  });
});
