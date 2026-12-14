import { describe, expect, it, vi } from 'vitest';
import { importGameFromUrl } from '../../src/services/game.service.ts';
import type { ImportedGame } from '../../src/types/chess.ts';
import { LIVE_GAME_URL, SAMPLE_PGN, jsonResponse } from '../fixtures/chesscom.ts';

const GAME: ImportedGame = {
  gameId: '100000000001',
  gameType: 'live',
  source: 'chess.com',
  url: LIVE_GAME_URL,
  white: { username: 'AlphaPlayer', rating: 1500 },
  black: { username: 'beta_player', rating: null },
  result: '1-0',
  timeControl: '600',
  endTime: 1797196819,
  pgn: SAMPLE_PGN,
};

function fetchReturning(response: Response | Error) {
  return vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
  );
}

describe('importGameFromUrl', () => {
  it('POSTs the URL as JSON to /api/import and returns the game', async () => {
    const fetchStub = fetchReturning(jsonResponse(GAME));

    const result = await importGameFromUrl(LIVE_GAME_URL, { fetch: fetchStub });

    expect(result).toEqual({ ok: true, game: GAME });
    const [input, init] = fetchStub.mock.calls[0] ?? [];
    expect(input).toBe('/api/import');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json');
    expect(init?.body).toBe(JSON.stringify({ url: LIVE_GAME_URL }));
  });

  it('passes through a structured API error', async () => {
    const error = { code: 'GAME_NOT_FINISHED', message: 'Only completed games can be analyzed.' };
    const result = await importGameFromUrl(LIVE_GAME_URL, {
      fetch: fetchReturning(jsonResponse({ error }, 422)),
    });

    expect(result).toEqual({ ok: false, error });
  });

  it.each([
    [
      'an error body with an unknown code',
      jsonResponse({ error: { code: 'NOPE', message: 'x' } }, 500),
    ],
    ['a non-JSON error page', new Response('<html>Bad gateway</html>', { status: 502 })],
    ['a success body that is not a game', jsonResponse({ hello: 'world' })],
    ['a game with an invalid result', jsonResponse({ ...GAME, result: '*' })],
  ])('reports %s as UNEXPECTED_RESPONSE', async (_label, response) => {
    const result = await importGameFromUrl(LIVE_GAME_URL, { fetch: fetchReturning(response) });

    expect(result).toMatchObject({ ok: false, error: { code: 'UNEXPECTED_RESPONSE' } });
  });

  it('reports a network failure as NETWORK_ERROR', async () => {
    const result = await importGameFromUrl(LIVE_GAME_URL, {
      fetch: fetchReturning(new TypeError('Failed to fetch')),
    });

    expect(result).toMatchObject({ ok: false, error: { code: 'NETWORK_ERROR' } });
  });

  it('reports cancellation as ABORTED', async () => {
    const controller = new AbortController();
    controller.abort();

    const result = await importGameFromUrl(LIVE_GAME_URL, {
      fetch: fetchReturning(new DOMException('Aborted', 'AbortError')),
      signal: controller.signal,
    });

    expect(result).toMatchObject({ ok: false, error: { code: 'ABORTED' } });
  });
});
