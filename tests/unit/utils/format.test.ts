import { describe, expect, it } from 'vitest';
import {
  formatAccuracy,
  formatEvaluation,
  movePrefix,
  uciSquares,
} from '../../../src/utils/format.ts';

describe('formatEvaluation', () => {
  it.each([
    [{ kind: 'cp', cp: 134 } as const, '+1.3'],
    [{ kind: 'cp', cp: -42 } as const, '-0.4'],
    [{ kind: 'cp', cp: 0 } as const, '0.0'],
    [{ kind: 'cp', cp: -4 } as const, '0.0'],
    [{ kind: 'mate', winner: 'w', moves: 3 } as const, 'M3'],
    [{ kind: 'mate', winner: 'b', moves: 2 } as const, '-M2'],
    [{ kind: 'mate', winner: 'w', moves: 0 } as const, '1-0'],
    [{ kind: 'mate', winner: 'b', moves: 0 } as const, '0-1'],
  ])('%o → %s', (score, expected) => {
    expect(formatEvaluation(score)).toBe(expected);
  });
});

describe('formatAccuracy', () => {
  it('shows one decimal, or a dash when there is no score', () => {
    expect(formatAccuracy(87.349)).toBe('87.3');
    expect(formatAccuracy(100)).toBe('100.0');
    expect(formatAccuracy(null)).toBe('—');
  });
});

describe('movePrefix', () => {
  it('uses one dot for White and three for Black', () => {
    expect(movePrefix(12, 'w')).toBe('12.');
    expect(movePrefix(12, 'b')).toBe('12...');
  });
});

describe('uciSquares', () => {
  it('splits normal moves and promotions', () => {
    expect(uciSquares('e2e4')).toEqual({ from: 'e2', to: 'e4' });
    expect(uciSquares('e7e8q')).toEqual({ from: 'e7', to: 'e8' });
  });
});
