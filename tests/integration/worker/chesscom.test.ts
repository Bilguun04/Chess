import { describe, expect, it, vi } from 'vitest';
import {
  importChessComGame,
  type ChessComClientOptions,
} from '../../../worker/services/chesscom.ts';
import {
  LIVE_GAME_ID,
  LIVE_GAME_URL,
  SAMPLE_PGN,
  archiveGame,
  archiveResponse,
  callbackResponse,
  jsonResponse,
} from '../../fixtures/chesscom.ts';

const CALLBACK_URL = `https://www.chess.com/callback/live/game/${LIVE_GAME_ID}`;
const ARCHIVE_URL = 'https://api.chess.com/pub/player/alphaplayer/games/2026/12';
const LIVE_REF = { gameType: 'live', gameId: LIVE_GAME_ID } as const;

type Responder = Response | Error | (() => Promise<Response>);

/** A fetch stub that serves canned responses by exact URL and records every request. */
function stubFetch(routes: Record<string, Responder>) {
  const fetchStub = vi.fn((input: string, _init?: RequestInit): Promise<Response> => {
    const responder = routes[input];
    if (responder === undefined)
      return Promise.resolve(new Response('unexpected', { status: 599 }));
    if (responder instanceof Error) return Promise.reject(responder);
    if (typeof responder === 'function') return responder();
    return Promise.resolve(responder);
  });
  const options: ChessComClientOptions = {
    fetch: fetchStub,
    timeoutMs: 1000,
    userAgent: 'test-agent',
  };
  return { fetchStub, options };
}

function happyRoutes(): Record<string, Responder> {
  return {
    [CALLBACK_URL]: jsonResponse(callbackResponse()),
    [ARCHIVE_URL]: jsonResponse(
      archiveResponse([archiveGame({ url: 'https://www.chess.com/game/live/999' }), archiveGame()]),
    ),
  };
}

