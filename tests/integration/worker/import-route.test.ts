import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../../worker/app.ts';
import {
  LIVE_GAME_ID,
  LIVE_GAME_URL,
  archiveGame,
  archiveResponse,
  callbackResponse,
  jsonResponse,
} from '../../fixtures/chesscom.ts';

const CALLBACK_URL = `https://www.chess.com/callback/live/game/${LIVE_GAME_ID}`;
const ARCHIVE_URL = 'https://api.chess.com/pub/player/alphaplayer/games/2026/12';

function appWithUpstream(routes: Record<string, () => Response>) {
  const fetchStub = vi.fn((input: string) =>
    Promise.resolve(routes[input]?.() ?? new Response('unexpected', { status: 599 })),
  );
  return { app: createApp({ fetch: fetchStub }), fetchStub };
}

const healthyUpstream = {
  [CALLBACK_URL]: () => jsonResponse(callbackResponse()),
  [ARCHIVE_URL]: () => jsonResponse(archiveResponse([archiveGame()])),
};

function postImport(
  app: ReturnType<typeof createApp>,
  body: string,
  contentType = 'application/json',
) {
  return app.request('/api/import', {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body,
  });
}

describe('POST /api/import', () => {
  it('returns the imported game for a supported URL', async () => {
    const { app } = appWithUpstream(healthyUpstream);

    const response = await postImport(app, JSON.stringify({ url: LIVE_GAME_URL }));

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toMatchObject({
      gameId: LIVE_GAME_ID,
      gameType: 'live',
      source: 'chess.com',
      white: { username: 'AlphaPlayer', rating: 1500 },
      black: { username: 'beta_player', rating: 1520 },
      result: '1-0',
    });
  });

  it('rejects an unsupported URL without contacting Chess.com', async () => {
    const { app, fetchStub } = appWithUpstream(healthyUpstream);

    const response = await postImport(
      app,
      JSON.stringify({ url: 'https://evil.example/game/live/1' }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'INVALID_URL' } });
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it.each([
    ['malformed JSON', '{"url":'],
    ['a JSON array', '[]'],
    ['a missing url field', '{}'],
    ['a non-string url', '{"url":42}'],
  ])('rejects %s with INVALID_REQUEST', async (_label, body) => {
    const { app, fetchStub } = appWithUpstream(healthyUpstream);

    const response = await postImport(app, body);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'INVALID_REQUEST' } });
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it('rejects a non-JSON content type', async () => {
    const { app } = appWithUpstream(healthyUpstream);

    const response = await postImport(app, `url=${LIVE_GAME_URL}`, 'text/plain');

    expect(response.status).toBe(415);
    expect(await response.json()).toMatchObject({ error: { code: 'INVALID_REQUEST' } });
  });

  it('rejects an oversized body', async () => {
    const { app, fetchStub } = appWithUpstream(healthyUpstream);

    const response = await postImport(
      app,
      JSON.stringify({ url: LIVE_GAME_URL, padding: 'x'.repeat(5000) }),
    );

    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ error: { code: 'PAYLOAD_TOO_LARGE' } });
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it.each([
    [
      'a missing game',
      { [CALLBACK_URL]: () => new Response('{}', { status: 404 }) },
      404,
      'GAME_NOT_FOUND',
    ],
    [
      'an unfinished game',
      { [CALLBACK_URL]: () => jsonResponse(callbackResponse({ isFinished: false })) },
      422,
      'GAME_NOT_FINISHED',
    ],
    [
      'a variant',
      {
        [CALLBACK_URL]: () => jsonResponse(callbackResponse()),
        [ARCHIVE_URL]: () => jsonResponse(archiveResponse([archiveGame({ rules: 'chess960' })])),
      },
      422,
      'UNSUPPORTED_VARIANT',
    ],
    [
      'a game not yet archived',
      {
        [CALLBACK_URL]: () => jsonResponse(callbackResponse()),
        [ARCHIVE_URL]: () => jsonResponse(archiveResponse([])),
      },
      404,
      'GAME_NOT_AVAILABLE_YET',
    ],
    [
      'upstream rate limiting',
      { [CALLBACK_URL]: () => new Response('', { status: 429 }) },
      503,
      'UPSTREAM_RATE_LIMITED',
    ],
    [
      'an upstream failure',
      { [CALLBACK_URL]: () => new Response('', { status: 500 }) },
      502,
      'UPSTREAM_ERROR',
    ],
  ])('maps %s to HTTP %i', async (_label, routes, status, code) => {
    const { app } = appWithUpstream(routes);

    const response = await postImport(app, JSON.stringify({ url: LIVE_GAME_URL }));

    expect(response.status).toBe(status);
    const body = (await response.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe(code);
    expect(body.error.message).not.toBe('');
  });

  it('only allows POST', async () => {
    const { app } = appWithUpstream(healthyUpstream);

    const response = await app.request('/api/import');

    expect(response.status).toBe(404);
  });
});
