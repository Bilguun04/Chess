import { describe, expect, it } from 'vitest';
import { REVIEW_CONFIG } from '../../../src/engine/config.ts';
import { isGreatMove, type GreatMoveInput } from '../../../src/engine/great.ts';
import type { ChessMove } from '../../../src/types/chess.ts';
import { evaluation, type LineSpec } from '../../helpers/evaluations.ts';

const WHITE_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** After 1. e4 d5 2. exd5: Black to move, can recapture on d5. */
const RECAPTURE_FEN = 'rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2';

function move(uci: string, san: string): ChessMove {
  return { ply: 1, moveNumber: 1, color: 'w', san, uci, fenBefore: '', fenAfter: '' };
}

function input(
  lines: LineSpec[],
  overrides: Partial<GreatMoveInput> = {},
  depth = 16,
): GreatMoveInput {
  return {
    move: move('e2e4', 'e4'),
    previousMove: null,
    before: evaluation(WHITE_TO_MOVE, lines, depth),
    forced: false,
    inCheck: false,
    ...overrides,
  };
}

describe('isGreatMove', () => {
  it('accepts the only good move: the best line is far better than the alternative', () => {
    // 67.5% vs 36.6% winning chances.
    expect(
      isGreatMove(
        input([
          ['e2e4', 200],
          ['d2d4', -150],
        ]),
        REVIEW_CONFIG,
      ),
    ).toBe(true);
  });

  it('accepts the only move that keeps a forced mate', () => {
    expect(
      isGreatMove(
        input([
          ['e2e4', { mate: 3 }],
          ['d2d4', -50],
        ]),
        REVIEW_CONFIG,
      ),
    ).toBe(true);
  });

  it.each([
    [
      'the alternatives are nearly as good',
      [
        ['e2e4', 40],
        ['d2d4', 25],
      ],
    ],
    [
      'both lines are completely winning',
      [
        ['e2e4', 900],
        ['d2d4', 600],
      ],
    ],
    ['there is only one engine line', [['e2e4', 200]]],
  ] as [string, LineSpec[]][])('rejects a best move when %s', (_label, lines) => {
    expect(isGreatMove(input(lines), REVIEW_CONFIG)).toBe(false);
  });

  it('rejects a move that is not the engine’s first choice', () => {
    const lines: LineSpec[] = [
      ['d2d4', 200],
      ['e2e4', -150],
    ];
    expect(isGreatMove(input(lines), REVIEW_CONFIG)).toBe(false);
  });

  it('rejects a forced move', () => {
    expect(
      isGreatMove(
        input(
          [
            ['e2e4', 200],
            ['d2d4', -150],
          ],
          { forced: true },
        ),
        REVIEW_CONFIG,
      ),
    ).toBe(false);
  });

  it('rejects a move out of check', () => {
    expect(
      isGreatMove(
        input(
          [
            ['e2e4', 200],
            ['d2d4', -150],
          ],
          { inCheck: true },
        ),
        REVIEW_CONFIG,
      ),
    ).toBe(false);
  });

  it('rejects a verdict from a shallow search', () => {
    expect(
      isGreatMove(
        input(
          [
            ['e2e4', 200],
            ['d2d4', -150],
          ],
          {},
          6,
        ),
        REVIEW_CONFIG,
      ),
    ).toBe(false);
  });

  it('rejects an obvious recapture', () => {
    const recapture = {
      move: move('d8d5', 'Qxd5'),
      previousMove: move('e4d5', 'exd5'),
      before: evaluation(RECAPTURE_FEN, [
        ['d8d5', 0],
        ['g8f6', -400],
      ]),
    };
    expect(isGreatMove(input([], recapture), REVIEW_CONFIG)).toBe(false);
  });

  it('accepts a capture on a different square than the opponent’s last move', () => {
    const notRecapture = {
      move: move('d8d5', 'Qxd5'),
      previousMove: move('g1f3', 'Nf3'),
      before: evaluation(RECAPTURE_FEN, [
        ['d8d5', 0],
        ['g8f6', -400],
      ]),
    };
    expect(isGreatMove(input([], notRecapture), REVIEW_CONFIG)).toBe(true);
  });
});
