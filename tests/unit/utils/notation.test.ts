import { describe, expect, it } from 'vitest';
import { uciLineToSan } from '../../../src/utils/notation.ts';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('uciLineToSan', () => {
  it('converts an engine line to SAN', () => {
    expect(uciLineToSan(START, ['e2e4', 'e7e5', 'g1f3', 'b8c6'], 10)).toEqual([
      'e4',
      'e5',
      'Nf3',
      'Nc6',
    ]);
  });

  it('stops at the move limit', () => {
    expect(uciLineToSan(START, ['e2e4', 'e7e5', 'g1f3'], 2)).toEqual(['e4', 'e5']);
  });

  it('stops at the first illegal move', () => {
    expect(uciLineToSan(START, ['e2e4', 'e2e4', 'g1f3'], 10)).toEqual(['e4']);
  });

  it('handles castling and promotion', () => {
    expect(uciLineToSan('4k3/P7/8/8/8/8/8/4K2R w K - 0 1', ['e1g1', 'e8d7', 'a7a8q'], 5)).toEqual([
      'O-O',
      'Kd7',
      'a8=Q',
    ]);
  });

  it('returns nothing for an invalid position', () => {
    expect(uciLineToSan('not a fen', ['e2e4'], 5)).toEqual([]);
  });
});
