import { describe, expect, it } from 'vitest';
import {
  forMover,
  normalizeScore,
  scoreToCp,
  sideToMove,
  winPercent,
  winPercentFromCp,
} from '../../../src/engine/evaluation.ts';

describe('normalizeScore', () => {
  it('keeps a centipawn score when White is to move', () => {
    expect(normalizeScore({ kind: 'cp', value: 35 }, 'w')).toEqual({ kind: 'cp', cp: 35 });
  });

  it('negates a centipawn score when Black is to move', () => {
    expect(normalizeScore({ kind: 'cp', value: 35 }, 'b')).toEqual({ kind: 'cp', cp: -35 });
    expect(normalizeScore({ kind: 'cp', value: -120 }, 'b')).toEqual({ kind: 'cp', cp: 120 });
  });

  it.each([
    ['White mates', { kind: 'mate', value: 3 }, 'w', { winner: 'w', moves: 3 }],
    ['Black mates (Black to move)', { kind: 'mate', value: 2 }, 'b', { winner: 'b', moves: 2 }],
    ['White gets mated', { kind: 'mate', value: -4 }, 'w', { winner: 'b', moves: 4 }],
    ['Black gets mated', { kind: 'mate', value: -1 }, 'b', { winner: 'w', moves: 1 }],
    ['White is checkmated', { kind: 'mate', value: 0 }, 'w', { winner: 'b', moves: 0 }],
    ['Black is checkmated', { kind: 'mate', value: 0 }, 'b', { winner: 'w', moves: 0 }],
  ] as const)('maps a mate score: %s', (_label, score, turn, expected) => {
    expect(normalizeScore(score, turn)).toEqual({ kind: 'mate', ...expected });
  });
});

describe('scoreToCp', () => {
  it('clamps centipawns to the ceiling', () => {
    expect(scoreToCp({ kind: 'cp', cp: 250 }, 1000)).toBe(250);
    expect(scoreToCp({ kind: 'cp', cp: 2400 }, 1000)).toBe(1000);
    expect(scoreToCp({ kind: 'cp', cp: -2400 }, 1000)).toBe(-1000);
  });

  it('maps mates to the ceiling with the winner’s sign', () => {
    expect(scoreToCp({ kind: 'mate', winner: 'w', moves: 5 }, 1000)).toBe(1000);
    expect(scoreToCp({ kind: 'mate', winner: 'b', moves: 0 }, 1000)).toBe(-1000);
  });
});

describe('winPercentFromCp', () => {
  it('is 50 for an equal position and symmetric', () => {
    expect(winPercentFromCp(0, 1000)).toBe(50);
    expect(winPercentFromCp(300, 1000) + winPercentFromCp(-300, 1000)).toBeCloseTo(100, 10);
  });

  it('matches the published curve at reference points', () => {
    // 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)
    expect(winPercentFromCp(100, 1000)).toBeCloseTo(59.1, 1);
    expect(winPercentFromCp(300, 1000)).toBeCloseTo(75.11, 2);
    expect(winPercentFromCp(-500, 1000)).toBeCloseTo(13.7, 1);
  });

  it('saturates at the ceiling', () => {
    expect(winPercentFromCp(5000, 1000)).toBe(winPercentFromCp(1000, 1000));
    expect(winPercentFromCp(1000, 1000)).toBeCloseTo(97.5, 1);
  });
});

describe('winPercent', () => {
  it('treats a mate like the ceiling for the winner', () => {
    expect(winPercent({ kind: 'mate', winner: 'w', moves: 2 }, 1000)).toBeCloseTo(97.5, 1);
    expect(winPercent({ kind: 'mate', winner: 'b', moves: 0 }, 1000)).toBeCloseTo(2.5, 1);
  });
});

describe('forMover', () => {
  it('flips White-perspective values for Black', () => {
    expect(forMover({ cp: 120, winPercent: 61 }, 'w')).toEqual({ cp: 120, winPercent: 61 });
    expect(forMover({ cp: 120, winPercent: 61 }, 'b')).toEqual({ cp: -120, winPercent: 39 });
  });
});

describe('sideToMove', () => {
  it('reads the side to move from a FEN', () => {
    expect(sideToMove('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')).toBe('b');
    expect(sideToMove('8/8/8/8/8/8/8/K6k w - - 0 1')).toBe('w');
  });

  it('rejects a malformed FEN', () => {
    expect(() => sideToMove('not a fen')).toThrow();
  });
});
