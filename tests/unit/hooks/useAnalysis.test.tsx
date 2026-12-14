import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useAnalysis } from '../../../src/hooks/useAnalysis.ts';
import { FakeEngine, type FakeEngineOptions } from '../../helpers/fake-engine.ts';
import { parsedFixture } from '../../helpers/games.ts';

const game = parsedFixture('checkmate.pgn');

function setup(options: FakeEngineOptions = {}) {
  const engines: FakeEngine[] = [];
  const createEngine = () => {
    const engine = new FakeEngine(options);
    engines.push(engine);
    return engine;
  };
  const hook = renderHook(() => useAnalysis(game, createEngine));
  return { ...hook, engines };
}

describe('useAnalysis', () => {
  it('is idle until started', () => {
    const { result, engines } = setup();

    expect(result.current.status).toBe('idle');
    expect(result.current.analysis).toBeNull();
    expect(engines).toHaveLength(0);
  });

  it('analyzes every position and produces a review', async () => {
    const { result } = setup();

    act(() => {
      result.current.start('quick');
    });
    expect(result.current.status).toBe('running');
    expect(result.current.preset).toBe('quick');

    await waitFor(() => {
      expect(result.current.status).toBe('done');
    });
    expect(result.current.progress).toEqual({ completed: 8, total: 8 });
    expect(result.current.analysis?.moves).toHaveLength(7);
    expect(result.current.analysis?.positions).toHaveLength(8);
    expect(result.current.analysis?.accuracy.white.moves).toBe(4);
  });

  it('can be cancelled, and the engine is kept for the next run', async () => {
    const { result, engines } = setup({ hang: true });

    act(() => {
      result.current.start('standard');
    });
    await waitFor(() => {
      expect(engines).toHaveLength(1);
    });
    act(() => {
      result.current.cancel();
    });

    await waitFor(() => {
      expect(result.current.status).toBe('cancelled');
    });
    expect(result.current.analysis).toBeNull();
    expect(engines[0]?.disposed).toBe(false);
  });

  it('restarting cancels the current run before reusing the engine', async () => {
    const { result, engines } = setup({ hang: true });

    act(() => {
      result.current.start('quick');
    });
    act(() => {
      result.current.start('deep');
    });

    await waitFor(() => {
      expect(result.current.preset).toBe('deep');
    });
    expect(result.current.status).toBe('running');
    await waitFor(() => {
      expect(engines).toHaveLength(1);
    });
  });

  it('reports engine failures and replaces the failed engine', async () => {
    const { result, engines } = setup({ failInit: true });

    act(() => {
      result.current.start('quick');
    });
    await waitFor(() => {
      expect(result.current.status).toBe('error');
    });
    expect(result.current.error).toMatch(/could not start/i);
    expect(engines[0]?.disposed).toBe(true);

    act(() => {
      result.current.start('quick');
    });
    await waitFor(() => {
      expect(engines).toHaveLength(2);
    });
  });

  it('releases the engine on unmount', async () => {
    const { result, engines, unmount } = setup({ hang: true });

    act(() => {
      result.current.start('quick');
    });
    await waitFor(() => {
      expect(engines).toHaveLength(1);
    });
    unmount();

    expect(engines[0]?.disposed).toBe(true);
  });
});