describe('importChessComGame', () => {
  it('resolves players via the callback and returns the game from the monthly archive', async () => {
    const { fetchStub, options } = stubFetch(happyRoutes());

    const outcome = await importChessComGame(LIVE_REF, options);

    expect(outcome).toEqual({
      ok: true,
      game: {
        gameId: LIVE_GAME_ID,
        gameType: 'live',
        source: 'chess.com',
        url: LIVE_GAME_URL,
        white: { username: 'AlphaPlayer', rating: 1500 },
        black: { username: 'beta_player', rating: 1520 },
        result: '1-0',
        timeControl: '600',
        endTime: 1797196819,
        pgn: SAMPLE_PGN,
      },
    });
    expect(fetchStub.mock.calls.map(([url]) => url)).toEqual([CALLBACK_URL, ARCHIVE_URL]);
  });

  it('sends the configured User-Agent and a timeout signal on every request', async () => {
    const { fetchStub, options } = stubFetch(happyRoutes());

    await importChessComGame(LIVE_REF, options);

    for (const [, init] of fetchStub.mock.calls) {
      expect(new Headers(init?.headers).get('User-Agent')).toBe('test-agent');
      expect(init?.signal).toBeInstanceOf(AbortSignal);
    }
  });

  it('uses the daily callback path for daily games', async () => {
    const dailyUrl = 'https://www.chess.com/game/daily/555';
    const { fetchStub, options } = stubFetch({
      'https://www.chess.com/callback/daily/game/555': jsonResponse(callbackResponse()),
      [ARCHIVE_URL]: jsonResponse(archiveResponse([archiveGame({ url: dailyUrl })])),
    });

    const outcome = await importChessComGame({ gameType: 'daily', gameId: '555' }, options);

    expect(outcome.ok && outcome.game.url).toBe(dailyUrl);
    expect(fetchStub).toHaveBeenCalledTimes(2);
  });

  it('does not match a live game with the same numeric ID as a daily game', async () => {
    const { options } = stubFetch({
      [CALLBACK_URL]: jsonResponse(callbackResponse()),
      [ARCHIVE_URL]: jsonResponse(
        archiveResponse([archiveGame({ url: `https://www.chess.com/game/daily/${LIVE_GAME_ID}` })]),
      ),
    });

    const outcome = await importChessComGame(LIVE_REF, options);

    expect(outcome).toMatchObject({ ok: false, error: { code: 'GAME_NOT_AVAILABLE_YET' } });
  });

  it('builds the archive month from the end time in UTC', async () => {
    // 2026-01-01T00:30:00Z: still December in some time zones, January in UTC.
    const { fetchStub, options } = stubFetch({
      [CALLBACK_URL]: jsonResponse(callbackResponse({ endTime: 1767227400 })),
      'https://api.chess.com/pub/player/alphaplayer/games/2026/01': jsonResponse(
        archiveResponse([archiveGame()]),
      ),
    });

    const outcome = await importChessComGame(LIVE_REF, options);

    expect(outcome.ok).toBe(true);
    expect(fetchStub.mock.calls[1]?.[0]).toBe(
      'https://api.chess.com/pub/player/alphaplayer/games/2026/01',
    );
  });

  it('maps a missing rating to null', async () => {
    const { options } = stubFetch({
      [CALLBACK_URL]: jsonResponse(callbackResponse()),
      [ARCHIVE_URL]: jsonResponse(archiveResponse([archiveGame({ whiteRating: undefined })])),
    });

    const outcome = await importChessComGame(LIVE_REF, options);

    expect(outcome.ok && outcome.game.white.rating).toBeNull();
  });

  describe('callback lookup failures', () => {
    it.each([
      [404, 'GAME_NOT_FOUND'],
      [429, 'UPSTREAM_RATE_LIMITED'],
      [403, 'UPSTREAM_ERROR'],
      [301, 'UPSTREAM_ERROR'],
      [500, 'UPSTREAM_ERROR'],
    ])('maps HTTP %i to %s without querying the archive', async (status, code) => {
      const { fetchStub, options } = stubFetch({
        [CALLBACK_URL]: new Response('{}', { status }),
      });

      const outcome = await importChessComGame(LIVE_REF, options);

      expect(outcome).toMatchObject({ ok: false, error: { code } });
      expect(fetchStub).toHaveBeenCalledTimes(1);
    });

    it('rejects a game that is still in progress', async () => {
      const { fetchStub, options } = stubFetch({
        [CALLBACK_URL]: jsonResponse(callbackResponse({ isFinished: false })),
      });

      const outcome = await importChessComGame(LIVE_REF, options);

      expect(outcome).toMatchObject({ ok: false, error: { code: 'GAME_NOT_FINISHED' } });
      expect(fetchStub).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['non-JSON body', new Response('<html>challenge</html>', { status: 200 })],
      ['missing game object', jsonResponse({ unexpected: true })],
      ['missing isFinished', jsonResponse(callbackResponse({ isFinished: undefined }))],
      ['non-numeric endTime', jsonResponse(callbackResponse({ endTime: '2026-12-13' }))],
      ['missing white username', jsonResponse(callbackResponse({ white: undefined }))],
      ['unsafe username', jsonResponse(callbackResponse({ white: '../../evil' }))],
    ])('treats a changed response shape (%s) as an upstream error', async (_label, response) => {
      const { fetchStub, options } = stubFetch({ [CALLBACK_URL]: response });

      const outcome = await importChessComGame(LIVE_REF, options);

      expect(outcome).toMatchObject({ ok: false, error: { code: 'UPSTREAM_ERROR' } });
      expect(fetchStub).toHaveBeenCalledTimes(1);
    });

    it('maps a timeout to UPSTREAM_TIMEOUT', async () => {
      const timeout = new DOMException('The operation timed out.', 'TimeoutError');
      const { options } = stubFetch({ [CALLBACK_URL]: timeout });

      const outcome = await importChessComGame(LIVE_REF, options);

      expect(outcome).toMatchObject({ ok: false, error: { code: 'UPSTREAM_TIMEOUT' } });
    });

    it('aborts a request that exceeds the timeout', async () => {
      const fetchStub = vi.fn(
        (_input: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(init.signal?.reason as Error);
            });
          }),
      );

      const outcome = await importChessComGame(LIVE_REF, {
        fetch: fetchStub,
        timeoutMs: 20,
        userAgent: 'test-agent',
      });

      expect(outcome).toMatchObject({ ok: false, error: { code: 'UPSTREAM_TIMEOUT' } });
    });

    it('maps a network failure to UPSTREAM_ERROR', async () => {
      const { options } = stubFetch({ [CALLBACK_URL]: new TypeError('fetch failed') });

      const outcome = await importChessComGame(LIVE_REF, options);

      expect(outcome).toMatchObject({ ok: false, error: { code: 'UPSTREAM_ERROR' } });
    });
  });

  describe('archive failures', () => {
    it.each([
      [404, 'GAME_NOT_AVAILABLE_YET'],
      [410, 'GAME_NOT_FOUND'],
      [429, 'UPSTREAM_RATE_LIMITED'],
      [503, 'UPSTREAM_ERROR'],
    ])('maps HTTP %i to %s', async (status, code) => {
      const { options } = stubFetch({
        [CALLBACK_URL]: jsonResponse(callbackResponse()),
        [ARCHIVE_URL]: new Response('{}', { status }),
      });

      const outcome = await importChessComGame(LIVE_REF, options);

      expect(outcome).toMatchObject({ ok: false, error: { code } });
    });

    it('reports a game missing from the archive as not available yet', async () => {
      const { options } = stubFetch({
        [CALLBACK_URL]: jsonResponse(callbackResponse()),
        [ARCHIVE_URL]: jsonResponse(archiveResponse([])),
      });

      const outcome = await importChessComGame(LIVE_REF, options);

      expect(outcome).toMatchObject({ ok: false, error: { code: 'GAME_NOT_AVAILABLE_YET' } });
    });

    it.each(['chess960', 'bughouse', 'crazyhouse'])('rejects the %s variant', async (rules) => {
      const { options } = stubFetch({
        [CALLBACK_URL]: jsonResponse(callbackResponse()),
        [ARCHIVE_URL]: jsonResponse(archiveResponse([archiveGame({ rules })])),
      });

      const outcome = await importChessComGame(LIVE_REF, options);

      expect(outcome).toMatchObject({ ok: false, error: { code: 'UNSUPPORTED_VARIANT' } });
    });

    it('rejects a PGN without a final result', async () => {
      const unfinished = SAMPLE_PGN.replace('[Result "1-0"]', '[Result "*"]');
      const { options } = stubFetch({
        [CALLBACK_URL]: jsonResponse(callbackResponse()),
        [ARCHIVE_URL]: jsonResponse(archiveResponse([archiveGame({ pgn: unfinished })])),
      });

      const outcome = await importChessComGame(LIVE_REF, options);

      expect(outcome).toMatchObject({ ok: false, error: { code: 'GAME_NOT_FINISHED' } });
    });

    it.each([
      ['non-JSON body', new Response('not json', { status: 200 })],
      ['missing games array', jsonResponse({ archives: [] })],
      ['game without PGN', jsonResponse(archiveResponse([archiveGame({ pgn: undefined })]))],
    ])('treats %s as an upstream error', async (_label, response) => {
      const { options } = stubFetch({
        [CALLBACK_URL]: jsonResponse(callbackResponse()),
        [ARCHIVE_URL]: response,
      });

      const outcome = await importChessComGame(LIVE_REF, options);

      expect(outcome).toMatchObject({ ok: false, error: { code: 'UPSTREAM_ERROR' } });
    });
  });
});
