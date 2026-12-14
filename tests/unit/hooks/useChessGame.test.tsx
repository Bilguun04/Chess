import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useChessGame } from '../../../src/hooks/useChessGame.ts';
import { parsedFixture } from '../../helpers/games.ts';

const game = parsedFixture('checkmate.pgn');

describe('useChessGame', () => {
  it('starts at the start position', () => {
    const { result } = renderHook(() => useChessGame(game));

    expect(result.current.ply).toBe(0);
    expect(result.current.lastPly).toBe(7);
    expect(result.current.fen).toBe(game.startFen);
    expect(result.current.lastMove).toBeNull();
  });

  it('steps forward and back through the moves', () => {
    const { result } = renderHook(() => useChessGame(game));

    act(() => {
      result.current.next();
    });
    act(() => {
      result.current.next();
    });
    expect(result.current.ply).toBe(2);
    expect(result.current.lastMove?.san).toBe('e5');
    expect(result.current.fen).toBe(game.moves[1]?.fenAfter);

    act(() => {
      result.current.previous();
    });
    expect(result.current.lastMove?.san).toBe('e4');
  });

  it('jumps to the ends and stays within the game', () => {
    const { result } = renderHook(() => useChessGame(game));

    act(() => {
      result.current.last();
    });
    expect(result.current.ply).toBe(7);
    expect(result.current.fen).toBe(game.finalFen);
    act(() => {
      result.current.next();
    });
    expect(result.current.ply).toBe(7);

    act(() => {
      result.current.first();
    });
    act(() => {
      result.current.previous();
    });
    expect(result.current.ply).toBe(0);
  });

  it('clamps goTo to the game', () => {
    const { result } = renderHook(() => useChessGame(game));

    act(() => {
      result.current.goTo(99);
    });
    expect(result.current.ply).toBe(7);
    act(() => {
      result.current.goTo(-3);
    });
    expect(result.current.ply).toBe(0);
    act(() => {
      result.current.goTo(4);
    });
    expect(result.current.lastMove?.san).toBe('Nc6');
  });
});
